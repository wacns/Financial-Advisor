import React from "react";
import type { ReactNode } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { StillFollowed } from "./motion.native.tsx";
/** Gesture and keyboard tracking for everything inside. */
export default function Root({ children }: { children?: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StillFollowed />
      <KeyboardProvider>{children}</KeyboardProvider>
    </GestureHandlerRootView>
  );
}
