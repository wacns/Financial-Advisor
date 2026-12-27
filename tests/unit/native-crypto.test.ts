import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";
import { createClient } from "@supabase/supabase-js";
import { finishNativeAuth, startGoogleSignIn, NATIVE_AUTH_REDIRECT } from "../../src/auth.ts";
import { createSecureStorage } from "../../src/platform/secure-storage.ts";

// Hermes, the engine in the phone apps, has no crypto object. Remove Node's, then load the app's
// real polyfill over a stand-in for the native expo-crypto module, and run the real Supabase
// client on the result. Mocking the client is how the missing getRandomValues went unnoticed.
const stubs: Record<string, string> = {
  "react-native-url-polyfill/auto": "",
  "expo-crypto": `
    import { webcrypto } from "node:crypto";
    export const CryptoDigestAlgorithm = { SHA1: "SHA-1", SHA256: "SHA-256" };
    export const randomUUID = () => webcrypto.randomUUID();
    export const getRandomValues = (array) => webcrypto.getRandomValues(array);
    export const digest = (algorithm, data) => webcrypto.subtle.digest(algorithm, data);
  `,
};
registerHooks({
  resolve(specifier, context, next) {
    const source = stubs[specifier];
    if (source === undefined) return next(specifier, context);
    return { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true };
  },
});
Object.defineProperty(globalThis, "crypto", {
  value: undefined,
  writable: true,
  configurable: true,
});
await import(new URL("../../src/platform/polyfills.native.ts", import.meta.url).href);

type Body = Record<string, unknown>;
function phoneClient() {
  const saved = new Map<string, string>();
  const requests: { url: URL; body: Body }[] = [];
  const store = {
    getItemAsync: async (key: string) => saved.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void saved.set(key, value),
    deleteItemAsync: async (key: string) => void saved.delete(key),
  };
  const user = { id: "00000000-0000-4000-8000-000000000000", aud: "authenticated" };
  const client = createClient("https://example.supabase.co", "publishable-key", {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: false,
      storage: createSecureStorage(store, () => crypto.randomUUID()),
    },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        requests.push({ url, body: JSON.parse(String(init?.body)) });
        return Response.json(
          url.pathname.endsWith("/token")
            ? { access_token: "access", refresh_token: "refresh", token_type: "bearer", expires_in: 3600, user }
            : user,
        );
      },
    },
  });
  return { client, requests };
}
const s256 = (verifier: unknown) =>
  createHash("sha256").update(String(verifier)).digest("base64url");

test("Google sign-in on a phone starts and finishes with a random SHA-256 PKCE challenge", async () => {
  const challenges = new Set<string | null>();
  for (let attempt = 0; attempt < 2; attempt++) {
    const { client, requests } = phoneClient();
    let opened: URL | undefined;
    await startGoogleSignIn(client, null, {
      open: async (url) => {
        opened = new URL(url);
      },
    });
    assert.equal(opened?.searchParams.get("redirect_to"), NATIVE_AUTH_REDIRECT);
    assert.equal(opened?.searchParams.get("code_challenge_method"), "s256");
    const challenge = opened?.searchParams.get("code_challenge") ?? null;
    challenges.add(challenge);

    assert.equal(await finishNativeAuth(client, `${NATIVE_AUTH_REDIRECT}?code=one-use`), true);
    assert.equal(requests[0]?.body.auth_code, "one-use");
    assert.match(String(requests[0]?.body.code_verifier), /^[0-9a-f]{112}$/);
    assert.equal(s256(requests[0]?.body.code_verifier), challenge);
  }
  assert.equal(challenges.size, 2);
});

test("email sign-up on a phone sends a PKCE challenge its confirmation link can finish", async () => {
  const { client, requests } = phoneClient();
  const { error } = await client.auth.signUp({
    email: "person@example.com",
    password: "a-long-password",
    options: { emailRedirectTo: NATIVE_AUTH_REDIRECT },
  });
  assert.equal(error, null);
  assert.equal(requests[0]?.url.searchParams.get("redirect_to"), NATIVE_AUTH_REDIRECT);
  assert.equal(requests[0]?.body.code_challenge_method, "s256");

  assert.equal(await finishNativeAuth(client, `${NATIVE_AUTH_REDIRECT}?code=from-email`), true);
  assert.equal(s256(requests[1]?.body.code_verifier), requests[0]?.body.code_challenge);
});

test("the phone digest refuses algorithms the device does not offer", async () => {
  await assert.rejects(crypto.subtle.digest("SHA-3", new Uint8Array(1)), /SHA-3/);
});
