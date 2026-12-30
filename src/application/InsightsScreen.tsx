import React, { useMemo, useState } from "react";
import { View } from "react-native";
import { Body, Button, Columns, Empty, Hero, Section } from "./ui.tsx";
import { useDetail } from "./Detail.tsx";
import { ChipRow, ChoiceChip, PressChip } from "./FilterChip.tsx";
import { remembered } from "./remembered.ts";
import ListRow from "./ListRow.tsx";
import PageMenu from "./PageMenu.tsx";
import { GroupRow, GroupSheet } from "./ReportGroups.tsx";
import { accountNames } from "./accountNames.ts";
import type { ReportGroup } from "./ReportGroups.tsx";
import { useSheet } from "./TitledSheet.tsx";
import TrendChart from "./TrendChart.tsx";
import { CustomReports } from "./CustomReports.tsx";
import { exportFile } from "../platform/runtime";
import { accountReport, shiftMonth, spendingBreakdown } from "../reports.ts";
import { monthTransactions, summary } from "../finance.ts";
import { formatDate, formatMoney as money, toFils } from "../locale.ts";
import { asTyped, categoryName, say } from "../sentences.ts";
import { categoryIcon } from "./accountIcon.ts";
import { recordValue } from "../domain/model.ts";
import { errorMessage } from "../guards.ts";
import { transactionCSV } from "./workspace.ts";
import type { ScreenProps } from "./screenTypes.ts";
import type { Transaction, Workspace } from "../domain/types.ts";
/** How many categories stand on the page before the rest is asked for. */
const few = 6;
const useView = remembered({ account: "all" });
const less = (a: number, b: number) => (toFils(a) - toFils(b)) / 1000;
/** What the page says about one month of one account, or of all of them. */
function monthReport(state: Workspace, accountId: string, month: string) {
  const own = accountReport(state, accountId),
    totals = summary(own, month),
    before = summary(own, shiftMonth(month, -1)),
    rows = monthTransactions(own, month),
    spent = rows.filter((t) => t.type === "expense");
  const group = (id: string, title: string, amount: number, transactions: Transaction[]) => ({
    id,
    title,
    amount,
    share: totals.expenses ? (amount / totals.expenses) * 100 : 0,
    transactions,
  });
  const names = new Map<string, Transaction[]>();
  for (const t of spent) names.set(t.name, [...(names.get(t.name) ?? []), t]);
  return {
    own,
    rows,
    totals,
    before,
    categories: spendingBreakdown(own, month).map(({ name, amount }) =>
      group(
        `category:${name}`,
        categoryName(name),
        amount,
        spent.filter((t) => t.category === name),
      ),
    ),
    largest: [...names]
      .map(([name, same]) =>
        group(
          `name:${name}`,
          asTyped(name),
          same.reduce((sum, t) => sum + Math.abs(toFils(recordValue(state, t))), 0) / 1000,
          same,
        ),
      )
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5),
  };
}
/** How far a total moved since the month before. */
function ChangeRow({ title, now, before }: { title: string; now: number; before: number }) {
  const change = less(now, before),
    percent = before ? Math.abs(Math.round((change / before) * 100)) : 0;
  return (
    <ListRow
      title={title}
      subtitle={say("Was {amount}", { amount: money(before) })}
      value={change ? (change < 0 ? "−" : "+") + money(Math.abs(change)) : "No change"}
      tone={change ? undefined : "muted"}
      note={
        // Ten times as much is a small amount beside a large one, where a percentage says little.
        change && before && percent < 1000
          ? say(change < 0 ? "{percent}% less" : "{percent}% more", { percent })
          : undefined
      }
    />
  );
}
export function Insights({
  workspace: w,
  month,
  open,
}: Pick<ScreenProps, "workspace" | "month" | "open">) {
  const { state } = w,
    [{ account: chosen }, setView] = useView(),
    [all, setAll] = useState(false),
    custom = useSheet();
  // An account that was deleted in the meantime no longer filters anything.
  const iconOf = ({ transactions: [first] }: ReportGroup) =>
    (first && categoryIcon(first.category, state.settings.categoryStyles)) ?? "categories";
  const account = state.accounts.some((a) => a.id === chosen) ? chosen : "all",
    { own, rows, totals, before, categories, largest } = useMemo(
      () => monthReport(state, account, month),
      [state, account, month],
    ),
    groups = useMemo<ReportGroup[]>(() => [...categories, ...largest], [categories, largest]),
    detail = useDetail(groups);
  async function download() {
    try {
      await exportFile(transactionCSV(state, rows), "text/csv", `financial-advisor-${month}.csv`);
    } catch (error) {
      w.tellProblem(error);
    }
  }
  if (!state.transactions.length)
    return (
      <Section testID="spending-legend">
        <Empty
          icon="insights"
          title="Nothing to show yet"
          action={{ label: "Add transaction", onPress: () => open("transaction") }}
        >
          Record what you spend and earn, and see here where your money goes.
        </Empty>
      </Section>
    );
  const net = less(totals.income, totals.expenses);
  return (
    <Body>
      <PageMenu
        items={
          rows.length
            ? [{ id: "export", label: "Export CSV", icon: "share", onPress: download }]
            : []
        }
      />
      <ChipRow>
        {state.accounts.length > 1 ? (
          <ChoiceChip
            label="Report account"
            value={account}
            onChange={(id) => setView({ account: id })}
            options={[
              { value: "all", label: "All accounts" },
              ...state.accounts.map((a) => ({ value: a.id, label: accountNames(state.accounts)(a) })),
            ]}
          />
        ) : null}
        <PressChip icon="document" onPress={custom.show}>
          Custom report
        </PressChip>
      </ChipRow>
      <View testID="report-stats">
        <Hero
          label="Net this month"
          value={money(net)}
          note={
            totals.income
              ? say("Savings rate: {percent}%", {
                  percent: Math.round((net / totals.income) * 100),
                })
              : undefined
          }
          facts={[
            { label: "Money in", value: money(totals.income) },
            { label: "Money out", value: money(totals.expenses) },
          ]}
        />
      </View>
      <Columns>
        <Body>
          {before.income || before.expenses ? (
            <Section title="Compared with the month before">
              <ChangeRow title="Money in" now={totals.income} before={before.income} />
              <ChangeRow title="Money out" now={totals.expenses} before={before.expenses} />
            </Section>
          ) : null}
          <Section
            title="Spending by category"
            testID="spending-legend"
            action={
              categories.length > few ? (
                <Button
                  quiet
                  expanded={all}
                  label={all ? "Show fewer categories" : "Show all categories"}
                  onPress={() => setAll(!all)}
                >
                  {all ? "Show less" : "View all"}
                </Button>
              ) : null
            }
          >
            {categories.length ? (
              categories
                .slice(0, all ? undefined : few)
                .map((group) => (
                  <GroupRow
                    key={group.id}
                    group={group}
                    icon={iconOf(group)}
                    onPress={() => detail.show(group.id)}
                  />
                ))
            ) : (
              <Empty
                icon="categories"
                action={{ label: "Add transaction", onPress: () => open("transaction") }}
              >
                Record an expense to see your spending breakdown.
              </Empty>
            )}
          </Section>
        </Body>
        <Body>
          <TrendChart state={own} month={month} />
          {largest.length ? (
            <Section title="Largest expenses">
              {largest.map((group) => {
                const [first] = group.transactions;
                return (
                  <ListRow
                    key={group.id}
                    icon={iconOf(group)}
                    title={group.title}
                    subtitle={
                      group.transactions.length > 1
                        ? say("{count} transactions", { count: group.transactions.length })
                        : first && `${formatDate(first.date)} · ${categoryName(first.category)}`
                    }
                    value={money(group.amount)}
                    chevron
                    onPress={() => detail.show(group.id)}
                  />
                );
              })}
            </Section>
          ) : null}
        </Body>
      </Columns>
      <CustomReports workspace={w} month={month} open={open} sheet={custom} />
      {detail.record ? (
        <GroupSheet
          state={state}
          group={detail.record}
          open={open}
          sheet={{ open: detail.open, onClose: detail.close, onClosed: detail.closed }}
        />
      ) : null}
    </Body>
  );
}
