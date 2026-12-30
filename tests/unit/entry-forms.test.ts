import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { entryForm, followChange, isShown, valuesToSave } from "../../src/application/forms.ts";
import { typedText, typingProblem } from "../../src/application/fieldOptions.ts";
import type { FormSpec } from "../../src/application/forms.ts";
import { applyEntry, togglePlan } from "../../src/application/workspace.ts";
import type { EntryInput } from "../../src/application/workspace.ts";
import { cycleKey, shiftPeriod } from "../../src/domain/cycles.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { blankState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import { setDisplayPreferences } from "../../src/locale.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { submit } from "./filled.ts";

afterEach(() => setDisplayPreferences());
let ids = 0;
const save = (s: Workspace, kind: string, data: EntryInput = {}, id?: string) =>
  applyEntry(s, kind, data, id, () => `form-${++ids}`);
const base = () =>
  normalizeWorkspace({
    ...blankState(),
    accounts: [
      { id: "bank", name: "Bank", type: "Current account", balance: 1000 },
      { id: "card", name: "Card", type: "Credit card", balance: 0, limit: 200 },
    ],
  });
const names = (form: FormSpec, extra = false) =>
  form.fields
    .filter((f) => isShown(f, form.values) && Boolean(f.extra) === extra)
    .map((f) => f.name);
const field = (form: FormSpec, name: string) =>
  must(form.fields.find((f) => f.name === name), name);
const first = (s: Workspace) => must(s.transactions[0], "transaction");
const expense = {
  type: "expense",
  accountId: "bank",
  category: "Home",
  name: "Paint",
  amount: 10,
  date: "2026-10-15",
};

test("a new transaction asks for six things, in this order", () => {
  const form = entryForm("transaction", undefined, base());
  assert.deepEqual(names(form), ["type", "amount", "category", "name", "accountId", "date"]);
  assert.equal(field(form, "name").label, "Description");
  assert.deepEqual(names(form, true), [
    ...["projectId", "time", "labels", "note"],
    ...["payeeId", "location", "rewardPoints", "receipt"],
  ]);
  const income = entryForm("transaction", undefined, base(), { draft: { type: "income" } });
  assert.ok(names(income, true).includes("salaryMonth"));
});

test("an expense added from its project shows the project", () => {
  const s = save(base(), "project", { name: "Kitchen", budget: 100 }),
    form = entryForm("transaction", must(s.projects[0], "project").id, s);
  assert.ok(names(form).includes("projectId"));
  assert.equal(form.values.projectId, must(s.projects[0], "project").id);
});

test("a transaction without a description is called by its category", () => {
  const add = (data: EntryInput) => first(save(base(), "transaction", { ...expense, ...data })).name;
  assert.equal(add({ name: "" }), "Home");
  assert.equal(add({ name: "  " }), "Home");
  assert.equal(add({ name: "Paint" }), "Paint");
  assert.equal(add({ name: "", category: "Food & drink / Groceries" }), "Groceries");
  assert.equal(add({ name: "", category: `Long / ${"x".repeat(100)}` }).length, 80);
  setDisplayPreferences({ language: "ar" });
  assert.equal(add({ name: "" }), "المنزل");
  assert.equal(add({ name: "", category: "Pets" }), "Pets");
  setDisplayPreferences();
  assert.throws(() => add({ name: "", category: "" }), /Enter a name/);
  for (const [kind, data] of [
    ["goal", { target: 5, saved: 0 }],
    ["project", { budget: 5 }],
    ["account", { type: "Cash", balance: 0 }],
    ["debt", { balance: 5, installment: 1, nextDue: "2026-10-15" }],
  ] satisfies [string, EntryInput][])
    assert.throws(() => save(base(), kind, { ...data, name: "" }), /Enter a name|name between 1/, kind);
});

