import { test } from "node:test";
import assert from "node:assert/strict";
import { entryForm } from "../../src/application/forms.ts";
import { alreadyDone, applyAgain, check, entryStep, firstTime, sameData, undoStep } from "../../src/application/sync-changes.ts";
import { changeName } from "../../src/application/sync-notices.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { categoryPaths, incomeCategory } from "../../src/domain/categories.ts";
import { commitmentStats } from "../../src/domain/commitments.ts";
import { clone, collectionKeys, normalizeWorkspace } from "../../src/domain/model.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { blankState, categories, demoState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import { setDisplayPreferences } from "../../src/locale.ts";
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
  for (const key of ["accounts", "budgets", "cycleBudgets", "goals", "recurring", "templates", "payees", "tags", "warranties"] as const)
    assert.ok(sameData(after[key], before[key]), key);
  assert.ok(sameData(after.debts, before.debts.filter((debt) => debt.balance > 0)), "debts");
  const { categories: _, incomeCategory: __, ...rest } = before.settings,
    { categories: ___, incomeCategory: ____, ...left } = after.settings;
  assert.ok(sameData(left, rest), "settings");
  assert.deepEqual(
    after.projects.map(({ documents, ...project }) => ({ ...project, documents: documents.map(({ transactionId: _, ...file }) => file) })),
    before.projects.map(({ documents, ...project }) => ({ ...project, documents: documents.map(({ transactionId: _, ...file }) => file) })),
  );
  // What was on screen is not touched, and a second time changes nothing more.
  assert.ok(sameData(before, copy));
  assert.ok(sameData(newStart(after), after));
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
  assert.ok(sameData(after.settings, { ...settings, language: "ar", theme: "dark", motion: false }));
  assert.ok(sameData(clearAll(after), after));
  // The app goes on from there.
  assert.equal(save(after, "account", { name: "Bank", type: "Current account", balance: 5 }).accounts.length, 1);
});
test("starting fresh is worked out again on what another device saved, and never counts as done before", () => {
  const s = normalizeWorkspace(demoState());
  for (const kind of ["newStart", "clearAll"] as const) {
    const { change, next } = firstTime(s, entryStep(kind, {}), source);
    assert.equal(alreadyDone(s, change), false);
    let other = save(s, "account", { name: "New", type: "Cash", balance: 7 });
    other = save(other, "transaction", { name: "Taxi", type: "expense", amount: 2, category: "Transport", accountId: "current", date: "2026-12-20" });
    const again = check(applyAgain(other, change, source.uuid));
    assert.deepEqual(again.transactions, []);
    if (kind === "clearAll") assert.ok(sameData(again, next));
    else assert.ok(sameData(again.accounts, other.accounts), "the balances of the other device");
  }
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
test("a notice calls it by its name in both languages", () => {
  const s = normalizeWorkspace(demoState()),
    t = (text: string) => text;
  try {
    for (const [language, start, clear] of [["en", "New start", "Clear all"], ["ar", "بداية جديدة", "مسح الكل"]] as const) {
      setDisplayPreferences({ ...s.settings, language });
      const name = (kind: string) => {
        const { change } = firstTime(s, entryStep(kind, {}), source);
        return changeName({ ...change, type: change.step.type }, t).replace(/[\u2066-\u2069]/g, "");
      };
      assert.deepEqual([name("newStart"), name("clearAll")], [start, clear]);
    }
  } finally {
    setDisplayPreferences(s.settings);
  }
});
