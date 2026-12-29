import test from "node:test";
import assert from "node:assert/strict";
import { applyEntry } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { entryForm } from "../../src/application/forms.ts";
import { blankState, demoState } from "../../src/finance.ts";
import { backupText, parseBackup } from "../../src/domain/imports.ts";
import { categoryPaths } from "../../src/domain/commands.ts";
import {
  normalizeWorkspace,
  validateWorkspace,
} from "../../src/domain/model.ts";
import {
  planFigures,
  planLineAmount,
  planLineTotals,
  planMonths,
  typicalCardExtra,
} from "../../src/domain/monthly-plan.ts";
import type { PlanLine, Workspace } from "../../src/domain/types.ts";
import { must } from "../../src/guards.ts";
const SEP = "2026-09",
  OCT = "2026-10",
  NOV = "2026-11",
  DEC = "2026-12";
const planner = () => {
  let i = 0;
  return (s: unknown, kind: string, data: EntryInput = {}, id?: string) =>
    applyEntry(s, kind, data, id, () => `plan-${++i}`);
};
const lineNamed = (s: Workspace, name: string): PlanLine =>
  must(
    s.planLines.find((line) => line.name === name),
    name,
  );
/** The invented figures from the task, entered through the same commands the screen uses. */
function sample(start: unknown = demoState()) {
  const apply = planner();
  let s = apply(start, "planSettings", { startMonth: SEP, people: 2 });
  const add = (name: string, kind: string, amount: number, more: EntryInput = {}) => {
    s = apply(s, "planLine", {
      name,
      kind,
      amount,
      category: "Other",
      month: SEP,
      ...more,
    });
  };
  add("Salary", "income", 800);
  add("Bonus", "income", 40.5, { month: NOV, until: NOV });
  add("Insurance", "deduction", 64);
  add("Fuel", "card", 60);
  add("Phone", "card", 15.958);
  add("Groceries", "card", 45.25);
  add("Loan", "cash", 150);
  add("Savings circle", "cash", 100, { until: NOV });
  const groceries = lineNamed(s, "Groceries").id;
  s = apply(s, "planAmount", { month: OCT, amount: 50.5, scope: "onward" }, groceries);
  s = apply(s, "planAmount", { month: NOV, amount: 20, scope: "once" }, groceries);
  for (const [month, actualBill] of [
    [SEP, 130],
    [OCT, 141.208],
    [NOV, 156.458],
  ] as const)
    s = apply(s, "planBill", { month, actualBill });
  return { s, apply };
}
function paidSample() {
  const { s: planned, apply } = sample();
  let s = planned;
  for (const month of [SEP, OCT, NOV]) {
    s = apply(s, "planPaid", { month, paid: true });
    s = apply(s, "planPaid", { month, paid: true }, lineNamed(s, "Loan").id);
    if (month !== SEP)
      s = apply(s, "planPaid", { month, paid: true }, lineNamed(s, "Savings circle").id);
  }
  return { s, apply };
}
test("monthly plan figures match the worked example for each month", () => {
  const { months } = planFigures(sample().s, SEP, DEC);
  const column = <K extends keyof (typeof months)[number]>(key: K) =>
    months.map((row) => row[key]);
  assert.deepEqual(column("month"), [SEP, OCT, NOV, DEC]);
  assert.deepEqual(column("netIncome"), [736, 736, 776.5, 736]);
  assert.deepEqual(column("cardCharges"), [121.208, 126.458, 95.958, 126.458]);
  assert.deepEqual(column("expectedBill"), [null, 121.208, 126.458, 95.958]);
  assert.deepEqual(column("actualBill"), [130, 141.208, 156.458, null]);
  assert.deepEqual(column("extra"), [null, 20, 30, null]);
  assert.deepEqual(column("goingOut"), [380, 391.208, 406.458, 245.958]);
  assert.deepEqual(column("leftOver"), [356, 344.792, 370.042, 490.042]);
  assert.deepEqual(column("leftOverIfOver"), [356, 344.792, 370.042, 465.042]);
});
test("monthly plan range totals and the typical extra match the worked example", () => {
  const { s } = sample();
  assert.equal(typicalCardExtra(s), 25);
  const { total } = planFigures(s, SEP, DEC);
  assert.equal(total.netIncome, 2984.5);
  assert.equal(total.cardCharges, 470.082);
  assert.equal(total.goingOut, 1423.624);
  assert.equal(total.leftOver, 1560.876);
  assert.equal(total.leftOverIfOver, 1535.876);
  assert.equal(total.each, 780.438);
});
test("still to pay counts only bills and cash lines that are not marked paid", () => {
  const { s, apply } = paidSample();
  assert.equal(planFigures(s, SEP, DEC).total.stillToPay, 345.958);
  const months = planMonths(SEP, DEC);
  assert.deepEqual(planLineTotals(s, lineNamed(s, "Savings circle"), months), {
    amount: 300,
    due: 3,
    paid: 2,
  });
  assert.deepEqual(planLineTotals(s, lineNamed(s, "Loan"), months), {
    amount: 600,
    due: 4,
    paid: 3,
  });
  const unpaid = apply(s, "planPaid", { month: SEP, paid: false });
  assert.equal(planFigures(unpaid, SEP, DEC).total.stillToPay, 475.958);
});
test("a price change leaves earlier months unchanged", () => {
  const { s, apply } = sample();
  const id = lineNamed(s, "Phone").id,
    before = planFigures(s, SEP, OCT);
  const next = apply(s, "planAmount", { month: NOV, amount: 18, scope: "onward" }, id);
  assert.deepEqual(planFigures(next, SEP, OCT).months, before.months);
  assert.deepEqual(
    [SEP, OCT, NOV, DEC].map((m) => planLineAmount(lineNamed(next, "Phone"), m)),
    [15.958, 15.958, 18, 18],
  );
});
test("a one-month amount does not carry forward and can be undone", () => {
  const { s, apply } = sample();
  const groceries = lineNamed(s, "Groceries"),
    amounts = (state: Workspace) =>
      [SEP, OCT, NOV, DEC].map((m) =>
        planLineAmount(lineNamed(state, "Groceries"), m),
      );
  assert.deepEqual(amounts(s), [45.25, 50.5, 20, 50.5]);
  const regular = apply(s, "planAmount", { month: NOV, scope: "regular" }, groceries.id);
  assert.deepEqual(amounts(regular), [45.25, 50.5, 50.5, 50.5]);
  // Choosing "from this month on" must also change a month that had its own amount.
  const onward = apply(
    s,
    "planAmount",
    { month: NOV, amount: 55, scope: "onward" },
    groceries.id,
  );
  assert.deepEqual(amounts(onward), [45.25, 50.5, 55, 55]);
});
test("a card bill of zero is a real bill, and a blank one clears it", () => {
  const { s, apply } = sample();
  const december = (state: Workspace) => must(planFigures(state, DEC).months[0], "month");
  assert.equal(december(s).actualBill, null);
  assert.equal(december(s).bill, 95.958);
  const zero = apply(s, "planBill", { month: DEC, actualBill: "0" });
  assert.equal(december(zero).actualBill, 0);
  assert.equal(december(zero).bill, 0);
  assert.equal(december(zero).extra, -95.958);
  assert.equal(december(zero).goingOut, 150);
  // With a bill entered there is nothing left to guess.
  assert.equal(december(zero).leftOverIfOver, december(zero).leftOver);
  const cleared = apply(zero, "planBill", { month: DEC, actualBill: " " });
  assert.deepEqual(cleared.planMonths, s.planMonths);
});
test("the typical extra never drops below zero", () => {
  const { s: planned, apply } = sample();
  let s = planned;
  for (const month of [OCT, NOV]) s = apply(s, "planBill", { month, actualBill: 1 });
  assert.equal(typicalCardExtra(s), 0);
  const december = must(planFigures(s, DEC).months[0], "month");
  assert.equal(december.leftOverIfOver, december.leftOver);
});
test("December card charges become the January bill", () => {
  const { s } = sample();
  const { months } = planFigures(s, DEC, "2027-01");
  assert.deepEqual(
    months.map((row) => row.month),
    [DEC, "2027-01"],
  );
  assert.equal(months[1]?.expectedBill, 126.458);
});
test("From and To work in either order", () => {
  const { s } = sample();
  assert.deepEqual(planFigures(s, DEC, SEP), planFigures(s, SEP, DEC));
  assert.throws(() => planFigures(s, "2020-01", "2040-01"), /120 months/);
  assert.throws(() => planFigures(s, "0002-01", DEC), /valid plan month/);
});
test("the start month is the earliest planned month until one is saved", () => {
  const apply = planner();
  let s = apply(blankState(), "planLine", {
    name: "Fuel",
    kind: "card",
    category: "Transport",
    amount: 60,
    month: SEP,
  });
  const expected = (state: Workspace) =>
    planFigures(state, SEP, OCT).months.map((row) => row.expectedBill);
  assert.deepEqual(expected(s), [null, 60]);
  s = apply(s, "planSettings", { startMonth: OCT, people: "" });
  assert.deepEqual(s.settings.plan, { startMonth: OCT, people: 1 });
  assert.deepEqual(expected(s), [null, null]);
});
test("ending a line keeps its earlier months and can be undone", () => {
  const { s, apply } = sample();
  const id = lineNamed(s, "Loan").id;
  const ended = apply(s, "endPlanLine", { until: OCT }, id);
  assert.deepEqual(
    [SEP, OCT, NOV].map((m) => planLineAmount(lineNamed(ended, "Loan"), m)),
    [150, 150, 0],
  );
  assert.throws(
    () => apply(ended, "planAmount", { month: NOV, amount: 1, scope: "once" }, id),
    /ended/,
  );
  assert.throws(() => apply(s, "endPlanLine", { until: "2026-08" }, id), /first month/);
  assert.deepEqual(apply(ended, "endPlanLine", { until: "" }, id), s);
});
test("deleting a cash line, or moving it to the card, cleans up its paid marks", () => {
  const { s, apply } = paidSample();
  const loan = lineNamed(s, "Loan"),
    marked = (state: Workspace) =>
      state.planMonths.some((row) => row.paidLineIds.includes(loan.id));
  assert(marked(s));
  assert(!marked(apply(s, "deletePlanLine", {}, loan.id)));
  const moved = apply(
    s,
    "planLine",
    { name: "Loan", category: "Other", kind: "card" },
    loan.id,
  );
  assert(!marked(moved));
  assert.deepEqual(lineNamed(moved, "Loan").amounts, loan.amounts);
});
test("failed plan commands leave the original workspace unchanged", () => {
  const { s, apply } = paidSample();
  const before = structuredClone(s),
    fuel = lineNamed(s, "Fuel").id;
  const attempts: [string, EntryInput, string?][] = [
    ["planLine", { name: "", kind: "cash", category: "Other", amount: 1, month: SEP }],
    ["planLine", { name: "A", kind: "other", category: "Other", amount: 1, month: SEP }],
    ["planLine", { name: "A", kind: "cash", category: "Other", amount: -1, month: SEP }],
    ["planLine", { name: "A", kind: "cash", category: "Other", amount: " ", month: SEP }],
    ["planLine", { name: "A", kind: "cash", category: "Other", amount: 1, month: "2026-13" }],
    [
      "planLine",
      { name: "A", kind: "cash", category: "Other", amount: 1, month: OCT, until: SEP },
    ],
    ["planAmount", { month: SEP, amount: -5, scope: "onward" }, fuel],
    ["planAmount", { month: SEP, amount: 5, scope: "sometimes" }, fuel],
    ["planAmount", { month: "2026-08", amount: 5, scope: "once" }, fuel],
    ["planAmount", { month: SEP, amount: 5, scope: "once" }, "missing"],
    ["endPlanLine", { until: SEP }, "missing"],
    ["deletePlanLine", {}, "missing"],
    ["planBill", { month: OCT, actualBill: -1 }],
    ["planBill", { month: "", actualBill: 1 }],
    ["planPaid", { month: OCT, paid: true }, fuel],
    ["planSettings", { startMonth: "", people: 2 }],
    ["planSettings", { startMonth: SEP, people: 0 }],
    ["planSettings", { startMonth: SEP, people: 1.5 }],
    ["planSettings", { startMonth: SEP, people: 21 }],
  ];
  for (const [kind, data, id] of attempts) {
    assert.throws(() => apply(s, kind, data, id), Error, `${kind} ${JSON.stringify(data)}`);
    assert.deepEqual(s, before);
  }
});
test("plan commands never touch transactions or account balances", () => {
  const start = normalizeWorkspace(demoState()),
    apply = planner();
  let s = start;
  const run = (kind: string, data: EntryInput, id?: string) => {
    const previous = structuredClone(s),
      next = apply(s, kind, data, id);
    assert.deepEqual(s, previous, `${kind} changed its input`);
    assert.deepEqual(next.transactions, start.transactions, kind);
    assert.deepEqual(next.accounts, start.accounts, kind);
    s = next;
  };
  run("planSettings", { startMonth: SEP, people: 2 });
  run("planLine", { name: "Loan", kind: "cash", category: "Other", amount: 150, month: SEP });
  const { id } = lineNamed(s, "Loan");
  run("planLine", { name: "Car loan", kind: "cash", category: "Other" }, id);
  run("planAmount", { month: OCT, amount: 160, scope: "onward" }, id);
  run("planAmount", { month: NOV, amount: 10, scope: "once" }, id);
  run("planAmount", { month: NOV, scope: "regular" }, id);
  run("planBill", { month: OCT, actualBill: 20 });
  run("planPaid", { month: OCT, paid: true });
  run("planPaid", { month: OCT, paid: true }, id);
  run("planPaid", { month: OCT, paid: false }, id);
  run("planBill", { month: OCT, actualBill: "" });
  run("endPlanLine", { until: DEC }, id);
  run("deletePlanLine", {}, id);
});
test("older workspaces open, save and restore from backup without plan fields", () => {
  const old = JSON.stringify(demoState());
  assert(!old.includes('"planLines"'));
  const s = normalizeWorkspace(JSON.parse(old));
  assert.deepEqual([s.planLines, s.planMonths, s.settings.plan], [[], [], undefined]);
  assert.equal(s.schemaVersion, 2);
  assert.deepEqual(Object.keys(s).slice(-3), ["planLines", "planMonths", "settings"]);
  const saved = validateWorkspace(normalizeWorkspace(JSON.parse(JSON.stringify(s))));
  assert.deepEqual(saved, s);
  assert.deepEqual(
    parseBackup(
      JSON.stringify({
        format: "financial-advisor-partner",
        version: 2,
        data: JSON.parse(old),
      }),
    ),
    s,
  );
});
test("backups keep the plan and reject a damaged one", () => {
  const { s } = paidSample();
  assert.deepEqual(parseBackup(backupText(s)), s);
  const damaged = (change: (copy: Workspace) => void) => {
    const copy = structuredClone(s);
    change(copy);
    return () => parseBackup(backupText(copy));
  };
  const first = (copy: Workspace) => must(copy.planLines[0], "line"),
    month = (copy: Workspace) => must(copy.planMonths[0], "month");
  assert.throws(damaged((c) => (first(c).amounts = [])), /one valid amount/);
  assert.throws(
    damaged((c) => first(c).amounts.push({ from: SEP, amount: 1 })),
    /one valid amount/,
  );
  assert.throws(
    damaged((c) => first(c).overrides.push({ month: OCT, amount: -1 })),
    /one valid amount/,
  );
  assert.throws(damaged((c) => (first(c).until = "2026-08")), /first month/);
  assert.throws(
    damaged((c) => c.planMonths.push({ ...month(c), id: "again" })),
    /duplicate plan month/,
  );
  assert.throws(
    damaged((c) => month(c).paidLineIds.push(lineNamed(c, "Fuel").id)),
    /existing cash lines/,
  );
  assert.throws(damaged((c) => (month(c).actualBill = -1)), /cannot be negative/);
  assert.throws(
    damaged((c) => (c.settings.plan = { startMonth: SEP, people: 21 })),
    /1–20 people/,
  );
});
test("categories used by planned lines are listed, renamed and protected", () => {
  const { s: planned, apply } = sample();
  let s = apply(planned, "planLine", {
    name: "Swimming",
    kind: "cash",
    category: "Classes",
    amount: 10,
    month: SEP,
  });
  assert(categoryPaths(s).includes("Classes"));
  assert.throws(() => apply(s, "deleteCategory", {}, "Classes"), /unused categories/);
  s = apply(s, "category", { name: "Lessons", parent: "" }, "Classes");
  assert.equal(lineNamed(s, "Swimming").category, "Lessons");
});
test("plan forms stay in BHD when reports use another currency", () => {
  const { s } = sample();
  s.settings.base = "USD";
  const form = entryForm("planAmount", lineNamed(s, "Groceries").id, s, { month: NOV });
  assert.equal(form.reportingCurrency, "BHD");
  assert.equal(form.values.amount, "20");
  assert.equal(form.values.month, NOV);
  assert.equal(entryForm("planBill", null, s, { month: SEP }).values.actualBill, "130");
  assert.equal(entryForm("planBill", null, s, { month: DEC }).values.actualBill, "");
});
