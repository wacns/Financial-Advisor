import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { useAppearance } from "./appearance.tsx";
import { AccountChoices } from "./AccountChoices.tsx";
import Field from "./Field";
import { remembered } from "./remembered.ts";
import Problem from "./Problem.tsx";
import TitledSheet from "./TitledSheet.tsx";
import type { SheetState } from "./TitledSheet.tsx";
import { useDetail } from "./Detail.tsx";
import { ChoiceChip } from "./FilterChip.tsx";
import { GroupRow, GroupSheet } from "./ReportGroups.tsx";
import type { ReportGroup } from "./ReportGroups.tsx";
import { Amount, Button, Empty, Facts, Muted, Section, fromTo } from "./ui.tsx";
import { addDays } from "../domain/cycles.ts";
import { reportData, reportRange } from "../domain/reports.ts";
import { bahrainDate, formatDate, formatMoney as money } from "../locale.ts";
import { asTyped, categoryName } from "../sentences.ts";
import { errorMessage } from "../guards.ts";
import { exportFile } from "../platform/runtime";
import { transactionCSV } from "./workspace.ts";
import type { ScreenProps } from "./screenTypes.ts";
import type { Transaction, Workspace } from "../domain/types.ts";
import { space } from "./theme.ts";
const fullDate = (date: string) =>
  formatDate(date, { day: "numeric", month: "short", year: "numeric" });
const useView = remembered<{
  mode: string;
  from?: string;
  to?: string;
  grouping: string;
  kind: string;
  accounts: string[];
}>({ mode: "month", grouping: "category", kind: "expense", accounts: [] });
const periods = [
    { value: "month", label: "Selected month" },
    { value: "quarter", label: "Quarter" },
    { value: "year", label: "Year" },
    { value: "last7", label: "Last 7 days" },
    { value: "last30", label: "Last 30 days" },
    { value: "last3months", label: "Last 3 months" },
    { value: "custom", label: "Custom dates" },
  ],
  directions = [
    { value: "expense", label: "Money out" },
    { value: "income", label: "Money in" },
  ],
  groupings = [
    { value: "category", label: "By category" },
    { value: "parent", label: "By main category" },
    { value: "description", label: "By description" },
    { value: "account", label: "By account" },
    { value: "label", label: "By tag" },
    { value: "payee", label: "By payee or payer" },
  ];
/** The group a transaction belongs to, by the name reportData gives it. */
function groupOf(state: Workspace, grouping: string, t: Transaction): string | undefined {
  if (grouping === "payee")
    return state.payees.find((p) => p.id === t.payeeId)?.name || "No contact";
  if (grouping === "account") return state.accounts.find((a) => a.id === t.accountId)?.name;
  if (grouping === "description") return t.name;
  if (grouping === "parent") return t.category.split(" / ")[0];
  if (grouping === "label") return (t.labels || []).join(", ") || "No tag";
  return t.category;
}
function groupTitle(grouping: string, name = ""): string {
  if (grouping === "category" || grouping === "parent") return categoryName(name);
  return name === "No contact" || name === "No tag" ? name : asTyped(name);
}
/** Any period, accounts and grouping, for what the page itself does not answer. */
export function CustomReports({
  workspace: w,
  month,
  open,
  sheet,
}: Pick<ScreenProps, "workspace" | "month" | "open"> & { sheet: SheetState }) {
  const { language } = useAppearance(),
    { state } = w;
  const [view, setView] = useView(),
    { mode, grouping, kind, from = `${month}-01`, to = bahrainDate() } = view,
    accounts = useMemo(
      () => view.accounts.filter((id) => state.accounts.some((a) => a.id === id)),
      [view.accounts, state.accounts],
    );
  const { report, problem } = useMemo(() => {
    // Nothing to work out while it is closed.
    if (!sheet.shown) return {};
    try {
      const range = reportRange(state, mode, month, from, to),
        data = reportData(state, range, { accounts, group: grouping, kind }),
        total = kind === "income" ? data.income : data.expenses;
      const groups = data.groups.map(
        ({ name, amount }): ReportGroup => ({
          id: `${kind}:${grouping}:${name}`,
          title: groupTitle(grouping, name),
          amount,
          share: total ? (amount / total) * 100 : 0,
          transactions: data.rows.filter(
            (t) => t.type === kind && groupOf(state, grouping, t) === name,
          ),
        }),
      );
      return { report: { ...data, groups, from: range.from, last: addDays(range.until, -1) } };
    } catch (e) {
      return { problem: errorMessage(e) };
    }
  }, [sheet.shown, state, mode, month, from, to, accounts, grouping, kind]);
  const detail = useDetail(report?.groups ?? []);
  async function download() {
    if (!report) return;
    try {
      await exportFile(
        transactionCSV(state, report.rows),
        "text/csv",
        `financial-advisor-${report.from}-${report.last}.csv`,
      );
    } catch (error) {
      w.tellProblem(error);
    }
  }
  return (
    <>
      <TitledSheet sheet={sheet} title="Custom report" testID="custom-report">
        <View style={styles.chips}>
          <ChoiceChip
            label="Report period"
            value={mode}
            all="month"
            options={periods}
            onChange={(id) => setView({ mode: id })}
          />
          <ChoiceChip
            label="Report direction"
            value={kind}
            all="expense"
            options={directions}
            onChange={(id) => setView({ kind: id })}
          />
          <ChoiceChip
            label="Group by"
            value={grouping}
            all="category"
            options={groupings}
            onChange={(id) => setView({ grouping: id })}
          />
        </View>
        {mode === "custom" ? (
          <View style={styles.dates}>
            <Field label="From date" type="date" value={from} onChange={(date) => setView({ from: date })} />
            <Field label="To date" type="date" value={to} onChange={(date) => setView({ to: date })} />
          </View>
        ) : null}
        {state.accounts.length > 1 ? (
          <AccountChoices
            state={state}
            selected={accounts}
            onChange={(ids) => setView({ accounts: ids })}
            label="Accounts"
          />
        ) : null}
        <Problem>{problem}</Problem>
        {report ? (
          <>
            <View style={styles.total}>
              <Muted testID="report-range">
                {fromTo(language, fullDate(report.from), fullDate(report.last))}
              </Muted>
              <Amount size={30}>
                {money(kind === "income" ? report.income : report.expenses)}
              </Amount>
              <Facts
                facts={[
                  kind === "income"
                    ? { label: "Money out", value: money(report.expenses) }
                    : { label: "Money in", value: money(report.income) },
                  { label: "Net", value: money(report.net) },
                ]}
              />
            </View>
            <Section>
              {report.groups.length ? (
                report.groups.map((group) => (
                  <GroupRow key={group.id} group={group} onPress={() => detail.show(group.id)} />
                ))
              ) : (
                <Empty icon="search">
                  Nothing was recorded here. Choose another period or more accounts.
                </Empty>
              )}
            </Section>
            {report.rows.length ? (
              <Button secondary icon="share" onPress={download}>
                Export CSV
              </Button>
            ) : null}
          </>
        ) : null}
      </TitledSheet>
      {sheet.shown && detail.record ? (
        <GroupSheet
          state={state}
          group={detail.record}
          kind={kind === "income" ? "income" : "expense"}
          open={open}
          sheet={{ open: detail.open, onClose: detail.close, onClosed: detail.closed }}
        />
      ) : null}
    </>
  );
}
const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: space.xs },
  dates: { flexDirection: "row", flexWrap: "wrap", gap: space.s },
  total: { gap: space.xs },
});
