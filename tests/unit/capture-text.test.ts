import test from "node:test";
import assert from "node:assert/strict";
import { spellOutNotes } from "../../src/application/captureText.ts";
import { applyEntry } from "../../src/application/workspace.ts";
import { parseTransactionText } from "../../src/domain/capture.ts";
import { blankState } from "../../src/finance.ts";
import { must } from "../../src/guards.ts";
import { say } from "../../src/sentences.ts";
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
    "Mobile 36123456",
    "Visa 4321",
    "Terminal 482913",
    "مدى 4321",
    "Coffee 1.200, see you later",
    // Whoever writes this has to say which day each one was, and what the total is.
    "Yesterday coffee 1.200, taxi 3",
    "Lunch 4.000, tip 0.500, total 4.500",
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
    "Transferred to 33123456 BHD 10",
    "12 Dec 2026 BHD 5 Pearl Cafe",
    "Card 1234 5678 9012 3456 BHD 5 Pearl Cafe",
    "Card 4321 BD. 5.000 at Pearl Cafe",
    "Your card ending in 4321 BHD: 5.000 at Pearl Cafe",
    "Your account 4321 BHD has been debited 5.000",
    "بطاقة 4321 دينار 5.000 لدى مقهى",
    "12/12/2026 دينار 5 مقهى",
    // The number in front of a currency can be a flat, a year, a cheque or a time.
    "Purchase with card ************4321 BHD 50",
    "Visa 4321 BHD 1,250",
    "Txn 482913 USD 25",
    "Cheque 100234 BHD 150",
    "شيك 100234 دينار 150",
    "Car insurance 2026 BHD 85",
    "20 / 12 / 2026 BHD 35",
    "Rent flat 12 BHD 250",
    "Rent flat 12 BHD 250 month",
    "إيجار شقة 12 دينار 250",
    "Dinner for 2 BHD 18",
    "20-12-2026 14.05 BHD 3.500",
    "12.30 BHD 4.500 Pearl Cafe",
    "On 12.12 BHD 5 Pearl Cafe",
    "Petrol 31.5 BD 6.300",
    "Coffee 1 BD 500 fils",
    "قهوة ١ د.ب ٥٠٠ فلس",
    "Rent 250 BHD 2026",
    "Card 4321 BHD 12/12/2026 14:05 5.000 Pearl Cafe",
    // What follows the amount can look like a unit, a month or a clock, and still be a shop.
    "Card 4321 BHD 12.500 H&B Fashion",
    "Card 4321 BHD 5.000 KM Trading",
    "Card 4321 SAR 45-PEARL MARKET",
    "Visa 4321 AED 125.50 L'Amande",
    "20/12/2026 BHD 12.500 H&B Fashion",
    "شراء بطاقة 4321 د.ب 12.500 يوم 20/12/2026",
    "إيجار شقة 12 د.ب 250 شهر ديسمبر",
    "Rent flat 12 250 BHD 2 months",
    "iPhone 15 400 BHD 2 years warranty",
    "Rent flat 12 250 BHD 1/12/2026",
    "Lunch 12,50 EUR 2 people",
    "Paid 1 250 BHD 4321",
    "20/12/2026 BHD PEARL MARKET 12.500",
    "2026-12-20 BHD PEARL MARKET 12.500",
    "20-12-2026 14:05 BHD PEARL MARKET 12.500",
    // So these are asked too. A question costs a moment, a wrong amount a wrong balance.
    "Dinner 20 BHD 4 people",
    "Gym 15 BHD 1 month",
    "Snacks 5 BHD 7-Eleven",
  ])
    assert.deepEqual(seen(text), ["", true], text);
  // Three decimals are a whole amount, whatever number comes next.
  assert.deepEqual(seen("Purchase BHD 12.500 100 points earned"), ["12.5", false]);
  assert.deepEqual(seen("Purchase BHD 4.250 at Pearl Cafe"), ["4.25", false]);
  assert.equal(seen("Paid 1 250 BHD rent")[0], "");
  // A written date or a time after an amount is no other amount, nor is a date before it.
  for (const [text, amount] of [
    ["Paid 5 BHD 12.12.2026", "5"],
    ["Paid 5 BHD 14:05", "5"],
    ["Rent 250 BHD 12/2026", "250"],
    ["Paid credit card 1500 BHD on 12.12.2026", "1500"],
    ["Paid credit card 1500 BHD on 12 Dec 2026", "1500"],
    ["Paid credit card 1500 BHD on 25-Dec-2026", "1500"],
    ["Paid credit card 1500 BHD 14:05:33", "1500"],
    ["Card 4321 5 BHD at Pearl Cafe 12.30", "5"],
    ["Rent Dec 2026 250 BHD 1 Jan", "250"],
    ["Shop 21   250.000 BHD", "250"],
    ["POS Pearl Cafe, 20/12/2026, BHD 5.000, card 4321", "5"],
    ["20.12.2026 BHD 45 Pearl Cafe", "45"],
    ["Hotel 45.50 SAR 2 nights", "45.5"],
    ["Salary 1500 BHD credited to your account 4321", "1500"],
  ] as const)
    assert.deepEqual(seen(text), [amount, false], text);
  // A full stop can end the sentence.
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
  assert.equal(read("Purchase at Cafe 21, BHD 3.000")[0]?.[0], "Cafe 21");
  assert.equal(read("Paid BHD 12.500.")[0]?.[0], say("Review captured transaction"));
  assert.equal(read("Card 4321 BHD 12.500 Pearl Cafe")[0]?.[0], "Card 12.500 Pearl Cafe");
  assert.deepEqual(read("Coffee   shop    1.200"), [["Coffee shop", "1.2", "BHD", today]]);
});
test("BD is the currency it stands for, whichever one is chosen", () => {
  for (const currency of ["BHD", "USD"])
    assert.deepEqual(read("Coffee BD 1.200", currency), [["Coffee", "1.2", "BHD", today]]);
});
test("notes on one line are separate entries, also when one of them says its currency", () => {
  const amounts = (text: string, currency?: string) =>
    read(text, currency).map(([name, amount, code]) => `${name} ${amount} ${code}`);
  const both = ["Coffee 1.2 BHD", "taxi 3 BHD"];
  for (const text of ["Coffee 1.200, taxi BD 3", "Coffee BD 1.200, taxi 3", "Coffee bd 1.200, taxi 3 BHD"])
    assert.deepEqual(amounts(text), both, text);
  assert.deepEqual(amounts("Coffee BD 1.200, taxi BD 3", "USD"), both);
  // The one without a currency can be in either, so nothing is made of it.
  assert.equal(read("Coffee 1.200, taxi BD 3", "USD")[0]?.[1], "");
  assert.deepEqual(amounts("قهوة ١٫٢٠٠، تاكسي ٣ دينار"), ["قهوة 1.2 BHD", "تاكسي 3 BHD"]);
  // A detail, a total and what a bank writes are no payments of their own.
  for (const text of [
    "Debited BHD 4.000, fee BHD 0.100",
    "Lunch BHD 4.000, balance BHD 900.000",
    "Withdrawal BHD 50.000, Avl Bal BHD 100.000",
    "Withdrawal BHD 5.000, ATM 1234",
    "Phone bill BHD 12.500, mobile 36123456",
    "Order USD 25, order 1234",
    "Rent BHD 250, flat 12",
    "Rent BHD 250, Dec 12",
    "إيجار 250 دينار، شقة 12",
    "Lunch BHD 4.000, tip BHD 0.500, total BHD 4.500",
    "Lunch BHD 4.000, change BHD 1.000",
    "Lunch USD 33.20, equals BHD 12.500",
    "غداء 4 دينار، الإجمالي 5 دينار",
    "Lunch BHD 5.500, including coffee 1.200",
    "Groceries BHD 20, of which snacks 5",
    "Taxi BHD 5, instead of uber 8",
    "Lunch 4, dinner 6, total food BHD 10",
    "غداء 5 دينار، منها قهوة 1",
  ])
    assert.equal(spellOutNotes(text, "BHD"), text);
});
test("the word for a currency says which one it is, whichever one is chosen", () => {
  const paid = (text: string, chosen?: string) => read(text, chosen)[0]?.slice(1, 3).join(" ");
  assert.equal(paid("BD 5", "USD"), "5 BHD");
  assert.equal(paid("taxi 3 dinars", "USD"), "3 BHD");
  assert.equal(paid("taxi 3 dinars", "KWD"), "3 KWD");
  assert.equal(paid("taxi 3 riyals"), "3 SAR");
  assert.equal(paid("taxi 3 riyals", "QAR"), "3 QAR");
  assert.equal(paid("تاكسي 50 درهم"), "50 AED");
});
