import React, { useEffect } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import type { Satisfies } from "../../platform/contracts.ts";
import type { ToastModule, ToastProps } from "./contracts.ts";
import { ToastBody, toastTime } from "./ToastBody.tsx";
import { easeOut } from "./easing.native.ts";
import { useStill } from "./motion";
import { spring, time } from "./timing.ts";
import type * as Self from "./Toast.native.tsx";
/** The Previous, Next and Done above the keyboard, and some room. */
const keys = 56;
/** A message that floats over the page. It leaves by itself, or with a flick downward. */
export default function Toast({ text, tone, action, onDismiss, bottom }: ToastProps) {
  const still = useStill(),
    down = useSharedValue(0),
    keyboard = useReanimatedKeyboardAnimation(),
    choice = Boolean(action);
  useEffect(() => {
    down.set(0);
    if (tone === "problem") return;
    const usual = toastTime(text, choice);
    let left = false,
      timer: ReturnType<typeof setTimeout> | undefined;
    const leaveAfter = (wait: number) => {
      if (!left) timer = setTimeout(onDismiss, wait);
    };
    // Android lets a person ask for more time to read and to act.
    if (Platform.OS === "android")
      AccessibilityInfo.getRecommendedTimeoutMillis(usual).then(leaveAfter, () => leaveAfter(usual));
    else leaveAfter(usual);
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [text, tone, choice, onDismiss, down]);
  useEffect(() => AccessibilityInfo.announceForAccessibility(text), [text]);
  const flick = usePanGesture({
    activeOffsetY: [-10, 6],
    onUpdate: (event) => {
      down.set(Math.max(-6, event.translationY));
    },
    onDeactivate: (event) => {
      if (!event.canceled && (event.translationY > 24 || event.velocityY > 500)) {
        down.set(withTiming(160, { duration: time.quick, easing: easeOut }));
        scheduleOnRN(onDismiss);
      } else down.set(withSpring(0, spring.lively));
    },
  });
  const place = useAnimatedStyle(() => ({
    transform: [
      {
        translateY:
          down.get() +
          Math.min(0, keyboard.height.get() - keyboard.progress.get() * keys + bottom),
      },
    ],
  }));
  return (
    <Animated.View
      pointerEvents="box-none"
      entering={still ? FadeIn.duration(time.quick) : SlideInDown.duration(time.settle).easing(easeOut)}
      exiting={still ? FadeOut.duration(time.quick) : SlideOutDown.duration(time.move).easing(easeOut)}
      style={{ position: "absolute", bottom, left: 16, right: 16, alignItems: "center", zIndex: 30 }}
    >
      <GestureDetector gesture={flick}>
        <Animated.View style={[{ maxWidth: "100%" }, place]}>
          <ToastBody text={text} tone={tone} action={action} onDismiss={onDismiss} />
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}
// Compile-time check that this module matches the toast contract.
export type ToastCheck = Satisfies<ToastModule, typeof Self>;
