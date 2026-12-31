import { organizeCommand, accountAppearance } from "../domain/organizing.ts";
import type { OrganizeInput } from "../domain/organizing.ts";
import { commitmentCommand } from "../domain/commitments.ts";
import type { CommitmentInput } from "../domain/commitments.ts";
import { termDetails } from "../domain/accounts.ts";
import { normalizeWorkspace, validateWorkspace, clone } from "../domain/model.ts";
import { featureCommand } from "../domain/commands.ts";
import type { FeatureInput } from "../domain/commands.ts";
import { isFreshStart, startFresh } from "../domain/fresh.ts";
import { projectCommand, validateProjects } from "../domain/projects.ts";
import type { ProjectInput } from "../domain/projects.ts";
import { nameFromCategory, saveTransaction } from "../domain/ledger.ts";
import { addTransaction, addTransfer, blankState } from "../finance.ts";
import {
  nextOccurrence,
  saveRecurring,
  recordRecurring,
  addDebt,
  recordRepayment,
  saveProject,
  scheduledAmount,
} from "../planning.ts";
import type {
  DebtInput,
  OccurrenceInput,
  ProjectFormInput,
  RecurringInput,
  RepaymentInput,
} from "../planning.ts";
import { bahrainDate, toFils, typedNumber } from "../locale.ts";
import { checkedLater } from "../guards.ts";
import { say } from "../sentences.ts";
import type {
  Account,
  Budget,
  Recurring,
  Settings,
  StoredWorkspace,
  Transaction,
  Workspace,
} from "../domain/types.ts";
/** A workspace that was never saved, in the language used until then. */
export function newWorkspace(
  language: Settings["language"],
  contents: StoredWorkspace = blankState(),
): Workspace {
  const next = normalizeWorkspace(contents);
  next.settings.language = language;
  return next;
}
/**
 * Everything an entry form can submit. Each entry kind reads its own fields; values are
 * unchecked until the command for that kind and validateWorkspace check them.
 */
export type EntryInput = OrganizeInput &
  CommitmentInput &
  FeatureInput &
  ProjectInput &
  RecurringInput &
  OccurrenceInput &
  DebtInput &
  RepaymentInput &
  ProjectFormInput & { [K in keyof Account]?: unknown } & {
    [K in keyof Budget]?: unknown;
  };
