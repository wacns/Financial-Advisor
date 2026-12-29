import test from "node:test";
import assert from "node:assert/strict";
import { entryForm, followChange, valuesToSave } from "../../src/application/forms.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { copyTransaction } from "../../src/domain/ledger.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { blankState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import type { Workspace } from "../../src/domain/types.ts";

let ids = 0;
const save = (s: Workspace, kind: string, data: EntryInput = {}, id?: string) =>
  applyEntry(s, kind, data, id, () => `transfer-${++ids}`);
/** Two dinar accounts and a dollar account, which starts at 0.376 dinars for a dollar. */
const base = () =>
  normalizeWorkspace({
    ...blankState(),
    accounts: [
      { id: "bank", name: "Bank", type: "Current account", balance: 1000, rewardRate: 2 },
      { id: "cash", name: "Cash", type: "Cash", balance: 100 },
      { id: "usd", name: "Dollars", type: "Savings", currency: "USD", balance: 100 },
      { id: "kwd", name: "Dinars", type: "Savings", currency: "KWD", balance: 100 },
    ],
  });
const balances = (s: Workspace) =>
  Object.fromEntries(s.accounts.map((a) => [a.id, a.balance]));
const first = (s: Workspace) => must(s.transactions[0], "transaction");
const move = (data: EntryInput) =>
  save(base(), "transfer", {
    accountId: "bank",
    amount: 10,
    date: "2026-10-15",
    name: "Move",
    ...data,
  });
/** Opens the edit form, changes it and saves it, as a person would. */
const edit = (s: Workspace, change: EntryInput) => {
  const form = entryForm("editTransaction", first(s).id, s);
  return save(s, "editTransaction", { ...form.values, ...change }, first(s).id);
};

test("a transfer in one currency always arrives in full", () => {
  let s = move({ toAccountId: "cash", received: 7 });
  assert.equal(first(s).received, 10);
  s = edit(s, { amount: "25" });
  assert.equal(first(s).received, 25);
  assert.deepEqual(balances(s), { bank: 975, cash: 125, usd: 100, kwd: 100 });
  // The record itself, sent back with one change.
  s = save(s, "editTransaction", { ...first(s), amount: 30 }, first(s).id);
  assert.equal(balances(s).cash, 130);

  const wrong = normalizeWorkspace(s);
  first(wrong).received = 7;
  must(wrong.accounts[1], "cash").balance = 107;
  assert.equal(balances(edit(wrong, { note: "Checked" })).cash, 130);
});

test("a copied or saved transfer never carries the old received amount", () => {
  let s = move({ toAccountId: "cash" });
  s = save(s, "template", { transactionId: first(s).id, name: "Weekly" });
  for (const record of [copyTransaction(first(s)), must(s.templates[0], "template").record]) {
    const form = entryForm("transfer", undefined, s, { draft: { ...record, date: "2026-10-20" } }),
      next = save(s, "transfer", { ...form.values, amount: "40" });
    assert.equal(first(next).received, 40);
    assert.equal(balances(next).cash, 150);
  }
  s = move({ toAccountId: "usd", received: 26 });
  const form = entryForm("transfer", undefined, s, { draft: copyTransaction(first(s)) });
  assert.equal(form.values.received, "");
  assert.equal(first(save(s, "transfer", { ...form.values, amount: "3.76" })).received, 10);
});

test("editing an exchange works out the received amount again when the amount changes", () => {
  // Worked out by the saved rates, so the form leaves it to them.
  let s = move({ toAccountId: "usd", amount: 3.76 });
  assert.equal(entryForm("editTransaction", first(s).id, s).values.received, "");
  assert.equal(first(edit(s, { note: "Checked" })).received, 10);
  assert.equal(first(edit(s, { amount: "7.52" })).received, 20);

  // Typed from a bank statement: kept until the amount or an account changes.
  s = move({ toAccountId: "usd", amount: 3.76, received: 9.9 });
  assert.equal(entryForm("editTransaction", first(s).id, s).values.received, 9.9);
  assert.equal(first(edit(s, { note: "Checked" })).received, 9.9);
  assert.equal(first(edit(s, { amount: "7.52" })).received, 20);
  assert.equal(first(edit(s, { amount: "7.52", received: "19.8" })).received, 19.8);
  assert.equal(first(edit(s, { toAccountId: "kwd" })).received, 3.082);
  assert.equal(first(edit(s, { toAccountId: "cash" })).received, 3.76);
  assert.deepEqual(balances(edit(s, { amount: "7.52" })), { bank: 992.48, cash: 100, usd: 120, kwd: 100 });
  // Without the field, an unrelated change keeps what is stored.
  const { received: _received, ...rest } = first(s);
  assert.equal(first(save(s, "editTransaction", { ...rest, note: "Checked" }, rest.id)).received, 9.9);
});

test("the form empties a received amount that no longer fits, and keeps one that is typed again", () => {
  const s = move({ toAccountId: "usd", amount: 3.76, received: 9.9 }),
    form = entryForm("editTransaction", first(s).id, s),
    touched = new Set(["amount"]);
  let values = followChange(form, { ...form.values, amount: "3.8" }, "amount", touched);
  assert.equal(values.received, "");
  // The amount was the mistake; the received amount was right all along.
  touched.add("received");
  values = followChange(form, { ...values, received: "9.9" }, "received", touched);
  assert.equal(followChange(form, values, "amount", touched).received, "9.9");
  const saved = first(save(s, "editTransaction", valuesToSave(form, values, touched), first(s).id));
  assert.equal(saved.amount, 3.8);
  assert.equal(saved.received, 9.9);
  assert.ok(!("typed" in saved));
});

test("a scheduled exchange records what fits the amount that was paid", () => {
  let s = save(base(), "recurring", {
    name: "Savings",
    type: "transfer",
    amount: 3.76,
    received: 9.9,
    category: "Other",
    accountId: "bank",
    toAccountId: "usd",
    frequency: "monthly",
    nextDue: "2026-10-15",
  });
  const plan = must(s.recurring[0], "schedule"),
    pay = (state: Workspace, change: EntryInput) => {
      const form = entryForm("record", plan.id, state);
      return first(save(state, "record", { ...form.values, date: "2026-10-15", ...change }, plan.id));
    };
  assert.equal(pay(s, {}).received, 9.9);
  assert.equal(pay(s, { amount: "7.52" }).received, 20);
  assert.equal(pay(s, { amount: "7.52", received: "19.8" }).received, 19.8);
  s = save(s, "recurring", { ...entryForm("recurring", plan.id, s).values, amount: "7.52" }, plan.id);
  assert.equal(pay(s, {}).received, 20);
});

test("reward points follow the amount unless someone typed them", () => {
  const buy = (data: EntryInput) =>
    save(base(), "transaction", {
      type: "expense",
      accountId: "bank",
      category: "Shopping",
      name: "Shoes",
      amount: 10,
      date: "2026-10-15",
      ...data,
    });
  let s = buy({});
  assert.equal(first(s).rewardPoints, 20);
  assert.equal(first(edit(s, { amount: "15" })).rewardPoints, 30);
  assert.equal(first(edit(s, { accountId: "cash" })).rewardPoints, 0);
  assert.equal(first(save(s, "editTransaction", { ...first(s), amount: 15 }, first(s).id)).rewardPoints, 30);
  const { rewardPoints: _points, ...rest } = first(s);
  assert.equal(first(save(s, "editTransaction", { ...rest, amount: 15 }, rest.id)).rewardPoints, 30);
  const copied = entryForm("transaction", undefined, s, { draft: copyTransaction(first(s)) });
  assert.equal(first(save(s, "transaction", { ...copied.values, amount: "15" })).rewardPoints, 30);

  s = buy({ rewardPoints: "5" });
  assert.equal(first(edit(s, { amount: "15" })).rewardPoints, 5);
  assert.equal(first(edit(s, { amount: "15", rewardPoints: "" })).rewardPoints, 30);
  assert.equal(first(edit(s, { amount: "15", rewardPoints: "7" })).rewardPoints, 7);
});

test("a new transfer starts with two different accounts", () => {
  const s = base(),
    values = (draft?: Record<string, unknown>) =>
      entryForm("transfer", undefined, s, draft ? { draft } : {}).values;
  assert.deepEqual([values().accountId, values().toAccountId], ["bank", "cash"]);
  s.settings.defaultAccountId = "cash";
  assert.deepEqual([values().accountId, values().toAccountId], ["cash", "bank"]);
  assert.equal(values({ accountId: "bank" }).toAccountId, "cash");
});

test("an expense that was a transfer leaves nothing behind in the other account", () => {
  const s = edit(move({ toAccountId: "usd", received: 26 }), { type: "expense", category: "Shopping" });
  assert.deepEqual(balances(s), { bank: 990, cash: 100, usd: 100, kwd: 100 });
  assert.equal(first(s).toAccountId, undefined);
  assert.equal(first(s).received, undefined);
});
