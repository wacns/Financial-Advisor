import { finishAuthRedirect, startGoogleSignIn, startChatGPTSignIn, NATIVE_AUTH_REDIRECT } from "../auth.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { say } from "../sentences.ts";
import { forgetSession as forgetSessionIn, sessionKey } from "./held-session.ts";
import type { Messaging, Preferences } from "../notifications.ts";
import type { Runtime, Satisfies } from "./contracts.ts";
import type * as Self from "./runtime.web.ts";
const desktop = globalThis.financialAdvisorDesktop;
import publicClient from "../public-client.json";
export const native = false;
export const platform = desktop ? "desktop" : "web";
export const clientConfig = {
  url: import.meta.env.VITE_SUPABASE_URL || publicClient.url,
  key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || publicClient.key,
};
export const authOptions: Runtime["authOptions"] = { flowType: "pkce", detectSessionInUrl: false };
export const preferences: Preferences = {
  async get(key) {
    return localStorage.getItem(key);
  },
  async set(key, value) {
    localStorage.setItem(key, value);
  },
  async remove(key) {
    localStorage.removeItem(key);
  },
};
// localStorage is not encrypted, in the desktop app either, so unsaved changes stay in memory and
// guardClose asks before they are lost.
export const unsavedStore: Runtime["unsavedStore"] = null;
// Nor is a copy of the workspace kept, so a browser and the desktop app open it from the server.
export const copyStore: Runtime["copyStore"] = null;
export const heldUser: Runtime["heldUser"] = async () => null;
export const forgetSession: Runtime["forgetSession"] = async () => {
  if (clientConfig.url) await forgetSessionIn(localStorage, sessionKey(clientConfig.url));
};
export function currentRoute(): string {
  return location.hash.replace(/^#\/?/, "") || "login";
}
export function navigate(route: string): void {
  location.hash = `/${route}`;
}
export function subscribeRoutes(callback: () => void): () => void {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}
// Told only when it changes: a page that opens is in front.
export function subscribeActive(callback: (active: boolean) => void): () => void {
  const tell = () => callback(document.visibilityState === "visible");
  document.addEventListener("visibilitychange", tell);
  return () => document.removeEventListener("visibilitychange", tell);
}
export function subscribeOnline(callback: () => void): () => void {
  window.addEventListener("online", callback);
  return () => window.removeEventListener("online", callback);
}
/** How long a second attempt to close the desktop app counts as an answer. */
const closeAgain = 15_000;
export function guardClose(stopped: () => void): () => void {
  let last = -Infinity;
  const ask = (event: BeforeUnloadEvent) => {
    if (desktop) {
      // Electron shows no question here: it only keeps the window open.
      if (Date.now() - last < closeAgain) return;
      last = Date.now();
      stopped();
    }
    event.preventDefault();
  };
  window.addEventListener("beforeunload", ask);
  return () => window.removeEventListener("beforeunload", ask);
}
export function subscribeAuthLinks(callback: (url: string) => void): () => void {
  if (desktop) {
    const stop = desktop.onAuthLink(callback);
    desktop.consumeAuthLink().then((url) => { if (url) callback(url); }).catch(() => {});
    return stop;
  }
  return () => {};
}
export function finishRedirect(client: SupabaseClient | null): Promise<boolean> {
  return finishAuthRedirect(client, location, history);
}
export function googleSignIn(client: SupabaseClient | null): Promise<void> {
  return startGoogleSignIn(client, location, desktop ? { open: desktop.openAuth } : undefined);
}
export function chatgptSignIn(
  client: SupabaseClient | null,
  enabled: boolean,
  link = false,
): Promise<void> {
  return startChatGPTSignIn(client, location, desktop ? { open: desktop.openAuth } : undefined, enabled, link);
}
export function emailRedirect(): string {
  if (desktop) return NATIVE_AUTH_REDIRECT;
  return new URL(location.pathname, location.origin).href;
}
export async function getMessaging(): Promise<Messaging> {
  throw Error("Open the installed mobile app to enable notifications.");
}
export async function exportFile(content: string, type: string, name: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function confirmReset(): Promise<boolean> {
  return window.confirm(
    say("Reset all demo changes and restore the sample workspace?"),
  );
}
// Compile-time check that this module matches the runtime contract.
export type RuntimeCheck = Satisfies<Runtime, typeof Self>;
