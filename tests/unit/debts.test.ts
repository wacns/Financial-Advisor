import test from "node:test";
import assert from "node:assert/strict";
import { entryForm, followChange } from "../../src/application/forms.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { blankState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import type { Workspace } from "../../src/domain/types.ts";

let ids = 0;
const save = (s: Workspace, kind: string, data: EntryInput = {}, id?: string) =>
  applyEntry(s, kind, data, id, () => `debt-${++ids}`);
const base = (debt: EntryInput = {}) =>
  save(
    normalizeWorkspace({
      ...blankState(),
      accounts: [
        { id: "bank", name: "Bank", type: "Current account", balance: 1000 },
        { id: "usd", name: "Dollars", type: "Savings", currency: "USD", balance: 1000 },
      ],
    }),
    "debt",
    { name: "Car", currency: "USD", balance: 500, installment: 100, nextDue: "2027-01-31", ...debt },
  );
const debt = (s: Workspace) => must(s.debts[0], "debt");
const pay = (s: Workspace, change: EntryInput = {}) =>
  save(
    s,
    "repayment",
    { ...entryForm("repayment", debt(s).id, s).values, date: "2027-01-31", ...change },
    debt(s).id,
  );
const removeLatest = (s: Workspace) =>
  save(s, "deleteTransaction", {}, must(s.transactions[0], "repayment").id);

test("a repayment asks for the total in the account's currency and the principal in the debt's", () => {
  let s = base();
  const form = entryForm("repayment", debt(s).id, s),
    field = (name: string) => must(form.fields.find((f) => f.name === name), name);
  assert.equal(form.values.amount, "37.6");
  assert.equal(form.values.principal, "100");
  assert.equal(field("amount").label, "Total payment (BHD)");
  // The total follows the account, so nothing may fix its currency.
  assert.equal(field("amount").currency, undefined);
  assert.equal(form.values.currency, undefined);
  assert.equal(field("principal").label, "Principal portion (BHD)");
  assert.equal(field("principal").currency, "USD");
  s = pay(s);
  assert.equal(s.accounts[0]?.balance, 962.4);
  assert.equal(debt(s).balance, 400);
});

test("another account changes the suggested total, but never a typed one", () => {
  const s = base(),
    form = entryForm("repayment", debt(s).id, s),
    values = { ...form.values, accountId: "usd" };
  assert.equal(followChange(form, values, "accountId", new Set(["accountId"])).amount, "100");
  assert.equal(
    followChange(form, { ...values, amount: "50" }, "accountId", new Set(["amount", "accountId"])).amount,
    "50",
  );
  const drafted = entryForm("repayment", debt(s).id, s, { draft: { accountId: "usd" } });
  assert.equal(drafted.values.amount, "100");
});

test("the suggested repayment can always be saved, also when converting rounds it", () => {
  for (const installment of [100.5, 101, 1000.001, 333.333]) {
    const s = pay(base({ currency: "INR", balance: 5000, installment }));
    assert.equal(debt(s).balance, Math.round((5000 - installment) * 1000) / 1000);
  }
  assert.throws(() => pay(base(), { principal: 100.1 }), /cannot exceed the total/);
});

test("a schedule paid from an account in another currency suggests the converted amount", () => {
  let s = save(base(), "recurring", {
    name: "Storage",
    type: "expense",
    category: "Utilities",
    amount: 3.76,
    accountId: "bank",
    frequency: "monthly",
    nextDue: "2027-01-31",
  });
  const form = entryForm("record", must(s.recurring[0], "schedule").id, s);
  assert.equal(form.values.amount, "3.76");
  assert.equal(
    followChange(form, { ...form.values, accountId: "usd" }, "accountId", new Set(["accountId"])).amount,
    "10",
  );
  s = save(s, "subscription", {
    name: "Music",
    amount: 3.76,
    category: "Utilities",
    accountId: "bank",
    firstDue: "2027-01-31",
    frequency: "monthly",
  });
  const plan = entryForm("subscriptionPayment", must(s.subscriptions[0], "subscription").id, s);
  assert.equal(
    followChange(plan, { ...plan.values, accountId: "usd" }, "accountId", new Set(["accountId"])).amount,
    "10",
  );
});

test("deleting the latest repayment makes that month due again", () => {
  let s = pay(pay(base()));
  assert.equal(debt(s).nextDue, "2027-03-31");
  const [february, january] = s.transactions;
  // An older repayment leaves the month after the latest one due.
  assert.equal(
    debt(save(s, "deleteTransaction", {}, must(january, "January").id)).nextDue,
    "2027-03-31",
  );
  s = save(s, "deleteTransaction", {}, must(february, "February").id);
  assert.equal(debt(s).nextDue, "2027-02-28");
  assert.equal(debt(s).balance, 400);
  // Its replacement is for the same month, and the months after it are unchanged.
  s = pay(s);
  assert.equal(s.transactions[0]?.scheduledFor, "2027-02-28");
  assert.equal(debt(s).nextDue, "2027-03-31");
  assert.equal(debt(removeLatest(removeLatest(s))).nextDue, "2027-01-31");
});

test("deleting a repayment keeps a due date that someone chose afterwards", () => {
  let s = pay(base());
  s = save(s, "editDebt", { ...debt(s), nextDue: "2027-06-15" }, debt(s).id);
  assert.equal(debt(removeLatest(s)).nextDue, "2027-06-15");
  // A repayment from an older backup may not say which month it was for.
  s = pay(base());
  delete must(s.transactions[0], "repayment").scheduledFor;
  assert.equal(debt(removeLatest(s)).nextDue, "2027-02-28");
});

test("a debt follows the day of the month it was moved to", () => {
  let s = pay(base());
  assert.equal(debt(s).nextDue, "2027-02-28");
  // Another change keeps the last day of every month.
  s = save(s, "editDebt", { ...debt(s), name: "Family car" }, debt(s).id);
  assert.equal(debt(pay(s)).nextDue, "2027-03-31");
  s = save(s, "editDebt", { ...debt(s), nextDue: "2027-02-10" }, debt(s).id);
  assert.equal(debt(pay(s)).nextDue, "2027-03-10");
});
