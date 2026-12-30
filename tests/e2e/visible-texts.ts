import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import type { Workspace } from "../../src/domain/types.ts";
import { watchErrors } from "./watch-errors.ts";

/** Every page of the workspace, by the last part of its address. */
export const routes = [
  ...["overview", "accounts", "shared-accounts", "transactions", "budgets", "goals", "bills"],
  ...["subscriptions", "installments", "contacts", "tags", "calendar", "debts", "projects"],
  ...["insights", "advanced-budgets", "salary", "forecast", "currency", "capture", "receipts"],
  ...["warranties", "categories", "templates", "data", "settings"],
];

/** Everything on the page that can be read or is read aloud: text, filled-in values, choices and spoken labels. */
export const readTexts = (page: Page) =>
  page.evaluate(() => [
    ...document.body.innerText.split("\n"),
    ...[...document.querySelectorAll("option")].map((option) => option.text),
    ...[...document.querySelectorAll("input, textarea")].flatMap((field) =>
      Reflect.get(field, "value").split("\n"),
    ),
    ...["aria-label", "placeholder", "title", "alt"].flatMap((name) =>
      [...document.body.querySelectorAll(`[${name}]`)].map((one) => one.getAttribute(name) ?? ""),
    ),
  ]);

/** Waits until the page has stopped changing, as pressing a button can load something first. */
export async function settle(page: Page) {
  let before = "";
  await expect
    .poll(
      async () => {
        const now = (await readTexts(page)).join("\n"),
          still = now === before;
        before = now;
        return still;
      },
      { intervals: [60] },
    )
    .toBe(true);
}

/** Starts the demo with the given workspace, without reaching any other site. */
export async function startWith(page: Page, state: Workspace) {
  await page.addInitScript((state) => {
    window.open = () => null;
    // The blank page between two visits has no storage.
    if (location.origin !== "null") localStorage.setItem("northline-bh-demo-v1", state);
  }, JSON.stringify(state));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (request) =>
    new URL(request.request().url()).hostname === "open.er-api.com"
      ? request.fulfill({ json: quotes, headers: { "access-control-allow-origin": "*" } })
      : request.abort(),
  );
}

/** Opens a page of the demo from the start, with the workspace as it was saved. */
export async function visit(page: Page, route: string) {
  await page.goto("about:blank");
  await page.goto(`/#/demo/${route}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

/** Everything that can be pressed, in a page, a sheet or a menu. */
const pressable = "button, [role=button], [role=menuitem], [role=menuitemradio]",
  inUse = ":not(:disabled):not([aria-disabled=true])";

/** What each button in use is called. */
const buttonNames = (scope: Locator) =>
  scope
    .locator(pressable)
    .and(scope.locator(inUse))
    .evaluateAll((all) => all.map((one) => one.getAttribute("aria-label") || one.textContent || ""));

/**
 * Collects the texts of one page: as it opens, with every choice made once, and after every button
 * is pressed, including the forms the buttons open and what the app says when they are submitted.
 * Fails when something cannot be drawn, as the message in its place would count as a good text.
 */
export async function everyText(page: Page, route: string, state: Workspace): Promise<Set<string>> {
  const found = new Set<string>(),
    errors = watchErrors(page);
  const read = async () => {
    for (const text of await readTexts(page)) if (text.trim()) found.add(text.trim());
  };
  const tried = new Set<string>();
  const tryChoices = async (scope: Locator) => {
    const lists = scope.locator("select:enabled:has(option)");
    for (let i = 0; i < (await lists.count()); i++) {
      const list = lists.nth(i),
        first = await list.inputValue(),
        choices = await list
          .locator("option")
          .evaluateAll((all) => all.map((one) => one.getAttribute("value") ?? "")),
        name = [await list.getAttribute("aria-label"), ...choices].join();
      if (tried.has(name)) continue;
      tried.add(name);
      for (const value of choices) {
        await list.selectOption(value);
        await read();
      }
      // Choosing may have replaced the list itself.
      if (i < (await lists.count())) await list.selectOption(first).catch(() => {});
    }
  };
  const main = page.locator("#app"),
    layers = page.locator('[aria-modal="true"]'),
    form = page.getByTestId("entry-dialog");
  /** The sheet or menu on top, or else the page. */
  const top = async () => ((await layers.count()) ? layers.last() : main);
  page.on("dialog", (one) => {
    found.add(one.message());
    void one.dismiss();
  });
  // Without fading, so that a sheet on its way out is not taken for one that is open.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startWith(page, state);
  await visit(page, route);
  await settle(page);
  await read();
  await tryChoices(main);
  // Each entry is the buttons to press, in order, after opening the page again.
  const paths: string[][] = [],
    seen = new Set<string>();
  const queue = async (before: string[]) => {
    for (const name of await buttonNames(await top())) {
      // The days of a calendar differ only in their numbers; one of them is enough.
      const kind = name.replace(/[\d٠-٩]+/g, "#");
      // The other language would leave no Arabic to read.
      if (!name || seen.has(kind) || /^\W*English\W*$/.test(name)) continue;
      seen.add(kind);
      paths.push([...before, name]);
    }
  };
  const press = async (name: string) => {
    const buttons = (await top()).locator(pressable).and(page.locator(inUse));
    await buttons
      .and(page.locator(`[aria-label=${JSON.stringify(name)}]`))
      .or(buttons.filter({ hasText: name }))
      .first()
      .click();
  };
  await visit(page, route);
  await queue([]);
  for (let next = paths.shift(); next; next = paths.shift()) {
    await visit(page, route);
    for (const name of next) {
      await press(name);
      await settle(page);
    }
    await read();
    if (await form.count()) {
      // Two or fewer optional fields are already on screen.
      const more = form.locator('[aria-expanded="false"]:not([aria-haspopup])');
      if (await more.count()) await more.click();
      await tryChoices(form);
      await read();
      await form.getByTestId("entry-save").click();
      // The form either says what is wrong or closes and leaves a message.
      await expect(form.getByRole("alert").or(page.getByRole("status")).first()).toBeVisible();
      await read();
    } else if (next.length < 4 && new URL(page.url()).hash === `#/demo/${route}`) {
      await tryChoices(await top());
      await queue(next);
    }
  }
  expect(errors).toEqual([]);
  return found;
}

const quotes = {
  result: "success",
  base_code: "BHD",
  time_last_update_unix: 1790000000,
  rates: { BHD: 1, USD: 2.65, EUR: 2.4, GBP: 2, SAR: 9.9, AED: 9.7, KWD: 0.8, OMR: 1, QAR: 9.6, INR: 220 },
};
