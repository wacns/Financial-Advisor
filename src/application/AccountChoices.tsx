import React from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import type { NativeSyntheticEvent } from "react-native";
import { Label, Muted } from "./ui.tsx";
import { useAppearance } from "./appearance.tsx";
import Icon from "./kit/Icon";
import { radius, space, touch } from "./theme.ts";
import { asTyped, say } from "../sentences.ts";
import type { Workspace } from "../domain/types.ts";
export function AccountChoices({
  state,
  selected,
  onChange,
  label = "Included accounts",
}: {
  state: Pick<Workspace, "accounts">;
  /** Ids of the chosen accounts; none means all. */
  selected: string[];
  onChange: (selected: string[]) => void;
  label?: string;
}) {
  const { colors, t } = useAppearance();
  return (
    <View style={styles.group}>
      <Muted>
        {say("{label} · none selected means all accounts", { label: t(label) })}
      </Muted>
      <View style={styles.chips}>
        {state.accounts.map((a) => {
          const checked = selected.includes(a.id);
          const toggle = () =>
            onChange(
              checked ? selected.filter((id) => id !== a.id) : [...selected, a.id],
            );
          return (
            <Pressable
              key={a.id}
              accessibilityRole="checkbox"
              accessibilityLabel={`${t(label)}: ${asTyped(a.name)}`}
              accessibilityState={{ checked }}
              // On the web a checkbox is ticked with the space bar, which Pressable leaves out.
              {...(Platform.OS === "web"
                ? {
                    "aria-checked": checked,
                    onKeyDown: (
                      event: NativeSyntheticEvent<{ key: string; repeat?: boolean }>,
                    ) => {
                      if (event.nativeEvent.key !== " ") return;
                      event.preventDefault();
                      if (!event.nativeEvent.repeat) toggle();
                    },
                  }
                : {})}
              onPress={toggle}
              style={({ pressed, hovered }) => [
                styles.chip,
                {
                  borderColor: checked ? colors.tint : colors.line,
                  backgroundColor: checked
                    ? colors.tintSoft
                    : hovered
                      ? colors.soft
                      : colors.white,
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              {checked ? <Icon name="check" size={18} color={colors.tint} /> : null}
              <Label
                numberOfLines={2}
                style={[styles.name, { color: checked ? colors.tint : colors.ink }]}
              >
                {asTyped(a.name)}
              </Label>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  group: { gap: space.xs, minWidth: 0 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  chip: {
    // A long name stays inside the page, on two lines if it has to.
    maxWidth: "100%",
    minHeight: touch,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingVertical: space.xs,
    paddingHorizontal: space.l,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  name: { flexShrink: 1, minWidth: 0, fontWeight: "500" },
});
