import { isCivilDate, toFils } from "../locale.ts";
import { checkedLater } from "../guards.ts";
import { categoryName, typedList, unmarked } from "../sentences.ts";
import { nextOccurrence } from "./schedules.ts";
import {
  clone,
  amount,
  accountCurrency,
  convert,
  text,
  date,
} from "./model.ts";
import { settleMilestone } from "./milestones.ts";
import type { Template, Transaction, Workspace } from "./types.ts";
/** "9:30" is as clear as "09:30". */
export const fullTime = (time: string): string => time.replace(/^(?=\d:)/, "0");
/**
 * Values an entry form, import or command submits for a transaction. Only known keys are
 * allowed; the values are unchecked (amounts may still be text) until saveTransaction and
 * validateWorkspace check them.
 */
export type TransactionInput = { [K in keyof Transaction]?: unknown } & {
  /**
   * The names of the fields the person filled in themselves, from valuesToSave. It is not stored:
   * it only tells a typed amount from one the form had before.
   */
  typed?: unknown;
};
const isTyped = (typed: unknown, name: string) =>
  Array.isArray(typed) && typed.includes(name);
type Exchange = Pick<
  TransactionInput,
  "accountId" | "toAccountId" | "amount" | "received" | "typed"
>;
/** Whether a received amount was left over when the amount or an account of a transfer changed. */
export function staleReceived(t: Exchange, before?: Exchange): boolean {
  return (
    before?.received != null &&
    !isTyped(t.typed, "received") &&
    toFils(t.received) === toFils(before.received) &&
    (toFils(t.amount) !== toFils(before.amount) ||
      t.accountId !== before.accountId ||
      t.toAccountId !== before.toAccountId)
  );
}
/**
 * What arrives in the other account. In one currency that is always the whole amount. Otherwise it
 * is the amount given, or worked out by the saved rates when there is none that still fits.
 */
export function receivedAmount(
  s: Pick<Workspace, "accounts"> & { settings?: Workspace["settings"] },
  t: Exchange,
  before?: Exchange,
): number {
  const from = accountCurrency(s, t.accountId),
    to = accountCurrency(s, t.toAccountId);
  if (from === to) return toFils(t.amount) / 1000;
  const fils = toFils(
    t.received === "" || t.received == null || staleReceived(t, before)
      ? convert(s, t.amount, from, to)
      : t.received,
  );
  if (fils <= 0) throw Error("Enter a valid amount received.");
  return fils / 1000;
}
/** The points an expense earns at the rate of its account. */
export function earnedPoints(
  s: Pick<Workspace, "accounts">,
  t: Pick<TransactionInput, "accountId" | "amount" | "type">,
): number {
  const rate = s.accounts.find((a) => a.id === t.accountId)?.rewardRate || 0;
  return t.type === "expense"
    ? Math.round(Number(t.amount) * rate * 1000) / 1000
    : 0;
}
/** What a transaction without a description is called: its category, without the parents. */
export const nameFromCategory = (path: unknown): string =>
  unmarked(categoryName(String(path || "")).split(" / ").at(-1) ?? "").slice(
    0,
    80,
  );
