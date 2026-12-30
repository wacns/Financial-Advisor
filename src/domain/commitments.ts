import { isCivilDate, bahrainDate, toFils } from "../locale.ts";
import {
  normalizeWorkspace,
  validateWorkspace,
  amount,
  text,
  convert,
  accountCurrency,
} from "./model.ts";
import { saveTransaction } from "./ledger.ts";
import { checkedLater, isOneOf } from "../guards.ts";
import type {
  CommitmentBase,
  CommitmentKind,
  CommitmentPayment,
  Installment,
  Subscription,
  Workspace,
} from "./types.ts";
/** A plan together with the collection it belongs to. */
export type CommitmentRef =
  | { kind: "subscription"; plan: Subscription }
  | { kind: "installment"; plan: Installment };
// Subscriptions first, then installments: the order every listing used before.
const allPlans = (s: Partial<Workspace>): CommitmentRef[] => [
  ...(s.subscriptions || []).map((plan) => ({
    kind: "subscription" as const,
    plan,
  })),
  ...(s.installments || []).map((plan) => ({
    kind: "installment" as const,
    plan,
  })),
];
// Callers outside this module pass a plan and the kind of list they took it from.
function refFor(
  plan: Subscription | Installment,
  kind: CommitmentKind,
): CommitmentRef {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- TS-ESCAPE: callers pass a plan with the kind of the collection it came from; the pair is not checked at runtime, as before.
  return { kind, plan } as CommitmentRef;
}
export function commitmentDue(
  plan: Pick<CommitmentBase, "firstDue" | "interval" | "frequency">,
  index: number,
): string {
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index > 10000 ||
    !isCivilDate(plan.firstDue)
  )
    throw Error("Invalid payment occurrence.");
  // A valid civil date always has three parts; NaN defaults match the old undefined arithmetic.
  const [y = NaN, m = NaN, d = NaN] = plan.firstDue.split("-").map(Number),
    step = index * plan.interval;
  let date: Date;
  if (["daily", "weekly"].includes(plan.frequency))
    date = new Date(
      Date.UTC(y, m - 1, d + step * (plan.frequency === "weekly" ? 7 : 1)),
    );
  else {
    date = new Date(
      Date.UTC(
        y + (plan.frequency === "yearly" ? step : 0),
        m - 1 + (plan.frequency === "monthly" ? step : 0),
        1,
      ),
    );
    date.setUTCDate(
      Math.min(
        d,
        new Date(
          Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
        ).getUTCDate(),
      ),
    );
  }
  const result = date.toISOString().slice(0, 10);
  if (!isCivilDate(result))
    throw Error("Payment date is outside the supported calendar.");
  return result;
}
type Numbered = { payments: CommitmentPayment[]; skipped?: number[] };
/** The numbers of the payments that are made, or came up during a pause. */
export const settledIndexes = (plan: Numbered): Set<number> =>
  new Set([...plan.payments.map((p) => p.index), ...(plan.skipped ?? [])]);
export function nextCommitmentIndex(plan: Numbered): number {
  const settled = settledIndexes(plan);
  let index = 0;
  while (settled.has(index)) index++;
  return index;
}
/**
 * After a pause a plan goes on with its next date. What came up in between is not owed. Every
 * payment and every other date keeps its number, so that taking one back still asks for its own.
 */
function goOn(plan: CommitmentBase, today: string): void {
  const settled = settledIndexes(plan),
    missed: number[] = [];
  for (let index = 0; index < 10000 && commitmentDue(plan, index) < today; index++)
    if (!settled.has(index)) missed.push(index);
  if (missed.length) plan.skipped = [...(plan.skipped ?? []), ...missed];
}
/** The first date a form shows. Before anything is paid that is the next one. */
export const shownFirstDue = (plan: CommitmentBase): string =>
  plan.payments.length ? plan.firstDue : commitmentDue(plan, nextCommitmentIndex(plan));
/**
 * The dates of an unpaid plan that gets another rhythm. It goes on from its next date and keeps its
 * day of the month, and what came up during a pause stays settled.
 */
