import React, { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "../../platform/safe-area";
import * as haptics from "../../platform/haptics";
import { useAppearance } from "../appearance.tsx";
import { Label } from "../ui.tsx";
import { space, touch } from "../theme.ts";
import type { MenuItem, MenuProps } from "./contracts.ts";
import Icon from "./Icon";
import { Layer, unread, useCovered } from "./Layers.native.tsx";
import Press from "./Press";
import { easeOut } from "./easing.native.ts";
import { useStill } from "./motion";
import { time } from "./timing.ts";
type Box = { x: number; y: number; width: number; height: number };
const menuWidth = 248;
/**
 * Android's own menu can show neither icons nor the app's colors, so there the app draws one: beside
 * its button, on the side with more room, growing out of the corner it belongs to.
 */
export default function AndroidMenu({
  label,
  items,
  children,
  disabled,
  style,
  testID,
  handle,
}: MenuProps) {
  const { t } = useAppearance(),
    button = useRef<ComponentRef<typeof View>>(null),
    [from, setFrom] = useState<Box | null>(null);
  const open = () =>
    button.current?.measureInWindow((x, y, width, height) => setFrom({ x, y, width, height }));
  useImperativeHandle(handle, () => ({ open }));
  return (
    <View ref={button} collapsable={false} style={style}>
      <Press
        accessibilityRole="button"
        accessibilityLabel={t(label)}
        accessibilityState={{ expanded: Boolean(from), disabled }}
        disabled={disabled}
        onPress={open}
        testID={testID}
      >
        {children}
      </Press>
      {from ? (
        <Layer>
          <Panel label={label} items={items} from={from} onClosed={() => setFrom(null)} />
        </Layer>
      ) : null}
    </View>
  );
}
function Panel({
  label,
  items,
  from,
  onClosed,
}: {
  label: string;
  items: MenuItem[];
  from: Box;
  onClosed: () => void;
}) {
  const { colors, language, t } = useAppearance(),
    { width, height } = useWindowDimensions(),
    insets = useSafeAreaInsets(),
    still = useStill(),
    covered = useCovered(),
    shown = useSharedValue(0),
    leaving = useRef(false);
  const rtl = language === "ar",
    below = height - insets.bottom - from.y - from.height,
    above = from.y - insets.top,
    needs = items.length * touch + space.xs * 2,
    down = below >= needs + space.s || below >= above,
    atEnd = from.x + from.width / 2 > width / 2;
  useEffect(() => {
    shown.set(withTiming(1, { duration: time.quick, easing: easeOut }));
  }, [shown]);
  const leave = (then?: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    shown.set(
      withTiming(0, { duration: time.press, easing: easeOut }, () => {
        "worklet";
        scheduleOnRN(onClosed);
      }),
    );
    then?.();
  };
  const back = useRef(leave);
  back.current = leave;
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      back.current();
      return true;
    });
    return () => listener.remove();
  }, []);
  const look = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: still ? [] : [{ scale: 0.94 + shown.get() * 0.06 }],
  }));
  const chosen = items.findIndex((item) => item.chosen);
  return (
    <View style={styles.layer} {...unread(covered)}>
      <Pressable
        style={StyleSheet.absoluteFill}
        accessibilityRole="button"
        accessibilityLabel={t("Close")}
        onPress={() => leave()}
      />
      <Animated.View
        accessibilityRole="menu"
        accessibilityLabel={t(label)}
        style={[
          styles.panel,
          {
            direction: rtl ? "rtl" : "ltr",
            backgroundColor: colors.sheet,
            borderColor: colors.line,
            left: Math.max(
              space.xs,
              Math.min(
                width - menuWidth - space.xs,
                atEnd ? from.x + from.width - menuWidth : from.x,
              ),
            ),
            maxHeight: (down ? below : above) - space.s,
            ...(down
              ? { top: from.y + from.height + space.xxs }
              : { bottom: height - from.y + space.xxs }),
            transformOrigin: `${atEnd ? "right" : "left"} ${down ? "top" : "bottom"}`,
          },
          look,
        ]}
      >
        <ScrollView
          contentContainerStyle={styles.items}
          // A long list opens at the choice in use.
          contentOffset={{ x: 0, y: Math.max(0, (chosen - 3) * touch) }}
        >
          {items.map((item) => {
            const ink = item.danger ? colors.danger : colors.ink;
            return (
              <Press
                key={item.id}
                accessibilityRole={item.chosen === undefined ? "menuitem" : "radio"}
                accessibilityLabel={t(item.label)}
                accessibilityState={item.chosen === undefined ? {} : { checked: item.chosen }}
                give={1}
                onPress={() => {
                  haptics.selected();
                  leave(item.onPress);
                }}
                android_ripple={{ color: colors.soft }}
                style={styles.item}
              >
                <Label numberOfLines={2} style={[styles.text, { color: ink }]}>
                  {item.label}
                </Label>
                {item.chosen ? (
                  <Icon name="check" size={20} color={colors.tint} />
                ) : item.icon ? (
                  <Icon name={item.icon} size={20} color={item.danger ? ink : colors.muted} />
                ) : null}
              </Press>
            );
          })}
        </ScrollView>
      </Animated.View>
    </View>
  );
}
const styles = StyleSheet.create({
  layer: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 30 },
  panel: {
    position: "absolute",
    width: menuWidth,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: "0 8px 24px rgba(16, 36, 30, 0.22)",
    overflow: "hidden",
  },
  items: { paddingVertical: space.xs },
  item: {
    minHeight: touch,
    flexDirection: "row",
    alignItems: "center",
    gap: space.s,
    paddingHorizontal: space.l,
    paddingVertical: space.xs,
  },
  text: { flex: 1, fontSize: 16, lineHeight: 22 },
});
