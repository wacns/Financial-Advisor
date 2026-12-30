import React, { useEffect } from "react";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import type { SwitchMarkModule, SwitchMarkProps } from "./contracts.ts";
import { useStill } from "./motion";
import { knob, small, track, travel } from "./switchLook.ts";
import { spring } from "./timing.ts";
import type * as Self from "./SwitchMark.native.tsx";
/** The mark of a switch, whose knob slides over when it is turned. */
export default function SwitchMark({ on }: SwitchMarkProps) {
  const { colors, language } = useAppearance(),
    still = useStill(),
    turned = useSharedValue(on ? 1 : 0),
    side = language === "ar" ? -1 : 1;
  useEffect(() => {
    turned.set(still ? (on ? 1 : 0) : withSpring(on ? 1 : 0, spring.crisp));
  }, [on, still, turned]);
  const back = useAnimatedStyle(() => ({
      backgroundColor: interpolateColor(turned.get(), [0, 1], [colors.soft, colors.tint]),
      borderColor: interpolateColor(turned.get(), [0, 1], [colors.field, colors.tint]),
    })),
    front = useAnimatedStyle(() => ({
      backgroundColor: interpolateColor(turned.get(), [0, 1], [colors.field, colors.white]),
      transform: [
        { translateX: side * travel * turned.get() },
        { scale: small + (1 - small) * turned.get() },
      ],
    }));
  return (
    <Animated.View style={[track, back]}>
      <Animated.View style={[knob, front]} />
    </Animated.View>
  );
}
// Compile-time check that this module matches the switch mark contract.
export type SwitchMarkCheck = Satisfies<SwitchMarkModule, typeof Self>;
