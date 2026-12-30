import { recordValue } from "../domain/model.ts";
import type { Workspace } from "../domain/types.ts";
import { bahrainDate, toFils } from "../locale.ts";
import { addDays } from "../domain/cycles.ts";
import { categoryName, say, unmarked } from "../sentences.ts";
import { categoryIcon } from "./accountIcon.ts";
import type { IconName } from "./kit/iconNames.ts";
/** A form with the answers that can be guessed already in it, offered on an empty page. */
export type Starter = { label: string; icon: IconName; draft: Record<string, unknown> };
const named = (label: string, icon: IconName, draft: Record<string, unknown>): Starter => ({
  label,
  icon,
  draft: { name: unmarked(label), ...draft },
});
export const accountStarters = (): Starter[] => [
  named(say("Bank account"), "accounts", { type: "Current account" }),
  named(say("Cash"), "wallet", { type: "Cash" }),
  named(say("Credit card"), "card", { type: "Credit card" }),
];
export const billStarters = (): Starter[] => [
  named(say("Salary"), "salary", { type: "income", isSalary: "yes" }),
  named(say("Rent"), "overview", { type: "expense", category: "Home" }),
  named(say("Electricity & water"), "utilities", { type: "expense", category: "Utilities" }),
  named(say("Internet"), "bills", { type: "expense", category: "Utilities" }),
];
export const goalStarters = (): Starter[] => [
  named(say("Emergency fund"), "savings", {}),
  named(say("Holiday"), "goals", {}),
  named(say("New car"), "transport", {}),
];
const usualBudgets = ["Food & drink", "Transport", "Shopping"];
/**
 * The three categories most is spent on, with a limit just above what an average month took. With
 * nothing recorded in the last three months, three that most people have.
 */
export function budgetStarters(state: Workspace, today = bahrainDate()): Starter[] {
  const spent = new Map<string, number>(),
    months = new Set<string>(),
    from = addDays(today, -90);
  for (const row of state.transactions) {
    if (row.type !== "expense" || row.date < from || row.date > today) continue;
    const [category = ""] = row.category.split(" / ");
    months.add(row.date.slice(0, 7));
    spent.set(category, (spent.get(category) ?? 0) + Math.abs(toFils(recordValue(state, row))));
  }
  const most = [...spent].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const starter = (category: string, limit?: number): Starter => ({
    label: categoryName(category),
    icon: categoryIcon(category, state.settings.categoryStyles) ?? "budgets",
    draft: { category, ...(limit ? { limit } : {}) },
  });
  return most.length
    ? most.map(([category, fils]) =>
        starter(category, Math.ceil(fils / 1000 / months.size / 5) * 5),
      )
    : usualBudgets.map((category) => starter(category));
}