const positive = (value: unknown, label: string) => {
  const amount = toFils(value) / 1000;
  if (amount <= 0) throw Error(`${label} must be greater than zero.`);
  return amount;
};
/** An adjustment can add to an account or take away from it. */
const eitherWay = (value: unknown) => {
  const amount = toFils(value) / 1000;
  if (!amount) throw Error("Enter an amount other than zero.");
  return amount;
};
const nonnegative = (value: unknown) => {
  const amount = toFils(value) / 1000;
  if (amount < 0) throw Error("Saved amounts cannot be negative.");
  return amount;
};
function name(value: unknown, max = 80): string {
  const text = String(value || "").trim();
  if (!text) throw Error("Enter a name.");
  if (text.length > max)
    throw Error(
      say("Enter a name between 1 and {limit} characters.", { limit: max }),
    );
  return text;
}
/** What applyEntry does itself. A kind that is missing here still works, only slower. */
const everyday = new Set([
  "transaction",
  "transfer",
  "account",
  "budget",
  "goal",
  "fund",
  "recurring",
  "record",
  "debt",
  "repayment",
  "project",
]);
// Both clients use exactly the same mutations. Clone before validation so failed
// changes cannot alter account balances or the workspace currently on screen.
export function applyEntry(
  state: unknown,
  kind: string,
  data: EntryInput,
  id?: string | null,
  uuid?: () => string,
): Workspace {
  const next = changed(state, kind, data, id, uuid),
    wakes = (r: Recurring) => !!r.repaid && scheduledAmount(next, r) > 0;
  if (!next.recurring.some(wakes)) return next;
  // A loan that rests because it was repaid has installments again as soon as it owes money. When
  // a payment was corrected, that money was owed all along, and its date stays.
  const corrected = normalizeWorkspace(state).transactions.find((t) => t.id === id)?.recurringId;
  return {
    ...next,
    recurring: next.recurring.map((r) =>
      wakes(r)
        ? {
            ...r,
            nextDue: r.id === corrected ? r.nextDue : dateFromNow(r),
            paused: false,
            repaid: undefined,
          }
        : r,
    ),
  };
}
/** The first date of a schedule that is not in the past. */
function dateFromNow({ nextDue, frequency, anchorDay, anchorMonth }: Recurring): string {
  const today = bahrainDate();
  let date = nextDue;
  while (date < today) date = nextOccurrence(date, frequency, anchorDay, anchorMonth);
  return date;
}
function changed(
  state: unknown,
  kind: string,
  data: EntryInput,
  id?: string | null,
  uuid: () => string = () => crypto.randomUUID(),
): Workspace {
  // Each of these works on a copy of its own, which takes long for thousands of records. So the
  // everyday entries below skip them, and nothing is copied for them beforehand.
  if (!everyday.has(kind)) {
    if (isFreshStart(kind)) return validateWorkspace(startFresh(state, kind, { uuid, mark: true }));
    const organized =
      organizeCommand(state, kind, data, id, uuid) ||
      commitmentCommand(state, kind, data, id, uuid);
    if (organized) return organized;
    const feature = featureCommand(state, kind, data, id, uuid);
    if (feature) return validateProjects(feature);
  }
  const next = normalizeWorkspace(state);
  const project = projectCommand(next, kind, data, id, uuid);
  if (project) return project;
  if (kind === "transaction")
    saveTransaction(
      next,
      {
        ...data,
        name: name(
          String(data.name ?? "").trim() || nameFromCategory(data.category),
        ),
        id: uuid(),
        amount:
          data.type === "adjustment" ? eitherWay(data.amount) : positive(data.amount, "Amount"),
      },
      undefined,
      uuid,
    );
  else if (kind === "transfer") addTransfer(next, { ...data, id: uuid() });
  else if (kind === "account") {
    if (data.last4 && !/^\d{4}$/.test(String(data.last4)))
      throw Error(
        "Enter exactly four digits or leave the last four digits blank.",
      );
    next.accounts.push(
      checkedLater<Account>({
        ...data,
        id: uuid(),
        ...termDetails({
          ...data,
          // The form begins at 0. What is owed when a loan is added is all of it, as far as we know.
          loanOriginal:
            typedNumber(data.loanOriginal || 0) ||
            (data.type === "Loan" ? Math.max(0, -toFils(data.balance) / 1000) : 0),
        }),
        ...accountAppearance(data),
        name: name(data.name, 60),
        balance: toFils(data.balance) / 1000,
        currency: data.currency || "BHD",
        apr: Number(data.apr || 0),
        limit: Number(data.limit || 0),
        cost: Number(data.cost || 0),
      }),
    );
  } else if (kind === "budget") {
    const limit = positive(data.limit, "Spending limit");
    const period = data.period || "Monthly",
      old = next.budgets.find((b) => b.id === id),
      budget = checkedLater<Budget>({
        id: id || uuid(),
        category: data.category,
        // A new limit is in the currency the budget already has.
        currency: old ? old.currency || "BHD" : next.settings.base,
        period,
        limit,
      }),
      changes = next.budgets.some((b) => b.id === budget.id);
    // A category has one budget for each period, so a new one takes the place of the old.
    next.budgets = next.budgets.flatMap((b) =>
      b.id === budget.id
        ? [budget]
        : b.category === budget.category && (b.period || "Monthly") === period
          ? []
          : [b],
    );
    if (!changes) next.budgets.push(budget);
  } else if (kind === "goal")
    next.goals.push({
      id: uuid(),
      name: name(data.name, 60),
      target: positive(data.target, "Target"),
      saved: nonnegative(data.saved),
      icon: "flag",
      currency: next.settings.base,
    });
  else if (kind === "fund") {
    const goal = next.goals.find((g) => g.id === id);
    if (!goal) throw Error("This goal no longer exists.");
    goal.saved = nonnegative(data.saved);
  } else if (kind === "recurring") saveRecurring(next, data, id || uuid());
  else if (kind === "record") recordRecurring(next, id, data, uuid());
  else if (kind === "debt") addDebt(next, data, uuid());
  else if (kind === "repayment") recordRepayment(next, id, data, uuid());
  else if (kind === "project") saveProject(next, data, id || uuid());
  else throw Error("Choose a valid entry type.");
  validateWorkspace(next);
  validateProjects(next);
  return next;
}
export function togglePlan(
  state: Workspace,
  kind: string,
  id: string | null | undefined,
): Workspace {
  const next = clone(state);
  // A schedule toggles paused; anything else is a project and toggles archived.
  if (kind === "pause") {
    const record = next.recurring.find((row) => row.id === id);
    if (!record) throw Error("This plan no longer exists.");
    record.paused = !record.paused;
    // From here on it is the person who decides.
    delete record.repaid;
  } else {
    const record = next.projects.find((row) => row.id === id);
    if (!record) throw Error("This plan no longer exists.");
    record.archived = !record.archived;
  }
  return next;
}
export function transactionCSV(
  state: Workspace,
  transactions: Transaction[],
): string {
  const cell = (value: unknown) =>
    '"' +
    String(value ?? "")
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const currencies = [
    ...new Set(
      transactions.map(
        (t) =>
          t.currency ||
          state.accounts.find((a) => a.id === t.accountId)?.currency ||
          "BHD",
      ),
    ),
  ];
  const amountHeader =
    currencies.length === 1 ? `Amount (${currencies[0]})` : "Amount";
  return [
    `Date,Description,Category,Type,${amountHeader},Currency,Account,To Account,Time,Labels,Note,Payee,Location,Reward Points`,
    ...transactions.map((t) =>
      [
        t.date,
        t.name,
        t.category,
        t.type,
        t.amount.toFixed(3),
        t.currency ||
          state.accounts.find((a) => a.id === t.accountId)?.currency ||
          "BHD",
        state.accounts.find((a) => a.id === t.accountId)?.name || "",
        t.type === "transfer"
          ? state.accounts.find((a) => a.id === t.toAccountId)?.name || ""
          : "",
        t.time || "",
        (t.labels || []).join(", "),
        t.note || "",
        state.payees?.find((p) => p.id === t.payeeId)?.name || "",
        t.location || "",
        t.rewardPoints || "",
      ]
        .map(cell)
        .join(","),
    ),
  ].join("\r\n");
}
