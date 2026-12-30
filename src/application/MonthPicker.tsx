import React, { useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { shiftPeriod } from "../domain/cycles.ts";
import { bahrainDate, formatDate, isCivilDate } from "../locale.ts";
import { typingProblem } from "./fieldOptions.ts";
import { useAppearance } from "./appearance.tsx";
import { IconButton, Label, styles as ui } from "./ui.tsx";
import Icon from "./kit/Icon";
import Menu from "./kit/Menu";
import { radius, space, touch, type } from "./theme.ts";
export const monthName = (month: string) =>
  formatDate(`${month}-01`, { month: "long", year: "numeric" });
type Shown = {
  month: string;
  /** What the page shows now, when that is not the month. */
  instead?: string;
  setMonth: (month: string) => void;
};
/** The months a menu offers: from five ahead to a year back, and the one in use. */
export function monthsAround(now: string, chosen: string): string[] {
  const near = Array.from({ length: 18 }, (_, index) => shiftPeriod(now, 5 - index));
  return !chosen || near.includes(chosen) ? near : [...near, chosen];
}
/**
 * A browser has its own month field, which also takes typing. It names the month in the browser's
 * language, so the app's own name for it lies on top until the field is in use.
 */
function MonthField({ month, instead, setMonth }: Shown) {
  const { colors, t } = useAppearance(),
    // Empty while the page shows something else, so that any month is a change, also the last one.
    shown = instead ? "" : month,
    [draft, setDraft] = useState(shown);
  useEffect(() => setDraft(shown), [shown]);
  const field = React.createElement("input", {
    type: "month",
    "aria-label": instead ? `${t("Selected month")}: ${instead}` : t("Selected month"),
    value: draft,
    dir: "ltr",
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setDraft(value);
      const day = `${value}-01`;
      if (isCivilDate(day) && !typingProblem("date", day)) setMonth(value);
    },
    // What was only half typed is dropped.
    onBlur: () => setDraft(shown),
    style: {
      font: "inherit",
      // iPhones zoom the page in on a smaller font when the field is tapped.
      fontSize: 16,
      fontWeight: 600,
      minHeight: 44,
      minWidth: 0,
      width: "100%",
      textAlign: "center",
      border: "none",
      background: "transparent",
      color: colors.ink,
    },
  });
  return (
    <View style={styles.middle} {...{ dataSet: { month: "" } }}>
      <View style={styles.over}>
        <Label aria-hidden numberOfLines={2} style={[type.headline, ui.amount, styles.words]}>
          {instead ?? monthName(month)}
        </Label>
        <Icon name="expand" size={18} color={colors.muted} />
      </View>
      {field}
    </View>
  );
}
/** The month a page shows: one step back or ahead, or any of the months around it from a menu. */
export default function MonthPicker({ month, instead, setMonth }: Shown) {
  const { colors, t } = useAppearance(),
    now = bahrainDate().slice(0, 7);
  return (
    <View style={[styles.box, { backgroundColor: colors.soft }]}>
      <IconButton
        icon="back"
        flip
        label="Previous month"
        onPress={() => setMonth(shiftPeriod(month, -1))}
      />
      {Platform.OS === "web" ? (
        <MonthField {...{ month, instead, setMonth }} />
      ) : (
        <Menu
          label={`${t("Selected month")}: ${instead ?? monthName(month)}`}
          style={styles.middle}
          items={monthsAround(now, month).map((one) => ({
            id: one,
            label: monthName(one),
            chosen: !instead && one === month,
            onPress: () => setMonth(one),
          }))}
        >
          <View style={styles.name}>
            <Label numberOfLines={2} style={[type.headline, ui.amount, styles.words]}>
              {instead ?? monthName(month)}
            </Label>
            <Icon name="expand" size={18} color={colors.muted} />
          </View>
        </Menu>
      )}
      <IconButton
        icon="forward"
        flip
        label="Next month"
        onPress={() => setMonth(shiftPeriod(month, 1))}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: radius.control + 2,
    borderCurve: "continuous",
    minHeight: touch,
  },
  middle: { flex: 1, minWidth: 0 },
  words: { textAlign: "center", flexShrink: 1 },
  over: {
    ...StyleSheet.absoluteFill,
    flexDirection: "row",
    gap: space.xxs,
    alignItems: "center",
    justifyContent: "center",
    pointerEvents: "none",
  },
  name: {
    minHeight: touch,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xxs,
  },
});
