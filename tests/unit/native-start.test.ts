import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fake } from "../support.ts";
import { must } from "../../src/guards.ts";
import { NATIVE_AUTH_REDIRECT } from "../../src/auth.ts";

// Loads the phone's real runtime over stand-ins for the native modules, which can't load in Node.
// Like the real one, this Linking gives the link that opened the app every time it is asked.
// The type is spelled out because importing it would bring in React Native's global types.
type Runtime = {
  currentRoute(): string;
  navigate(route: string): void;
  subscribeAuthLinks(callback: (url: string) => void): () => void;
  finishRedirect(client: SupabaseClient | null): Promise<boolean>;
};
const openedBy = `${NATIVE_AUTH_REDIRECT}?code=one-use`;
const stubs: Record<string, string> = {
  "react-native": `export const Platform = { OS: "android" }, AppState = {}, Alert = {};`,
  "@react-native-async-storage/async-storage": "export default {};",
  "expo-secure-store": "",
  "expo-web-browser": "",
  "expo-linking": `
    export const addEventListener = () => ({ remove() {} });
    export const getInitialURL = async () => ${JSON.stringify(openedBy)};`,
  "expo-crypto": "export const randomUUID = () => crypto.randomUUID();",
  "expo-file-system": "export const File = {}, Paths = {};",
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

const signedIn = fake<SupabaseClient>({
  auth: { getSession: async () => ({ data: { session: {} } }) },
});
/** What useWorkspace does each time the app is drawn from the start. */
async function start(runtime: Runtime) {
  const links: string[] = [];
  const stop = runtime.subscribeAuthLinks((url) => links.push(url));
  await runtime.finishRedirect(signedIn);
  await new Promise((resolve) => setImmediate(resolve));
  stop();
  return { route: runtime.currentRoute(), links };
}

test("a phone app drawn again after a failure stays on the page the person chose", async () => {
  const path = new URL("../../src/platform/runtime.native.ts", import.meta.url).href;
  const runtime = fake<Runtime>(Object(await import(path)));
  assert.deepEqual(await start(runtime), { route: "app/overview", links: [openedBy] });

  for (const route of ["app/data", "demo/data"]) {
    runtime.navigate(route);
    // Using the sign-in link again would open the overview too.
    assert.deepEqual(await start(runtime), { route, links: [] });
  }

  runtime.navigate("login");
  assert.deepEqual(await start(runtime), { route: "app/overview", links: [] });
});