type Effect = {
  accountId?: string;
  toAccountId?: string;
  type?: string;
  amount: unknown;
  received?: unknown;
};
export function applyEffect(
  s: Pick<Workspace, "accounts">,
  t: Effect,
  direction = 1,
): void {
  const account = s.accounts.find((a) => a.id === t.accountId);
  if (!account) throw Error("Choose an existing account.");
  const delta =
    t.type === "income" || t.type === "adjustment"
      ? toFils(t.amount)
      : -toFils(t.amount);
  account.balance = amount(
    (toFils(account.balance) + direction * delta) / 1000,
  );
  if (t.type === "transfer") {
    const destination = s.accounts.find((a) => a.id === t.toAccountId);
    if (!destination || destination.id === account.id)
      throw Error("Choose different accounts for your transfer.");
    destination.balance = amount(
      (toFils(destination.balance) +
        direction * toFils(t.received ?? t.amount)) /
        1000,
    );
  }
}
/** Takes a transaction off the documents of every project but the one it belongs to. */
function unlinkDocuments(s: Workspace, id: string, projectId?: string): void {
  for (const p of s.projects)
    if (p.id !== projectId)
      for (const doc of p.documents)
        if (doc.transactionId === id) doc.transactionId = "";
}
export function saveTransaction(
  s: Workspace,
  { typed, ...data }: TransactionInput,
  id?: string | null,
  uuid: () => string = () => crypto.randomUUID(),
): Transaction {
  const old = s.transactions.find((t) => t.id === id);
  if (
    data.captureFingerprint &&
    s.transactions.some(
      (t) => t.id !== id && t.captureFingerprint === data.captureFingerprint,
    )
  )
    throw Error(
      "This captured message was already recorded. Check your transactions before adding another copy.",
    );
  if (old?.debtId || old?.commitmentId)
    throw Error(
      "Linked repayments cannot be edited. Delete the repayment and record its replacement to preserve principal.",
    );
  const t = checkedLater<Transaction>({
    ...old,
    ...data,
    id: id || uuid(),
    name: text(data.name || old?.name),
    date: date(data.date),
    amount: amount(data.amount, data.type !== "adjustment"),
    currency: accountCurrency(s, data.accountId),
    labels: Array.isArray(data.labels)
      ? data.labels
      : typedList(data.labels, [...s.tags.map((tag) => tag.name), ...(old?.labels ?? [])]),
    note: String(data.note || "").slice(0, 1000),
  });
  t.labels = tagsOf(s, t.labels ?? [], t.id);
  const points = data.rewardPoints ?? old?.rewardPoints,
    // Points that are still exactly what the old amount earned were never typed.
    earned =
      old?.rewardPoints !== undefined &&
      !isTyped(typed, "rewardPoints") &&
      old.rewardPoints === earnedPoints(s, old) &&
      toFils(points) === toFils(old.rewardPoints);
  if (points === "" || earned || (points == null && !old))
    t.rewardPoints = earnedPoints(s, t);
  else if (points != null) t.rewardPoints = amount(points);
  if (!["income", "expense", "transfer", "adjustment"].includes(t.type))
    throw Error("Choose a valid transaction type.");
  const labels = t.labels ?? [];
  if (labels.length > 5 || labels.some((x) => x.length > 40))
    throw Error("Use up to five tags of 40 characters each.");
  if (t.time) t.time = fullTime(t.time);
  if (t.time && !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(t.time))
    throw Error("Time must be HH:mm or HH:mm:ss.");
  if (t.projectId && t.type !== "expense")
    throw Error("Project budgets track expenses only.");
  // An archived project takes no new payments, but keeps the ones it has.
  if (
    t.projectId &&
    !s.projects.some(
      (p) =>
        p.id === t.projectId && (!p.archived || p.id === old?.projectId),
    )
  )
    throw Error("Choose an active project.");
  if (old && (old.projectId || "") !== (t.projectId || "")) {
    // The agreement, the milestone and the documents belong to the project it leaves.
    delete t.contractId;
    delete t.milestoneId;
    unlinkDocuments(s, t.id, t.projectId);
  }
  settleMilestone(s, t, old);
  if (t.type !== "income") delete t.salaryMonth;
  if (t.type === "transfer") {
    const before =
      old?.type === "transfer"
        ? { ...old, received: old.received ?? old.amount }
        : undefined;
    t.received = receivedAmount(
      s,
      { ...t, received: data.received ?? before?.received, typed },
      before,
    );
  } else {
    delete t.toAccountId;
    delete t.received;
  }
  if (old) applyEffect(s, old, -1);
  applyEffect(s, t);
  s.transactions = s.transactions.filter((row) => row.id !== t.id);
  s.transactions.unshift(t);
  return t;
}
export function deleteTransaction(
  s: Workspace,
  id: string | null | undefined,
): void {
  const t = s.transactions.find((t) => t.id === id);
  if (!t) throw Error("Transaction not found.");
  applyEffect(s, t, -1);
  if (t.debtId) {
    const debt = s.debts.find((d) => d.id === t.debtId),
      paid = t.scheduledFor;
    if (debt) {
      debt.balance = (toFils(debt.balance) + toFils(t.principal)) / 1000;
      // The month of the latest repayment is due again. An older one leaves the due date, and so
      // does one that was followed by a date someone chose.
      if (
        isCivilDate(paid) &&
        nextOccurrence(paid, "monthly", debt.anchorDay) === debt.nextDue &&
        !s.transactions.some(
          (row) =>
            row.id !== id &&
            row.debtId === debt.id &&
            (row.scheduledFor ?? "") >= paid,
        )
      )
        debt.nextDue = paid;
    }
  }
  s.transactions = s.transactions.filter((row) => row.id !== id);
  for (const plan of [...(s.subscriptions || []), ...(s.installments || [])])
    plan.payments = plan.payments.filter((p) => p.transactionId !== id);
  unlinkDocuments(s, t.id);
  // A bill or salary remains consumed even when deleted. Deleting history must
  // never silently reopen and duplicate an already-advanced bill/salary cycle.
}
/**
 * Tags the way other records write them already, whatever capitals were typed now, and each only
 * once.
 */
function tagsOf(s: Workspace, names: readonly string[], id: string): string[] {
  const all = names.map((name) => {
    const key = name.toLocaleLowerCase(),
      same = (one: string) => one === name || one.toLocaleLowerCase() === key;
    // It ends at the first one found, as a file can bring thousands of rows with the same tags.
    const saved = s.tags.find((tag) => same(tag.name))?.name;
    if (saved) return saved;
    for (const t of s.transactions) {
      const label = t.id === id ? undefined : t.labels?.find(same);
      if (label) return label;
    }
    return names.find(same) ?? name;
  });
  return [...new Set(all)];
}
export function copyTransaction(t: Transaction) {
  // Same keys dropped as before; the rest keep their order.
  const {
    id: _id,
    recurringId: _recurringId,
    scheduledFor: _scheduledFor,
    debtId: _debtId,
    principal: _principal,
    contractId: _contractId,
    milestoneId: _milestoneId,
    milestoneValue: _milestoneValue,
    commitmentId: _commitmentId,
    commitmentType: _commitmentType,
    commitmentOccurrence: _commitmentOccurrence,
    pinned: _pinned,
    captureFingerprint: _captureFingerprint,
    ...copy
  } = clone(t);
  return copy;
}
/** What a template keeps. The month a salary counts for belongs to the day of that one. */
export function templateRecord(t: Transaction) {
  const { salaryMonth: _salaryMonth, ...record } = copyTransaction(t);
  return record;
}
/** A new entry from a template. Templates of older versions still hold a salary month. */
export const fromTemplate = (record: Template["record"], date: string): Record<string, unknown> => ({
  ...record,
  salaryMonth: undefined,
  date,
});
