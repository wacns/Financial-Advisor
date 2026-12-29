import React from "react";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import type { NativeSyntheticEvent } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { IconTile, Label, Muted } from "./ui.tsx";
import Icon from "./kit/Icon";
import Menu from "./kit/Menu";
import Press from "./kit/Press";
import type { IconName } from "./kit/iconNames.ts";
import { radius, space, type } from "./theme.ts";
type Look = {
  icon: IconName;
  title: string;
  value?: string;
  /** A sentence about it, in small letters under the name. */
  about?: string;
};
/** The name at the start and the value at the end, or under it when both do not fit on a line. */
function Face({
  icon,
  title,
  value,
  about,
  danger = false,
  end,
}: Look & { danger?: boolean; end?: ReactNode }) {
  const { colors } = useAppearance();
  return (
    <View style={styles.row}>
      <IconTile icon={icon} color={danger ? colors.danger : undefined} />
      <View style={styles.texts}>
        <View style={styles.name}>
          <Label style={[type.body, danger && { color: colors.danger }]}>{title}</Label>
          {about ? <Muted>{about}</Muted> : null}
        </View>
        {value ? <Muted style={[type.body, styles.value]}>{value}</Muted> : null}
      </View>
      {end}
    </View>
  );
}
/** A setting that opens something, does something, or without `onPress` only says how it is. */
export default function SettingRow({
  onPress,
  opens = false,
  danger,
  disabled = false,
  ...look
}: Look & {
  onPress?: () => void;
  /** Leads to a form or another page. */
  opens?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  const { colors, t } = useAppearance();
  if (!onPress) return <Face {...look} danger={danger} />;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={[look.title, look.value, look.about].flatMap((part) => (part ? t(part) : [])).join(", ")}
      accessibilityState={{ disabled }}
      disabled={disabled}
      give={1}
      onPress={onPress}
      style={({ hovered, pressed }) => [
        (hovered || pressed) && { backgroundColor: colors.soft },
        disabled && styles.off,
      ]}
    >
      <Face
        {...look}
        danger={danger}
        end={opens ? <Icon name="forward" flip size={18} color={colors.muted} /> : null}
      />
    </Press>
  );
}
/** A setting with a few choices, in a menu beside it. */
export function ChoiceRow({
  icon,
  title,
  value,
  options,
  onChange,
}: {
  icon: IconName;
  title: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const { colors, t } = useAppearance(),
    shown = options.find((option) => option.value === value)?.label ?? value;
  return (
    <Menu
      label={`${t(title)}: ${t(shown)}`}
      items={options.map((option) => ({
        id: option.value || "none",
        label: option.label,
        chosen: option.value === value,
        onPress: () => {
          if (option.value !== value) onChange(option.value);
        },
      }))}
    >
      <Face
        icon={icon}
        title={title}
        value={shown}
        end={<Icon name="choose" size={18} color={colors.muted} />}
      />
    </Menu>
  );
}
/** A setting that is on or off. The whole row turns it. */
export function SwitchRow({
  icon,
  title,
  on,
  onChange,
  disabled = false,
}: {
  icon: IconName;
  title: string;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  const { colors, t } = useAppearance(),
    turn = () => onChange(!on);
  return (
    <Press
      accessibilityRole="switch"
      accessibilityLabel={t(title)}
      accessibilityState={{ checked: on, disabled }}
      // On the web a switch also turns with the space bar, which Pressable leaves out.
      {...(Platform.OS === "web"
        ? {
            "aria-checked": on,
            onKeyDown: (event: NativeSyntheticEvent<{ key: string; repeat?: boolean }>) => {
              if (event.nativeEvent.key !== " ") return;
              event.preventDefault();
              if (!event.nativeEvent.repeat && !disabled) turn();
            },
          }
        : {})}
      disabled={disabled}
      feel="select"
      give={1}
      onPress={turn}
      style={({ hovered, pressed }) => [
        (hovered || pressed) && { backgroundColor: colors.soft },
        disabled && styles.off,
      ]}
    >
      <Face
        icon={icon}
        title={title}
        end={
          <View
            style={[
              styles.track,
              on
                ? { backgroundColor: colors.tint, borderColor: colors.tint }
                : { backgroundColor: colors.soft, borderColor: colors.field },
            ]}
          >
            <View
              style={[
                styles.knob,
                on
                  ? [styles.on, { backgroundColor: colors.white }]
                  : [styles.offKnob, { backgroundColor: colors.field }],
              ]}
            />
          </View>
        }
      />
    </Press>
  );
}
const styles = StyleSheet.create({
  row: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: space.s,
    paddingVertical: 10,
    paddingHorizontal: space.l,
  },
  texts: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space.s,
  },
  name: { flexGrow: 1, maxWidth: "100%" },
  value: { maxWidth: "100%" },
  off: { opacity: 0.5 },
  track: {
    width: 50,
    height: 30,
    borderRadius: radius.pill,
    borderWidth: 2,
    justifyContent: "center",
  },
  knob: { borderRadius: radius.pill, marginHorizontal: 3 },
  on: { width: 20, height: 20, alignSelf: "flex-end" },
  // Smaller while off, so the two states differ in more than color and place.
  offKnob: { width: 14, height: 14, alignSelf: "flex-start" },
});
