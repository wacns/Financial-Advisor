// Starting fresh: without the history but with everything that was set up, or with nothing at all.
import { categoryPaths, namedIncome } from "./categories.ts";
import { commitmentDue, nextCommitmentIndex, settledIndexes } from "./commitments.ts";
import { normalizeWorkspace } from "./model.ts";
import { blankState } from "../finance.ts";
import type { Subscription, Workspace } from "./types.ts";
/** The two ways to start fresh. Their names are also the kinds of the entries that do it. */
export type FreshStart = "newStart" | "clearAll";
export const isFreshStart = (kind: string): kind is FreshStart =>
  kind === "newStart" || kind === "clearAll";
/** Takes the payments off a subscription. What is still to pay keeps its dates. */
function withoutPayments(plan: Subscription): void {
  if (!plan.payments.length) return;
  const settled = [...settledIndexes(plan)].sort((a, b) => a - b),
    next = nextCommitmentIndex(plan),
    due = commitmentDue(plan, next),
    // A 28 February can stand for the 31st, which only the first date still knows.
    begins = ["daily", "weekly"].includes(plan.frequency) || due.slice(8) === plan.firstDue.slice(8),
    from = begins ? next : 0,
    skipped = settled.filter((index) => index >= from).map((index) => index - from);
  plan.payments = [];
  if (begins) plan.firstDue = due;
  if (skipped.length) plan.skipped = skipped;
  else delete plan.skipped;
}
/**
 * The history goes, and what it led to stays: balances, what is still owed and the next dates. So
 * nothing is taken back here the way deleting a single transaction does.
 */
function newStart(s: Workspace): Workspace {
  const paths = categoryPaths(s),
    income = namedIncome(s),
    { settings } = s,
    hidden = new Set(settings.hiddenCategories);
  s.transactions = [];
  s.subscriptions.forEach(withoutPayments);
  // What is paid off is nothing but history.
  s.debts = s.debts.filter((debt) => debt.balance > 0);
  s.installments = s.installments.filter((plan) => nextCommitmentIndex(plan) < plan.count);
  // The payments of a plan say what is left of it, so they stay, without their transactions.
  for (const plan of s.installments)
    plan.payments = plan.payments.map((paid) => ({ ...paid, method: "manual", transactionId: null }));
  for (const project of s.projects)
    for (const file of project.documents) if (file.transactionId) file.transactionId = "";
  // A category can be known only from its transactions, and what income is called as well.
  const left = new Set(categoryPaths(s)),
    lost = paths.filter((path) => !left.has(path) && !hidden.has(path));
  settings.categories.push(...lost.slice(0, Math.max(0, 2000 - settings.categories.length)));
  if (income && namedIncome(s) !== income) settings.incomeCategory = income;
  return s;
}
/** Everything goes. The app looks and moves as it did. */
function clearAll({ settings: { language, theme, motion } }: Workspace): Workspace {
  const next = normalizeWorkspace(blankState());
  Object.assign(next.settings, { language, theme, motion });
  return next;
}
export function startFresh(input: unknown, kind: FreshStart): Workspace {
  const s = normalizeWorkspace(input);
  return kind === "newStart" ? newStart(s) : clearAll(s);
}
