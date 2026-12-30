import { basicBudgetStats } from "./domain/reports.ts";
import { accountCurrency, recordValue } from "./domain/model.ts";
import { addDays, cycleKey, cycleRange } from "./domain/cycles.ts";
import { categorySpend, summary } from "./finance.ts";
import { bahrainDate, toFils, isCivilDate } from "./locale.ts";
import { nextOccurrence, scheduledAmount, upcomingPayments } from "./planning.ts";
import { commitmentCalendar } from "./domain/commitments.ts";
import type { CalendarRow } from "./domain/commitments.ts";
import type { Recurring, Transaction, Workspace } from "./domain/types.ts";

export function shiftMonth(month: string, offset: number): string {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function accountReport(state: Workspace, accountId = "all"): Workspace {
  return {
    ...state,
    transactions: state.transactions.filter(
      (t) =>
        accountId === "all" ||
        t.accountId === accountId ||
        t.toAccountId === accountId,
    ),
  };
}

export function spendingBreakdown(state: Workspace, month: string) {
  const totals = new Map<string, number>(),
    { from, until } = cycleRange(state, month);
  for (const t of state.transactions) {
    if (!(t.type === "expense") || t.date < from || t.date >= until) continue;
    totals.set(
      t.category,
      (totals.get(t.category) || 0) + Math.abs(toFils(recordValue(state, t))),
    );
  }
  return [...totals]
    .map(([name, fils]) => ({ name, amount: fils / 1000 }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
}

export function monthlyTrend(state: Workspace, month: string) {
  return Array.from({ length: 6 }, (_, i) => {
    const period = shiftMonth(month, i - 5);
    return { month: period, ...summary(state, period) };
  });
}

/** The monthly budgets together. A yearly one has its own days, so it is left out of a month. */
export function budgetHealth(state: Workspace, month: string) {
  let limit = 0,
    spent = 0,
    exceeded = 0;
  for (const budget of state.budgets) {
    if (budget.period === "Yearly") continue;
    const stats = basicBudgetStats(state, budget, month),
      amount = toFils(stats.spent);
    limit += toFils(stats.limit);
    spent += amount;
    if (amount > toFils(stats.limit)) exceeded++;
  }
  return {
    limit: limit / 1000,
    spent: spent / 1000,
    remaining: (limit - spent) / 1000,
    exceeded,
  };
}

// Project repeated schedules without advancing them or creating ledger records.
// Jump near the requested month first, even if a schedule is years overdue.
export type CalendarEntry =
  | (CalendarRow & { type: "expense"; actionable: boolean })
  | (Recurring & {
      date: string;
      kind: "recurring";
      status: "due" | "projected";
      actionable: boolean;
    })
  | (Extract<ReturnType<typeof upcomingPayments>[number], { kind: "debt" }> & {
      date: string;
      status: "due";
      actionable: true;
    })
  | (Transaction & {
      kind: "transaction";
      status: "recorded";
      actionable: false;
    });
/**
 * What was paid and what is planned in a month. A date that was missed counts once, as a plan moves
 * on only when it is recorded: until then, the dates that followed it have no entry.
 */
export function calendarEntries(
  state: Workspace,
  month: string,
  today: string = bahrainDate(),
): CalendarEntry[] {
  if (!isCivilDate(`${month}-01`)) throw Error("Choose a valid month.");
  const start = `${month}-01`;
  const end = `${shiftMonth(month, 1)}-01`;
  const entries: CalendarEntry[] = commitmentCalendar(state, month).map(row => ({...row, type:"expense", actionable:row.status === "due"}));
  for (const r of state.recurring || []) {
    if (r.paused || r.nextDue >= end) continue;
    let date = r.nextDue;
    if (date < start) {
      if (r.frequency === "weekly" || r.frequency === "daily") {
        const jump = Math.ceil(
          (new Date(`${start}T12:00:00Z`).getTime() - new Date(`${date}T12:00:00Z`).getTime()) /
            (r.frequency === "daily" ? 86400000 : 604800000),
        );
        const target = new Date(`${date}T12:00:00Z`);
        target.setUTCDate(
          target.getUTCDate() + jump * (r.frequency === "daily" ? 1 : 7),
        );
        date = target.toISOString().slice(0, 10);
      } else if (r.frequency === "monthly") {
        const days = new Date(
          new Date(`${end}T12:00:00Z`).getTime() - 86400000,
        ).getUTCDate();
        date = `${month}-${String(Math.min(r.anchorDay || Number(r.nextDue.slice(8)), days)).padStart(2, "0")}`;
      } else {
        const annualMonth = `${month.slice(0, 4)}-${String(r.anchorMonth || Number(r.nextDue.slice(5, 7))).padStart(2, "0")}`;
        const days = new Date(
          new Date(`${shiftMonth(annualMonth, 1)}-01T12:00:00Z`).getTime() -
            86400000,
        ).getUTCDate();
        date = `${annualMonth}-${String(Math.min(r.anchorDay || Number(r.nextDue.slice(8)), days)).padStart(2, "0")}`;
      }
    }
    while (date < end) {
      const amount = scheduledAmount(state, r, date);
      if (date >= start && amount > 0)
        entries.push({
          ...r,
          amount,
          date,
          kind: "recurring",
          status: date === r.nextDue ? "due" : "projected",
          actionable: date === r.nextDue,
        });
      date = nextOccurrence(date, r.frequency, r.anchorDay, r.anchorMonth);
    }
  }
  // Do not assume the interest/principal split of future loan repayments.
  for (const r of upcomingPayments(state)) {
    if (r.kind !== "debt") continue;
    if (r.nextDue >= start && r.nextDue < end)
      entries.push({ ...r, date: r.nextDue, status: "due", actionable: true });
  }
  for (const t of state.transactions) {
    if ((t.recurringId || t.debtId) && t.date >= start && t.date < end)
      entries.push({
        ...t,
        currency: t.currency || accountCurrency(state, t.accountId),
        kind: "transaction",
        status: "recorded",
        actionable: false,
      });
  }
  return entries
    .filter((entry) => entry.status !== "projected" || entry.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}
/**
 * What is planned in a reporting month, which can start on any day, and is not recorded yet. The
 * current one also has what was due before it.
 */
export function plannedInCycle(state: Workspace, month: string, today: string = bahrainDate()) {
  const { from, until } = cycleRange(state, month),
    months = new Set([from.slice(0, 7), addDays(until, -1).slice(0, 7)]),
    due = [...months]
      .flatMap((one) => calendarEntries(state, one, today))
      .filter((entry) => entry.status !== "recorded" && entry.date >= from && entry.date < until),
    late =
      month === cycleKey(state, today)
        ? upcomingPayments(state).filter((row) => row.nextDue < from)
        : [];
  return { late, due };
}
