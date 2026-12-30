import { test, expect } from "@playwright/test";
import { demoState } from "../../src/finance.ts";
import { pageAction } from "./menus.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import type { Page } from "@playwright/test";
import type { Rates, Workspace } from "../../src/domain/types.ts";
// Rates as the exchange provider's quotes leave them: 1 / quote, with every decimal.
const rates: Rates = {
  BHD: 1,
  USD: 1 / 2.659574,
  EUR: 1 / 2.263891,
  GBP: 1 / 1.978345,
  SAR: 1 / 9.973404,
  AED: 1 / 9.767287,
  KWD: 1 / 0.817043,
  OMR: 1 / 1.022606,
  QAR: 1 / 9.680851,
  INR: 1 / 238.917263,
};
async function openManualRates(page: Page) {
  const state = normalizeWorkspace(demoState());
  state.settings.rates = rates;
  await page.addInitScript((value: Workspace) => {
    if (!localStorage.getItem("northline-bh-demo-v1"))
      localStorage.setItem("northline-bh-demo-v1", JSON.stringify(value));
  }, state);
  await page.goto("/#/demo/currency");
  await pageAction(page, "Edit manual rates");
}
const savedRates = (page: Page): Promise<Rates> =>
  page.evaluate(
    () =>
      JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))).settings
        .rates,
  );
test("the manual rates form shows every decimal and saves unchanged", async ({
  page: p,
}) => {
  await openManualRates(p);
  const dialog = p.getByTestId("entry-dialog");
  for (const [code, rate] of Object.entries(rates))
    if (code !== "BHD")
      await expect(
        dialog.getByLabel(`BHD per 1 ${code}`, { exact: true }),
      ).toHaveValue(String(rate));
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await savedRates(p)).toEqual(rates);
});
test("a manual rate typed with many decimals is saved as typed", async ({
  page: p,
}) => {
  await openManualRates(p);
  const dialog = p.getByTestId("entry-dialog");
  await dialog.getByLabel("BHD per 1 INR", { exact: true }).fill("0.0044871");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await savedRates(p)).toEqual({ ...rates, INR: 0.0044871 });
});
test("the converted amount follows what is typed, and a failed update keeps the saved rates", async ({
  page: p,
}) => {
  const state = normalizeWorkspace(demoState());
  state.settings.rates = { ...rates, USD: 0.376 };
  await p.addInitScript(
    (value: Workspace) => localStorage.setItem("northline-bh-demo-v1", JSON.stringify(value)),
    state,
  );
  await p.route("https://open.er-api.com/**", (route) => route.abort());
  await p.goto("/#/demo/currency");
  const converted = p.getByTestId("converted-amount"),
    amount = p.getByLabel("Convert amount", { exact: true });
  await amount.fill("37.6");
  await expect(converted).toHaveText("USD 100.000");
  await p.getByRole("button", { name: "Swap currencies", exact: true }).click();
  await expect(converted).toHaveText("BHD 14.138");
  // An empty field is no mistake; a fourth decimal is.
  await amount.fill("");
  await expect(converted).toHaveText("BHD 0.000");
  await expect(p.getByRole("alert")).toHaveCount(0);
  await amount.fill("1.2345");
  await expect(p.getByRole("alert")).toContainText("three decimal places");
  // Arabic digits are read as they are, and never turned into another amount.
  await amount.fill("١٢٫٥");
  await expect(converted).toHaveText("BHD 4.700");
  await expect(p.getByRole("alert")).toHaveCount(0);
  // What is no number gives no amount, and the field says so once it is left.
  await amount.fill("1,250");
  await expect(converted).toHaveText("—");
  await amount.blur();
  await expect(p.getByRole("alert")).toHaveText("Enter a number, such as 12.500.");
  await amount.fill("1");
  await p.getByRole("button", { name: "Update rates", exact: true }).click();
  await expect(p.getByRole("alert")).toContainText("Check your connection");
  await expect(p.getByTestId("saved-rates")).toContainText("BHD 0.3760");
});
