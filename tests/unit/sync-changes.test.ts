import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { applyAgain, check, entryStep, firstTime, planStep, sameData, undoStep, wholeStep } from "../../src/application/sync-changes.ts";
import type { Change, Step } from "../../src/application/sync-changes.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { currencyCodes, defaultRates, normalizeWorkspace } from "../../src/domain/model.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { demoState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import { setDisplayPreferences } from "../../src/locale.ts";

const day = "2026-12-20";
afterEach(() => {
  mock.timers.reset();
  setDisplayPreferences();
});
const stored = <T>(value: T): T => {
  // TS-ESCAPE: a JSON round trip, as the storage makes, returns the same shape.
  const copy: T = JSON.parse(JSON.stringify(value));
  return copy;
};
let number = 0;
const uuid = () => `new-${++number}`;

/** Every kind of entry, each on the workspace the ones before it left. */
const entries: [kind: string, data: EntryInput | ((s: Workspace) => EntryInput), id?: string | ((s: Workspace) => string)][] = [
  ["transaction", { name: "Coffee", amount: "2.5", type: "expense", category: "Food & drink", accountId: "current", date: day }],
  ["editTransaction", (s) => ({ ...must(s.transactions[0], "coffee"), amount: "3", labels: "a, b", rewardPoints: "" }), (s) => must(s.transactions[0], "coffee").id],
  ["account", { name: "Dollars", balance: "100", currency: "USD", type: "Savings", rewardRate: "2" }],
  ["account", { name: "Loan", balance: "-500", type: "Loan" }],
  ["transfer", (s) => ({ name: "Move", amount: "10", accountId: "current", toAccountId: must(s.accounts[3], "dollars").id, date: day })],
  ["transaction", (s) => ({ name: "Exchange", amount: "5", type: "transfer", category: "Transfer", accountId: "current", toAccountId: must(s.accounts[3], "dollars").id, date: day })],
  ["editAccount", (s) => ({ ...must(s.accounts[0], "current"), name: "Main", balance: "1000" }), "current"],
  ["reconcile", { balance: "1234.567" }, "current"],
  ["budget", { category: "Home", limit: "400" }],
  ["goal", { name: "Bike", target: "300", saved: "10" }],
  ["fund", { saved: "20" }, (s) => must(s.goals.at(-1), "goal").id],
  ["editGoal", { name: "Bicycle", target: "310", saved: "25" }, (s) => must(s.goals.at(-1), "goal").id],
  ["recurring", { name: "Gym", amount: "25", type: "expense", category: "Health", accountId: "current", frequency: "monthly", nextDue: day }],
  ["record", { accountId: "current", amount: "25", date: day, scheduledFor: day }, (s) => must(s.recurring.at(-1), "gym").id],
  ["loanInstallment", (s) => ({ loanId: must(s.accounts[4], "loan").id, accountId: "current", amount: "50", interest: "1.5", nextDue: day })],
  ["record", { accountId: "current", amount: "50", date: day, scheduledFor: day }, (s) => must(s.recurring.at(-1), "installment").id],
  ["debt", { name: "Friend", balance: "90", installment: "30", nextDue: day, direction: "lent" }],
  ["repayment", { accountId: "current", amount: "30", principal: "30", date: day, scheduledFor: day }, (s) => must(s.debts.at(-1), "debt").id],
  ["editDebt", { name: "A friend", installment: "20", nextDue: day }, (s) => must(s.debts.at(-1), "debt").id],
  ["template", { name: "Usual", transactionId: "1" }],
  ["preferences", { base: "BHD", language: "en", theme: "dark", cycleStartDay: "25" }],
  ["reminderPreferences", { hour: "9", frequency: "daily", expenses: "yes" }],
  ["rates", Object.fromEntries(currencyCodes.map((code) => [code, code === "USD" ? "0.4" : String(defaultRates[code])]))],
  ["refreshRates", { source: "ExchangeRate-API", asOf: day, rates: defaultRates }],
  ["category", { name: "Pets", color: "#214b39" }],
  ["category", { name: "Animals" }, "Pets"],
  ["deleteCategory", {}, "Animals"],
  ["cycleBudget", { name: "January", limit: "500", key: "2027-01" }],
  ["subBudget", (s) => ({ parentId: must(s.cycleBudgets[0], "cycle").id, name: "Food", limit: "100", categoryMode: "selected", include: ["Food & drink"] })],
  ["personalBudget", (s) => ({ parentId: must(s.cycleBudgets[0], "cycle").id, name: "Sam", cash: "20", card: "10" })],
  ["copyCycle", { key: "2027-02" }, (s) => must(s.cycleBudgets[0], "cycle").id],
  ["warranty", { name: "Fridge", purchased: "2026-01-01", expires: "2027-01-01" }],
  ["payee", { name: "Shop", role: "payee" }],
  ["tag", { name: "Trip" }],
  ["pinTransaction", {}, "2"],
  ["defaultAccount", { accountId: "current" }],
  ["datePreferences", { dateFormat: "ymd" }],
  ["subscription", { name: "Music", amount: "4", accountId: "current", firstDue: day, frequency: "monthly", interval: "1" }],
  ["subscriptionPayment", { method: "transaction", accountId: "current", amount: "4", date: day, index: 0 }, (s) => must(s.subscriptions[0], "music").id],
  ["pauseSubscription", {}, (s) => must(s.subscriptions[0], "music").id],
  ["installment", { name: "Phone", total: "100", count: "3", accountId: "current", firstDue: day, frequency: "monthly", interval: "1" }],
  ["installmentPayment", { method: "manual", date: day, index: 0 }, (s) => must(s.installments[0], "phone").id],
  ["project", { name: "Kitchen", budget: "1000" }],
  ["projectCategory", (s) => ({ projectId: must(s.projects.at(-1), "kitchen").id, name: "Wood", budget: "600" })],
  ["projectContract", (s) => ({ projectId: must(s.projects.at(-1), "kitchen").id, name: "Doors", original: "300", categoryId: must(s.projects.at(-1)?.categories[0], "wood").id })],
  ["projectVariation", (s) => ({ projectId: must(s.projects.at(-1), "kitchen").id, contractId: must(s.projects.at(-1)?.contracts[0], "doors").id, name: "Handles", amount: "20", date: day })],
  ["projectMilestone", (s) => ({ projectId: must(s.projects.at(-1), "kitchen").id, contractId: must(s.projects.at(-1)?.contracts[0], "doors").id, name: "Start", amount: "100", due: "2027-01-10" })],
  ["projectPayment", (s) => ({ projectId: must(s.projects.at(-1), "kitchen").id, milestoneId: must(s.projects.at(-1)?.milestones[0], "start").id, accountId: "current", amount: "40", date: day })],
  ["projectComplete", (s) => ({ projectId: must(s.projects.at(-1), "kitchen").id }), (s) => must(s.projects.at(-1)?.milestones[0], "start").id],
  ["projectDocument", (s) => ({ projectId: must(s.projects.at(-1), "kitchen").id, name: "Plan", file: "data:text/plain;base64,QQ==" })],
  ["projectReserve", (s) => ({ projectId: must(s.projects.at(-1), "kitchen").id, reserve: "50" })],
  ["deleteTransaction", {}, "1"],
];
test("every kind of change gives the same result again, on a later day and in another language", () => {
  let state = normalizeWorkspace(demoState());
  for (const [kind, data, id] of entries) {
    mock.timers.enable({ apis: ["Date"], now: Date.parse(`${day}T09:00:00Z`) });
    setDisplayPreferences();
    const step = entryStep(
        kind,
        typeof data === "function" ? data(state) : data,
        typeof id === "function" ? id(state) : id,
      ),
      { change, next } = firstTime(state, step, { uuid, now: Date.now });
    check(next);
    mock.timers.reset();
    mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-02-11T09:00:00Z") });
    setDisplayPreferences({ language: "ar" });
    const again = check(
      applyAgain(stored(state), stored<Change>(change), () => {
        throw Error(`${kind} needed another id.`);
      }),
    );
    assert.deepEqual(stored(again), stored(next), kind);
    mock.timers.reset();
    state = next;
  }
});
test("a field given as undefined clears what the record had, also after a restart", () => {
  const state = normalizeWorkspace(demoState()),
    record = must(state.transactions[0], "transaction");
  record.location = "Riffa";
  const { change, next } = firstTime(
    state,
    entryStep("editTransaction", { ...record, location: undefined }, record.id),
    { uuid, now: Date.now },
  );
  assert.equal(next.transactions[0]?.location, undefined);
  assert.deepEqual(stored(applyAgain(state, stored(change), uuid)), stored(next));
});
test("a transfer keeps the amount received when the rates change before it is saved", () => {
  const usd = (rate: number) => {
    const state = normalizeWorkspace(demoState());
    must(state.accounts[1], "savings").currency = "USD";
    state.settings.rates.USD = rate;
    return state;
  };
  const step: Step = entryStep("transfer", { name: "Move", amount: "10", accountId: "current", toAccountId: "savings", date: day }),
    { change, next } = firstTime(usd(0.4), step, { uuid, now: Date.now });
  assert.equal(next.transactions[0]?.received, 25);
  const again = applyAgain(usd(0.5), stored(change), uuid);
  assert.equal(again.transactions[0]?.received, 25);
  assert.equal(again.accounts[1]?.balance, 6525.25);
});
test("an amount received that an edit worked out stays when the rates change before it is saved", () => {
  const usd = (rate: number) => {
      const state = normalizeWorkspace(demoState());
      must(state.accounts[1], "savings").currency = "USD";
      state.settings.rates.USD = 0.4;
      const next = firstTime(
        state,
        entryStep("transfer", { name: "Move", amount: "10", accountId: "current", toAccountId: "savings", date: day }),
        { uuid: () => "move", now: Date.now },
      ).next;
      next.settings.rates.USD = rate;
      return next;
    },
    move = must(usd(0.4).transactions[0], "move"),
    // The form still sends the amount received for the old amount.
    { change, next } = firstTime(usd(0.4), entryStep("editTransaction", { ...move, amount: "20" }, "move"), {
      uuid,
      now: Date.now,
    });
  assert.equal(next.transactions[0]?.received, 50);
  const again = applyAgain(usd(0.5), stored(change), uuid);
  assert.equal(again.transactions[0]?.received, 50);
  assert.equal(again.accounts[1]?.balance, next.accounts[1]?.balance);
});
/** A workspace with a record of every kind in it. */
function full() {
  let state = normalizeWorkspace(demoState());
  for (const [kind, data, id] of entries.slice(0, -1))
    state = firstTime(
      state,
      entryStep(kind, typeof data === "function" ? data(state) : data, typeof id === "function" ? id(state) : id),
      { uuid, now: Date.now },
    ).next;
  return state;
}
test("a delete is taken back from the little that is kept of it, also on what was saved since", () => {
  const state = full(),
    kitchen = must(state.projects.at(-1), "kitchen"),
    deletes: [kind: string, data: EntryInput, id: string][] = [
      ...state.transactions.map((t): [string, EntryInput, string] => ["deleteTransaction", {}, t.id]),
      ["deleteTemplate", {}, must(state.templates[0], "template").id],
      ["deletePayee", {}, must(state.payees[0], "payee").id],
      ["deleteTag", {}, must(state.tags[0], "tag").id],
      ["deleteCategory", {}, "Entertainment"],
      ["deleteBudget", {}, must(state.budgets[0], "budget").id],
      ["deleteSchedule", {}, "ewa-plan"],
      ["deleteWarranty", {}, must(state.warranties[0], "warranty").id],
      ["deleteSubBudget", { parentId: must(state.cycleBudgets[0], "cycle").id }, must(state.cycleBudgets[0]?.children[0], "part").id],
      ["deleteCycle", {}, must(state.cycleBudgets[0], "cycle").id],
      ["deleteProject", { projectId: kitchen.id }, kitchen.id],
      ["projectDeleteItem", { projectId: kitchen.id, collection: "documents" }, must(kitchen.documents[0], "plan").id],
    ];
  let undone = 0;
  for (const [kind, data, id] of deletes) {
    const removed = firstTime(state, entryStep(kind, data, id), { uuid, now: Date.now }),
      step = undoStep(removed.change, state, removed.next),
      { change, next } = firstTime(removed.next, step, { uuid, now: Date.now });
    assert.ok(sameData(next, state), `${kind} ${id}`);
    assert.equal(change.name, removed.change.name);
    assert.ok(JSON.stringify(step).length < 3500, `${kind} keeps ${JSON.stringify(step).length}`);
    const other = firstTime(
        removed.next,
        entryStep("transaction", { name: "Tea", amount: "1", type: "expense", category: "Other", accountId: "current", date: day }),
        { uuid: () => "tea", now: Date.now },
      ).next,
      again = check(applyAgain(other, stored(change), uuid));
    assert.equal(again.transactions.length, state.transactions.length + 1);
    assert.equal(again.accounts[0]?.balance, (Math.round(Number(state.accounts[0]?.balance) * 1000) - 1000) / 1000);
    undone++;
  }
  assert.ok(undone > 15);
});
test("a delete that cannot be taken back says so and changes nothing", () => {
  const state = full(),
    removed = firstTime(state, entryStep("deletePayee", {}, must(state.payees[0], "payee").id), { uuid, now: Date.now }),
    { next } = firstTime(removed.next, entryStep("payee", { name: "Shop", role: "payee" }), { uuid, now: Date.now });
  assert.throws(
    () => firstTime(next, undoStep(removed.change, state, removed.next), { uuid, now: Date.now }),
    /could not be undone because/,
  );
});
test("a change is named by its record, with the amount as typed", () => {
  const state = normalizeWorkspace(demoState()),
    name = (step: Step) => firstTime(state, step, { uuid, now: Date.now }).change.name;
  assert.equal(name(entryStep("deleteTransaction", {}, "4")), "Coffee in Adliya");
  assert.equal(name(entryStep("fund", { saved: "5" }, "home")), "A home in Bahrain");
  assert.equal(name(planStep(state, "pause", "internet-plan")), "Home internet");
  assert.equal(name(entryStep("goal", { name: " Bike ", target: "300", saved: "0" })), "Bike");
  assert.equal(name(entryStep("preferences", { base: "BHD", language: "en", theme: "dark", cycleStartDay: "1" })), "");
});
test("only a workspace that is this one with more records counts as an import", () => {
  const state = normalizeWorkspace(demoState()),
    more = normalizeWorkspace(state);
  more.transactions.unshift({ ...must(more.transactions[0], "transaction"), id: "extra" });
  // The balance does not follow the new record, so this is another workspace.
  assert.equal(wholeStep(state, more).type, "replace");
  assert.equal(wholeStep(state, normalizeWorkspace(state)).type, "replace");
});
