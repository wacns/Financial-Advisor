// What a person gets when they open a form, change little or nothing in it, and save it.
import test from "node:test";
import assert from "node:assert/strict";
import { entryForm, followChange, valuesToSave } from "../../src/application/forms.ts";
import { firstTime, entryStep, applyAgain } from "../../src/application/sync-changes.ts";
import { applyEntry, togglePlan, transactionCSV } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import type { FormContext, FormSpec } from "../../src/application/enhancementForms.ts";
import { cycleKey, recurringForecast } from "../../src/domain/cycles.ts";
import { importCSV } from "../../src/domain/imports.ts";
import { milestonePaid } from "../../src/domain/milestones.ts";
import { milestoneStatus, projectTotals } from "../../src/domain/projects.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { blankState } from "../../src/finance.ts";
import { typedNumber } from "../../src/locale.ts";
import { must } from "../../src/guards.ts";
import { upcomingPayments } from "../../src/planning.ts";
import { calendarEntries } from "../../src/reports.ts";
import type { Workspace } from "../../src/domain/types.ts";

let ids = 0;
const uuid = () => `filled-${++ids}`;
const save = (s: Workspace, kind: string, data: EntryInput = {}, id?: string) =>
  applyEntry(s, kind, data, id, uuid);
const base = (extra: object[] = []) =>
  normalizeWorkspace({
    ...blankState(),
    accounts: [
      { id: "bank", name: "Bank", type: "Current account", balance: 1000 },
      { id: "usd", name: "Dollars", type: "Savings", currency: "USD", balance: 1000 },
      ...extra,
    ],
  });
/** Types into a form as a person does, and gives what its Save button sends. */
function fill(form: FormSpec, typed: Record<string, string> = {}): EntryInput {
  const touched = new Set<string>();
  let values = form.values;
  for (const [name, value] of Object.entries(typed)) {
    touched.add(name);
    values = followChange(form, { ...values, [name]: value }, name, touched);
  }
  return valuesToSave(form, values, touched);
}
const submit = (
  s: Workspace,
  kind: string,
  id?: string,
  typed: Record<string, string> = {},
  context: FormContext = {},
) => save(s, kind, fill(entryForm(kind, id, s, context), typed), id);
const balance = (s: Workspace, id = "bank") => must(s.accounts.find((a) => a.id === id), id).balance;
const newest = (s: Workspace) => must(s.transactions[0], "transaction");

test("renaming an account leaves a balance that changed while the form was open", () => {
  const s = base(),
    form = entryForm("editAccount", "bank", s),
    // An expense from another device arrives in the meantime.
    later = save(s, "transaction", {
      type: "expense",
      accountId: "bank",
      amount: 20,
      category: "Home",
      name: "Paint",
      date: "2026-10-15",
    });
  const { change, next } = firstTime(
    later,
    entryStep("editAccount", fill(form, { name: "Main" }), "bank"),
    { uuid, now: Date.now },
  );
  assert.equal(next.accounts[0]?.name, "Main");
  assert.equal(balance(next), 980);
  assert.equal(next.transactions.length, 1);
  assert.equal(balance(applyAgain(later, change, uuid)), 980);
  // A balance someone typed is a correction, as before.
  const corrected = save(later, "editAccount", fill(form, { balance: "900" }), "bank");
  assert.equal(balance(corrected), 900);
  assert.equal(newest(corrected).type, "adjustment");
});

const debt = (s: Workspace, data: EntryInput = {}) =>
  save(s, "debt", { name: "Car", balance: 500, installment: 150, nextDue: "2026-10-29", ...data });
