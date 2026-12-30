// Bills, loans, subscriptions and milestones over time, through the forms people use.
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { commitmentCalendar, commitmentDue, commitmentStats, settledIndexes } from "../../src/domain/commitments.ts";
import { addDays, recurringForecast } from "../../src/domain/cycles.ts";
import { milestonePaid } from "../../src/domain/milestones.ts";
import { milestoneStatus } from "../../src/domain/projects.ts";
import { entryForm, valuesToSave } from "../../src/application/forms.ts";
import { must } from "../../src/guards.ts";
import { bahrainDate } from "../../src/locale.ts";
import { calendarEntries, plannedInCycle, shiftMonth } from "../../src/reports.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { hasDuePayment } from "../../supabase/functions/_shared/push.ts";
import { base, fill, newest, save, submit } from "./filled.ts";

const today = bahrainDate();
const bill = (s: Workspace, typed: object = {}) =>
  save(s, "recurring", {
    ...{ name: "Hosting", type: "expense", category: "Utilities", amount: 100 },
    ...{ accountId: "bank", frequency: "monthly", nextDue: today },
    ...typed,
  });
const lastBill = (s: Workspace) => must(s.recurring.at(-1), "schedule");
/** A project with one agreement and one milestone. */
function project(currency: string, amount: number) {
  let s = save(base(), "project", {
    ...{ name: "Kitchen", currency, budget: amount * 2, startDate: "2026-01-01" },
    targetDate: "2027-12-31",
  });
  const id = must(s.projects[0], "project").id,
    its = () => must(s.projects[0], "project"),
    step = (kind: string, data: object) => {
      s = save(s, kind, { projectId: id, ...data });
    };
  step("projectCategory", { name: "Work", budget: amount });
  step("projectContract", { name: "Builder", categoryId: its().categories[0]?.id, original: amount });
  step("projectMilestone", {
    ...{ name: "Paint", contractId: its().contracts[0]?.id, amount, due: "2026-12-01" },
  });
  return { s, id, milestone: must(its().milestones[0], "milestone").id };
}
const paid = (s: Workspace) => {
  const p = must(s.projects[0], "project"),
    m = must(p.milestones[0], "milestone");
  return [milestonePaid(s, p, m), milestoneStatus(s, p, m, "2026-12-15")];
};

test("a bill, a salary and a repayment keep the currency of their account", () => {
  const dollars = { accountId: "usd" };
  let s = bill(base(), dollars);
  s = submit(s, "record", lastBill(s).id);
  assert.equal(newest(s).currency, "USD");
  s = bill(s, { ...dollars, type: "income", isSalary: "yes", category: "Income", amount: 1000 });
  s = submit(s, "record", lastBill(s).id);
  assert.equal(newest(s).currency, "USD");
  s = save(s, "debt", { name: "Sam", balance: 500, installment: 50, nextDue: today });
  s = submit(s, "repayment", must(s.debts[0], "debt").id, dollars);
  assert.equal(newest(s).currency, "USD");
  // Those of older versions have none, and the calendar takes it from the account.
  const old = { ...s, transactions: s.transactions.map(({ currency: _currency, ...t }) => t) };
  assert.deepEqual(
    calendarEntries(old, today.slice(0, 7))
      .filter((row) => row.status === "recorded")
      .map((row) => row.currency),
    ["USD", "USD", "USD"],
  );
});
test("a dollar bill is worth to a milestone what it cost, also one of an older version", () => {
  const { s, id, milestone } = project("BHD", 100);
  let next = bill(s, { accountId: "usd" });
  next = submit(next, "record", lastBill(next).id);
  const link = (w: Workspace) =>
    save(w, "projectLink", { projectId: id, transactionId: newest(w).id, milestoneId: milestone });
  assert.deepEqual(paid(link(next)), [37.6, "Overdue"]);
  const old = structuredClone(next);
  delete newest(old).currency;
  assert.deepEqual(paid(link(old)), [37.6, "Overdue"]);
});

test("a monthly bill that becomes yearly is due again a year later", () => {
  let s = bill(base(), { nextDue: "2026-08-31" });
  const { id } = lastBill(s);
  for (let i = 0; i < 4; i++) s = submit(s, "record", id);
  assert.equal(lastBill(s).nextDue, "2026-12-31");
  s = submit(s, "recurring", id, { frequency: "yearly" });
  s = submit(s, "record", id);
  assert.equal(lastBill(s).nextDue, "2027-12-31");
  assert.equal(calendarEntries(s, "2027-12").length, 1);
});

