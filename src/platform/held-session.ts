import type { Session, SupportedStorage, User } from "@supabase/supabase-js";
import { field } from "../guards.ts";

/** The name supabase-js itself gives the session of a project, so nobody is signed out by it. */
export const sessionKey = (url: string) => `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
/**
 * The person whose session is stored here, or null. The client is not asked: when the session has to
 * be renewed and there is no connection, it tries for half a minute and then answers that there is
 * none. Whether the session still counts, only the service can tell.
 */
export async function heldUser(storage: SupportedStorage, key: string): Promise<User | null> {
  const text = await storage.getItem(key);
  if (!text) return null;
  try {
    // TS-ESCAPE: the session is written by supabase-js, and what is needed of it is checked here.
    const session: Session | null = JSON.parse(text);
    return session?.refresh_token && typeof field(session.user, "id") === "string" ? session.user : null;
  } catch {
    return null;
  }
}
/**
 * Ends the session on this device. When it has to be renewed first and there is no connection, the
 * client's own sign-out leaves it, so the next start would open the workspace again.
 */
export const forgetSession = async (storage: SupportedStorage, key: string): Promise<void> => {
  await storage.removeItem(key);
};
