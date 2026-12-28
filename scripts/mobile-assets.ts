import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { ReleaseWithAssets } from "./github-types.ts";
// The iPhone file needs a Mac, so it can join a release later than the Android files. Each platform
// therefore has its own public checksum list: adding one never changes a list that is already public.
const platforms = {
  android: { files: "android-(?:preview|release)\\.(?:apk|aab)", needs: ".apk", checksumFile: "MOBILE-SHA256SUMS.txt" },
  ios: { files: "ios-unsigned\\.ipa", needs: ".ipa", checksumFile: "IOS-SHA256SUMS.txt" },
};
/** The private release's lists. In older releases the first one covers the iPhone file as well. */
const sourceLists = ["SHA256SUMS.txt", "IOS-SHA256SUMS.txt"];
/** "all" is the Android files, plus the iPhone file if the release already has it. */
export type MobileSelection = "android" | "ios" | "all";
export const isMobileSelection = (value: string): value is MobileSelection => ["android", "ios", "all"].includes(value);
export function prepareMobileAssets(directory: string, version: string, selection: MobileSelection = "all") {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error("Invalid mobile version");
  const expected = new Map(sourceLists.filter(list => fs.existsSync(path.join(directory, list))).flatMap(list => fs.readFileSync(path.join(directory, list), "utf8").trim().split("\n")).map(line => {
    const match = line.match(/^([a-f0-9]{64})  (.+)$/);
    if (!match) throw Error("Invalid source checksums");
    return [match[2], match[1]];
  }));
  const wanted = selection === "all" ? [platforms.android, platforms.ios] : [platforms[selection]];
  const pattern = new RegExp(`^FinancialAdvisor-${version.replaceAll(".", "\\.")}-(?:${wanted.map(platform => platform.files).join("|")})$`);
  const names = fs.readdirSync(directory).filter(name => !sourceLists.includes(name)).sort();
  const lines = new Map(names.map(name => {
    if (!pattern.test(name) || !fs.lstatSync(path.join(directory, name)).isFile()) throw Error(`Unexpected mobile asset: ${name}`);
    const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(directory, name))).digest("hex");
    if (expected.get(name) !== hash) throw Error(`Source checksum mismatch: ${name}`);
    return [name, `${hash}  ${name}\n`];
  }));
  const required = selection === "ios" ? platforms.ios : platforms.android;
  if (!names.some(name => name.endsWith(required.needs))) throw Error(`Missing required mobile asset: ${required.needs}`);
  return wanted.map(platform => {
    const own = names.filter(name => new RegExp(`-${platform.files}$`).test(name));
    return { names: own, checksumFile: platform.checksumFile, checksums: own.map(name => lines.get(name)).join("") };
  }).filter(group => group.names.length > 0);
}
/** The newest published release that has a file with this ending, such as ".ipa". */
export function newestWith(releases: ReleaseWithAssets[], ending: string) {
  return releases
    .filter(release => !release.draft && /^v\d+\.\d+\.\d+$/.test(release.tag_name) && release.assets.some(asset => asset.name.endsWith(ending)))
    .sort((a, b) => b.tag_name.localeCompare(a.tag_name, "en", { numeric: true }))[0];
}
