import { test, expect } from "@playwright/test";
import type { Workspace } from "../../src/domain/types.ts";
import { choose, pageAction } from "./menus.ts";
import { watchErrors } from "./watch-errors.ts";

const fixture = {
  currency: "BHD",
  accounts: [
    { id: "a", name: "Current", type: "Current account", balance: 100 },
    { id: "b", name: "Savings", type: "Savings", balance: 50 },
  ],
  transactions: [
    {
      id: "salary",
      name: "Salary",
      type: "income",
      amount: 1000,
      category: "Income",
      date: "2026-10-14",
      accountId: "a",
    },
    {
      id: "food",
      name: "Coffee",
      type: "expense",
      amount: 2.345,
      category: "Food & drink",
      date: "2026-10-15",
      accountId: "a",
    },
    {
      id: "home",
      name: "Home supplies",
      type: "expense",
      amount: 10,
      category: "Home",
      date: "2026-10-15",
      accountId: "b",
    },
  ],
  budgets: [{ id: "budget", category: "Food & drink", limit: 20 }],
  goals: [],
  debts: [],
  projects: [],
  recurring: [
    {
      id: "bill",
      name: "Weekly bill",
      type: "expense",
      category: "Utilities",
      amount: 2,
      accountId: "a",
      frequency: "weekly",
      nextDue: "2026-10-20",
      anchorDay: 20,
      anchorMonth: 10,
      paused: false,
    },
  ],
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-16T10:00:00Z"));
  await page.addInitScript((data) => {
    if (!localStorage.getItem("northline-bh-demo-v1"))
      localStorage.setItem("northline-bh-demo-v1", JSON.stringify(data));
  }, fixture);
});

test("recording a transfer persists both balances, appears for both accounts and exports its destination", async ({
  page,
}) => {
  const errors = watchErrors(page);
  await page.goto("/#/demo/accounts");
  await pageAction(page, "Record transfer");
  await page.getByLabel("Amount (BHD)", { exact: true }).fill("0.001");
  await page.getByLabel("To account", { exact: true }).selectOption("a");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("different accounts");
  await page.getByLabel("To account", { exact: true }).selectOption("b");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  const account = (name: string) =>
    page
      .locator("[data-testid=account-detail]")
      .filter({ has: page.getByText(name, { exact: true }) })
      .first();
  await expect(account("Current")).toContainText("99.999");
  await expect(account("Savings")).toContainText("50.001");
  await expect(page.locator("[data-testid=account-total]")).toContainText(
    "150.000",
  );
  await page.reload();
  await expect(account("Current")).toContainText("99.999");
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await choose(page, "Transaction type", "Transfer");
  for (const name of ["Current", "Savings"]) {
    await choose(page, "Transaction account", name);
    await expect(page.locator("[data-testid=transaction-row]")).toHaveCount(1);
    await expect(page.locator("[data-testid=transaction-list]")).toContainText(
      "Current → Savings",
    );
  }
  const downloaded = page.waitForEvent("download");
  await pageAction(page, "Export CSV");
  const stream = await (await downloaded).createReadStream();
  let csv = "";
  for await (const chunk of stream) csv += chunk;
  expect(csv).toContain('"transfer","0.001","BHD","Current","Savings"');
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(page.locator("[data-testid=stats-grid]")).toContainText(
    "1,000.000",
  );
  await expect(page.locator("[data-testid=stats-grid]")).toContainText(
    "12.345",
  );
  expect(errors).toEqual([]);
});

