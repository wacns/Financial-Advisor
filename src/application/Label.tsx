import React from "react";
import { Platform, Text } from "react-native";
import type { TextProps, TextStyle } from "react-native";
import { translatedChildren, useAppearance } from "./appearance.tsx";
import { type } from "./theme.ts";
const web = Platform.OS === "web";
export const systemFont = web
  ? { fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif' }
  : {};
/** The side a text starts on. Phones take it from the direction of the page around it. */
export const start = (language: string): TextStyle =>
  web ? { textAlign: language === "ar" ? "right" : "left" } : {};
/** Joined Arabic letters must not be pulled apart or pushed together. */
export const joined = (language: string): TextStyle =>
  language === "ar" ? { letterSpacing: 0 } : {};
/** For a title or a centered text: lines of about the same length, without a last word alone. */
export const even = web
  ? { dataSet: { even: "" } }
  : ({ textBreakStrategy: "balanced", lineBreakStrategyIOS: "push-out" } as const);
/** Any text on a page, in the app's language. */
export function Label({ children, style, ...props }: TextProps) {
  const { colors, language, t } = useAppearance();
  if (!web && props.accessibilityRole === "status") {
    delete props.accessibilityRole;
    props.accessibilityLiveRegion = "polite";
  }
  return (
    <Text
      {...props}
      style={[type.body, systemFont, { color: colors.ink }, start(language), style, joined(language)]}
    >
      {translatedChildren(children, t)}
    </Text>
  );
}
