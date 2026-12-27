// Which phone version is the newest, read from the public downloads repository. The release
// scripts write this feed; the phone app and the iPhone install page read it.
import { field } from "../guards.ts";
export const RELEASES_REPOSITORY = "wacns/financial-advisor-releases";
export const RELEASES_PAGE = `https://github.com/${RELEASES_REPOSITORY}/releases`;
export const MOBILE_FEED_URL = `https://raw.githubusercontent.com/${RELEASES_REPOSITORY}/main/updates/mobile.json`;
/** The page that hands the IPA to LiveContainer (install-ios.html). */
export const IOS_INSTALL_PAGE =
  "https://financial-advisor-partner.vercel.app/install-ios.html";
export type MobileInstaller = { url: string; size: number; sha256: string };
export type MobileRelease = {
  version: string;
  android: MobileInstaller;
  ios: MobileInstaller;
};
const versionPattern = /^\d+\.\d+\.\d+$/;
/** Compares x.y.z versions number by number. Anything that is not x.y.z is never newer. */
export function isNewer(candidate: unknown, installed: unknown): boolean {
  if (typeof candidate !== "string" || typeof installed !== "string") return false;
  if (!versionPattern.test(candidate) || !versionPattern.test(installed)) return false;
  const have = installed.split(".").map(Number);
  for (const [index, part] of candidate.split(".").map(Number).entries()) {
    const other = have[index] ?? 0;
    if (part !== other) return part > other;
  }
  return false;
}
function installer(value: unknown, extension: "apk" | "ipa"): MobileInstaller {
  const url = field(value, "url"),
    size = field(value, "size"),
    sha256 = field(value, "sha256");
  // Only this app's own files in the downloads repository are ever opened.
  const allowed = new RegExp(
    `^https://github\\.com/${RELEASES_REPOSITORY}/releases/download/v\\d+\\.\\d+\\.\\d+/FinancialAdvisor-[\\w.-]+\\.${extension}$`,
  );
  if (typeof url !== "string" || !allowed.test(url)) throw Error(`Invalid ${extension} address.`);
  if (typeof size !== "number" || !Number.isSafeInteger(size) || size <= 0)
    throw Error(`Invalid ${extension} size.`);
  if (typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256))
    throw Error(`Invalid ${extension} checksum.`);
  return { url, size, sha256 };
}
/** Checks the feed's shape. Throws when anything in it is not what the release scripts write. */
export function mobileRelease(value: unknown): MobileRelease {
  const version = field(value, "version");
  if (typeof version !== "string" || !versionPattern.test(version))
    throw Error("Invalid release version.");
  return {
    version,
    android: installer(field(value, "android"), "apk"),
    ios: installer(field(value, "ios"), "ipa"),
  };
}
/** Reads the feed. Null means no phone release has been announced yet. */
export async function latestMobileRelease(
  request: typeof fetch = fetch,
): Promise<MobileRelease | null> {
  const response = await request(MOBILE_FEED_URL, { cache: "no-store" });
  if (response.status === 404) return null;
  if (!response.ok) throw Error("Could not read the latest version.");
  return mobileRelease(await response.json());
}
/** The link that makes LiveContainer (3.3.0 or later) download and install an IPA. */
export const liveContainerLink = (url: string): string =>
  `livecontainer://install?url=${encodeURIComponent(url)}`;