test("the category follows the type of a new transaction until someone chooses one", () => {
  const form = entryForm("transaction", undefined, base()),
    change = (values: Record<string, unknown>, type: string, touched = ["type"]) =>
      followChange(form, { ...values, type }, "type", new Set(touched));
  const income = change(form.values, "income");
  assert.equal(income.category, "Income");
  assert.equal(change(income, "expense").category, "Shopping");
  assert.equal(form.values.category, "Shopping");
  const chosen = { ...form.values, category: "Health" };
  assert.equal(change(chosen, "income", ["type", "category"]).category, "Health");
  // From a button that already knows the category.
  const drafted = entryForm("transaction", undefined, base(), { draft: { type: "income", category: "Income" } });
  assert.equal(
    followChange(drafted, { ...drafted.values, type: "expense" }, "type", new Set(["type"])).category,
    "Shopping",
  );
  // Another change, and the form of a stored transaction, leave the category alone.
  assert.equal(followChange(form, { ...form.values, type: "income" }, "amount", new Set()).category, "Shopping");
  const s = save(base(), "transaction", expense),
    edit = entryForm("editTransaction", first(s).id, s);
  assert.equal(followChange(edit, { ...edit.values, type: "income" }, "type", new Set(["type"])).category, "Home");
});

test("the category follows only to categories that the list has", () => {
  let s = save(base(), "category", { name: "Earnings" }, "Income");
  s = save(s, "category", { name: "Shops" }, "Shopping");
  const form = entryForm("transaction", undefined, s);
  assert.ok(field(form, "category").options?.includes(String(form.values.category)));
  const income = (of: typeof form) =>
    followChange(of, { ...of.values, type: "income" }, "type", new Set(["type"])).category;
  assert.equal(income(form), "Earnings");
  s = save(base(), "deleteCategory", {}, "Income");
  assert.equal(income(entryForm("transaction", undefined, s)), "Shopping");
});

test("a bill that becomes an expense starts in the first category of spending", () => {
  const form = entryForm("recurring", undefined, base(), { draft: { type: "income", name: "Salary" } });
  const values = { ...form.values, type: "expense" };
  assert.equal(followChange(form, values, "type", new Set(["type"])).category, "Shopping");
});

test("a form that is back at its first type has its first category again", () => {
  const s = save(base(), "category", { name: "Freelance" }),
    form = entryForm("transaction", undefined, s, { draft: { type: "income", category: "Freelance" } }),
    turn = (values: Record<string, unknown>, type: string) =>
      followChange(form, { ...values, type }, "type", new Set(["type"]));
  assert.equal(turn(turn(form.values, "expense"), "income").category, "Freelance");
});

test("income from the home screen of a phone starts in the category of income", () => {
  const started = (s: ReturnType<typeof base>, type: string) =>
    entryForm("transaction", undefined, s, { draft: { type, date: "2026-12-01" } }).values.category;
  assert.equal(started(base(), "income"), "Income");
  assert.equal(started(save(base(), "category", { name: "Earnings" }, "Income"), "income"), "Earnings");
  assert.equal(started(base(), "expense"), "Shopping");
});

test("a new date of maturity counts for more than the tenure it had", () => {
  const terms = { startDate: "2026-01-31", tenure: "12", balance: "1000" },
    s = submit(base(), "account", undefined, { name: "Deposit", type: "Fixed deposit", ...terms }),
    of = (state: typeof s) => {
      const a = state.accounts.find((row) => row.name === "Deposit");
      return [a?.maturity, Number(entryForm("editAccount", a?.id, state).values.tenure)];
    },
    id = s.accounts.find((row) => row.name === "Deposit")?.id,
    edit = (typed: Record<string, string>) => of(submit(s, "editAccount", id, typed));
  assert.deepEqual(of(s), ["2027-01-31", 12]);
  assert.deepEqual(edit({ maturity: "2027-06-30" }), ["2027-06-30", 0]);
  assert.deepEqual(edit({ startDate: "2027-01-31", maturity: "2027-07-31" }), ["2027-07-31", 0]);
  // A renewal that ends after the same number of months keeps them.
  assert.deepEqual(edit({ startDate: "2027-01-31", maturity: "2028-01-31" }), ["2028-01-31", 12]);
  assert.deepEqual(edit({ tenure: "6" }), ["2026-07-31", 6]);
  assert.deepEqual(edit({ startDate: "2026-03-15" }), ["2027-03-15", 12]);
  assert.deepEqual(edit({ apr: "3" }), ["2027-01-31", 12]);
});