test("the last repayment of a debt asks for no more than what is left", () => {
  const s = debt(base(), { balance: 20 }),
    id = must(s.debts[0], "debt").id,
    paid = submit(s, "repayment", id);
  assert.equal(upcomingPayments(s)[0]?.amount, 20);
  assert.equal(balance(paid), 980);
  assert.equal(paid.debts[0]?.balance, 0);
});
test("the principal of a repayment follows the amount that was typed", () => {
  const s = debt(base()),
    id = must(s.debts[0], "debt").id,
    left = (typed: Record<string, string>) => submit(s, "repayment", id, typed).debts[0]?.balance;
  assert.equal(left({}), 350);
  assert.equal(left({ amount: "100" }), 400);
  assert.equal(left({ amount: "600" }), 0);
  // What someone wrote about the principal stays theirs.
  assert.equal(left({ principal: "140", amount: "160" }), 360);
  // Through an account in dollars, in the currency of the debt.
  assert.equal(left({ accountId: "usd", amount: "100" }), 462.4);
  assert.equal(left({ amount: "100", accountId: "usd" }), 462.4);
  assert.equal(left({ accountId: "usd" }), 350);
});

const loan = (owed: number) =>
  save(
    base([{ id: "loan", name: "Loan", type: "Loan", balance: -owed, installment: 150, loanOriginal: 500 }]),
    "loanInstallment",
    { loanId: "loan", accountId: "bank", amount: 150, interest: 5, nextDue: "2026-10-29" },
  );
test("the last installment of a loan is what is still owed, and ends its schedule", () => {
  const s = loan(170),
    id = must(s.recurring[0], "schedule").id,
    planned = (month: string) =>
      calendarEntries(s, month).filter((e) => e.status !== "recorded").map((e) => e.amount);
  assert.deepEqual([planned("2026-10"), planned("2026-11"), planned("2026-12")], [[150], [20], []]);
  const once = submit(s, "record", id);
  assert.equal(balance(once, "loan"), -20);
  assert.equal(upcomingPayments(once)[0]?.amount, 20);
  const done = submit(once, "record", id);
  assert.equal(balance(done, "loan"), 0);
  // 150 + 20, and the interest of each time.
  assert.equal(balance(done), 820);
  assert.equal(done.recurring[0]?.paused, true);
  assert.deepEqual([upcomingPayments(done), recurringForecast(done).rows], [[], []]);
});
test("a repaid loan rests, and its installments are due again as soon as it owes money", () => {
  const s = loan(150),
    id = must(s.recurring[0], "schedule").id,
    done = submit(s, "record", id),
    payment = must(done.transactions.find((t) => t.type === "transfer"), "installment").id,
    due = (w: Workspace) => upcomingPayments(w).map((row) => row.amount);
  assert.deepEqual([done.recurring[0]?.paused, due(done)], [true, []]);
  assert.deepEqual(due(save(done, "deleteTransaction", {}, payment)), [150]);
  assert.deepEqual(due(submit(done, "editTransaction", payment, { amount: "50" })), [100]);
  assert.deepEqual(due(submit(done, "editAccount", "loan", { balance: "-900" })), [150]);
  // Any other change leaves it at rest.
  assert.deepEqual(due(submit(done, "editAccount", "loan", { name: "Old loan" })), []);
});
test("a pause someone chose stays until they schedule the loan again", () => {
  const s = loan(300),
    id = must(s.recurring[0], "schedule").id,
    paused = togglePlan(s, "pause", id),
    more = submit(paused, "editAccount", "loan", { balance: "-900" });
  assert.equal(more.recurring[0]?.paused, true);
  const again = save(more, "loanInstallment", {
    ...{ loanId: "loan", accountId: "bank", amount: 100, interest: 0, nextDue: "2026-12-01" },
  });
  assert.deepEqual([again.recurring[0]?.paused, upcomingPayments(again)[0]?.amount], [false, 100]);
});
test("a loan that was repaid in another way has nothing due and says so", () => {
  const s = save(loan(100), "transfer", {
    accountId: "bank",
    toAccountId: "loan",
    amount: 100,
    date: "2026-10-15",
    name: "All of it",
  });
  assert.deepEqual([upcomingPayments(s), recurringForecast(s).rows], [[], []]);
  assert.throws(() => entryForm("record", s.recurring[0]?.id, s), /already repaid/);
});