const loan = (owed: number, nextDue: string) =>
  save(
    base([{ id: "loan", name: "Loan", type: "Loan", balance: -owed, installment: 100, loanOriginal: 900 }]),
    "loanInstallment",
    { loanId: "loan", accountId: "bank", amount: 100, interest: 5, nextDue },
  );
const account = (s: Workspace, id: string) => must(s.accounts.find((a) => a.id === id), id);
test("a loan and its schedule keep the same installment, wherever it is changed", () => {
  let s = loan(900, today);
  s = submit(s, "recurring", lastBill(s).id, { amount: "150" });
  assert.equal(account(s, "loan").installment, 150);
  s = submit(s, "editAccount", "loan", { name: "Car" });
  assert.deepEqual([lastBill(s).amount, lastBill(s).received], [150, 150]);
  s = submit(s, "editAccount", "loan", { installment: "80" });
  assert.deepEqual([lastBill(s).amount, lastBill(s).received], [80, 80]);
  // Where an older version let the two differ, a new name for the account changes neither.
  account(s, "loan").installment = 100;
  assert.equal(lastBill(submit(s, "editAccount", "loan", { name: "Van" })).amount, 80);
});
test("a loan that owes money again starts with its next date, and a corrected payment with the old one", () => {
  const month = shiftMonth(today.slice(0, 7), -3),
    s = loan(100, `${month}-10`),
    done = submit(s, "record", lastBill(s).id),
    payment = must(done.transactions.find((t) => t.type === "transfer"), "installment").id,
    then = `${shiftMonth(month, 1)}-10`,
    next = (w: Workspace) => lastBill(w).nextDue;
  assert.deepEqual([lastBill(done).paused, next(done)], [true, then]);
  const borrowed = next(submit(done, "editAccount", "loan", { balance: "-600" }));
  assert.ok(borrowed >= today && borrowed.endsWith("-10") && borrowed <= addDays(today, 31), borrowed);
  // This money was owed all along.
  assert.equal(next(save(done, "deleteTransaction", {}, payment)), then);
  assert.equal(next(submit(done, "editTransaction", payment, { amount: "50" })), then);
});

test("a milestone can be paid in full from an account in another currency", () => {
  const { s, id, milestone } = project("SAR", 1500),
    pay = (w: Workspace, amount: number, accountId = "bank") =>
      save(w, "projectPayment", {
        ...{ projectId: id, milestoneId: milestone, accountId, amount, name: "Paint", date: "2026-12-10" },
      });
  // 1,500 riyals are 150.4005 dinars, which nobody can type.
  assert.deepEqual(paid(pay(s, 150.4)), [1500, "Paid"]);
  assert.deepEqual(paid(pay(s, 150.401)), [1500, "Paid"]);
  assert.equal(paid(pay(s, 150.399))[1], "Overdue");
  assert.throws(() => pay(s, 150.402), /exceed/);
  assert.deepEqual(paid(pay(pay(s, 50), 100.401)), [1500, "Paid"]);
  // An expense that was there already.
  const spent = save(s, "transaction", {
      ...{ name: "Paint", type: "expense", category: "Other", accountId: "bank", amount: 150.401 },
      date: "2026-12-10",
    }),
    linked = save(spent, "projectLink", {
      ...{ projectId: id, transactionId: newest(spent).id, milestoneId: milestone },
    });
  assert.deepEqual(paid(linked), [1500, "Paid"]);
  // In one currency nothing is rounded away.
  const own = project("BHD", 100);
  const part = save(own.s, "projectPayment", {
    ...{ projectId: own.id, milestoneId: own.milestone, accountId: "bank", amount: 99.999 },
    ...{ name: "Paint", date: "2026-12-10" },
  });
  assert.deepEqual(paid(part), [99.999, "Overdue"]);
});
test("milestones stay inside the project, and one that is outside already can still be named", () => {
  const { s, id, milestone } = project("BHD", 100),
    dates = (targetDate: string) => submit(s, "project", id, { targetDate });
  assert.throws(() => dates("2026-11-01"), /Milestone dates must fit the project period/);
  assert.equal(dates("2026-12-01").projects[0]?.targetDate, "2026-12-01");
  // Older versions let the dates pass.
  const old = structuredClone(s);
  must(old.projects[0], "project").targetDate = "2026-11-01";
  assert.equal(submit(old, "project", id, { name: "Bathroom" }).projects[0]?.name, "Bathroom");
  const context = { projectId: id, contractId: s.projects[0]?.contracts[0]?.id },
    named = submit(old, "projectMilestone", milestone, { name: "Walls" }, context);
  assert.equal(named.projects[0]?.milestones[0]?.name, "Walls");
  assert.throws(
    () => submit(old, "projectMilestone", milestone, { due: "2026-12-02" }, context),
    /project period/,
  );
});