test("an account asks only for what its type needs", () => {
  const form = entryForm("account", undefined, base()),
    shown = (type: string) =>
      form.fields.filter((f) => !f.extra && isShown(f, { ...form.values, type })).map((f) => f.name);
  const always = ["name", "type", "balance", "currency"];
  assert.deepEqual(shown("Cash"), always);
  assert.deepEqual(shown("Current account"), always);
  assert.deepEqual(shown("Credit card"), [...always, "limit", "apr"]);
  assert.deepEqual(shown("Investment"), [...always, "cost"]);
  assert.deepEqual(shown("Loan"), [...always, "loanOriginal", "installment", "apr", "startDate", "maturity"]);
  assert.deepEqual(shown("Fixed deposit"), [...always, "apr", "startDate", "maturity"]);
  // Values that arrive without their field are still accepted.
  const s = save(base(), "account", { name: "Wallet", type: "Cash", balance: 1, limit: 5, apr: 2 });
  assert.equal(s.accounts.at(-1)?.limit, 5);
  assert.equal(s.accounts.at(-1)?.apr, 2);
});

test("what an account has stored stays in reach when its type does not need it", () => {
  const s = save(base(), "account", { name: "Wallet", type: "Cash", balance: 1, limit: 5 }),
    form = entryForm("editAccount", must(s.accounts.at(-1), "wallet").id, s);
  assert.ok(names(form, true).includes("limit"));
  assert.ok(!names(form, true).includes("apr"));
});

test("the edit form says whether an account counts in the total", () => {
  const opened = (includeInTotal?: string) => {
    const s = save(base(), "account", { name: "Wallet", type: "Cash", balance: 1, includeInTotal });
    return entryForm("editAccount", must(s.accounts.at(-1), "wallet").id, s).values.includeInTotal;
  };
  assert.equal(opened("no"), "no");
  assert.equal(opened("yes"), "yes");
  // An older account does not say, and counts.
  assert.equal(entryForm("editAccount", "bank", base()).values.includeInTotal, "yes");
});

test("a hidden field saves what the form was opened with", () => {
  const form = entryForm("account", undefined, base()),
    typed = { ...form.values, name: "Wallet", type: "Credit card", balance: "1", limit: "300" };
  assert.equal(valuesToSave(form, typed, new Set(["limit"])).limit, "300");
  assert.equal(valuesToSave(form, { ...typed, type: "Cash" }, new Set(["limit"])).limit, "0");
  const s = base(),
    edit = entryForm("editAccount", "card", s),
    saved = save(
      s,
      "editAccount",
      valuesToSave(edit, { ...edit.values, limit: "300", type: "Cash" }, new Set(["limit", "type"])),
      "card",
    );
  assert.equal(saved.accounts.find((a) => a.id === "card")?.limit, 200);
});

test("the other long forms keep what most people skip apart", () => {
  const s = base(),
    main = (kind: string, draft = {}) => names(entryForm(kind, undefined, s, { draft }));
  assert.deepEqual(main("recurring"), ["name", "type", "amount", "category", "accountId", "frequency", "nextDue"]);
  assert.deepEqual(main("recurring", { type: "income" }), [
    ...["name", "type", "amount", "accountId", "isSalary", "frequency", "nextDue"],
  ]);
  assert.deepEqual(main("recurring", { type: "transfer" }), [
    ...["name", "type", "amount", "accountId", "toAccountId", "frequency", "nextDue"],
  ]);
  assert.deepEqual(names(entryForm("subscription", undefined, s)), [
    ...["name", "amount", "category", "accountId", "firstDue", "frequency"],
  ]);
  assert.deepEqual(names(entryForm("installment", undefined, s)), [
    ...["name", "total", "count", "category", "accountId", "firstDue", "frequency"],
  ]);
  assert.deepEqual(main("project"), ["name", "budget"]);
  assert.deepEqual(main("debt"), ["name", "direction", "balance", "installment", "nextDue"]);
  assert.deepEqual(names(entryForm("warranty", undefined, s)), ["name", "purchased", "expires", "receipt"]);
  assert.deepEqual(names(entryForm("transfer", undefined, s)), ["accountId", "toAccountId", "amount", "date"]);
});

