import React from "react";
import { Pressable } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import * as haptics from "../../platform/haptics";
import type { Satisfies } from "../../platform/contracts.ts";
import type { PressModule, PressProps } from "./contracts.ts";
import { useStill } from "./motion";
import { spring, time } from "./timing.ts";
import type * as Self from "./Press.native.tsx";
const Touch = Animated.createAnimatedComponent(Pressable);
const rest = { pressed: false, hovered: false };
/** A pressable that gives way under a finger, on the UI thread, from the moment it is touched. */
export default function Press({
  children,
  style,
  give = 0.97,
  feel = "none",
  onPress,
  onPressIn,
  onPressOut,
  ...props
}: PressProps) {
  const still = useStill(),
    held = useSharedValue(0);
  const answer = useAnimatedStyle(() =>
    still || give >= 1
      ? { opacity: 1 - held.get() * 0.35 }
      : { transform: [{ scale: 1 - held.get() * (1 - give) }] },
  );
  return (
    <Touch
      {...props}
      onPressIn={(event) => {
        held.set(withTiming(1, { duration: time.press }));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        held.set(still ? withTiming(0, { duration: time.quick }) : withSpring(0, spring.crisp));
        onPressOut?.(event);
      }}
      onPress={
        onPress
          ? (event) => {
              if (feel === "select") haptics.selected();
              else if (feel === "tap") haptics.tapped();
              onPress(event);
            }
          : undefined
      }
      style={[typeof style === "function" ? style(rest) : style, props.disabled ? null : answer]}
    >
      {children}
    </Touch>
  );
}
// Compile-time check that this module matches the press contract.
export type PressCheck = Satisfies<PressModule, typeof Self>;
