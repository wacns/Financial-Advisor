import {
  enhancementForm,
  accountAppearanceFields,
  contactFields,
  extra,
  fitAccountType,
  when,
} from "./enhancementForms.ts";
import type {
  FieldOption,
  FormContext,
  FormField,
  FormSpec,
} from "./enhancementForms.ts";
import { accountCurrency, convert, currencyCodes } from "../domain/model.ts";
import { categoryPaths } from "../domain/commands.ts";
import { evenWeeks, freeCycleKey } from "../domain/cycles.ts";
import { earnedPoints } from "../domain/ledger.ts";
import { bahrainDate, formatMoney, toFils } from "../locale.ts";
import {
  asTyped,
  categoryChoices,
  categoryName,
  listed,
  say,
  unmarked,
} from "../sentences.ts";
import { must } from "../guards.ts";
import type { Transaction, Workspace } from "../domain/types.ts";
export const f = (
  label: string,
  name: string,
  value: unknown = "",
  type = "text",
  options?: readonly FieldOption[],
): FormField => ({
  label,
  name,
  value,
  type,
  options,
});
const n = (label: string, name: string, value: unknown = "") =>
  f(label, name, value, "number");
const d = (label: string, name: string, value: unknown = bahrainDate()) =>
  f(label, name, value, "date");
const firstValue = (options: readonly FieldOption[]) => {
  const first = options[0];
  return typeof first === "string" ? first : first?.value || "";
};
const select = (
  label: string,
  name: string,
  options: readonly FieldOption[],
  value: unknown = firstValue(options),
) => f(label, name, value, "select", options);
/** The projects a transaction can go to: the active ones, and the one it is in already. */
export const projectChoices = (s: Workspace, own?: string): FieldOption[] => [
  { value: "", label: "No project" },
  ...s.projects
    .filter((p) => !p.archived || p.id === own)
    .map((p) => ({ value: p.id, label: asTyped(p.name) })),
];
/** Whether two accounts can need an amount received that differs from the amount sent. */
export const hasExchange = (s: Workspace) =>
  new Set(s.accounts.map((a) => a.currency)).size > 1;
