import React from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "../appearance.tsx";
import { reading } from "./reading.ts";
import { Label } from "../ui.tsx";
import { radius, space, touch } from "../theme.ts";
import Icon from "./Icon";
import Press from "./Press";
import type { ToastProps } from "./contracts.ts";
/** Long enough to read, and longer when there is something to decide. */
export const toastTime = (text: string, choice: boolean) =>
  Math.max(choice ? 7000 : 3500, 1500 + text.length * 60);
export function ToastBody({
  text,
  tone,
  action,
  onDismiss,
}: Pick<ToastProps, "text" | "tone" | "action" | "onDismiss">) {
  const { colors, language, t } = useAppearance(),
    { props, style } = reading(language),
    problem = tone === "problem";
  const choice = action ? (
    <Press
      accessibilityRole="button"
      accessibilityLabel={t(action.label)}
      feel="tap"
      onPress={action.onPress}
      style={styles.choice}
    >
      <Label style={[styles.choiceText, { color: colors.onToastAction }]}>{action.label}</Label>
    </Press>
  ) : null;
  const words = <Label style={[styles.text, { color: colors.onToast }]}>{text}</Label>;
  if (!problem)
    return (
      <View
        {...props}
        style={[
          styles.box,
          styles.row,
          style,
          { backgroundColor: colors.toast, paddingVertical: action ? 0 : space.s },
          action ? styles.beside : null,
        ]}
      >
        {words}
        {choice}
      </View>
    );
  return (
    <View {...props} style={[styles.box, styles.problem, style, { backgroundColor: colors.toast }]}>
      <View style={styles.told}>
        <View style={styles.sign}>
          <Icon name="warning" size={20} color={colors.onToastAction} />
        </View>
        <View style={styles.words}>{words}</View>
        <Press
          accessibilityRole="button"
          accessibilityLabel={t("Dismiss")}
          onPress={onDismiss}
          style={styles.close}
        >
          <Icon name="close" size={18} color={colors.onToast} />
        </Press>
      </View>
      {/* On a line of its own, so that a longer text has room on a phone. */}
      {choice ? <View style={styles.under}>{choice}</View> : null}
    </View>
  );
}
const styles = StyleSheet.create({
  box: {
    maxWidth: 480,
    minHeight: touch,
    borderCurve: "continuous",
    boxShadow: "0 8px 24px rgba(8, 24, 18, 0.24)",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.l,
    borderRadius: 24,
  },
  // The button brings some of the room at its side itself.
  beside: { paddingEnd: space.xs },
  problem: { borderRadius: radius.card, paddingVertical: space.xxs },
  told: { flexDirection: "row", alignItems: "flex-start" },
  sign: { height: touch, justifyContent: "center", paddingStart: space.s, paddingEnd: space.xs },
  words: { flexShrink: 1, flexGrow: 1, minHeight: touch, justifyContent: "center", paddingVertical: space.s },
  close: { width: touch, height: touch, alignItems: "center", justifyContent: "center" },
  // Its words start where the text above them starts.
  under: { flexDirection: "row", paddingStart: space.xs + 20, marginTop: -space.s },
  text: { flexShrink: 1, fontSize: 15, lineHeight: 20 },
  choice: { minHeight: touch, minWidth: touch, justifyContent: "center", paddingHorizontal: space.s },
  choiceText: { fontWeight: "700", fontSize: 15 },
});