test("a schedule keeps only what its direction uses", () => {
  const plan = {
      name: "Pay",
      amount: 5,
      category: "Home",
      accountId: "bank",
      toAccountId: "card",
      isSalary: "yes",
      frequency: "monthly",
      nextDue: "2026-10-15",
    },
    saved = (type: string) => must(save(base(), "recurring", { ...plan, type }).recurring[0], "schedule");
  assert.equal(saved("expense").isSalary, false);
  assert.equal(saved("expense").toAccountId, "");
  assert.equal(saved("income").isSalary, true);
  assert.equal(saved("transfer").toAccountId, "card");
  // A salary month belongs to income only, so only income asks for it.
  const s = save(base(), "recurring", { ...plan, type: "expense" }),
    id = must(s.recurring[0], "schedule").id;
  assert.ok(!entryForm("record", id, s).fields.some((f) => f.name === "salaryMonth"));
  const income = save(base(), "recurring", { ...plan, type: "income" });
  assert.ok(names(entryForm("record", must(income.recurring[0], "schedule").id, income)).includes("salaryMonth"));
});

test("saving an edit form unchanged loses nothing that was stored", () => {
  let s = save(base(), "payee", { name: "Alex", role: "both" });
  const payeeId = must(s.payees[0], "contact").id;
  s = save(s, "account", {
    name: "Deposit",
    type: "Cash",
    balance: 5,
    ...{ limit: 1, apr: 2, cost: 3, installment: 4, loanOriginal: 5, last4: "1234" },
    ...{ startDate: "2026-01-01", tenure: 12, color: "#23566d", icon: "◆", rewardRate: 2 },
    includeInTotal: "no",
  });
  s = save(s, "project", { name: "Kitchen", budget: 100, notes: "Sink", targetDate: "2027-01-01", currency: "USD" });
  s = save(s, "transaction", {
    ...expense,
    projectId: must(s.projects[0], "project").id,
    payeeId,
    time: "10:30",
    labels: "home, trip",
    note: "Receipt kept",
    location: "Manama",
    rewardPoints: 3,
  });
  s = save(s, "transaction", { ...expense, type: "income", salaryMonth: "2026-11" });
  s = save(s, "debt", { name: "Car", lender: "Sam", balance: 50, installment: 5, nextDue: "2026-10-31" });
  s = save(s, "recurring", { ...expense, frequency: "monthly", nextDue: "2026-10-31" });
  for (const kind of ["subscription", "installment"])
    s = save(s, kind, {
      ...expense,
      ...{ payeeId, provider: "Sam", note: "Plan", total: 12, count: 5, interval: 2 },
      ...{ trialEnds: "2026-12-01", website: "https://example.com/", firstDue: "2026-10-31", frequency: "monthly" },
    });
  s = save(s, "warranty", {
    ...{ name: "Laptop", category: "Home", brand: "B", serial: "1", retailer: "Shop", notes: "N" },
    ...{ purchased: "2026-01-01", expires: "2027-01-01" },
  });
  // A form sends its empty fields as empty text, which stands for nothing.
  const filled = (id: string, s: Workspace): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(must([...Object.values(s)].flat().find((row) => row.id === id), id)).filter(
        ([, value]) => value !== "" && value !== undefined,
      ),
    );
  for (const [kind, id] of [
    ["editAccount", must(s.accounts.at(-1), "account").id],
    ["project", must(s.projects[0], "project").id],
    ...s.transactions.map((t) => ["editTransaction", t.id] as const),
    ["editDebt", must(s.debts[0], "debt").id],
    ["recurring", must(s.recurring[0], "schedule").id],
    ["subscription", must(s.subscriptions[0], "subscription").id],
    ["installment", must(s.installments[0], "installment").id],
    ["warranty", must(s.warranties[0], "warranty").id],
  ] as const) {
    const form = entryForm(kind, id, s),
      next = save(s, kind, valuesToSave(form, form.values, new Set()), id);
    assert.deepEqual(filled(id, next), filled(id, s), kind);
    assert.deepEqual(next.accounts.map((a) => a.balance), s.accounts.map((a) => a.balance), kind);
  }
});

