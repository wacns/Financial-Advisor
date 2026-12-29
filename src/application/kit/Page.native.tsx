import React, { useCallback, useImperativeHandle, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import type { KeyboardAwareScrollViewRef } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "../../platform/safe-area";
import type { Satisfies } from "../../platform/contracts.ts";
import { useAppearance } from "../appearance.tsx";
import { Heading, Label, pageEdge, sidebarFrom } from "../ui.tsx";
import { bar, space, type } from "../theme.ts";
import type { PageModule, PageProps } from "./contracts.ts";
import Glass from "./Glass";
import { NearEnd, nearEndListeners } from "./growing.ts";
import { useStill } from "./motion";
import { keyboardBar } from "./timing.ts";
import type * as Self from "./Page.native.tsx";
/** This close to the end of the page, a long list draws its next rows. */
const near = 1400;
/**
 * One page. Its large title scrolls away with the content and returns, small, in the bar above. The
 * bar follows the scroll on the UI thread, so it keeps up however busy the page is.
 */
export default function Page({
  title,
  actions,
  lead,
  accessory,
  children,
  bottom,
  handle,
}: PageProps) {
  const insets = useSafeAreaInsets(),
    { width } = useWindowDimensions(),
    edge = pageEdge(width),
    still = useStill(),
    { language } = useAppearance(),
    top = insets.top + bar;
  const list = useAnimatedRef<KeyboardAwareScrollViewRef>(),
    y = useSharedValue(0),
    told = useSharedValue(0),
    [ends] = useState(nearEndListeners);
  const tell = useCallback(() => ends.tell(), [ends]);
  const onScroll = useAnimatedScrollHandler((event) => {
    y.set(event.contentOffset.y);
    const height = event.contentSize.height;
    // Once for each length of the page: the rows this adds make it longer.
    if (
      told.get() !== height &&
      height - event.contentOffset.y - event.layoutMeasurement.height < near
    ) {
      told.set(height);
      scheduleOnRN(tell);
    }
  });
  useImperativeHandle(handle, () => ({
    toTop: () =>
      scheduleOnUI(() => {
        "worklet";
        scrollTo(list, 0, 0, !still);
      }),
  }));
  const surface = useAnimatedStyle(() => ({
      opacity: interpolate(y.get(), [4, 24], [0, 1], Extrapolation.CLAMP),
    })),
    small = useAnimatedStyle(() => ({
      opacity: interpolate(y.get(), [22, 46], [0, 1], Extrapolation.CLAMP),
      transform: [
        { translateY: still ? 0 : interpolate(y.get(), [22, 46], [6, 0], Extrapolation.CLAMP) },
      ],
    })),
    large = useAnimatedStyle(() => ({
      opacity: interpolate(y.get(), [8, 40], [1, 0], Extrapolation.CLAMP),
      transform: still
        ? []
        : [{ scale: interpolate(y.get(), [-120, 0], [1.06, 1], Extrapolation.CLAMP) }],
    }));
  return (
    <View style={styles.page}>
      <KeyboardAwareScrollView
        ref={list}
        // A field low on the page rises above the keyboard, which covers the tabs as well.
        bottomOffset={64}
        extraKeyboardSpace={keyboardBar - bottom}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        scrollIndicatorInsets={{ top: bar, bottom }}
        contentContainerStyle={{
          paddingTop: top,
          paddingHorizontal: edge,
          paddingBottom: bottom + space.xxl,
        }}
      >
        <View style={styles.content}>
          <View style={styles.head}>
            <Animated.View
              // Pulled down, the title grows from where its words begin.
              style={[
                styles.large,
                { transformOrigin: language === "ar" ? "right center" : "left center" },
                large,
              ]}
            >
              <Heading level={1}>{title}</Heading>
            </Animated.View>
            {accessory}
          </View>
          <NearEnd value={ends.listen}>{children}</NearEnd>
        </View>
      </KeyboardAwareScrollView>
      <View style={[styles.bar, { height: top, paddingTop: insets.top }]} pointerEvents="box-none">
        <Animated.View style={[styles.fill, surface]} pointerEvents="none">
          <Glass edge="bottom" />
        </Animated.View>
        <View style={[styles.row, { paddingHorizontal: edge - 6 }]} pointerEvents="box-none">
          <View style={[styles.side, styles.lead]}>{lead}</View>
          <Animated.View
            style={[styles.small, small]}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Label numberOfLines={1} style={type.headline}>
              {title}
            </Label>
          </Animated.View>
          <View style={[styles.side, styles.end, width >= sidebarFrom && styles.wide]}>
            {actions}
          </View>
        </View>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1 },
  fill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  content: { width: "100%", maxWidth: 1160, alignSelf: "center", gap: space.xxl },
  head: { gap: space.xs },
  large: { paddingTop: space.xxs },
  bar: { position: "absolute", top: 0, right: 0, left: 0 },
  row: { height: bar, flexDirection: "row", alignItems: "center", gap: space.xs },
  side: { flexDirection: "row", alignItems: "center", flexGrow: 1, flexBasis: 0, minWidth: 0 },
  // The row reaches a little past the page, so that round buttons line up with the cards.
  lead: { paddingStart: 6 },
  end: { justifyContent: "flex-end" },
  wide: { flexGrow: 2 },
  small: { flexShrink: 1, alignItems: "center" },
});
// Compile-time check that this module matches the page contract.
export type PageCheck = Satisfies<PageModule, typeof Self>;
