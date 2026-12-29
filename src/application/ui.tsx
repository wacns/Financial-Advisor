import React from "react";
import type { ReactNode } from "react";
import { View, Text, StyleSheet, Platform, useWindowDimensions } from "react-native";
import type { StyleProp, TextProps, TextStyle, ViewStyle } from "react-native";
import { useAppearance, lightColors, translatedChildren } from "./appearance.tsx";
import Press from "./kit/Press";
import { Label, even, joined, start, systemFont } from "./Label.tsx";
import Rolling from "./kit/Rolling";
import Icon from "./kit/Icon";
import type { Feel } from "./kit/contracts.ts";
import type { IconName } from "./kit/iconNames.ts";
import { radius, sidebar, space, touch, type } from "./theme.ts";
export { Label };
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
const web = Platform.OS === "web";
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
      {...(web ? { "aria-level": level } : {})}
      {...even}
      style={[
        level === 1 ? styles.h1 : level === 2 ? styles.h2 : styles.h3,
        { color: colors.ink },
        start(language),
        style,
        joined(language),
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
  settling = false,
  busy = false,
  expanded,
  feel = quiet || secondary ? "none" : "tap",
  icon,
  label,
  style,
  testID,
}: {
  children?: ReactNode;
  onPress?: () => void;
  secondary?: boolean;
  /** Without a background, for actions repeated on every row of a list. */
  quiet?: boolean;
  /** Marks an action that removes something. */
  danger?: boolean;
  disabled?: boolean;
  /** Takes no press yet, for a moment too short to look any different. */
  settling?: boolean;
  /** At work on the last press, so another one waits. */
  busy?: boolean;
  /** For a button that shows or hides something: whether it is shown now. */
  expanded?: boolean;
  /** The haptic when it is pressed. Phones only. */
  feel?: Feel;
  icon?: IconName;
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors, t, language } = useAppearance(),
    off = disabled || busy,
    ink = off
      ? colors.muted
      : quiet || secondary
        ? danger
          ? colors.danger
          : colors.tint
        : danger
          ? colors.onDanger
          : colors.onAction,
    back = quiet
      ? "transparent"
      : off
        ? colors.soft
        : secondary
          ? danger
            ? colors.dangerSoft
            : colors.tintSoft
          : danger
            ? colors.danger
            : colors.action;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      accessibilityState={{ disabled: off || settling, expanded, busy }}
      aria-expanded={expanded}
      disabled={off || settling}
      onPress={onPress}
      testID={testID}
      feel={feel}
      style={({ hovered, pressed }) => [
        styles.button,
        { backgroundColor: back },
        quiet && styles.quiet,
        quiet && (hovered || pressed) && !off && { backgroundColor: colors.soft },
        !quiet && hovered && !off && { opacity: 0.88 },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={20} color={ink} strong /> : null}
      <Text style={[styles.buttonText, { color: ink }, joined(language)]}>
        {translatedChildren(children, t)}
      </Text>
    </Press>
  );
}
/** A round button with only an icon. The label is what screen readers and long presses say. */
export function IconButton({
  icon,
  label,
  onPress,
  filled = false,
  color,
  expanded,
  disabled = false,
  flip = false,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  /** The page's main action. */
  filled?: boolean;
  color?: string;
  expanded?: boolean;
  disabled?: boolean;
  flip?: boolean;
  testID?: string;
}) {
  const { colors, t } = useAppearance(),
    ink = disabled ? colors.muted : (color ?? (filled ? colors.onAction : colors.tint));
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      accessibilityState={{ disabled, expanded }}
      aria-expanded={expanded}
      disabled={disabled}
      onPress={onPress}
      feel={filled ? "tap" : "none"}
      give={0.92}
      testID={testID}
      style={({ hovered }) => [styles.round, hovered && !filled && { backgroundColor: colors.soft }]}
    >
      <View style={filled ? [styles.disc, { backgroundColor: colors.action }] : null}>
        <Icon name={icon} size={filled ? 20 : 22} color={ink} strong={filled} flip={flip} />
      </View>
    </Press>
  );
}
export function NavLink({
  children,
  onPress,
  active = false,
  href,
  style,
  textStyle,
  icon,
  label,
}: {
  children?: ReactNode;
  onPress: () => void;
  active?: boolean;
  /** Link target for the web, where the item renders as an anchor. */
  href?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  icon?: IconName;
  label?: string;
}) {
  const { colors, t } = useAppearance();
  return (
    <Press
      accessibilityRole="link"
      accessibilityLabel={t(label)}
      {...(web ? { href, "aria-current": active ? "page" : undefined } : {})}
      accessibilityState={{ selected: active }}
      give={1}
      onPress={(event) => {
        event.preventDefault?.();
        onPress();
      }}
      style={({ hovered, pressed }) => [
        styles.navItem,
        active
          ? { backgroundColor: colors.tintSoft }
          : (hovered || pressed) && { backgroundColor: colors.soft },
        style,
      ]}
    >
      {icon ? (
        <Icon name={icon} size={20} color={active ? colors.tint : colors.muted} strong={active} />
      ) : null}
      <Label
        style={[
          styles.navText,
          { fontWeight: active ? "600" : "500", color: active ? colors.tint : colors.ink },
          textStyle,
        ]}
      >
        {children ?? label}
      </Label>
    </Press>
  );
}
type BoxProps = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};
export function Card({ children, style, testID }: BoxProps) {
  const { colors } = useAppearance();
  return (
    <View
      testID={testID}
      style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }, style]}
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
  const { colors } = useAppearance();
  return (
    <Label {...props} style={[styles.muted, { color: colors.muted }, style]}>
      {children}
    </Label>
  );
}
/** A small mark beside a name: paused, late, demo. */
export function Chip({
  children,
  icon,
  tone = "plain",
}: {
  children?: ReactNode;
  icon?: IconName;
  tone?: "plain" | "good" | "attention" | "danger";
}) {
  const { colors } = useAppearance(),
    [ink, back] = {
      plain: [colors.muted, colors.soft],
      good: [colors.income, colors.incomeSoft],
      attention: [colors.attention, colors.attentionSoft],
      danger: [colors.danger, colors.dangerSoft],
    }[tone];
  return (
    <View style={[styles.chip, { backgroundColor: back }]}>
      {icon ? <Icon name={icon} size={16} color={ink} /> : null}
      <Label style={[styles.chipText, { color: ink }]}>{children}</Label>
    </View>
  );
}
/** The colored square behind the icon at the start of a row. */
export function IconTile({ icon, color }: { icon: IconName; color?: string }) {
  const { colors } = useAppearance();
  return (
    <View style={[styles.tile, { backgroundColor: colors.tintSoft }]}>
      <Icon name={icon} size={20} color={color ?? colors.tint} />
    </View>
  );
}
/**
 * A titled group of rows in one card, with a hairline between them. Give it the rows as children;
 * empty ones are left out.
 */
