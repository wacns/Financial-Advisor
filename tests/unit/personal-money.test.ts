import test from "node:test";
import assert from "node:assert/strict";
import { applyEntry } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { entryForm } from "../../src/application/forms.ts";
import { categoryPaths } from "../../src/domain/commands.ts";
import {
  budgetParts,
  budgetStats,
  splitWeeks,
  validateCycleBudgets,
} from "../../src/domain/cycles.ts";
import { backupText, parseBackup } from "../../src/domain/imports.ts";
import { blankState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import type { CycleBudget, Workspace } from "../../src/domain/types.ts";

const today = "2026-10-20";
let ids = 0;
const save = (s: Workspace, kind: string, data: EntryInput = {}, id?: string) =>
  applyEntry(s, kind, data, id, () => `personal-${++ids}`);
const budget = (s: Workspace, key = "2026-10"): CycleBudget =>
  must(s.cycleBudgets.find((b) => b.key === key), "budget");
const child = (s: Workspace, name: string, key?: string) =>
  must(budget(s, key).children.find((c) => c.name === name), name);
const accountId = (s: Workspace, name: string) =>
  must(s.accounts.find((a) => a.name === name), name).id;

/** Cash, a bank account and a credit card, with one October budget. */
function setup(limit: number | string = 500, main: EntryInput = {}): Workspace {
  let s = applyEntry(blankState(), "account", { name: "Wallet", type: "Cash", balance: 100 });
  s = save(s, "account", { name: "Bank", type: "Current account", balance: 900 });
  s = save(s, "account", { name: "Card", type: "Credit card", balance: 0, limit: 200 });
  return save(s, "cycleBudget", {
    name: "October",
    key: "2026-10",
    currency: "BHD",
    limit,
    categoryMode: "all",
    ...main,
  });
}
const personal = (s: Workspace, name: string, cash: number | string, card: number | string) =>
  save(s, "personalBudget", { parentId: budget(s).id, name, cash, card });
const spend = (s: Workspace, account: string, category: string, amount: number, date = "2026-10-05") =>
  save(s, "transaction", {
    type: "expense",
    name: "Purchase",
    category,
    amount,
    date,
    accountId: accountId(s, account),
  });
const parts = (s: Workspace, name: string) =>
  budgetParts(s, budget(s), child(s, name), today);

test("each person sees what is left in total, in cash and on the card", () => {
  let s = setup();
  s = personal(s, "Sam", 30, 20);
  s = personal(s, "Alex", 25, 15);
  s = spend(s, "Wallet", "Sam", 7.25);
  s = spend(s, "Card", "Sam", 12.5);
  s = spend(s, "Bank", "Alex", 5);

  assert.equal(budgetStats(s, budget(s), child(s, "Sam"), today).remaining, 30.25);
  assert.deepEqual(parts(s, "Sam"), {
    cash: { limit: 30, spent: 7.25, remaining: 22.75 },
    card: { limit: 20, spent: 12.5, remaining: 7.5 },
  });
  // Money from a bank account is not card spending.
  assert.deepEqual(parts(s, "Alex"), {
    cash: { limit: 25, spent: 5, remaining: 20 },
    card: { limit: 15, spent: 0, remaining: 15 },
  });
});

test("one part can be overspent while the other still has money", () => {
  let s = personal(setup(), "Sam", 10, 20);
  s = spend(s, "Wallet", "Sam", 13.005);
  assert.equal(parts(s, "Sam").cash.remaining, -3.005);
  assert.equal(parts(s, "Sam").card.remaining, 20);
  assert.equal(budgetStats(s, budget(s), child(s, "Sam"), today).remaining, 16.995);
});

test("a person's subcategories count, and spending outside the month does not", () => {
  let s = personal(setup(), "Sam", 30, 20);
  s = save(s, "category", { name: "Games", parent: "Sam" });
  s = spend(s, "Card", "Sam / Games", 4);
  s = spend(s, "Card", "Sam", 9, "2026-09-30");
  s = spend(s, "Card", "Sam", 9, "2026-10-25");
  assert.equal(parts(s, "Sam").card.spent, 4);
});

test("personal money adds the category once and reuses one that exists", () => {
  let s = save(setup(), "category", { name: "Sam" });
  s = personal(s, "sam", 10, 0);
  assert.deepEqual(child(s, "sam").include, ["Sam"]);
  s = personal(s, "Alex", 0, 10);
  assert.deepEqual(
    categoryPaths(s).filter((path) => /^(sam|alex)$/i.test(path)),
    ["Sam", "Alex"],
  );
  assert.throws(() => personal(s, "Alex / Games", 5, 0), /without \/ separators/);
});

test("a category that was deleted comes back for personal money", () => {
  let s = save(setup(), "category", { name: "Sam" });
  s = save(s, "deleteCategory", {}, "Sam");
  assert.ok(!categoryPaths(s).includes("Sam"));
  s = personal(s, "Sam", 10, 5);
  assert.ok(categoryPaths(s).includes("Sam"));
});

test("a budget for chosen categories takes in the person's category", () => {
  let s = setup(500, { categoryMode: "selected", include: "Home" });
  s = personal(s, "Sam", 10, 5);
  s = spend(s, "Card", "Sam", 2);
  assert.deepEqual(budget(s).include, ["Home", "Sam"]);
  assert.equal(parts(s, "Sam").card.spent, 2);

  s = save(setup(), "category", { name: "Sam" });
  s = save(
    s,
    "cycleBudget",
    { ...budget(s), include: "", exclude: "Sam", week1: "", week2: "", week3: "", week4: "" },
    budget(s).id,
  );
  assert.throws(() => personal(s, "Sam", 10, 5), /leaves out Sam/);
});

test("personal money needs an amount and room in the main budget", () => {
  const s = personal(setup(60), "Sam", 30, 20),
    before = JSON.stringify(s);
  assert.throws(() => personal(s, "Alex", "", ""), /cash amount, a card amount or both/);
  assert.throws(() => personal(s, "Alex", -5, 10), /cannot be negative/);
  assert.throws(() => personal(s, "Alex", 8, 2.001), /Only BHD.10\.000 of this budget is free/);
  assert.equal(JSON.stringify(s), before);
  assert.equal(child(personal(s, "Alex", 10, ""), "Alex").limit, 10);
  assert.throws(
    () => save(s, "personalBudget", { parentId: "missing", name: "Alex", cash: 1 }),
    /main cycle budget/,
  );
});

test("a budget can be divided to the last fils", () => {
  for (const amounts of [
    [25.001, 25.001],
    [10.001, 10.002, 10.003],
    [0.001, 0.001, 0.001, 0.001, 0.001],
    [16.667, 16.667, 16.666],
  ]) {
    const total = amounts.reduce((sum, amount) => sum + Math.round(amount * 1000), 0) / 1000;
    let s = setup(total);
    amounts.forEach((amount, i) => {
      s = personal(s, `Person ${i + 1}`, amount, 0);
    });
    assert.equal(budget(s).children.length, amounts.length);
    for (const c of budget(s).children)
      assert.equal(Math.round(c.weeks.reduce((sum, week) => sum + week, 0) * 1000), Math.round(c.limit * 1000));
  }
  // An ordinary sub-budget is divided the same way.
  let s = setup(50.002);
  for (const name of ["Home", "Transport"])
    s = save(s, "subBudget", {
      parentId: budget(s).id,
      name,
      limit: 25.001,
      categoryMode: "selected",
      include: name,
    });
  assert.equal(budget(s).children.length, 2);
  assert.deepEqual(splitWeeks(50.002), [12.501, 12.501, 12.5, 12.5]);
});

test("weeks that were typed are still kept and checked", () => {
  const s = setup(100, { week1: 10, week2: 30, week3: 30, week4: 30 });
  assert.throws(() => personal(s, "Sam", 80, 0), /weekly allocations exceed/);
  assert.deepEqual(budget(s).weeks, [10, 30, 30, 30]);
});

test("raising a budget's total makes room without retyping its weeks", () => {
  let s = personal(setup(50), "Sam", 30, 20);
  const form = entryForm("cycleBudget", budget(s).id, s);
  assert.deepEqual(
    [1, 2, 3, 4].map((week) => form.values[`week${week}`]),
    ["", "", "", ""],
  );
  s = save(s, "cycleBudget", { ...form.values, limit: 90 }, budget(s).id);
  s = personal(s, "Alex", 25, 15);
  assert.deepEqual(budget(s).weeks, [22.5, 22.5, 22.5, 22.5]);

  // Weeks someone chose stay in the form.
  s = setup(100, { week1: 40, week2: 20, week3: 20, week4: 20 });
  assert.equal(entryForm("cycleBudget", budget(s).id, s).values.week1, 40);
});

test("the card part can be changed or removed on any sub-budget", () => {
  let s = personal(setup(), "Sam", 30, 20);
  const edit = (change: Record<string, unknown>) => {
    const { id } = child(s, "Sam"),
      parentId = budget(s).id,
      form = entryForm("subBudget", id, s, { parentId });
    s = save(s, "subBudget", { ...form.values, parentId, ...change }, id);
  };
  assert.equal(
    entryForm("subBudget", child(s, "Sam").id, s, { parentId: budget(s).id }).values.cardLimit,
    20,
  );
  edit({ limit: 60, cardLimit: 25 });
  assert.equal(parts(s, "Sam").cash.limit, 35);
  assert.throws(() => edit({ cardLimit: 60.001 }), /cannot be more than the total/);
  assert.throws(() => edit({ cardLimit: -1 }), /cannot be negative/);
  edit({ cardLimit: "" });
  assert.ok(!("cardLimit" in child(s, "Sam")));
  assert.deepEqual(parts(s, "Sam"), {
    cash: { limit: null, spent: 0, remaining: null },
    card: { limit: null, spent: 0, remaining: null },
  });
});

test("the split survives a copy to the next month and a backup", () => {
  let s = personal(setup(), "Sam", 30, 20);
  s = save(s, "copyCycle", { key: "2026-11" }, budget(s).id);
  assert.equal(child(s, "Sam", "2026-11").cardLimit, 20);
  assert.deepEqual(parseBackup(backupText(s)), s);
});

test("a total lowered by an older version of the app still opens", () => {
  const s = personal(setup(), "Sam", 30, 20),
    older = structuredClone(s),
    sam = child(older, "Sam");
  sam.limit = 12;
  sam.weeks = [3, 3, 3, 3];
  assert.doesNotThrow(() => validateCycleBudgets(older));
  assert.deepEqual(
    [parts(older, "Sam").cash.limit, parts(older, "Sam").card.limit],
    [0, 12],
  );
  sam.cardLimit = -1;
  assert.throws(() => validateCycleBudgets(older), /Invalid credit card part/);
});
