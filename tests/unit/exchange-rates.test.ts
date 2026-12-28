import { test } from "node:test";
import assert from "node:assert/strict";
import { applyEntry } from "../../src/application/workspace.ts";
import { entryForm } from "../../src/application/forms.ts";
import { defaultRates } from "../../src/domain/model.ts";
import { exchangeSnapshot } from "../../src/domain/currency-tools.ts";
import { blankState } from "../../src/finance.ts";
import { bahrainDate } from "../../src/locale.ts";

const today = bahrainDate();
const formValues = (state: unknown) => entryForm("rates", null, state).values;
/** A workspace whose rates came from the exchange provider, as 1 / quote. */
const withProviderRates = () =>
  applyEntry(
    blankState(),
    "refreshRates",
    exchangeSnapshot({
      result: "success",
      base_code: "BHD",
      time_last_update_unix: Date.parse(`${today}T00:00:00Z`) / 1000,
      rates: {
        BHD: 1,
        USD: 2.659574,
        EUR: 2.263891,
        GBP: 1.978345,
        SAR: 9.973404,
        AED: 9.767287,
        KWD: 0.817043,
        OMR: 1.022606,
        QAR: 9.680851,
        INR: 238.917263,
      },
    }),
  );
const saveInr = (value: unknown) =>
  applyEntry(blankState(), "rates", {
    ...formValues(blankState()),
    INR: value,
  }).settings.rates.INR;

test("saving the manual rates form unchanged keeps the default rates", () => {
  const state = blankState();
  assert.deepEqual(
    applyEntry(state, "rates", formValues(state)).settings.rates,
    defaultRates,
  );
});

test("saving the manual rates form unchanged keeps rates applied from the provider", () => {
  const state = withProviderRates();
  const saved = applyEntry(state, "rates", formValues(state));
  assert.deepEqual(saved.settings.rates, state.settings.rates);
  // Saved by hand, so no longer shown as a provider quote.
  assert.equal(saved.settings.ratesAsOf, undefined);
  assert.equal(saved.settings.ratesSource, undefined);
});

test("rates typed as text are stored as the same numbers", () => {
  const state = withProviderRates();
  const typed = Object.fromEntries(
    Object.entries(formValues(state)).map(([code, rate]) => [
      code,
      String(rate),
    ]),
  );
  assert.deepEqual(
    applyEntry(state, "rates", typed).settings.rates,
    state.settings.rates,
  );
});

test("a manual rate keeps every decimal, in Latin, Arabic or Persian digits", () => {
  assert.equal(saveInr(" 0.0044871 "), 0.0044871);
  assert.equal(saveInr("٠٫٠٠٤٤٨٧١"), 0.0044871);
  assert.equal(saveInr("۰٫۰۰۴۴۸۷۱"), 0.0044871);
  assert.equal(saveInr("1e9"), 1e9);
});

test("a manual rate must be a number above zero and at most 1e9", () => {
  for (const value of [
    "",
    " ",
    "abc",
    "0",
    0,
    "-0.00448",
    "1000000001",
    "Infinity",
    NaN,
    true,
    null,
    undefined,
  ])
    assert.throws(
      () => saveInr(value),
      { message: "Exchange rates must be positive." },
      `accepted ${String(value)}`,
    );
});
