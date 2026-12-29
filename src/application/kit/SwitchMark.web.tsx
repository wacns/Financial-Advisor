import React from "react";
import { View } from "react-native";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import type { SwitchMarkModule, SwitchMarkProps } from "./contracts.ts";
import { knob, small, track, travel } from "./switchLook.ts";
import type * as Self from "./SwitchMark.web.tsx";
/** The mark of a switch. Its knob slides over by the transition in web.css. */
export default function SwitchMark({ on }: SwitchMarkProps) {
  const { colors, language } = useAppearance(),
    side = language === "ar" ? -1 : 1;
  return (
    <View
      {...{ dataSet: { switch: "" } }}
      style={[
        track,
        { backgroundColor: on ? colors.tint : colors.soft, borderColor: on ? colors.tint : colors.field },
      ]}
    >
      <View
        {...{ dataSet: { switch: "" } }}
        style={[
          knob,
          {
            backgroundColor: on ? colors.white : colors.field,
            transform: [{ translateX: on ? side * travel : 0 }, { scale: on ? 1 : small }],
          },
        ]}
      />
    </View>
  );
}
// Compile-time check that this module matches the switch mark contract.
export type SwitchMarkCheck = Satisfies<SwitchMarkModule, typeof Self>;
