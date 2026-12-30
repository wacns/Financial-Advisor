import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import type { ComponentType, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { fake } from "../support.ts";
import { must } from "../../src/guards.ts";

// Renders the phone's lock screen with stand-ins for the native modules, which can't load in Node.
// Its types are spelled out because importing them would bring in React Native's global types.
type LockScreen = { default: ComponentType<object> };
type AppearanceModule = {
  AppearanceProvider: ComponentType<{ language?: string; children?: ReactNode }>;
  translate(value: string, language: string): string;
};
const show = "({ children, accessibilityLabel }) => [accessibilityLabel, children]";
/** What the stand-ins below pass on: the lock screen's button and the texts of the phone's own prompt. */
type Phone = { unlock(): Promise<void>; prompt: Record<string, unknown> };
const phone: Partial<Phone> = {};
Reflect.set(globalThis, "lockedPhone", phone);
const stubs: Record<string, string> = {
  "react-native": `
    export const View = ${show}, Text = ${show};
    export const AppState = { currentState: "active" };
    export const StyleSheet = { absoluteFill: {}, create: (styles) => styles };
    export const useColorScheme = () => "light";`,
  "../application/kit/Icon": "export default () => null;",
  "../application/kit/Press": `
    export default (props) => {
      lockedPhone.unlock = props.onPress;
      return (${show})(props);
    };`,
  "expo-local-authentication": `
    export const SecurityLevel = { NONE: 0 };
    export const getEnrolledLevelAsync = async () => 1;
    export const authenticateAsync = async (options) => {
      lockedPhone.prompt = options;
      return { success: true };
    };`,
  "expo-screen-capture": "export const usePreventScreenCapture = () => {};",
};
let hooks: ReturnType<typeof registerHooks> | undefined;
before(() => {
  hooks = registerHooks({
    resolve: (specifier, context, next) =>
      specifier in stubs
        ? { url: `stub:${specifier}`, format: "module", shortCircuit: true }
        : next(specifier, context),
    load(url, context, next) {
      if (url.startsWith("stub:"))
        return {
          format: "module",
          source: must(stubs[url.slice("stub:".length)], "stub"),
          shortCircuit: true,
        };
      if (!url.endsWith(".tsx")) return next(url, context);
      const { outputText } = ts.transpileModule(fs.readFileSync(fileURLToPath(url), "utf8"), {
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
        },
      });
      return { format: "module", source: outputText, shortCircuit: true };
    },
  });
});
after(() => hooks?.deregister());
const load = async (path: string): Promise<unknown> =>
  import(new URL(`../../src/${path}`, import.meta.url).href);
async function lockScreen(language?: string) {
  const gate = fake<LockScreen>(Object(await load("platform/PrivacyGate.native.tsx"))),
    appearance = fake<AppearanceModule>(Object(await load("application/appearance.tsx")));
  return renderToStaticMarkup(
    createElement(
      appearance.AppearanceProvider,
      language ? { language } : {},
      createElement(gate.default),
    ),
  );
}

test("the lock screen is in English unless another language was used last", async () => {
  const english = "FinancialAdvisorYour workspace is locked.Unlock workspaceUnlock workspace";
  assert.equal(await lockScreen(), english);
  assert.equal(await lockScreen("en"), english);
});

test("the lock screen is in Arabic when that was used last", async () => {
  assert.equal(
    await lockScreen("ar"),
    "FinancialAdvisorمساحة عملك مقفلة.فتح قفل مساحة العملفتح قفل مساحة العمل",
  );
});

test("what the lock screen says while and after unlocking has Arabic too", async () => {
  const { translate } = fake<AppearanceModule>(Object(await load("application/appearance.tsx")));
  for (const text of [
    "Unlock with your device credentials to continue.",
    "Device authentication is unavailable. Try unlocking again.",
  ])
    assert.match(translate(text, "ar"), /^[^a-z]*[\u0600-\u06ff][^a-z]*$/i, text);
});

test("the phone's own unlock prompt is in the language used last", async () => {
  const prompt = async (language: string) => {
    await lockScreen(language);
    await must(phone.unlock, "unlock button")();
    const { promptMessage, cancelLabel, fallbackLabel } = must(phone.prompt, "prompt");
    return [promptMessage, cancelLabel, fallbackLabel];
  };
  assert.deepEqual(await prompt("en"), ["Unlock FinancialAdvisor", "Cancel", "Use device passcode"]);
  assert.deepEqual(await prompt("ar"), ["فتح قفل FinancialAdvisor", "إلغاء", "استخدام رمز دخول الجهاز"]);
});