test("a salary counts for the reporting month it falls in, wherever it is recorded", () => {
  const s = base();
  s.settings.cycleStartDay = 25;
  const planned = save(s, "recurring", {
      ...{ name: "Salary", type: "income", isSalary: "yes", category: "Income", amount: 900 },
      ...{ accountId: "bank", frequency: "monthly", nextDue: "2026-10-25" },
    }),
    id = must(planned.recurring[0], "schedule").id;
  assert.equal(cycleKey(planned, "2026-10-25"), "2026-11");
  assert.equal(entryForm("record", id, planned).values.salaryMonth, "2026-11");
  assert.equal(newest(submit(planned, "record", id)).salaryMonth, "2026-11");
  // Without the form, too.
  const data = { accountId: "bank", amount: 900, date: "2026-10-25", scheduledFor: "2026-10-25" };
  assert.equal(newest(save(planned, "record", data, id)).salaryMonth, "2026-11");
});
test("the salary month that is suggested follows the first day of the month", () => {
  const s = base();
  s.settings.cycleStartDay = 25;
  const paid = save(s, "transaction", {
      ...{ name: "Bonus", type: "income", category: "Income", amount: 50 },
      ...{ accountId: "bank", date: "2026-10-27" },
    }),
    id = newest(paid).id;
  assert.equal(entryForm("salaryLink", id, paid).values.salaryMonth, "2026-11");
  const moved = submit(paid, "salaryLink", id, { salaryMonth: "2026-10" });
  assert.equal(entryForm("salaryLink", id, moved).values.salaryMonth, "2026-10");
});
test("a weekly schedule that becomes monthly keeps the day it is due next", () => {
  let s = save(base(), "recurring", {
    ...{ name: "Cleaner", type: "expense", category: "Home", amount: 10 },
    ...{ accountId: "bank", frequency: "weekly", nextDue: "2026-10-01" },
  });
  const id = must(s.recurring[0], "schedule").id;
  for (let week = 0; week < 3; week++) s = submit(s, "record", id);
  s = submit(s, "recurring", id, { frequency: "monthly" });
  assert.equal(s.recurring[0]?.nextDue, "2026-10-22");
  assert.equal(submit(s, "record", id).recurring[0]?.nextDue, "2026-11-22");
});

test("numbers are read as they are typed or pasted, unless they could mean two things", () => {
  const read: [string, number][] = [
    ["١٢٥٠٫٥", 1250.5],
    ["١٬٢٥٠٫٥٠٠", 1250.5],
    ["1,250.500", 1250.5],
    ["1,250,000", 1250000],
    ["−5.000", -5],
    [" 5 ", 5],
  ];
  for (const [text, value] of read) assert.equal(typedNumber(text), value, text);
  for (const text of ["1,250", "12,50.0", "1.250,500", "5-", "BHD 5"])
    assert.ok(Number.isNaN(typedNumber(text)), text);
});
test("every number field takes Arabic digits", () => {
  const s = submit(base(), "account", undefined, {
      ...{ name: "Card", type: "Credit card", balance: "٠", limit: "٣٣٠", last4: "٤٨٢٩" },
    }),
    card = must(s.accounts.at(-1), "card");
  assert.deepEqual([card.limit, card.last4], [330, "4829"]);
  const deposit = must(
    submit(base(), "account", undefined, {
      ...{ name: "Deposit", type: "Fixed deposit", balance: "١٠٠", apr: "٥" },
      ...{ startDate: "2026-10-01", tenure: "١٢" },
    }).accounts.at(-1),
    "deposit",
  );
  assert.deepEqual([deposit.apr, deposit.maturity], [5, "2027-10-01"]);
  const plan = submit(base(), "installment", undefined, { name: "Phone", total: "٣٠٠", count: "٦" });
  assert.equal(plan.installments[0]?.count, 6);
  const entry = submit(base(), "transaction", undefined, { amount: "١", time: "٠٩:٣٠" });
  assert.equal(newest(entry).time, "09:30");
});

