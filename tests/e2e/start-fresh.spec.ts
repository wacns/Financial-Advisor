import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { DEMO_STORAGE_KEY } from "../../src/locale.ts";
import { fullWorkspace } from "./full-workspace.ts";
import { readTexts, settle } from "./visible-texts.ts";
import { watchErrors } from "./watch-errors.ts";

const saved = async (page: Page): Promise<Workspace> =>
  normalizeWorkspace(await page.evaluate((key) => JSON.parse(String(localStorage.getItem(key))), DEMO_STORAGE_KEY));
/** Opens Settings in the demo, which keeps what it saved when it is opened again. */
async function open(page: Page, state: Workspace) {
  await page.addInitScript(
    ([key, value]: readonly [string, Workspace]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
    },
    [DEMO_STORAGE_KEY, state] as const,
  );
  await page.goto("/#/demo/settings");
}

test("a new start removes the history, keeps the balances, and can be undone", async ({ page }) => {
  const errors = watchErrors(page),
    state = fullWorkspace();
  await open(page, state);
  await page.getByRole("button", { name: /^Start fresh/ }).click();
  const sheet = page.getByTestId("start-fresh"),
    counts = sheet.getByTestId("fresh-counts");
  await expect(counts).toContainText(`${state.transactions.length} → 0`);
  await expect(counts).not.toContainText("Accounts");
  await expect(counts).not.toContainText("Tags");
  // The backup is one press away, and holds what is about to go.
  const download = page.waitForEvent("download");
  await sheet.getByRole("button", { name: "Export full backup", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("financial-advisor-full-backup.json");

  await sheet.getByRole("button", { name: "New start", exact: true }).click();
  const question = page.getByTestId("confirm-sheet");
  await question.getByRole("button", { name: "Keep everything", exact: true }).click();
  await expect(question).toHaveCount(0);
  expect((await saved(page)).transactions).toHaveLength(state.transactions.length);

  await sheet.getByRole("button", { name: "New start", exact: true }).click();
  await question.getByRole("button", { name: "Remove history", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Your history is gone. Your balances are as they were.");
  await expect.poll(async () => (await saved(page)).transactions).toHaveLength(0);
  // The points of the card stay as well, though only its transactions told them.
  expect((await saved(page)).accounts).toEqual(
    state.accounts.map((account) => (account.id === "card" ? { ...account, pointsBefore: 90 } : account)),
  );
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(async () => (await saved(page)).transactions).toHaveLength(state.transactions.length);
  expect((await saved(page)).subscriptions).toEqual(state.subscriptions);
  expect(errors).toEqual([]);
});

test("rows of a file from before a new start are not counted twice without asking", async ({ page }) => {
  const errors = watchErrors(page),
    state = fullWorkspace();
  state.settings.freshStart = { id: "earlier", since: "2026-10-01" };
  await open(page, state);
  await page.goto("/#/demo/data");
  await page.getByRole("button", { name: "Paste the text instead", exact: true }).click();
  await page
    .getByLabel("CSV data")
    .fill("date,type,amount,name\n2026-09-28,expense,4,Old rent\n2026-10-01,expense,5,Old food\n2026-10-02,expense,6,New taxi");
  await page.getByRole("button", { name: "Check and import", exact: true }).click();
  await expect(page.getByText(/^2 rows are from .*, the day of your new start, or earlier\./)).toBeVisible();
  expect((await saved(page)).transactions).toHaveLength(state.transactions.length);
  // The question is about that text, so it goes when a file takes its place.
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /^Choose backup file/ }).click();
  await (await chooser).setFiles({
    name: "bank.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("date,type,amount,name\n2026-09-28,expense,4,Old rent\n2026-09-29,expense,4,Old bus\n2026-10-01,expense,5,Old food\n2026-10-02,expense,6,New taxi"),
  });
  await expect(page.getByRole("button", { name: "Import all rows", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Check and import", exact: true }).click();
  await expect(page.getByText(/^3 rows are from /)).toBeVisible();
  await page.getByRole("button", { name: "Leave them out", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("1 records imported; 0 duplicates skipped. 3 earlier rows were left out.");
  const names = (await saved(page)).transactions.map(({ name }) => name);
  expect(names.filter((name) => /^(Old|New) /.test(name))).toEqual(["New taxi"]);
  expect(errors).toEqual([]);
});

test("clearing everything leaves an empty workspace that looks the same", async ({ page }) => {
  const errors = watchErrors(page),
    state = fullWorkspace();
  Object.assign(state.settings, { theme: "dark", base: "USD" });
  await open(page, state);
  await page.getByRole("button", { name: /^Start fresh/ }).click();
  const sheet = page.getByTestId("start-fresh");
  await sheet.getByRole("radio", { name: "Clear all", exact: true }).click();
  await expect(sheet.getByTestId("fresh-counts")).toContainText(`${state.accounts.length} → 0`);
  await sheet.getByRole("button", { name: "Clear all", exact: true }).click();
  await page.getByTestId("confirm-sheet").getByRole("button", { name: "Clear everything", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(async () => (await saved(page)).accounts).toHaveLength(0);
  expect((await saved(page)).settings).toMatchObject({ theme: "dark", base: "BHD", language: "en" });

  // A second time there is nothing to do.
  await page.getByRole("button", { name: /^Start fresh/ }).click();
  await expect(sheet).toContainText("There is nothing to remove.");
  await expect(sheet.getByRole("button", { name: "New start", exact: true })).toBeDisabled();
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  // The pages open without any records, and stay empty.
  for (const route of ["overview", "transactions", "accounts", "budgets", "projects", "insights"]) {
    await page.goto(`/#/demo/${route}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect((await saved(page)).accounts).toHaveLength(0);
  expect(errors).toEqual([]);
});

test("starting fresh is in Arabic from the first press to the last message", async ({ page }) => {
  const state = fullWorkspace();
  state.settings.language = "ar";
  await open(page, state);
  const inEnglish = async () => {
    await settle(page);
    // Names someone typed stay as they are, so only the sheets and the message are read.
    const typed = new Set(["FinancialAdvisor", "English"]);
    return (await readTexts(page)).filter((text) => /[A-Za-z]{3}/.test(text) && !typed.has(text.trim().replace(/[^A-Za-z]/g, "")));
  };
  const row = page.getByRole("button", { name: /^البدء من جديد/ });
  await expect(row).toBeVisible();
  const before = await inEnglish(),
    more = async () => (await inEnglish()).filter((text) => !before.includes(text));
  await row.click();
  expect(await more()).toEqual([]);
  const sheet = page.getByTestId("start-fresh");
  await sheet.getByRole("radio", { name: "مسح الكل", exact: true }).click();
  expect(await more()).toEqual([]);
  await sheet.getByRole("button", { name: "مسح الكل", exact: true }).click();
  expect(await more()).toEqual([]);
  await page.getByTestId("confirm-sheet").getByRole("button", { name: "مسح كل شيء", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("تم مسح كل شيء.");
  expect(await more()).toEqual([]);
});
