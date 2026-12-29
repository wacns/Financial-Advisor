import { useEffect } from "react";
import { Appearance, Platform } from "react-native";
import { requireNativeModule } from "expo-modules-core";
import { NavigationBar } from "expo-navigation-bar";
import { setStatusBarStyle } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import type { FinancialAdvisorNative } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import { darkColors } from "../theme.ts";
/**
 * Brings the phone's own parts in line with the app: the clock on top, Android's buttons at the
 * bottom, menus, pickers, keyboard.
 */
export default function SystemLook() {
  const { colors, theme } = useAppearance(),
    dark = colors === darkColors;
  useEffect(() => {
    Appearance.setColorScheme(theme === "system" ? "unspecified" : dark ? "dark" : "light");
  }, [theme, dark]);
  useEffect(() => {
    setStatusBarStyle(dark ? "light" : "dark");
    if (Platform.OS !== "android") return;
    NavigationBar.setStyle(dark ? "light" : "dark");
    requireNativeModule<FinancialAdvisorNative>("FinancialAdvisorNative")
      .setSystemBars(dark)
      .catch(() => {});
  }, [dark]);
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.cream).catch(() => {});
  }, [colors]);
  return null;
}
