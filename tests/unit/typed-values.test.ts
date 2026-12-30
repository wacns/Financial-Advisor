import test from "node:test";
import assert from "node:assert/strict";
import { applyEntry } from "../../src/application/workspace.ts";
import { accountNames } from "../../src/application/accountNames.ts";
import { fieldOf } from "../../src/application/formState.ts";
import { typingProblem } from "../../src/application/fieldOptions.ts";
import { entryForm } from "../../src/application/forms.ts";
import { parseTransactionText } from "../../src/domain/capture.ts";
import { accountInUse } from "../../src/domain/commands.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { typedList } from "../../src/sentences.ts";
const workspace = () =>
  applyEntry(normalizeWorkspace({ currency: "BHD" }), "account", {
    name: "Current",
    type: "Current",
    balance: "100",
  });
const only = <T>(rows: readonly T[]): T => {
  const [row] = rows;
  assert.ok(row);
  assert.equal(rows.length, 1);
  return row;
};
const spend = (state: ReturnType<typeof workspace>, more: Record<string, unknown>) =>
  applyEntry(state, "transaction", {
    type: "expense",
    amount: "5",
    name: "Tea",
    category: "Food & drink",
    accountId: only(state.accounts).id,
    date: "2026-12-10",
    ...more,
  });

test("a name with a comma that is known stays one name in a list", () => {
  assert.deepEqual(typedList("Rent, water, Fuel", ["Rent, water"]), ["Rent, water", "Fuel"]);
  assert.deepEqual(typedList("Rent, water, Fuel"), ["Rent", "water", "Fuel"]);
  assert.deepEqual(typedList(" , Fuel ,,"), ["Fuel"]);
});

test("a tag takes no commas, as tags are typed with commas between them", () => {
  assert.throws(() => applyEntry(workspace(), "tag", { name: "work, home" }), /without commas/);
});

test("an adjustment goes either way, and other amounts stay above zero", () => {
  const less = spend(workspace(), { type: "adjustment", amount: "-5" });
  assert.equal(only(less.accounts).balance, 95);
  assert.equal(only(less.transactions).amount, -5);
  assert.equal(only(spend(workspace(), { type: "adjustment" }).accounts).balance, 105);
  assert.throws(() => spend(workspace(), { type: "adjustment", amount: "0" }), /other than zero/);
  assert.throws(() => spend(workspace(), { amount: "-5" }), /greater than zero/);
});

test("a time typed without its first zero is understood", () => {
  assert.equal(only(spend(workspace(), { time: "9:30" }).transactions).time, "09:30");
});

test("numbers as computers write them are questioned where they are typed", () => {
  for (const wrong of ["1e3", "0x10", "abc", "1.2.3", "--4", "."])
    assert.notEqual(typingProblem("number", wrong), "", wrong);
  for (const right of ["", "12.5", ".5", "5.", "-3", "1,250.500", "٣٫٥", "۱۲", "2.4e-7"])
    assert.equal(typingProblem("number", right), "", right);
});

test("a loan without an original amount started at what is owed", () => {
  const loan = applyEntry(normalizeWorkspace({ currency: "BHD" }), "account", {
    name: "Car loan",
    type: "Loan",
    balance: "-1000",
    loanOriginal: "0",
  });
  assert.equal(only(loan.accounts).loanOriginal, 1000);
});

test("a message that says BD is about dinars", () => {
  for (const line of ["Paid BD 5.500 for lunch", "Paid 5.500 BD for lunch", "Paid د.ب 5.500 for lunch"]) {
    const { draft } = only(parseTransactionText(line, { today: "2026-12-10" }));
    assert.equal(Number(draft.amount), 5.5, line);
    assert.equal(draft.currency, "BHD", line);
  }
  for (const line of ["Paid BD. 5.500", "Paid BD.5.500", "دفعت د.ب. 5.500"])
    assert.equal(Number(only(parseTransactionText(line, { today: "2026-12-10" })).draft.amount), 5.5, line);
  // Half a dinar, or 500? The person says so.
  for (const line of ["Paid BD.500 for tea", "Paid BHD.500 for tea"])
    assert.equal(only(parseTransactionText(line, { today: "2026-12-10" })).draft.amount, "", line);
});

test("accounts with one name are told apart", () => {
  type Named = Parameters<ReturnType<typeof accountNames>>[0];
  const a: Named = { id: "a", name: "Savings", last4: "1111", currency: "BHD" },
    b: Named = { id: "b", name: "savings ", last4: "2222", currency: "BHD" },
    c: Named = { id: "c", name: "Cash", currency: "BHD" };
  assert.deepEqual([a, b, c].map((one) => accountNames([a, b, c])(one)), [
    "Savings · •••• 1111",
    "savings  · •••• 2222",
    "Cash",
  ]);
  const usd: Named = { id: "d", name: "Savings", currency: "USD" },
    bhd: Named = { id: "e", name: "Savings", currency: "BHD" },
    bhd2: Named = { ...bhd, id: "f" };
  assert.deepEqual([usd, bhd].map((one) => accountNames([usd, bhd])(one)), ["Savings · USD", "Savings · BHD"]);
  assert.deepEqual([usd, bhd].map((one) => accountNames([usd, bhd], true)(one)), ["Savings · USD", "Savings · BHD"]);
  assert.deepEqual([bhd, bhd2].map((one) => accountNames([bhd, bhd2])(one)), ["Savings · 1", "Savings · 2"]);
});

test("an account with records cannot be deleted, and one without can", () => {
  const state = workspace(),
    { id } = only(state.accounts);
  assert.equal(accountInUse(state, id), false);
  assert.equal(applyEntry(state, "deleteAccount", {}, id).accounts.length, 0);
  const used = spend(state, {});
  assert.equal(accountInUse(used, id), true);
  assert.throws(() => applyEntry(used, "deleteAccount", {}, id), /cannot be deleted/);
});

test("a loan with nothing to pay it from leads to a new account", () => {
  const loan = applyEntry(normalizeWorkspace({ currency: "BHD" }), "account", {
    name: "Car loan",
    type: "Loan",
    balance: "-1000",
  });
  assert.throws(
    () => entryForm("loanInstallment", null, loan, { loanId: only(loan.accounts).id }),
    /Add another account in the loan's currency/,
  );
});

test("a problem is shown at the field it is about", () => {
  const { fields } = entryForm("transaction", null, workspace(), {}),
    at = (message: string, values: Record<string, unknown>) => fieldOf(message, fields, values);
  assert.equal(
    at("Enter an amount with no more than three decimal places.", { amount: "12.3456" }),
    "amount",
  );
  assert.equal(at("Choose a valid date.", { amount: "5", date: "" }), "date");
  assert.equal(at("Something else went wrong.", { amount: "5", date: "2026-12-10" }), undefined);
});
