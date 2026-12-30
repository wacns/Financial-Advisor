import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { choose } from "./menus.ts";
import { watchErrors } from "./watch-errors.ts";
const account = async (p: Page, name: RegExp) => {
  await p.getByRole("button", { name }).first().click();
  await expect(p.getByRole("button", { name: "Edit account", exact: true })).toBeVisible();
};
test("an account with records says why it stays, and leads to all of them", async ({ page: p }) => {
  const errors = watchErrors(p);
  await p.goto("/#/demo/accounts");
  await account(p, /^NBB current account/);
  await expect(p.getByRole("button", { name: "Delete account", exact: true })).toHaveCount(0);
  await expect(p.getByText(/It has records, so it cannot be deleted/)).toBeVisible();
  await p.getByRole("button", { name: "All 43 transactions", exact: true }).click();
  await expect(p.getByRole("heading", { name: "Transactions", level: 1 })).toBeVisible();
  await expect(p.getByRole("button", { name: "Transaction account: NBB current account" })).toBeVisible();
  await expect(p.getByRole("button", { name: "All dates", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});
test("an account without records is deleted after a question, and can come back", async ({
  page: p,
}) => {
  await p.goto("/#/demo/accounts");
  await account(p, /^Everyday cash/);
  await p.getByRole("button", { name: "Delete account", exact: true }).click();
  const question = p.getByTestId("confirm-sheet");
  await expect(question).toContainText("Delete Everyday cash?");
  await question.getByRole("button", { name: "Keep it", exact: true }).click();
  await expect(question).toBeHidden();
  await p.getByRole("button", { name: "Delete account", exact: true }).click();
  await question.getByRole("button", { name: "Delete account", exact: true }).click();
  await expect(p.getByRole("button", { name: /^Everyday cash/ })).toHaveCount(0);
  await p.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(p.getByRole("button", { name: /^Everyday cash/ })).toBeVisible();
});
test("reminders are set where they are shown", async ({ page: p }) => {
  await p.goto("/#/demo/settings");
  const salary = p.getByRole("switch", { name: "Salary due" });
  await expect(salary).not.toBeChecked();
  await salary.click();
  await choose(p, "Time in Bahrain", "7:00 PM");
  await p.reload();
  await expect(salary).toBeChecked();
  await expect(p.getByRole("switch", { name: "Payments due" })).toBeChecked();
  await expect(p.getByRole("button", { name: "Time in Bahrain: 7:00 PM" })).toBeVisible();
});
test("a question about a delete goes with the page it was asked on", async ({ page: p }) => {
  await p.goto("/#/demo/overview");
  await p.goto("/#/demo/accounts");
  await account(p, /^Everyday cash/);
  await p.getByRole("button", { name: "Delete account", exact: true }).click();
  await expect(p.getByTestId("confirm-sheet")).toBeVisible();
  await p.goBack();
  await expect(p.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  await expect(p.getByTestId("confirm-sheet")).toBeHidden();
});
test("the first digit of an amount can be corrected", async ({ page: p }) => {
  await p.goto("/#/demo/budgets");
  await p.getByRole("button", { name: "Set a budget", exact: true }).first().click();
  const limit = p.getByLabel(/^Spending limit/);
  await limit.fill("100.500");
  await limit.press("Home");
  await limit.press("Delete");
  await expect(limit).toHaveValue("00.500");
  await limit.press("2");
  await expect(limit).toHaveValue("200.500");
});
