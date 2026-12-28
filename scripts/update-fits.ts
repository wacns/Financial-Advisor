// Tells whether an update over the internet, made from this commit, fits the newest released app file.
// Every app file carries a fingerprint of its built-in parts, and installs only updates that have the
// same one. Usage: update-fits.ts ios|android. Reads GitHub and prints; publishes nothing.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { newestWith } from "./mobile-assets.ts";
import { trustedJson } from "./trusted.ts";
import type { ReleaseWithAssets } from "./github-types.ts";
const kinds = {
  ios: { ending: ".ipa", fingerprint: "Payload/*.app/EXUpdates.bundle/fingerprint" },
  android: { ending: ".apk", fingerprint: "assets/fingerprint" },
};
const platform = process.argv[2];
if (platform !== "ios" && platform !== "android") throw Error("Say which platform: ios or android");
const repository = process.env.GITHUB_REPOSITORY || "wacns/Financial-Advisor";
const run = (command: string, ...args: string[]) => execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 64 * 1024 * 1024 });
const { ending, fingerprint } = kinds[platform];
const release = newestWith(trustedJson<ReleaseWithAssets[]>(run("gh", "api", `repos/${repository}/releases?per_page=100`)), ending);
let released = "";
if (release) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "fa-update-fits-"));
  run("gh", "release", "download", release.tag_name, "--repo", repository, "--pattern", `*${ending}`, "--dir", directory);
  const [file = ""] = fs.readdirSync(directory);
  released = run("unzip", "-p", path.join(directory, file), fingerprint).trim();
  fs.rmSync(directory, { recursive: true, force: true });
  if (!/^[a-f0-9]{40}$/.test(released)) throw Error(`No fingerprint in ${file}`);
}
const printed = run("npx", "expo-updates", "fingerprint:generate", "--platform", platform);
const { hash } = trustedJson<{ hash: string }>(printed.slice(printed.indexOf("{")));
if (!/^[a-f0-9]{40}$/.test(hash)) throw Error("Expo returned no fingerprint for this commit");
const fits = hash === released;
const message = `${platform}: an update from this commit ${fits ? "fits" : "does not fit"} the newest app file (${release?.tag_name ?? "none released"}, ${released || "no fingerprint"}; this commit ${hash}).`;
console.log(message);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${message}\n\n`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${platform}=${fits}\n`);
