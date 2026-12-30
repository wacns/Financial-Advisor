import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import type { Settings, Workspace } from "../../src/domain/types.ts";
import { demoState } from "../../src/finance.ts";
import { DEMO_STORAGE_KEY } from "../../src/locale.ts";
import { choose } from "./menus.ts";

const saved = (page: Page): Promise<Settings> =>
  page.evaluate(
    (key) => JSON.parse(String(localStorage.getItem(key))).settings,
    DEMO_STORAGE_KEY,
  );
test.beforeEach(async ({ page }) => {
  const state = normalizeWorkspace(demoState());
  Object.assign(state.settings, { theme: "dark", base: "USD", cycleStartDay: 27, motion: false });
  await page.addInitScript(
    ([key, value]: readonly [string, Workspace]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
    },
    [DEMO_STORAGE_KEY, state] as const,
  );
  await page.goto("/#/demo/settings");
});

test("changing one setting leaves the ones saved with it as they are", async ({ page }) => {
  await choose(page, "Theme", "Light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect
    .poll(() => saved(page))
    .toMatchObject({ theme: "light", base: "USD", cycleStartDay: 27, motion: false, language: "en" });

  // The switch turns with the keyboard as well, as any switch does.
  const animations = page.getByRole("switch", { name: "Animations", exact: true });
  await expect(animations).toHaveAttribute("aria-checked", "false");
  await animations.press("Space");
  await expect(animations).toHaveAttribute("aria-checked", "true");
  await animations.press("Enter");
  await expect(animations).toHaveAttribute("aria-checked", "false");
  await animations.click();
  await expect(animations).toHaveAttribute("aria-checked", "true");
  await expect
    .poll(() => saved(page))
    .toMatchObject({ theme: "light", base: "USD", cycleStartDay: 27, motion: true });

  await choose(page, "Default account", "BBK savings");
  await choose(page, "Date format", "Year / month / day");
  await expect.poll(() => saved(page)).toMatchObject({ dateFormat: "ymd" });
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Default account: BBK savings", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Date format: Year / month / day", exact: true }),
  ).toBeVisible();
  await expect(animations).toHaveAttribute("aria-checked", "true");
});

test("the first day of the month is checked before it is saved", async ({ page }) => {
  await page.getByRole("button", { name: "First day of the month, Day 27", exact: true }).click();
  const form = page.getByTestId("entry-dialog"),
    day = form.getByLabel("Day (1–31)", { exact: true });
  await day.fill("32");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form).toContainText("Cycle day must be 1–31.");
  expect((await saved(page)).cycleStartDay).toBe(27);
  // Arabic digits are the same day.
  await day.fill("٥");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "First day of the month, Day 5", exact: true }),
  ).toBeVisible();
  expect(await saved(page)).toMatchObject({ cycleStartDay: 5, base: "USD", theme: "dark" });
});
