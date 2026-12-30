import test from "node:test";
import assert from "node:assert/strict";
import { applyEntry } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { entryForm } from "../../src/application/forms.ts";
import { categoryPaths } from "../../src/domain/categories.ts";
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

const addPart = (s: Workspace, name: string, limit: number, more: EntryInput = {}) =>
  save(s, "subBudget", {
    parentId: budget(s).id,
    name,
    limit,
    categoryMode: "selected",
    include: name,
    ...more,
  });
/** Saves the edit form of a sub-budget with one thing changed, as a person would. */
const change = (s: Workspace, name: string, data: EntryInput) => {
  const { id } = child(s, name),
    parentId = budget(s).id,
    form = entryForm("subBudget", id, s, { parentId });
  return save(s, "subBudget", { ...form.values, parentId, ...data }, id);
};
const changeMain = (s: Workspace, data: EntryInput) =>
  save(
    s,
    "cycleBudget",
    { ...entryForm("cycleBudget", budget(s).id, s).values, ...data },
    budget(s).id,
  );

test("weeks that were typed are kept, and the rest fits around them", () => {
  let s = setup(100, { week1: 10, week2: 30, week3: 30, week4: 30 });
  assert.throws(
    () => addPart(s, "Home", 80, { week1: 20, week2: 20, week3: 20, week4: 20 }),
    /weekly allocations exceed/,
  );
  s = personal(s, "Sam", 80, 0);
  assert.deepEqual(budget(s).weeks, [10, 30, 30, 30]);
  assert.deepEqual(child(s, "Sam").weeks, [10, 23.334, 23.333, 23.333]);

  // Raising a part that was even also follows the room in each week.
  s = addPart(setup(100, { week1: 10, week2: 30, week3: 30, week4: 30 }), "Home", 40);
  assert.equal(child(change(s, "Home", { limit: 60 }), "Home").limit, 60);

  // One part can use a whole week, and money that is free can still be given out.
  s = addPart(setup(400), "Home", 100, { week1: 100, week2: 0, week3: 0, week4: 0 });
  assert.deepEqual(child(personal(s, "Sam", 30, 0), "Sam").weeks, [0, 10, 10, 10]);
  s = personal(setup(100, { week1: 40, week2: 20, week3: 20, week4: 20 }), "Sam", 80, 0);
  assert.equal(child(personal(changeMain(s, { limit: 150 }), "Alex", 40, 0), "Alex").limit, 40);
});

test("amounts that add up are accepted after deleting, moving and lowering", () => {
  const remove = (s: Workspace, name: string) =>
    save(s, "deleteSubBudget", { parentId: budget(s).id }, child(s, name).id);
  let s = setup(100.25);
  for (const [name, amount] of [["Ali", 20.25], ["Sara", 15.25], ["Kids", 10.25]] as const)
    s = personal(s, name, amount, 0);
  s = personal(remove(remove(s, "Ali"), "Sara"), "Omar", 60, 30);
  assert.equal(child(s, "Omar").limit, 90);

  s = setup(50.25);
  for (const [name, amount] of [["Ali", 15.25], ["Sara", 15.25], ["Kids", 19.75]] as const)
    s = personal(s, name, amount, 0);
  s = change(change(s, "Ali", { limit: 15 }), "Sara", { limit: 15.5 });
  assert.equal(child(s, "Sara").limit, 15.5);

  s = personal(personal(setup(115.75), "Ali", 42.25, 0), "Sara", 31.75, 0);
  assert.equal(budget(changeMain(s, { limit: 74 })).limit, 74);

  // Weeks as the previous version saved them: every part has its odd fils in the first weeks.
  s = setup(54);
  for (const [name, amount] of [["Ali", 3.75], ["Sara", 40.75], ["Kids", 9.25]] as const)
    s = personal(s, name, amount, 0);
  for (const c of budget(s).children) c.weeks = splitWeeks(c.limit);
  assert.equal(child(change(s, "Ali", { limit: 4 }), "Ali").limit, 4);

  // The previous version kept the old weeks when a total was raised.
  s = setup(50);
  Object.assign(budget(s), { limit: 90 });
  assert.equal(child(personal(s, "Sam", 30, 30), "Sam").limit, 60);
});

