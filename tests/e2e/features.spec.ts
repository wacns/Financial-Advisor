import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { must } from "../../src/guards.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { bahrainDate } from "../../src/locale.ts";
import { choose, pageAction } from "./menus.ts";
import { watchErrors } from "./watch-errors.ts";
const dialog = (p: Page) => p.getByTestId("entry-dialog");
async function save(p: Page) {
  await dialog(p).getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog(p)).toBeHidden();
}
test("transaction edit, template reuse and deletion persist exact balance changes", async ({
  page: p,
}) => {
  const errors = watchErrors(p);
  await p.goto("/#/demo/transactions");
  await p.getByRole("button", { name: "Add transaction", exact: true }).click();
  await p.getByLabel("Description", { exact: true }).fill("Feature purchase");
  await p.getByLabel("Amount (BHD)", { exact: true }).fill("2.001");
  await save(p);
  await p.getByLabel("Search transactions").fill("Feature purchase");
  await p.getByRole("button", { name: /^Edit, Feature purchase/ }).click();
  await p.getByLabel("Amount", { exact: true }).fill("3.001");
  await save(p);
  await expect(p.getByTestId("transaction-row")).toContainText("3.001");
  await pageAction(p, "Save as template", "More for Feature purchase");
  await p.getByLabel("Template name").fill("Coffee template");
  await save(p);
  await p.getByRole("link", { name: "Templates", exact: true }).click();
  await p.getByRole("button", { name: /^Use template, Coffee template/ }).click();
  await expect(p.getByLabel("Description", { exact: true })).toHaveValue(
    "Feature purchase",
  );
  await p.getByRole("button", { name: "Cancel", exact: true }).click();
  await p.getByRole("link", { name: "Transactions", exact: true }).click();
  await p.getByLabel("Search transactions").fill("Feature purchase");
  // A delete happens at once, and the notice brings it back.
  await pageAction(p, "Delete", "More for Feature purchase");
  await expect(p.getByTestId("transaction-row")).toHaveCount(0);
  await p.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(p.getByTestId("transaction-row")).toContainText("3.001");
  await pageAction(p, "Delete", "More for Feature purchase");
  await expect(p.getByTestId("transaction-row")).toHaveCount(0);
  await p.reload();
  await p.getByLabel("Search transactions").fill("Feature purchase");
  await expect(p.getByTestId("transaction-row")).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("cycle budget and sub-budget workflow validates allocation before saving", async ({
  page: p,
}) => {
  await p.goto("/#/demo/advanced-budgets");
  await p
    .getByRole("button", { name: "New cycle budget", exact: true })
    .first()
    .click();
  await p.getByLabel("Budget name", { exact: true }).fill("Family cycle");
  await p.getByLabel("Total limit", { exact: true }).fill("400");
  await save(p);
  await p.getByRole("button", { name: /^New sub-budget/ }).click();
  await p.getByLabel("Budget name", { exact: true }).fill("Food envelope");
  await p.getByLabel("Total limit", { exact: true }).fill("100");
  await p.getByRole("button", { name: "Add category: Included categories" }).click();
  await p.getByRole("menuitem", { name: "Food & drink", exact: true }).click();
  await expect(p.getByRole("button", { name: "Remove Food & drink" })).toBeVisible();
  await save(p);
  const envelope = p.getByTestId("sub-budget").filter({ hasText: "Food envelope" });
  await expect(envelope).toBeVisible();
  await p.reload();
  await expect(envelope).toBeVisible();
  await p.getByRole("button", { name: "New sub-budget", exact: true }).click();
  await p.getByLabel("Budget name", { exact: true }).fill("Duplicate envelope");
  await p.getByLabel("Total limit", { exact: true }).fill("50");
  await p.getByRole("button", { name: "Add category: Included categories" }).click();
  await p.getByRole("menuitem", { name: "Food & drink", exact: true }).click();
  await expect(p.getByRole("button", { name: "Remove Food & drink" })).toBeVisible();
  await dialog(p).getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog(p).getByRole("alert")).toContainText("overlap");
});
test("personal money shows what each person has left in cash and on the card", async ({
  page: p,
}) => {
  const errors = watchErrors(p);
  await p.goto("/#/demo/accounts");
  await p.getByRole("button", { name: "Add account", exact: true }).first().click();
  await p.getByLabel("Account name", { exact: true }).fill("Family card");
  await p.getByLabel("Account type", { exact: true }).selectOption("Credit card");
  await save(p);
  await p.goto("/#/demo/advanced-budgets");
  await p.getByRole("button", { name: "New cycle budget", exact: true }).first().click();
  await p.getByLabel("Budget name", { exact: true }).fill("Household");
  await p.getByLabel("Total limit", { exact: true }).fill("60");
  await save(p);
  const add = async (name: string, cash: string, card: string) => {
    await p.getByRole("button", { name: /^Add personal money/ }).click();
    await p.getByLabel("Person's name", { exact: true }).fill(name);
    await p.getByLabel("Cash amount", { exact: true }).fill(cash);
    await p.getByLabel("Credit card amount", { exact: true }).fill(card);
  };
  await add("Sam", "30", "20");
  await save(p);
  await add("Alex", "25", "15");
  await dialog(p).getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog(p).getByRole("alert")).toContainText(
    /Only BHD.10\.000 of this budget is free/,
  );
  await p.getByRole("button", { name: "Cancel", exact: true }).click();
  // The weeks were never typed, so a higher total is all that is needed.
  await pageAction(p, "Edit cycle budget");
  await p.getByLabel("Total limit", { exact: true }).fill("90");
  await save(p);
  await add("Alex", "25", "15");
  await save(p);

  const person = (name: string) =>
      p.getByTestId("sub-budget").filter({ has: p.getByText(name, { exact: true }) }),
    sheet = p.getByTestId("detail");
  const spend = async (name: string, amount: string, account?: string) => {
    await person(name).click();
    await sheet
      .getByRole("button", { name: `Add spending for ${name}`, exact: true })
      .click();
    await expect(p.getByLabel("Category", { exact: true })).toHaveValue(name);
    await p.getByLabel("Description", { exact: true }).fill("Personal purchase");
    await p.getByLabel("Amount (BHD)", { exact: true }).fill(amount);
    if (account)
      await p.getByLabel("Account", { exact: true }).selectOption({ label: account });
    await save(p);
    await sheet.getByRole("button", { name: "Close", exact: true }).click();
    await expect(sheet).toBeHidden();
  };
  await spend("Sam", "7.25");
  await spend("Sam", "22.5", "Family card");
  await spend("Alex", "5");
  for (const reload of [false, true]) {
    if (reload) await p.reload();
    await expect(person("Sam")).toContainText(/BHD.20\.250 left/);
    await expect(person("Sam")).toContainText(/Cash leftBHD.22\.750/);
    await expect(person("Sam")).toContainText(/Card over byBHD.2\.500/);
    // What is read out has the limits as well.
    await expect(person("Sam")).toHaveAccessibleName(/Cash: BHD.22\.750 left of BHD.30\.000/);
    await expect(person("Sam")).toHaveAccessibleName(
      /Credit card: over by BHD.2\.500 \(limit BHD.20\.000\)/,
    );
    await expect(person("Alex")).toContainText(/BHD.35\.000 left/);
    await expect(person("Alex")).toContainText(/Cash leftBHD.20\.000/);
    await expect(person("Alex")).toContainText(/Card leftBHD.15\.000/);
    await expect(person("Alex")).toHaveAccessibleName(/Cash: BHD.20\.000 left of BHD.25\.000/);
    await expect(person("Alex")).toHaveAccessibleName(
      /Credit card: BHD.15\.000 left of BHD.15\.000/,
    );
  }
  // The same amounts with their limits are in the person's sheet.
  await person("Sam").click();
  await expect(sheet).toContainText(/BHD.22\.750 left of BHD.30\.000/);
  await expect(sheet).toContainText(/BHD.2\.500 over BHD.20\.000/);
  expect(errors).toEqual([]);
});
test("project allocation, agreement, milestone and payment update the same ledger", async ({
  page: p,
}) => {
  await p.goto("/#/demo/projects");
  await p.getByTestId("project-card").getByRole("button").click();
  await p
    .getByRole("button", { name: "New project category", exact: true })
    .click();
  await p.getByLabel("Category name", { exact: true }).fill("Decoration");
  await p.getByLabel("Allocated budget").fill("400");
  await save(p);
  await p.getByRole("button", { name: "New agreement", exact: true }).click();
  await p.getByLabel("Agreement name").fill("Painter");
  await p.getByLabel("Original contract value").fill("300");
  await save(p);
  await p.getByRole("button", { name: "New milestone", exact: true }).click();
  await p.getByLabel("Milestone name").fill("Paint deposit");
  await p.getByLabel("Milestone amount").fill("100");
  // The demo project ends on the 28th, so today is too late on the last days of a month.
  await p.getByLabel("Due date").fill(`${bahrainDate().slice(0, 7)}-28`);
  await save(p);
  const project = p.getByTestId("project-detail");
  await project.getByRole("button", { name: /^Record milestone payment.*Paint deposit/ }).click();
  await p.getByLabel("Amount in payment account currency").fill("40.001");
  await save(p);
  // The milestone and the list of payments both have it.
  await expect(project.getByText(/^BHD.40\.001 of BHD.100\.000$/)).toBeVisible();
  await expect(project.getByRole("button", { name: /^Edit payment.*Paint deposit/ })).toBeVisible();
  await project.getByRole("button", { name: "Close", exact: true }).click();
  await expect(project).toBeHidden();
  await p.getByRole("link", { name: "Transactions", exact: true }).click();
  await p.getByLabel("Search transactions").fill("Paint deposit");
  await expect(p.getByTestId("transaction-row")).toHaveCount(1);
  await expect(p.getByTestId("transaction-row")).toContainText("40.001");
});
test("warranty, CSV import and full backup restore require explicit review", async ({
  page: p,
}) => {
  await p.goto("/#/demo/warranties");
  await p.getByRole("button", { name: "New warranty", exact: true }).first().click();
  await p.getByLabel("Item name").fill("Family laptop");
  await p.getByLabel("Warranty expiry").fill("2028-10-18");
  await save(p);
  const laptop = p.getByTestId("warranty-row").filter({ hasText: "Family laptop" });
  await expect(laptop).toBeVisible();
  await p.getByRole("link", { name: "Import & restore", exact: true }).click();
  await p.getByRole("button", { name: "Paste the text instead", exact: true }).click();
  await p
    .getByLabel("CSV data")
    .fill("date,type,amount,name\n2026-10-18,expense,1.001,CSV imported");
  await p
    .getByRole("button", { name: "Check and import", exact: true })
    .click();
  await expect(
    p.getByText("1 records imported; 0 duplicates skipped.", { exact: true }),
  ).toBeVisible();
  const pending = p.waitForEvent("download");
  await p
    .getByRole("button", { name: "Export full backup", exact: true })
    .click();
  const download = await pending,
    stream = await download.createReadStream();
  let content = "";
  for await (const chunk of stream) content += chunk;
  const picker = p.waitForEvent("filechooser");
  await p
    .getByRole("button", { name: /^Choose backup file/ })
    .click();
  await (
    await picker
  ).setFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(content),
  });
  await expect(
    p.getByRole("heading", { name: "Review backup before replacing records" }),
  ).toBeVisible();
  // Every kind of record is named, with how many there are now and after.
  for (const kind of ["Transactions", "Warranties", "Subscriptions", "Installments", "Payees & payers", "Tags"])
    await expect(p.getByTestId("restore-check").getByText(kind, { exact: true })).toBeVisible();
  await expect(p.getByText("Every record you have now is also in this backup.")).toBeVisible();
  await p
    .getByRole("button", {
      name: "Replace workspace with this backup",
      exact: true,
    })
    .click();
  await expect(
    p.getByRole("heading", { name: "Review backup before replacing records" }),
  ).toBeHidden();
  await p.getByRole("link", { name: "Warranties", exact: true }).click();
  await expect(laptop).toBeVisible();
});
test("Arabic RTL, dark theme and reporting currency survive reload", async ({
  page: p,
}) => {
  const errors = watchErrors(p);
  await p.goto("/#/demo/settings");
  // Each is saved at once and leaves the others as they are.
  await choose(p, "Reporting currency", "US dollar (USD)");
  await choose(p, "Theme", "Dark");
  await choose(p, "Language", "العربية");
  await expect(p.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(p.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    p.getByRole("button", { name: "عملة التقارير: دولار أمريكي (USD)", exact: true }),
  ).toBeVisible();
  await p.reload();
  await expect(p.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(
    p.getByRole("link", { name: "الحسابات", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("local OCR reads an image and opens a review draft without recording automatically", async ({
  page: p,
}) => {
  test.setTimeout(90000);
  await p.goto("/#/demo/receipts");
  const png = await p.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 450;
    const c = canvas.getContext("2d");
    // Runs in the browser, where the app's guards are not loaded.
    if (!c) throw Error("Canvas 2D is unavailable.");
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 1000, 450);
    c.fillStyle = "#000";
    c.font = "bold 48px Arial";
    c.fillText("CITY SUPERMARKET", 40, 80);
    c.font = "40px Arial";
    c.fillText("2026-10-18 14:05", 40, 160);
    c.fillText("GRAND TOTAL BHD 12.500", 40, 260);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const picker = p.waitForEvent("filechooser");
  await p
    .getByRole("button", { name: "Choose receipt image", exact: true })
    .first()
    .click();
  await (
    await picker
  ).setFiles({
    name: "receipt.png",
    mimeType: "image/png",
    buffer: Buffer.from(must(png, "receipt image"), "base64"),
  });
  await expect(p.getByText("Total on the receipt")).toBeVisible({ timeout: 60000 });
  await expect(p.getByText(/^BHD.12\.500$/)).toBeVisible();
  await p.getByRole("button", { name: "Show text", exact: true }).click();
  await expect(p.getByLabel("Recognized receipt text")).toHaveValue(/12\.500/);
  await p.getByRole("button", { name: "Review expense", exact: true }).click();
  await expect(p.getByLabel("Amount (BHD)", { exact: true })).toHaveValue(
    "12.500",
  );
  await p.getByRole("button", { name: "Cancel", exact: true }).click();
  const state = await p.evaluate(() =>
    localStorage.getItem("northline-bh-demo-v1"),
  );
  expect(state).toBeNull();
});
test("a picture that cannot be read says so and can be tried again", async ({ page: p }) => {
  await p.goto("/#/demo/receipts");
  const choose = p.getByRole("button", { name: "Choose receipt image", exact: true }).first(),
    picking = p.waitForEvent("filechooser");
  await choose.click();
  await (await picking).setFiles({
    name: "receipt.png",
    mimeType: "image/png",
    buffer: Buffer.from("not a picture"),
  });
  await expect(p.getByRole("alert")).toHaveText("This picture could not be read. Try another one.", {
    timeout: 60000,
  });
  await expect(choose).toBeEnabled();
});
test("all additional workspaces remain usable on a small phone", async ({
  page: p,
}) => {
  const errors = watchErrors(p);
  await p.setViewportSize({ width: 360, height: 800 });
  for (const route of [
    "advanced-budgets",
    "salary",
    "forecast",
    "receipts",
    "warranties",
    "categories",
    "templates",
    "data",
    "projects",
    "insights",
  ]) {
    await p.goto(`/#/demo/${route}`);
    await expect(p.getByRole("heading", { level: 1 })).toBeVisible();
    if (route === "projects") {
      await p.getByTestId("project-card").getByRole("button").click();
      const sheet = p.getByTestId("project-detail");
      await expect(sheet).toBeVisible();
      // The sheet lies over the page, so the width of the page says nothing about it.
      await expect
        .poll(() =>
          sheet.evaluate((root) =>
            [root, ...root.querySelectorAll("*")]
              .map((one) => one.getBoundingClientRect())
              .every((box) => box.left >= -1 && box.right <= window.innerWidth + 1),
          ),
        )
        .toBe(true);
    }
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  expect(errors).toEqual([]);
});

test("a new workspace is led to its first account and on to the bill it was asked for", async ({
  page,
}) => {
  await page.addInitScript(
    (state) => localStorage.setItem("northline-bh-demo-v1", state),
    JSON.stringify(normalizeWorkspace({ currency: "BHD" })),
  );
  await page.goto("/#/demo/bills");
  await page.getByRole("button", { name: "Rent", exact: true }).click();
  const account = page.getByRole("dialog", { name: "Add account" });
  await expect(account.getByText("Add an account before recording payments.")).toBeVisible();
  await account.getByLabel("Account name").fill("Test account");
  await account.getByRole("button", { name: "Save", exact: true }).click();
  const bill = page.getByRole("dialog", { name: "New schedule" });
  await expect(bill.getByLabel("Schedule name")).toHaveValue("Rent");
  await bill.getByLabel("Amount (BHD)").fill("250");
  await bill.getByRole("button", { name: "Save", exact: true }).click();
  await expect(bill).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Edit Rent|^Rent|Rent,/ }).first()).toBeVisible();
});
