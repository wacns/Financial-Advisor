import { categories } from "../finance.ts";
import type { Workspace } from "./types.ts";
/** Every record and rule that names a category. */
export const categorized = (s: Workspace): { category?: string }[] => [
  ...(s.transactions || []),
  ...(s.recurring || []),
  ...(s.budgets || []),
  ...(s.subscriptions || []),
  ...(s.installments || []),
  ...(s.warranties || []),
  ...(s.templates || []).map((t) => t.record),
];
/** The categories to choose from. One that was renamed or deleted is back while a record names it. */
export function categoryPaths(s: Workspace): string[] {
  const hidden = new Set(s.settings?.hiddenCategories || []),
    used = categorized(s)
      .map((row) => row.category)
      .filter((path): path is string => typeof path === "string" && !!path.trim());
  return [
    ...new Set([
      ...[...categories, ...(s.settings?.categories || [])].filter((path) => !hidden.has(path)),
      ...used,
    ]),
  ];
}
/** The category of income as the workspace says it itself. */
export function namedIncome(s: Workspace): string | undefined {
  const paths = categoryPaths(s),
    renamed = s.settings?.incomeCategory;
  if (renamed && paths.includes(renamed)) return renamed;
  if (paths.includes("Income")) return "Income";
  // Deleted, not renamed.
  if (renamed === "") return undefined;
  // Version 1.8.0 renames it without a note, but the new name takes its place in the list, the last
  // one before "Other". With "Debts & loans" renamed as well, that place can be the one of either.
  const { hiddenCategories: hidden = [], categories: list = [] } = s.settings ?? {},
    [place] = list.slice(Math.max(0, list.indexOf("Other") - 1)),
    own = (path: string | undefined): path is string =>
      !!path && !categories.includes(path) && paths.includes(path);
  if (!hidden.includes("Income")) return undefined;
  if (!hidden.includes("Debts & loans") && list.indexOf("Other") > 0 && own(place)) return place;
  // The next change to a category there moves it to the end, but its salary and income stay in it.
  const salary = (s.recurring || []).find((row) => row.isSalary && own(row.category)),
    counts = new Map<string, number>();
  if (salary) return salary.category;
  for (const { type, category } of [...(s.recurring || []), ...(s.transactions || [])])
    if (type === "income" && own(category)) counts.set(category, (counts.get(category) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}
/** Where income goes, whatever its category is called by now. Without a name, beside the salary. */
export const incomeCategory = (s: Workspace): string =>
  namedIncome(s) ?? (s.recurring || []).find((row) => row.isSalary)?.category ?? "Income";
/** What was read from a message only says that it is income, so it goes where income goes now. */
export const readCategory = (s: Workspace, type: unknown, category: unknown): unknown =>
  type === "income" && category === "Income" ? incomeCategory(s) : category;
