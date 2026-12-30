import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fake } from "../support.ts";
import { must } from "../../src/guards.ts";
import { NATIVE_AUTH_REDIRECT } from "../../src/auth.ts";
import { createCopies } from "../../src/application/sync-copy.ts";
import type { CopyStore } from "../../src/application/sync-copy.ts";
import { createSecureStorage } from "../../src/platform/secure-storage.ts";
import { fakeClock } from "./sync-phone.ts";

// Loads the phone's real runtime over stand-ins for the native modules, which can't load in Node.
// Like the real one, this Linking gives the link that opened the app every time it is asked.
// The type is spelled out because importing it would bring in React Native's global types.
type Runtime = {
  currentRoute(): string;
  navigate(route: string): void;
  subscribeAuthLinks(callback: (url: string) => void): () => void;
  finishRedirect(client: SupabaseClient | null): Promise<boolean>;
  forgetSession(): Promise<void>;
  copyStore: CopyStore;
};
const openedBy = `${NATIVE_AUTH_REDIRECT}?code=one-use`;
/** What the stand-ins below keep, and how the key was stored. */
const phone = {
  secrets: new Map<string, string>(),
  options: new Map<string, unknown>(),
  files: new Map<string, Uint8Array>(),
};
Object.assign(globalThis, { phone });
const stubs: Record<string, string> = {
  "react-native": `export const Platform = { OS: "android" }, AppState = {}, Alert = {};`,
  "@react-native-async-storage/async-storage": "export default {};",
  "expo-secure-store": `
    export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = "this device only";
    export const getItemAsync = async (key) => phone.secrets.get(key) ?? null;
    export const setItemAsync = async (key, value, options) => {
      phone.secrets.set(key, value);
      phone.options.set(key, options);
    };
    export const deleteItemAsync = async (key) => void phone.secrets.delete(key);`,
  "expo-web-browser": "",
  "expo-linking": `
    export const addEventListener = () => ({ remove() {} });
    export const getInitialURL = async () => ${JSON.stringify(openedBy)};`,
  "expo-crypto": `
    import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
    export const randomUUID = () => crypto.randomUUID();
    export const AESKeySize = { AES256: 256 };
    export class AESEncryptionKey {
      constructor(raw) { this.raw = raw; }
      static generate = async (size) => new AESEncryptionKey(randomBytes(size / 8));
      static import = async (text, encoding) => new AESEncryptionKey(Buffer.from(text, encoding));
      encoded = async (encoding) => this.raw.toString(encoding);
    }
    export class AESSealedData {
      constructor(bytes) { this.bytes = bytes; }
      static fromCombined = (bytes) => new AESSealedData(bytes);
      combined = async () => this.bytes;
    }
    const binary = (value) => {
      if (!(value instanceof Uint8Array)) throw Error("A text here has to be base64");
      return value;
    };
    export async function aesEncryptAsync(text, key, { additionalData }) {
      const nonce = randomBytes(12),
        sealing = createCipheriv("aes-256-gcm", key.raw, nonce).setAAD(binary(additionalData)),
        parts = [sealing.update(binary(text)), sealing.final()];
      return new AESSealedData(new Uint8Array(Buffer.concat([nonce, ...parts, sealing.getAuthTag()])));
    }
    export async function aesDecryptAsync({ bytes }, key, { output, additionalData }) {
      if (output !== "bytes") throw Error("Bytes are wanted");
      const opening = createDecipheriv("aes-256-gcm", key.raw, bytes.slice(0, 12))
        .setAAD(binary(additionalData))
        .setAuthTag(bytes.slice(-16));
      return new Uint8Array(Buffer.concat([opening.update(bytes.slice(12, -16)), opening.final()]));
    }`,
  "expo-file-system": `
    export const Paths = { cache: "cache" };
    export class File {
      constructor(folder, name) { this.uri = folder + "/" + name; }
      get exists() { return phone.files.has(this.uri); }
      bytes = async () => phone.files.get(this.uri);
      write = async (bytes) => void phone.files.set(this.uri, bytes);
      async move(to, { overwrite }) {
        if (to.exists && !overwrite) throw Error("There is a file already");
        phone.files.set(to.uri, phone.files.get(this.uri));
        phone.files.delete(this.uri);
        this.uri = to.uri;
      }
      delete() {
        if (!phone.files.delete(this.uri)) throw Error("No such file");
      }
    }`,
  "expo-sharing": "",
  "../public-client.json": `export default { url: "https://example.supabase.co", key: "key" };`,
};
let hooks: ReturnType<typeof registerHooks> | undefined;
before(() => {
  hooks = registerHooks({
    resolve: (specifier, context, next) =>
      specifier in stubs
        ? { url: `stub:${specifier}`, format: "module", shortCircuit: true }
        : next(specifier, context),
    load: (url, context, next) =>
      url.startsWith("stub:")
        ? {
            format: "module",
            source: must(stubs[url.slice("stub:".length)], "stub"),
            shortCircuit: true,
          }
        : next(url, context),
  });
});
after(() => hooks?.deregister());

