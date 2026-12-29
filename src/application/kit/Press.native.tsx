import React, { useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import type { GestureResponderEvent } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import * as haptics from "../../platform/haptics";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import type { Feel, PressModule, PressProps } from "./contracts.ts";
import { easeOut } from "./easing.native.ts";
import { useStill } from "./motion";
import { spring, time } from "./timing.ts";
import type * as Self from "./Press.native.tsx";
const Touch = Animated.createAnimatedComponent(Pressable);
const rest = { pressed: false, hovered: false };
const felt = (feel: Feel, onPress: PressProps["onPress"]) =>
  onPress
    ? (event: GestureResponderEvent) => {
        if (feel === "select") haptics.selected();
        else if (feel === "tap") haptics.tapped();
        onPress(event);
      }
    : undefined;
/**
 * A pressable that answers from the moment it is touched: a button gives way under the finger, and
 * a wide row, which stays still, lights up behind its texts.
 */
export default function Press({ give = 0.97, ...props }: PressProps) {
  return give < 1 ? <Giving {...props} give={give} /> : <Lit {...props} />;
}
function Giving({
  children,
  style,
  give,
  feel = "none",
  onPress,
  onPressIn,
  onPressOut,
  ...props
}: PressProps & { give: number }) {
  const still = useStill(),
    held = useSharedValue(0);
  const answer = useAnimatedStyle(() =>
    still
      ? { opacity: 1 - held.get() * 0.35 }
      : { transform: [{ scale: 1 - held.get() * (1 - give) }] },
  );
  return (
    <Touch
      {...props}
      onPressIn={(event) => {
        held.set(withTiming(1, { duration: time.press, easing: easeOut }));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        held.set(
          still
            ? withTiming(0, { duration: time.quick, easing: easeOut })
            : withSpring(0, spring.crisp),
        );
        onPressOut?.(event);
      }}
      onPress={felt(feel, onPress)}
      style={[typeof style === "function" ? style(rest) : style, props.disabled ? null : answer]}
    >
      {children}
    </Touch>
  );
}
/** A long list has many of these, so the light is only made for a row that was touched. */
function Lit({
  children,
  style,
  feel = "none",
  onPress,
  onPressIn,
  onPressOut,
  ...props
}: Omit<PressProps, "give">) {
  const held = useSharedValue(0),
    [touched, setTouched] = useState(false),
    look = StyleSheet.flatten(typeof style === "function" ? style(rest) : style),
    round = look?.borderRadius;
  return (
    <Pressable
      {...props}
      // A finger that begins to scroll or swipe is not pressing yet.
      unstable_pressDelay={70}
      onPressIn={(event) => {
        setTouched(true);
        held.set(withTiming(1, { duration: time.press, easing: easeOut }));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        held.set(withTiming(0, { duration: time.move, easing: easeOut }));
        onPressOut?.(event);
      }}
      onPress={felt(feel, onPress)}
      style={look}
    >
      {touched ? <Light held={held} round={typeof round === "number" ? round : undefined} /> : null}
      {children}
    </Pressable>
  );
}
function Light({ held, round }: { held: SharedValue<number>; round?: number }) {
  const { colors } = useAppearance(),
    shine = useAnimatedStyle(() => ({ opacity: held.get() }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.soft, borderRadius: round }, shine]}
    />
  );
}
// Compile-time check that this module matches the press contract.
export type PressCheck = Satisfies<PressModule, typeof Self>;
