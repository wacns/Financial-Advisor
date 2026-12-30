import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  interpolate,
  Extrapolation,
  measure,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import * as haptics from "../../platform/haptics";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import { Label } from "../ui.tsx";
import { space, type } from "../theme.ts";
import type { SwipeAction, SwipeModule, SwipeProps } from "./contracts.ts";
import Icon from "./Icon";
import { coast, easeOut, thrown } from "./easing.native.ts";
import { useStill } from "./motion";
import { spring, time } from "./timing.ts";
import type * as Self from "./SwipeRow.native.tsx";
/** Pulled this far, letting go does what the color and icon behind the row announce. */
const enough = 88;
function Behind({ action, x, side }: { action: SwipeAction; x: SharedValue<number>; side: 1 | -1 }) {
  const { colors } = useAppearance(),
    ink = action.danger ? colors.onDanger : colors.onAction,
    back = action.danger ? colors.danger : colors.action;
  const shown = useAnimatedStyle(() => ({ opacity: x.get() * side > 0 ? 1 : 0 })),
    ready = useAnimatedStyle(() => {
      const pulled = x.get() * side;
      return {
        opacity: interpolate(pulled, [16, enough * 0.7], [0, 1], Extrapolation.CLAMP),
        transform: [
          { scale: interpolate(pulled, [0, enough, enough + 12], [0.7, 0.94, 1.08], Extrapolation.CLAMP) },
        ],
      };
    });
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.behind,
        { backgroundColor: back, alignItems: side > 0 ? "flex-start" : "flex-end", direction: "ltr" },
        shown,
      ]}
    >
      <Animated.View style={[styles.says, ready]}>
        <Icon name={action.icon} size={22} color={ink} strong />
        <Label style={[type.caption, { color: ink, fontWeight: "600" }]}>{action.label}</Label>
      </Animated.View>
    </Animated.View>
  );
}
/**
 * A row that can be pulled aside. It follows the finger and ticks once when letting go would act.
 * Then it slides back, or, when its record is about to go, leaves and lets the others close up.
 */
export default function SwipeRow({ leading, trailing, children }: SwipeProps) {
  const { colors, language } = useAppearance(),
    { width } = useWindowDimensions(),
    still = useStill(),
    x = useSharedValue(0),
    held = useSharedValue(0),
    caught = useSharedValue(false);
  // Arabic lines start on the right, so its leading action is pulled out to the left.
  const [right, left] = language === "ar" ? [trailing, leading] : [leading, trailing];
  const act = (side: number) => (side > 0 ? right : left)?.onSwipe();
  const box = useAnimatedRef<Animated.View>(),
    tall = useSharedValue(0),
    closing = useSharedValue(0),
    // A long list has many rows, so what is behind one is only made once it is touched.
    [touched, setTouched] = useState(false),
    returning = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(returning.current), []);
  const actGone = (side: number) => {
    act(side);
    // A record that could not be deleted has its row back.
    returning.current = setTimeout(() => {
      closing.set(0);
      x.set(0);
    }, 1200);
  };
  const leavesRight = Boolean(right?.leaves) && !still,
    leavesLeft = Boolean(left?.leaves) && !still;
  const hasRight = Boolean(right),
    hasLeft = Boolean(left);
  const pull = usePanGesture({
    enabled: hasRight || hasLeft,
    activeOffsetX: [-16, 16],
    failOffsetY: [-10, 10],
    onBegin: () => {
      if (!touched) scheduleOnRN(setTouched, true);
    },
    // A row that is still sliding back can be caught, and goes on from there.
    onActivate: (event) => {
      held.set(x.get() - event.translationX);
      tall.set(measure(box)?.height ?? 0);
    },
    onUpdate: (event) => {
      const wanted = held.get() + event.translationX,
        free = wanted > 0 ? hasRight : hasLeft;
      // Without an action on this side the row only gives a little.
      const at = free
        ? Math.abs(wanted) <= enough
          ? wanted
          : Math.sign(wanted) * (enough + (Math.abs(wanted) - enough) * 0.55)
        : wanted * 0.12;
      x.set(at);
      const now = free && Math.abs(wanted) >= enough;
      if (now !== caught.get()) {
        caught.set(now);
        scheduleOnRN(haptics.tapped);
      }
    },
    onDeactivate: (event) => {
      // Taken over by the system: the row only slides back, below.
      if (event.canceled) return;
      const side = Math.sign(x.get()),
        acts = caught.get();
      caught.set(false);
      if (acts && tall.get() && (side > 0 ? leavesRight : leavesLeft)) {
        const way = width - Math.abs(x.get());
        x.set(
          withTiming(
            side * width,
            { duration: thrown(way, event.velocityX, time.quick), easing: coast },
            (away) => {
              "worklet";
              if (!away) return;
              closing.set(
                withTiming(1, { duration: time.quick, easing: easeOut }, (shut) => {
                  "worklet";
                  if (shut) scheduleOnRN(actGone, side);
                }),
              );
            },
          ),
        );
        return;
      }
      if (acts) scheduleOnRN(act, side);
      x.set(still ? withTiming(0, { duration: time.quick }) : withSpring(0, spring.crisp));
    },
    onFinalize: (event) => {
      if (!event.canceled) return;
      caught.set(false);
      x.set(withSpring(0, spring.crisp));
    },
  });
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] })),
    room = useAnimatedStyle(() => ({
      height: closing.get() > 0 ? tall.get() * (1 - closing.get()) : "auto",
    }));
  return (
    <GestureDetector gesture={pull}>
      <Animated.View ref={box} style={[{ width: "100%", maxWidth: width, overflow: "hidden" }, room]}>
        {touched && right ? <Behind action={right} x={x} side={1} /> : null}
        {touched && left ? <Behind action={left} x={x} side={-1} /> : null}
        <Animated.View style={[{ backgroundColor: colors.white }, row]}>{children}</Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}
const styles = StyleSheet.create({
  behind: { justifyContent: "center", paddingHorizontal: space.xl },
  says: { alignItems: "center", gap: 2, minWidth: 48 },
});
// Compile-time check that this module matches the swipe contract.
export type SwipeCheck = Satisfies<SwipeModule, typeof Self>;
