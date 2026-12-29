import React from "react";
import { View } from "react-native";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import type { GlassModule, GlassProps } from "./contracts.ts";
import type * as Self from "./Glass.web.tsx";
/** The surface of a bar that the page passes under. The blur is in web.css. */
export default function Glass({ edge, style }: GlassProps) {
  const { colors } = useAppearance();
  return (
    <View
      {...{ dataSet: { glass: "" } }}
      style={[
        {
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          pointerEvents: "none",
          [edge === "top" ? "borderTopWidth" : "borderBottomWidth"]: 1,
          borderColor: colors.line,
          // 86% of the surface: text behind it cannot come close to the bar's own.
          backgroundColor: `${colors.white}db`,
        },
        style,
      ]}
    />
  );
}
// Compile-time check that this module matches the glass contract.
export type GlassCheck = Satisfies<GlassModule, typeof Self>;
