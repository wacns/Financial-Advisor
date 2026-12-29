// What the pages about bills, debts, projects and the calendar have in common.
import { formatDate, toFils } from "../locale.ts";
import { recordValue } from "../domain/model.ts";
import type { Recurring, Workspace } from "../domain/types.ts";
export const fullDate = (date: string) =>
  formatDate(date, { day: "2-digit", month: "short", year: "numeric" });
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
