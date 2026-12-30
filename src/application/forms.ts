import {
  NeedsAccount,
  accountAppearanceFields,
  contactFields,
  extra,
  fitAccountType,
  perAccount,
  when,
} from "./enhancementForms.ts";
import type {
  FieldOption,
  FormContext,
  FormField,
  FormSpec,
} from "./enhancementForms.ts";
import { featureForm, hasExchange, projectChoices, yearAfter } from "./featureForms.ts";
import { categoryPaths, incomeCategory } from "../domain/categories.ts";
import {
  accountCurrency,
  normalizeWorkspace,
  currencyCodes,
  rateBetween,
} from "../domain/model.ts";
import { earnedPoints } from "../domain/ledger.ts";
import { bahrainDate, plainDigits, plainNumber, typedNumber } from "../locale.ts";
import { categoryChoices, say } from "../sentences.ts";
import { accountNames } from "./accountNames.ts";
import { cycleKey } from "../domain/cycles.ts";
import { frequencies, loanRepaid, repaymentDue, scheduledAmount } from "../planning.ts";
import { must } from "../guards.ts";
export type { FormField, FormSpec } from "./enhancementForms.ts";
const field = (
  label: string,
  name: string,
  type = "text",
  value: unknown = "",
  options?: readonly FieldOption[],
): FormField => ({
  label,
  name,
  type,
  value,
  options,
});
const amount = (label: string, name: string, value: unknown = "") =>
  field(label, name, "number", value);
/** Whether a form shows a field while it has these values. */
export const isShown = (
  { when }: Pick<FormField, "when">,
  values: Record<string, unknown>,
): boolean => !when || when.is.includes(String(values[when.name] ?? ""));
/**
 * The values of a form after `changed` got a new one, with what follows from it. Fields the person
 * changed (`touched`, by name) are theirs and stay as they are.
 */
export function followChange(
  form: FormSpec,
  values: Record<string, unknown>,
  changed: string,
  touched: ReadonlySet<string>,
): Record<string, unknown> {
  const next = { ...values },
    follows = (name: string) =>
      !touched.has(name) && form.fields.some((f) => f.name === name),
    changes = (name: string) =>
      name === "amount"
        ? typedNumber(next[name]) !== typedNumber(form.values[name])
        : next[name] !== form.values[name];
  if (form.kind === "transaction" && changed === "type" && follows("category"))
    next.category = categoryForType(form, values);
  if (changed === "accountId")
    for (const field of form.fields) {
      const suggested = field.perAccount?.[String(values.accountId)];
      if (suggested !== undefined && !touched.has(field.name))
        next[field.name] = String(suggested);
    }
  for (const { name, share } of form.fields) {
    if (!share || touched.has(name) || (changed !== "amount" && changed !== "accountId")) continue;
    const rate = share.rate[String(next.accountId)],
      paid = typedNumber(next.amount);
    // Rounded down, so that it never comes to more than what was paid.
    if (touched.has("amount") && rate && paid > 0)
      next[name] = String(Math.min(share.most, Math.floor(paid * rate * 1000 + 1e-6) / 1000));
    else next[name] = form.values[name];
  }
  // A saved warranty ends when it says.
  if (form.kind === "warranty" && !form.id && changed === "purchased" && follows("expires"))
    next.expires = yearAfter(String(next.purchased));
  const exchange = ["amount", "accountId", "toAccountId"];
  // Empty, it is worked out by the saved rates. Back at the first amount, the first one fits again.
  if (exchange.includes(changed) && follows("received"))
    next.received = exchange.some(changes) ? "" : form.values.received;
  return next;
}
/** Income has a category of its own. Back at its first type, a form has its first one again. */
function categoryForType(form: FormSpec, values: Record<string, unknown>): unknown {
  const income = form.income ?? "Income",
    field = form.fields.find((f) => f.name === "category"),
    has = (path: unknown) =>
      field?.options?.some(
        (o) => (typeof o === "string" ? o : o.value) === path,
      );
  if (values.type === form.values.type) return form.values.category;
  if (values.type === "income") return has(income) ? income : values.category;
  if (values.category !== income) return values.category;
  return form.values.category === income ? field?.value : form.values.category;
}
/** What was typed into a field, in the digits everything else reads. */
function readable({ type, name }: FormField, value: unknown): unknown {
  if (typeof value !== "string") return value;
  return type === "number"
    ? plainNumber(value)
    : name === "time" || name === "last4"
      ? plainDigits(value)
      : value;
}
/**
 * What a form saves. A field that is not shown keeps the value the form was opened with, and the
 * command learns which worked-out amounts the person typed.
 */