const subscription = (typed: object = {}) =>
  save(base(), "subscription", {
    ...{ name: "Gym", amount: 25, accountId: "bank", category: "Health" },
    ...{ frequency: "monthly", interval: 1, firstDue: "2026-01-05", ...typed },
  });
const plan = (s: Workspace) => must(s.subscriptions[0], "subscription");
const payPlan = (s: Workspace, typed: Record<string, string> = {}) =>
  submit(s, "subscriptionPayment", plan(s).id, typed);
test("a subscription goes on from today after a pause, and owes nothing for the time between", () => {
  let s = payPlan(subscription());
  s = save(s, "pauseSubscription", {}, plan(s).id);
  s = save(s, "resumeSubscription", {}, plan(s).id);
  const stats = commitmentStats(s, plan(s), "subscription", today);
  assert.ok(stats.due >= today && stats.due.endsWith("-05"), stats.due);
  assert.deepEqual([stats.overdue, stats.paid, plan(s).payments.length], [false, 25, 1]);
  assert.equal(plan(s).payments[0]?.due, "2026-01-05");
  // One that is not late keeps its dates.
  const ahead = subscription({ firstDue: addDays(today, 3) }),
    again = save(save(ahead, "pauseSubscription", {}, plan(ahead).id), "resumeSubscription", {}, plan(ahead).id);
  assert.equal(commitmentDue(plan(again), 0), addDays(today, 3));
});
test("a pause changes neither the day of the month nor what was paid already", () => {
  const resume = (s: Workspace) =>
      save(save(s, "pauseSubscription", {}, plan(s).id), "resumeSubscription", {}, plan(s).id),
    /** The dates that are asked for from now on, whatever was paid ahead. */
    asked = (s: Workspace, count: number) => {
      const settled = settledIndexes(plan(s)),
        open = Array.from({ length: 40 }, (_, i) => i).filter((i) => !settled.has(i));
      return open.slice(0, count).map((i) => commitmentDue(plan(s), i));
    };
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-03-30T09:00:00Z") });
  try {
    let s = resume(payPlan(subscription({ firstDue: "2026-10-31" })));
    assert.deepEqual(asked(s, 4), ["2027-03-31", "2027-04-30", "2027-05-31", "2027-06-30"]);
    // Neither does a change of its name, or another pause.
    s = submit(s, "subscription", plan(s).id, { name: "Studio" });
    assert.deepEqual(asked(resume(s), 2), ["2027-03-31", "2027-04-30"]);
    const leap = resume(subscription({ firstDue: "2024-02-29", frequency: "yearly" }));
    assert.deepEqual(asked(leap, 1), ["2028-02-29"]);
    // The first of three payments was taken back, so its number is free again.
    s = subscription({ firstDue: "2026-11-15" });
    for (let i = 0; i < 3; i++) s = payPlan(s, { method: "manual" });
    s = resume(save(s, "undoSubscriptionPayment", { index: 0 }, plan(s).id));
    assert.deepEqual(asked(s, 3), ["2027-04-15", "2027-05-15", "2027-06-15"]);
    assert.deepEqual(plan(s).payments.map((p) => p.due), ["2026-12-15", "2027-01-15"]);
    // A payment keeps its transaction, and one that was made ahead is not asked for again.
    s = subscription({ firstDue: "2027-02-15" });
    for (let i = 0; i < 4; i++) s = payPlan(s);
    s = save(s, "deleteTransaction", {}, must(plan(s).payments[0]?.transactionId, "first"));
    s = resume(s);
    assert.deepEqual(asked(s, 2), ["2027-06-15", "2027-07-15"]);
    assert.equal(plan(s).payments.length, 3);
  } finally {
    mock.timers.reset();
  }
});
test("a payment from before a pause that is taken back is asked for again, and nothing else is", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-03-20T09:00:00Z") });
  try {
    let s = subscription({ firstDue: "2026-10-15" });
    for (let i = 0; i < 2; i++) s = payPlan(s, { method: "manual" });
    s = save(s, "pauseSubscription", {}, plan(s).id);
    s = save(s, "resumeSubscription", {}, plan(s).id);
    const next = (of: Workspace) => commitmentStats(of, plan(of), "subscription", bahrainDate());
    assert.deepEqual([next(s).due, next(s).number], ["2027-04-15", 3]);
    assert.deepEqual(commitmentCalendar(s, "2027-02"), []);
    assert.equal(hasDuePayment(s, "2027-04-14"), false);
    assert.equal(hasDuePayment(s, "2027-04-15"), true);
    s = save(s, "undoSubscriptionPayment", { index: 1 }, plan(s).id);
    assert.deepEqual([next(s).due, next(s).number], ["2026-11-15", 2]);
    assert.equal(next(payPlan(s, { method: "manual" })).due, "2027-04-15");
  } finally {
    mock.timers.reset();
  }
});
test("a plan that was paused before its first payment goes on from its next date with another rhythm", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-03-20T09:00:00Z") });
  try {
    let s = subscription({ firstDue: "2026-10-31" });
    s = save(s, "pauseSubscription", {}, plan(s).id);
    s = save(s, "resumeSubscription", {}, plan(s).id);
    const change = (typed: Record<string, string>) => {
      const next = submit(s, "subscription", plan(s).id, typed),
        stats = commitmentStats(next, plan(next), "subscription", bahrainDate());
      return [stats.due, stats.overdue, commitmentDue(plan(next), stats.index + 1)];
    };
    assert.equal(entryForm("subscription", plan(s).id, s).values.firstDue, "2027-03-31");
    // The day of the month stays the 31st, also when a shorter month was shown.
    assert.deepEqual(change({ name: "Studio" }), ["2027-03-31", false, "2027-04-30"]);
    assert.deepEqual(change({ frequency: "yearly" }), ["2027-03-31", false, "2028-03-31"]);
    assert.deepEqual(change({ interval: "3" }), ["2027-03-31", false, "2027-06-30"]);
    assert.deepEqual(change({ firstDue: "2027-05-10" }), ["2027-05-10", false, "2027-06-10"]);
    // Whoever types the first date back means it.
    assert.deepEqual(change({ firstDue: "2026-10-31" }), ["2026-10-31", true, "2026-11-30"]);
  } finally {
    mock.timers.reset();
  }
});
test("a plan keeps its day of the month when a shorter month was the next one", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-02-10T09:00:00Z") });
  try {
    let s = subscription({ firstDue: "2026-10-31" });
    s = save(s, "pauseSubscription", {}, plan(s).id);
    s = save(s, "resumeSubscription", {}, plan(s).id);
    const dates = (interval: string) => {
      let next = submit(s, "subscription", plan(s).id, { interval });
      const due: string[] = [];
      for (let i = 0; i < 4; i++) {
        due.push(commitmentStats(next, plan(next), "subscription", bahrainDate()).due);
        next = payPlan(next, { method: "manual" });
      }
      return due;
    };
    assert.equal(entryForm("subscription", plan(s).id, s).values.firstDue, "2027-02-28");
    assert.deepEqual(dates("2"), ["2027-02-28", "2027-04-30", "2027-06-30", "2027-08-31"]);
    assert.deepEqual(dates("3"), ["2027-02-28", "2027-05-31", "2027-08-31", "2027-11-30"]);
  } finally {
    mock.timers.reset();
  }
});
test("a plan that was paid on another device meanwhile can still be renamed", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-03-20T09:00:00Z") });
  try {
    let s = subscription({ firstDue: "2026-10-15" });
    s = save(s, "pauseSubscription", {}, plan(s).id);
    s = save(s, "resumeSubscription", {}, plan(s).id);
    const typed = fill(entryForm("subscription", plan(s).id, s), { name: "Studio" }),
      paid = save(payPlan(s, { method: "manual" }), "subscription", typed, plan(s).id);
    assert.equal(plan(paid).name, "Studio");
    assert.equal(commitmentStats(paid, plan(paid), "subscription", bahrainDate()).due, "2027-05-15");
  } finally {
    mock.timers.reset();
  }
});
test("a next date that was only confirmed does not undo a pause on another device", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-03-20T09:00:00Z") });
  try {
    let s = subscription({ firstDue: "2026-10-15" });
    const form = entryForm("subscription", plan(s).id, s),
      typed = valuesToSave(form, { ...form.values, amount: "30" }, new Set(["amount", "firstDue"]));
    s = save(s, "pauseSubscription", {}, plan(s).id);
    mock.timers.setTime(Date.parse("2027-06-20T09:00:00Z"));
    s = save(save(s, "resumeSubscription", {}, plan(s).id), "subscription", typed, plan(s).id);
    const { due, overdue } = commitmentStats(s, plan(s), "subscription", bahrainDate());
    assert.deepEqual([plan(s).amount, due, overdue], [30, "2027-07-15", false]);
    // Deleted there, it does not come back.
    const gone = save(s, "deleteSubscription", {}, plan(s).id);
    assert.throws(() => save(gone, "subscription", typed, plan(s).id), /This plan no longer exists/);
  } finally {
    mock.timers.reset();
  }
});
test("a subscription goes on from the day it was resumed, however late that reaches the server", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-04-14T09:00:00Z") });
  try {
    let s = subscription({ firstDue: "2026-10-15" });
    for (let i = 0; i < 2; i++) s = payPlan(s, { method: "manual" });
    s = save(s, "pauseSubscription", {}, plan(s).id);
    mock.timers.setTime(Date.parse("2027-04-16T09:00:00Z"));
    s = save(s, "resumeSubscription", { date: "2027-04-14" }, plan(s).id);
    s = payPlan(s, { method: "manual" });
    assert.equal(plan(s).payments.at(-1)?.due, "2027-04-15");
    s = submit(s, "subscription", plan(s).id, { name: "Studio" });
    assert.equal(commitmentStats(s, plan(s), "subscription", bahrainDate()).due, "2027-05-15");
  } finally {
    mock.timers.reset();
  }
});
test("the history of a subscription shows what was really paid", () => {
  const first = { firstDue: today },
    amounts = (s: Workspace) => plan(s).payments.map((p) => p.amount);
  assert.deepEqual(amounts(payPlan(subscription(first), { amount: "30" })), [30]);
  assert.deepEqual(amounts(payPlan(subscription(first), { accountId: "usd", amount: "100" })), [37.6]);
  // The suggested amount in another currency is the planned price, whatever it comes to there.
  const odd = subscription({ ...first, amount: 4.99, accountId: "usd" });
  assert.deepEqual(amounts(payPlan(odd, { accountId: "bank" })), [4.99]);
  assert.deepEqual(amounts(payPlan(subscription(first), { method: "manual" })), [25]);
});

test("a missed bill counts once, on every page, until it is recorded", () => {
  const now = "2026-12-30",
    of = (frequency: string, nextDue: string) => bill(base(), { amount: 10, frequency, nextDue }),
    late = (s: Workspace) => {
      const planned = plannedInCycle(s, "2026-12", now);
      return [...planned.late, ...planned.due].filter((row) =>
        "date" in row ? row.date < now : true,
      ).length;
    };
  for (const s of [of("weekly", "2026-12-02"), of("daily", "2026-12-20"), of("monthly", "2026-09-10")])
    assert.equal(late(s), 1);
  const days = calendarEntries(of("weekly", "2026-12-08"), "2026-12", now);
  assert.deepEqual(days.map((row) => row.date), ["2026-12-08"]);
  assert.equal(calendarEntries(of("weekly", "2026-12-08"), "2027-01", now).length, 4);
});
test("the forecast plans no more than what is still owed", () => {
  const debt = save(base(), "debt", {
    ...{ name: "Sam", balance: 30, installment: 100, nextDue: today },
  });
  assert.equal(recurringForecast(debt).expenses, 30);
  assert.equal(recurringForecast(loan(30, today)).expenses, 35);
});
