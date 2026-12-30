import React, { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { IconButton, Label } from "./ui.tsx";
import Sheet from "./kit/Sheet";
import { bar, space, type } from "./theme.ts";
/** Whether a sheet is on screen. It stays there while it slides away. */
export function useSheet() {
  const [stage, setStage] = useState<"open" | "closing" | null>(null);
  const change = useMemo(
    () => ({
      show: () => setStage("open"),
      close: () => setStage((now) => (now ? "closing" : null)),
      closed: () => setStage(null),
    }),
    [],
  );
  return { ...change, shown: stage !== null, open: stage === "open" };
}
export type SheetState = ReturnType<typeof useSheet>;
/** A sheet with its title in the middle of the bar and a way out beside it. */
export default function TitledSheet({
  sheet,
  title,
  locked,
  children,
  testID,
}: {
  sheet: SheetState;
  title: string;
  /** Keeps it in place while something is being saved. */
  locked?: boolean;
  children?: ReactNode;
  testID?: string;
}) {
  const { colors } = useAppearance();
  return sheet.shown ? (
    <Sheet
      open={sheet.open}
      onRequestClose={sheet.close}
      onClosed={sheet.closed}
      label={title}
      locked={locked}
      testID={testID}
      bar={
        <View style={styles.bar}>
          <View style={styles.side} />
          <Label numberOfLines={2} style={[type.headline, styles.title]}>
            {title}
          </Label>
          <IconButton
            icon="close"
            label="Close"
            color={colors.muted}
            disabled={locked}
            onPress={sheet.close}
          />
        </View>
      }
    >
      {children}
    </Sheet>
  ) : null;
}
const styles = StyleSheet.create({
  bar: { minHeight: bar, flexDirection: "row", alignItems: "center", paddingHorizontal: space.xs },
  side: { width: 48 },
  title: { flex: 1, textAlign: "center" },
});
