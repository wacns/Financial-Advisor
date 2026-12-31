import { test } from "node:test";
import assert from "node:assert/strict";
import { entryForm } from "../../src/application/forms.ts";
import { check, entryStep, firstTime, sameData, undoStep } from "../../src/application/sync-changes.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { categoryPaths, incomeCategory } from "../../src/domain/categories.ts";
import { commitmentStats } from "../../src/domain/commitments.ts";
import { accumulatedSavings, cycleRange, finishedCycles } from "../../src/domain/cycles.ts";
import { startFresh } from "../../src/domain/fresh.ts";
import { importCSV } from "../../src/domain/imports.ts";
import { milestonePaid } from "../../src/domain/milestones.ts";
import { clone, collectionKeys, normalizeWorkspace } from "../../src/domain/model.ts";
import { milestoneStatus, projectTotals } from "../../src/domain/projects.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { blankState, categories, demoState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import { bahrainDate } from "../../src/locale.ts";
import { upcomingPayments } from "../../src/planning.ts";
import { fullWorkspace } from "../e2e/full-workspace.ts";
import { base, submit } from "./filled.ts";

let ids = 0;
const source = { uuid: () => `fresh-${++ids}`, now: () => Date.parse("2026-12-20T09:00:00Z") },
  save = (s: Workspace, kind: string, data: EntryInput = {}, id?: string) => applyEntry(s, kind, data, id, source.uuid),
  newStart = (s: Workspace) => check(save(s, "newStart")),
  clearAll = (s: Workspace) => check(save(s, "clearAll")),
  first = <T>(list: readonly T[]) => must(list[0], "first");
/** A plan with some of its payments made, the way the forms make them. */
function plan(kind: "subscription" | "installment", more: EntryInput, payments: ("transaction" | "manual")[]) {
  let s = save(base(), kind, {
    name: "Plan",
    accountId: "bank",
    category: "Home",
    frequency: "monthly",
    interval: 1,
    firstDue: "2026-01-31",
    ...(kind === "subscription" ? { amount: 3 } : { total: 100, count: 3 }),
    ...more,
  });
  const { id } = first<{ id: string }>(s[`${kind}s`]);
  for (const method of payments)
    s = save(s, `${kind}Payment`, { ...entryForm(`${kind}Payment`, id, s).values, method }, id);
  return s;
}

