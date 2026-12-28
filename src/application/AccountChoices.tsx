import React from "react";
import { Platform, Pressable } from "react-native";
import type { NativeSyntheticEvent } from "react-native";
import { Label, Muted, Row, Stack } from "./ui.tsx";
import { useAppearance } from "./appearance.tsx";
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
    <Stack style={{ gap: 8 }}>
      <Muted>
        {say("{label} · none selected means all accounts", { label: t(label) })}
      </Muted>
      <Row>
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
                {
                  borderWidth: 1,
                  borderColor: checked ? colors.field : colors.line,
                  borderRadius: 22,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  backgroundColor:
                    checked || hovered ? colors.soft : colors.white,
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Label>
                {checked ? "✓ " : ""}
                {asTyped(a.name)}
              </Label>
            </Pressable>
          );
        })}
      </Row>
    </Stack>
  );
}
