import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { demoState } from "../../src/finance.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { must } from "../../src/guards.ts";

/** Opens a demo page with the given settings, optionally with a longer first account balance. */
async function open(
  page: Page,
  route: string,
  {
    width = 390,
    height = 844,
    balance,
    ...settings
  }: {
    width?: number;
    height?: number;
    balance?: number;
    language?: string;
    theme?: string;
  } = {},
) {
  const state = normalizeWorkspace(demoState());
  Object.assign(state.settings, settings);
  if (balance) must(state.accounts[0], "demo account").balance = balance;
  await page.setViewportSize({ width, height });
  await page.addInitScript((saved) => {
    localStorage.setItem("northline-bh-demo-v1", saved);
  }, JSON.stringify(state));
  await page.goto(`/#/demo/${route}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}
async function box(target: ReturnType<Page["locator"]>) {
  return must((await target.boundingBox()) ?? undefined, "laid out element");
}

/** Amounts that wrap in the middle of a number, on any visible text. */
const splitAmounts = (page: Page) =>
  page.evaluate(() => {
    const split: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!(node instanceof Text)) continue;
      for (const match of node.data.matchAll(/[A-Z]{3}\s[\d,]+\.\d+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const lines = new Set(
          [...range.getClientRects()]
            .filter((rect) => rect.width > 0)
            .map((rect) => Math.round(rect.top)),
        );
        if (lines.size > 1) split.push(match[0]);
      }
    }
    return split;
  });
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const width of [320, 390, 820, 1211, 1440])
  for (const balance of [undefined, 123456.789, 1234567.89])
    test(`amounts stay whole at ${width}px with ${balance ?? "the demo"} balance`, async ({
      page,
    }) => {
      await open(page, "overview", { width, balance });
      for (const route of ["overview", "accounts", "insights", "forecast", "bills"]) {
        await page.goto(`/#/demo/${route}`);
        await expect(page.locator("#app")).toContainText("BHD");
        expect(await splitAmounts(page), route).toEqual([]);
        expect(await overflow(page), route).toBeLessThanOrEqual(0);
      }
      await page.goto("/#/demo/accounts");
      const card = await box(page.getByTestId("account-total")),
        amount = await box(page.getByTestId("account-total").getByText(/BHD/));
      expect(amount.x + amount.width).toBeLessThanOrEqual(card.x + card.width);
    });

for (const width of [320, 390])
  test(`every transaction button is reachable at ${width}px`, async ({ page }) => {
    await open(page, "transactions", { width });
    const row = page.getByTestId("transaction-row").first(),
      edge = await box(page.getByTestId("transaction-list").first());
    for (const name of ["Pin", "Edit", "Copy", "Template", "Delete"]) {
      const button = await box(row.getByRole("button", { name: new RegExp(`^${name} `) }));
      expect(button.x, name).toBeGreaterThanOrEqual(edge.x - 1);
      expect(button.x + button.width, name).toBeLessThanOrEqual(edge.x + edge.width + 1);
      expect(button.height, name).toBeGreaterThanOrEqual(44);
    }
  });

for (const width of [320, 390])
  test(`filters stay readable at ${width}px`, async ({ page }) => {
    await open(page, "subscriptions", { width });
    for (const route of ["subscriptions", "installments", "contacts", "currency", "insights"]) {
      await page.goto(`/#/demo/${route}`);
      const fields = page.locator("#app input, #app select");
      await expect(fields.first()).toBeVisible();
      for (const field of await fields.all())
        expect((await box(field)).width, route).toBeGreaterThanOrEqual(130);
      expect(await overflow(page), route).toBeLessThanOrEqual(0);
    }
  });

test("the phone menu shows more than a few pages at once", async ({ page }) => {
  await open(page, "overview");
  const more = page.getByTestId("mobile-tabs").getByRole("button", { name: "More" });
  await expect(more).toContainText("More");
  await more.click();
  const nav = page.getByLabel("Workspace navigation");
  await expect(nav.getByRole("link", { name: "Bills & salary" })).toBeInViewport();
  await expect(page.getByTestId("mobile-tabs")).toBeInViewport({ ratio: 1 });
});

