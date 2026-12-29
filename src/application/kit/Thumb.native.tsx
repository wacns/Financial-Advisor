import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import type { ThumbModule, ThumbProps } from "./contracts.ts";
import { useStill } from "./motion";
import { spring } from "./timing.ts";
import type * as Self from "./Thumb.native.tsx";
/** The mark behind the chosen one of a few choices, which slides to the next one. */
export default function Thumb({ at, of, style }: ThumbProps) {
  const still = useStill(),
    { language } = useAppearance(),
    [width, setWidth] = useState(0),
    place = useSharedValue(at);
  useEffect(() => {
    place.set(still ? at : withSpring(at, spring.crisp));
  }, [at, still, place]);
  const side = language === "ar" ? -1 : 1,
    one = width / of;
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: side * place.get() * one }] }));
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      pointerEvents="none"
    >
      {width ? (
        <Animated.View style={[{ width: one, height: "100%", padding: 3 }, move]}>
          <View style={[{ flex: 1 }, style]} />
        </Animated.View>
      ) : null}
    </View>
  );
}
// Compile-time check that this module matches the thumb contract.
export type ThumbCheck = Satisfies<ThumbModule, typeof Self>;