test("a budget can be changed where it is shown", () => {
  let s = submit(base(), "budget", undefined, { category: "Food & drink", limit: "100" });
  s = submit(s, "budget", undefined, { category: "Transport", limit: "30" });
  const [food, transport] = s.budgets.map((b) => b.id),
    limits = (w: Workspace) => w.budgets.map((b) => [b.category, b.limit]);
  assert.equal(entryForm("budget", food, s).values.limit, 100);
  const more = submit(s, "budget", food, { limit: "120" });
  assert.deepEqual(limits(more), [["Food & drink", 120], ["Transport", 30]]);
  assert.equal(more.budgets[0]?.id, food);
  // Given the category of another, it takes the place of that one.
  assert.deepEqual(limits(submit(more, "budget", transport, { category: "Food & drink" })), [
    ["Food & drink", 30],
  ]);
});

test("a new limit leaves a budget in its own currency", () => {
  const s = submit(base(), "budget", undefined, { category: "Food & drink", limit: "100" }),
    id = must(s.budgets[0], "budget").id;
  s.settings.base = "USD";
  // A budget from an older version has no currency, which means dinars.
  for (const currency of ["BHD", undefined] as const) {
    must(s.budgets[0], "budget").currency = currency;
    assert.equal(entryForm("budget", id, s).values.currency, "BHD");
    assert.equal(submit(s, "budget", id, { limit: "120" }).budgets[0]?.currency, "BHD");
  }
  const other = submit(s, "budget", undefined, { category: "Transport", limit: "30" });
  assert.equal(other.budgets[1]?.currency, "USD");
});
test("a project without a start date can be changed after its target", () => {
  const s = kitchen(),
    project = must(s.projects[0], "project");
  project.targetDate = "2026-10-02";
  const renamed = submit(s, "project", "p", { name: "New kitchen" }).projects[0];
  assert.deepEqual([renamed?.name, renamed?.startDate || ""], ["New kitchen", ""]);
  // And a start date that was taken out does not come back.
  project.startDate = "2026-09-01";
  assert.equal(submit(s, "project", "p", { startDate: "" }).projects[0]?.startDate, "");
  assert.equal(submit(s, "project", "p", { name: "Kitchen 2" }).projects[0]?.startDate, "2026-09-01");
});

