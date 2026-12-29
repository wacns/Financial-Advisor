import test from "node:test";
import assert from "node:assert/strict";
import { spellOutNotes } from "../../src/application/captureText.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import { parseTransactionText } from "../../src/domain/capture.ts";
import { blankState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
const today = "2026-10-20";
const read = (text: string, currency = "BHD") =>
  parseTransactionText(spellOutNotes(text, currency), { today, defaultCurrency: currency }).map(
    ({ draft }) => [draft.name, draft.amount, draft.currency, draft.date],
  );
test("quick notes become one entry each, in the chosen currency", () => {
  assert.deepEqual(read("Coffee 1.200, taxi 3"), [
    ["Coffee", "1.2", "BHD", today],
    ["taxi", "3", "BHD", today],
  ]);
  assert.deepEqual(read("Lunch 4.5\nCar wash 2", "USD"), [
    ["Lunch", "4.5", "USD", today],
    ["Car wash", "2", "USD", today],
  ]);
  assert.deepEqual(read("قهوة ١٫٢٠٠، تاكسي ٣"), [
    ["قهوة", "1.2", "BHD", today],
    ["تاكسي", "3", "BHD", today],
  ]);
});
test("anything that is not clearly a note and its amount is left as it was written", () => {
  for (const text of [
    "Purchase BHD 1.001 at Pearl Cafe on 2026-10-19. Available balance BHD 900.000",
    "Your card ending 4321",
    "Card 4321",
    "Your code 123456",
    "Your verification is 1234",
    "رمز 123456",
    "Lunch at 3",
    "Trip 2026",
    "Coffee 1,200",
    "Coffee 1.2000",
    "Coffee",
    "Coffee 1.200, see you later",
    "Paid BHD 4",
    "",
  ])
    assert.equal(spellOutNotes(text, "BHD"), text);
  assert.equal(read("Your card ending 4321")[0]?.[1], "");
});
test("the same note twice on one day counts as a repeat, like any other captured text", () => {
  const cash = { name: "Cash", type: "Cash", currency: "BHD", balance: 5 },
    draftOf = (text: string, day: string) =>
      must(parseTransactionText(spellOutNotes(text, "BHD"), { today: day })[0], "note").draft,
    record = (state: ReturnType<typeof applyEntry>, text: string, day: string, id: string) =>
      applyEntry(state, "transaction", { ...draftOf(text, day), accountId: "cash" }, null, () => id);
  let state = applyEntry(blankState(), "account", cash, null, () => "cash");
  state = record(state, "Coffee 1.200", today, "first");
  assert.throws(() => record(state, "Coffee 1.200", today, "second"), /already recorded/);
  state = record(state, "Coffee 1.200", "2026-10-21", "next-day");
  state = record(state, "Second coffee 1.200", today, "other-words");
  assert.equal(state.transactions.length, 3);
});
