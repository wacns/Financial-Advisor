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
/** Where income goes, whatever its category is called by now. */
export function incomeCategory(s: Workspace): string {
  const paths = categoryPaths(s),
    renamed = s.settings?.incomeCategory;
  if (renamed && paths.includes(renamed)) return renamed;
  if (paths.includes("Income")) return "Income";
  // Version 1.8.0 renames it without a note, but the salary and the income in it go along. Refunds
  // and repayments stand in the categories everyone has, which are never the renamed one.
  const own = (path: string | undefined): path is string => !!path && !categories.includes(path),
    salary = (s.recurring || []).find((row) => row.isSalary && own(row.category)),
    counts = new Map<string, number>();
  if (salary) return salary.category;
  for (const { type, category } of [...(s.recurring || []), ...(s.transactions || [])])
    if (type === "income" && own(category)) counts.set(category, (counts.get(category) ?? 0) + 1);
  const [most] = [...counts].sort((a, b) => b[1] - a[1]);
  return most?.[0] ?? "Income";
}
