import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { demoState } from "../../src/finance.ts";
import { DEMO_STORAGE_KEY, LANGUAGE_STORAGE_KEY } from "../../src/locale.ts";

const demo = () => normalizeWorkspace(demoState());

/** A plan the app accepts, but whose monthly cost is above the largest amount it can calculate with. */
function withHugePlan(state = demo()): Workspace {
  state.subscriptions.push({
    id: "huge",
    name: "Huge daily plan",
    status: "active",
    accountId: "current",
    currency: "BHD",
    category: "Shopping",
    firstDue: "2026-01-31",
    frequency: "daily",
    interval: 1,
    amount: 33_000_000_000,
    payments: [],
  });
  return state;
}

/** Saves the workspace once, so a reload opens whatever is saved by then. */
const startWith = (page: Page, saved: string) =>
  page.addInitScript(
    ([key, saved]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, saved);
    },
    [DEMO_STORAGE_KEY, saved] as const,
  );

const failure = (page: Page) => page.getByRole("alert");
const pageFailed = "This page could not be shown.",
  appFailed = "FinancialAdvisor could not be shown.";

/** Exports the backup from the page that is open and returns what is in the file. */
async function exportBackup(page: Page, button: string) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: button, exact: true }).click();
  return readFile(await (await download).path(), "utf8");
}

test("a page that cannot be drawn leaves the menu and the other pages working", async ({ page }) => {
  await startWith(page, JSON.stringify(withHugePlan()));
  await page.goto("/#/demo/forecast");
  await expect(failure(page)).toContainText(pageFailed);
  // The page's own title stays, and nothing about the cause is shown.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Commitment forecast");
  await expect(page.locator("body")).not.toContainText(/decimal places|Huge daily plan|33,000|Error/);

  await page.getByRole("link", { name: "Accounts", exact: true }).click();
  await expect(page.getByText("BBK savings", { exact: true })).toBeVisible();
  await expect(failure(page)).toHaveCount(0);

  await page.getByRole("link", { name: "Commitment forecast", exact: true }).click();
  await expect(failure(page)).toContainText(pageFailed);
  await page.reload();
  await expect(failure(page)).toContainText(pageFailed);
});

test("the message on a failed page leads to a backup of the records", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startWith(page, JSON.stringify(withHugePlan()));
  await page.goto("/#/demo/forecast");
  await page.getByRole("button", { name: "Go to backup", exact: true }).click();
  await expect(page).toHaveURL(/demo\/data$/);
  await expect(failure(page)).toHaveCount(0);
  expect(await exportBackup(page, "Export full backup")).toContain("Huge daily plan");
});

test("a failed backup page leads to the backup in the settings", async ({ page }) => {
  // A damaged account name that cannot be turned into text, which this page's list of accounts needs.
  const state = demo(),
    accounts = [{ ...state.accounts[0], name: { toString: "BBK savings" } }];
  await startWith(page, JSON.stringify({ ...state, accounts }));
  await page.goto("/#/demo/data");
  await expect(failure(page)).toContainText(pageFailed);
  await page.getByRole("button", { name: "Go to backup", exact: true }).click();
  await expect(page).toHaveURL(/demo\/settings$/);
  expect(await exportBackup(page, "Download backup")).toContain("BBK savings");
});

test("trying again draws the page once the cause is gone", async ({ page }) => {
  const state = demo();
  for (const id of ["first", "second"])
    state.transactions.push({
      id,
      name: "Huge income",
      category: "Income",
      amount: 600_000_000_000,
      date: "2026-03-10",
      type: "income",
      accountId: "current",
    });
  await startWith(page, JSON.stringify(state));
  await page.goto("/#/demo/insights");
  const month = page.getByLabel("Selected month"),
    again = page.getByRole("button", { name: "Try again", exact: true });
  await expect(page.getByTestId("report-stats")).toBeVisible();
  // The two amounts can be saved, but their total for that month is too large.
  await month.fill("2026-03");
  await expect(failure(page)).toContainText(pageFailed);
  await again.click();
  await expect(failure(page)).toContainText(pageFailed);
  await month.fill("2026-02");
  await again.click();
  await expect(page.getByTestId("report-stats")).toBeVisible();
  await expect(failure(page)).toHaveCount(0);
});

test("the message on a failed page is in Arabic when the app is", async ({ page }) => {
  const state = withHugePlan();
  state.settings.language = "ar";
  await startWith(page, JSON.stringify(state));
  await page.goto("/#/demo/forecast");
  await expect(failure(page)).toContainText("تعذر عرض هذه الصفحة.");
  expect(await failure(page).innerText()).not.toMatch(/[a-z]/i);
  for (const name of ["إعادة المحاولة", "الانتقال إلى النسخ الاحتياطي"])
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
});

test("a form that cannot be drawn shows a message that leads to a backup", async ({ page }) => {
  // A saved name that is not text, as in a damaged record.
  const damaged = JSON.stringify({ ...demo(), payees: [{ id: "damaged", name: { text: "Shop" } }] });
  await startWith(page, damaged);
  await page.goto("/#/demo/accounts");
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  // The payees are among the fields that are seldom needed.
  const openDamagedForm = async () => {
    await page.getByRole("button", { name: "Add transaction", exact: true }).click();
    await page.getByRole("button", { name: "More details", exact: true }).click();
  };
  await openDamagedForm();
  await expect(failure(page)).toContainText(appFailed);
  await expect(page.locator("body")).not.toContainText(/React child|Objects|Shop/);
  // Going back in the browser opens the page before it.
  await page.goBack();
  await expect(page.getByText("BBK savings", { exact: true })).toBeVisible();
  await expect(failure(page)).toHaveCount(0);

  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await openDamagedForm();
  await page.getByRole("button", { name: "Go to backup", exact: true }).click();
  await expect(page).toHaveURL(/demo\/data$/);
  expect(await exportBackup(page, "Export full backup")).toContain("damaged");
});

test("an app that cannot be drawn shows a message instead of a blank page", async ({ page }) => {
  const state = demo();
  await startWith(page, JSON.stringify({ ...state, settings: { ...state.settings, base: {} } }));
  await page.goto("/#/demo/overview");
  await expect(failure(page)).toContainText(appFailed);
  const again = page.getByRole("button", { name: "Try again", exact: true });
  await again.click();
  await expect(failure(page)).toContainText(appFailed);
  await page.evaluate(([key, saved]) => localStorage.setItem(key, saved), [
    DEMO_STORAGE_KEY,
    JSON.stringify(state),
  ] as const);
  await again.click();
  await expect(page.getByTestId("balance")).toBeVisible();
  await expect(failure(page)).toHaveCount(0);
});

test("the message for the whole app is in the language used last", async ({ page }) => {
  const state = demo();
  // The records that hold the language are the ones that fail, so it comes from the device.
  await page.addInitScript((key) => localStorage.setItem(key, "ar"), LANGUAGE_STORAGE_KEY);
  await startWith(
    page,
    JSON.stringify({ ...state, settings: { ...state.settings, language: "ar", base: {} } }),
  );
  await page.goto("/#/demo/overview");
  await expect(failure(page)).toContainText("تعذر عرض FinancialAdvisor.");
  await expect(failure(page)).toContainText("حاول مرة أخرى. لم تغير هذه المشكلة سجلاتك.");
});
