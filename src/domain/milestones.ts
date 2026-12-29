import { convert, recordValue } from "./model.ts";
import { toFils } from "../locale.ts";
import type { Milestone, Project, Transaction, Workspace } from "./types.ts";
/** What was paid for a milestone, in the currency of its project and at the rates of each payment. */
export function milestonePaid(
  s: Workspace,
  p: Pick<Project, "id" | "currency">,
  m: Pick<Milestone, "id">,
): number {
  return (
    s.transactions
      .filter((t) => t.projectId === p.id && t.milestoneId === m.id && t.type === "expense")
      .reduce((sum, t) => sum + toFils(projectValue(s, t, p)), 0) / 1000
  );
}
/** What an expense is worth to its project. A payment for a milestone keeps what it was worth. */
export const projectValue = (s: Workspace, t: Transaction, p: Pick<Project, "currency">): number =>
  t.milestoneValue ?? recordValue(s, t, p.currency || "BHD");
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
  const same =
    old?.milestoneId === t.milestoneId &&
    toFils(old?.amount) === toFils(t.amount) &&
    old?.currency === t.currency;
  if (same) return;
  t.milestoneValue = convert(s, t.amount, t.currency, project.currency);
  const others = { ...s, transactions: s.transactions.filter((row) => row.id !== t.id) };
  if (
    toFils(milestonePaid(others, project, milestone)) + toFils(t.milestoneValue) >
    toFils(milestone.amount)
  )
    throw Error("Payments exceed this milestone amount.");
}
