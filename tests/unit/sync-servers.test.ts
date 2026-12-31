import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cloudServer, demoServer } from "../../src/application/sync-servers.ts";
import { Refused, SessionOver, type SavedWorkspace } from "../../src/application/sync.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { demoState } from "../../src/finance.ts";
import { DEMO_STORAGE_KEY } from "../../src/locale.ts";
import { heldUser, forgetSession, sessionKey } from "../../src/platform/held-session.ts";
import { fake } from "../support.ts";

const sam = "11111111-1111-4111-8111-111111111111",
  laila = "22222222-2222-4222-8222-222222222222";
const session = (id: string, seconds = 3600) => {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url"),
    expires_at = Math.floor(Date.now() / 1000) + seconds;
  return JSON.stringify({
    access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: id, exp: expires_at })}.c2ln`,
    refresh_token: "refresh",
    token_type: "bearer",
    expires_in: seconds,
    expires_at,
    user: { id, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" },
  });
};
type Answer = { status: number; json: unknown } | "unreached";
/** The real client, with a stored session and answers in place of the network. */
const address = "https://test.supabase.co";
function cloud(stored: string | null, answer: (request: { method: string; url: URL; body: unknown }) => Answer) {
  const requests: { method: string; url: URL; body: unknown }[] = [],
    storage = new Map<string, string>();
  const kept = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
  };
  // Without a storageKey, to see that the phone's is the client's own.
  const client = createClient(address, "sb_publishable_test", {
    auth: { persistSession: true, autoRefreshToken: false, storage: kept },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input)),
          body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null,
          request = { method: init?.method ?? "GET", url, body };
        requests.push(request);
        const given = answer(request);
        if (given === "unreached") throw TypeError("Failed to fetch");
        return new Response(JSON.stringify(given.json), { status: given.status });
      },
    },
  });
  const signIn = (value: string | null) => (value ? storage.set(sessionKey(address), value) : storage.delete(sessionKey(address)));
  signIn(stored);
  return { server: cloudServer(client, sam), client, storage: kept, requests, signIn };
}
const next: SavedWorkspace = { ...normalizeWorkspace(demoState()), savedChanges: [{ at: 0, older: [] }, "a"] };
const passing = (error: unknown) => error instanceof Error && !(error instanceof Refused);

test("a person's row is read and written with their id", async () => {
  const { server, requests } = cloud(session(sam), ({ method }) =>
    method === "GET" ? { status: 200, json: [{ data: { currency: "BHD" } }] } : { status: 201, json: null },
  );
  assert.deepEqual(await server.read(), { currency: "BHD" });
  assert.equal(await server.write(next, null), true);
  assert.deepEqual(requests.map(({ method }) => method), ["GET", "POST"]);
  assert.equal(requests[0]?.url.searchParams.get("user_id"), `eq.${sam}`);
  assert.equal(requests[1]?.url.searchParams.get("on_conflict"), "user_id");
  assert.deepEqual(requests[1]?.body, JSON.parse(JSON.stringify({ user_id: sam, data: next })));
});
test("a missing connection and a server out of order are tried again later, and asked only once here", async () => {
  for (const answer of ["unreached", { status: 503, json: { message: "down" } }, { status: 429, json: {} }] as const) {
    const { server, requests } = cloud(session(sam), () => answer);
    await assert.rejects(server.read(), passing);
    await assert.rejects(server.write(next, null), passing);
    assert.equal(requests.length, 2);
  }
});
test("a refusal is not taken for a missing connection", async () => {
  for (const [status, code, text] of [
    [403, "42501", /row-level security/],
    [401, "PGRST301", /session has ended/],
    [400, "23514", /row-level security/],
  ] as const) {
    const { server } = cloud(session(sam), () => ({
      status,
      json: { code, message: "new row violates row-level security policy" },
    }));
    await assert.rejects(server.write(next, null), (error) => error instanceof Refused && text.test(error.message));
  }
});
test("nothing is asked while nobody or someone else is signed in", async () => {
  for (const other of [null, session(laila)]) {
    const { server, requests } = cloud(other, () => ({ status: 200, json: [] }));
    await assert.rejects(server.read(), Refused);
    assert.equal(requests.length, 0);
  }
});
test("no row is believed only while the same person is still signed in", async () => {
  const empty = cloud(session(sam), () => ({ status: 200, json: [] }));
  assert.equal(await empty.server.read(), null);
  const switched = cloud(session(sam), () => {
    switched.signIn(session(laila));
    return { status: 200, json: [] };
  });
  await assert.rejects(switched.server.read(), Refused);
});
test("a session that cannot be renewed without a connection is no refusal", async () => {
  // The client itself tries for half a minute first, so its answer is given here at once.
  for (const [name, status, check] of [
    ["AuthRetryableFetchError", 0, passing],
    ["AuthApiError", 400, (error: unknown) => error instanceof Refused],
  ] as const) {
    const client = fake<SupabaseClient>({
      auth: { getSession: async () => ({ data: { session: null }, error: Object.assign(Error("No"), { name, status }) }) },
    });
    await assert.rejects(cloudServer(client, sam).read(), check);
  }
});
test("whose session is on the device is known without asking, also when it has to be renewed", async (t) => {
  // The client starts to renew an old one by itself, and would go on doing so after the test.
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });
  for (const seconds of [3600, -3600]) {
    const { storage, requests } = cloud(session(sam, seconds), () => "unreached");
    assert.equal((await heldUser(storage, sessionKey(address)))?.id, sam);
    assert.equal(requests.length, 0);
  }
  for (const stored of [null, "{ damaged", "null", "{}", JSON.stringify({ refresh_token: "a" })]) {
    const { storage } = cloud(stored, () => "unreached");
    assert.equal(await heldUser(storage, sessionKey(address)), null);
  }
});
test("only an answer of the sign-in service ends a session", async () => {
  const user = { id: sam, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" },
    over = (error: unknown) => error instanceof SessionOver;
  for (const [stored, answer, check] of [
    [session(sam), "unreached", passing],
    [session(sam), { status: 503, json: { message: "down" } }, passing],
    [session(sam), { status: 500, json: { message: "down" } }, passing],
    [session(sam), { status: 429, json: { message: "slow down" } }, passing],
    [session(sam), { status: 401, json: { message: "invalid JWT" } }, over],
    [session(sam), { status: 403, json: { error_code: "session_not_found", message: "gone" } }, over],
    [session(sam), { status: 200, json: { ...user, id: laila } }, over],
    [null, "unreached", over],
    // The session has to be renewed, and the service refuses that.
    [session(sam, -3600), { status: 400, json: { error_code: "refresh_token_not_found", message: "gone" } }, over],
  ] as const) {
    const { server } = cloud(stored, () => answer);
    await assert.rejects(async () => server.confirm?.(), check, JSON.stringify(answer));
  }
  const { server } = cloud(session(sam), () => ({ status: 200, json: user }));
  await server.confirm?.();
});
test("a session that cannot be renewed without a connection stays, and is no refusal", { timeout: 60_000 }, async (t) => {
  // The client waits longer and longer between its tries, for half a minute in all.
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });
  const { server, storage } = cloud(session(sam, -3600), () => "unreached"),
    outcome = Promise.resolve(server.confirm?.()).then(
      () => "confirmed",
      (error: unknown) => error,
    );
  for (let i = 0; i < 60; i++) {
    await new Promise((done) => setImmediate(done));
    t.mock.timers.tick(1000);
  }
  assert.ok(passing(await outcome), String(await outcome));
  assert.equal((await heldUser(storage, sessionKey(address)))?.id, sam);
});
test("signing out without a connection ends an old session on the device too", { timeout: 60_000 }, async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });
  const { client, storage } = cloud(session(sam, -3600), () => "unreached");
  let answer: Awaited<ReturnType<typeof client.auth.signOut>> | null = null;
  void client.auth.signOut().then((result) => (answer = result));
  for (let i = 0; i < 60; i++) {
    await new Promise((done) => setImmediate(done));
    t.mock.timers.tick(1000);
  }
  assert.ok(answer);
  // This is why it is removed here: the client gives up and leaves it, and it would count again.
  assert.equal((await heldUser(storage, sessionKey(address)))?.id, sam);
  await forgetSession(storage, sessionKey(address));
  assert.equal(await heldUser(storage, sessionKey(address)), null);
});
test("the demo is saved on the device, and stays when the storage is emptied meanwhile", async () => {
  const values = new Map<string, string>(),
    demo = demoServer({
      get: async (key) => values.get(key) ?? null,
      set: async (key, value) => void values.set(key, value),
      remove: async (key) => void values.delete(key),
    });
  assert.equal(await demo.read(), null);
  values.set(DEMO_STORAGE_KEY, "{ damaged");
  assert.equal(await demo.read(), null);
  await demo.write(next, null);
  assert.deepEqual(await demo.read(), JSON.parse(JSON.stringify(next)));
  values.clear();
  assert.deepEqual(await demo.read(), next);
  const full = demoServer({ get: async () => null, set: async () => Promise.reject(Error("Quota exceeded")), remove: async () => {} });
  await assert.rejects(full.write(next, null), Refused);
});
