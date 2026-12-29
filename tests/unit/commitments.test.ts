import test from "node:test";
import assert from "node:assert/strict";
import { entryForm } from "../../src/application/forms.ts";
import { applyEntry, togglePlan } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { commitmentStats } from "../../src/domain/commitments.ts";
import { recurringForecast } from "../../src/domain/cycles.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { blankState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import type { Workspace } from "../../src/domain/types.ts";

let ids = 0;
const save = (s: Workspace, kind: string, data: EntryInput = {}, id?: string) =>
  applyEntry(s, kind, data, id, () => `plan-${++ids}`);
const base = () =>
  normalizeWorkspace({
    ...blankState(),
    accounts: [
      { id: "bank", name: "Bank", type: "Current account", balance: 1000 },
      { id: "loan", name: "Car loan", type: "Loan", balance: -500, installment: 50 },
      { id: "usd", name: "Dollars", type: "Savings", currency: "USD", balance: 1000 },
    ],
  });
const terms = {
  accountId: "bank",
  category: "Home",
  firstDue: "2026-01-31",
  frequency: "monthly",
  interval: 1,
};
const phone = (data: EntryInput = {}) =>
  save(base(), "installment", { ...terms, name: "Phone", total: 120, count: 4, ...data });
const plan = (s: Workspace) => must(s.installments[0], "installment");
const pay = (s: Workspace, method: string, kind = "installmentPayment", id = plan(s).id) =>
  save(s, kind, { ...entryForm(kind, id, s).values, date: "2026-10-15", method }, id);

test("a payment that was only marked as paid can be taken back", () => {
  let s = pay(pay(phone(), "manual"), "manual");
  assert.throws(() => save(s, "deleteInstallment", {}, plan(s).id), /payment history/);
  s = save(s, "undoInstallmentPayment", { index: 1 }, plan(s).id);
  assert.deepEqual(plan(s).payments.map((p) => p.index), [0]);
  assert.equal(commitmentStats(s, plan(s), "installment").due, "2026-02-28");
  assert.throws(
    () => save(s, "undoInstallmentPayment", { index: 1 }, plan(s).id),
    /Payment not found/,
  );
  s = save(s, "undoInstallmentPayment", { index: "0" }, plan(s).id);
  assert.equal(save(s, "deleteInstallment", {}, plan(s).id).installments.length, 0);
  assert.deepEqual(s.accounts, base().accounts);
});

test("a payment with a transaction is taken back by deleting the transaction", () => {
  let s = pay(phone(), "transaction");
  assert.throws(
    () => save(s, "undoInstallmentPayment", { index: 0 }, plan(s).id),
    /Payment not found/,
  );
  s = save(s, "deleteTransaction", {}, must(s.transactions[0], "payment").id);
  assert.equal(plan(s).payments.length, 0);
});

test("a finished installment plan and a cancelled subscription can take a payment back", () => {
  let s = phone({ total: 10, count: 1 });
  s = pay(s, "manual");
  assert.ok(commitmentStats(s, plan(s), "installment").complete);
  s = save(s, "undoInstallmentPayment", { index: 0 }, plan(s).id);
  assert.equal(commitmentStats(s, plan(s), "installment").remaining, 10);

  s = save(base(), "subscription", { ...terms, name: "Music", amount: 3 });
  const id = must(s.subscriptions[0], "subscription").id;
  s = pay(s, "manual", "subscriptionPayment", id);
  s = save(s, "cancelSubscription", {}, id);
  s = save(s, "undoSubscriptionPayment", { index: 0 }, id);
  assert.equal(s.subscriptions[0]?.payments.length, 0);
  assert.equal(s.subscriptions[0]?.status, "cancelled");
  assert.throws(() => save(s, "undoSubscriptionPayment", { index: 0 }, "gone"), /no longer exists/);
});

const rows = (s: Workspace) =>
  recurringForecast(s).rows.map((r) => [r.name, r.type, r.frequency, r.value]);

test("the forecast counts installment plans until they are finished", () => {
  assert.deepEqual(rows(phone()), [["Phone", "expense", "monthly", 30]]);
  assert.equal(recurringForecast(phone()).expenses, 30);
  // Every three months is a third of a payment in a month.
  assert.equal(rows(phone({ interval: 3 }))[0]?.[3], 10);
  // Weekly payments of 30 come to about 130 in a month, but 120 is all there is.
  assert.equal(rows(phone({ frequency: "weekly" }))[0]?.[3], 120);
  assert.equal(rows(phone({ frequency: "weekly", total: 520, count: 52 }))[0]?.[3], 43.482);
  assert.equal(rows(phone({ accountId: "usd", total: 40 }))[0]?.[3], 3.76);
  let s = phone({ total: 20, count: 2 });
  s = pay(pay(s, "manual"), "manual");
  assert.deepEqual(rows(s), []);
});

test("every commitment has one row in the forecast and is counted once", () => {
  let s = phone();
  s = save(s, "subscription", { ...terms, name: "Music", amount: 3 });
  s = save(s, "loanInstallment", {
    loanId: "loan",
    accountId: "bank",
    amount: 50,
    interest: 5,
    nextDue: "2026-10-31",
  });
  const debt = { installment: 100, balance: 300, nextDue: "2026-10-31" };
  s = save(s, "debt", { ...debt, name: "Sam", currency: "USD" });
  s = save(s, "debt", { ...debt, name: "Alex", direction: "lent" });
  s = save(s, "debt", { ...debt, name: "Settled", balance: 100 });
  const settled = must(s.debts[2], "debt").id;
  s = save(
    s,
    "repayment",
    { ...entryForm("repayment", settled, s).values, date: "2026-10-15" },
    settled,
  );
  s = save(s, "recurring", { ...terms, name: "Pay", type: "income", amount: 900, nextDue: "2026-10-31" });
  s = save(s, "recurring", { ...terms, name: "Gym", type: "expense", amount: 9, nextDue: "2026-10-31" });
  s = togglePlan(s, "pause", s.recurring.at(-1)?.id);
  assert.deepEqual(rows(s), [
    ["Car loan installment", "transfer", "monthly", 55],
    ["Pay", "income", "monthly", 900],
    ["Music", "expense", "monthly", 3],
    ["Phone", "expense", "monthly", 30],
    ["Sam", "expense", "monthly", 37.6],
  ]);
  const { rows: all, income, expenses, remaining } = recurringForecast(s);
  assert.equal(new Set(all.map((r) => r.id)).size, all.length);
  assert.deepEqual([income, expenses, remaining], [900, 125.6, 774.4]);
});
