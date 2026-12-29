import React from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "../appearance.tsx";
import { Label } from "../ui.tsx";
import { radius, touch } from "../theme.ts";
import Press from "./Press";
import Thumb from "./Thumb";
/** Two to four choices side by side, of which one is always in use. */
export default function Segmented({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { colors, t } = useAppearance(),
    at = options.findIndex((option) => option.value === value);
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t(label)}
      style={[styles.box, { backgroundColor: colors.soft }]}
    >
      {at < 0 ? null : (
        <Thumb
          at={at}
          of={options.length}
          style={[styles.thumb, { backgroundColor: colors.thumb, borderColor: colors.line }]}
        />
      )}
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <Press
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={t(option.label)}
            accessibilityState={{ checked: chosen, disabled }}
            {...{ "aria-checked": chosen }}
            disabled={disabled}
            feel={chosen ? "none" : "select"}
            give={1}
            onPress={() => onChange(option.value)}
            style={styles.choice}
          >
            <Label
              style={[
                styles.text,
                { color: chosen ? colors.ink : colors.muted, fontWeight: chosen ? "600" : "500" },
              ]}
            >
              {option.label}
            </Label>
          </Press>
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    borderRadius: radius.control + 2,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  thumb: {
    borderRadius: radius.control,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  choice: {
    flex: 1,
    minHeight: touch,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  text: { fontSize: 15, lineHeight: 20, textAlign: "center" },
});
