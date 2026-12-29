import React, { useMemo, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { Label, Muted, Section, useAmountFit } from "./ui.tsx";
import Press from "./kit/Press";
import { monthName } from "./MonthPicker.tsx";
import { monthlyTrend } from "../reports.ts";
import { displayLanguage, formatDate, formatMoney as money } from "../locale.ts";
import { say } from "../sentences.ts";
import { must } from "../guards.ts";
import { radius, space, type } from "./theme.ts";
import type { Workspace } from "../domain/types.ts";
/** The smallest round amount above every column, whose half is round as well. */
export function scaleTop(largest: number): number {
  const unit = 10 ** Math.floor(Math.log10(largest));
  return unit * ([1, 2, 4, 6, 8].find((step) => step * unit >= largest) ?? 10);
}
/** The amounts beside the lines, all in the same unit. */
function scaleLabel(amount: number, top: number): string {
  const written = (value: number) =>
    value.toLocaleString(displayLanguage() === "ar" ? "ar-BH" : "en-BH", {
      maximumFractionDigits: 3,
    });
  if (amount && top >= 1e6) return say("{amount}M", { amount: written(amount / 1e6) });
  if (amount && top >= 1e4) return say("{amount}K", { amount: written(amount / 1e3) });
  return written(amount);
}
/** Six months of money in and out side by side, with the amounts of the chosen one above them. */
export default function TrendChart({ state, month }: { state: Workspace; month: string }) {
  const { colors } = useAppearance(),
    fit = useAmountFit(),
    [chosen, setChosen] = useState(month);
  const trend = useMemo(() => monthlyTrend(state, month), [state, month]),
    largest = Math.max(...trend.flatMap((row) => [row.income, row.expenses]));
  if (!(largest > 0)) return null;
  const top = scaleTop(largest),
    shown = trend.find((row) => row.month === chosen) ?? must(trend.at(-1), "latest month"),
    // Spending is what people come to follow, so it has the strong color and income the quiet one.
    // Two colors of different lightness also stay apart for people who see few colors.
    series = [
      { label: "Money in", of: "income", color: colors.field },
      { label: "Money out", of: "expenses", color: colors.action },
    ] as const;
  return (
    <Section title="Last six months" testID="trend-details">
      <View style={styles.box}>
        <View style={styles.shown}>
          <Label style={type.headline}>{monthName(shown.month)}</Label>
          <View style={styles.amounts}>
            {series.map(({ label, of, color }) => {
              const text = money(shown[of]);
              return (
                <View
                  key={of}
                  style={[
                    styles.amount,
                    { minWidth: Math.min(fit.page - space.section, fit.cardWidth(text, 16) - 28) },
                  ]}
                >
                  <View style={[styles.key, { backgroundColor: color }]} />
                  <View>
                    <Muted style={type.caption}>{label}</Muted>
                    <Label style={type.rowAmount}>{text}</Label>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
        <View style={styles.chart}>
          <View style={styles.plot}>
            {[1, 0.5, 0].map((at) => (
              <View
                key={at}
                style={[styles.line, { top: height * (1 - at), backgroundColor: colors.line }]}
              />
            ))}
            {trend.map((row) => {
              const active = row === shown;
              return (
                <Press
                  key={row.month}
                  testID="trend-row"
                  accessibilityRole="button"
                  accessibilityLabel={`${monthName(row.month)}: ${say(
                    "In {income} · Out {expenses}",
                    { income: money(row.income), expenses: money(row.expenses) },
                  )}`}
                  accessibilityState={{ selected: active }}
                  {...(Platform.OS === "web" ? { "aria-pressed": active } : {})}
                  give={1}
                  feel="select"
                  onPress={() => setChosen(row.month)}
                  onHoverIn={() => setChosen(row.month)}
                  style={styles.month}
                >
                  <View
                    style={[styles.columns, active && { backgroundColor: colors.soft }]}
                  >
                    {series.map(({ of, color }) => (
                      <View
                        key={of}
                        style={[
                          styles.column,
                          {
                            backgroundColor: color,
                            // A small amount still shows as a line.
                            height: row[of] > 0 ? Math.max(2, (row[of] / top) * height) : 0,
                          },
                        ]}
                      />
                    ))}
                  </View>
                  <Label
                    numberOfLines={1}
                    // The month above the chart grows with the text size; there is no room to here.
                    maxFontSizeMultiplier={1.2}
                    style={[
                      styles.name,
                      { color: active ? colors.ink : colors.muted },
                      active && { fontWeight: "700" },
                    ]}
                  >
                    {formatDate(`${row.month}-15`, { month: "short" })}
                  </Label>
                </Press>
              );
            })}
          </View>
          <View style={styles.scale} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {[top, top / 2, 0].map((amount) => (
              <Muted key={amount} maxFontSizeMultiplier={1.2} style={styles.step}>
                {scaleLabel(amount, top)}
              </Muted>
            ))}
          </View>
        </View>
      </View>
    </Section>
  );
}
const height = 144,
  line = 15;
const styles = StyleSheet.create({
  box: { padding: space.l, gap: space.xl },
  shown: { gap: space.xs },
  amounts: { flexDirection: "row", flexWrap: "wrap", columnGap: space.l, rowGap: space.xs },
  amount: { flexGrow: 1, flexBasis: 0, flexDirection: "row", gap: space.xs },
  // As tall as the letters of the name beside it.
  key: { width: 10, height: 10, borderRadius: 3, marginTop: 4 },
  chart: { flexDirection: "row", gap: space.xs },
  plot: { flex: 1, minWidth: 0, flexDirection: "row" },
  line: { position: "absolute", left: 0, right: 0, height: 1 },
  month: { flex: 1, minWidth: 0, alignItems: "stretch", gap: 6 },
  columns: {
    height,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "center",
    gap: 2,
    borderTopLeftRadius: radius.s,
    borderTopRightRadius: radius.s,
  },
  column: { width: 12, maxWidth: "36%", borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  // Arabic months are long, so a name may use the room between two months.
  name: { ...type.tab, textAlign: "center", marginHorizontal: -4 },
  // Each amount stands beside its line.
  scale: { height: height + line, marginTop: -line / 2, justifyContent: "space-between" },
  step: { ...type.tab, lineHeight: line },
});
