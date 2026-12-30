import test from "node:test";
import assert from "node:assert/strict";
import { entryForm } from "../../src/application/forms.ts";
import { applyEntry, togglePlan } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { normalizeWorkspace, validateWorkspace } from "../../src/domain/model.ts";
import { undoDelete } from "../../src/domain/undo.ts";
import { blankState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import type { Workspace } from "../../src/domain/types.ts";

let ids = 0;
const save = (s: Workspace, kind: string, data: EntryInput = {}, id?: string) =>
  applyEntry(s, kind, data, id, () => `undo-${++ids}`);
const day = "2026-10-15",
  picture = "data:image/png;base64,SGVsbG8=";

/** One record of every kind, linked to each other where the app links them. */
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
  const last = (key: "transactions" | "payees" | "tags" | "projects" | "goals" | "budgets") =>
      must(s[key].at(key === "transactions" ? 0 : -1), key).id,
    add = (kind: string, data: EntryInput, id?: string) => {
      s = save(s, kind, data, id);
    },
    expense = { type: "expense", accountId: "bank", category: "Home", date: day };
  add("payee", { name: "Alex", role: "both" });
  const payee = last("payees");
  add("tag", { name: "Trip", color: "#23566d" });
  const tag = last("tags");
  add("category", { name: "Pets", color: "#23566d", icon: "◆" });
  add("goal", { name: "Bike", target: 100, saved: 5 });
  add("budget", { category: "Home", limit: 50 });
  add("project", { name: "Kitchen", budget: 200, startDate: "2026-10-01" });
  const project = last("projects"),
    context = { projectId: project },
    kitchen = () => must(s.projects.at(-1), "project");
  add("projectCategory", { ...context, name: "Works", budget: 150 });
  const works = must(kitchen().categories[0], "category").id;
  add("projectCategory", { ...context, name: "Spare", budget: 5 });
  const contract = { ...context, categoryId: works, original: 50 };
  add("projectContract", { ...contract, name: "Painter" });
  const painter = must(kitchen().contracts[0], "contract").id;
  add("projectVariation", { ...context, contractId: painter, name: "More", amount: 5, date: day }, painter);
  add("projectMilestone", { ...context, contractId: painter, name: "Deposit", amount: 20, due: day });
  add("projectMilestone", { ...context, contractId: painter, name: "Rest", amount: 20, due: day });
  add("projectPayment", {
    ...context,
    milestoneId: must(kitchen().milestones[0], "milestone").id,
    accountId: "bank",
    amount: 10,
    date: day,
  });
  const payment = last("transactions");
  add("projectDocument", {
    ...context,
    name: "Invoice",
    file: "data:text/plain;base64,SGVsbG8=",
    transactionId: payment,
  });
  add("transaction", { ...expense, name: "Paint", amount: 10, labels: "Work" });
  const paint = last("transactions");
  add("transfer", { accountId: "bank", toAccountId: "usd", amount: 3.76, date: day, name: "Move" });
  const transfer = last("transactions");
  add("template", { transactionId: transfer, name: "Monthly move" });
  const plan = { ...expense, firstDue: day, frequency: "monthly", interval: 1 };
  add("subscription", { ...plan, name: "Music", amount: 3 });
  const music = must(s.subscriptions[0], "subscription").id;
  add("subscriptionPayment", { ...entryForm("subscriptionPayment", music, s).values, date: day }, music);
  const musicPaid = last("transactions");
  add("installment", { ...plan, name: "Phone", total: 100, count: 3 });
  const phone = must(s.installments[0], "installment").id;
  for (let i = 0; i < 2; i++)
    add("installmentPayment", { ...entryForm("installmentPayment", phone, s).values, date: day }, phone);
  const phonePaid = last("transactions");
  add("installment", { ...plan, name: "Unpaid", total: 100, count: 3 });
  add("subscription", { ...plan, name: "Unused", amount: 3 });
  add("debt", { name: "Sam", currency: "USD", balance: 300, installment: 100, nextDue: "2026-10-31" });
  const debt = must(s.debts[0], "debt").id;
  for (let i = 0; i < 2; i++)
    add("repayment", { ...entryForm("repayment", debt, s).values, date: day }, debt);
  const repaid = last("transactions"),
    repaidFirst = must(s.transactions[1], "first repayment").id;
  add("debt", { name: "Alex", balance: 30, installment: 10, nextDue: day });
  add("loanInstallment", { loanId: "loan", accountId: "bank", amount: 50, interest: 5, nextDue: day });
  const loan = must(s.recurring[0], "schedule").id;
  add("record", { ...entryForm("record", loan, s).values, date: day }, loan);
  const interest = last("transactions");
  add("warranty", { name: "Laptop", purchased: "2026-01-01", expires: "2027-01-01", receipt: picture });
  const october = { name: "October", key: "2026-10", currency: "BHD", limit: 100 };
  add("cycleBudget", october);
  const budget = must(s.cycleBudgets[0], "cycle budget").id;
  add("subBudget", { parentId: budget, name: "Home", limit: 40, categoryMode: "selected", include: "Home" });
  // Last, as the forms above start with the default account.
  add("defaultAccount", { accountId: "spare" });
  const items = { ...context };
  const deletes: [string, EntryInput, string][] = [
    ...[payment, paint, transfer, musicPaid, phonePaid, repaid, repaidFirst, interest].map(
      (id): [string, EntryInput, string] => ["deleteTransaction", {}, id],
    ),
    ["deleteTemplate", {}, must(s.templates[0], "template").id],
    ["deleteAccount", {}, "spare"],
    ["deletePayee", {}, payee],
    ["deleteTag", {}, tag],
    ["deleteCategory", {}, "Pets"],
    ["deleteCategory", {}, "Entertainment"],
    ["deleteGoal", {}, last("goals")],
    ["deleteBudget", {}, last("budgets")],
    ["deleteSchedule", {}, loan],
    ["deleteDebt", {}, must(s.debts[1], "debt").id],
    ["deleteWarranty", {}, must(s.warranties[0], "warranty").id],
    ["deleteSubscription", {}, must(s.subscriptions[1], "subscription").id],
    ["deleteInstallment", {}, must(s.installments[1], "installment").id],
    ["deleteSubBudget", { parentId: budget }, must(s.cycleBudgets[0]?.children[0], "sub-budget").id],
    ["deleteCycle", {}, budget],
    ["deleteProject", items, project],
    ["projectDeleteItem", { ...items, collection: "categories" }, must(kitchen().categories[1], "category").id],
    ["projectDeleteItem", { ...items, collection: "milestones" }, must(kitchen().milestones[1], "milestone").id],
    ["projectDeleteItem", { ...items, collection: "documents" }, must(kitchen().documents[0], "document").id],
    [
      "projectDeleteItem",
      { ...items, collection: "variations", contractId: painter },
      must(kitchen().contracts[0]?.variations[0]?.id, "variation"),
    ],
  ];
  return { s, deletes, paint, transfer, repaid, phonePaid, musicPaid, debt, phone, music, project, loan, budget };
}
const setup = full();
/** The lists in one order, as a restored record can land beside another neighbor. */
const sorted = (s: Workspace) => ({
  ...Object.fromEntries(
    Object.entries(s).map(([key, rows]) => [
      key,
      Array.isArray(rows) ? [...rows].sort((a, b) => a.id.localeCompare(b.id)) : rows,
    ]),
  ),
  settings: { ...s.settings, categories: [...s.settings.categories].sort() },
});
const undone = (before: Workspace, after: Workspace, now: Workspace) =>
  must(undoDelete(before, after, now), "restored workspace");

