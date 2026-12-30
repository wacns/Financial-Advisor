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
  // Older versions rename it without a note, but the salary goes along.
  return (s.recurring || []).find((row) => row.isSalary)?.category ?? "Income";
}
