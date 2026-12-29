import React from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Label } from "./ui.tsx";
import Icon from "./kit/Icon";
import { radius, space, type } from "./theme.ts";
/** What went wrong, beside the thing it is about. Draws nothing while there is no problem. */
export default function Problem({ children }: { children?: string }) {
  const { colors } = useAppearance();
  return children ? (
    <View style={[styles.box, { backgroundColor: colors.dangerSoft }]}>
      <Icon name="error" size={20} color={colors.danger} />
      <Label accessibilityRole="alert" style={[styles.text, { color: colors.danger }]}>
        {children}
      </Label>
    </View>
  ) : null;
}
const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    padding: space.s,
    borderRadius: radius.control,
    borderCurve: "continuous",
  },
  text: { ...type.subhead, flex: 1, minWidth: 0 },
});