test("account-specific reports and month changes show the right recorded totals", async ({
  page,
}) => {
  await page.goto("/#/demo/insights");
  await expect(page.locator("[data-testid=report-stats]")).toContainText(
    "12.345",
  );
  await expect(page.locator("[data-testid=spending-legend]")).toContainText(
    "Home",
  );
  await choose(page, "Report account", "Current");
  await expect(page.locator("[data-testid=report-stats]")).toContainText(
    "2.345",
  );
  await expect(page.locator("[data-testid=spending-legend]")).not.toContainText(
    "Home",
  );
  await choose(page, "Report account", "Savings");
  await expect(page.locator("[data-testid=report-stats]")).toContainText(
    "10.000",
  );
  await expect(page.locator("[data-testid=spending-legend]")).not.toContainText(
    "Food & drink",
  );
  // Pressing a category shows what it is made of.
  await page.getByRole("button", { name: /^Home, BHD 10\.000/ }).click();
  const detail = page.getByTestId("detail");
  await expect(detail).toContainText("100% of spending");
  await expect(detail.getByTestId("transaction-row")).toHaveCount(1);
  await expect(detail).toContainText("Home supplies");
  await detail.getByRole("button", { name: "Close", exact: true }).click();
  await expect(detail).toHaveCount(0);

  await expect(page.getByRole("heading", { name: "Last six months" })).toBeVisible();
  await expect(page.locator("[data-testid=trend-row]")).toHaveCount(6);
  await page.getByLabel("Selected month").fill("2026-09");
  await expect(page.locator("[data-testid=spending-legend]")).toContainText(
    "Record an expense",
  );
  await page.getByLabel("Selected month").fill("2026-10");
  await expect(page.locator("[data-testid=spending-legend]")).toContainText("Home");
});

test("the trend chart says the amounts of the month that is pressed", async ({ page }) => {
  await page.goto("/#/demo/insights");
  const chart = page.getByTestId("trend-details"),
    months = chart.getByTestId("trend-row");
  // Every month has its amounts in its name, for people who cannot see the columns.
  await expect(months.last()).toHaveAccessibleName(
    "October 2026: In BHD 1,000.000 · Out BHD 12.345",
  );
  await expect(months.last()).toHaveAttribute("aria-pressed", "true");
  await months.first().press("Enter");
  await expect(months.first()).toHaveAttribute("aria-pressed", "true");
  await expect(chart).toContainText("May 2026");
  await expect(chart).not.toContainText("October 2026");
  await expect(chart).toContainText("BHD 0.000");
});

test("a custom report covers its own dates and accounts and exports them", async ({ page }) => {
  await page.goto("/#/demo/insights");
  await page.getByRole("button", { name: "Custom report", exact: true }).click();
  const report = page.getByTestId("custom-report");
  await expect(report.getByTestId("report-range")).toHaveText("1 Oct 2026 → 31 Oct 2026");
  await expect(report).toContainText("BHD 12.345");
  await report.getByRole("checkbox", { name: "Accounts: Current", exact: true }).click();
  await expect(report).toContainText("BHD 2.345");
  await expect(report).not.toContainText("Home");
  await choose(page, "Report direction", "Money in");
  await expect(report.getByRole("button", { name: /^Income, BHD 1,000\.000/ })).toBeVisible();

  // The transactions open over the report, which is still there afterwards.
  await report.getByRole("button", { name: /^Income, BHD 1,000\.000/ }).click();
  const detail = page.getByTestId("detail");
  await expect(detail).toContainText("100% of income");
  await detail.getByRole("button", { name: "Close", exact: true }).click();
  await expect(detail).toHaveCount(0);

  await choose(page, "Report period", "Custom dates");
  await page.getByLabel("From date", { exact: true }).fill("2026-10-15");
  await page.getByLabel("To date", { exact: true }).fill("2026-10-14");
  await expect(report.getByRole("alert")).toBeVisible();
  await expect(report.getByRole("button", { name: "Export CSV" })).toHaveCount(0);
  await page.getByLabel("To date", { exact: true }).fill("2026-10-15");
  await expect(report.getByRole("alert")).toHaveCount(0);
  const downloaded = page.waitForEvent("download");
  await report.getByRole("button", { name: "Export CSV" }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe("financial-advisor-2026-10-15-2026-10-15.csv");
  const stream = await file.createReadStream();
  let csv = "";
  for await (const chunk of stream) csv += chunk;
  expect(csv).toContain("Coffee");
  expect(csv).not.toContain("Home supplies");
  expect(csv).not.toContain("Salary");
});

test("calendar projections are read-only and recording the next occurrence retains history after reload", async ({
  page,
}) => {
  await page.goto("/#/demo/calendar");
  await page.locator("[data-testid=calendar-2026-10-27]").click();
  await expect(page.locator("[data-testid=day-agenda]")).toContainText(
    "Projected",
  );
  await expect(
    page
      .locator("[data-testid=day-agenda]")
      .getByRole("button", { name: "Record payment" }),
  ).toHaveCount(0);
  await page.locator("[data-testid=calendar-2026-10-20]").click();
  await page
    .locator("[data-testid=day-agenda]")
    .getByRole("button", { name: "Record payment" })
    .click();
  await page.getByLabel("Actual amount (BHD)").fill("2.345");
  await page.getByLabel("Payment date").fill("2026-10-20");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("[data-testid=day-agenda]")).toContainText(
    "Recorded",
  );
  await expect(page.locator("[data-testid=day-agenda]")).toContainText("2.345");
  await page.reload();
  await page.locator("[data-testid=calendar-2026-10-20]").click();
  await expect(page.locator("[data-testid=day-agenda]")).toContainText(
    "Recorded",
  );
  await page.locator("[data-testid=calendar-2026-10-27]").click();
  await expect(
    page
      .locator("[data-testid=day-agenda]")
      .getByRole("button", { name: "Record payment" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next month", exact: true }).click();
  await expect(page.getByLabel("Selected month")).toHaveValue("2026-11");
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(page.getByLabel("Selected month")).toHaveValue("2026-10");
  // TS-ESCAPE: the demo workspace the app saved; the assertions below read it as stored.
  const saved: Workspace = await page.evaluate(() =>
    // String(null) is "null", which is what JSON.parse coerced null to before.
    JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))),
  );
  expect(saved.accounts[0]?.balance).toBe(97.655);
  expect(
    saved.transactions.filter((t) => t.recurringId === "bill"),
  ).toHaveLength(1);
});