test("a transaction of an archived project can still be edited", () => {
  let s = save(base(), "project", { name: "Kitchen", budget: 100 });
  s = save(s, "project", { name: "Garden", budget: 100 });
  const [kitchen, garden] = s.projects.map((p) => p.id);
  s = save(s, "transaction", { ...expense, projectId: kitchen });
  s = togglePlan(s, "archive", kitchen);
  const form = entryForm("editTransaction", first(s).id, s);
  assert.deepEqual(
    field(form, "projectId").options?.map((o) => (typeof o === "string" ? o : o.value)),
    ["", kitchen, garden],
  );
  assert.equal(first(save(s, "editTransaction", { ...form.values, amount: "12" }, first(s).id)).amount, 12);
  const moved = save(s, "editTransaction", { ...form.values, projectId: garden }, first(s).id);
  assert.equal(first(moved).projectId, garden);
  // Neither a new payment nor another transaction may go to the archived project.
  assert.throws(() => save(s, "transaction", { ...expense, projectId: kitchen }), /active project/);
  assert.throws(
    () => save(moved, "editTransaction", { ...first(moved), projectId: kitchen }, first(moved).id),
    /active project/,
  );
  assert.ok(
    !field(entryForm("editTransaction", first(moved).id, moved), "projectId").options?.some(
      (o) => typeof o !== "string" && o.value === kitchen,
    ),
  );
});

test("a payment that leaves its project also leaves the agreement and its documents", () => {
  let s = save(base(), "project", { name: "Kitchen", budget: 100, startDate: "2026-10-01" });
  const project = () => must(s.projects[0], "project"),
    context = { projectId: project().id };
  s = save(s, "projectCategory", { ...context, name: "Works", budget: 100 });
  s = save(s, "projectContract", {
    ...context,
    name: "Painter",
    categoryId: must(project().categories[0], "category").id,
    original: 50,
  });
  s = save(s, "projectMilestone", {
    ...context,
    name: "Deposit",
    contractId: must(project().contracts[0], "agreement").id,
    amount: 20,
    due: "2026-10-20",
  });
  s = save(s, "projectPayment", {
    ...context,
    milestoneId: must(project().milestones[0], "milestone").id,
    accountId: "bank",
    amount: 10,
    date: "2026-10-15",
  });
  s = save(s, "projectDocument", {
    ...context,
    name: "Invoice",
    file: "data:text/plain;base64,SGVsbG8=",
    transactionId: first(s).id,
  });
  const form = entryForm("editTransaction", first(s).id, s);
  s = save(s, "editTransaction", { ...form.values, projectId: "" }, first(s).id);
  assert.equal(first(s).contractId, undefined);
  assert.equal(first(s).milestoneId, undefined);
  assert.equal(project().documents[0]?.transactionId, "");
});

const budget = (s: Workspace, key: string, data: EntryInput = {}) =>
  save(s, "cycleBudget", { name: "Monthly", key, currency: "BHD", limit: 100, categoryMode: "all", ...data });

