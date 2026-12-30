// Where a workspace is saved: a person's row on the server, or the demo on this device.
import type { SupabaseClient } from "@supabase/supabase-js";
import { errorMessage, field } from "../guards.ts";
import { DEMO_STORAGE_KEY } from "../locale.ts";
import type { Preferences } from "../notifications.ts";
import { databaseError } from "../service-errors.ts";
import { Refused, SessionOver } from "./sync.ts";
import type { Server } from "./sync.ts";

const table = "northline_workspaces";
/** A request that takes longer is given up, and its result is unknown. */
const limits = { read: 30_000, write: 90_000 };
const unreached = () => Error("Failed to fetch"),
  sessionOver = () => new SessionOver("Your session has ended. Sign in again.");

async function limited<T>(ms: number, task: (signal: AbortSignal) => PromiseLike<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(unreached());
        }, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
/** Whether asking again later can help: the service was not reached, is busy or is out of order. */
const passing = (status: unknown) =>
  typeof status !== "number" || status === 0 || status === 408 || status === 425 || status === 429 || status >= 500;
/** The problem of an answer. Its status is read first: databaseError leaves only a text. */
function problem(error: unknown, status: number): Error {
  if (passing(status)) return unreached();
  if (status === 401) return sessionOver();
  return new Refused(
    errorMessage(databaseError(error)) ?? "The request could not be completed. Please try again.",
  );
}
/**
 * Whether the sign-in service was not reached or gave no real answer, which says nothing about the
 * session. A session that changed during the question is asked about again.
 */
const noAnswer = (error: unknown) =>
  ["AuthRetryableFetchError", "AuthRefreshDiscardedError"].includes(String(field(error, "name"))) ||
  passing(field(error, "status"));
/** The row of one person. Nothing is read or written while anyone else is signed in. */
export function cloudServer(client: SupabaseClient, owner: string): Server {
  // Without a session the client asks as a visitor, who sees no row at all.
  async function signedIn() {
    const { data, error } = await client.auth.getSession();
    if (data.session?.user.id === owner) return;
    if (!data.session && error && noAnswer(error)) throw unreached();
    throw sessionOver();
  }
  return {
    confirm: () =>
      limited(limits.read, async () => {
        const { data, error } = await client.auth.getUser();
        if (data.user?.id === owner) return;
        if (!data.user && error && noAnswer(error)) throw unreached();
        throw sessionOver();
      }),
    read: () =>
      limited(limits.read, async (signal) => {
        await signedIn();
        const { data, error, status } = await client
          .from(table)
          .select("data")
          .eq("user_id", owner)
          // The pauses between tries are made here, where they can be seen.
          .retry(false)
          .abortSignal(signal)
          .maybeSingle();
        if (error) throw problem(error, status);
        const row: unknown = data?.data ?? null;
        // Someone else can have signed in meanwhile, who may not see this row.
        if (row === null) await signedIn();
        return row;
      }),
    write: (next) =>
      limited(limits.write, async (signal) => {
        const { error, status } = await client
          .from(table)
          .upsert({ user_id: owner, data: next }, { onConflict: "user_id" })
          .abortSignal(signal);
        if (error) throw problem(error, status);
        return true;
      }),
  };
}
/** The demo of this device. Other tabs share it. */
export function demoServer(preferences: Preferences): Server {
  // What was there last stays, should the browser's storage be emptied meanwhile.
  let known: unknown = null;
  const stored = async (): Promise<unknown> => {
    try {
      // String() is the same conversion JSON.parse applies to a stored null.
      return JSON.parse(String(await preferences.get(DEMO_STORAGE_KEY))) || null;
    } catch {
      return null;
    }
  };
  return {
    async read() {
      return (known = (await stored()) ?? known);
    },
    async write(next) {
      try {
        await preferences.set(DEMO_STORAGE_KEY, JSON.stringify(next));
      } catch (error) {
        throw new Refused(errorMessage(error) ?? "The request could not be completed. Please try again.");
      }
      known = next;
      return true;
    },
  };
}
