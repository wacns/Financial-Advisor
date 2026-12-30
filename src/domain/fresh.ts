// Starting fresh: without the history but with everything that was set up, or with nothing at all.
import { bahrainDate, toFils } from "../locale.ts";
import { categoryPaths, namedIncome } from "./categories.ts";
import { nextCommitmentIndex, settledIndexes } from "./commitments.ts";
import { milestonePaid } from "./milestones.ts";
import { normalizeWorkspace } from "./model.ts";
import { accountColors } from "./organizing.ts";
import { blankState } from "../finance.ts";
import type { Workspace } from "./types.ts";
/** The two ways to start fresh. Their names are also the kinds of the entries that do it. */
export type FreshStart = "newStart" | "clearAll";
export const isFreshStart = (kind: string): kind is FreshStart =>
  kind === "newStart" || kind === "clearAll";
/** Keeps what only the transactions know and what is not history: points, tags and categories. */
function keepFromTransactions(s: Workspace, uuid: () => string): void {
  for (const account of s.accounts) {
    const points = s.transactions
      .filter((t) => t.accountId === account.id)
      .reduce((sum, t) => sum + toFils(t.rewardPoints ?? 0), toFils(account.pointsBefore ?? 0));
    if (points) account.pointsBefore = points / 1000;
  }
  // What is paid of a bill is not owed again.
  for (const project of s.projects)
    for (const milestone of project.milestones) {
      const paid = milestonePaid(s, project, milestone);
      if (paid > 0) milestone.paidBefore = paid;
    }
  const saved = new Set(s.tags.map(({ name }) => name.toLowerCase()));
  for (const name of new Set(s.transactions.flatMap(({ labels }) => labels ?? [])))
    if (name.trim() && !saved.has(name.toLowerCase())) {
      saved.add(name.toLowerCase());
      s.tags.push({ id: uuid(), name, color: accountColors[0] });
    }
}
/**
 * The history goes, and what it led to stays: balances, what is still owed and the next dates. So
 * nothing is taken back here the way deleting a single transaction does.
 */
function newStart(s: Workspace, uuid: () => string): Workspace {
  const paths = categoryPaths(s),
    income = namedIncome(s),
    { settings } = s,
    hidden = new Set(settings.hiddenCategories);
  keepFromTransactions(s, uuid);
  s.transactions = [];
  // Every date keeps its number, for a payment that is still on its way from another device.
  for (const plan of s.subscriptions)
    if (plan.payments.length) {
      plan.skipped = [...settledIndexes(plan)].sort((a, b) => a - b);
      plan.payments = [];
    }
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
function clearAll({ settings: { language, theme, motion, freshStart } }: Workspace): Workspace {
  const next = normalizeWorkspace(blankState());
  Object.assign(next.settings, { language, theme, motion, ...(freshStart && { freshStart }) });
  return next;
}
/**
 * The workspace after a fresh start. With `mark` it also says that there was one, for the other
 * devices: without, it only shows what would be left.
 */
export function startFresh(
  input: unknown,
  kind: FreshStart,
  { uuid = () => crypto.randomUUID(), mark = false }: { uuid?: () => string; mark?: boolean } = {},
): Workspace {
  const s = normalizeWorkspace(input),
    next = kind === "newStart" ? newStart(s, uuid) : clearAll(s);
  if (mark)
    next.settings.freshStart = { id: uuid(), ...(kind === "newStart" && { since: bahrainDate() }) };
  return next;
}