test("any order of changes that fits the total also fits the weeks", () => {
  // A small fixed generator, so a failure can be repeated.
  let seed = 7;
  const random = (limit: number) =>
    (seed = (seed * 1103515245 + 12345) % 2147483648) % limit;
  for (let round = 0; round < 40; round++) {
    let s = setup((random(200000) + 4000) / 1000);
    for (let step = 0; step < 12; step++) {
      const b = budget(s),
        used = b.children.reduce((sum, c) => sum + Math.round(c.limit * 1000), 0),
        free = Math.round(b.limit * 1000) - used,
        chosen = b.children[random(Math.max(1, b.children.length))],
        action = random(4);
      if (action === 0 && chosen)
        s = save(s, "deleteSubBudget", { parentId: b.id }, chosen.id);
      else if (action === 1 && chosen)
        s = change(s, chosen.name, {
          limit: (random(Math.round(chosen.limit * 1000) + free) + 1) / 1000,
        });
      else if (action === 2 && used) s = changeMain(s, { limit: (used + random(3)) / 1000 });
      else if (free > 0)
        s = personal(s, `P${round}x${step}`, (random(2) ? free : random(free) + 1) / 1000, 0);
      assert.ok(
        budget(s).children.every(
          (c) => Math.round(c.weeks.reduce((sum, n) => sum + n, 0) * 1000) === Math.round(c.limit * 1000),
        ),
      );
    }
  }
});

test("card spending in another currency counts at its rate", () => {
  let s = save(setup(), "account", {
    name: "Dollar card",
    type: "Credit card",
    currency: "USD",
    balance: 0,
    limit: 100,
  });
  s = spend(personal(s, "Sam", 10, 20), "Dollar card", "Sam", 10);
  assert.equal(parts(s, "Sam").card.spent, 3.76);
  assert.equal(budgetStats(s, budget(s), child(s, "Sam"), today).spent, 3.76);
});

test("weeks nobody typed stay empty in the form, also with odd fils", () => {
  let s = personal(personal(setup(50.002), "Sam", 25.001, 0), "Alex", 25.001, 0);
  assert.equal(entryForm("cycleBudget", budget(s).id, s).values.week1, "");
  s = change(change(s, "Sam", { name: "Sam" }), "Alex", { name: "Alex" });
  assert.deepEqual(budget(changeMain(s, { limit: 90 })).weeks, [22.5, 22.5, 22.5, 22.5]);
});

test("a name that cannot work later is refused with a reason", () => {
  let s = personal(setup(), "Sam", 10, 5);
  for (const name of ["Sam, Jr", "سام، علي"])
    assert.throws(() => personal(s, name, 5, 0), /without commas/);
  assert.throws(() => personal(s, "SAM", 5, 0), /Sam already covers Sam\. Edit that/);
  s = save(s, "subBudget", { parentId: budget(s).id, name: "Rest", limit: 50, categoryMode: "all", exclude: "Sam" });
  assert.throws(() => personal(s, "Alex", 5, 0), /Rest already covers Alex/);
});

test("adding spending offers the sub-budget's own category", () => {
  const s = addPart(setup(), "Pets", 20),
    form = entryForm("transaction", undefined, s, { draft: { category: "Pets" } }),
    choices = must(form.fields.find((f) => f.name === "category"), "category").options;
  assert.ok(choices?.includes("Pets"));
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
  // The form shows the same capped card part as the page, so other changes can be saved.
  assert.equal(
    child(change(older, "Sam", { name: "Sam" }), "Sam").cardLimit,
    12,
  );
  sam.cardLimit = -1;
  assert.throws(() => validateCycleBudgets(older), /Invalid credit card part/);
  sam.cardLimit = 20.0005;
  assert.throws(() => validateCycleBudgets(older), /three decimal places/);
});
