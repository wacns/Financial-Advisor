import type { Page } from "@playwright/test";

/** Picks from a filter or setting that shows its value, such as "Report account: All accounts". */
export async function choose(page: Page, label: string, option: string) {
  await page.getByRole("button", { name: new RegExp(`^${label}[:,]`) }).click();
  await page.getByRole("menuitemradio", { name: option, exact: true }).click();
}
/** Presses one of the less common actions of the page. */
export async function pageAction(page: Page, name: string, menu = "More actions") {
  await page.getByRole("button", { name: menu, exact: true }).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}
