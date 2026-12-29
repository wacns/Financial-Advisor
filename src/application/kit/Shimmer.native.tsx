import React, { useEffect } from "react";
import { useWindowDimensions } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import { radius } from "../theme.ts";
import type { ShimmerModule, ShimmerProps } from "./contracts.ts";
import { useStill } from "./motion";
import type * as Self from "./Shimmer.native.tsx";
/** A place where something will be, with a light passing over it. */
export default function Shimmer({ style }: ShimmerProps) {
  const { colors } = useAppearance(),
    { width } = useWindowDimensions(),
    still = useStill(),
    along = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    along.set(0);
    along.set(withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1));
    return () => cancelAnimation(along);
  }, [still, along]);
  const light = useAnimatedStyle(() => ({
    transform: [{ translateX: (along.get() * 2 - 1) * width }],
  }));
  return (
    <Animated.View
      style={[{ backgroundColor: colors.soft, borderRadius: radius.s, overflow: "hidden" }, style]}
    >
      {still ? null : (
        <Animated.View
          style={[
            {
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              width,
              experimental_backgroundImage: `linear-gradient(90deg, ${colors.glint}00 0%, ${colors.glint}99 50%, ${colors.glint}00 100%)`,
            },
            light,
          ]}
        />
      )}
    </Animated.View>
  );
}
// Compile-time check that this module matches the shimmer contract.
export type ShimmerCheck = Satisfies<ShimmerModule, typeof Self>;
