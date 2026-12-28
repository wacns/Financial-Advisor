import React from "react";
import type { ReactNode } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";
import type { StyleProp, TextProps, TextStyle, ViewStyle } from "react-native";
import {
  useAppearance,
  lightColors,
  translatedChildren,
} from "./appearance.tsx";
export const colors = lightColors;
/**
 * Renders an unchecked value exactly as React rendered it before it was typed: strings, numbers,
 * booleans and empty values as is, arrays item by item, functions as nothing, and any other
 * object fails the render the way React does.
 */
export const display = (value: unknown): ReactNode => {
  if (
    value == null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  )
    return value;
  if (Array.isArray(value)) return value.map(display);
  if (typeof value === "function") return null;
  throw Error(`Objects are not valid as a React child (found: ${String(value)}).`);
};
export function Label({ children, style, ...props }: TextProps) {
  const { colors, language, t } = useAppearance();
  if (Platform.OS !== "web" && props.accessibilityRole === "status") {
    delete props.accessibilityRole;
    props.accessibilityLiveRegion = "polite";
  }
  return (
    <Text
      {...props}
      style={[
        styles.body,
        { color: colors.ink, textAlign: language === "ar" ? "right" : "left" },
        style,
      ]}
    >
      {translatedChildren(children, t)}
    </Text>
  );
}
export function Heading({
  children,
  level = 2,
  style,
}: {
  children?: ReactNode;
  level?: number;
  style?: StyleProp<TextStyle>;
}) {
  const { colors, language, t } = useAppearance();
  return (
    <Text
      accessibilityRole="header"
      {...(Platform.OS === "web" ? { "aria-level": level } : {})}
      style={[
        level === 1 ? styles.h1 : styles.h2,
        { color: colors.ink, textAlign: language === "ar" ? "right" : "left" },
        style,
      ]}
    >
      {translatedChildren(children, t)}
    </Text>
  );
}
export function Button({
  children,
  onPress,
  secondary = false,
  quiet = false,
  danger = false,
  disabled = false,
  expanded,
  label,
  style,
  testID,
}: {
  children?: ReactNode;
  onPress?: () => void;
  secondary?: boolean;
  /** Without an outline, for actions repeated on every row of a list. */
  quiet?: boolean;
  /** Marks an action that removes something. */
  danger?: boolean;
  disabled?: boolean;
  /** For a button that shows or hides something: whether it is shown now. */
  expanded?: boolean;
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors, t } = useAppearance();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      accessibilityState={{ disabled, expanded }}
      aria-expanded={expanded}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed, hovered }) => [
        styles.button,
        quiet
          ? {
              backgroundColor: hovered ? colors.soft : "transparent",
              borderColor: "transparent",
              minWidth: 44,
              paddingHorizontal: 8,
            }
          : secondary
            ? { backgroundColor: colors.white, borderColor: colors.line }
            : { backgroundColor: colors.primary, borderColor: colors.primary },
        (pressed || hovered) && { opacity: 0.82 },
        disabled && { opacity: 0.42 },
        style,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          {
            color: danger
              ? colors.danger
              : secondary || quiet
                ? colors.ink
                : colors.onPrimary,
          },
        ]}
      >
        {translatedChildren(children, t)}
      </Text>
    </Pressable>
  );
}
export function NavLink({
  children,
  onPress,
  active = false,
  href,
  style,
  textStyle,
  label,
}: {
  children?: ReactNode;
  onPress: () => void;
  active?: boolean;
  /** Link target for the web, where the item renders as an anchor. */
  href?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  label?: string;
}) {
  const { colors, t } = useAppearance();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={t(label)}
      {...(Platform.OS === "web"
        ? { href, "aria-current": active ? "page" : undefined }
        : {})}
      accessibilityState={{ selected: active }}
      onPress={(event) => {
        event.preventDefault?.();
        onPress();
      }}
      style={({ hovered, pressed }) => [
        styles.navItem,
        (active || hovered || pressed) && { backgroundColor: colors.soft },
        pressed && { opacity: 0.7 },
        style,
      ]}
    >
      <Label
        style={[
          {
            fontWeight: active ? "700" : "500",
            color: active ? colors.ink : colors.muted,
          },
          textStyle,
        ]}
      >
        {typeof children === "string" && label
          ? children.replace(label, t(label))
          : translatedChildren(children, t)}
      </Label>
    </Pressable>
  );
}
type BoxProps = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};
export function Card({ children, style, testID }: BoxProps) {
  const { colors, language, t } = useAppearance();
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { backgroundColor: colors.white, borderColor: colors.line },
        style,
      ]}
    >
      {children}
    </View>
  );
}
/** Follows the writing direction set on the page, so it must not be reversed for Arabic as well. */
export function Row({ children, style, testID }: BoxProps) {
  return (
    <View testID={testID} style={[styles.row, style]}>
      {children}
    </View>
  );
}
export function Stack({ children, style }: BoxProps) {
  return <View style={[styles.stack, style]}>{children}</View>;
}
export function Muted({ children, style, ...props }: TextProps) {
  const { colors, language, t } = useAppearance();
  return (
    <Label
      {...props}
      style={[{ color: colors.muted, fontSize: 13, lineHeight: 21 }, style]}
    >
      {children}
    </Label>
  );
}
export function Empty({
  children = "Nothing here yet. Add your first entry to get started.",
}: {
  children?: ReactNode;
}) {
  return <Muted style={{ paddingVertical: 20 }}>{children}</Muted>;
}
export function Progress({ value, label }: { value?: number; label?: string }) {
  const { colors, t } = useAppearance();
  const now = Math.max(0, Math.min(100, Math.round(value || 0)));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={t(label)}
      accessibilityValue={{ min: 0, max: 100, now }}
      // The web version of React Native leaves accessibilityValue out.
      {...(Platform.OS === "web"
        ? { "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": now }
        : {})}
      style={[styles.track, { backgroundColor: colors.soft }]}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${Math.max(0, Math.min(100, value || 0))}%`,
            // A missing value compares like 0, as undefined > 100 did.
            backgroundColor: (value ?? 0) > 100 ? colors.danger : colors.accent,
          },
        ]}
      />
    </View>
  );
}
/** From this window width on, the sidebar stays open beside the page. */
export const sidebarFrom = 1000;
/**
 * From one account or date to another. In Arabic the direction is set around the whole phrase and
 * around both names, as a name or date in Latin letters would otherwise swap or reverse them.
 */
export const fromTo = (language: string, from: string, to: string) =>
  language === "ar"
    ? `\u2067\u2068${from}\u2069 إلى \u2068${to}\u2069\u2069`
    : `${from} → ${to}`;
/** The most room an amount can need on one line, in any of the fonts the app falls back to. */
const amountWidth = (text: string, size: number) =>
  // Arabic amounts start with marks that set the direction and take no room.
  [...text.replace(/[\u200e\u200f\u061c]/g, "")].reduce(
    (width, letter) =>
      width +
      size * (/[\d٠-٩+−-]/.test(letter) ? 0.64 : /[\s.,٫٬]/.test(letter) ? 0.3 : 0.75) +
      styles.number.letterSpacing,
    0,
  );
/**
 * Room for amounts, which must never wrap in the middle of a number: a card is at least as wide as
 * its amount, and an amount too long for the whole page gets smaller instead. The inset is the
 * padding of a card around the amount's own card.
 */
export function useAmountFit(inset = 0) {
  const { width, fontScale } = useWindowDimensions();
  // Page padding, the sidebar, and the scroll bar of a desktop browser.
  const page =
    width -
    (width >= sidebarFrom ? 250 + 76 : 36) -
    (Platform.OS === "web" ? 17 : 0) -
    inset;
  return {
    page,
    cardWidth: (text: string, size = styles.number.fontSize) =>
      Math.min(page, Math.ceil(amountWidth(text, size * fontScale)) + 48),
    fontSize: (text: string, size = styles.number.fontSize) =>
      Math.min(
        size,
        Math.floor((size * (page - 48)) / amountWidth(text, size * fontScale)),
      ),
  };
}
export function Amount({
  children,
  size,
  inset,
  style,
  testID,
}: {
  children: string;
  size?: number;
  inset?: number;
  style?: StyleProp<TextStyle>;
  testID?: string;
}) {
  const fontSize = useAmountFit(inset).fontSize(children, size);
  return (
    <Label
      testID={testID}
      style={[
        styles.number,
        { fontSize, lineHeight: Math.round(fontSize * 1.35) },
        style,
      ]}
    >
      {children}
    </Label>
  );
}
export function Stat({
  title,
  value,
  note,
  dark = false,
  inset,
  testID,
}: {
  title?: ReactNode;
  value?: ReactNode;
  note?: ReactNode;
  dark?: boolean;
  /** Set to 48 inside another card. */
  inset?: number;
  testID?: string;
}) {
  const { colors } = useAppearance();
  const fit = useAmountFit(inset),
    text = typeof value === "number" ? String(value) : value;
  return (
    <Card
      testID={testID}
      style={[
        {
          flex: 1,
          minWidth: Math.max(
            185,
            typeof text === "string" ? fit.cardWidth(text) : 0,
          ),
        },
        dark && {
          backgroundColor: colors.primary,
          borderColor: colors.primary,
        },
      ]}
    >
      <Muted style={dark && { color: colors.onPrimaryMuted }}>{title}</Muted>
      {typeof text === "string" ? (
        <Amount inset={inset} style={dark && { color: colors.onPrimary }}>
          {text}
        </Amount>
      ) : (
        <Label style={[styles.number, dark && { color: colors.onPrimary }]}>
          {text}
        </Label>
      )}
      <Muted style={dark && { color: colors.onPrimaryMuted }}>{note}</Muted>
    </Card>
  );
}
export const styles = StyleSheet.create({
  body: {
    fontSize: 15,
    lineHeight: 23,
    color: colors.ink,
    fontFamily:
      Platform.OS === "web"
        ? "Inter, system-ui, -apple-system, sans-serif"
        : undefined,
  },
  h1: {
    fontSize: 32,
    lineHeight: 40,
    fontWeight: "600",
    letterSpacing: -1,
    color: colors.ink,
  },
  h2: { fontSize: 19, lineHeight: 26, fontWeight: "600", color: colors.ink },
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
    maxWidth: "100%",
  },
  stack: { gap: 18 },
  card: {
    padding: 23,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 17,
    backgroundColor: colors.white,
    gap: 12,
  },
  button: {
    minHeight: 44,
    paddingVertical: 11,
    paddingHorizontal: 17,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    maxWidth: "100%",
  },
  primary: { backgroundColor: colors.ink, borderColor: colors.ink },
  secondary: { backgroundColor: colors.white, borderColor: colors.line },
  buttonText: { fontSize: 14, fontWeight: "600", textAlign: "center" },
  navItem: { paddingVertical: 12, paddingHorizontal: 15, borderRadius: 9 },
  number: {
    fontSize: 29,
    lineHeight: 39,
    fontWeight: "600",
    letterSpacing: -0.8,
    fontVariant: ["tabular-nums"],
  },
  /** An amount in running text or a list, whose digits line up with the ones above and below. */
  amount: { fontVariant: ["tabular-nums"] },
  track: {
    height: 7,
    borderRadius: 8,
    backgroundColor: colors.soft,
    overflow: "hidden",
  },
  fill: { height: 7, borderRadius: 8 },
  divider: { height: 1, backgroundColor: colors.line },
});