export function Section({
  title,
  action,
  footer,
  children,
  testID,
  plain = false,
}: {
  title?: ReactNode;
  /** Beside the title, such as a link to all of them. */
  action?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  testID?: string;
  /** Children that bring cards of their own. */
  plain?: boolean;
}) {
  const { colors } = useAppearance(),
    rows = React.Children.toArray(children);
  return (
    <View style={styles.section}>
      {title || action ? (
        <View style={styles.sectionTitle}>
          {typeof title === "string" ? (
            <Heading style={styles.sectionHeading}>{title}</Heading>
          ) : (
            title
          )}
          {/* A button without a surface ends where the card does. */}
          <View style={styles.sectionAction}>{action}</View>
        </View>
      ) : null}
      {plain ? (
        children
      ) : rows.length ? (
        <View
          testID={testID}
          style={[styles.group, { backgroundColor: colors.white, borderColor: colors.line }]}
        >
          {rows.map((row, index) => (
            <React.Fragment key={index}>
              {index ? <View style={[styles.hairline, { backgroundColor: colors.line }]} /> : null}
              {row}
            </React.Fragment>
          ))}
        </View>
      ) : null}
      {footer ? <Muted style={styles.sectionFooter}>{footer}</Muted> : null}
    </View>
  );
}
/** What a page or a list shows while it has nothing, with the one thing to do about it. */
export function Empty({
  children = "Nothing here yet. Add your first entry to get started.",
  title,
  icon,
  action,
  after,
}: {
  children?: ReactNode;
  title?: string;
  icon?: IconName;
  action?: { label: string; onPress: () => void; icon?: IconName };
  /** Under the button, such as Starters. */
  after?: ReactNode;
}) {
  const { colors } = useAppearance();
  if (!title && !icon && !action)
    return <Muted style={{ paddingVertical: space.l }}>{children}</Muted>;
  return (
    <View style={styles.empty}>
      {icon ? (
        <View style={[styles.emptyIcon, { backgroundColor: colors.tintSoft }]}>
          <Icon name={icon} size={28} color={colors.tint} />
        </View>
      ) : null}
      {title ? <Heading style={styles.centered}>{title}</Heading> : null}
      <Muted {...even} style={[styles.centered, styles.emptyText]}>{children}</Muted>
      {action ? (
        <Button icon={action.icon ?? "add"} onPress={action.onPress} style={{ marginTop: space.xs }}>
          {action.label}
        </Button>
      ) : null}
      {after}
    </View>
  );
}
export function Progress({
  value,
  label,
  tone,
}: {
  value?: number;
  label?: string;
  /** Goals and repayments only ever do well, so they stay green to the end. */
  tone?: "good";
}) {
  const { colors, t } = useAppearance();
  const now = Math.max(0, Math.min(100, Math.round(value || 0)));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={t(label)}
      accessibilityValue={{ min: 0, max: 100, now }}
      // The web version of React Native leaves accessibilityValue out.
      {...(web ? { "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": now } : {})}
      style={[styles.track, { backgroundColor: colors.soft }]}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${Math.max(0, Math.min(100, value || 0))}%`,
            // A missing value compares like 0, as undefined > 100 did.
            backgroundColor:
              tone === "good" || (value ?? 0) < 80
                ? colors.income
                : (value ?? 0) > 100
                  ? colors.danger
                  : colors.accent,
          },
        ]}
      />
    </View>
  );
}
/** From this window width on, the sidebar stays open beside the page. */
export const sidebarFrom = 1000;
/** The empty edge on each side of a page. */
export const pageEdge = (width: number) =>
  width >= sidebarFrom ? 40 : width >= 700 ? space.xxl : space.l;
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
    (width >= sidebarFrom ? sidebar : 0) -
    pageEdge(width) * 2 -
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
  rolls = false,
}: {
  children: string;
  size?: number;
  inset?: number;
  style?: StyleProp<TextStyle>;
  testID?: string;
  /** For the one amount a page is about: its digits roll when it changes. */
  rolls?: boolean;
}) {
  const fontSize = useAmountFit(inset).fontSize(children, size),
    Text = rolls ? Rolling : Label;
  return (
    <Text
      testID={testID}
      style={[
        styles.number,
        { fontSize, lineHeight: Math.round(fontSize * 1.35) },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export type Fact = {
  label: string;
  value: string;
  tone?: "income" | "danger";
  testID?: string;
};
/** Two to four numbers side by side. Those that do not fit beside the others start a new line. */
export function Facts({
  facts,
  dark = false,
  inset = 0,
  testID,
}: {
  facts: Fact[];
  /** On the page's dark card. */
  dark?: boolean;
  inset?: number;
  testID?: string;
}) {
  const { colors } = useAppearance(),
    fit = useAmountFit(inset);
  return (
    <View testID={testID} style={styles.facts}>
      {facts.map((fact) => (
        <View
          key={fact.label}
          testID={fact.testID}
          style={[
            styles.fact,
            // The estimate leaves room for a card's padding, which these do not have.
            { minWidth: Math.max(88, Math.min(fit.page - 48, fit.cardWidth(fact.value, 16) - 44)) },
          ]}
        >
          <Muted style={[type.caption, dark && { color: colors.onPrimaryMuted }]}>{fact.label}</Muted>
          <Label
            style={[
              type.rowAmount,
              {
                color: dark
                  ? colors.onPrimary
                  : fact.tone === "income"
                    ? colors.income
                    : fact.tone === "danger"
                      ? colors.danger
                      : colors.ink,
              },
            ]}
          >
            {fact.value}
          </Label>
        </View>
      ))}
    </View>
  );
}
/** The one number a page is about, first and largest, with what explains it. */
export function Hero({
  label,
  value,
  note,
  facts,
  children,
  testID,
}: {
  label: string;
  value: string;
  note?: ReactNode;
  facts?: Fact[];
  children?: ReactNode;
  /** Of the number itself. */
  testID?: string;
}) {
  const { colors } = useAppearance();
  return (
    <View style={[styles.hero, { backgroundColor: colors.primary }]}>
      <View style={styles.heroTop}>
        <Muted style={{ color: colors.onPrimaryMuted }}>{label}</Muted>
        <Amount rolls testID={testID} size={type.hero.fontSize} style={{ color: colors.onPrimary }}>
          {value}
        </Amount>
        {note ? <Muted style={{ color: colors.onPrimaryMuted }}>{note}</Muted> : null}
      </View>
      {children}
      {facts?.length ? <Facts dark facts={facts} /> : null}
    </View>
  );
}
/** The parts of a page below each other. */
export function Body({ children, testID }: { children?: ReactNode; testID?: string }) {
  return (
    <View testID={testID} style={styles.pageBody}>
      {children}
    </View>
  );
}
/** Side by side in a wide window, and below each other in a narrow one. */
export function Columns({ children }: { children?: ReactNode }) {
  const { page } = useAmountFit(),
    parts = React.Children.toArray(children);
  if (page < 760 || parts.length < 2) return <Body>{children}</Body>;
  return (
    <View style={styles.columns}>
      {parts.map((part, index) => (
        <View key={index} style={styles.column}>
          {part}
        </View>
      ))}
    </View>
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
const hairline = web ? 1 : StyleSheet.hairlineWidth;
export const styles = StyleSheet.create({
  pageBody: { gap: space.xxl },
  columns: { flexDirection: "row", alignItems: "flex-start", gap: space.xxl },
  column: { flex: 1, minWidth: 0, gap: space.xxl },
  facts: { flexDirection: "row", flexWrap: "wrap", columnGap: space.xl, rowGap: space.s },
  fact: { flexGrow: 1, flexBasis: 0, gap: 1 },
  hero: { padding: space.xl, borderRadius: radius.card + 4, borderCurve: "continuous", gap: space.l },
  heroTop: { gap: 2 },
  muted: { ...type.subhead },
  h1: { ...type.largeTitle, ...systemFont, color: colors.ink },
  h2: { ...type.title, ...systemFont, color: colors.ink },
  h3: { ...type.headline, ...systemFont, color: colors.ink },
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.s,
    maxWidth: "100%",
  },
  stack: { gap: space.l },
  card: {
    padding: space.l,
    borderWidth: hairline,
    borderColor: colors.line,
    borderRadius: radius.card,
    borderCurve: "continuous",
    backgroundColor: colors.white,
    gap: space.s,
  },
  button: {
    minHeight: touch,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: radius.control + 2,
    borderCurve: "continuous",
    flexDirection: "row",
    gap: space.xs,
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "100%",
  },
  quiet: { minWidth: touch, paddingHorizontal: space.s },
  buttonText: { ...type.headline, ...systemFont, textAlign: "center", flexShrink: 1 },
  round: {
    width: touch,
    height: touch,
    borderRadius: touch / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  disc: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.s,
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: space.s,
    borderRadius: radius.control,
    borderCurve: "continuous",
  },
  navText: { fontSize: 15, lineHeight: 20, flexShrink: 1 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "center",
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  chipText: { ...type.caption, fontWeight: "600" },
  tile: {
    width: 36,
    height: 36,
    borderRadius: radius.control,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  section: { gap: space.xs },
  sectionTitle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.s,
    minHeight: 28,
  },
  // Its touch area is higher than the title, and reaches into the room around it.
  sectionAction: { marginEnd: -space.s, marginVertical: (28 - touch) / 2 },
  sectionHeading: { flexShrink: 1 },
  sectionFooter: { ...type.caption, paddingHorizontal: space.xxs },
  group: {
    borderWidth: hairline,
    borderRadius: radius.card,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  hairline: { height: hairline, marginStart: space.l },
  empty: { alignItems: "center", gap: space.xs, paddingVertical: space.section, paddingHorizontal: space.l },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.xxs,
  },
  emptyText: { maxWidth: 340 },
  centered: { textAlign: "center" },
  number: { ...type.amount },
  /** An amount in running text or a list, whose digits line up with the ones above and below. */
  amount: { fontVariant: ["tabular-nums"] },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4 },
  divider: { height: hairline, backgroundColor: colors.line },
});
