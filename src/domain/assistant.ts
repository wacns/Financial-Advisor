import { reportData, reportRange } from "./reports.ts";
import { commitmentStats } from "./commitments.ts";
import { convert, recordValue } from "./model.ts";
import { totalBalance } from "../finance.ts";
import { bahrainDate, formatDate, formatMoney as money, toFils } from "../locale.ts";
import { categoryName, say } from "../sentences.ts";
import type { Transaction, Workspace } from "./types.ts";
export function assistantSummary(
  s: Workspace,
  month: string = bahrainDate().slice(0, 7),
) {
  const totals = reportData(s, reportRange(s, "month", month), {
    kind: "expense",
  });
  const active = s.subscriptions.filter((p) => p.status === "active");
  return {
    month,
    currency: s.settings.base,
    trackedBalance: totalBalance(s),
    income: totals.income,
    expenses: totals.expenses,
    net: totals.net,
    categoryTotals: totals.groups.slice(0, 10),
    monthlySubscriptions:
      Math.round(
        active.reduce(
          (n, p) =>
            n +
            convert(
              s,
              commitmentStats(s, p, "subscription").monthly,
              p.currency,
            ),
          0,
        ) * 1000,
      ) / 1000,
    subscriptionCount: active.length,
    installmentsRemaining:
      s.installments
        .filter((p) => p.status === "active")
        .reduce(
          (n, p) =>
            n +
            toFils(
              convert(
                s,
                commitmentStats(s, p, "installment").remaining,
                p.currency,
              ),
            ),
          0,
        ) / 1000,
  };
}
export function localAnswer(s: Workspace, question: string, month?: string) {
  const q = question.toLowerCase(),
    summary = assistantSummary(s, month);
  const totals = {
    month: formatDate(`${summary.month}-01`, { month: "long", year: "numeric" }),
    income: money(summary.income),
    expenses: money(summary.expenses),
    net: money(summary.net),
  };
  if (/subscription|اشتراك/.test(q))
    return say(
      "{count} active subscriptions cost about {amount} per month after annualizing their billing intervals. Paused and cancelled plans are excluded.",
      {
        count: summary.subscriptionCount,
        amount: money(summary.monthlySubscriptions),
      },
    );
  if (/installment|قسط|أقساط/.test(q))
    return say(
      "Active installment trackers have {amount} scheduled principal remaining. Amounts marked paid without a transaction update the tracker without creating spending.",
      { amount: money(summary.installmentsRemaining) },
    );
  if (/balance|wealth|available|رصيد/.test(q))
    return say(
      "Your included tracked accounts total {amount}. This uses saved account balances and exchange rates; excluded accounts are left out.",
      { amount: money(summary.trackedBalance) },
    );
  if (/income|salary|دخل|راتب/.test(q))
    return say(
      "Recorded income for {month} is {income}, spending is {expenses}, and net cash flow is {net}. Transfers and balance adjustments are excluded.",
      totals,
    );
  if (/biggest|largest|categor|أكثر|تصنيف/.test(q)) {
    const first = summary.categoryTotals[0];
    return first
      ? say(
          "Your largest spending category in {month} is {category}: {amount} out of {expenses} recorded spending.",
          {
            ...totals,
            category: categoryName(first.name ?? ""),
            amount: money(first.amount),
          },
        )
      : say("There are no expenses to categorize for {month}.", totals);
  }
  if (/spend|spent|expense|مصروف|إنفاق/.test(q))
    return say(
      "You recorded {expenses} in expenses for {month}. Net cash flow is {net}. Use Insights to choose more accounts, dates and groupings.",
      totals,
    );
  return say(
    "For {month}, recorded income is {income}, expenses are {expenses}, and net cash flow is {net}. Ask about spending, income, balances, categories, subscriptions or installments.",
    totals,
  );
}
export function captureAccount(s: Workspace, currency: unknown) {
  return (
    s.accounts.find(
      (a) => a.id === s.settings.defaultAccountId && a.currency === currency,
    ) || s.accounts.find((a) => a.currency === currency)
  );
}
export const assistantRecordTotal = (s: Workspace, records: Transaction[]) =>
  records.reduce((n, t) => n + toFils(recordValue(s, t)), 0) / 1000;
