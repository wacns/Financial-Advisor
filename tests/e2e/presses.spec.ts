// Presses that come too soon, too often or from a keyboard, and messages that have to be seen.
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { must } from "../../src/guards.ts";

const openPage = async (page: Page, name: string) => {
  await page.goto(`/#/demo/${name}`);
  await expect(page.locator("#main")).toBeVisible();
};
/** Presses the same place a few times, as an impatient person does. A mouse counts quick presses. */
const pressAgain = async (page: Page, target: Locator, times: number, gap: number) => {
  const box = must(await target.boundingBox(), "box"),
    [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  for (let i = 0; i < times; i++) {
    if (i) await page.waitForTimeout(gap);
    const clickCount = gap < 500 ? i + 1 : 1;
    await page.mouse.move(x, y);
    await page.mouse.down({ clickCount });
    await page.mouse.up({ clickCount });
  }
};
const rows = (page: Page) => page.getByTestId("transaction-row");

test.describe("on a tablet", () => {
  test.use({ viewport: { width: 820, height: 1180 } });
  test("impatient presses on Delete remove one record", async ({ page }) => {
    await openPage(page, "budgets");
    const budgets = page.getByTestId("wide-budget");
    await expect(budgets.first()).toBeVisible();
    const before = await budgets.count();
    await budgets.last().click();
    const remove = page.getByRole("button", { name: "Delete budget", exact: true });
    await expect(remove).toBeEnabled();
    // Too far apart for a double click.
    await pressAgain(page, remove, 3, 560);
    await page.waitForTimeout(400);
    await expect(budgets).toHaveCount(before - 1);
  });
});

test("a double press on what opens a sheet or a menu leaves it open", async ({ page }) => {
  await openPage(page, "transactions");
  const sheet = page.getByTestId("entry-dialog");
  for (const gap of [80, 450]) {
    await pressAgain(page, page.getByRole("button", { name: "Add transaction" }).first(), 2, gap);
    await page.waitForTimeout(350);
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  }
  await pressAgain(page, page.getByRole("button", { name: /^More for/ }).first(), 2, 150);
  await page.waitForTimeout(350);
  await expect(page.getByRole("menu")).toBeVisible();
  // The second press on an item is not for the row behind the menu.
  await pressAgain(page, page.getByRole("menuitem", { name: "Pin", exact: true }), 2, 150);
  await page.waitForTimeout(400);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("presses count again soon after a menu or a sheet was left", async ({ page }) => {
  await openPage(page, "transactions");
  const back = page.getByRole("button", { name: "Previous month" }),
    month = page.getByLabel("Selected month"),
    now = await month.inputValue();
  await page.getByRole("button", { name: /^More for/ }).first().click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.waitForTimeout(600);
  // The first of them closes the menu. A double press beside it does no more than that.
  await pressAgain(page, back, 8, 250);
  await expect(page.getByRole("menu")).toHaveCount(0);
  const [year = 0, number = 0] = now.split("-").map(Number),
    [y = 0, m = 0] = (await month.inputValue()).split("-").map(Number),
    steps = (year - y) * 12 + number - m;
  expect(steps).toBeGreaterThanOrEqual(4);
  expect(steps).toBeLessThanOrEqual(6);
});

test.describe("with a finger", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("a double tap on Close stays with the sheet, also after a menu in it was left", async ({ page }) => {
    await openPage(page, "insights");
    await page.getByRole("button", { name: "Custom report", exact: true }).first().tap();
    const sheet = page.getByRole("dialog").first(),
      close = sheet.getByRole("button", { name: "Close", exact: true });
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(700);
    await sheet.getByRole("button", { name: /^Report period/ }).tap();
    await expect(page.getByRole("menu")).toBeVisible();
    await page.waitForTimeout(700);
    await page.touchscreen.tap(8, 8);
    await expect(page.getByRole("menu")).toHaveCount(0);
    await page.waitForTimeout(700);
    // The top of Close, which has the button of the page right behind it.
    const box = must(await close.boundingBox(), "box"),
      [x, y] = [box.x + box.width / 2, box.y + 10];
    // Far enough apart for some browsers to count two taps, which needs an exact time between them.
    await page.evaluate(
      async ({ x, y }) => {
        const tap = () =>
          document.elementFromPoint(x, y)?.dispatchEvent(
            new PointerEvent("click", {
              ...{ bubbles: true, cancelable: true, composed: true, detail: 1 },
              ...{ clientX: x, clientY: y, pointerType: "touch" },
            }),
          );
        tap();
        await new Promise((done) => setTimeout(done, 440));
        tap();
      },
      { x, y },
    );
    await page.waitForTimeout(500);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("menu")).toHaveCount(0);
  });
});

test("a delete is undone with the keyboard alone", async ({ page }) => {
  await openPage(page, "transactions");
  const before = await rows(page).first().textContent();
  await page.getByRole("button", { name: /^More for/ }).first().focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("menuitem", { name: "Delete", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await expect(undo).toBeVisible();
  expect(await rows(page).first().textContent()).not.toBe(before);
  await page.keyboard.press("Tab");
  await expect(undo).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(rows(page).first()).toHaveText(before ?? "");
  // The next Tab goes on from the page, and not from its very beginning.
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
});

test("a refusal without a field of its own is in view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await openPage(page, "transactions");
  await page.getByRole("button", { name: "Add transaction" }).first().click();
  const sheet = page.getByTestId("entry-dialog");
  await sheet.getByRole("button", { name: "More details" }).click();
  await sheet.getByLabel("Amount (BHD)").fill("5");
  await sheet.getByLabel("Note (optional)").fill("a".repeat(1001));
  await page.getByTestId("entry-save").click();
  await expect(sheet.getByText("Use at most 1000 characters.")).toBeInViewport();
  await expect(sheet.getByLabel("Note (optional)")).toBeFocused();
});
