import test from "node:test";
import assert from "node:assert/strict";
import { applyEntry } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { cycleBudgetIn, cycleKey, cycleRange, freeCycleKey } from "../../src/domain/cycles.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { plannedInCycle } from "../../src/reports.ts";
import { blankState } from "../../src/finance.ts";

const base = (cycleStartDay = 1) => {
  const s = normalizeWorkspace({
    ...blankState(),
    accounts: [{ id: "bank", name: "Bank", type: "Current account", balance: 1000 }],
  });
  s.settings.cycleStartDay = cycleStartDay;
  return s;
};

test("the current cycle changes on the cycle day, also at the end of a year", () => {
  const keys = (day: number, ...dates: string[]) =>
    dates.map((date) => cycleKey(base(day), date));
  assert.deepEqual(keys(1, "2026-11-30", "2026-12-01", "2026-12-31", "2027-01-01"), [
    ...["2026-11", "2026-12", "2026-12", "2027-01"],
  ]);
  assert.deepEqual(keys(25, "2026-11-24", "2026-11-25", "2026-12-24", "2026-12-25", "2027-01-24"), [
    ...["2026-11", "2026-12", "2026-12", "2027-01", "2027-01"],
  ]);
  // Months without a 31st start on their last day.
  assert.deepEqual(keys(31, "2027-02-27", "2027-02-28", "2027-03-30", "2027-03-31"), [
    ...["2027-02", "2027-03", "2027-03", "2027-04"],
  ]);
  // A day is always inside the cycle it opens on.
  for (const day of [1, 2, 15, 25, 28, 29, 30, 31])
    for (let i = 0; i < 800; i++) {
      const date = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10),
        { from, until } = cycleRange(base(day), cycleKey(base(day), date));
      assert.ok(from <= date && date < until, `${date} with day ${day}`);
    }
});

test("the first free cycle skips every cycle that shares days with a budget", () => {
  let s = base(25);
  const add = (key: string) => {
    s = applyEntry(s, "cycleBudget", { name: key, key, currency: "BHD", limit: 10 }, undefined);
  };
  assert.equal(freeCycleKey(s, "2026-12-26"), "2027-01");
  add("2027-01");
  add("2027-02");
  assert.equal(freeCycleKey(s, "2026-12-26"), "2027-03");
  assert.equal(freeCycleKey(s, "2026-12-24"), "2026-12");
  assert.equal(cycleBudgetIn(s, "2027-02")?.name, "2027-02");
  // From the 1st, March still shares no days with the budget that ends on 24 February.
  s.settings.cycleStartDay = 1;
  assert.equal(freeCycleKey(s, "2026-12-01"), "2027-03");
});

test("the payments of a cycle are the ones due inside its days", () => {
  let s = base(25);
  const add = (kind: string, data: EntryInput) => {
    s = applyEntry(s, kind, { accountId: "bank", category: "Home", frequency: "monthly", ...data }, undefined);
  };
  for (const nextDue of ["2026-12-24", "2026-12-25", "2027-01-24", "2027-01-25"])
    add("recurring", { name: nextDue, type: "expense", amount: 5, nextDue });
  add("recurring", { name: "Pay", type: "income", amount: 500, nextDue: "2026-12-27" });
  add("debt", { name: "Car", balance: 50, installment: 5, nextDue: "2027-01-05" });
  add("subscription", { name: "Music", amount: 3, firstDue: "2027-01-10" });
  add("installment", { name: "Phone", total: 30, count: 3, firstDue: "2027-02-01" });
  // Far from every date, so that nothing counts as late.
  const names = (month: string, today = "2026-01-01") =>
    plannedInCycle(s, month, today).due.map((row) => `${row.date.slice(5)} ${row.name}`);
  assert.deepEqual(names("2026-12"), ["12-24 2026-12-24"]);
  assert.deepEqual(names("2027-01"), [
    "12-25 2026-12-25",
    "12-27 Pay",
    "01-05 Car",
    "01-10 Music",
    // The next one of December's is in the same cycle as the first of January's.
    "01-24 2026-12-24",
    "01-24 2027-01-24",
  ]);
  s.settings.cycleStartDay = 1;
  assert.deepEqual(names("2026-12"), ["12-24 2026-12-24", "12-25 2026-12-25", "12-27 Pay"]);
  // What was missed before the cycle still has to be paid in it, once.
  const { late } = plannedInCycle(s, "2027-01", "2027-01-03");
  assert.deepEqual(late.map((row) => row.name), ["2026-12-24", "2026-12-25", "Pay"]);
  assert.deepEqual(plannedInCycle(s, "2027-02", "2027-01-03").late, []);
});
