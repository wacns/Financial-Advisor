import React from "react";
import { View } from "react-native";
import type { Satisfies } from "../../platform/contracts.ts";
import type { ThumbModule, ThumbProps } from "./contracts.ts";
import type * as Self from "./Thumb.web.tsx";
/** The mark behind the chosen one of a few choices. It moves there by the transition in web.css. */
export default function Thumb({ at, of, style }: ThumbProps) {
  return (
    <View
      {...{ dataSet: { thumb: "" } }}
      style={[
        { position: "absolute", top: 3, bottom: 3, start: `${(at / of) * 100}%`, width: `${100 / of}%` },
        { paddingHorizontal: 3 },
      ]}
    >
      <View style={[{ flex: 1 }, style]} />
    </View>
  );
}
// Compile-time check that this module matches the thumb contract.
export type ThumbCheck = Satisfies<ThumbModule, typeof Self>;
