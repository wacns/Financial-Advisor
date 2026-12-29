import { Platform } from "react-native";
import * as Device from "expo-haptics";
import type { Haptics } from "../application/kit/contracts.ts";
import type { Satisfies } from "./contracts.ts";
import type * as Self from "./haptics.native.ts";
// Android has its own set of effects, which follow the phone's touch feedback setting.
const android = Platform.OS === "android";
/** A phone without a motor, or with haptics turned off, simply stays still. */
const quietly = (effect: Promise<void>) => void effect.catch(() => {});
export const selected = () =>
  quietly(
    android
      ? Device.performAndroidHapticsAsync(Device.AndroidHaptics.Segment_Tick)
      : Device.selectionAsync(),
  );
export const tapped = () =>
  quietly(
    android
      ? Device.performAndroidHapticsAsync(Device.AndroidHaptics.Context_Click)
      : Device.impactAsync(Device.ImpactFeedbackStyle.Light),
  );
export const succeeded = () =>
  quietly(
    android
      ? Device.performAndroidHapticsAsync(Device.AndroidHaptics.Confirm)
      : Device.notificationAsync(Device.NotificationFeedbackType.Success),
  );
export const failed = () =>
  quietly(
    android
      ? Device.performAndroidHapticsAsync(Device.AndroidHaptics.Reject)
      : Device.notificationAsync(Device.NotificationFeedbackType.Error),
  );
// Compile-time check that this module matches the haptics contract.
export type HapticsCheck = Satisfies<Haptics, typeof Self>;
