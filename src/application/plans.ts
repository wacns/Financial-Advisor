// What the pages about bills, debts, projects and the calendar have in common.
import { formatDate, formatMoney as money, toFils } from "../locale.ts";
import { say } from "../sentences.ts";
import { recordValue } from "../domain/model.ts";
import type { Recurring, Workspace } from "../domain/types.ts";
export const fullDate = (date: string) =>
  formatDate(date, { day: "numeric", month: "short", year: "numeric" });
/** Under a category, a tag or a contact: how often it is on a transaction. */
export const transactionCount = (count: number) =>
  count === 0
    ? "Not used yet"
    : count === 1
      ? "1 transaction"
      : say("{count} transactions", { count });
type Planned = {
  type: string;
  amount: number;
  currency?: string;
  accountId?: string;
} & Pick<Partial<Recurring>, "loanInstallment" | "interest">;
/**
 * What a planned payment costs, in fils of the reporting currency. Moving money between one's own
 * accounts costs nothing, unless it pays off a loan.
 */
export const costOf = (state: Workspace, row: Planned): number =>
  row.type === "expense" || row.loanInstallment
    ? toFils(
        recordValue(state, {
          ...row,
          amount: (toFils(row.amount) + toFils(row.interest ?? 0)) / 1000,
        }),
      )
    : 0;
/** What planned income brings in, in fils of the reporting currency. */
export const incomeOf = (state: Workspace, row: Planned): number =>
  row.type === "income" ? toFils(recordValue(state, row)) : 0;
/** Adds up fils and gives the amount to show. */
export const total = (fils: number[]): number => fils.reduce((sum, one) => sum + one, 0) / 1000;
/** Such as "BHD 40.000 left" or "Over by BHD 5.000". */
export const difference = (remaining: number, currency?: string) => ({
  value: say(remaining < 0 ? "Over by {amount}" : "{amount} left", {
    amount: money(Math.abs(remaining), currency),
  }),
  tone: remaining < 0 ? ("danger" as const) : undefined,
});