test("new screens and transfer entry remain usable on small phones", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const errors = watchErrors(page);
  for (const route of [
    "overview",
    "calendar",
    "insights",
    "transactions",
    "accounts",
  ]) {
    await page.goto(`/#/demo/${route}`);
    await expect(page.locator('[aria-level="1"]')).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(errors).toEqual([]);
  await pageAction(page, "Record transfer");
  await expect(page.getByLabel("From account", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("filters are still there on the way back to a page, and gone for the next person", async ({
  page,
}) => {
  await page.goto("/#/login");
  const demo = page.getByRole("link", { name: "Explore the demo", exact: true });
  await demo.click();
  await page.goto("/#/demo/transactions");
  const search = page.getByLabel("Search transactions"),
    type = page.getByRole("button", { name: /^Transaction type[:,]/ });
  await search.fill("nothing is called this");
  await choose(page, "Transaction type", "Income");
  await page.goto("/#/demo/budgets");
  await expect(search).toHaveCount(0);
  await page.goto("/#/demo/transactions");
  await expect(search).toHaveValue("nothing is called this");
  await expect(type).toHaveAccessibleName(/Income/);
  await page.goto("/#/login");
  await demo.click();
  await page.goto("/#/demo/transactions");
  await expect(search).toHaveValue("");
  await expect(type).not.toHaveAccessibleName(/Income/);
});
test("the month control names the dates in the list, and any month takes their place", async ({ page }) => {
  await page.goto("/#/demo/transactions");
  const month = page.getByLabel("Selected month"),
    all = page.getByRole("button", { name: "All dates", exact: true }),
    rows = page.getByTestId("transaction-row"),
    now = await month.inputValue(),
    inMonth = await rows.count();
  await page.getByRole("button", { name: "More filters" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("From date").fill(`${Number(now.slice(0, 4)) + 1}-01-01`);
  await sheet.getByRole("button", { name: "Done", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(month).toHaveAccessibleName(/: From /);
  await expect(rows).toHaveCount(0);
  // All dates are all of them, so the first day is gone as well.
  await all.click();
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(month).toHaveAccessibleName("Selected month: All dates");
  expect(await rows.count()).toBeGreaterThanOrEqual(inMonth);
  const file = page.waitForEvent("download");
  await pageAction(page, "Export CSV");
  expect((await file).suggestedFilename()).toBe("financial-advisor-all-dates.csv");
  // The month that was there before is a choice like any other.
  await month.fill(now);
  await expect(all).toHaveAttribute("aria-pressed", "false");
  await expect(month).toHaveValue(now);
  await expect(rows).toHaveCount(inMonth);
});