test("every delete can be taken back", () => {
  const { s, deletes } = setup;
  for (const [kind, data, id] of deletes) {
    const after = save(s, kind, data, id),
      copies = JSON.stringify([s, after]);
    assert.notDeepEqual(after, s, kind);
    assert.deepEqual(undone(s, after, after), normalizeWorkspace(s), `${kind} ${id}`);
    // Neither the screen nor the server copy changes under the caller.
    assert.equal(JSON.stringify([s, after]), copies);
  }
});

test("taking a delete back keeps everything that was saved after it", () => {
  const { s, deletes, music, project } = setup,
    expense = { type: "expense", accountId: "bank", category: "Transport", date: day, name: "Taxi", amount: 7 },
    changes: [string, (s: Workspace) => Workspace][] = [
      ["a new expense", (s) => applyEntry(s, "transaction", expense, undefined, () => "new-expense")],
      [
        "a new transfer",
        (s) =>
          applyEntry(
            s,
            "transfer",
            { accountId: "usd", toAccountId: "bank", amount: 20, date: day, name: "Back" },
            undefined,
            () => "new-transfer",
          ),
      ],
      ["a new contact", (s) => applyEntry(s, "payee", { name: "Robin", role: "payee" }, undefined, () => "robin")],
      ["a new category", (s) => applyEntry(s, "category", { name: "Garden" }, undefined, () => "unused")],
      [
        "another name for the bank",
        (s) => applyEntry(s, "editAccount", { ...entryForm("editAccount", "bank", s).values, name: "Main bank" }, "bank"),
      ],
      [
        "other preferences",
        (s) => applyEntry(s, "preferences", { base: "USD", language: "ar", theme: "dark", cycleStartDay: 5 }),
      ],
      ["a paused subscription", (s) => applyEntry(s, "pauseSubscription", {}, music)],
      ["another project", (s) => applyEntry(s, "project", { name: "Garden", budget: 5, startDate: day }, "garden")],
    ];
  for (const [kind, data, id] of deletes)
    for (const [name, change] of changes) {
      const after = save(s, kind, data, id);
      assert.deepEqual(
        sorted(undone(s, after, change(after))),
        sorted(change(s)),
        `${kind} ${id}, then ${name}`,
      );
    }
  // An edited record that the delete changed as well: both changes stay.
  const gone = save(s, "deleteProject", { projectId: project }, project),
    paid = must(gone.transactions.find((t) => s.transactions.some((old) => old.id === t.id && old.projectId)), "payment"),
    noted = save(gone, "editTransaction", { ...entryForm("editTransaction", paid.id, gone).values, note: "Late" }, paid.id),
    back = must(undone(s, gone, noted).transactions.find((t) => t.id === paid.id), "payment");
  assert.equal(back.note, "Late");
  assert.equal(back.projectId, project);
  assert.ok(back.milestoneId);
});