/** What the edit form shows of a transaction. Amounts the app worked out stay empty, so they follow a change. */
function editValues(s: Workspace, t: Transaction): Record<string, unknown> {
  const arrives =
    t.type === "transfer" &&
    convert(
      s,
      t.amount,
      accountCurrency(s, t.accountId),
      accountCurrency(s, t.toAccountId),
    );
  return {
    ...t,
    labels: (t.labels || []).join(", "),
    received: t.received === arrives ? "" : (t.received ?? ""),
    rewardPoints:
      t.rewardPoints === earnedPoints(s, t) ? "" : (t.rewardPoints ?? ""),
  };
}
export function featureForm(
  kind: string,
  id: string | null | undefined,
  s: Workspace,
  context: FormContext = {},
): FormSpec | null {
  const enhanced = enhancementForm(kind, id, s, context);
  if (enhanced) return enhanced;
  const accountOptions = s.accounts.map((a) => ({
      value: a.id,
      label: `${a.name} · ${a.currency || "BHD"}`,
    })),
    categoryOptions = categoryPaths(s),
    project = s.projects.find((p) => p.id === context.projectId);
  // A form for a project item fails clearly when its project is gone, where it used to crash.
  const projectFor = () => must(project, "project");
  let fields: FormField[] = [],
    title = "",
    note = "",
    values: object | undefined = {};
  const account = () => select("Account", "accountId", accountOptions),
    category = () =>
      select("Category", "category", categoryChoices(categoryOptions));
  // Categories typed into a text box, by the names the lists show.
  const typedCategories = (paths: readonly string[]) =>
    unmarked(listed(paths.map(categoryName)));
  if (kind.startsWith("delete") || kind === "projectDeleteItem") {
    const t =
      kind === "deleteTransaction"
        ? s.transactions.find((t) => t.id === id)
        : undefined;
    return {
      kind,
      id,
      title: "Confirm deletion",
      fields: [],
      submitLabel: "Delete",
      note:
        kind === "deleteTransaction"
          ? t?.commitmentId
            ? "This reverses the expense from the account balance and reopens the linked installment or subscription payment."
            : t?.debtId
              ? "This reverses the repayment from the account balance and the debt. If it is the latest one, its month becomes due again."
              : "This reverses the transaction from account balances. Bill and salary schedule due dates remain unchanged."
          : "Delete this record? Linked records may prevent deletion. This action is saved only when you press Delete.",
      values: { ...context },
    };
  } else if (kind === "editAccount") {
    const a = s.accounts.find((a) => a.id === id);
    title = "Edit account";
    fields = fitAccountType(
      [
        f("Account name", "name"),
        select("Account type", "type", [
          "Current account",
          "Savings",
          "Investment",
          "Cash",
          "Credit card",
          "Fixed deposit",
          "Loan",
          "Money lent",
        ]),
        n("Final signed balance", "balance"),
        select("Account currency", "currency", currencyCodes),
        n("Credit limit", "limit", 0),
        n("Original loan amount (optional)", "loanOriginal", 0),
        n("Monthly loan installment (optional)", "installment", 0),
        n("APR (%)", "apr", 0),
        n("Investment cost basis", "cost", 0),
        d("Start date (optional)", "startDate", ""),
        d("Maturity date (optional)", "maturity", ""),
        ...[
          n("Tenure in months (optional)", "tenure", 0),
          f("Last four digits (optional)", "last4"),
          ...accountAppearanceFields(),
        ].map(extra),
      ],
      a,
    );
    values = { ...a, includeInTotal: a?.includeInTotal === false ? "no" : "yes" };
    note =
      "Changing the balance creates one visible adjustment. Currency cannot change after transactions exist.";
  } else if (kind === "loanInstallment") {
    const loan = must(
        s.accounts.find((a) => a.id === context.loanId),
        "loan account",
      ),
      r = s.recurring.find(
        (r) => r.loanInstallment && r.toAccountId === loan.id,
      );
    title = "Schedule loan installment";
    fields = [
      select(
        "Pay from account",
        "accountId",
        accountOptions.filter(
          (a) =>
            a.value !== loan.id &&
            must(
              s.accounts.find((x) => x.id === a.value),
              "account",
            ).currency === loan.currency,
        ),
      ),
      n("Principal transfer amount", "amount", loan.installment || ""),
      n("Interest and fees (separate expense)", "interest", 0),
      d("Next due date", "nextDue"),
    ];
    values = r || {};
    note =
      "Recording pays principal into the loan account and records interest as a separate expense. No real money is sent.";
  } else if (kind === "reconcile") {
    title = "Reconcile account";
    fields = [
      n(
        "Final signed account balance",
        "balance",
        must(
          s.accounts.find((a) => a.id === id),
          "account",
        ).balance,
      ),
      d("Adjustment date", "date"),
    ];
    note =
      "The difference is recorded once as an adjustment. A negative value represents debt.";
  } else if (kind === "editTransaction") {
    const t = must(
      s.transactions.find((t) => t.id === id),
      "transaction",
    );
    const own = t.projectId || "";
    title = "Edit transaction";
    fields = [
      select("Type", "type", ["expense", "income", "transfer", "adjustment"]),
      n("Amount", "amount"),
      when("type", ["expense", "income", "adjustment"], category()),
      f("Description", "name"),
      account(),
      when(
        "type",
        ["transfer"],
        select("To account", "toAccountId", [
          { value: "", label: "None" },
          ...accountOptions,
        ]),
      ),
      ...(hasExchange(s)
        ? [when("type", ["transfer"], n("Received amount (optional)", "received"))]
        : []),
      d("Date", "date"),
      ...[
        select("Project (optional)", "projectId", projectChoices(s, own), own),
        f("Time (optional)", "time"),
        f("Tags (separated by commas, optional)", "labels"),
        f("Note (optional)", "note"),
        ...contactFields(s),
      ].map(extra),
    ];
    values = editValues(s, t);
    note =
      "Your balances are updated to match. For a transfer between currencies, enter the amount that arrived.";
  } else if (kind === "template") {
    title = "Save transaction template";
    fields = [
      f(
        "Template name",
        "name",
        s.transactions.find((t) => t.id === context.transactionId)?.name || "",
      ),
    ];
  } else if (kind === "editTemplate") {
    const template = must(s.templates.find((t) => t.id === id), "template"),
      { type, amount } = template.record;
    title = "Edit template";
    fields = [
      f("Template name", "name"),
      ...(type === "income" || type === "expense" ? [n("Amount", "amount", 0.001)] : []),
    ];
    values = { name: template.name, amount };
  } else if (kind === "editGoal") {
    title = "Edit goal";
    fields = [
      f("Goal name", "name"),
      n("Target amount", "target"),
      n("Already saved", "saved"),
    ];
    values = s.goals.find((g) => g.id === id);
  } else if (kind === "editDebt") {
    title = "Edit debt";
    fields = [
      f("Debt name", "name"),
      n("Planned monthly payment", "installment"),
      d("Next due date", "nextDue"),
      extra(f("Person or lender (optional)", "lender")),
    ];
    values = s.debts.find((g) => g.id === id);
  } else if (kind === "reminderPreferences") {
    const r = s.settings.reminders || {
      hour: 9,
      frequency: "daily",
      expenses: true,
      salary: false,
      advice: false,
    };
    title = "Reminder preferences";
    fields = [
      n("Reminder hour in Bahrain (0–23)", "hour", r.hour),
      select(
        "Reminder frequency",
        "frequency",
        ["daily", "weekly"],
        r.frequency,
      ),
      ...(["expenses", "salary", "advice"] as const).map((key) =>
        select(
          {
            expenses: "Payment reminders",
            salary: "Salary reminders",
            advice: "Educational check-ins",
          }[key],
          key,
          ["yes", "no"],
          r[key] ? "yes" : "no",
        ),
      ),
    ];
    note =
      "Choose what reminders to receive. Delivery also requires notification permission on your installed mobile app.";
  } else if (kind === "preferences") {
    title = "Workspace preferences";
    fields = [
      select(
        "Language",
        "language",
        [
          { value: "en", label: "English" },
          { value: "ar", label: "العربية" },
        ],
        s.settings.language,
      ),
      select("Theme", "theme", ["light", "dark", "system"], s.settings.theme),
      select("Reporting currency", "base", currencyCodes, s.settings.base),
      n(
        "Reporting cycle starts on day",
        "cycleStartDay",
        s.settings.cycleStartDay,
      ),
      select(
        "Animations",
        "motion",
        ["yes", "no"],
        s.settings.motion ? "yes" : "no",
      ),
    ];
    note =
      "Account currencies and historical amounts stay unchanged. Reports use your saved manual exchange rates.";
  } else if (kind === "rates") {
    title = "Manual exchange rates";
    fields = currencyCodes
      .filter((c) => c !== "BHD")
      .map((code) => n(`BHD per 1 ${code}`, code, s.settings.rates[code]));
    note =
      "Illustrative defaults are not live quotes. Enter your own rates; changing rates changes converted reports, never account balances.";
  } else if (kind === "category") {
    title = id ? "Rename category" : "New category";
    fields = [
      f(
        "Category name",
        "name",
        (id?.includes(" / ")
          ? id.split(" / ").at(-1)
          : unmarked(categoryName(id ?? ""))) || "",
      ),
      select(
        "Parent category (optional)",
        "parent",
        [
          { value: "", label: "No parent" },
          ...categoryOptions
            .filter((c) => !c.includes(" / ") && c !== id)
            .map((c) => ({ value: c, label: categoryName(c) })),
        ],
        id?.includes(" / ") ? id.split(" / ")[0] : "",
      ),
    ];
    note =
      "Renaming updates linked transactions, plans, templates and budget rules. Only unused categories can be deleted.";
    fields.push(
      ...accountAppearanceFields()
        .slice(0, 2)
        .map((field) =>
          extra({
            ...field,
            label: field.label.replace("Account", "Category"),
          }),
        ),
    );
    values = {
      ...values,
      ...(s.settings.categoryStyles || []).find((style) => style.path === id),
    };
  } else if (kind === "cycleBudget" || kind === "subBudget") {
    const parent = s.cycleBudgets.find((b) => b.id === context.parentId),
      b =
        kind === "cycleBudget"
          ? s.cycleBudgets.find((b) => b.id === id)
          : parent?.children.find((c) => c.id === id);
    title = kind === "cycleBudget" ? "Cycle budget" : "Category sub-budget";
    fields = [
      f("Budget name", "name"),
      // A saved budget keeps its month and its currency.
      ...(kind === "cycleBudget" && !b
        ? [
            f("Cycle month", "key", freeCycleKey(s), "month"),
            select(
              "Budget currency",
              "currency",
              currencyCodes,
              s.settings.base,
            ),
          ]
        : []),
      n("Total limit", "limit"),
      ...(kind === "subBudget"
        ? [n("Of this, on the credit card (optional)", "cardLimit")]
        : []),
      // A sub-budget is about its categories; a main budget usually covers them all.
      ...[
        select("Category mode", "categoryMode", ["all", "selected"]),
        f("Included categories (comma separated, optional)", "include"),
      ].map((field) => (kind === "subBudget" ? field : extra(field))),
      ...[
        f("Excluded categories (comma separated, optional)", "exclude"),
        ...Array.from({ length: 4 }, (_, i) =>
          n(`Week ${i + 1} allocation (optional)`, `week${i + 1}`),
        ),
      ].map(extra),
    ];
    if (b)
      values = {
        ...b,
        include: typedCategories(b.include),
        exclude: typedCategories(b.exclude),
        // The page caps a card part that is above a total lowered by an older version.
        ...(b.cardLimit === undefined
          ? {}
          : { cardLimit: Math.min(b.cardLimit, b.limit) }),
        ...Object.fromEntries(
          // An even split stays empty, so it follows the limit when that changes.
          b.weeks.map((value, i) => [`week${i + 1}`, evenWeeks(b) ? "" : value]),
        ),
      };
    note = say(
      "Leave all weekly fields empty to distribute evenly. Week 4 includes the remaining days. Category paths: {paths}. Sub-budgets must fit their parent and cannot overlap categories.",
      { paths: listed(categoryOptions.map(categoryName)) },
    );
  } else if (kind === "personalBudget") {
    const parent = must(
      s.cycleBudgets.find((b) => b.id === context.parentId),
      "cycle budget",
    );
    title = "Personal money";
    fields = [
      f("Person's name", "name"),
      n("Cash amount", "cash"),
      n("Credit card amount", "card"),
    ];
    note = say(
      "{amount} of this budget is free. Choose the person's name as the category when you record their spending. A credit card account uses the card amount; every other account uses the cash amount.",
      {
        amount: formatMoney(
          (toFils(parent.limit) -
            parent.children.reduce((sum, c) => sum + toFils(c.limit), 0)) /
            1000,
          parent.currency,
        ),
      },
    );
  } else if (kind === "copyCycle") {
    title = "Copy budget to another cycle";
    fields = [f("Destination cycle month", "key", freeCycleKey(s), "month")];
  } else if (kind === "salaryLink") {
    title = "Assign salary month";
    fields = [
      f("Salary month", "salaryMonth", bahrainDate().slice(0, 7), "month"),
    ];
    note =
      "This labels recorded income without creating another transaction or changing balances.";
  } else if (kind === "warranty") {
    title = id ? "Edit warranty" : "New warranty";
    fields = [
      f("Item name", "name"),
      d("Purchase date", "purchased"),
      d("Warranty expiry", "expires"),
      f("Receipt image (optional)", "receipt", "", "image"),
      ...[
        category(),
        f("Brand (optional)", "brand"),
        f("Serial number (optional)", "serial"),
        f("Retailer (optional)", "retailer"),
        f("Notes (optional)", "notes"),
      ].map(extra),
    ];
    values = s.warranties.find((w) => w.id === id) || {};
  } else if (kind === "projectReserve") {
    title = "Project contingency";
    fields = [n("Contingency reserve", "reserve", projectFor().reserve)];
  } else if (kind === "projectCategory") {
    title = "Project category allocation";
    fields = [f("Category name", "name"), n("Allocated budget", "budget")];
    values = projectFor().categories.find((c) => c.id === id) || {};
  } else if (kind === "projectContract") {
    title = "Vendor agreement";
    fields = [
      f("Agreement name", "name"),
      select(
        "Project category",
        "categoryId",
        projectFor().categories.map((c) => ({
          value: c.id,
          label: asTyped(c.name),
        })),
      ),
      n("Original contract value", "original"),
      ...[
        f("Vendor (optional)", "vendor"),
        d("Start date (optional)", "startDate", ""),
        d("End date (optional)", "endDate", ""),
        f("Notes (optional)", "notes"),
      ].map(extra),
    ];
    values = projectFor().contracts.find((c) => c.id === id) || {};
  } else if (kind === "projectVariation") {
    title = "Contract variation";
    fields = [
      f("Variation name", "name"),
      n("Change in value (negative for reduction)", "amount"),
      d("Date", "date"),
    ];
  } else if (kind === "projectMilestone") {
    title = "Scheduled project payment";
    fields = [
      f("Milestone name", "name"),
      select(
        "Agreement",
        "contractId",
        projectFor().contracts.map((c) => ({
          value: c.id,
          label: asTyped(c.name),
        })),
      ),
      n("Milestone amount", "amount"),
      d("Due date", "due"),
      extra(
        select("Payment kind", "kind", ["Milestone", "Advance", "Retention"]),
      ),
    ];
    values = projectFor().milestones.find((m) => m.id === id) || {};
  } else if (kind === "projectPayment") {
    const m = must(
      projectFor().milestones.find((m) => m.id === context.milestoneId),
      "milestone",
    );
    title = "Record project payment";
    fields = [
      f("Description", "name", m.name),
      account(),
      n("Amount in payment account currency", "amount"),
      d("Payment date", "date"),
    ];
  } else if (kind === "projectLink") {
    title = "Link existing expense";
    fields = [
      select(
        "Existing expense",
        "transactionId",
        s.transactions
          .filter(
            (t) =>
              t.type === "expense" &&
              (!t.projectId || t.projectId === projectFor().id),
          )
          .map((t) => ({
            value: t.id,
            label: `${t.date} · ${t.name} · ${t.amount}`,
          })),
      ),
      select(
        "Milestone",
        "milestoneId",
        projectFor().milestones.map((m) => ({
          value: m.id,
          label: asTyped(m.name),
        })),
      ),
    ];
  } else if (kind === "projectDocument") {
    title = "Attach project document";
    fields = [
      f("Document name", "name"),
      f("Document file", "file", "", "file"),
      extra(
        select("Agreement (optional)", "contractId", [
          { value: "", label: "None" },
          ...projectFor().contracts.map((c) => ({
            value: c.id,
            label: asTyped(c.name),
          })),
        ]),
      ),
    ];
    note =
      "PDF, text and receipt images up to 1 MB. Documents are included in your private workspace backup.";
  } else return null;
  return {
    kind,
    id,
    title,
    fields,
    note,
    values: {
      ...Object.fromEntries(
        fields.map((field) => [field.name, String(field.value ?? "")]),
      ),
      ...values,
      ...context,
      ...context.draft,
    },
  };
}
