import React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { BlurView } from "expo-blur";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import { darkColors } from "../theme.ts";
import type { GlassModule, GlassProps } from "./contracts.ts";
import type * as Self from "./Glass.native.tsx";
/**
 * The surface of a bar that the page passes under. iPhones let the page shine through. Android
 * bars are solid, as Material's are, which also costs older phones nothing while scrolling.
 */
export default function Glass({ edge, style }: GlassProps) {
  const { colors } = useAppearance(),
    line = {
      [edge === "top" ? "borderTopWidth" : "borderBottomWidth"]: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    };
  return Platform.OS === "ios" ? (
    <View pointerEvents="none" style={[styles.fill, line, style]}>
      <BlurView
        intensity={80}
        tint={colors === darkColors ? "systemChromeMaterialDark" : "systemChromeMaterialLight"}
        style={styles.fill}
      />
      <View style={[styles.fill, { backgroundColor: colors.white, opacity: 0.72 }]} />
    </View>
  ) : (
    <View pointerEvents="none" style={[styles.fill, line, { backgroundColor: colors.white }, style]} />
  );
}
const styles = StyleSheet.create({
  fill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
});
// Compile-time check that this module matches the glass contract.
export type GlassCheck = Satisfies<GlassModule, typeof Self>;
