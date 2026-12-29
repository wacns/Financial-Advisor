import React, { useCallback, useEffect } from "react";
import { BackHandler, Keyboard, Platform, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  interpolate,
  Extrapolation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { KeyboardAwareScrollView, KeyboardToolbar } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "../../platform/safe-area";
import * as haptics from "../../platform/haptics";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import { radius, space } from "../theme.ts";
import type { SheetModule, SheetProps } from "./contracts.ts";
import { Layer } from "./Layers.native.tsx";
import { useCover } from "./cover.ts";
import { useStill } from "./motion";
import { spring, time } from "./timing.ts";
import type * as Self from "./Sheet.native.tsx";
/** Pulled this far down, or flicked this fast, the sheet leaves. */
const far = 0.28,
  fast = 900,
  /** The strip with Done that KeyboardBar puts on top of the keyboard. */
  keyboardBar = 42;
/**
 * A sheet that follows the finger. It is part of the app's own screen rather than a window above
 * it, so the lock screen covers it and the keyboard moves it.
 */
export default function Sheet(props: SheetProps) {
  return (
    <Layer>
      <Panel {...props} />
    </Layer>
  );
}
function Panel({
  open,
  onRequestClose,
  onClosed,
  label,
  locked = false,
  full = false,
  bar,
  children,
  testID,
}: SheetProps) {
  const { colors, language, t } = useAppearance(),
    insets = useSafeAreaInsets(),
    { height } = useWindowDimensions(),
    still = useStill();
  useCover(true);
  // How far the sheet is below its place, and how visible it is when nothing may move.
  // Android's three buttons need a strip of their own. The thin line that replaces them does not.
  const buttons = Platform.OS === "android" && insets.bottom > 30 ? insets.bottom : 0;
  const down = useSharedValue(height),
    shown = useSharedValue(0),
    size = useSharedValue(height);
  useEffect(() => {
    if (open) {
      down.set(still ? 0 : withSpring(0, spring.crisp));
      shown.set(withTiming(1, { duration: time.quick }));
      return;
    }
    const left = (finished?: boolean) => {
      "worklet";
      if (finished) scheduleOnRN(onClosed);
    };
    // A field that was in use would keep its keyboard over the page.
    Keyboard.dismiss();
    shown.set(withTiming(0, { duration: time.quick }, still ? left : undefined));
    if (!still) down.set(withTiming(height, { duration: time.move }, left));
  }, [open, still, height, onClosed, down, shown]);
  const leave = useCallback(() => {
    if (!locked) onRequestClose();
  }, [locked, onRequestClose]);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      leave();
      return true;
    });
    return () => back.remove();
  }, [leave]);
  const settle = useCallback(() => haptics.tapped(), []);
  const pull = usePanGesture({
    enabled: !locked && !still,
    activeOffsetY: [-8, 8],
    onUpdate: (event) => {
      // Upward the sheet resists, as there is nothing above it to show.
      down.set(event.translationY > 0 ? event.translationY : event.translationY / 12);
    },
    onDeactivate: (event) => {
      if (event.translationY > size.get() * far || event.velocityY > fast) scheduleOnRN(leave);
      else {
        down.set(withSpring(0, { ...spring.crisp, velocity: event.velocityY }));
        scheduleOnRN(settle);
      }
    },
  });
  const panel = useAnimatedStyle(() => ({
      opacity: still ? shown.get() : 1,
      transform: [{ translateY: down.get() }],
    })),
    shade = useAnimatedStyle(() => ({
      opacity: still
        ? shown.get()
        : interpolate(down.get(), [0, size.get()], [1, 0], Extrapolation.CLAMP),
    }));
  return (
    <View style={styles.layer} accessibilityViewIsModal>
      <Animated.View style={[styles.fill, { backgroundColor: colors.shade }, shade]}>
        <Pressable
          style={styles.fill}
          accessibilityRole="button"
          accessibilityLabel={t("Close")}
          onPress={leave}
        />
      </Animated.View>
      <Animated.View
        testID={testID}
        accessibilityLabel={t(label)}
        onLayout={(event) => size.set(event.nativeEvent.layout.height)}
        style={[
          styles.panel,
          {
            direction: language === "ar" ? "rtl" : "ltr",
            maxHeight: height - insets.top - space.s,
            height: full ? height - insets.top - space.s : undefined,
            paddingBottom: buttons,
            backgroundColor: colors.sheet,
          },
          panel,
        ]}
      >
        <GestureDetector gesture={pull}>
          <View>
            <View style={styles.grab}>
              <View style={[styles.grabber, { backgroundColor: colors.line }]} />
            </View>
            {bar}
          </View>
        </GestureDetector>
        <KeyboardAwareScrollView
          bottomOffset={64}
          // The room for the keyboard is part of the content, so a short sheet grows by it
          // instead of staying behind it.
          mode="layout"
          extraKeyboardSpace={keyboardBar - buttons}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: space.l,
            paddingTop: space.s,
            paddingBottom: Math.max(space.xl, insets.bottom - buttons + space.l),
          }}
        >
          {/* Previous and Next stay in the sheet, away from the fields of the page behind it. */}
          <KeyboardToolbar.Group style={styles.fields}>{children}</KeyboardToolbar.Group>
        </KeyboardAwareScrollView>
      </Animated.View>
    </View>
  );
}
const styles = StyleSheet.create({
  layer: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 20, justifyContent: "flex-end", alignItems: "center" },
  fill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  panel: {
    width: "100%",
    maxWidth: 620,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  fields: { gap: space.l },
  grab: { alignItems: "center", paddingTop: 8, paddingBottom: 2 },
  grabber: { width: 36, height: 5, borderRadius: 3 },
});
// Compile-time check that this module matches the sheet contract.
export type SheetCheck = Satisfies<SheetModule, typeof Self>;
