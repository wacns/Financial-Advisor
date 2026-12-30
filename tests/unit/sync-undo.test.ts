import { test } from "node:test";
import assert from "node:assert/strict";
import { entryForm } from "../../src/application/forms.ts";
import { applyAgain, entryStep, firstTime, sameData, undoStep } from "../../src/application/sync-changes.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { incomeCategory } from "../../src/domain/categories.ts";
import { clone, normalizeWorkspace } from "../../src/domain/model.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { undoDelete } from "../../src/domain/undo.ts";
import { blankState, categories } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";

let ids = 0;
const uuid = () => `undo-${++ids}`,
  day = "2026-10-15",
  save = (s: Workspace, kind: string, data: EntryInput = {}, id?: string) => applyEntry(s, kind, data, id, uuid);
type Entry = [kind: string, data: EntryInput, id: string];

/** Records of every kind that can be deleted, tied to each other where the app ties them. */
function full() {
  let s = normalizeWorkspace({
    ...blankState(),
    accounts: [
      { id: "bank", name: "Bank", type: "Current account", balance: 1000, rewardRate: 1 },
      { id: "usd", name: "Dollars", type: "Savings", currency: "USD", balance: 500 },
      { id: "loan", name: "Car loan", type: "Loan", balance: -500, installment: 50 },
      { id: "spare", name: "Spare", type: "Cash", balance: 5 },
    ],
  });
  const add = (kind: string, data: EntryInput, id?: string) => {
      s = save(s, kind, data, id);
    },
    pay = (kind: string, id: string) => add(kind, { ...entryForm(kind, id, s).values, date: day }, id),
    expense = { type: "expense", accountId: "bank", category: "Home", date: day },
    plan = { ...expense, firstDue: day, frequency: "monthly", interval: 1 };
  for (const name of ["Alex", "Robin"]) add("payee", { name, role: "both" });
  for (const name of ["Trip", "Work"]) add("tag", { name, color: "#23566d" });
  add("category", { name: "Pets", color: "#23566d", icon: "◆" });
  for (const name of ["Bike", "Car"]) add("goal", { name, target: 100, saved: 5 });
  for (const category of ["Home", "Transport"]) add("budget", { category, limit: 50 });
  add("project", { name: "Kitchen", budget: 200, startDate: "2026-10-01" });
  const project = must(s.projects[0], "project").id,
    kitchen = () => must(s.projects[0], "project"),
    context = { projectId: project };
  for (const name of ["Works", "Spare"]) add("projectCategory", { ...context, name, budget: 90 });
  add("projectContract", {
    ...context,
    name: "Painter",
    original: 50,
    categoryId: must(kitchen().categories[0], "category").id,
  });
  const contractId = must(kitchen().contracts[0], "contract").id;
  add("projectVariation", { ...context, contractId, name: "More", amount: 5, date: day }, contractId);
  for (const name of ["Deposit", "Rest"]) add("projectMilestone", { ...context, contractId, name, amount: 20, due: day });
  add("projectPayment", {
    ...context,
    milestoneId: must(kitchen().milestones[0], "milestone").id,
    accountId: "bank",
    amount: 10,
    date: day,
  });
  add("projectDocument", {
    ...context,
    name: "Invoice",
    file: "data:text/plain;base64,SGVsbG8=",
    transactionId: must(s.transactions[0], "payment").id,
  });
  for (let i = 0; i < 9; i++) add("transaction", { ...expense, name: `Paint ${i}`, amount: 10 + i });
  add("transfer", { accountId: "bank", toAccountId: "usd", amount: 3.76, date: day, name: "Move" });
  add("template", { transactionId: must(s.transactions[0], "transfer").id, name: "Monthly move" });
  add("subscription", { ...plan, name: "Music", amount: 3 });
  const music = must(s.subscriptions[0], "subscription").id;
  pay("subscriptionPayment", music);
  add("installment", { ...plan, name: "Phone", total: 100, count: 3 });
  const phone = must(s.installments[0], "installment").id;
  for (let i = 0; i < 2; i++) pay("installmentPayment", phone);
  add("installment", { ...plan, name: "Unpaid", total: 100, count: 3 });
  add("subscription", { ...plan, name: "Unused", amount: 3 });
  add("debt", { name: "Sam", currency: "USD", balance: 300, installment: 100, nextDue: "2026-10-31" });
  const debt = must(s.debts[0], "debt").id;
  for (let i = 0; i < 2; i++) pay("repayment", debt);
  add("debt", { name: "Alex", balance: 30, installment: 10, nextDue: day });
  add("loanInstallment", { loanId: "loan", accountId: "bank", amount: 50, interest: 5, nextDue: day });
  const loan = must(s.recurring[0], "schedule").id;
  for (let i = 0; i < 2; i++) pay("record", loan);
  add("recurring", { ...expense, name: "Gym", amount: 25, frequency: "monthly", nextDue: day });
  add("warranty", { name: "Laptop", purchased: "2026-01-01", expires: "2027-01-01" });
  for (const [name, key] of [["October", "2026-10"], ["November", "2026-11"]] as const)
    add("cycleBudget", { name, key, currency: "BHD", limit: 100 });
  const budget = must(s.cycleBudgets[0], "cycle budget").id;
  add("subBudget", { parentId: budget, name: "Home", limit: 40, categoryMode: "selected", include: "Home" });
  add("defaultAccount", { accountId: "spare" });
  const items = (collection: string, rows: readonly { id?: string }[], more: EntryInput = {}): Entry[] =>
      rows.map(({ id }) => ["projectDeleteItem", { ...context, collection, ...more }, must(id, "id")]),
    each = (kind: string, rows: readonly { id: string }[]): Entry[] => rows.map(({ id }) => [kind, {}, id]);
  const deletes: Entry[] = [
    // One of the plain expenses, with others on both sides of it, stands for all of them.
    ...each("deleteTransaction", s.transactions.filter(({ name }) => !/^Paint [^4]$/.test(name))),
    ...each("deleteTemplate", s.templates),
    ...each("deleteAccount", s.accounts),
    ...each("deletePayee", s.payees),
    ...each("deleteTag", s.tags),
    ["deleteCategory", {}, "Pets"],
    ["deleteCategory", {}, "Entertainment"],
    ...each("deleteGoal", s.goals),
    ...each("deleteBudget", s.budgets),
    ...each("deleteSchedule", s.recurring),
    ...each("deleteDebt", s.debts),
    ...each("deleteWarranty", s.warranties),
    ...each("deleteSubscription", s.subscriptions),
    ...each("deleteInstallment", s.installments),
    ["deleteSubBudget", { parentId: budget }, must(s.cycleBudgets[0]?.children[0], "sub-budget").id],
    ...each("deleteCycle", s.cycleBudgets),
    ["deleteProject", context, project],
    ...items("categories", kitchen().categories),
    ...items("contracts", kitchen().contracts),
    ...items("milestones", kitchen().milestones),
    ...items("documents", kitchen().documents),
    ...items("variations", kitchen().contracts[0]?.variations ?? [], { contractId }),
    // Taken back the same way, though they take thousands of records with them.
    ["newStart", {}, ""],
    ["clearAll", {}, ""],
  ];
  const again = (now: Workspace, kind: string, id: string, more: EntryInput = {}) =>
    save(now, kind, { ...entryForm(kind, id, now).values, date: day, ...more }, id);
  /** What can be saved after a delete, on this device or another. */
  const later: [string, (now: Workspace) => Workspace][] = [
      ["nothing", (now) => now],
      ["the record is there already", () => s],
      ["an expense", (now) => save(now, "transaction", { ...expense, name: "Taxi", amount: 7 })],
      ["a transfer", (now) => save(now, "transfer", { accountId: "usd", toAccountId: "bank", amount: 20, date: day, name: "Back" })],
      ["other preferences", (now) => save(now, "preferences", { base: "USD", language: "ar", theme: "dark", cycleStartDay: 5 })],
      ["another default account", (now) => save(now, "defaultAccount", { accountId: "bank" })],
      ["the bank renamed", (now) => again(now, "editAccount", "bank", { name: "Main" })],
      ["the spare account in dollars", (now) => again(now, "editAccount", "spare", { currency: "USD" })],
      ["the contact again", (now) => save(now, "payee", { name: "alex", role: "payee" })],
      ["the tag again", (now) => save(now, "tag", { name: "trip", color: "#23566d" })],
      ["the category again", (now) => save(now, "category", { name: "Pets" })],
      ["another budget for it", (now) => save(now, "budget", { category: "Home", limit: 70 })],
      ["another cycle budget", (now) => save(now, "cycleBudget", { name: "New", key: "2026-10", currency: "BHD", limit: 5 })],
      ["the repayment again", (now) => again(now, "repayment", debt)],
      ["the debt due on another day", (now) => again(now, "editDebt", debt, { nextDue: "2027-05-05" })],
      ["the installment again", (now) => again(now, "installmentPayment", phone)],
      ["the subscription marked as paid", (now) => again(now, "subscriptionPayment", music, { method: "manual" })],
      ["the loan scheduled again", (now) => save(now, "loanInstallment", { loanId: "loan", accountId: "bank", amount: 40, nextDue: day })],
      ["the loan paid once more", (now) => again(now, "record", loan)],
      ["another project", (now) => save(now, "project", { name: "Garden", budget: 5, startDate: day })],
      ["a backup in place of everything", () => normalizeWorkspace(blankState())],
    ],
    others: typeof later = deletes.map(([kind, data, id]) => [`${kind} ${id}`, (now) => save(now, kind, data, id)]);
  return { s, deletes, later: [...later, ...others] };
}
const attempt = <T>(task: () => T): T | null => {
  try {
    return task();
  } catch {
    return null;
  }
};