test("a new start takes the history and leaves balances, debts, budgets and settings as they are", () => {
  const before = fullWorkspace(),
    copy = clone(before),
    after = newStart(before);
  assert.ok(before.transactions.length > 0);
  assert.deepEqual(after.transactions, []);
  for (const key of ["budgets", "cycleBudgets", "goals", "recurring", "templates", "payees", "warranties"] as const)
    assert.ok(sameData(after[key], before[key]), key);
  assert.ok(sameData(after.accounts.map(({ pointsBefore: _, ...account }) => account), before.accounts), "accounts");
  assert.ok(sameData(after.tags.slice(0, before.tags.length), before.tags), "tags");
  assert.ok(sameData(after.debts, before.debts.filter((debt) => debt.balance > 0)), "debts");
  const { categories: _, incomeCategory: __, ...rest } = before.settings,
    { categories: ___, incomeCategory: ____, freshStart, ...left } = after.settings;
  assert.ok(sameData(left, rest), "settings");
  assert.equal(freshStart?.since, bahrainDate());
  const setUp = ({ documents, milestones, ...project }: Workspace["projects"][number]) => ({
    ...project,
    documents: documents.map(({ transactionId: _, ...file }) => file),
    milestones: milestones.map(({ paidBefore: _, ...milestone }) => milestone),
  });
  assert.deepEqual(after.projects.map(setUp), before.projects.map(setUp));
  // What was on screen is not touched, and there is nothing left to remove.
  assert.ok(sameData(before, copy));
  assert.ok(sameData(startFresh(after, "newStart"), after));
});
test("what only the transactions told and what is not history stays after a new start", () => {
  let s = fullWorkspace();
  const account = first(s.accounts);
  account.rewardRate = 1.5;
  for (const [name, labels] of [["Hotel", "Trip, work"], ["Bag", "Trip"]] as const)
    s = save(s, "transaction", { name, type: "expense", amount: 60, category: "Travel", accountId: account.id, date: "2026-10-15", labels });
  const owed = s.projects.map((p) => projectTotals(s, p).owed),
    paid = (state: Workspace) => state.projects.map((p) => p.milestones.map((m) => [milestonePaid(state, p, m), milestoneStatus(state, p, m) === "Paid"]));
  assert.ok(paid(s).flat().some(([amount]) => Number(amount) > 0));
  // The second time adds to the first.
  let after = newStart(s);
  for (const round of [180, 270]) {
    assert.equal(after.accounts.find(({ id }) => id === account.id)?.pointsBefore, round);
    assert.deepEqual(after.projects.map((p) => projectTotals(after, p).owed), owed);
    assert.deepEqual(paid(after), paid(s));
    assert.deepEqual(after.tags.map(({ name }) => name.toLowerCase()).filter((name) => ["trip", "work"].includes(name)).sort(), ["trip", "work"]);
    after = save(after, "transaction", { name: "Hotel", type: "expense", amount: 60, category: "Travel", accountId: account.id, date: "2026-10-15" });
    after = newStart(after);
  }
  // What was paid before still counts when a milestone is edited, and it cannot be paid again.
  const project = must(after.projects.find((p) => p.milestones.some((m) => m.paidBefore === m.amount)), "project"),
    milestone = must(project.milestones.find((m) => m.paidBefore === m.amount), "milestone"),
    form = { ...milestone, projectId: project.id };
  assert.throws(() => save(after, "projectMilestone", { ...form, amount: milestone.amount / 2 }, milestone.id), /less than payments/);
  const renamed = check(save(after, "projectMilestone", { ...form, name: "Renamed" }, milestone.id));
  assert.deepEqual(paid(renamed).flat().length, paid(after).flat().length);
  assert.deepEqual(renamed.projects.map((p) => projectTotals(renamed, p).owed), owed);
  assert.throws(
    () => save(after, "projectDeleteItem", { projectId: project.id, collection: "milestones" }, milestone.id),
    /paid before your new start/,
  );
  assert.throws(
    () => save(after, "projectPayment", { projectId: project.id, milestoneId: milestone.id, accountId: account.id, amount: 1, date: "2026-10-15" }),
    /exceeds the remaining/,
  );
});
test("a file with rows from before a new start says so, as the balance has them already", () => {
  const file = (rows: string[]) => ["date,type,amount,name", ...rows].join("\n"),
    first = ["2025-12-05,expense,100,Rent", "2025-12-10,expense,50,Food"],
    today = bahrainDate(),
    all = file([...first, `${today},expense,10,Taxi`]),
    before = importCSV(check(normalizeWorkspace(base())), file(first), "bank"),
    at = (state: Workspace) => state.accounts.find(({ id }) => id === "bank")?.balance ?? 0,
    result = ({ added, skipped, older, state }: ReturnType<typeof importCSV>) => [added, skipped, older, at(state)];
  // Without a new start, only what is there already is left out.
  const was = at(before.state);
  assert.deepEqual(result(importCSV(before.state, all, "bank")), [1, 2, 0, was - 10]);
  const after = newStart(before.state);
  assert.deepEqual(result(importCSV(after, all, "bank")), [3, 0, 3, was - 160]);
  assert.deepEqual(result(importCSV(after, all, "bank", undefined, true)), [0, 0, 3, was]);
  // Anything after that day is new.
  must(after.settings.freshStart, "marker").since = "2025-12-09";
  assert.deepEqual(result(importCSV(after, all, "bank", undefined, true)), [2, 0, 1, was - 60]);
});
test("a cycle whose spending went with a new start does not look like savings", () => {
  const entry = { limit: 900, weeks: [225, 225, 225, 225], include: [], exclude: [], categoryMode: "all" },
    s = check(normalizeWorkspace({
      ...base(),
      cycleBudgets: ["2025-11", "2025-12"].map((key) => ({
        ...entry, id: key, name: key, key, currency: "BHD", day: 1, ...cycleRange({ settings: { cycleStartDay: 1 } }, key), children: [],
      })),
    })),
    spent = save(s, "transaction", { name: "Rent", type: "expense", amount: 880, category: "Home", accountId: "bank", date: "2025-11-15" });
  assert.deepEqual(accumulatedSavings(spent).map(({ key, amount }) => [key, amount]), [["2025-11", 20], ["2025-12", 900]]);
  const after = newStart(spent);
  assert.equal(after.cycleBudgets.length, 2);
  assert.deepEqual([accumulatedSavings(after), finishedCycles(after)], [[], []]);
  // Later cycles count again, and so does everything after the undo.
  after.settings.freshStart = { id: "earlier", since: "2025-12-01" };
  assert.deepEqual(accumulatedSavings(after).map(({ key }) => key), ["2025-12"]);
});
test("after a new start every plan asks for the same payment on the same day", () => {
  for (const s of [
    fullWorkspace(),
    plan("subscription", {}, ["transaction", "manual"]),
    // The 31st is behind a 28 February, and only the first date still knows it.
    plan("subscription", {}, ["transaction"]),
    plan("subscription", { firstDue: "2024-02-29", frequency: "yearly" }, ["transaction", "transaction"]),
    plan("subscription", { firstDue: "2026-03-15", frequency: "weekly", interval: 2 }, ["manual", "transaction", "transaction"]),
    plan("subscription", { firstDue: "2026-03-15", frequency: "daily", interval: 10 }, []),
    plan("installment", {}, ["transaction", "manual"]),
  ]) {
    const after = newStart(s),
      today = "2026-12-20",
      ahead = (state: Workspace) => upcomingPayments(state).map(({ nextDue, amount, name }) => [nextDue, amount, name]);
    assert.deepEqual(ahead(after), ahead(s));
    for (const was of s.subscriptions) {
      const is = must(after.subscriptions.find(({ id }) => id === was.id), was.name),
        [a, b] = [commitmentStats(s, was, "subscription", today), commitmentStats(after, is, "subscription", today)];
      assert.deepEqual([b.due, b.amount, b.overdue, b.monthly, is.status], [a.due, a.amount, a.overdue, a.monthly, was.status]);
      assert.deepEqual([is.payments, b.paid, b.number], [[], 0, 1]);
    }
    for (const was of s.installments) {
      const stats = commitmentStats(s, was, "installment", today),
        is = after.installments.find(({ id }) => id === was.id);
      if (stats.complete) assert.equal(is, undefined);
      else assert.deepEqual(commitmentStats(after, must(is, was.name), "installment", today), stats);
    }
  }
});
test("a subscription without payments left can go on, be paid, paused and deleted", () => {
  let s = newStart(plan("subscription", {}, ["transaction"]));
  const { id } = first(s.subscriptions);
  assert.equal(commitmentStats(s, first(s.subscriptions), "subscription").due, "2026-02-28");
  s = submit(s, "subscriptionPayment", id);
  assert.equal(commitmentStats(s, first(s.subscriptions), "subscription").due, "2026-03-31");
  assert.equal(s.transactions.length, 1);
  s = newStart(s);
  assert.equal(save(s, "deleteSubscription", {}, id).subscriptions.length, 0);
});
test("a payment of a plan that is left without its expense can still be taken back", () => {
  const s = newStart(plan("installment", {}, ["transaction", "transaction"])),
    { id, payments } = first(s.installments);
  assert.deepEqual(payments.map(({ method, transactionId }) => [method, transactionId]), [["manual", null], ["manual", null]]);
  const back = check(save(s, "undoInstallmentPayment", { index: 1 }, id));
  assert.equal(commitmentStats(back, first(back.installments), "installment").remaining, 66.667);
  assert.equal(first(back.accounts).balance, first(s.accounts).balance);
});
test("what is paid off goes with a new start", () => {
  let s = plan("installment", {}, ["transaction", "manual", "transaction"]);
  s = save(s, "debt", { name: "Sam", balance: 30, installment: 30, nextDue: "2026-10-31" });
  s = save(s, "debt", { name: "Alex", balance: 50, installment: 10, nextDue: "2026-10-31" });
  s = submit(s, "repayment", must(s.debts.find(({ name }) => name === "Sam"), "Sam").id);
  const after = newStart(s);
  assert.deepEqual(after.installments, []);
  assert.deepEqual(after.debts.map(({ name, balance }) => [name, balance]), [["Alex", 50]]);
  assert.ok(sameData(after.accounts, s.accounts));
});
test("a category that only transactions name stays, and one that was deleted does not come back", () => {
  let s = save(base(), "transaction", { name: "Vet", type: "expense", amount: 5, category: "Pets", accountId: "bank", date: "2026-10-15" });
  // An imported record still names it.
  s = save(s, "deleteCategory", {}, "Entertainment");
  s = save(s, "transaction", { name: "Film", type: "expense", amount: 5, category: "Entertainment", accountId: "bank", date: "2026-10-15" });
  assert.ok(!s.settings.categories.includes("Pets"));
  const after = newStart(s);
  assert.ok(categoryPaths(after).includes("Pets"));
  assert.ok(!categoryPaths(after).includes("Entertainment"));
  assert.deepEqual(
    categoryPaths(after).sort(),
    categoryPaths(s).filter((path) => path !== "Entertainment").sort(),
  );
});
test("income goes where it went before, also when only its history tells", () => {
  const s = normalizeWorkspace({ ...base(), settings: { ...base().settings } });
  // As version 1.8.0 leaves it after two changes to the category.
  s.settings.hiddenCategories = ["Income", "Debts & loans"];
  s.settings.categories = [...categories.filter((path) => !["Income", "Debts & loans"].includes(path)), "Loans", "Earnings"];
  const paid = save(s, "transaction", { name: "Pay", type: "income", amount: 5, category: "Earnings", accountId: "bank", date: "2026-10-15" });
  assert.equal(incomeCategory(paid), "Earnings");
  assert.equal(incomeCategory(newStart(paid)), "Earnings");
});
test("clearing everything leaves only how the app looks", () => {
  const s = fullWorkspace();
  Object.assign(s.settings, { language: "ar", theme: "dark", motion: false, base: "USD", cycleStartDay: 27 });
  const after = clearAll(s),
    { settings } = normalizeWorkspace(blankState());
  for (const key of collectionKeys) assert.deepEqual(after[key], [], key);
  assert.ok(sameData({ ...after.settings, freshStart: undefined }, { ...settings, language: "ar", theme: "dark", motion: false }));
  assert.ok(sameData(startFresh(after, "clearAll"), after));
  // That someone has no category for income, which is not the same as nothing said about it.
  const none = save(save(check(normalizeWorkspace(base())), "deleteCategory", {}, "Income"), "transaction", {
      name: "Pay", type: "income", amount: 5, category: "Freelance", accountId: "bank", date: "2026-10-15",
    }),
    { change, next } = firstTime(none, entryStep("clearAll", {}), source),
    back = firstTime(next, undoStep(change, none, next), source).next;
  assert.deepEqual([none.settings.incomeCategory, back.settings.incomeCategory], ["", ""]);
  assert.ok(sameData(back, none));
  // The app goes on from there.
  assert.equal(save(after, "account", { name: "Bank", type: "Current account", balance: 5 }).accounts.length, 1);
});
test("thousands of records go and come back in a moment, with what was saved in between", () => {
  const s = normalizeWorkspace(demoState()),
    expense = must(s.transactions.find(({ type }) => type === "expense"), "expense");
  s.transactions = Array.from({ length: 5000 }, (_, i) => ({ ...expense, id: `t${i}`, name: `Expense ${i}` }));
  for (const kind of ["newStart", "clearAll"]) {
    const started = performance.now(),
      { change, next } = firstTime(s, entryStep(kind, {}), source),
      undo = undoStep(change, s, next);
    assert.ok(sameData(firstTime(next, undo, source).next, s), kind);
    const later = save(next, "account", { name: "Later", type: "Cash", balance: 7 }),
      both = firstTime(later, undo, source).next;
    assert.equal(both.transactions.length, 5000);
    assert.equal(both.accounts.length, s.accounts.length + 1);
    // It takes a tenth of this. Comparing every record with every other took many times as long.
    assert.ok(performance.now() - started < 5000, `${kind}: ${performance.now() - started} ms`);
  }
});
