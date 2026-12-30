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
/** Where income goes. Its category can have another name by now, which most income then has. */
export function incomeCategory(s: Workspace): string {
  if (categoryPaths(s).includes("Income")) return "Income";
  const counts = new Map<string, number>();
  for (const { type, category } of [...s.recurring, ...s.transactions])
    if (type === "income" && category) counts.set(category, (counts.get(category) ?? 0) + 1);
  const [most] = [...counts].sort((a, b) => b[1] - a[1]);
  return most?.[0] ?? "Income";
}
