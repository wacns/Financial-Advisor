import { useAppearance } from "./appearance.tsx";
import React from "react";
import { View } from "react-native";
import { Card, Heading, Label, Muted, Row } from "./ui.tsx";
import { monthlyTrend } from "../reports.ts";
import { formatDate, formatMoney as money } from "../locale.ts";
import { say } from "../sentences.ts";
import type { Workspace } from "../domain/types.ts";
export default function TrendChart({ state, month }: { state: Workspace; month: string }) {
  const { colors } = useAppearance();
  const trend = monthlyTrend(state, month),
    maximum = Math.max(
      ...trend.flatMap((row) => [row.income, row.expenses]),
      1,
    );
  return (
    <Card testID="trend-details">
      <Heading>Your last six months</Heading>
      <Muted>
        Income and spending from recorded transactions. Transfers are excluded.
      </Muted>
      {trend.map((row) => (
        <View
          testID="trend-row"
          key={row.month}
          style={{
            gap: 8,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderColor: colors.line,
          }}
        >
          <Row style={{ justifyContent: "space-between" }}>
            <Label>
              {formatDate(`${row.month}-15`, {
                month: "short",
                year: "numeric",
              })}
            </Label>
            <Muted>
              {say("In {income} · Out {expenses}", {
                income: money(row.income),
                expenses: money(row.expenses),
              })}
            </Muted>
          </Row>
          <View
            style={{
              height: 8,
              borderRadius: 5,
              width: `${(row.income / maximum) * 100}%`,
              backgroundColor: colors.income,
            }}
          />
          <View
            style={{
              height: 8,
              borderRadius: 5,
              width: `${(row.expenses / maximum) * 100}%`,
              backgroundColor: colors.accent,
            }}
          />
        </View>
      ))}
    </Card>
  );
}
