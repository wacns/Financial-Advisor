// Transactions, templates, categories, projects and files keep what a person put into them.
import test from "node:test";
import assert from "node:assert/strict";
import { fieldOf } from "../../src/application/formState.ts";
import { typingProblem } from "../../src/application/fieldOptions.ts";
import { entryForm } from "../../src/application/forms.ts";
import { fromTemplate } from "../../src/domain/ledger.ts";
import { backupProblem, checkFile } from "../../src/domain/file-size.ts";
import { categoryPaths, incomeCategory, readCategory } from "../../src/domain/categories.ts";
import { backupText, importCSV, parseBackup } from "../../src/domain/imports.ts";
import { parseTransactionText } from "../../src/domain/capture.ts";
import { spellOutNotes } from "../../src/application/captureText.ts";
import { transactionCSV } from "../../src/application/workspace.ts";
import { errorMessage, must } from "../../src/guards.ts";
import { categories } from "../../src/finance.ts";
import { bahrainDate } from "../../src/locale.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { balance, base, newest, save, submit, uuid } from "./filled.ts";

const today = bahrainDate();
const spend = (s: Workspace, typed: object = {}) =>
  save(s, "transaction", {
    ...{ name: "Lunch", type: "expense", category: "Food & drink", accountId: "bank" },
    ...{ amount: 5, date: "2026-11-14", ...typed },
  });
const template = (s: Workspace) => must(s.templates[0], "template");
const asTemplate = (s: Workspace) =>
  save(s, "template", { transactionId: newest(s).id, name: "Again" });

test("a file of this app adds only the rows of the chosen account", () => {
  const s = spend(spend(base([{ id: "card", name: "Card", type: "Credit card", balance: 0 }])), {
      ...{ accountId: "card", name: "Shoes", amount: 30 },
    }),
    again = importCSV(s, transactionCSV(s, s.transactions), "bank", uuid);
  assert.deepEqual([again.added, again.skipped, again.elsewhere], [0, 1, 1]);
  assert.equal(balance(again.state), balance(s));
  // A bank calls its own account something else.
  const file = "date,type,amount,name,account\n2026-11-20,expense,3,Tea,Main 001\n2026-11-20,expense,4,Bus,Bank";
  assert.deepEqual(
    [importCSV(s, file, "bank", uuid)].map(({ added, elsewhere }) => [added, elsewhere]),
    [[2, 0]],
  );
});
test("a file of this app can hold accounts in several currencies", () => {
  const s = spend(spend(base()), { accountId: "usd", name: "Book", amount: 9 }),
    file = transactionCSV(s, s.transactions),
    into = (id: string) => {
      const { added, skipped, elsewhere } = importCSV(s, file, id, uuid);
      return [added, skipped, elsewhere];
    };
  assert.deepEqual([into("bank"), into("usd")], [[0, 1, 1], [0, 1, 1]]);
  // A row that is meant for this account still has to be in its currency.
  const wrong = "date,type,amount,currency,account\n2026-11-20,expense,3,USD,Bank";
  assert.throws(() => importCSV(s, wrong, "bank", uuid), /currency/);
  // Two accounts can share a name, one for each currency.
  const pair = [
      { id: "one", name: "Pearl", currency: "BHD", balance: 100 },
      { id: "other", name: "Pearl", currency: "USD", balance: 100 },
    ],
    both = spend(spend(base(pair), { accountId: "one" }), { accountId: "other", name: "Book" }),
    twins = transactionCSV(both, both.transactions);
  for (const id of ["one", "other"]) {
    const { added, skipped, elsewhere } = importCSV(both, twins, id, uuid);
    assert.deepEqual([added, skipped, elsewhere], [0, 1, 1], id);
  }
});
test("a file with thousands of tagged rows takes no longer than one without tags", () => {
  const file = (tags: string) =>
      ["date,type,amount,name,labels"]
        .concat(Array.from({ length: 1500 }, (_, i) => `2026-11-20,expense,1,Row ${i},"${tags}"`))
        .join("\n"),
    time = (tags: string) => {
      const start = performance.now(),
        { state, added } = importCSV(base(), file(tags), "bank", uuid);
      assert.equal(added, 1500);
      assert.equal(newest(state).labels?.length ?? 0, tags ? 3 : 0);
      return performance.now() - start;
    };
  time("");
  const plain = time("");
  assert.ok(time("Trip, Food, Work") < plain * 3 + 150);
});
test("a backup with many attachments can be restored, and one that cannot be is refused at once", () => {
  const s = base(),
    receipt = `data:image/png;base64,${"A".repeat(1_400_000)}`;
  s.warranties = Array.from({ length: 14 }, (_, i) => ({
    ...{ id: `w${i}`, name: `Item ${i}`, category: "Other", brand: "", serial: "", retailer: "" },
    ...{ purchased: "2026-01-01", expires: "2027-01-01", notes: "", receipt },
  }));
  const text = backupText(s);
  assert.ok(text.length > 16_000_000);
  assert.equal(backupProblem(text), "");
  assert.equal(parseBackup(text).warranties.length, 14);
  assert.match(backupProblem("م".repeat(33_000_000)), /64 MB/);
  assert.deepEqual(checkFile("Backup.JSON", 40_000_000), { backup: true });
  assert.throws(() => checkFile("backup.json", 65_000_000), /64 MB/);
  assert.throws(() => checkFile("statement.csv", 17_000_000), /16 MB/);
});

