import type { IconName } from "./kit/iconNames.ts";
/** Every page of a workspace, by the last part of its address, with the one name it has everywhere. */
export type PageId = Extract<
  IconName,
  | "overview" | "transactions" | "calendar" | "insights"
  | "bills" | "salary" | "subscriptions" | "installments" | "debts"
  | "budgets" | "advanced-budgets" | "goals" | "forecast"
  | "accounts" | "shared-accounts" | "currency"
  | "capture" | "receipts" | "templates"
  | "categories" | "tags" | "contacts"
  | "projects" | "warranties"
  | "data" | "settings"
>;
/** Each page has an icon of the same name. */
export const pageNames: Record<PageId, string> = {
  overview: "Overview",
  transactions: "Transactions",
  calendar: "Calendar",
  insights: "Insights",
  bills: "Bills & salary",
  salary: "Salary",
  subscriptions: "Subscriptions",
  installments: "Installments",
  debts: "Debts & loans",
  budgets: "Budgets",
  "advanced-budgets": "Cycle budgets",
  goals: "Goals",
  forecast: "Commitment forecast",
  accounts: "Accounts",
  "shared-accounts": "Shared accounts",
  currency: "Currency tools",
  capture: "Capture & assistant",
  receipts: "Receipt scanner",
  templates: "Templates",
  categories: "Categories",
  tags: "Tags",
  contacts: "Payees & payers",
  projects: "Projects",
  warranties: "Warranties",
  data: "Import & restore",
  settings: "Settings",
};
/** The pages a phone keeps at the bottom of the screen. */
export const tabs: PageId[] = ["overview", "transactions", "calendar", "insights"];
export const groups: { title: string; pages: PageId[] }[] = [
  { title: "Bills and income", pages: ["bills", "salary", "subscriptions", "installments", "debts"] },
  { title: "Plan", pages: ["budgets", "advanced-budgets", "goals", "forecast"] },
  { title: "Money", pages: ["accounts", "shared-accounts", "currency"] },
  { title: "Add quickly", pages: ["capture", "receipts", "templates"] },
  { title: "Organize", pages: ["categories", "tags", "contacts"] },
  { title: "Projects and belongings", pages: ["projects", "warranties"] },
  { title: "App", pages: ["data", "settings"] },
];
export const isPage = (id: string | undefined): id is PageId =>
  id !== undefined && Object.hasOwn(pageNames, id);
type PageForm = { label: string; form: string; draft?: Record<string, unknown> };
/** What a page's main button says, and the form it opens. */
export const pageActions: Partial<Record<PageId, PageForm>> = {
  overview: { label: "Add transaction", form: "transaction" },
  transactions: { label: "Add transaction", form: "transaction" },
  calendar: { label: "New schedule", form: "recurring" },
  bills: { label: "New schedule", form: "recurring" },
  salary: {
    label: "Plan salary",
    form: "recurring",
    draft: { type: "income", isSalary: "yes", category: "Income" },
  },
  subscriptions: { label: "New subscription", form: "subscription" },
  installments: { label: "New installment", form: "installment" },
  debts: { label: "Add debt", form: "debt" },
  budgets: { label: "Set a budget", form: "budget" },
  "advanced-budgets": { label: "New cycle budget", form: "cycleBudget" },
  goals: { label: "New goal", form: "goal" },
  forecast: { label: "Plan a bill", form: "recurring" },
  accounts: { label: "Add account", form: "account" },
  categories: { label: "New category", form: "category" },
  tags: { label: "New tag", form: "tag" },
  contacts: { label: "New payee or payer", form: "payee" },
  projects: { label: "New project", form: "project" },
  warranties: { label: "New warranty", form: "warranty" },
};
/** The pages that show one month at a time. */
export const monthly: PageId[] = [
  "overview",
  "transactions",
  "budgets",
  "salary",
  "calendar",
  "insights",
];
