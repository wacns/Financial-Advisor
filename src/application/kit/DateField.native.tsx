import React, { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { formatDate, isCivilDate } from "../../locale.ts";
import { useAppearance } from "../appearance.tsx";
import { IconButton, Label } from "../ui.tsx";
import { darkColors, radius, space, touch } from "../theme.ts";
import type { DateFieldProps } from "./contracts.ts";
import Icon from "./Icon";
import Press from "./Press";
/** A civil date has no time zone, so it becomes noon wherever the phone is. */
const toDate = (value: string) => {
  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
};
const fromDate = (date: Date) =>
  [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
/** A date chosen from the phone's own calendar. */
export default function DateField({
  label,
  value,
  onChange,
  disabled,
  optional,
}: DateFieldProps) {
  const { colors, language, t } = useAppearance(),
    [open, setOpen] = useState(false),
    chosen = isCivilDate(value),
    now = chosen ? toDate(value) : new Date();
  const text = chosen
    ? formatDate(value, { weekday: "short", day: "numeric", month: "long", year: "numeric" })
    : t("Choose a date");
  const choose = () => {
    if (Platform.OS !== "android") return setOpen(!open);
    DateTimePickerAndroid.open({
      value: now,
      mode: "date",
      onValueChange: (_, date) => onChange(fromDate(date)),
    });
  };
  return (
    <View style={[styles.box, { borderColor: colors.field, backgroundColor: colors.white }]}>
      <View style={styles.row}>
        <Press
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${text}`}
          accessibilityState={{ expanded: Platform.OS === "ios" ? open : undefined, disabled }}
          disabled={disabled}
          give={1}
          onPress={choose}
          style={styles.value}
        >
          <Icon name="calendar" size={20} color={colors.muted} />
          <Label style={{ flex: 1, color: chosen ? colors.ink : colors.muted }}>{text}</Label>
        </Press>
        {value && optional ? (
          <IconButton
            icon="clear"
            color={colors.muted}
            label={`${t("Clear")} ${label}`}
            disabled={disabled}
            onPress={() => onChange("")}
          />
        ) : null}
      </View>
      {open ? (
        <DateTimePicker
          value={now}
          mode="date"
          display="inline"
          locale={language === "ar" ? "ar-BH" : "en-GB"}
          accentColor={colors.tint}
          themeVariant={colors === darkColors ? "dark" : "light"}
          onValueChange={(_, date) => {
            onChange(fromDate(date));
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.control, borderCurve: "continuous" },
  row: { flexDirection: "row", alignItems: "center" },
  value: {
    flex: 1,
    minHeight: touch,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.s,
  },
});
