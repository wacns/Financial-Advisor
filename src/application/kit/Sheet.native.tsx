import React, { useCallback, useEffect, useRef } from "react";
import { BackHandler, Keyboard, Platform, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  interpolate,
  Extrapolation,
  useAnimatedScrollHandler,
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
import { Layer, unread, useCovered } from "./Layers.native.tsx";
import { useCover } from "./cover.ts";
import { coast, easeOut, thrown } from "./easing.native.ts";
import { useStill } from "./motion";
import { keyboardBar, spring, time } from "./timing.ts";
import type * as Self from "./Sheet.native.tsx";
/** Pulled this far down, or flicked this fast, the sheet leaves. */
const far = 0.28,
  fast = 500;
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
    still = useStill(),
    covered = useCovered();
  useCover(true);
  // How far the sheet is below its place, and how visible it is when nothing may move.
  // Android's three buttons need a strip of their own. The thin line that replaces them does not.
  const buttons = Platform.OS === "android" && insets.bottom > 30 ? insets.bottom : 0;
  const down = useSharedValue(height),
    shown = useSharedValue(0),
    size = useSharedValue(height),
    held = useSharedValue(0),
    /** On its way out, when a finger that is still on it has no say any more. */
    leaving = useSharedValue(false),
    scrolled = useSharedValue(0);
  // The page behind is drawn again while the sheet leaves, which is no reason to leave once more.
  const closed = useRef(onClosed),
    opened = useRef(open),
    /** Whether a flick is taking the sheet away, or has done so before the app closed it. */
    flight = useRef<"away" | "gone" | null>(null);
  closed.current = onClosed;
  opened.current = open;
  const gone = useCallback(() => closed.current(), []);
  useEffect(() => {
    leaving.set(!open);
    if (open) {
      down.set(still ? 0 : withSpring(0, spring.crisp));
      shown.set(withTiming(1, { duration: time.quick, easing: easeOut }));
      return;
    }
    const left = (finished?: boolean) => {
      "worklet";
      if (finished) scheduleOnRN(gone);
    };
    // A field that was in use would keep its keyboard over the page.
    Keyboard.dismiss();
    shown.set(withTiming(0, { duration: time.quick, easing: easeOut }, still ? left : undefined));
    if (still || flight.current === "away") return;
    if (flight.current === "gone") return gone();
    down.set(withTiming(size.get(), { duration: time.move, easing: easeOut }, left));
  }, [open, still, gone, down, shown, size, leaving]);
  const leave = useCallback(() => {
    if (!locked) onRequestClose();
  }, [locked, onRequestClose]);
  // Listening once: whoever listens last is asked first, and that has to stay the sheet on top.
  const latest = useRef(leave);
  latest.current = leave;
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      latest.current();
      return true;
    });
    return () => back.remove();
  }, []);
  const settle = useCallback(() => haptics.tapped(), []);
  const flung = useCallback(() => {
      flight.current = "away";
      leave();
    }, [leave]),
    landed = useCallback(() => {
      if (!opened.current) return gone();
      flight.current = "gone";
      // Whoever opened the sheet has not closed it, so it comes back.
      setTimeout(() => {
        if (!opened.current) return;
        flight.current = null;
        leaving.set(false);
        down.set(withSpring(0, spring.crisp));
      }, time.settle);
    }, [gone, down, leaving]);
  const pull = usePanGesture({
    enabled: !locked && !still,
    activeOffsetY: [-8, 8],
    // It can be caught while it moves, and goes on from there.
    onActivate: (event) => {
      held.set(down.get() - event.translationY);
    },
    onUpdate: (event) => {
      if (leaving.get()) return;
      const at = held.get() + event.translationY;
      // Upward the sheet resists, as there is nothing above it to show.
      down.set(at > 0 ? at : at / 12);
    },
    onDeactivate: (event) => {
      if (leaving.get()) return;
      const flicked =
        event.velocityY > fast || (down.get() > size.get() * far && event.velocityY > -fast / 3);
      // A call that takes over the screen is no flick.
      if (flicked && !event.canceled) {
        leaving.set(true);
        // It leaves as fast as the finger let go of it.
        const way = size.get() - down.get();
        down.set(
          withTiming(
            size.get(),
            { duration: thrown(way, event.velocityY, time.move), easing: coast },
            (finished) => {
              "worklet";
              if (finished) scheduleOnRN(landed);
            },
          ),
        );
        scheduleOnRN(flung);
      } else {
        down.set(withSpring(0, { ...spring.crisp, velocity: event.velocityY }));
        scheduleOnRN(settle);
      }
    },
  });
  const onScroll = useAnimatedScrollHandler((event) => {
      scrolled.set(event.contentOffset.y);
    }),
    // The bar has an edge only while something is passing under it.
    edge = useAnimatedStyle(() => ({
      opacity: interpolate(scrolled.get(), [2, 14], [0, 1], Extrapolation.CLAMP),
    }));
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
    <View style={styles.layer} {...unread(covered)}>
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
        // While it leaves, a second tap would do the same thing again.
        pointerEvents={open ? "auto" : "none"}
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
            <Animated.View style={[styles.edge, { backgroundColor: colors.line }, edge]} />
          </View>
        </GestureDetector>
        <KeyboardAwareScrollView
          bottomOffset={64}
          onScroll={onScroll}
          scrollEventThrottle={16}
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
  edge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    left: 0,
    height: StyleSheet.hairlineWidth,
  },
  grabber: { width: 36, height: 5, borderRadius: 3 },
});
// Compile-time check that this module matches the sheet contract.
export type SheetCheck = Satisfies<SheetModule, typeof Self>;
