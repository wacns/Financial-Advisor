import test from "node:test";
import assert from "node:assert/strict";
import { accountStarters, billStarters, budgetStarters, goalStarters } from "../../src/application/starterForms.ts";
import { valuesToSave } from "../../src/application/forms.ts";
import { entryForm } from "../../src/application/forms.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import type { Workspace } from "../../src/domain/types.ts";

/** Opens the form a starter leads to, fills in the rest, and saves it. */
function start(state: Workspace, kind: string, draft: Record<string, unknown>, rest = {}) {
  const form = entryForm(kind, null, state, { draft });
  for (const [name, value] of Object.entries(draft)) assert.equal(String(form.values[name]), String(value), name);
  return applyEntry(state, kind, valuesToSave(form, { ...form.values, ...rest }, new Set(Object.keys(rest))));
}
const empty = () => normalizeWorkspace({ currency: "BHD" });

test("every starter opens a form that only needs an amount", () => {
  let state = empty();
  for (const { draft } of accountStarters()) state = start(state, "account", draft, { balance: "10" });
  assert.deepEqual(state.accounts.map((a) => [a.name, a.type]), [
    ["Bank account", "Current account"],
    ["Cash", "Cash"],
    ["Credit card", "Credit card"],
  ]);
  for (const { draft } of billStarters()) state = start(state, "recurring", draft, { amount: "50" });
  assert.deepEqual(state.recurring.map((r) => [r.name, r.type]), [
    ["Salary", "income"],
    ["Rent", "expense"],
    ["Electricity & water", "expense"],
    ["Internet", "expense"],
  ]);
  assert.equal(state.recurring[0]?.isSalary, true);
  for (const { draft } of goalStarters()) state = start(state, "goal", draft, { target: "500" });
  assert.equal(state.goals.length, 3);
  for (const { draft } of budgetStarters(state)) state = start(state, "budget", draft, { limit: "40" });
  assert.deepEqual(state.budgets.map((b) => b.category), ["Food & drink", "Transport", "Shopping"]);
});

test("budgets start from what an average month took", () => {
  let state = applyEntry(empty(), "account", { name: "Cash", type: "Cash", balance: "1000", currency: "BHD" });
  const accountId = state.accounts[0]?.id;
  const spend = (date: string, category: string, amount: number) => {
    state = applyEntry(state, "transaction", { type: "expense", name: "Test", accountId, date, category, amount });
  };
  spend("2026-10-10", "Food & drink", 61);
  spend("2026-11-10", "Food & drink", 62);
  spend("2026-11-11", "Transport", 20);
  spend("2026-11-12", "Health", 5);
  spend("2026-11-13", "Home", 4);
  spend("2026-01-13", "Shopping", 900);
  const starters = budgetStarters(state, "2026-12-01").map(({ draft }) => draft);
  assert.deepEqual(starters, [
    { category: "Food & drink", limit: 65 },
    { category: "Transport", limit: 10 },
    { category: "Health", limit: 5 },
  ]);
});
