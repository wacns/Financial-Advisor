import { AppState, Linking, Platform } from "react-native";
import Constants from "expo-constants";
import { requireNativeModule } from "expo-modules-core";
import * as Updates from "expo-updates";
import {
  IOS_INSTALL_PAGE,
  isNewer,
  latestMobileRelease,
} from "../domain/releases.ts";
import type { MobileRelease } from "../domain/releases.ts";
import type {
  FinancialAdvisorNative,
  Satisfies,
  UpdateStatus,
  Updates as UpdatesContract,
} from "./contracts.ts";
import type * as Self from "./updates.native.ts";
const CHECK_EVERY = 6 * 60 * 60 * 1000;
// The version of the running JavaScript. After an in-app update it is that update's version, so
// a new APK or IPA is only announced when this phone does not already have what is in it.
const installed = Constants.expoConfig?.version;
let status: UpdateStatus = {
  state: "idle",
  message: "Small updates download by themselves. You are told here when a new app version is out.",
  ...(installed ? { version: installed } : {}),
};
let release: MobileRelease | null = null;
let running: Promise<UpdateStatus> | null = null;
let checkedAt = 0;
let automatic = false;
const listeners = new Set<(status: UpdateStatus) => void>();
function publish(state: string, message: string, latest?: string): UpdateStatus {
  status = {
    state,
    message,
    ...(installed ? { version: installed } : {}),
    ...(latest ? { latest } : {}),
  };
  listeners.forEach((callback) => callback(status));
  return status;
}
const native = () => requireNativeModule<FinancialAdvisorNative>("FinancialAdvisorNative");
function insideLiveContainer(): boolean {
  try {
    return Platform.OS === "ios" && native().insideLiveContainer === true;
  } catch {
    return false;
  }
}
/** Downloads an update this installed app can run. False means there is none. */
async function downloadCompatible(): Promise<boolean> {
  if (!Updates.isEnabled) return false;
  const result = await Updates.checkForUpdateAsync();
  if (!result.isAvailable && !result.isRollBackToEmbedded) return false;
  await Updates.fetchUpdateAsync();
  return true;
}
function availableMessage(): string {
  if (Platform.OS !== "ios")
    return "A new version is available. Download it, then open the file to install it over this one.";
  return insideLiveContainer()
    ? "A new version is available. Save your work first: the app closes and Safari opens the install page."
    : "A new version is available. The install page opens in Safari.";
}
async function check(): Promise<UpdateStatus> {
  const [compatible, latest] = await Promise.allSettled([
    downloadCompatible(),
    latestMobileRelease(),
  ]);
  // The in-app update goes first: it may already contain what the new app version has.
  if (compatible.status === "fulfilled" && compatible.value) {
    checkedAt = Date.now();
    return publish("ready", "Update downloaded. Save your work before restarting.");
  }
  if (latest.status === "fulfilled" && latest.value && isNewer(latest.value.version, installed)) {
    checkedAt = Date.now();
    release = latest.value;
    return publish("available", availableMessage(), release.version);
  }
  if (compatible.status === "rejected" || latest.status === "rejected")
    throw Error("Could not check for updates.");
  checkedAt = Date.now();
  return publish("current", "You have the latest version.");
}
export async function updateStatus(): Promise<UpdateStatus> {
  return status;
}
export function checkUpdate(): Promise<UpdateStatus> {
  running ??= check().finally(() => {
    running = null;
  });
  return running;
}
export async function installUpdate(): Promise<void> {
  if (status.state !== "available" || !release) return Updates.reloadAsync();
  if (Platform.OS !== "ios") return void (await Linking.openURL(release.android.url));
  if (insideLiveContainer() && (await native().openAndClose?.(IOS_INSTALL_PAGE))) return;
  await Linking.openURL(IOS_INSTALL_PAGE);
}
// Checks shortly after opening, then when the app comes back after six hours. A failed check
// stays silent and is tried again the next time the app comes back.
function checkQuietly() {
  if (status.state === "ready" || Date.now() - checkedAt < CHECK_EVERY) return;
  checkUpdate().catch(() => {});
}
function startAutomaticChecks() {
  if (automatic || __DEV__) return;
  automatic = true;
  setTimeout(checkQuietly, 5000);
  AppState.addEventListener("change", (state) => {
    if (state === "active") checkQuietly();
  });
}
export function subscribeUpdates(callback: (status: UpdateStatus) => void): () => void {
  listeners.add(callback);
  startAutomaticChecks();
  return () => {
    listeners.delete(callback);
  };
}
// Compile-time check that this module matches the updates contract.
export type UpdatesCheck = Satisfies<UpdatesContract, typeof Self>;