// Asking the client for the session can take half a minute without a connection.
const offline = fake<SupabaseClient>({
  auth: { getSession: () => Promise.reject(Error("The client was asked")) },
});
const load = async () =>
  fake<Runtime>(Object(await import(new URL("../../src/platform/runtime.native.ts", import.meta.url).href)));
/** What useWorkspace does each time the app is drawn from the start. */
async function start(runtime: Runtime) {
  const links: string[] = [];
  const stop = runtime.subscribeAuthLinks((url) => links.push(url));
  await runtime.finishRedirect(offline);
  await new Promise((resolve) => setImmediate(resolve));
  stop();
  return { route: runtime.currentRoute(), links };
}

test("a phone app drawn again after a failure stays on the page the person chose", async () => {
  const runtime = await load();
  // As supabase-js stores it, but too old to be used without renewing it.
  const storage = createSecureStorage(
    {
      getItemAsync: async (key) => phone.secrets.get(key) ?? null,
      setItemAsync: async (key, value) => void phone.secrets.set(key, value),
      deleteItemAsync: async (key) => void phone.secrets.delete(key),
    },
    () => crypto.randomUUID(),
  );
  await storage.setItem(
    "sb-example-auth-token",
    JSON.stringify({ access_token: "old", refresh_token: "next", expires_at: 1, user: { id: "sam" } }),
  );
  assert.deepEqual(await start(runtime), { route: "app/overview", links: [openedBy] });

  for (const route of ["app/data", "demo/data"]) {
    runtime.navigate(route);
    // Using the sign-in link again would open the overview too.
    assert.deepEqual(await start(runtime), { route, links: [] });
  }

  runtime.navigate("login");
  assert.deepEqual(await start(runtime), { route: "app/overview", links: [] });

  // Nobody is signed in after that session was ended on the phone.
  await runtime.forgetSession();
  assert.equal(phone.secrets.size, 0);
  runtime.navigate("login");
  assert.deepEqual(await start(runtime), { route: "login", links: [] });
});
test("the copy of a workspace goes through the phone's own cipher, key store and cache", async () => {
  const { copyStore } = await load(),
    { clock } = fakeClock(),
    row = { note: "قهوة Coffee 2.5", attachment: "A".repeat(3_000_000) };
  for (let i = 0; i < 2; i++) {
    const copies = createCopies(copyStore, clock),
      kept = copies.save("sam", row);
    await copies.flush();
    assert.equal(await kept, true);
  }
  assert.deepEqual([...phone.files.keys()], ["cache/workspace-copy"]);
  assert.doesNotMatch(Buffer.from(must([...phone.files.values()][0], "file")).toString("latin1"), /Coffee|AAAA/);
  // The key stays on this phone, also when the phone is backed up.
  assert.ok(phone.options.size > 0);
  for (const options of phone.options.values())
    assert.deepEqual(options, { keychainAccessible: "this device only" });
  assert.deepEqual(await createCopies(copyStore, clock).load("sam"), row);
  assert.equal(await createCopies(copyStore, clock).load("laila"), null);
  assert.equal(phone.files.size + phone.secrets.size, 0);
});