const kitchen = () => {
  const s = base();
  s.projects = normalizeWorkspace({
    ...blankState(),
    projects: [
      {
        ...{ id: "p", name: "Kitchen", budget: 1000, reserve: 0, currency: "USD", targetDate: "" },
        ...{ startDate: "", notes: "", archived: false, documents: [] },
        categories: [{ id: "c", name: "Work", budget: 500 }],
        contracts: [
          {
            ...{ id: "k", name: "Fitter", vendor: "", categoryId: "c", original: 100, notes: "" },
            ...{ startDate: "", endDate: "", variations: [] },
          },
        ],
        milestones: [
          {
            ...{ id: "m", name: "Deposit", contractId: "k", amount: 100, due: "2026-10-01" },
            ...{ kind: "Milestone", complete: false },
          },
        ],
      },
    ],
  }).projects;
  return s;
};
const deposit = { projectId: "p", milestoneId: "m" };
test("a milestone paid from another currency stays paid when the rates change", () => {
  let s = submit(kitchen(), "projectPayment", undefined, { amount: "37.6" }, deposit);
  const status = (w: Workspace) => {
    const p = must(w.projects[0], "project"),
      m = must(p.milestones[0], "milestone");
    return [milestoneStatus(w, p, m), milestonePaid(w, p, m)];
  };
  assert.deepEqual(status(s), ["Paid", 100]);
  for (const USD of ["0.375", "0.38"]) {
    s = submit(s, "rates", undefined, { USD });
    assert.deepEqual(status(s), ["Paid", 100]);
  }
  // Another amount is worth what the rates say now, and still cannot be more than the milestone.
  const id = newest(s).id;
  assert.deepEqual(status(submit(s, "editTransaction", id, { amount: "19" })), ["Overdue", 50]);
  assert.throws(() => submit(s, "editTransaction", id, { amount: "40" }), /exceed this milestone/);
  assert.deepEqual(status(submit(s, "editTransaction", id, { name: "First part" })), ["Paid", 100]);
});
test("what is left to pay on agreements does not move with the rates either", () => {
  let s = submit(kitchen(), "projectPayment", undefined, { amount: "37.6" }, deposit);
  const project = (w: Workspace) => must(w.projects[0], "project"),
    left = (w: Workspace) => projectTotals(w, project(w)).owed,
    status = (w: Workspace) => milestoneStatus(w, project(w), must(project(w).milestones[0], "milestone"));
  assert.equal(left(s), 0);
  // A payment from an older version keeps what it was worth before the first change of a rate.
  delete newest(s).milestoneValue;
  for (const USD of ["0.38", "0.37"]) {
    s = submit(s, "rates", undefined, { USD });
    assert.deepEqual([left(s), status(s)], [0, "Paid"]);
  }
  delete newest(s).milestoneValue;
  s.settings.rates.USD = 0.376;
  s = save(s, "refreshRates", {
    ...{ source: "ExchangeRate-API", asOf: "2026-10-01", rates: { ...s.settings.rates, USD: 0.37 } },
  });
  assert.deepEqual([left(s), status(s), s.settings.rates.USD], [0, "Paid", 0.37]);
  assert.equal(
    submit(s, "projectMilestone", "m", { name: "First" }, { projectId: "p" }).projects[0]?.milestones[0]?.name,
    "First",
  );
});
test("a project payment without an account asks for the account first", () => {
  const s = kitchen();
  s.accounts = [];
  assert.throws(() => entryForm("projectPayment", undefined, s, deposit), /Add an account/);
});

test("a file from a bank or from this app can be imported, and a second time adds nothing", () => {
  const csv = [
    "date,type,amount,category,name",
    '2026-10-01,expense,"1,250.000",Home,Rent ',
    "2026-10-02,expense,٠٫٣٠٠,Transport,Bus",
  ].join("\n");
  const once = importCSV(base(), csv, "bank", uuid),
    again = importCSV(once.state, csv, "bank", uuid);
  assert.deepEqual([once.added, balance(once.state)], [2, -250.3]);
  assert.deepEqual([again.added, again.skipped], [0, 2]);

  let s = save(base([{ id: "cash", name: "Cash", type: "Cash", balance: 0 }]), "reconcile", {
    ...{ balance: "995", date: "2026-10-03" },
  }, "bank");
  s = save(s, "transfer", {
    ...{ accountId: "bank", toAccountId: "cash", amount: 5, date: "2026-10-04", name: "Cash" },
  });
  const own = importCSV(base(), transactionCSV(s, s.transactions), "bank", uuid);
  assert.deepEqual([own.added, own.skipped, own.transfers], [1, 0, 1]);
  assert.equal(balance(own.state), 995);

  // Times without a first zero, and names that a spreadsheet would take for a formula.
  const early = "date,type,amount,category,name,time\n2026-10-01,expense,3.000,Transport,Bus,9:30";
  const first = importCSV(base(), early, "bank", uuid);
  assert.equal(importCSV(first.state, early, "bank", uuid).skipped, 1);
  for (const name of ["-20% sofa", "+1 ticket", "=2 lamps", "@home", "'Quoted'"]) {
    const sale = save(base(), "transaction", {
        ...{ type: "expense", accountId: "bank", amount: 5, category: "Home", date: "2026-10-05", name },
      }),
      copy = importCSV(sale, transactionCSV(sale, sale.transactions), "bank", uuid);
    assert.deepEqual([copy.added, copy.skipped], [0, 1], name);
    assert.equal(
      newest(importCSV(base(), transactionCSV(sale, sale.transactions), "bank", uuid).state).name,
      name,
    );
  }
});