test("records keep to a category after it was renamed, and none is out of sight", () => {
  let s = save(base(), "recurring", {
    ...{ name: "Salary", type: "income", category: "Income", amount: 900, isSalary: "yes" },
    ...{ accountId: "bank", frequency: "monthly", nextDue: today },
  });
  s = submit(s, "category", "Income", { name: "Earnings" });
  const id = must(s.recurring[0], "schedule").id;
  assert.equal(submit(s, "recurring", id).recurring[0]?.category, "Earnings");
  s = submit(spend(s), "category", "Food & drink", { name: "Meals" });
  assert.equal(newest(s).category, "Meals");
  assert.ok(!categoryPaths(s).includes("Food & drink"));
  // An entry made before, on another device.
  assert.ok(categoryPaths(spend(s)).includes("Food & drink"));
});
test("a warranty follows its category and protects it", () => {
  const item = { name: "Drill", purchased: "2026-01-01", expires: "2027-01-01", category: "Tools" },
    s = save(save(base(), "category", { name: "Tools" }), "warranty", item);
  assert.equal(submit(s, "category", "Tools", { name: "Workshop" }).warranties[0]?.category, "Workshop");
  assert.throws(() => save(s, "deleteCategory", {}, "Tools"), /in use|used/i);
});
test("saving a category unchanged leaves it where it is and as it looks", () => {
  let s = save(base(), "category", { name: "Snacks", parent: "Food & drink" });
  s = submit(s, "category", "Food & drink", { parent: "Home" });
  const deep = "Home / Food & drink / Snacks";
  assert.ok(categoryPaths(s).includes(deep));
  s = submit(s, "category", deep);
  assert.ok(categoryPaths(s).includes(deep));
  assert.deepEqual(submit(base(), "category", "Transport").settings.categoryStyles ?? [], []);
  const blue = submit(base(), "category", "Transport", { color: "#23566d" });
  assert.equal(blue.settings.categoryStyles?.[0]?.color, "#23566d");
  assert.equal(submit(blue, "category", "Transport").settings.categoryStyles?.length, 1);
});
test("a category with an icon of its own keeps its automatic color", () => {
  const color = (state: Workspace) => entryForm("category", "Transport", state).values.color,
    star = submit(base(), "category", "Transport", { icon: "✦" });
  assert.equal(star.settings.categoryStyles?.[0]?.icon, "✦");
  assert.equal(color(star), "");
  const blue = submit(star, "category", "Transport", { color: "#23566d" });
  assert.equal(color(blue), "#23566d");
  const again = submit(blue, "category", "Transport", { color: "" });
  assert.deepEqual([color(again), again.settings.categoryStyles?.[0]?.icon], ["", "✦"]);
});
test("new income goes to the category of income, whatever that is called by now", () => {
  const plan = {
    ...{ name: "Salary", type: "income", amount: "900", accountId: "bank", nextDue: today },
  };
  let s = submit(base(), "recurring", undefined, plan);
  s = submit(s, "category", "Income", { name: "Earnings" });
  s = submit(s, "recurring", undefined, { ...plan, name: "Second job" });
  assert.deepEqual(s.recurring.map((row) => row.category), ["Earnings", "Earnings"]);
  s = submit(s, "transaction", undefined, { type: "income", amount: "5" });
  assert.equal(newest(s).category, "Earnings");
  s = submit(s, "transaction", undefined, { amount: "7" }, {
    draft: { type: "income", category: "Income", salaryMonth: "2026-11" },
  });
  assert.equal(newest(s).category, "Earnings");
  assert.ok(!categoryPaths(s).includes("Income"));
  // Neither a refund in another category nor many of them change that.
  for (let i = 0; i < 4; i++) s = spend(s, { type: "income", category: "Shopping", amount: i + 1 });
  s = submit(s, "recurring", undefined, { ...plan, name: "Third job" });
  assert.equal(s.recurring.at(-1)?.category, "Earnings");
  s = submit(s, "category", "Earnings", { name: "Money in" });
  s = submit(s, "recurring", undefined, { ...plan, name: "Fourth job" });
  assert.equal(s.recurring.at(-1)?.category, "Money in");
  // Version 1.8.0 renames it without leaving a note. The new name takes its place in the list.
  const older = structuredClone(base()),
    salaryIn = (state: Workspace) => submit(state, "recurring", undefined, plan).recurring[0]?.category;
  older.settings.hiddenCategories = ["Income"];
  older.settings.categories = categories.map((path) => (path === "Income" ? "Earnings" : path));
  const added = submit(older, "transaction", undefined, { type: "income", amount: "50" });
  assert.equal(newest(added).category, "Earnings");
  assert.equal(salaryIn(older), "Earnings");
  assert.equal(salaryIn(submit(older, "category", "Earnings", { name: "Pay" })), "Pay");
  assert.equal(salaryIn(submit(older, "category", "Transport", { name: "Travel" })), "Earnings");
  // Refunds do not make another category the one of income, nor does renaming some other one.
  let gone = save(save(base(), "category", { name: "Tools" }), "deleteCategory", {}, "Income");
  for (const amount of [6, 7]) gone = spend(gone, { type: "income", category: "Tools", amount });
  gone = submit(gone, "category", "Transport", { name: "Travel" });
  assert.equal(incomeCategory(gone), "Income");
  // Another change there moves the new name to the end of the list, and its income tells which it is.
  const moved = structuredClone(added);
  moved.settings.hiddenCategories = ["Income", "Transport"];
  moved.settings.categories = [
    ...categories.filter((path) => path !== "Income" && path !== "Transport"),
    ...["Earnings", "Travel"],
  ];
  assert.equal(salaryIn(moved), "Earnings");
  assert.equal(readCategory(moved, "income", "Income"), "Earnings");
  // A copy stays in the category of the original while that is in the list.
  const twice = spend(save(s, "category", { name: "Income" }), { type: "income", category: "Income" }),
    { category } = newest(submit(twice, "transaction", undefined, { amount: "8" }, { draft: { ...newest(twice) } }));
  assert.equal(category, "Income");
  // What was read from a message only says that it is income.
  assert.equal(readCategory(twice, "income", "Income"), incomeCategory(twice));
  assert.equal(readCategory(twice, "expense", "Shopping"), "Shopping");
  // It can be renamed before there is any income.
  const early = submit(base(), "category", "Income", { name: "Earnings" });
  assert.equal(submit(early, "recurring", undefined, plan).recurring[0]?.category, "Earnings");
  assert.ok(!categoryPaths(submit(early, "recurring", undefined, plan)).includes("Income"));
});
test("a warranty runs for a year until someone says otherwise", () => {
  const made = (typed: Record<string, string>) =>
    submit(base(), "warranty", undefined, { name: "Phone", ...typed }).warranties[0]?.expires;
  assert.equal(made({}), `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`);
  assert.equal(made({ purchased: "2026-03-01" }), "2027-03-01");
  assert.equal(made({ expires: "2030-01-01", purchased: "2026-03-01" }), "2030-01-01");
  // A saved one ends when it says, whatever becomes of the day it was bought.
  const s = submit(base(), "warranty", undefined, {
      ...{ name: "Phone", purchased: "2026-01-01", expires: "2030-01-01" },
    }),
    later = submit(s, "warranty", must(s.warranties[0], "warranty").id, { purchased: "2026-01-03" });
  assert.deepEqual(
    [later.warranties[0]?.purchased, later.warranties[0]?.expires],
    ["2026-01-03", "2030-01-01"],
  );
});
test("a transaction keeps a category that is no longer in the list", () => {
  const s = spend(base());
  s.settings.hiddenCategories = ["Food & drink"];
  assert.equal(submit(s, "editTransaction", newest(s).id).transactions[0]?.category, "Food & drink");
});