test("a delete is taken back from the parts that are kept exactly as from the whole workspace", () => {
  const { s, deletes, later } = full(),
    tried = new Set<string>(),
    different: string[] = [];
  const refused = new Set<string>();
  let restored = 0;
  for (const [kind, data, id] of deletes) {
    // Some records cannot be deleted while others need them.
    const removed = attempt(() => firstTime(s, entryStep(kind, data, id), { uuid, now: () => 0 }));
    if (!removed) continue;
    tried.add([kind, data.collection].filter(Boolean).join(" "));
    const step = clone(undoStep(removed.change, s, removed.next));
    for (const [name, change] of later) {
      const now = attempt(() => change(removed.next));
      if (!now) continue;
      const whole = undoDelete(s, removed.next, now),
        // It is pressed on the workspace as it is by then.
        since = now.settings.freshStart?.id,
        part = attempt(() => applyAgain(now, { ...removed.change, step, since }, uuid));
      if (whole) restored++;
      else refused.add(name);
      if (!sameData(part, whole))
        different.push(`${kind} ${id}, then ${name}: ${whole ? "whole" : "no"} / ${part ? "part" : "no"}`);
    }
  }
  assert.deepEqual(different, []);
  assert.ok(restored > 1000, `${restored} restored`);
  // Restoring after these would count a payment or a budget twice. The loan paid once more is
  // not one of them: that pays the next month, as a deleted payment does not open its month again.
  for (const name of [
    "the repayment again",
    "the installment again",
    "the subscription marked as paid",
    "the loan scheduled again",
    "another budget for it",
    "another cycle budget",
    "the contact again",
  ])
    assert.ok(refused.has(name), `${name}: ${[...refused].join(", ")}`);
  const kinds = "Account Budget Category Cycle Debt Goal Installment Payee Project Schedule SubBudget Subscription Tag Template Transaction Warranty";
  assert.deepEqual(
    [...tried].sort(),
    [
      ...kinds.split(" ").map((name) => `delete${name}`),
      ...["categories", "documents", "milestones", "variations"].map((name) => `projectDeleteItem ${name}`),
      "newStart",
      "clearAll",
    ].sort(),
  );
});
test("the category of income is that again when its delete is undone, also one version 1.8.0 renamed", () => {
  const plain = normalizeWorkspace(blankState()),
    older = clone(plain);
  older.settings.hiddenCategories = ["Income"];
  older.settings.categories = categories.map((path) => (path === "Income" ? "Earnings" : path));
  for (const [before, name] of [
    [plain, "Income"],
    [older, "Earnings"],
  ] as const) {
    const source = { uuid, now: () => Date.parse("2026-10-20T09:00:00Z") },
      gone = firstTime(before, entryStep("deleteCategory", {}, name), source),
      back = firstTime(gone.next, undoStep(gone.change, before, gone.next), source).next;
    assert.equal(incomeCategory(gone.next), "Income");
    assert.equal(incomeCategory(back), name);
    assert.ok(sameData(back.settings, before.settings));
  }
});
