import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { demoState } from "../../src/finance.ts";
import { cycleRange } from "../../src/domain/cycles.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { must } from "../../src/guards.ts";
import { choose } from "./menus.ts";
import { watchErrors } from "./watch-errors.ts";

/** Opens a demo page with the given settings, optionally with a longer first account balance. */
async function open(
  page: Page,
  route: string,
  {
    width = 390,
    height = 844,
    balance,
    change,
    ...settings
  }: {
    width?: number;
    height?: number;
    balance?: number;
    /** Any other change to the demo workspace before the page opens. */
    change?: (state: Workspace) => void;
    language?: string;
    theme?: string;
  } = {},
) {
  const state = normalizeWorkspace(demoState());
  Object.assign(state.settings, settings);
  if (balance) must(state.accounts[0], "demo account").balance = balance;
  change?.(state);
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
  test(`every transaction action is reachable at ${width}px`, async ({ page }) => {
    await open(page, "transactions", { width });
    const row = page.getByTestId("transaction-row").first(),
      edge = await box(page.getByTestId("transaction-list").first()),
      more = row.getByRole("button", { name: /^More for / });
    for (const target of [row.getByRole("button", { name: /^Edit, / }), more]) {
      const button = await box(target);
      expect(button.x).toBeGreaterThanOrEqual(edge.x - 1);
      expect(button.x + button.width).toBeLessThanOrEqual(edge.x + edge.width + 1);
      expect(button.height).toBeGreaterThanOrEqual(44);
    }
    await more.click();
    for (const name of ["Edit", "Pin", "Copy", "Save as template", "Delete"]) {
      const choice = page.getByRole("menuitem", { name, exact: true });
      await expect(choice).toBeInViewport({ ratio: 1 });
      // The menu grows a little as it opens.
      await expect.poll(async () => (await box(choice)).height).toBeGreaterThanOrEqual(44);
    }
  });

for (const width of [320, 390])
  test(`cycle budget amounts stay inside their card at ${width}px`, async ({ page }) => {
    await open(page, "advanced-budgets", {
      width,
      change(state) {
        const key = "2026-12",
          entry = { include: [], exclude: [], categoryMode: "selected" as const };
        state.cycleBudgets = [
          {
            ...entry,
            ...cycleRange({ settings: { cycleStartDay: 1 } }, key),
            id: "cycle",
            name: "December plan",
            key,
            currency: "BHD",
            day: 1,
            limit: 12345.678,
            weeks: [0, 0, 0, 0],
            children: [
              {
                ...entry,
                id: "personal",
                name: "Someone with a long name",
                limit: 9876.543,
                cardLimit: 4321.234,
                weeks: [0, 0, 0, 0],
                include: ["Shopping"],
                categoryMode: "selected" as const,
              },
            ],
          },
        ];
      },
    });
    const person = page.getByTestId("sub-budget").filter({ hasText: "Someone with a long name" });
    await expect(person).toBeVisible();
    // The total at the top, then what one person has left in cash and on the card.
    for (const card of [page.getByTestId("cycle-left"), person]) {
      const { texts, box } = await card.evaluate((element) => {
        const { left, right } = element.getBoundingClientRect(),
          texts = [...element.querySelectorAll("*")]
            .filter((one) => !one.childElementCount && one.textContent)
            .map((one) => one.getBoundingClientRect());
        return {
          texts: {
            left: Math.min(...texts.map((one) => one.left)),
            right: Math.max(...texts.map((one) => one.right)),
          },
          box: { left, right },
        };
      });
      expect(texts.left).toBeGreaterThan(box.left);
      expect(texts.right).toBeLessThan(box.right);
    }
    expect(await splitAmounts(page)).toEqual([]);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

/** Filters too narrow for the choice they show. */
const cutChoices = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("select")].flatMap((select) => {
      if (!(select instanceof HTMLSelectElement)) return [];
      const alone = document.createElement("select"),
        shown = select.selectedOptions[0]?.text ?? "";
      alone.style.cssText = select.style.cssText;
      alone.style.width = "max-content";
      alone.style.position = "absolute";
      alone.append(new Option(shown));
      document.body.append(alone);
      const needed = alone.offsetWidth;
      alone.remove();
      return needed > select.offsetWidth ? [`${shown}: ${select.offsetWidth} of ${needed}`] : [];
    }),
  );

for (const width of [320, 360, 390])
  test(`filters stay readable at ${width}px`, async ({ page }) => {
    await open(page, "subscriptions", { width });
    // These show a search only once there are many names, so an empty page has nothing to cut off.
    for (const route of ["subscriptions", "installments", "contacts"]) {
      await page.goto(`/#/demo/${route}`);
      await expect(page.locator("#app h1").first()).toBeVisible();
      expect(await overflow(page), route).toBeLessThanOrEqual(0);
    }
    for (const route of ["currency", "insights"]) {
      await page.goto(`/#/demo/${route}`);
      if (route === "insights") {
        await page.getByRole("button", { name: "Custom report", exact: true }).click();
        await choose(page, "Report period", "Custom dates");
      }
      const fields = page
        .locator(route === "insights" ? "[data-testid=custom-report]" : "#app")
        .locator("input:not([type=checkbox]), select");
      await expect(fields.first()).toBeVisible();
      for (const field of await fields.all())
        expect((await box(field)).width, route).toBeGreaterThanOrEqual(130);
      expect(await cutChoices(page), route).toEqual([]);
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
    const errors = watchErrors(page);
    await open(page, "overview", { theme });
    for (const route of ["overview", "accounts", "transactions", "calendar", "insights", "categories", "forecast"]) {
      await page.goto(`/#/demo/${route}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await faintText(page), route).toEqual([]);
    }
    expect(errors).toEqual([]);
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
  await expect(page.getByRole("progressbar").first()).toHaveAttribute("aria-valuenow", /^\d+$/);
  await page.getByRole("button", { name: "Custom report", exact: true }).click();
  const account = page.getByRole("checkbox", { name: /NBB current account/ });
  await expect(account).not.toBeChecked();
  await account.focus();
  await page.keyboard.press("Space");
  await expect(account).toBeChecked();
  // Holding the key down repeats it, which must not flip the choice back and forth.
  await page.keyboard.down("Space");
  await page.keyboard.down("Space");
  await page.keyboard.up("Space");
  await expect(account).not.toBeChecked();
  await page.goto("/#/demo/calendar");
  const day = page.getByTestId("calendar-grid").getByRole("button").nth(9);
  await day.click();
  await expect(day).toHaveAttribute("aria-pressed", "true");
});

test("Arabic pages are mirrored once", async ({ page }) => {
  await open(page, "transactions", { width: 1440, height: 900, language: "ar" });
  const row = page.getByTestId("transaction-row").first();
  const name = await box(row.getByText("Alosra supermarket")),
    amount = await box(row.getByTestId("transaction-amount")),
    more = await box(row.getByRole("button", { name: /^المزيد/ }));
  expect(name.x).toBeGreaterThan(amount.x);
  expect(amount.x).toBeGreaterThan(more.x);
  const sidebar = await box(page.getByLabel("التنقل في مساحة العمل"));
  expect(sidebar.x).toBeGreaterThan(name.x);
  await page.goto("/#/demo/calendar");
  const previous = page.getByRole("button", { name: "الشهر السابق" }),
    next = page.getByRole("button", { name: "الشهر القادم" });
  expect((await box(previous)).x).toBeGreaterThan((await box(next)).x);
});

/** Where each piece of text is drawn, from left to right. */
const drawnAt = (target: ReturnType<Page["locator"]>, pieces: string[]) =>
  target.evaluate((element, wanted) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT),
      nodes: Text[] = [];
    while (walker.nextNode())
      if (walker.currentNode instanceof Text) nodes.push(walker.currentNode);
    return wanted.map((piece) => {
      const node = nodes.find((one) => one.data.includes(piece)),
        start = node?.data.indexOf(piece) ?? 0;
      if (!node) return { x: NaN, forward: false };
      const x = (at: number) => {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + 1);
        return range.getBoundingClientRect().x;
      };
      return { x: x(start), forward: x(start) < x(start + piece.length - 1) };
    });
  }, pieces);

test("Arabic text puts where something starts to the right of where it ends", async ({ page }) => {
  await open(page, "transactions", {
    width: 1440,
    height: 900,
    language: "ar",
    change(state) {
      const [from, to] = state.accounts,
        transfer = must(state.transactions[0], "demo transaction");
      transfer.type = "transfer";
      transfer.name = "Moved to savings";
      transfer.accountId = must(from, "first account").id;
      transfer.toAccountId = must(to, "second account").id;
    },
  });
  const [source, target] = await drawnAt(
    page.getByTestId("transaction-row").filter({ hasText: "Moved to savings" }),
    ["NBB current account", "BBK savings"],
  );
  expect(must(source, "source").x).toBeGreaterThan(must(target, "target").x);

  await page.goto("/#/demo/insights");
  await page.getByRole("button", { name: "تقرير مخصص", exact: true }).click();
  const range = page.getByTestId("report-range");
  await expect(range).toBeVisible();
  // Each date is a day, a month and a year, such as ١ ديسمبر ٢٠٢٦.
  const dates = (await range.innerText()).match(/[٠-٩]{1,2} \p{L}+ [٠-٩]{4}/gu) ?? [];
  expect(dates).toHaveLength(2);
  const [first, last] = await drawnAt(range, dates);
  // Read from the right as well: the day comes before the year.
  expect(must(first, "first date").forward).toBe(false);
  expect(must(last, "last date").forward).toBe(false);
  expect(must(first, "first date").x).toBeGreaterThan(must(last, "last date").x);
});


for (const [language, names] of [
  ["en", ["Money in", "Money out"]],
  ["ar", ["الداخل", "الخارج"]],
] as const)
  test(`what came in and went out share one line in ${language}`, async ({ page }) => {
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ] as const) {
      await open(page, "overview", { width, height, language });
      const [came, went] = await Promise.all(
        names.map((name) => box(page.getByTestId("stats-grid").getByText(name, { exact: true }))),
      );
      expect(must(came, names[0]).y).toBe(must(went, names[1]).y);
      if (language === "ar") expect(must(came, names[0]).x).toBeGreaterThan(must(went, names[1]).x);
      else expect(must(came, names[0]).x).toBeLessThan(must(went, names[1]).x);
    }
  });
