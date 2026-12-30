import React from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Button, IconButton, Label } from "./ui.tsx";
import { bar, space, type } from "./theme.ts";
/** The top of a sheet: its title in the middle, a way out at the end, and perhaps one more thing. */
export default function SheetBar({
  title,
  start,
  onDone,
  onClose,
}: {
  title: string;
  start?: ReactNode;
  /** For a sheet where something was chosen. */
  onDone?: () => void;
  /** For a sheet that only shows something. */
  onClose?: () => void;
}) {
  const { colors } = useAppearance();
  return (
    <View style={styles.bar}>
      <View style={styles.side}>{start}</View>
      <Label numberOfLines={1} style={[type.headline, styles.title]}>
        {title}
      </Label>
      <View style={[styles.side, styles.end]}>
        {onDone ? (
          <Button quiet onPress={onDone}>
            Done
          </Button>
        ) : onClose ? (
          <IconButton icon="close" label="Close" color={colors.muted} onPress={onClose} />
        ) : null}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  bar: { minHeight: bar, flexDirection: "row", alignItems: "center", paddingHorizontal: space.xs },
  side: { minWidth: 64, flexDirection: "row" },
  end: { justifyContent: "flex-end" },
  title: { flex: 1, textAlign: "center" },
});
