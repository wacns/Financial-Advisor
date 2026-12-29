import { isCivilDate, toFils } from "../locale.ts";
import type { Debt, Frequency, Recurring, Workspace } from "./types.ts";
export const frequencies: Record<Frequency, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};
/** For a repeat that skips some, such as "Every 3 months". */
export const everyFew = {
  daily: "Every {count} days",
  weekly: "Every {count} weeks",
  monthly: "Every {count} months",
  yearly: "Every {count} years",
} as const;
export function nextOccurrence(
  date: string,
  frequency: string,
  anchorDay: number = Number(date.slice(8)),
  anchorMonth: number = Number(date.slice(5, 7)),
): string {
  if (!isCivilDate(date)) throw Error("Choose a valid date.");
  if (!Object.hasOwn(frequencies, frequency))
    throw Error("Choose a repeat frequency.");
  // A valid civil date always has three parts; NaN defaults match the old undefined arithmetic.
  const [year = NaN, month = NaN, day = NaN] = date.split("-").map(Number);
  if (frequency === "weekly" || frequency === "daily") {
    const next = new Date(`${date}T12:00:00Z`);
    next.setUTCDate(day + (frequency === "daily" ? 1 : 7));
    return next.toISOString().slice(0, 10);
  }
  const target = new Date(
    Date.UTC(
      year + (frequency === "yearly" ? 1 : 0),
      frequency === "yearly" ? anchorMonth - 1 : month,
      1,
      12,
    ),
  );
  const days = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(anchorDay, days));
  return target.toISOString().slice(0, 10);
}
const monthsBetween = (from: string, to: string) =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));
/**
 * What a schedule comes to on one of its dates, the next one unless told otherwise. A loan takes no
 * more than will still be owed by then.
 */
export function scheduledAmount(
  state: Pick<Workspace, "accounts">,
  schedule: Pick<Recurring, "amount" | "loanInstallment" | "toAccountId" | "nextDue">,
  date: string = schedule.nextDue,
): number {
  const loan =
    schedule.loanInstallment && state.accounts.find((a) => a.id === schedule.toAccountId);
  if (!loan) return schedule.amount;
  const planned = toFils(schedule.amount),
    owed = -toFils(loan.balance) - planned * monthsBetween(schedule.nextDue, date);
  return Math.min(planned, Math.max(0, owed)) / 1000;
}
/** What the next repayment of a debt comes to: the planned one, or the rest when that is less. */
export const repaymentDue = (debt: Pick<Debt, "installment" | "balance">): number =>
  Math.min(debt.installment, debt.balance);
