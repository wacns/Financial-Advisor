import React from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Label } from "./ui.tsx";
import Icon from "./kit/Icon";
import type { IconName } from "./kit/iconNames.ts";
import { radius, space, type } from "./theme.ts";
/** Something good to know, beside what it is about. What went wrong is a Problem. */
export default function Notice({
  icon = "info",
  action,
  children,
}: {
  icon?: IconName;
  /** Such as a button to try again. */
  action?: ReactNode;
  children: string;
}) {
  const { colors } = useAppearance();
  return (
    <View style={[styles.box, { backgroundColor: colors.soft }]}>
      <Icon name={icon} size={20} color={colors.muted} />
      <Label accessibilityRole="status" style={[type.subhead, styles.text]}>
        {children}
      </Label>
      {action}
    </View>
  );
}
const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xs,
    padding: space.s,
    borderRadius: radius.control + 2,
    borderCurve: "continuous",
  },
  // Wide enough to read. A button that does not fit beside it moves to a line of its own.
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
});