test("editing a cycle budget leaves out what cannot be changed", () => {
  let s = budget(base(), "2026-10");
  const row = must(s.cycleBudgets[0], "budget"),
    form = entryForm("cycleBudget", row.id, s);
  assert.ok(!form.fields.some((f) => f.name === "key" || f.name === "currency"));
  assert.ok(entryForm("cycleBudget", undefined, s).fields.some((f) => f.name === "key"));
  // Only the fields of the form, without the month.
  s = save(
    s,
    "cycleBudget",
    { ...Object.fromEntries(form.fields.map((f) => [f.name, form.values[f.name]])), limit: 120 },
    row.id,
  );
  assert.deepEqual(
    [s.cycleBudgets[0]?.key, s.cycleBudgets[0]?.currency, s.cycleBudgets[0]?.limit],
    ["2026-10", "BHD", 120],
  );
});

test("a new or copied cycle budget starts in the first cycle that is free", () => {
  let s = base();
  s.settings.cycleStartDay = 25;
  const now = cycleKey(s),
    suggested = () => [
      entryForm("cycleBudget", undefined, s).values.key,
      entryForm("copyCycle", s.cycleBudgets[0]?.id, s).values.key,
    ];
  assert.equal(entryForm("cycleBudget", undefined, s).values.key, now);
  s = budget(s, now);
  assert.deepEqual(suggested(), [shiftPeriod(now, 1), shiftPeriod(now, 1)]);
  s = budget(s, shiftPeriod(now, 2));
  assert.deepEqual(suggested(), [shiftPeriod(now, 1), shiftPeriod(now, 1)]);
  s = budget(s, shiftPeriod(now, 1), { currency: "USD" });
  assert.deepEqual(suggested(), [shiftPeriod(now, 3), shiftPeriod(now, 3)]);
  // What is suggested can be saved, also after the cycle day was changed.
  s.settings.cycleStartDay = 10;
  const form = entryForm("copyCycle", s.cycleBudgets[0]?.id, s);
  assert.equal(save(s, "copyCycle", form.values, s.cycleBudgets[0]?.id).cycleBudgets.length, 4);
});

test("a cycle that already has a budget is refused by the name of that budget", () => {
  let s = budget(base(), "2026-10", { name: "October plan" });
  assert.throws(() => budget(s, "2026-10"), /^Error: October plan already covers 1 Oct 2026 to 31 Oct 2026\./);
  assert.throws(
    () => save(s, "copyCycle", { key: "2026-10" }, s.cycleBudgets[0]?.id),
    /October plan already covers/,
  );
  // Cycles that start on another day overlap in part.
  s = budget(s, "2026-12", { name: "December plan" });
  s.settings.cycleStartDay = 15;
  assert.throws(() => budget(s, "2026-11"), /October plan already covers/);
  setDisplayPreferences({ language: "ar" });
  assert.throws(() => budget(s, "2026-11"), /تغطي/);
});
test("a field says what is wrong with a number or a year before it is saved", () => {
  assert.equal(typingProblem("number", "12.500"), "");
  assert.equal(typingProblem("number", "١٢٫٥"), "");
  assert.equal(typingProblem("number", ""), "");
  assert.match(typingProblem("number", "12 or so"), /Enter a number/);
  assert.equal(typingProblem("date", ""), "");
  assert.equal(typingProblem("date", "2026-12-29"), "");
  // What a browser gives for a year typed as 26.
  assert.match(typingProblem("date", "0026-12-29"), /four digits/);
  assert.equal(typingProblem("text", "0026-12-29"), "");
});

test("a number typed behind the 0 a field starts with replaces it", () => {
  for (const [before, typed, kept] of [
    ["0", "0120", "120"],
    ["0", "01", "1"],
    ["-0", "-05", "-5"],
    ["٠", "٠١", "١"],
    ["0", "0", "0"],
    ["0", "0.5", "0.5"],
    ["٠", "٠٫٥", "٠٫٥"],
    ["0", "-0", "-0"],
    ["0", "100", "100"],
    // Someone who takes the 1 of 100.500 away to write a 2 still means 200.500.
    ["100.500", "00.500", "00.500"],
    ["00.500", "200.500", "200.500"],
    ["", "007", "007"],
  ] as const)
    assert.equal(typedText("number", typed, before), kept);
  assert.equal(typedText("text", "007", "0"), "007");
});
