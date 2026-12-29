import React from "react";
import { StyleSheet, View } from "react-native";
import { categoryName, say } from "../sentences.ts";
import { categoryIcon } from "./accountIcon.ts";
import { useAppearance } from "./appearance.tsx";
import type { FieldOption } from "./enhancementForms.ts";
import { choicesOf } from "./fieldOptions.ts";
import { Label } from "./ui.tsx";
import Icon from "./kit/Icon";
import Menu from "./kit/Menu";
import Press from "./kit/Press";
import type { IconName } from "./kit/iconNames.ts";
import { radius, savedColor, space, touch } from "./theme.ts";
type PickProps = {
  label: string;
  value: unknown;
  options?: readonly FieldOption[];
  disabled?: boolean;
  error?: string;
};
function Named({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  const { colors } = useAppearance();
  return (
    <View style={styles.field}>
      <Label style={styles.label}>{label}</Label>
      {children}
      {error ? (
        <Label accessibilityRole="alert" style={[styles.problem, { color: colors.danger }]}>
          {error}
        </Label>
      ) : null}
    </View>
  );
}
/** The categories chosen so far, each of which goes at a press, and a menu with the others. */
export function CategoryPicks({
  label,
  value,
  options = [],
  disabled = false,
  error,
  onChange,
}: PickProps & { onChange: (paths: string[]) => void }) {
  const { colors, t } = useAppearance(),
    chosen = Array.isArray(value) ? value.map(String) : [],
    left = choicesOf(options, t).filter((choice) => !chosen.includes(choice.value));
  return (
    <Named {...{ label, error }}>
      <View style={styles.chips}>
        {chosen.map((path) => (
          <Press
            key={path}
            accessibilityRole="button"
            accessibilityLabel={say("Remove {name}", { name: categoryName(path) })}
            feel="select"
            disabled={disabled}
            onPress={() => onChange(chosen.filter((one) => one !== path))}
            style={[styles.chip, { backgroundColor: colors.tintSoft, borderColor: colors.tint }]}
          >
            <Icon name={categoryIcon(path) ?? "categories"} size={18} color={colors.tint} />
            <Label style={[styles.words, { color: colors.tint }]}>{categoryName(path)}</Label>
            <Icon name="close" size={16} color={colors.tint} />
          </Press>
        ))}
        {left.length ? (
          <Menu
            label={`${t("Add category")}: ${t(label)}`}
            disabled={disabled}
            items={left.map((choice) => ({
              id: choice.value,
              label: choice.label,
              onPress: () => onChange([...chosen, choice.value]),
            }))}
          >
            <View
              style={[
                styles.chip,
                {
                  backgroundColor: colors.white,
                  borderColor: error ? colors.danger : colors.field,
                },
              ]}
            >
              <Icon name="add" size={18} color={colors.tint} />
              <Label style={[styles.words, { color: colors.tint }]}>Add category</Label>
            </View>
          </Menu>
        ) : null}
      </View>
    </Named>
  );
}
/** One color or one icon of a few, seen rather than named. */
export function Swatches({
  label,
  value,
  options = [],
  disabled = false,
  error,
  onChange,
  icons,
}: PickProps & {
  onChange: (value: string) => void;
  /** What each choice looks like, when they are icons. */
  icons?: Readonly<Record<string, IconName>>;
}) {
  const { colors, t } = useAppearance(),
    known = choicesOf(options, t),
    now = String(value ?? ""),
    // An older version of the app could save another color.
    all = known.some((choice) => choice.value === now)
      ? known
      : [{ value: now, label: t("As it is now") }, ...known],
    look = ({ value }: { value: string }) => icons?.[value] ?? value,
    // The icon that comes by itself is one of the others, which would then be there twice.
    choices = all.filter(
      (choice, i) => choice.value === now || all.findIndex((one) => look(one) === look(choice)) === i,
    );
  return (
    <Named {...{ label, error }}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t(label)} style={styles.swatches}>
        {choices.map((choice) => {
          const chosen = choice.value === now,
            color = icons || !choice.value ? colors.soft : savedColor(choice.value, colors);
          return (
            <Press
              key={choice.value}
              accessibilityRole="radio"
              accessibilityLabel={choice.label}
              accessibilityState={{ checked: chosen, disabled }}
              {...{ "aria-checked": chosen }}
              feel="select"
              disabled={disabled}
              onPress={() => onChange(choice.value)}
              style={[styles.swatch, { borderColor: chosen ? colors.tint : "transparent" }]}
            >
              <View style={[styles.dot, { backgroundColor: color }]}>
                {icons ? (
                  <Icon
                    name={icons[choice.value] ?? "accounts"}
                    size={20}
                    color={chosen ? colors.tint : colors.ink}
                  />
                ) : chosen ? (
                  <Icon name="check" size={20} color={choice.value ? colors.white : colors.tint} />
                ) : null}
              </View>
            </Press>
          );
        })}
      </View>
    </Named>
  );
}
const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  problem: { fontSize: 14, lineHeight: 20, fontWeight: "500" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  chip: {
    minHeight: touch,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  words: { fontSize: 15, lineHeight: 20, fontWeight: "500", flexShrink: 1 },
  // The rings begin in line with the fields.
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: space.xxs, marginHorizontal: -4 },
  swatch: {
    width: touch,
    height: touch,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: 2,
  },
  dot: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
  },
});