test("a restored transaction returns to its place in the list", () => {
  const { s } = setup,
    order = (s: Workspace) => s.transactions.map((t) => t.id);
  for (const { id } of s.transactions.filter((t) => !t.recurringId)) {
    const after = save(s, "deleteTransaction", {}, id),
      add = (s: Workspace) =>
        applyEntry(
          s,
          "transaction",
          { type: "income", accountId: "bank", category: "Income", date: day, name: "Pay", amount: 1 },
          undefined,
          () => "new-income",
        );
    assert.deepEqual(order(undone(s, after, add(after))), order(add(s)));
  }
});

test("what was saved beside the records of the app stays as it is now", () => {
  const { s, paint } = setup,
    after = save(s, "deleteTransaction", {}, paint),
    now = Object.assign(normalizeWorkspace(after), { written: ["third"] }),
    before = Object.assign(normalizeWorkspace(s), { written: ["first"] });
  assert.deepEqual(Reflect.get(undone(before, Object.assign(after, { written: ["second"] }), now), "written"), ["third"]);
});

test("a delete is not taken back over something that replaced it", () => {
  const { s, paint, repaid, phonePaid, musicPaid, debt, phone, music, project, loan, budget } = setup,
    refused = (name: string, kind: string, data: EntryInput, id: string, change: (after: Workspace) => Workspace) => {
      const after = save(s, kind, data, id),
        now = change(after);
      validateWorkspace(now);
      assert.equal(undoDelete(s, after, now), null, name);
    },
    remove = (id: string) => ["deleteTransaction", {}, id] as const,
    pay = (kind: string, id: string, method = "transaction") => (after: Workspace) =>
      save(after, kind, { ...entryForm(kind, id, after).values, date: day, method }, id);
  refused("taken back twice", ...remove(paint), () => s);
  refused("the repayment was recorded again", ...remove(repaid), pay("repayment", debt));
  refused("the debt got another date", ...remove(repaid), (after) =>
    save(after, "editDebt", { ...entryForm("editDebt", debt, after).values, nextDue: "2027-05-05" }, debt),
  );
  refused("the installment was paid again", ...remove(phonePaid), pay("installmentPayment", phone));
  refused("the subscription was marked as paid", ...remove(musicPaid), pay("subscriptionPayment", music, "manual"));
  refused("the loan has a new schedule", "deleteSchedule", {}, loan, (after) =>
    save(after, "loanInstallment", { loanId: "loan", accountId: "bank", amount: 40, nextDue: day }),
  );
  refused("the category was added again", "deleteCategory", {}, "Pets", (after) =>
    save(after, "category", { name: "Pets" }),
  );
  const payee = must(s.payees[0], "contact").id,
    tag = must(s.tags[0], "tag").id,
    home = must(s.budgets[0], "budget").id;
  refused("the contact was added again", "deletePayee", {}, payee, (after) =>
    save(after, "payee", { name: "alex", role: "payee" }),
  );
  refused("another tag took the name", "deleteTag", {}, tag, (after) =>
    save(after, "tag", { name: "trip", color: "#23566d" }),
  );
  refused("the category has a new budget", "deleteBudget", {}, home, (after) =>
    save(after, "budget", { category: "Home", limit: 70 }),
  );
  refused("the cycle has a new budget", "deleteCycle", {}, budget, (after) =>
    save(after, "cycleBudget", { name: "New", key: "2026-10", currency: "BHD", limit: 5 }),
  );
  refused("the item's project is gone", "projectDeleteItem", { projectId: project, collection: "documents" },
    must(s.projects[0]?.documents[0], "document").id,
    (after) => save(after, "deleteProject", { projectId: project }, project),
  );
  refused("the default account is another one", "deleteAccount", {}, "spare", (after) =>
    save(after, "defaultAccount", { accountId: "bank" }),
  );
});

test("an account that is gone since then keeps its transaction out", () => {
  let s = save(setup.s, "transaction", {
    ...{ type: "expense", accountId: "spare", category: "Home" },
    ...{ date: day, name: "Snack", amount: 1 },
  });
  const id = must(s.transactions[0], "transaction").id,
    after = save(s, "deleteTransaction", {}, id);
  assert.equal(undoDelete(s, after, save(after, "deleteAccount", {}, "spare")), null);
  // An account without records can change its currency; the old amount would mean something else.
  const dollars = save(after, "editAccount", { ...entryForm("editAccount", "spare", after).values, currency: "USD" }, "spare");
  assert.equal(undoDelete(s, after, dollars), null);
  // A transaction from an older version does not name its currency.
  s = normalizeWorkspace(s);
  delete must(s.transactions[0], "transaction").currency;
  assert.equal(undoDelete(s, after, dollars), null);
  assert.ok(undoDelete(s, after, togglePlan(after, "archive", setup.project)));
});
