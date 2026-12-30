import { asTyped, categoryChoices, say } from "../sentences.ts";
import { accountColors, accountIcons } from "../domain/organizing.ts";
import { commitmentStats, paymentDraft, shownFirstDue } from "../domain/commitments.ts";
import { categoryPaths } from "../domain/categories.ts";
import { accountCurrency, convert } from "../domain/model.ts";
import { bahrainDate } from "../locale.ts";
import { field as read, must } from "../guards.ts";
import { fullDate } from "./plans.ts";
import { accountNames } from "./accountNames.ts";
import type { Account, CurrencyCode, Workspace } from "../domain/types.ts";
/** A choice in a select field: a plain value, or a value with its own label. */
export type FieldOption = string | { value: string; label: string };
/** One input in an entry form. */
export type FormField = {
  label: string;
  name: string;
  value: unknown;
  type: string;
  options?: readonly FieldOption[];
  /** Most people skip it, so the form keeps it under "More details". */
  extra?: true;
  /** Shown only while another field of the form has one of these values. */
  when?: { name: string; is: readonly string[] };
  /** The currency of this amount. Without it, "BHD" in the label stands for the chosen account's. */
  currency?: string;
  /** How many characters of a text are kept. */
  max?: number;
  /** The amount to suggest for each account, by its id, in the currency of that account. */
  perAccount?: Readonly<Record<string, number>>;
  /**
   * For the part of the amount that pays something off: at most how much, and what one unit of each
   * account's currency is worth in the currency of this field.
   */
  share?: { most: number; rate: Readonly<Record<string, number>> };
};
/** Everything the entry modal needs to show and submit a form. */
export type FormSpec = {
  kind: string;
  id?: string | null;
  title: string;
  fields: FormField[];
  note: string;
  values: Record<string, unknown>;
  submitLabel?: string;
  /** The category that income goes to. */
  income?: string;
  /** Why this form is on screen, when it is not the one that was asked for. */
  why?: string;
  accounts?: Pick<Account, "id" | "currency">[];
  reportingCurrency?: string;
};
/** The form needs an account that is not there yet, so the app asks for that first. */
export class NeedsAccount extends Error {}
/** Extra values a screen passes when opening a form. */
export type FormContext = Record<string, unknown> & {
  draft?: Record<string, unknown>;
};
const f = (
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
const select = (
  label: string,
  name: string,
  options: readonly FieldOption[],
  value?: unknown,
) => {
  const first = options[0];
  return f(
    label,
    name,
    value ?? ((typeof first === "string" ? first : first?.value) || ""),
    "select",
    options,
  );
};
/** What a screen reader calls each color and icon, as only their looks are on screen. */
const colorNames: Record<(typeof accountColors)[number], string> = {
  "#214b39": "Green",
  "#23566d": "Blue",
  "#694568": "Purple",
  "#9b563b": "Orange",
  "#54613a": "Olive",
  "#514c83": "Indigo",
};
const iconLabels: Record<(typeof accountIcons)[number], string> = {
  "▣": "Automatic",
  "▰": "Card",
  "◆": "Bank",
  "◈": "Growth",
  "●": "Banknotes",
  "♧": "Savings",
  "⌂": "House",
  "✦": "Star",
};
export const colorChoices = accountColors.map((value) => ({ value, label: colorNames[value] })),
  iconChoices = accountIcons.map((value) => ({ value, label: iconLabels[value] }));
export const extra = (field: FormField): FormField => ({ ...field, extra: true });
export const when = (
  name: string,
  is: readonly string[],
  field: FormField,
): FormField => ({ ...field, when: { name, is } });
/** What an amount comes to in the currency of each account. */
export const perAccount = (
  s: Workspace,
  amount: number,
  currency: string,
): Record<string, number> =>
  Object.fromEntries(
    s.accounts.map((a) => [
      a.id,
      convert(s, amount, currency, accountCurrency(s, a.id)),
    ]),
  );
const terms = ["Fixed deposit", "Loan", "Money lent"],
  neededBy: Record<string, readonly string[]> = {
    limit: ["Credit card"],
    loanOriginal: ["Loan"],
    installment: ["Loan"],
    apr: ["Savings", "Credit card", ...terms],
    cost: ["Investment"],
    startDate: terms,
    maturity: terms,
    tenure: terms,
  };
/**
 * Shows the details of a loan, a card, a deposit or an investment only for accounts of that type.
 * One that an account has stored anyway stays in reach, under "More details".
 */
export function fitAccountType(
  fields: readonly FormField[],
  stored?: Account,
): FormField[] {
  return fields.map((field) => {
    const types = neededBy[field.name];
    if (!types) return field;
    return stored && !types.includes(stored.type) && read(stored, field.name)
      ? extra(field)
      : when("type", types, field);
  });
}
export function accountAppearanceFields(): FormField[] {
  return [
    { ...select("Account color", "color", colorChoices), type: "color" },
    { ...select("Account icon", "icon", iconChoices), type: "icon" },
    select("Include in total balance", "includeInTotal", ["yes", "no"], "yes"),
    n("Reward points per currency unit (optional)", "rewardRate", 0),
  ];
}
export function contactFields(s: Workspace): FormField[] {
  return [
    select(
      "Payee / payer (optional)",
      "payeeId",
      [
        { value: "", label: "None" },
        ...s.payees.map((p) => ({ value: p.id, label: asTyped(p.name) })),
      ],
      "",
    ),
    f("Location (optional)", "location"),
    n("Reward points (blank uses account rate)", "rewardPoints", ""),
    f("Receipt attachment (optional)", "receipt", "", "file"),
  ];
}
export function enhancementForm(
  kind: string,
  id: string | null | undefined,
  s: Workspace,
  context: FormContext = {},
): FormSpec | null {
  let fields: FormField[] = [],
    title = "",
    values: object = {},
    note = "";
  const submitLabel = "Save";
  const named = accountNames(s.accounts, true),
    accounts = s.accounts.map((a) => ({ value: a.id, label: named(a) }));
  if (["payee", "tag"].includes(kind)) {
    const row =
      kind === "payee"
        ? s.payees.find((p) => p.id === id)
        : s.tags.find((p) => p.id === id);
    title =
      kind === "payee"
        ? row
          ? "Edit contact"
          : "New payee or payer"
        : // One that only stands on a transaction so far is no new one either.
          row || context.name
          ? "Edit tag"
          : "New tag";
    fields =
      kind === "payee"
        ? [
            f("Contact name", "name"),
            select(
              "Contact role",
              "role",
              [
                { value: "payee", label: "Payee — payments to" },
                { value: "payer", label: "Payer — income from" },
                { value: "both", label: "Both" },
              ],
              "both",
            ),
            extra(f("Contact note (optional)", "note")),
          ]
        : [
            f("Tag name", "name"),
            { ...select("Tag color", "color", colorChoices), type: "color" },
          ];
    if (row) values = { ...row };
    else if (kind === "tag" && context.name) values = { was: context.name };
    if (kind === "tag" && (row || context.name))
      note =
        "Renaming a tag updates its linked transactions and templates without changing any amounts.";
  } else if (kind === "defaultAccount") {
    title = "Default account";
    fields = [
      select(
        "Default entry account",
        "accountId",
        [{ value: "", label: "First available account" }, ...accounts],
        s.settings.defaultAccountId || "",
      ),
    ];
  } else if (kind === "datePreferences") {
    title = "Date display";
    fields = [
      select(
        "Date format",
        "dateFormat",
        [
          { value: "dmy", label: "Day / month / year" },
          { value: "mdy", label: "Month / day / year" },
          { value: "ymd", label: "Year / month / day" },
        ],
        s.settings.dateFormat || "dmy",
      ),
    ];
  } else if (kind === "subscription" || kind === "installment") {
    if (!accounts.length) throw new NeedsAccount("Add a payment account first.");
    const row =
      kind === "subscription"
        ? s.subscriptions.find((p) => p.id === id)
        : s.installments.find((p) => p.id === id);
    const interval = n("Repeat every (3 = every third time)", "interval", 1);
    title =
      kind === "subscription"
        ? row
          ? "Edit subscription"
          : "New subscription"
        : row
          ? "Edit installment"
          : "New installment";
    fields = [
      f(
        kind === "subscription" ? "Subscription name" : "Installment plan name",
        "name",
      ),
      ...(kind === "subscription"
        ? [n("Payment amount", "amount")]
        : [
            n("Total purchase amount", "total"),
            n("Number of installments", "count", 12),
          ]),
      select(
        "Category",
        "category",
        categoryChoices(categoryPaths(s)),
        categoryPaths(s).includes("Utilities") ? "Utilities" : "Other",
      ),
      select(
        "Payment account",
        "accountId",
        accounts,
        // The check above guarantees at least one account.
        s.settings.defaultAccountId || must(accounts[0], "account").value,
      ),
      f("First due date", "firstDue", bahrainDate(), "date"),
      select(
        "Repeats",
        "frequency",
        ["monthly", "yearly", "weekly", "daily"],
        "monthly",
      ),
      // A plan for every three months would look monthly without it.
      row && row.interval !== 1 ? interval : extra(interval),
      ...[
        f("Provider / merchant (optional)", "provider"),
        select(
          "Payee (optional)",
          "payeeId",
          [
            { value: "", label: "None" },
            ...s.payees.map((p) => ({ value: p.id, label: asTyped(p.name) })),
          ],
          "",
        ),
        ...(kind === "subscription"
          ? [
              f("Trial end date (optional)", "trialEnds", "", "date"),
              f("Provider website (HTTPS, optional)", "website"),
            ]
          : []),
        f("Plan note (optional)", "note"),
      ].map(extra),
    ];
    if (row) values = { ...row, firstDue: shownFirstDue(row) };
    note =
      kind === "installment"
        ? "The total is divided into exact installments, with any rounding in the last payment. Creating this tracker does not create debt or spend money."
        : "Track renewals and trials. No payment is posted until you confirm it. The frequency and interval support plans such as every 3 or 6 months.";
  } else if (kind === "subscriptionPayment" || kind === "installmentPayment") {
    const isInstallment = kind === "installmentPayment",
      plan = isInstallment
        ? s.installments.find((p) => p.id === id)
        : s.subscriptions.find((p) => p.id === id);
    if (!plan) throw Error("This plan no longer exists.");
    const stats = commitmentStats(
      s,
      plan,
      isInstallment ? "installment" : "subscription",
    );
    if (stats.complete) throw Error("All installments are already paid.");
    title = "Record payment";
    const draft = paymentDraft(
      s,
      plan,
      isInstallment ? "installment" : "subscription",
    );
    values = draft;
    fields = [
      select(
        "How to record payment",
        "method",
        [
          { value: "transaction", label: "Create an expense transaction" },
          { value: "manual", label: "Mark paid only — no transaction" },
        ],
        "transaction",
      ),
      // A payment that is only marked takes nothing from an account.
      ...[
        select("Pay from account", "accountId", accounts, plan.accountId),
        {
          ...n("Actual cash amount", "amount", draft.amount),
          perAccount: perAccount(s, stats.amount, plan.currency),
        },
      ].map((field) => when("method", ["transaction"], field)),
      f("Payment date", "date", bahrainDate(), "date"),
      extra(
        when(
          "method",
          ["transaction"],
          f("Payment note (optional)", "note"),
        ),
      ),
    ];
    note = say(
      "Payment {number}, due {date}. Choose Mark paid only for a payment that is already recorded somewhere else: it changes no balance and adds no expense.",
      { number: stats.number, date: fullDate(stats.due) },
    );
  } else return null;
  return {
    kind,
    id,
    title,
    fields,
    submitLabel,
    note,
    accounts: s.accounts,
    reportingCurrency: s.settings.base,
    values: {
      ...Object.fromEntries(
        fields.map((field) => [field.name, String(field.value ?? "")]),
      ),
      ...values,
      ...context,
    },
  };
}
