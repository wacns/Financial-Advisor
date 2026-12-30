import { accountCurrency, convert, rateBetween, recordValue } from "./model.ts";
import { toFils } from "../locale.ts";
import type { CurrencyCode, Milestone, Project, Transaction, Workspace } from "./types.ts";
/**
 * What was paid for a milestone, in the currency of its project and at the rates of each payment,
 * with what was paid before a new start.
 */
export function milestonePaid(
  s: Workspace,
  p: Pick<Project, "id" | "currency">,
  m: Pick<Milestone, "id" | "paidBefore">,
): number {
  return (
    s.transactions
      .filter((t) => t.projectId === p.id && t.milestoneId === m.id && t.type === "expense")
      .reduce((sum, t) => sum + toFils(projectValue(s, t, p)), toFils(m.paidBefore ?? 0)) / 1000
  );
}
/** What an expense is worth to its project. A payment for a milestone keeps what it was worth. */
export const projectValue = (s: Workspace, t: Transaction, p: Pick<Project, "currency">): number =>
  t.milestoneValue ?? recordValue(s, t, p.currency || "BHD");
export function milestoneInPeriod(
  p: Pick<Project, "startDate" | "targetDate">,
  { due }: Pick<Milestone, "due">,
): void {
  if ((p.targetDate && due > p.targetDate) || (p.startDate && due < p.startDate))
    throw Error("Milestone dates must fit the project period.");
}
/** What is left to pay for a milestone, next to the payment that is being changed. */
export function milestoneRest(s: Workspace, p: Project, m: Milestone, without?: string): number {
  const others = { ...s, transactions: s.transactions.filter((t) => t.id !== without) };
  return (toFils(m.amount) - toFils(milestonePaid(others, p, m))) / 1000;
}
/**
 * What an amount is worth to a milestone that still needs the rest. Often no amount in another
 * currency comes to exactly that, so the nearest one, up or down, pays all of it.
 */
export function milestoneWorth(
  s: Workspace,
  paid: number,
  currency: CurrencyCode,
  p: Project,
  rest: number,
): number {
  const needed = toFils(rest) * rateBetween(s, p.currency, currency);
  return rest > 0 && Math.abs(toFils(paid) - needed) < 0.999999
    ? rest
    : convert(s, paid, currency, p.currency);
}
/** Payments from older versions have no settled value, so they get it before the rates change. */
export function settlePayments(s: Workspace): void {
  for (const t of s.transactions) {
    const project = t.milestoneId && s.projects.find((p) => p.id === t.projectId);
    if (project) t.milestoneValue = projectValue(s, t, project);
  }
}
/**
 * Settles what a payment is worth to its milestone, so that a later exchange rate does not make a
 * paid one unpaid. A payment that did not change keeps its value.
 */
export function settleMilestone(s: Workspace, t: Transaction, old?: Transaction): void {
  const project = t.milestoneId && s.projects.find((p) => p.id === t.projectId),
    milestone = project && project.milestones.find((m) => m.id === t.milestoneId);
  if (!project || !milestone) {
    delete t.milestoneValue;
    return;
  }
  // What older versions recorded for a bill has no currency of its own.
  const currencyOf = (row: Transaction) => row.currency || accountCurrency(s, row.accountId);
  if (
    old &&
    old.milestoneId === t.milestoneId &&
    toFils(old.amount) === toFils(t.amount) &&
    currencyOf(old) === currencyOf(t)
  )
    return;
  const rest = milestoneRest(s, project, milestone, t.id);
  t.milestoneValue = milestoneWorth(s, t.amount, currencyOf(t), project, rest);
  if (toFils(t.milestoneValue) > toFils(rest))
    throw Error("Payments exceed this milestone amount.");
}
