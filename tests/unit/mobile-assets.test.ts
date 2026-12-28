import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { newestWith, prepareMobileAssets } from "../../scripts/mobile-assets.ts";
import type { TestContext } from "node:test";
function fixture(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fa-mobile-release-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const names = ["FinancialAdvisor-1.6.0-android-preview.apk", "FinancialAdvisor-1.6.0-ios-unsigned.ipa"] as const;
  for (const name of names) fs.writeFileSync(path.join(dir, name), name);
  fs.writeFileSync(path.join(dir, "SHA256SUMS.txt"), names.map(name => `${crypto.createHash("sha256").update(name).digest("hex")}  ${name}`).join("\n") + "\n");
  return { dir, names };
}
test("mobile publishing selects checksum-verified APK and IPA", t => {
  const { dir, names } = fixture(t);
  const [android, ios] = prepareMobileAssets(dir, "1.6.0");
  assert.deepEqual([android?.names, android?.checksumFile], [[names[0]], "MOBILE-SHA256SUMS.txt"]);
  assert.deepEqual([ios?.names, ios?.checksumFile], [[names[1]], "IOS-SHA256SUMS.txt"]);
  assert.ok(android?.checksums.includes(names[0]) && !android.checksums.includes(names[1]));
  assert.ok(ios?.checksums.includes(names[1]) && !ios.checksums.includes(names[0]));
});
test("the Android files are published without waiting for the iPhone file, whose arrival changes nothing public", t => {
  const { dir, names } = fixture(t);
  const ipa = fs.readFileSync(path.join(dir, names[1]));
  fs.unlinkSync(path.join(dir, names[1]));
  const before = prepareMobileAssets(dir, "1.6.0", "android");
  assert.deepEqual(before.map(group => group.names), [[names[0]]]);
  assert.deepEqual(prepareMobileAssets(dir, "1.6.0"), before);
  // The iPhone file arrives with a list of its own; the release's first list doesn't know it.
  fs.writeFileSync(path.join(dir, "SHA256SUMS.txt"), before[0]?.checksums ?? "");
  fs.writeFileSync(path.join(dir, names[1]), ipa);
  assert.throws(() => prepareMobileAssets(dir, "1.6.0"), /Source checksum mismatch/);
  fs.writeFileSync(path.join(dir, "IOS-SHA256SUMS.txt"), `${crypto.createHash("sha256").update(ipa).digest("hex")}  ${names[1]}\n`);
  assert.deepEqual(prepareMobileAssets(dir, "1.6.0")[0], before[0]);
  fs.unlinkSync(path.join(dir, names[0]));
  assert.deepEqual(prepareMobileAssets(dir, "1.6.0", "ios").map(group => group.names), [[names[1]]]);
});
test("mobile publishing needs the file it was asked for, and nothing else", t => {
  const { dir, names } = fixture(t);
  assert.throws(() => prepareMobileAssets(dir, "1.6.0", "android"), /Unexpected mobile asset/);
  assert.throws(() => prepareMobileAssets(dir, "1.6.0", "ios"), /Unexpected mobile asset/);
  fs.unlinkSync(path.join(dir, names[0]));
  assert.throws(() => prepareMobileAssets(dir, "1.6.0"), /Missing required mobile asset: \.apk/);
  fs.unlinkSync(path.join(dir, names[1]));
  assert.throws(() => prepareMobileAssets(dir, "1.6.0", "ios"), /Missing required mobile asset: \.ipa/);
});
test("the newest app file is found by version, past releases without one", () => {
  const release = (tag_name: string, file: string, draft = false) => ({ tag_name, draft, assets: [{ name: file }] });
  const releases = [release("v1.10.0", "a.apk"), release("v1.9.0", "a.ipa"), release("v1.8.0", "a.ipa"), release("v1.11.0", "a.ipa", true), release("ios-build/2", "a.ipa")];
  assert.equal(newestWith(releases, ".ipa")?.tag_name, "v1.9.0");
  assert.equal(newestWith([...releases, release("v1.12.0", "a.ipa")], ".ipa")?.tag_name, "v1.12.0");
  assert.equal(newestWith(releases, ".aab"), undefined);
});
test("mobile publishing rejects a changed or wrong-version binary", t => {
  const { dir, names } = fixture(t);
  assert.throws(() => prepareMobileAssets(dir, "1.6.1"), /Unexpected mobile asset/);
  fs.appendFileSync(path.join(dir, names[0]), "changed");
  assert.throws(() => prepareMobileAssets(dir, "1.6.0"), /Source checksum mismatch/);
});
test("mobile publishing refuses extra source files", t => {
  const { dir } = fixture(t);
  fs.writeFileSync(path.join(dir, "private-source.js"), "source");
  assert.throws(() => prepareMobileAssets(dir, "1.6.0"), /Unexpected mobile asset/);
});
