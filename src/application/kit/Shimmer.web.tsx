import React from "react";
import { View } from "react-native";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import { radius } from "../theme.ts";
import type { ShimmerModule, ShimmerProps } from "./contracts.ts";
import type * as Self from "./Shimmer.web.tsx";
/** A place where something will be. The light passing over it is in web.css. */
export default function Shimmer({ style }: ShimmerProps) {
  const { colors } = useAppearance();
  return (
    <View
      {...{ dataSet: { shimmer: "" } }}
      style={[{ backgroundColor: colors.soft, borderRadius: radius.s, overflow: "hidden" }, style]}
    />
  );
}
export const Places: ShimmerModule["Places"] = ({ children, style }) => (
  <View {...{ dataSet: { places: "" } }} accessibilityLiveRegion="polite" style={style}>
    {children}
  </View>
);
// Compile-time check that this module matches the shimmer contract.
export type ShimmerCheck = Satisfies<ShimmerModule, typeof Self>;
