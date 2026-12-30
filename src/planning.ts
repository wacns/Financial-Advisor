import { incomeCategory } from "./domain/categories.ts";
import { upcomingCommitments } from "./domain/commitments.ts";
import { cycleKey } from "./domain/cycles.ts";
import { accountCurrency, convert } from "./domain/model.ts";
import { receivedAmount, staleReceived } from "./domain/ledger.ts";
import { milestoneInPeriod } from "./domain/milestones.ts";
import { frequencies, nextOccurrence, repaymentDue, scheduledAmount } from "./domain/schedules.ts";
import { addTransaction, addTransfer } from "./finance.ts";
import { bahrainDate, toFils, isCivilDate } from "./locale.ts";
import { checkedLater, isOneOf, must } from "./guards.ts";
import { say, unmarked } from "./sentences.ts";
import type { TransactionInput } from "./domain/ledger.ts";
import type { Debt, Project, Recurring, Workspace } from "./domain/types.ts";
export { everyFew, frequencies, nextOccurrence, repaymentDue, scheduledAmount } from "./domain/schedules.ts";

export function normalizePlanning<
  T extends { recurring?: unknown[]; debts?: unknown[]; projects?: unknown[] },
>(state: T) {
  return {
    ...state,
    recurring: state.recurring ?? [],
    debts: state.debts ?? [],
    projects: state.projects ?? [],
  };
}
function positive(value: unknown, label: string): number {
  const fils = toFils(value);
  if (fils <= 0) throw Error(`${label} must be greater than zero.`);
  return fils / 1000;
}
function name(value: unknown): string {
  const text = String(value || "").trim();
  if (!text) throw Error("Enter a name.");
  if (text.length > 80)
    throw Error("Enter a name between 1 and 80 characters.");
  return text;
}
function validDate(value: unknown): string {
  if (!isCivilDate(value)) throw Error("Choose a valid date.");
  return value;
}
function accountExists(state: Pick<Workspace, "accounts">, id: unknown): void {
  if (!state.accounts.some((a) => a.id === id))
    throw Error("Choose an existing account.");
}
export function dueStatus(date: string, today: string = bahrainDate()) {
  if (date < today) return "Overdue";
  if (date === today) return "Due today";
  return "Upcoming";
}
/** Values the schedule form or a command submits; checked here and by validateWorkspace. */
export type RecurringInput = { [K in keyof Recurring]?: unknown };
export function saveRecurring(
  state: Workspace,
  data: RecurringInput,
  id: string = crypto.randomUUID(),
): Recurring {
  const old = state.recurring.find((r) => r.id === id);
  accountExists(state, data.accountId);
  if (!isOneOf(["income", "expense", "transfer"], data.type))
    throw Error("Choose income or expense.");
  // String() is the same key conversion Object.hasOwn applies itself.
  if (!Object.hasOwn(frequencies, String(data.frequency)))
    throw Error("Choose a repeat frequency.");
  if (!String(data.category || "").trim()) throw Error("Choose a category.");
  if (
    data.type === "transfer" &&
    (!state.accounts.some((a) => a.id === data.toAccountId) ||
      data.accountId === data.toAccountId)
  )
    throw Error("Choose different accounts for the recurring transfer.");
  const nextDue = validDate(data.nextDue);
  // A weekly schedule keeps no day of the month, so one that becomes monthly begins at its next date.
  const changedDate =
    old?.nextDue !== nextDue ||
    (old.frequency !== data.frequency && ["daily", "weekly"].includes(old.frequency));
  const transfer = data.type === "transfer";
  const record = checkedLater<Recurring>({
    id,
    name: name(data.name),
    type: data.type,
    // The form of an income has no category, which can have another name by now.
    category:
      data.type !== "income"
        ? data.category
        : old?.type === "income"
          ? old.category
          : incomeCategory(state),
    amount: positive(data.amount, "Amount"),
    accountId: data.accountId,
    frequency: data.frequency,
    nextDue,
    // An unchanged date means an existing schedule.
    anchorDay: changedDate
      ? Number(nextDue.slice(8))
      : must(old, "schedule").anchorDay,
    // Only a yearly schedule uses it, and that one is always due in its own month.
    anchorMonth: Number(nextDue.slice(5, 7)),
    paused: old?.paused ?? false,
    toAccountId: transfer ? data.toAccountId : "",
    // Left out, it is worked out by the rates of the day the transfer is recorded.
    received:
      transfer && data.received && !staleReceived(data, old)
        ? positive(data.received, "Received amount")
        : undefined,
    isSalary:
      data.type === "income" &&
      (data.isSalary === true || data.isSalary === "yes"),
    currency:
      state.accounts.find((a) => a.id === data.accountId)?.currency || "BHD",
  });
  if (old?.loanInstallment) {
    if (
      record.type !== "transfer" ||
      record.frequency !== "monthly" ||
      record.toAccountId !== old.toAccountId
    )
      throw Error("Use the linked loan installment form to change this plan.");
    Object.assign(record, {
      loanInstallment: true,
      interest: old.interest || 0,
      received: record.amount,
      ...(old.repaid ? { repaid: true } : {}),
    });
    const loan = state.accounts.find((a) => a.id === record.toAccountId);
    if (loan) loan.installment = record.amount;
  }
  const index = state.recurring.findIndex((r) => r.id === id);
  if (index < 0) state.recurring.push(record);
  else state.recurring[index] = record;
  return record;
}
export const loanRepaid = "This loan is already repaid. Pause or delete its schedule.";
/** Values the "record payment" form submits for a schedule occurrence. */
export type OccurrenceInput = {
  scheduledFor?: unknown;
  accountId?: unknown;
  amount?: unknown;
  received?: unknown;
  salaryMonth?: unknown;
  date?: unknown;
} & Pick<TransactionInput, "typed">;
export function recordRecurring(
  state: Workspace,
  id: string | null | undefined,
  data: OccurrenceInput,
  transactionId: string = crypto.randomUUID(),
): void {
  const schedule = state.recurring.find((r) => r.id === id);
  if (!schedule || schedule.paused)
    throw Error("This schedule is no longer active.");
  if (
    schedule.nextDue !== data.scheduledFor ||
    state.transactions.some(
      (t) => t.recurringId === id && t.scheduledFor === data.scheduledFor,
    )
  ) {
    throw Error(
      "This payment has already been recorded or the schedule changed. Refresh and check the next due date.",
    );
  }
  const next = nextOccurrence(
    schedule.nextDue,
    schedule.frequency,
    schedule.anchorDay,
    schedule.anchorMonth,
  );
  if (schedule.loanInstallment) {
    const loan = state.accounts.find((a) => a.id === schedule.toAccountId),
      source = state.accounts.find((a) => a.id === data.accountId);
    if (
      !loan ||
      loan.type !== "Loan" ||
      !source ||
      source.currency !== loan.currency
    )
      throw Error("Loan installments require accounts in the same currency.");
    if (loan.balance >= 0) throw Error(loanRepaid);
    if (toFils(data.amount) > toFils(-loan.balance))
      throw Error("Principal exceeds the remaining loan balance.");
  }
  (schedule.type === "transfer" ? addTransfer : addTransaction)(state, {
    toAccountId: schedule.toAccountId,
    received:
      schedule.type === "transfer"
        ? receivedAmount(
            state,
            {
              ...data,
              toAccountId: schedule.toAccountId,
              // A form without the field keeps the planned amount; an emptied one asks for a new one.
              received: data.received ?? schedule.received,
            },
            schedule,
          )
        : undefined,
    salaryMonth:
      data.salaryMonth ||
      (schedule.isSalary ? cycleKey(state, schedule.nextDue) : undefined),
    id: transactionId,
    name: schedule.name,
    type: schedule.type,
    category: schedule.category,
    accountId: data.accountId,
    amount: positive(data.amount, "Amount"),
    date: validDate(data.date),
    recurringId: id,
    scheduledFor: schedule.nextDue,
  });
  if (schedule.type === "transfer")
    Object.assign(must(state.transactions[0], "recorded transfer"), {
      recurringId: id,
      scheduledFor: schedule.nextDue,
    });
  if (schedule.loanInstallment && (schedule.interest ?? 0) > 0)
    addTransaction(state, {
      id: `${transactionId}-interest`,
      name: unmarked(say("Interest · {name}", { name: schedule.name })),
      type: "expense",
      category: "Debts & loans",
      accountId: data.accountId,
      amount: schedule.interest,
      date: data.date,
      recurringId: id,
      scheduledFor: schedule.nextDue,
    });
  schedule.nextDue = next;
  // The last installment ends its schedule, until the loan owes money again.
  if (schedule.loanInstallment && !scheduledAmount(state, schedule))
    Object.assign(schedule, { paused: true, repaid: true });
}
/** Values the debt form submits. */
export type DebtInput = { [K in keyof Debt]?: unknown };
export function addDebt(
  state: Workspace,
  data: DebtInput,
  id: string = crypto.randomUUID(),
): Debt {
  // In the order of the form, so the first empty field is the one that is named.
  const called = name(data.name),
    balance = positive(data.balance, "Outstanding principal");
  const record = checkedLater<Debt>({
    id,
    name: called,
    direction: data.direction === "lent" ? "lent" : "borrowed",
    currency: data.currency || "BHD",
    lender: String(data.lender || "")
      .trim()
      .slice(0, 80),
    balance,
    originalBalance: balance,
    installment: positive(data.installment, "Planned payment"),
    nextDue: validDate(data.nextDue),
    // nextDue was validated on the line above, so it is a date string here.
    anchorDay: Number(String(data.nextDue).slice(8)),
  });
  state.debts.push(record);
  return record;
}
/** Values the repayment form submits. */
export type RepaymentInput = {
  scheduledFor?: unknown;
  accountId?: unknown;
  amount?: unknown;
  principal?: unknown;
  date?: unknown;
};
export function recordRepayment(
  state: Workspace,
  id: string | null | undefined,
  data: RepaymentInput,
  transactionId: string = crypto.randomUUID(),
): void {
  const debt = state.debts.find((d) => d.id === id);
  if (!debt || debt.balance <= 0)
    throw Error("This debt has already been repaid.");
  if (debt.nextDue !== data.scheduledFor)
    throw Error(
      "This repayment schedule changed. Refresh before recording another payment.",
    );
  const amount = positive(data.amount, "Payment");
  const principal = positive(data.principal, "Principal portion");
  // Compared in the account's currency, where the suggested total was rounded.
  if (
    toFils(
      convert(
        state,
        principal,
        debt.currency || "BHD",
        accountCurrency(state, data.accountId),
      ),
    ) > toFils(amount)
  )
    throw Error("The principal portion cannot exceed the total payment.");
  if (toFils(principal) > toFils(debt.balance))
    throw Error("The principal portion cannot exceed the outstanding debt.");
  const next = nextOccurrence(debt.nextDue, "monthly", debt.anchorDay);
  addTransaction(state, {
    id: transactionId,
    name: unmarked(say("Repayment · {name}", { name: debt.name })),
    type: debt.direction === "lent" ? "income" : "expense",
    category: "Debts & loans",
    accountId: data.accountId,
    amount,
    date: validDate(data.date),
    debtId: id,
    principal,
    scheduledFor: debt.nextDue,
  });
  debt.balance = (toFils(debt.balance) - toFils(principal)) / 1000;
  debt.nextDue = next;
}
/** Values the project form submits. */
export type ProjectFormInput = {
  name?: unknown;
  budget?: unknown;
  targetDate?: unknown;
  notes?: unknown;
  currency?: unknown;
  startDate?: unknown;
};
export function saveProject(
  state: Workspace,
  data: ProjectFormInput,
  id: string = crypto.randomUUID(),
): Project {
  const old = state.projects.find((p) => p.id === id),
    startsOn = data.startDate ?? (old ? old.startDate : bahrainDate());
  const record = checkedLater<Project>({
    id,
    name: name(data.name),
    budget: positive(data.budget, "Budget"),
    targetDate: data.targetDate ? validDate(data.targetDate) : "",
    notes: String(data.notes || "")
      .trim()
      .slice(0, 1000),
    archived: old?.archived ?? false,
    currency: old?.currency || data.currency || "BHD",
    reserve: old?.reserve || 0,
    categories: old?.categories || [],
    contracts: old?.contracts || [],
    milestones: old?.milestones || [],
    documents: old?.documents || [],
    // A date someone took out stays out.
    startDate: startsOn ? validDate(startsOn) : "",
  });
  if (record.startDate !== (old?.startDate || "") || record.targetDate !== (old?.targetDate || ""))
    for (const milestone of record.milestones) milestoneInPeriod(record, milestone);
  const index = state.projects.findIndex((p) => p.id === id);
  if (index < 0) state.projects.push(record);
  else state.projects[index] = record;
  return record;
}
export function projectSpend(state: Workspace, id: string): number {
  return (
    state.transactions
      .filter((t) => t.projectId === id && t.type === "expense")
      .reduce(
        (sum, t) =>
          sum +
          toFils(
            convert(
              state,
              t.amount,
              t.currency ||
                state.accounts.find((a) => a.id === t.accountId)?.currency ||
                "BHD",
              state.projects.find((p) => p.id === id)?.currency || "BHD",
            ),
          ),
        0,
      ) / 1000
  );
}
export function upcomingPayments(state: Workspace) {
  return [
    ...upcomingCommitments(state),
    ...state.recurring
      .filter((r) => !r.paused)
      .map((r) => ({ ...r, amount: scheduledAmount(state, r), kind: "recurring" as const }))
      // A loan that was repaid in another way has nothing due.
      .filter((r) => r.amount > 0),
    ...state.debts
      .filter((d) => d.balance > 0)
      .map((d) => ({
        ...d,
        amount: repaymentDue(d),
        type: d.direction === "lent" ? ("income" as const) : ("expense" as const),
        kind: "debt" as const,
      })),
  ].sort((a, b) => a.nextDue.localeCompare(b.nextDue));
}