test("an entry from a template is one of today, with its own points", () => {
  const salary = asTemplate(
    spend(base(), { type: "income", category: "Income", salaryMonth: "2026-11" }),
  );
  assert.equal(template(salary).record.salaryMonth, undefined);
  // Older versions kept the month.
  const old = { ...template(salary).record, salaryMonth: "2026-11" },
    draft = fromTemplate(old, today);
  assert.deepEqual([draft.date, draft.salaryMonth], [today, undefined]);
  assert.equal(entryForm("transaction", undefined, salary, { draft }).values.salaryMonth ?? "", "");
  const s = base();
  must(s.accounts[0], "bank").rewardRate = 2;
  const edited = (points: object) => {
    const made = asTemplate(spend(s, points));
    return template(submit(made, "editTemplate", template(made).id, { amount: "8" })).record;
  };
  assert.deepEqual([edited({}).amount, edited({}).rewardPoints], [8, undefined]);
  assert.equal(edited({ rewardPoints: 3 }).rewardPoints, 3);
});

test("long notes are kept, and one that is too long is refused in its form", () => {
  const long = "a".repeat(1000),
    s = submit(base(), "transaction", undefined, { amount: "5", note: long });
  assert.equal(newest(s).note, long);
  assert.equal(submit(s, "project", undefined, { name: "Kitchen", budget: "5", notes: long }).projects[0]?.notes, long);
  const { fields } = entryForm("transaction", undefined, s),
    { max } = must(fields.find((field) => field.name === "note"), "note");
  assert.equal(typingProblem("text", long, max), "");
  assert.match(typingProblem("text", `${long}b`, max), /at most 1000 characters/);
});
test("a tag is one tag, whatever its capitals", () => {
  const s = spend(spend(base(), { labels: "Family, Work" }), { labels: "family, FAMILY, Trip" });
  assert.deepEqual(newest(s).labels, ["Family", "Trip"]);
  // Nothing else is called that, so the new spelling is a correction.
  const trip = spend(base(), { labels: "trip" }),
    corrected = submit(trip, "editTransaction", newest(trip).id, { labels: "Trip" });
  assert.deepEqual(newest(corrected).labels, ["Trip"]);
  const two = spend(trip, { labels: "trip" });
  assert.deepEqual(newest(submit(two, "editTransaction", newest(two).id, { labels: "Trip" })).labels, ["trip"]);
});
test("a tag that only stands on transactions is renamed there", () => {
  const s = asTemplate(spend(spend(base(), { labels: "trip, food" }), { labels: "trip" })),
    renamed = submit(s, "tag", undefined, { name: "Travel" }, { name: "trip" });
  assert.deepEqual(renamed.transactions.map((t) => t.labels), [["Travel"], ["Travel", "food"]]);
  assert.deepEqual(template(renamed).record.labels, ["Travel"]);
  assert.deepEqual(renamed.tags.map((tag) => tag.name), ["Travel"]);
  // A new tag changes nothing else.
  assert.deepEqual(submit(s, "tag", undefined, { name: "Work" }).transactions, s.transactions);
  // Capitals make no other tag.
  const food = submit(s, "tag", undefined, { name: "Food" }, { name: "trip" });
  assert.deepEqual(food.transactions.map((t) => t.labels), [["Food"], ["Food"]]);
  const saved = submit(s, "tag", undefined, { name: "Trip" });
  assert.deepEqual(saved.transactions.map((t) => t.labels), [["Trip"], ["Trip", "food"]]);
});
test("nothing refers to a project or an agreement that was deleted", () => {
  let s = save(base(), "project", { name: "Kitchen", budget: 90, startDate: "2026-01-01" });
  const its = () => must(s.projects[0], "project"),
    projectId = its().id,
    step = (kind: string, data: object, id?: string) => (s = save(s, kind, { projectId, ...data }, id));
  step("projectCategory", { name: "Work", budget: 90 });
  step("projectContract", { name: "Builder", categoryId: its().categories[0]?.id, original: 90 });
  const contractId = must(its().contracts[0], "agreement").id;
  step("projectDocument", { name: "Plan", contractId, file: "data:text/plain;base64,QQ==", fileName: "plan.txt" });
  assert.equal(its().documents[0]?.contractId, contractId);
  step("projectDeleteItem", { collection: "contracts" }, contractId);
  assert.equal(its().documents[0]?.contractId, "");
  s = asTemplate(spend(s, { projectId }));
  assert.equal(template(s).record.projectId, projectId);
  step("deleteProject", {});
  assert.equal(template(s).record.projectId, undefined);
});

