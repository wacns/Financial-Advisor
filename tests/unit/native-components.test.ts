import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { fake } from "../support.ts";
import { must } from "../../src/guards.ts";

// Renders the phone-only components with stand-ins for the native modules, which can't load in
// Node. The stand-ins record the props each native view receives. They don't lay anything out;
// the emulator flows in tests/device do.
//
// The component types are spelled out here because importing them would bring React Native's
// global types into this Node project, where they clash with Node's own.
type NativeModule<Props> = { default: ComponentType<Props> };
type SelectProps = {
  label: string;
  type: string;
  value: string;
  options: string[];
  onChange: (...args: unknown[]) => void;
};
type Rendered = { type: string; props: Record<string, unknown> };
const rendered: Rendered[] = [];
Reflect.set(globalThis, "recordNativeView", (type: string, props: Record<string, unknown>) =>
  rendered.push({ type, props }),
);
const view = (name: string) =>
  `(props) => { recordNativeView("${name}", props); return props.children ?? null; }`;
const stubs: Record<string, string> = {
  // StyleSheet has only what React Native 0.88 has: absoluteFill, without absoluteFillObject.
  "react-native": `
    export const View = ${view("View")}, Text = ${view("Text")},
      Pressable = ${view("Pressable")}, TextInput = ${view("TextInput")};
    export const Platform = { OS: "android" };
    export const AppState = { currentState: "active" };
    export const StyleSheet = {
      create: (styles) => styles,
      absoluteFill: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 },
    };
    export const useColorScheme = () => "light";
    export const AccessibilityInfo = {}, I18nManager = {};`,
  "@react-native-picker/picker": `
    export const Picker = Object.assign(${view("Picker")}, { Item: () => null });`,
  "expo-local-authentication": "export {};",
  "expo-screen-capture": "export const usePreventScreenCapture = () => {};",
};
let hooks: ReturnType<typeof registerHooks> | undefined;
before(() => {
  hooks = registerHooks({
    resolve(specifier, context, next) {
      return specifier in stubs
        ? { url: `stub:${specifier}`, format: "module", shortCircuit: true }
        : next(specifier, context);
    },
    load(url, context, next) {
      if (url.startsWith("stub:"))
        return {
          format: "module",
          source: must(stubs[url.slice("stub:".length)], "stub"),
          shortCircuit: true,
        };
      if (!url.endsWith(".tsx")) return next(url, context);
      const { outputText } = ts.transpileModule(
        fs.readFileSync(fileURLToPath(url), "utf8"),
        {
          compilerOptions: {
            jsx: ts.JsxEmit.ReactJSX,
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
          },
        },
      );
      return { format: "module", source: outputText, shortCircuit: true };
    },
  });
});
after(() => hooks?.deregister());
const load = async (path: string): Promise<unknown> =>
  import(new URL(`../../src/${path}`, import.meta.url).href);

test("the phone lock cover fills the whole screen", async () => {
  const gate = fake<NativeModule<object>>(Object(await load("platform/PrivacyGate.native.tsx")));
  rendered.length = 0;
  renderToStaticMarkup(createElement(gate.default));
  const cover = rendered.find(
    ({ type, props }) => type === "View" && Object(props.style).backgroundColor === "#193b35",
  );
  const { position, top, right, bottom, left } = Object(must(cover, "lock cover").props.style);
  assert.deepEqual(
    { position, top, right, bottom, left },
    { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  );
});

test("a phone dropdown passes on the chosen value without the picker's index", async () => {
  const field = fake<NativeModule<SelectProps>>(Object(await load("application/Field.native.tsx")));
  const calls: unknown[][] = [];
  rendered.length = 0;
  renderToStaticMarkup(
    createElement(field.default, {
      label: "Agreement",
      type: "select",
      value: "",
      options: ["", "a", "b"],
      onChange: (...args) => calls.push(args),
    }),
  );
  const picker = must(rendered.find(({ type }) => type === "Picker"), "picker");
  // The native picker calls back with the value and its position.
  Object(picker.props).onValueChange("b", 2);
  // A second argument would be stored as the attachment's file name by EntryModal.
  assert.deepEqual(calls, [["b"]]);
});