/** Visible text below the WCAG AA contrast for its size. */
const faintText = (page: Page) =>
  page.evaluate(() => {
    type Rgb = { r: number; g: number; b: number; a: number };
    const parse = (value: string): Rgb => {
      const [r = 0, g = 0, b = 0, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
      return { r, g, b, a };
    };
    const luminance = ({ r, g, b }: Rgb) => {
      const f = (n: number) =>
        n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4;
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const faint = new Set<string>();
    const walker = document.createTreeWalker(
      document.querySelector("#app") ?? document.body,
      NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent?.trim(),
        element = walker.currentNode.parentElement;
      if (!text || !element || element.closest("option, [aria-disabled=true]")) continue;
      const style = getComputedStyle(element),
        size = parseFloat(style.fontSize);
      let behind: Element | null = element;
      while (behind && parse(getComputedStyle(behind).backgroundColor).a === 0)
        behind = behind.parentElement;
      if (!behind) continue;
      const a = luminance(parse(style.color)),
        b = luminance(parse(getComputedStyle(behind).backgroundColor)),
        ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < (size >= 24 ? 3 : 4.5)) faint.add(`${text.slice(0, 40)} ${ratio.toFixed(2)}`);
    }
    return [...faint];
  });
for (const theme of ["light", "dark"])
  test(`text is readable in the ${theme} theme`, async ({ page }) => {
    await open(page, "overview", { theme });
    for (const route of ["overview", "accounts", "transactions", "calendar", "insights", "categories", "forecast"]) {
      await page.goto(`/#/demo/${route}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await faintText(page), route).toEqual([]);
    }
  });

test("the entry dialog works with a keyboard when motion is reduced", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "transactions");
  const add = page.getByRole("button", { name: "Add transaction", exact: true });
  await add.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCount(1);
  await expect(dialog.locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(add).toBeFocused();
});

test("the current page, chosen accounts, chosen day and progress are announced", async ({ page }) => {
  await open(page, "insights");
  await expect(
    page.getByTestId("mobile-tabs").getByRole("link", { name: "Insights" }),
  ).toHaveAttribute("aria-current", "page");
  const account = page.getByRole("checkbox", { name: /NBB current account/ });
  await expect(account).not.toBeChecked();
  await account.focus();
  await page.keyboard.press("Space");
  await expect(account).toBeChecked();
  await expect(page.getByRole("progressbar").first()).toHaveAttribute("aria-valuenow", /^\d+$/);
  await page.goto("/#/demo/calendar");
  const day = page.getByTestId("calendar-grid").getByRole("button").nth(9);
  await day.click();
  await expect(day).toHaveAttribute("aria-pressed", "true");
});

test("Arabic pages are mirrored once", async ({ page }) => {
  await open(page, "transactions", { width: 1440, height: 900, language: "ar" });
  const row = page.getByTestId("transaction-row").first();
  const name = await box(row.locator(":scope > *").nth(0)),
    amount = await box(row.locator(":scope > *").nth(1)),
    buttons = await box(row.locator(":scope > *").nth(2));
  expect(name.x).toBeGreaterThan(amount.x);
  expect(amount.x).toBeGreaterThan(buttons.x);
  const sidebar = await box(page.getByLabel("Workspace navigation"));
  expect(sidebar.x).toBeGreaterThan(name.x);
  await page.goto("/#/demo/calendar");
  const previous = page.getByRole("button", { name: "الشهر السابق" }),
    next = page.getByRole("button", { name: "الشهر القادم" });
  expect((await box(previous)).x).toBeGreaterThan((await box(next)).x);
  await expect(previous).toHaveText("→");
  await expect(next).toHaveText("←");
});

test("the overview cards share one line on a desktop and wrap in pairs", async ({ page }) => {
  await open(page, "overview", { width: 1440, height: 900 });
  const tops = async () => {
    const rows = [];
    for (const name of ["TOTAL BALANCE", "MONEY IN", "MONEY OUT", "SAVINGS RATE"])
      rows.push(Math.round((await box(page.getByTestId("stats-grid").getByText(name))).y));
    return rows;
  };
  expect(new Set(await tops()).size).toBe(1);
  await page.setViewportSize({ width: 1211, height: 908 });
  await expect.poll(async () => new Set(await tops()).size).toBe(2);
  const [balance, income, spent, rate] = await tops();
  expect([balance, spent]).toEqual([income, rate]);
});
