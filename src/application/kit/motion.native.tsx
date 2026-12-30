import React, { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";
import { ReduceMotion, ReducedMotionConfig, useReducedMotion } from "react-native-reanimated";
import { useAppearance } from "../appearance.tsx";
/** The setting of the phone since it was last heard. Reanimated only reads it when the app starts. */
let asked: boolean | null = null,
  listening = false;
const readers = new Set<() => void>();
const tell = (value: boolean) => {
  if (value === asked) return;
  asked = value;
  for (const read of readers) read();
};
function subscribe(read: () => void) {
  readers.add(read);
  if (!listening) {
    listening = true;
    AccessibilityInfo.addEventListener("reduceMotionChanged", tell);
    AccessibilityInfo.isReduceMotionEnabled().then(tell, () => {});
  }
  return () => void readers.delete(read);
}
function useAsked(): { atStart: boolean; now: boolean } {
  const atStart = useReducedMotion();
  return { atStart, now: useSyncExternalStore(subscribe, () => asked) ?? atStart };
}
/** Whether things should stay where they are: asked for on the phone or in the app's settings. */
export function useStill(): boolean {
  const { now } = useAsked(),
    { motion } = useAppearance();
  return now || !motion;
}
/** Tells Reanimated's own animations when the setting changes while the app is open. */
export function StillFollowed() {
  const { atStart, now } = useAsked();
  return atStart === now ? null : (
    <ReducedMotionConfig mode={now ? ReduceMotion.Always : ReduceMotion.Never} />
  );
}