export function valuesToSave(
  form: FormSpec,
  values: Record<string, unknown>,
  touched: ReadonlySet<string>,
): Record<string, unknown> {
  const typed = ["received", "rewardPoints"].filter((name) => touched.has(name)),
    saved: Record<string, unknown> = {
      ...values,
      ...Object.fromEntries(
        form.fields.map((f) => [
          f.name,
          isShown(f, values) ? readable(f, values[f.name]) : form.values[f.name],
        ]),
      ),
      ...(typed.length ? { typed } : {}),
    };
  // The balance can have moved on while the form was open, and saving the old one would correct it.
  if (form.kind === "editAccount" && !touched.has("balance")) delete saved.balance;
  // Paid or paused meanwhile, a plan has another next date than the form shows. To confirm the one
  // that was there is no change.
  if (
    ["subscription", "installment"].includes(form.kind) &&
    form.id &&
    saved.firstDue === form.values.firstDue
  )
    delete saved.firstDue;
  return saved;
}
/** Texts that the app cuts off when they are longer, so that a form can say so before it saves. */
const longest: Readonly<Record<string, number>> = {
  note: 1000,
  notes: 1000,
  provider: 80,
  lender: 80,
};
const shortNotes = new Set(["payee", "subscription", "installment"]);
const limited = (form: FormSpec): FormSpec => ({
  ...form,
  fields: form.fields.map((field) => {
    const max = field.name === "note" && shortNotes.has(form.kind) ? 500 : longest[field.name];
    return max ? { ...field, max } : field;
  }),
});
export function entryForm(
  kind: string,
  id: string | null | undefined,
  input: unknown,
  context: FormContext = {},
): FormSpec {
  const state = normalizeWorkspace(input);
  const feature = featureForm(kind, id, state, context);
  if (feature) return limited(feature);
  const named = accountNames(state.accounts),
    accounts = state.accounts.map((a) => ({ value: a.id, label: named(a) }));
  const draft: Record<string, unknown> = { ...context.draft },
    income = incomeCategory(state);
  // Some buttons only say that it is income. A copy keeps its category while that is in the list.
  if (
    draft.type === "income" &&
    (draft.category === "Income"
      ? !categoryPaths(state).includes("Income")
      : kind === "transaction" && !draft.category)
  )
    draft.category = income;
  const chosenAccount = String(
    draft.accountId || state.settings.defaultAccountId || accounts[0]?.value || "",
  );
  const account = (
    label = "Account",
    name = "accountId",
    value: unknown = chosenAccount,
  ) => field(label, name, "select", value, accounts);
  const category = () => {
    const paths = categoryPaths(state),
      drafted = draft.category;
    // A sub-budget can name a category that is not in the list yet.
    if (typeof drafted === "string" && drafted && !paths.includes(drafted))
      paths.push(drafted);
    return field(
      "Category",
      "category",
      "select",
      paths.includes("Shopping") ? "Shopping" : paths[0],
      categoryChoices(paths),
    );
  };
  const date = (label = "Date", name = "date", value = bahrainDate()) =>
    field(label, name, "date", value);
  let title = "",
    fields: FormField[] = [],
    values: Record<string, unknown> = {},
    note = "";
  if (
    ["transaction", "transfer", "recurring", "record", "repayment"].includes(
      kind,
    ) &&
    accounts.length < (kind === "transfer" ? 2 : 1)
  )
    throw new NeedsAccount(
      kind === "transfer"
        ? "Add at least two accounts before recording a transfer."
        : "Add an account before recording payments.",
    );
  if (kind === "transaction") {
    // An archived project takes no copies.
    if (!state.projects.some((p) => p.id === draft.projectId && !p.archived))
      delete draft.projectId;
    // Points that were worked out follow the amount of the copy.
    if (draft.rewardPoints === earnedPoints(state, draft))
      delete draft.rewardPoints;
    const project = field(
      "Project (optional)",
      "projectId",
      "select",
      id || "",
      projectChoices(state),
    );
    const salaryMonth = when(
      "type",
      ["income"],
      field("Salary month (optional)", "salaryMonth", "month", ""),
    );
    title = draft.salaryMonth && !draft.name ? "Record income" : "Add transaction";
    fields = [
      field("Type", "type", "select", "expense", [
        "expense",
        "income",
        "adjustment",
      ]),
      amount("Amount (BHD)", "amount"),
      category(),
      field("Description", "name"),
      account(),
      date(),
      // Whoever came from a salary month sees which one it is.
      ...(draft.salaryMonth ? [salaryMonth] : []),
      id ? project : extra(project),
      ...[
        field("Time (optional)", "time"),
        field("Tags (separated by commas, optional)", "labels"),
        field("Note (optional)", "note"),
        ...(draft.salaryMonth ? [] : [salaryMonth]),
        ...contactFields(state),
      ].map(extra),
    ];
    note = "Leave the description empty to use the category's name.";
  } else if (kind === "transfer") {
    // What arrived belongs to the transfer that was copied.
    delete draft.received;
    title = "Record transfer";
    fields = [
      account("From account"),
      account(
        "To account",
        "toAccountId",
        // The check above guarantees two accounts.
        must(
          accounts.find((a) => a.value !== chosenAccount),
          "account",
        ).value,
      ),
      amount("Amount (BHD)", "amount"),
      date(),
      ...(hasExchange(state)
        ? [extra(amount("Received amount (optional)", "received"))]
        : []),
      extra(field("Description", "name", "text", say("Account transfer"))),
    ];
    note =
      "Record a transfer you have already made. This updates both account balances and stays out of income, spending and budgets. FinancialAdvisor does not move real money.";
  } else if (kind === "account") {
    title = "Add account";
    fields = fitAccountType([
      field("Account name", "name"),
      field("Account type", "type", "select", "Current account", [
        "Current account",
        "Savings",
        "Investment",
        "Cash",
        "Credit card",
        "Fixed deposit",
        "Loan",
        "Money lent",
      ]),
      amount("Current balance (negative for debt)", "balance", "0"),
      field("Account currency", "currency", "select", "BHD", currencyCodes),
      amount("Credit limit (optional)", "limit", 0),
      amount("Original loan amount (optional)", "loanOriginal", 0),
      amount("Monthly loan installment (optional)", "installment", 0),
      amount("APR (%) (optional)", "apr", 0),
      amount("Cost basis (optional)", "cost", 0),
      date("Start date (optional)", "startDate", ""),
      date("Maturity date (optional)", "maturity", ""),
      ...[
        amount("Tenure in months (optional)", "tenure", 0),
        field("Last four digits (optional)", "last4"),
        ...accountAppearanceFields(),
      ].map(extra),
    ]);
    note =
      "Balances are tracked manually in the selected account currency. Never enter bank credentials.";
  } else if (kind === "budget") {
    const budget = state.budgets.find((b) => b.id === id);
    title = budget ? "Change limit" : "Set a budget";
    if (budget)
      values = { ...budget, period: budget.period || "Monthly", currency: budget.currency || "BHD" };
    fields = [
      {
        ...category(),
        options: categoryChoices(
          categoryPaths(state).filter((c) => c !== "Income"),
        ),
      },
      field("Budget period", "period", "select", "Monthly", ["Monthly", "Yearly"]),
      amount("Spending limit (BHD)", "limit"),
    ];
    note =
      "A budget starts again each month, or each year. Saving a category that has a budget changes its limit.";
  } else if (kind === "goal") {
    title = "New goal";
    fields = [
      field("Goal name", "name"),
      amount("Target amount (BHD)", "target"),
      amount("Already saved (BHD)", "saved", "0"),
    ];
  } else if (kind === "fund") {
    const goal = state.goals.find((g) => g.id === id);
    if (!goal) throw Error("This goal no longer exists.");
    title = say("Progress: {name}", { name: goal.name });
    values.currency = goal.currency;
    fields = [amount("Total saved so far (BHD)", "saved", goal.saved)];
    note = "This updates your goal tracker only; no money is moved.";
  } else if (kind === "recurring") {
    const row = state.recurring.find((r) => r.id === id);
    title = row ? "Edit schedule" : "New schedule";
    fields = [
      field("Schedule name", "name"),
      field("Type", "type", "select", "expense", [
        "expense",
        "income",
        "transfer",
      ]),
      amount("Amount (BHD)", "amount"),
      when("type", ["expense"], category()),
      account(),
      when(
        "type",
        ["transfer"],
        field("Transfer destination (optional)", "toAccountId", "select", "", [
          { value: "", label: "None" },
          ...accounts,
        ]),
      ),
      when(
        "type",
        ["income"],
        field("Salary schedule", "isSalary", "select", "no", ["no", "yes"]),
      ),
      field(
        "Repeats",
        "frequency",
        "select",
        "monthly",
        Object.entries(frequencies).map(([value, label]) => ({ value, label })),
      ),
      date("Next due date", "nextDue"),
    ];
    if (row) {
      const { currency: _currency, ...kept } = row;
      values = { ...kept, isSalary: row.isSalary ? "yes" : "no" };
    }
    note =
      "Schedules are reminders. Record each payment after it happens; future payments do not change your balance.";
  } else if (kind === "record" || kind === "repayment") {
    // A record is a schedule occurrence; a repayment pays a debt.
    const schedule =
        kind === "record"
          ? state.recurring.find((r) => r.id === id)
          : undefined,
      debt =
        kind === "record" ? undefined : state.debts.find((r) => r.id === id),
      row = schedule || debt;
    if (!row) throw Error("This schedule no longer exists.");
    title = schedule
      ? `Record ${schedule.type === "income" ? "income" : "payment"}`
      : "Record repayment";
    // Debts have no account of their own.
    const from = String(draft.accountId || schedule?.accountId || chosenAccount),
      due = schedule ? scheduledAmount(state, schedule) : debt ? repaymentDue(debt) : 0,
      owedIn = schedule ? accountCurrency(state, schedule.accountId) : debt?.currency || "BHD",
      suggested = perAccount(state, due, owedIn);
    if (schedule?.loanInstallment && !due) throw Error(loanRepaid);
    // Income and what someone pays back come in.
    const arrives = schedule ? schedule.type === "income" : debt?.direction === "lent";
    fields = [
      account(arrives ? "Receive into account" : "Pay from account", "accountId", from),
      {
        ...amount(
          schedule ? "Actual amount (BHD)" : "Total payment (BHD)",
          "amount",
          suggested[from] ?? "",
        ),
        perAccount: suggested,
      },
      date(arrives ? "Date received" : "Payment date"),
    ];
    if (debt)
      fields.push({
        ...amount("Principal portion (BHD)", "principal", due),
        share: {
          most: debt.balance,
          rate: Object.fromEntries(
            state.accounts.map((a) => [a.id, rateBetween(state, accountCurrency(state, a.id), owedIn)]),
          ),
        },
        // The debt goes down in its own currency, whichever account pays.
        currency: debt.currency || "BHD",
      });
    if (schedule?.type === "transfer" && hasExchange(state)) {
      const received = amount(
        "Received amount (optional)",
        "received",
        schedule.received || "",
      );
      fields.push(schedule.received ? received : extra(received));
    }
    if (schedule?.type === "income") {
      const month = field(
        "Salary month (optional)",
        "salaryMonth",
        "month",
        schedule.isSalary ? cycleKey(state, schedule.nextDue) : "",
      );
      fields.push(schedule.isSalary ? month : extra(month));
    }
    values = { scheduledFor: row.nextDue };
    note = arrives
      ? "Only record money that has already arrived. This creates a transaction and advances the next due date."
      : "Only record a payment that has already happened. This creates a transaction and advances the next due date.";
  } else if (kind === "debt") {
    title = "Add debt";
    fields = [
      field("Debt name", "name"),
      field("Debt direction", "direction", "select", "borrowed", [
        { value: "borrowed", label: "Money borrowed" },
        { value: "lent", label: "Money lent" },
      ]),
      amount("Outstanding principal (BHD)", "balance"),
      amount("Planned monthly payment (BHD)", "installment"),
      date("Next due date", "nextDue"),
      extra(field("Lender (optional)", "lender")),
      extra(
        field("Debt currency", "currency", "select", "BHD", currencyCodes),
      ),
    ];
    note =
      "Tracking a debt does not change an account balance. Record repayments to update both your account and outstanding principal.";
  } else if (kind === "project") {
    const row = state.projects.find((p) => p.id === id);
    title = row ? "Edit project" : "New project";
    fields = [
      field("Project name", "name"),
      amount("Project budget (BHD)", "budget"),
      ...[
        date("Target date (optional)", "targetDate", ""),
        field("Notes (optional)", "notes"),
        // A saved project keeps its currency.
        ...(row
          ? []
          : [
              field(
                "Project currency",
                "currency",
                "select",
                "BHD",
                currencyCodes,
              ),
            ]),
        date("Start date (optional)", "startDate", row ? "" : bahrainDate()),
      ].map(extra),
    ];
    if (row) values = { ...row };
  } else throw Error("Choose an entry type.");
  // An entry is in the currency of its account, also when it copies one from another account.
  if (!fields.some((f) => f.name === "currency")) delete draft.currency;
  return limited({
    kind,
    accounts: state.accounts.map((a) => ({ id: a.id, currency: a.currency })),
    reportingCurrency: state.settings.base,
    income,
    id,
    title,
    fields,
    note,
    values: {
      ...Object.fromEntries(fields.map((f) => [f.name, String(f.value)])),
      ...values,
      ...draft,
    },
  });
}