test("only a whole amount is read from a message", () => {
  const read = (text: string) =>
    must(parseTransactionText(spellOutNotes(text, "BHD"), { today: "2026-12-10" })[0], text).draft.amount;
  for (const [text, is] of [
    ["Coffee 1.200, taxi 3", 1.2],
    ["10/12/2026 5.500 BHD", 5.5],
    ["2026-12-10 250 BHD rent", 250],
    ["Card 4321 5.500 BHD", 5.5],
    ["Rent 1,250.500 BHD", 1250.5],
    ["Taxi 12:30 250 BHD", 250],
    ["iPhone 15 5.500 BHD", 5.5],
    ["BHD 12, 5 items", 12],
    ["دفعت ٤٫٢٥٠ دينار أمس", 4.25],
  ] as const)
    assert.equal(Number(read(text)), is, text);
  // A part of an amount is worse than none: the person fills in the rest.
  for (const text of [
    ...["Lunch 12,5 BHD", "Coffee .500 BHD", "غداء ١٢،٥٠٠ دينار", "قهوة ١،٢٠٠ دينار"],
    ...["lunch 1.2345 BHD", "Rent 1 250 BHD", "BHD 12,5 lunch", "BHD 1 250 rent", "دينار ١٢،٥"],
  ])
    assert.equal(read(text), "", text);
});

