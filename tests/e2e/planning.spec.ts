import { test, expect } from "@playwright/test";
import { pageAction } from "./menus.ts";
import { watchErrors } from "./watch-errors.ts";

test("bills and salary can be scheduled, recorded, paused, edited and restored on reload", async ({
  page,
}) => {
  const errors = watchErrors(page);
  await page.clock.setFixedTime(new Date("2027-01-31T10:00:00Z"));
  await page.goto("/#/demo/bills");
  await page.getByRole("button", { name: "New schedule", exact: true }).click();
  await page.getByLabel("Schedule name").fill("Test internet");
  await page.getByLabel("Amount (BHD)", { exact: true }).fill("12.345");
  await page.getByLabel("Next due date").fill("2027-01-31");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const bill = page.getByTestId("schedule-row").filter({ hasText: "Test internet" }),
    detail = page.getByTestId("detail");
  await bill.getByRole("button", { name: /^Record payment/ }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(bill).toContainText("28 Feb 2027");
  await pageAction(page, "Pause", "More for Test internet");
  // Nothing can be recorded for a paused schedule: not from its row, its menu or its details.
  await expect(page.getByRole("heading", { name: "Paused", exact: true })).toBeVisible();
  await expect(bill.getByRole("button", { name: /^Record payment/ })).toHaveCount(0);
  await page.getByRole("button", { name: "More for Test internet", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Resume", exact: true })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Record payment" })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Details", exact: true }).click();
  await expect(detail.getByRole("button", { name: "Record payment", exact: true })).toHaveCount(0);
  await detail.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(detail.getByRole("button", { name: "Record payment", exact: true })).toBeEnabled();
  await detail.getByRole("button", { name: "Close", exact: true }).click();
  await expect(detail).toBeHidden();
  await pageAction(page, "Edit schedule", "More for Test internet");
  await page.getByLabel("Amount (BHD)", { exact: true }).fill("15.001");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.reload();
  await expect(bill).toContainText("15.001");
  await expect(bill).toContainText("28 Feb 2027");
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await page.getByLabel("Search transactions").fill("Test internet");
  await expect(page.locator("[data-testid=transaction-row]")).toHaveCount(1);
  await expect(page.locator("[data-testid=transaction-list]")).toContainText(
    "12.345",
  );
  await page.getByRole("link", { name: "Bills & salary", exact: true }).click();
  await page.getByRole("button", { name: "New schedule", exact: true }).click();
  await page.getByLabel("Schedule name").fill("Test salary");
  await page.getByLabel("Type", { exact: true }).selectOption("income");
  await page.getByLabel("Amount (BHD)", { exact: true }).fill("1000.001");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const salary = page.getByTestId("schedule-row").filter({ hasText: "Test salary" });
  await salary.getByRole("button", { name: /^Record income/ }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await page.getByLabel("Search transactions").fill("Test salary");
  await expect(page.locator("[data-testid=transaction-list]")).toContainText(
    "1,000.001",
  );
  await expect(page.locator("[data-testid=positive]")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("loan repayments validate principal, preserve balances on failure, and persist payment history", async ({
  page,
}) => {
  await page.goto("/#/demo/debts");
  await page.getByRole("button", { name: "Add debt", exact: true }).click();
  await page.getByLabel("Debt name").fill("Test finance");
  await page.getByLabel("Outstanding principal (BHD)").fill("500");
  await page.getByLabel("Planned monthly payment (BHD)").fill("100");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const card = page.getByTestId("debt-card").filter({ hasText: "Test finance" }),
    detail = page.getByTestId("detail");
  await card.getByRole("button").click();
  await detail.getByRole("button", { name: "Record repayment", exact: true }).click();
  await page.getByLabel("Principal portion (BHD)").fill("101");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "cannot exceed the total",
  );
  await page.getByLabel("Principal portion (BHD)").fill("90.001");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card.locator("[data-testid=plan-big-number]")).toContainText(
    "409.999",
  );
  await expect(page.locator("[data-testid=planning-history]")).toContainText(
    "90.001",
  );
  await page.reload();
  await expect(card.locator("[data-testid=plan-big-number]")).toContainText(
    "409.999",
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "artifacts/northline-debts.png",
    fullPage: true,
  });
});

test("project expenses count once, archived history remains, and mobile planning has no overflow", async ({
  page,
}) => {
  await page.goto("/#/demo/projects");
  await page.getByRole("button", { name: "New project", exact: true }).click();
  await page.getByLabel("Project name").fill("Test home");
  await page.getByLabel("Project budget (BHD)").fill("100");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const card = page.getByTestId("project-card").filter({ hasText: "Test home" }),
    detail = page.getByTestId("project-detail"),
    add = detail.getByRole("button", { name: "Add expense", exact: true });
  await card.getByRole("button").click();
  await add.click();
  await page.getByLabel("Amount (BHD)", { exact: true }).fill("25.125");
  await page.getByLabel("Description").fill("New paint");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  // The number is what is left, and what was spent is beside the name.
  await expect(card.locator("[data-testid=plan-big-number]")).toContainText(
    "74.875",
  );
  await expect(card).toContainText("25.125");
  await detail.getByRole("button", { name: "Archive project", exact: true }).click();
  // An archived project takes no more expenses.
  await expect(detail.getByRole("button", { name: "Reopen Test home", exact: true })).toBeVisible();
  await expect(add).toHaveCount(0);
  await page.reload();
  await expect(card).toContainText("25.125");
  await card.getByRole("button").click();
  await expect(add).toHaveCount(0);
  await detail.getByRole("button", { name: "Reopen Test home", exact: true }).click();
  await expect(add).toBeEnabled();
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = watchErrors(page);
  for (const route of ["bills", "debts", "projects"]) {
    await page.goto(`/#/demo/${route}`);
    await expect(page.locator('[aria-level="1"]')).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  expect(errors).toEqual([]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "artifacts/northline-projects-mobile.png",
    fullPage: true,
  });
});

test("an existing workspace with no planning arrays keeps its accounts and gains empty planners", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "northline-bh-demo-v1",
      JSON.stringify({
        currency: "BHD",
        accounts: [
          {
            id: "old",
            name: "Existing account",
            type: "Savings",
            balance: 123.456,
          },
        ],
        transactions: [],
        budgets: [],
        goals: [],
      }),
    ),
  );
  await page.goto("/#/demo/projects");
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await expect(page.getByText("No projects yet", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Accounts", exact: true }).click();
  await expect(page.locator("[data-testid=account-detail]")).toContainText(
    "123.456",
  );
});
