import React from "react";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { GestureResponderEvent, ViewStyle } from "react-native";
import { DefaultKeyboardToolbarTheme, KeyboardToolbar } from "react-native-keyboard-controller";
import { useAppearance } from "../appearance.tsx";
import { space } from "../theme.ts";
import Icon from "./Icon";
import { reading } from "./reading.ts";
type BarButtonProps = {
  children?: ReactNode;
  disabled?: boolean;
  onPress: (event: GestureResponderEvent) => void;
  accessibilityLabel: string;
  testID: string;
  style?: ViewStyle;
};
/** The library's own buttons are read out in English whatever the app's language is. */
function BarButton({ children, disabled, accessibilityLabel, style, ...rest }: BarButtonProps) {
  const { t } = useAppearance();
  return (
    <Pressable
      {...rest}
      // Its margins are for left and right, which are the wrong way round in Arabic.
      style={accessibilityLabel === "Done" ? styles.done : style}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t(accessibilityLabel)}
      accessibilityState={{ disabled }}
      hitSlop={8}
    >
      {children}
    </Pressable>
  );
}
/** The library draws its own from two strokes, which fall apart in Arabic. */
function BarArrow({ type, disabled }: { type: "next" | "prev"; disabled?: boolean }) {
  const { colors } = useAppearance();
  return (
    <View style={[styles.arrow, type === "prev" && styles.up]}>
      <Icon name="expand" size={22} color={disabled ? colors.line : colors.tint} />
    </View>
  );
}
/** Above the keyboard: to the field before, to the next one, and Done. */
export default function KeyboardBar() {
  const { colors, language, t } = useAppearance(),
    look = {
      primary: colors.tint,
      disabled: colors.line,
      background: colors.soft,
      ripple: colors.softPressed,
    };
  return (
    <View pointerEvents="box-none" style={[styles.above, reading(language).style]}>
      <KeyboardToolbar
        button={BarButton}
        icon={BarArrow}
        doneText={t("Done")}
        theme={{ ...DefaultKeyboardToolbarTheme, light: look, dark: look }}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  arrow: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  up: { transform: [{ rotate: "180deg" }] },
  done: { marginStart: space.xs, marginEnd: space.l },
  // Over the sheets, which hold most of the fields. As big as the screen, because screen readers
  // skip what lies outside of its parent.
  above: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 25 },
});
