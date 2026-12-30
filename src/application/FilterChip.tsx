import React, { useRef } from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import type { ReactNode } from "react";
import { useAppearance } from "./appearance.tsx";
import { Label } from "./ui.tsx";
import { capital } from "./fieldOptions.ts";
import Icon from "./kit/Icon";
import Menu from "./kit/Menu";
import Press from "./kit/Press";
import type { IconName } from "./kit/iconNames.ts";
import { radius, space } from "./theme.ts";
type Look = { icon?: IconName; active: boolean; opens?: boolean; children: string };
function Pill({ icon, active, opens = false, children }: Look) {
  const { colors } = useAppearance(),
    ink = active ? colors.tint : colors.ink;
  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: active ? colors.tintSoft : colors.white,
          borderColor: active ? colors.tint : colors.line,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={17} color={ink} /> : null}
      <Label numberOfLines={1} style={[styles.text, { color: ink }]}>
        {children}
      </Label>
      {opens ? <Icon name="expand" size={16} color={active ? colors.tint : colors.muted} /> : null}
    </View>
  );
}
/** A filter with a few choices, which shows the one in use. */
export function ChoiceChip({
  label,
  value,
  options,
  onChange,
  all = "all",
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  /** The choice that filters nothing. */
  all?: string;
}) {
  const { t } = useAppearance(),
    named = options.map((option) => ({
      ...option,
      label: option.label === option.value ? capital(t(option.label)) : t(option.label),
    })),
    shown = named.find((option) => option.value === value)?.label ?? value;
  return (
    <Menu
      label={`${t(label)}: ${shown}`}
      items={named.map((option) => ({
        id: option.value,
        label: option.label,
        chosen: option.value === value,
        onPress: () => onChange(option.value),
      }))}
    >
      <Pill active={value !== all} opens>
        {shown}
      </Pill>
    </Menu>
  );
}
/** A filter that is on or off, or a chip that opens something. */
export function PressChip({
  children,
  icon,
  active = false,
  label,
  toggles = false,
  onPress,
}: {
  children: string;
  icon?: IconName;
  active?: boolean;
  label?: string;
  toggles?: boolean;
  onPress: () => void;
}) {
  const { t } = useAppearance();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={t(label ?? children)}
      accessibilityState={toggles ? { selected: active } : undefined}
      {...(toggles ? { "aria-pressed": active } : {})}
      feel={toggles ? "select" : "none"}
      onPress={onPress}
    >
      <Pill icon={icon} active={active}>
        {children}
      </Pill>
    </Press>
  );
}
/** Chips on one line, which scrolls sideways when the window is too narrow for all of them. */
export function ChipRow({ children }: { children?: ReactNode }) {
  const { language } = useAppearance(),
    row = useRef<React.ComponentRef<typeof ScrollView>>(null),
    /** The language in which someone has moved it. */
    moved = useRef(""),
    // Android begins every row at its left end, which in Arabic is the last chip.
    fromRight = Platform.OS === "android" && language === "ar";
  return (
    <ScrollView
      // The place where it stands belongs to one direction.
      key={language}
      ref={row}
      onScrollBeginDrag={() => {
        moved.current = language;
      }}
      onContentSizeChange={() => {
        if (fromRight && moved.current !== language) row.current?.scrollToEnd({ animated: false });
      }}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={styles.row}
    >
      {children}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  // Chips slide under the edge of the page instead of being cut off before it.
  scroll: { flexGrow: 0, marginHorizontal: -space.l },
  row: { gap: space.xs, paddingHorizontal: space.l, alignItems: "center" },
  pill: {
    minHeight: 40,
    maxWidth: 240,
    marginVertical: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  text: { fontSize: 15, lineHeight: 20, fontWeight: "500", flexShrink: 1 },
});