test("every refusal is shown at the field it is about", () => {
  const s = base([
      { id: "loan", name: "Car", type: "Loan", balance: -3000, installment: 100, loanOriginal: 4000 },
      { id: "card", name: "Card", type: "Credit card", balance: -250, limit: 1000 },
    ]),
    kitchen = save(s, "project", { name: "Kitchen", budget: 90, startDate: "2026-01-01", targetDate: "2026-12-31" });
  /** Saves a form that is refused, and gives the field the refusal is shown at. */
  const at = (state: Workspace, kind: string, typed: Record<string, string>, id?: string) => {
    const form = entryForm(kind, id, state),
      values = { ...form.values, ...typed };
    let message = "";
    try {
      submit(state, kind, id, typed);
    } catch (error) {
      message = errorMessage(error) ?? "";
    }
    assert.ok(message, `${kind} is refused`);
    return fieldOf(message, form.fields, values, form.values);
  };
  assert.equal(at(s, "budget", {}), "limit");
  assert.equal(at(s, "tag", {}), "name");
  assert.equal(at(s, "goal", { name: "Trip" }), "target");
  assert.equal(at(s, "project", { name: "Kitchen" }), "budget");
  assert.equal(at(s, "debt", {}), "name");
  assert.equal(at(s, "debt", { name: "Sam" }), "balance");
  assert.equal(at(s, "debt", { name: "Sam", balance: "50" }), "installment");
  assert.equal(at(s, "cycleBudget", {}), "name");
  assert.equal(at(s, "cycleBudget", { name: "Home" }), "limit");
  assert.equal(at(s, "cycleBudget", { name: "Home", limit: "10", week3: "11" }), "week3");
  assert.equal(at(s, "rates", { INR: "0" }), "INR");
  assert.equal(at(s, "editAccount", { installment: "-5" }, "loan"), "installment");
  assert.equal(at(s, "editAccount", { limit: "-1000" }, "card"), "limit");
  assert.equal(at(s, "editAccount", { balance: "" }, "card"), "balance");
  assert.equal(at(s, "transaction", { amount: "2000000000000" }), "amount");
  assert.equal(at(s, "transfer", { amount: "5", toAccountId: "usd", received: "0" }), "received");
  assert.equal(
    at(kitchen, "project", { targetDate: "2025-12-31" }, kitchen.projects[0]?.id),
    "targetDate",
  );
  const paid = spend(s),
    { fields } = entryForm("editTransaction", newest(paid).id, paid);
  assert.equal(fieldOf("Payments exceed this milestone amount.", fields, { amount: "45" }), "amount");
});
