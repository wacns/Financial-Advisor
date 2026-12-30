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
test("an amount that cannot be read counts as one, so that a fee never takes its place", () => {
  const seen = (text: string) => {
    const [item] = parseTransactionText(text, { today });
    return [item?.draft.amount, item?.warnings.some((line) => line.startsWith("Several amounts"))];
  };
  for (const text of [
    "Paid 1 250 BHD rent, fee 0.500 BHD",
    "Lunch 12,5 BHD, tip 1 BHD",
    "Paid BHD 12.500 100 points earned. Fee BHD 0.100",
    "Purchase with card 4321 BHD 5.000 at Pearl Cafe",
    "Purchase with card 4321 BHD 1,250.000 at Pearl Cafe",
    "Purchase with card 4321 BHD 5 at Pearl Cafe",
    "Purchase on 12/12/2026 BHD 1,250.000 at Pearl Cafe",
    "Ref 123456 BHD 1,000.000 credited",
    "Card 4321 BD. 5.000 at Pearl Cafe",
  ])
    assert.deepEqual(seen(text), ["", true], text);
  // Three decimals are a whole amount, whatever number comes next.
  assert.deepEqual(seen("Purchase BHD 12.500 100 points earned"), ["12.5", false]);
  assert.deepEqual(seen("Purchase BHD 4.250 at Pearl Cafe"), ["4.25", false]);
  assert.equal(seen("Paid 1 250 BHD rent")[0], "");
  // A date after an amount is no amount, and a full stop can end the sentence.
  assert.deepEqual(seen("Paid 5 BHD 12/12/2026"), ["5", false]);
  assert.deepEqual(seen("Paid 5 BHD 12 Dec"), ["5", false]);
  assert.deepEqual(seen("Paid BHD 12.500."), ["12.5", false]);
  assert.deepEqual(seen("Your account was debited BHD 12.500. Thank you"), ["12.5", false]);
});
test("a name ends where the amount begins", () => {
  assert.deepEqual(read("Lunch at Nando's 4.500"), [["Nando's", "4.5", "BHD", today]]);
  assert.equal(read("Purchase at PEARL MARKET BHD 12.500 on 12/12/2026")[0]?.[0], "PEARL MARKET");
  assert.equal(read("Purchase at PEARL MARKET 12.500 BHD")[0]?.[0], "PEARL MARKET");
  assert.equal(read("Paid BHD 4.250 at Pearl Cafe")[0]?.[0], "Pearl Cafe");
});
test("BD is the currency it stands for, whichever one is chosen", () => {
  for (const currency of ["BHD", "USD"])
    assert.deepEqual(read("Coffee BD 1.200", currency), [["Coffee", "1.2", "BHD", today]]);
});
