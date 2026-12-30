import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  arabicForm,
  asTyped,
  categoryChoices,
  categoryName,
  fixed,
  listed,
  say,
  sentences,
} from "../../src/sentences.ts";
import { setDisplayPreferences } from "../../src/locale.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import { demoState } from "../../src/finance.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { filterTransactions } from "../../src/domain/organizing.ts";
import { must } from "../../src/guards.ts";

const inArabic = () => setDisplayPreferences({ language: "ar" });
/** Without the marks that keep a value in its own direction. */
const plain = (text: string) => text.replace(/[\u2066-\u2069]/g, "");
afterEach(() => setDisplayPreferences());

test("English sentences read exactly as they are written", () => {
  assert.equal(say("Net this month: {amount}", { amount: "BHD 5.000" }), "Net this month: BHD 5.000");
  assert.equal(say("{count} recorded transactions", { count: 1 }), "1 recorded transactions");
  assert.equal(say("{count} transactions", { count: 1234 }), "1234 transactions");
  assert.equal(
    say("Credit utilization: {percent}% of {amount}", { percent: fixed(25, 1), amount: "BHD 1.000" }),
    "Credit utilization: 25.0% of BHD 1.000",
  );
  assert.equal(say("Every {count} months", { count: 3 }), "Every 3 months");
  assert.equal(say("Account transfer"), "Account transfer");
  assert.equal(asTyped("Home"), "Home");
  assert.equal(categoryName("Food & drink / Snacks"), "Food & drink / Snacks");
  assert.deepEqual(categoryChoices(["Shopping"]), ["Shopping"]);
  assert.equal(listed(["Home", "Health"]), "Home, Health");
});

test("a value that looks like a placeholder or a pattern is left as it is", () => {
  assert.equal(say("Edit {name}", { name: "{count} $& $1" }), "Edit {count} $& $1");
});

test("counts choose the same Arabic form as Unicode does", () => {
  const rules = new Intl.PluralRules("ar");
  for (const count of [...Array(320).keys(), 1000, 1003, 1011, 1.5, 2.25])
    assert.equal(arabicForm(count), rules.select(count), String(count));
});

test("Arabic sentences follow the number", () => {
  inArabic();
  const payments = (count: number) =>
    plain(say("{date}, {count} payments", { date: "٣ يناير", count }));
  assert.equal(payments(2), "٣ يناير، دفعتان");
  assert.equal(payments(3), "٣ يناير، ٣ دفعات");
  assert.equal(payments(11), "٣ يناير، ١١ دفعة");
  assert.equal(plain(say("Every {count} months", { count: 3 })), "كل ٣ أشهر");
  assert.equal(plain(say("Every {count} months", { count: 1 })), "كل شهر");
  assert.equal(
    plain(say("Credit utilization: {percent}% of {amount}", { percent: fixed(25, 1), amount: "١" })),
    "المستخدم من حد الائتمان: ٢٥٫٠٪ من ١",
  );
});

test("Arabic keeps names in their own direction, and as they were typed", () => {
  inArabic();
  assert.equal(say("Edit {name}", { name: "Pearl Cafe" }), "تعديل \u2068Pearl Cafe\u2069");
  assert.equal(asTyped("Home"), "\u2068Home\u2069");
  assert.equal(asTyped(""), "");
  assert.equal(categoryName("Home"), "المنزل");
  assert.equal(plain(categoryName("Food & drink / Snacks")), "الطعام والشراب / Snacks");
  assert.equal(plain(categoryName("Pets")), "Pets");
  // The stored category stays in English, so changing the language changes no records.
  assert.deepEqual(categoryChoices(["Home"]), [{ value: "Home", label: "المنزل" }]);
  assert.equal(listed(["أ", "ب"]), "أ، ب");
});

test("categories named in Arabic are stored the way every workspace has them", () => {
  inArabic();
  let state = applyEntry(demoState(), "cycleBudget", {
    name: "شهر",
    key: "2026-12",
    limit: 100,
    categoryMode: "selected",
    include: "المنزل، الطعام والشراب, Health",
  });
  assert.deepEqual(must(state.cycleBudgets[0], "budget").include, ["Home", "Food & drink", "Health"]);
  // Saving the form of a category without a change must not rename it.
  state = applyEntry(state, "category", { name: "المنزل", color: "#23566d", icon: "●" }, "Home");
  assert.ok(state.transactions.some((row) => row.category === "Home"));
  assert.throws(() => applyEntry(state, "category", { name: "المنزل" }), /already exists/);
  state = applyEntry(state, "category", { name: "البيت" }, "Home");
  assert.ok(state.transactions.some((row) => row.category === "البيت"));
});

test("transactions are found by the category name on screen", () => {
  inArabic();
  const state = normalizeWorkspace(demoState()),
    found = filterTransactions(state, { query: "المنزل" });
  assert.ok(found.length > 0);
  assert.ok(found.every((row) => row.category === "Home"));
});

test("every Arabic sentence is complete", () => {
  const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();
  for (const [english, arabic] of Object.entries(sentences)) {
    const values = names(english),
      forms = typeof arabic === "string" ? [arabic] : Object.values(arabic);
    for (const form of forms) {
      // Arabic says one and two in words, so only the count may be missing.
      const expected = values.filter((name) => name !== "count" || form.includes("{count}"));
      assert.deepEqual(names(form), expected, english);
      const words = form.replace(/\{\w+\}|\b(BHD|USD|HTTP)\b/g, "");
      assert.doesNotMatch(words, /[A-Za-z]/, english);
      // "1 {from} = {rate} {to}" has no words in either language.
      if (/[A-Za-z]/.test(english.replace(/\{\w+\}/g, "")))
        assert.match(words, /[\u0600-\u06ff]/, english);
    }
    if (values.includes("count") && typeof arabic === "string")
      assert.match(english, /\{count\} (category is|payment$)/, `${english} needs its counted forms`);
  }
});