function inRhythm(
  plan: CommitmentBase,
  rhythm: Pick<CommitmentBase, "frequency" | "interval">,
): Pick<CommitmentBase, "firstDue" | "skipped"> {
  const next = shownFirstDue(plan),
    day = plan.firstDue.slice(8),
    lastSkipped = plan.skipped?.length ? commitmentDue(plan, Math.max(...plan.skipped)) : "",
    skipped: number[] = [];
  let firstDue = next;
  // A 28 February that stands for the 31st: the dates begin in the last month before it that has one.
  if ([rhythm, plan].every(({ frequency }) => ["monthly", "yearly"].includes(frequency))) {
    const [year = NaN, month = NaN] = next.split("-").map(Number),
      step = rhythm.interval * (rhythm.frequency === "yearly" ? 12 : 1);
    for (let back = 0; back < 12 && firstDue.slice(8) !== day; back++) {
      const months = year * 12 + month - 1 - back * step,
        date = `${Math.floor(months / 12)}-${String((months % 12) + 1).padStart(2, "0")}-${day}`;
      if (isCivilDate(date)) firstDue = date;
    }
  }
  for (let index = 0; index < 10000; index++) {
    const due = commitmentDue({ ...rhythm, firstDue }, index);
    if (due > next && due > lastSkipped) break;
    if (due !== next) skipped.push(index);
  }
  return { firstDue, ...(skipped.length ? { skipped } : {}) };
}
export function installmentAmount(
  plan: Pick<Installment, "total" | "count">,
  index: number,
): number {
  const fils = toFils(plan.total),
    base = Math.floor(fils / plan.count);
  return (
    (index === plan.count - 1 ? fils - base * (plan.count - 1) : base) / 1000
  );
}
function statsFor(ref: CommitmentRef, today: string) {
  const { plan } = ref;
  const index = nextCommitmentIndex(plan),
    complete = ref.kind === "installment" && index >= ref.plan.count;
  const amount = complete
    ? 0
    : ref.kind === "installment"
      ? installmentAmount(ref.plan, index)
      : ref.plan.amount;
  const paid = plan.payments.reduce((n, p) => n + toFils(p.amount), 0) / 1000;
  const annual =
      { daily: 365.25, weekly: 365.25 / 7, monthly: 12, yearly: 1 }[
        plan.frequency
      ] / plan.interval,
    remaining =
      ref.kind === "installment"
        ? (toFils(ref.plan.total) - toFils(paid)) / 1000
        : null;
  return {
    index,
    /** Which payment it is to the person, who never sees the skipped ones. */
    number: plan.payments.filter((p) => p.index < index).length + 1,
    complete,
    amount,
    due: complete ? "" : commitmentDue(plan, index),
    paid,
    remaining,
    // Whole fils, like every other amount: convert rejects anything finer. A month never takes
    // more than what is left of an installment plan.
    monthly: Math.min(
      Math.round(((amount * annual) / 12) * 1000) / 1000,
      remaining ?? Infinity,
    ),
    overdue:
      !complete &&
      plan.status === "active" &&
      commitmentDue(plan, index) < today,
    currency: plan.currency,
  };
}
export type CommitmentStats = ReturnType<typeof statsFor>;
export function commitmentStats(
  s: Workspace,
  plan: Subscription,
  kind: "subscription",
  today?: string,
): CommitmentStats;
export function commitmentStats(
  s: Workspace,
  plan: Installment,
  kind: "installment",
  today?: string,
): CommitmentStats;
export function commitmentStats(
  s: Workspace,
  plan: Subscription | Installment,
  kind: CommitmentKind,
  today?: string,
): CommitmentStats;
export function commitmentStats(
  _s: Workspace,
  plan: Subscription | Installment,
  kind: CommitmentKind,
  today: string = bahrainDate(),
): CommitmentStats {
  return statsFor(refFor(plan, kind), today);
}
/** Fields the plan and payment forms submit. */
export type CommitmentInput = {
  accountId?: unknown;
  firstDue?: unknown;
  frequency?: unknown;
  interval?: unknown;
  name?: unknown;
  provider?: unknown;
  category?: unknown;
  payeeId?: unknown;
  total?: unknown;
  count?: unknown;
  amount?: unknown;
  trialEnds?: unknown;
  website?: unknown;
  note?: unknown;
  index?: unknown;
  date?: unknown;
  method?: unknown;
};
export function commitmentCommand(
  input: unknown,
  kind: string,
  data: CommitmentInput,
  id: string | null | undefined,
  uuid: () => string,
): Workspace | null {
  if (
    ![
      "subscription",
      "installment",
      "subscriptionPayment",
      "installmentPayment",
      "pauseSubscription",
      "cancelSubscription",
      "resumeSubscription",
      "undoSubscriptionPayment",
      "undoInstallmentPayment",
      "deleteSubscription",
      "deleteInstallment",
    ].includes(kind)
  )
    return null;
  const s = normalizeWorkspace(input),
    installment = kind.toLowerCase().includes("installment"),
    ref: CommitmentRef | undefined = installment
      ? ((plan) => plan && { kind: "installment" as const, plan })(
          s.installments.find((p) => p.id === id),
        )
      : ((plan) => plan && { kind: "subscription" as const, plan })(
          s.subscriptions.find((p) => p.id === id),
        ),
    old = ref?.plan;
  if (kind === "subscription" || kind === "installment") {
    if (id && !old) throw Error("This plan no longer exists.");
    const account = s.accounts.find((a) => a.id === data.accountId);
    if (!account) throw Error("Choose a payment account.");
    const { frequency } = data,
      interval = Number(data.interval || 1),
      sameRhythm = old?.frequency === frequency && old?.interval === interval,
      // Without a date, the plan keeps its own.
      dated = !old || (data.firstDue !== undefined && data.firstDue !== shownFirstDue(old));
    if (old?.payments.length && (old.currency !== account.currency || dated || !sameRhythm))
      throw Error(
        "Keep a paid plan's currency and schedule; create a new plan for different terms.",
      );
    const common = {
      id: id || uuid(),
      name: text(data.name),
      provider: String(data.provider || "")
        .trim()
        .slice(0, 80),
      accountId: account.id,
      currency: account.currency,
      category: data.category || "Utilities",
      payeeId: data.payeeId || "",
      frequency,
      interval,
      ...(dated
        ? { firstDue: data.firstDue }
        : // What is no rhythm is refused with the rest of the plan.
          !sameRhythm &&
            isOneOf(["daily", "weekly", "monthly", "yearly"], frequency) &&
            Number.isInteger(interval) &&
            interval > 0 &&
            interval <= 120
          ? inRhythm(old, { frequency, interval })
          : { firstDue: old.firstDue, ...(old.skipped ? { skipped: old.skipped } : {}) }),
      status: old?.status || "active",
      payments: old?.payments || [],
      note: String(data.note || "").slice(0, 500),
    };
    if (installment) {
      const prev = ref?.kind === "installment" ? ref.plan : undefined;
      const total = amount(data.total, true);
      const row = checkedLater<Installment>({
        ...common,
        total,
        count: Number(data.count),
      });
      if (
        prev?.payments.length &&
        (row.total !== prev.total || row.count !== prev.count)
      )
        throw Error(
          "Keep paid installment terms; create a new plan for changed amounts.",
        );
      s.installments = [
        ...s.installments.filter((p) => p.id !== row.id),
        row,
      ];
    } else {
      const row = checkedLater<Subscription>({
        ...common,
        amount: amount(data.amount, true),
        trialEnds: data.trialEnds || "",
        website: String(data.website || "").trim(),
      });
      s.subscriptions = [
        ...s.subscriptions.filter((p) => p.id !== row.id),
        row,
      ];
    }
  } else {
    if (!ref) throw Error("This plan no longer exists.");
    const plan = ref.plan;
    if (kind.startsWith("undo")) {
      // A payment with a transaction goes when the transaction is deleted.
      const paid = plan.payments.find(
        (p) => p.index === Number(data.index) && p.method === "manual",
      );
      if (!paid) throw Error("Payment not found.");
      plan.payments = plan.payments.filter((p) => p !== paid);
    } else if (kind.startsWith("delete")) {
      if (plan.payments.length)
        throw Error(
          "Plans with payment history must be kept. Pause or cancel the plan instead.",
        );
      if (installment)
        s.installments = s.installments.filter((p) => p.id !== id);
      else s.subscriptions = s.subscriptions.filter((p) => p.id !== id);
    } else if (kind.endsWith("Subscription")) {
      // The day it was pressed, also when it reaches the server later.
      if (kind.startsWith("resume") && plan.status !== "active")
        goOn(plan, isCivilDate(data.date) ? data.date : bahrainDate());
      plan.status = kind.startsWith("pause")
        ? "paused"
        : kind.startsWith("cancel")
          ? "cancelled"
          : "active";
    }
    else {
      if (plan.status !== "active")
        throw Error("Resume the plan before recording a payment.");
      const stats = statsFor(ref, bahrainDate());
      if (stats.complete || Number(data.index) !== stats.index)
        throw Error(
          "This occurrence was already paid or the schedule changed. Refresh before recording.",
        );
      const paidOn = data.date;
      if (!isCivilDate(paidOn) || paidOn > bahrainDate())
        throw Error("Use an actual payment date, no later than today.");
      const manual = data.method === "manual";
      let transactionId: string | null = null,
        paid = stats.amount;
      if (!manual) {
        if (data.method !== "transaction")
          throw Error("Choose how to record this payment.");
        const account = s.accounts.find((a) => a.id === data.accountId);
        if (!account) throw Error("Choose a payment account.");
        transactionId = uuid();
        saveTransaction(
          s,
          {
            id: transactionId,
            name: plan.name,
            type: "expense",
            accountId: account.id,
            amount: amount(data.amount, true),
            date: paidOn,
            category: plan.category,
            payeeId: plan.payeeId,
            note: data.note || "",
            commitmentId: plan.id,
            commitmentType: installment ? "installment" : "subscription",
            commitmentOccurrence: stats.index,
          },
          transactionId,
          uuid,
        );
        // An installment is a fixed part of its total. A subscription can cost more or less than
        // planned; the planned price in another currency is still the planned price.
        const asked = convert(s, stats.amount, plan.currency, account.currency);
        if (!installment && toFils(data.amount) !== toFils(asked))
          paid = convert(s, data.amount, account.currency, plan.currency);
      }
      plan.payments.push({
        id: uuid(),
        index: stats.index,
        due: stats.due,
        date: paidOn,
        amount: paid,
        transactionId,
        method: manual ? "manual" : "transaction",
      });
    }
  }
  return validateWorkspace(s);
}
export type CalendarRow = {
  id: string;
  key: string;
  name: string;
  date: string;
  amount: number;
  currency: string;
  status: "recorded" | "due" | "projected";
  kind: CommitmentKind;
  index: number;
};
export function commitmentCalendar(
  s: Partial<Workspace>,
  month: string,
): CalendarRow[] {
  const rows: CalendarRow[] = [];
  for (const ref of allPlans(s)) {
    const { plan, kind } = ref;
    for (const p of plan.payments)
      if (p.date.startsWith(month))
        rows.push({
          id: plan.id,
          key: `${plan.id}-${p.index}`,
          name: plan.name,
          date: p.date,
          amount: p.amount,
          currency: plan.currency,
          status: "recorded",
          kind,
          index: p.index,
        });
    if (plan.status !== "active") continue;
    const next = nextCommitmentIndex(plan),
      settled = settledIndexes(plan);
    for (
      let index = next;
      index < 10000 && (ref.kind !== "installment" || index < ref.plan.count);
      index++
    ) {
      const due = commitmentDue(plan, index);
      if (due.slice(0, 7) > month) break;
      if (settled.has(index)) continue;
      if (due.startsWith(month))
        rows.push({
          id: plan.id,
          key: `${plan.id}-${index}`,
          name: plan.name,
          date: due,
          amount:
            ref.kind === "installment"
              ? installmentAmount(ref.plan, index)
              : ref.plan.amount,
          currency: plan.currency,
          status: index === next ? "due" : "projected",
          kind,
          index,
        });
    }
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}
export function paymentDraft(
  s: Workspace,
  plan: Subscription | Installment,
  kind: CommitmentKind,
) {
  const stats = statsFor(refFor(plan, kind), bahrainDate());
  return {
    index: stats.index,
    method: "transaction",
    date: bahrainDate(),
    accountId: plan.accountId,
    amount: convert(
      s,
      stats.amount,
      plan.currency,
      accountCurrency(s, plan.accountId),
    ),
  };
}
export function upcomingCommitments(s: Workspace) {
  return allPlans(s)
    .filter((ref) => ref.plan.status === "active")
    .flatMap((ref) => {
      const stats = statsFor(ref, bahrainDate());
      return stats.complete
        ? []
        : [
            {
              ...ref.plan,
              kind: ref.kind,
              type: "expense" as const,
              nextDue: stats.due,
              amount: stats.amount,
            },
          ];
    });
}
