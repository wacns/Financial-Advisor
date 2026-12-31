import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { Workspace } from "../../src/domain/types.ts";
import { demoState } from "../../src/finance.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { must } from "../../src/guards.ts";

const person = (id: string, email: string) => ({
  id,
  email,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: { provider: "google" },
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
});
const sam = person("11111111-1111-4111-8111-111111111111", "sam@example.com"),
  laila = person("22222222-2222-4222-8222-222222222222", "laila@example.com");
function token(user: typeof sam) {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: user.id, aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.test-signature`;
}
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
async function signIn(page: Page) {
  await page.goto("/#/login");
  await page.getByRole("button", { name: "Continue with Google", exact: true }).click();
  await expect(page.getByText("Mock consent")).toBeVisible();
  await page.goto("/?code=mock-google-code");
  await expect(page).toHaveURL(/#\/app\/overview$/);
  await expect(page.getByTestId("balance")).toBeVisible();
}
/** A signed-in workspace whose server takes as long as a phone on a weak connection. */
async function cloud(page: Page, delay: { read: number; write: number }) {
  const server = {
    workspace: normalizeWorkspace(demoState()),
    /** The workspace of the other person. */
    laila: normalizeWorkspace(demoState()),
    /** Who signs in next. */
    user: sam,
    reads: 0,
    writes: 0,
    /** Every path that something was sent to. */
    sent: new Set<string>(),
    offline: false,
    /** Saves the next write, but its answer is lost on the way. */
    loseAnswer: false,
    delay,
  };
  await page.context().route("https://northline-test.supabase.co/**", async (route) => {
    const request = route.request(),
      { pathname, searchParams } = new URL(request.url()),
      asked = String(request.headers().authorization).includes(token(laila).split(".")[1] ?? "") ? laila : sam;
    if (request.method() !== "GET") server.sent.add(pathname);
    if (server.offline) return route.abort("internetdisconnected");
    if (pathname.endsWith("/token"))
      return route.fulfill({
        json: {
          access_token: token(server.user),
          refresh_token: "test-refresh",
          token_type: "bearer",
          expires_in: 3600,
          user: server.user,
        },
      });
    if (pathname.endsWith("/authorize"))
      return route.fulfill({ contentType: "text/html", body: "<p>Mock consent</p>" });
    if (pathname.endsWith("/user")) {
      const claims: unknown = JSON.parse(
        Buffer.from(String(request.headers().authorization).split(".")[1] ?? "", "base64url").toString() || "{}",
      );
      return route.fulfill({ json: JSON.stringify(claims).includes(laila.id) ? laila : sam });
    }
    if (pathname === "/rest/v1/northline_workspaces") {
      if (request.method() === "POST") {
        // TS-ESCAPE: the app under test writes this record; the test stores its workspace as sent.
        const record: { user_id: string; data: Workspace } = request.postDataJSON();
        await wait(server.delay.write);
        if (record.user_id === laila.id) server.laila = record.data;
        else server.workspace = record.data;
        server.writes++;
        if (server.loseAnswer) {
          server.loseAnswer = false;
          return route.abort("connectionreset");
        }
        return route.fulfill({ status: 201, json: {} });
      }
      server.reads++;
      // What the server held when it was asked, however long the answer takes.
      const data = structuredClone(
        searchParams.get("user_id") === `eq.${laila.id}` ? server.laila : server.workspace,
      );
      await wait(server.delay.read);
      return route.fulfill({ json: { data } });
    }
    return route.fulfill({ json: { chatgpt: { signInConfigured: false } } });
  });
  await signIn(page);
  return server;
}
const go = (page: Page, name: string) => page.getByRole("link", { name, exact: true }).click();
const row = (page: Page, name: string) => page.getByTestId("transaction-row").filter({ hasText: name });
async function add(page: Page, name: string, amount: string) {
  await page.getByRole("button", { name: "Add transaction", exact: true }).first().click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Amount (BHD)", { exact: true }).fill(amount);
  await form.getByLabel("Description", { exact: true }).fill(name);
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form).not.toBeVisible();
}
async function choose(page: Page, name: string, item: string) {
  await page.getByRole("button", { name: `More for ${name}`, exact: true }).first().click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}
const named = (workspace: Workspace, name: string) => workspace.transactions.filter((t) => t.name === name);
const balance = (workspace: Workspace) => must(workspace.accounts[0], "account").balance;

test("a change is kept when the page changes before it is saved", async ({ page }) => {
  const server = await cloud(page, { read: 300, write: 900 });
  const name = must(server.workspace.transactions[0], "transaction").name;
  await go(page, "Transactions");
  await choose(page, name, "Pin");
  await go(page, "Accounts");
  await expect.poll(() => server.writes).toBe(1);
  await page.getByRole("button", { name: "Add account", exact: true }).first().click();
  await page.getByLabel("Account name", { exact: true }).fill("Holiday savings");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(() => server.writes).toBe(2);
  expect(server.workspace.accounts.map((a) => a.name)).toContain("Holiday savings");
  expect(server.workspace.transactions.filter((t) => t.pinned)).toHaveLength(1);
});

test("quick saves are on screen at once, and each arrives once", async ({ page }) => {
  const server = await cloud(page, { read: 300, write: 900 }),
    before = balance(server.workspace);
  await go(page, "Transactions");
  for (const name of ["Karak", "Tea", "Bread"]) await add(page, name, "1.5");
  for (const name of ["Karak", "Tea", "Bread"]) await expect(row(page, name)).toHaveCount(1);
  // The form did not wait for the server.
  expect(server.writes).toBeLessThan(3);
  await expect.poll(() => named(server.workspace, "Bread").length).toBe(1);
  await page.waitForTimeout(1500);
  for (const name of ["Karak", "Tea", "Bread"]) expect(named(server.workspace, name)).toHaveLength(1);
  expect(balance(server.workspace)).toBe(before - 4.5);
});

test("moving between pages shows no loading screen, and brings in what another device saved", async ({ page }) => {
  const server = await cloud(page, { read: 300, write: 50 });
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.body.innerText.includes("Opening your FinancialAdvisor workspace"))
        document.body.dataset.loadedAgain = "yes";
    }).observe(document.body, { childList: true, subtree: true });
  });
  must(server.workspace.accounts[0], "account").name = "Renamed on the phone";
  for (const name of ["Transactions", "Budgets", "Accounts"]) await go(page, name);
  await expect(page.getByText("Renamed on the phone", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.body.dataset.loadedAgain)).toBeUndefined();
  expect(server.writes).toBe(0);
});

test("a workspace is never drawn with the records of the one before it", async ({ page }) => {
  const server = await cloud(page, { read: 300, write: 50 });
  must(server.workspace.accounts[0], "account").balance += 1000;
  // Notes every page that is drawn, also one that is there for a moment only.
  await page.evaluate(() => {
    const drawn = new Set<string>();
    new MutationObserver(() => {
      const space = location.hash.split("/")[1] ?? "",
        total = document.querySelector("[data-testid=balance]")?.textContent;
      if (total) drawn.add(`${space} ${total}`);
      if (space === "login") drawn.add(document.querySelector("nav") ? "login in a frame" : "login");
      document.body.dataset.drawn = JSON.stringify([...drawn]);
    }).observe(document.getElementById("root") ?? document.body, { childList: true, subtree: true, characterData: true });
  });
  const drawn = async () => {
      const list: unknown = JSON.parse((await page.locator("body").getAttribute("data-drawn")) ?? "[]");
      return list;
    },
    visit = (route: string) =>
      page.evaluate((next) => {
        location.hash = next;
      }, route),
    total = page.getByTestId("balance");
  await visit("/login");
  await expect(page.getByRole("button", { name: "Continue with Google", exact: true })).toBeVisible();
  expect(await drawn()).toEqual(["login"]);
  await visit("/app/overview");
  await expect(total).toBeVisible();
  const own = await total.textContent();
  expect(await drawn()).toEqual(["login", `app ${own}`]);
  await visit("/demo/overview");
  await expect(total).not.toHaveText(String(own));
  await expect(total).toBeVisible();
  expect(await drawn()).toEqual(["login", `app ${own}`, `demo ${await total.textContent()}`]);
});

test("a workspace that cannot be opened leads to the sign-in screen, and opens later", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 });
  server.offline = true;
  await page.reload();
  await expect(page).toHaveURL(/#\/login$/);
  await expect(page.getByText(/Unable to load your workspace/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google", exact: true })).toBeVisible();
  server.offline = false;
  await page.goto("/#/app/overview");
  await expect(page.getByTestId("balance")).toBeVisible();
});

test("coming back to the tab brings in what another device saved", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 });
  await go(page, "Accounts");
  await page.waitForTimeout(300);
  must(server.workspace.accounts[0], "account").name = "Renamed on the phone";
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByText("Renamed on the phone", { exact: true })).toBeVisible();
});

test("what another device saved is not overwritten", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 }),
    before = balance(server.workspace);
  await go(page, "Transactions");
  await page.waitForTimeout(300);
  const other = must(server.workspace.transactions[0], "transaction");
  server.workspace.transactions.unshift({ ...other, id: "from-phone", name: "From the phone", amount: 1 });
  must(server.workspace.accounts[0], "account").balance = before - 1;
  await add(page, "Karak", "1.5");
  await expect.poll(() => server.writes).toBe(1);
  expect(named(server.workspace, "From the phone")).toHaveLength(1);
  expect(named(server.workspace, "Karak")).toHaveLength(1);
  expect(balance(server.workspace)).toBe(before - 2.5);
  await expect(row(page, "From the phone")).toHaveCount(1);
});

test("an answer that is older than a save does not undo it", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 });
  const name = must(server.workspace.transactions[0], "transaction").name;
  server.delay.read = 1200;
  await go(page, "Transactions");
  await choose(page, name, "Pin");
  await page.waitForTimeout(3000);
  expect(server.workspace.transactions.filter((t) => t.pinned)).toHaveLength(1);
  await page.getByRole("button", { name: `More for ${name}`, exact: true }).first().click();
  await expect(page.getByRole("menuitem", { name: "Unpin", exact: true })).toBeVisible();
});

test("the pages stay open without a connection", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 });
  server.offline = true;
  await go(page, "Accounts");
  await expect(page.getByText("NBB current account", { exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/#\/app\/accounts$/);
});

test("a change made without a connection stays, says so, and is saved once it is back", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 }),
    before = balance(server.workspace);
  await go(page, "Transactions");
  await page.waitForTimeout(300);
  server.offline = true;
  await add(page, "Karak", "1.5");
  await expect(row(page, "Karak")).toHaveCount(1);
  await expect(page.getByText(/Not on the server yet/)).toBeVisible();
  // Nothing financial may be kept unencrypted, so the page asks before it is closed.
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("Karak");
  const asked = page.waitForEvent("dialog");
  void page.close({ runBeforeUnload: true });
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  server.offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => named(server.workspace, "Karak").length).toBe(1);
  await expect(page.getByText("All your changes are saved.")).toBeVisible();
  expect(balance(server.workspace)).toBe(before - 1.5);
});

test("a change whose answer was lost is not saved twice", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 }),
    before = balance(server.workspace);
  await go(page, "Transactions");
  await page.waitForTimeout(300);
  server.loseAnswer = true;
  await add(page, "Karak", "1.5");
  await expect(page.getByText("All your changes are saved.")).toBeVisible();
  expect(server.writes).toBe(1);
  expect(named(server.workspace, "Karak")).toHaveLength(1);
  expect(balance(server.workspace)).toBe(before - 1.5);
  await expect(row(page, "Karak")).toHaveCount(1);
});

test("signing out with unsaved changes says what would be lost", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 });
  await go(page, "Transactions");
  await page.waitForTimeout(300);
  server.offline = true;
  await add(page, "Karak", "1.5");
  // By keyboard, as the notice at the bottom can lie over the button.
  const out = page.getByRole("button", { name: "Sign out of workspace", exact: true });
  await out.press("Enter");
  await expect(page.getByText(/Signing out now loses what is not saved yet: Karak/)).toBeVisible();
  await expect(page).toHaveURL(/#\/app\/transactions$/);
  server.offline = false;
  await out.press("Enter");
  await expect(page).toHaveURL(/#\/login$/);
  expect(named(server.workspace, "Karak")).toHaveLength(1);
});

test("someone else who signs in elsewhere in the browser gets their own workspace", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 });
  await go(page, "Accounts");
  must(server.laila.accounts[0], "account").name = "Another person's account";
  server.user = laila;
  const second = await page.context().newPage();
  await signIn(second);
  await expect(page.getByText("Another person's account", { exact: true })).toBeVisible();
  await expect(page.getByText(laila.email)).toBeVisible();
  await go(page, "Transactions");
  await add(page, "Karak", "1.5");
  await expect.poll(() => named(server.laila, "Karak").length).toBe(1);
  expect(named(server.workspace, "Karak")).toHaveLength(0);
});

test("starting fresh takes nothing unseen, and nothing later when there is no connection", async ({ page }) => {
  const server = await cloud(page, { read: 100, write: 100 });
  await page.goto("/#/app/settings");
  const sheet = page.getByTestId("start-fresh"),
    question = page.getByTestId("confirm-sheet"),
    start = sheet.getByRole("button", { name: "New start", exact: true }),
    remove = question.getByRole("button", { name: "Remove history", exact: true }),
    undo = page.getByRole("button", { name: "Undo", exact: true });
  await page.getByRole("button", { name: /^Start fresh/ }).click();
  await expect(sheet).toContainText("It applies on all your devices. Shared accounts stay as they are.");
  await start.click();
  server.offline = true;
  await remove.click();
  await expect(question.getByRole("alert")).toContainText("There is no connection, so nothing was changed.");
  expect(server.writes).toBe(0);

  // Another device spent something in the meantime. It is shown before it can go.
  server.offline = false;
  const { transactions } = server.workspace,
    account = must(server.workspace.accounts[0], "account"),
    count = (after: string) => sheet.getByText(new RegExp(`^${after} → 0$`));
  server.workspace.transactions = [
    { ...must(transactions.find((t) => t.type === "expense"), "expense"), id: "elsewhere", name: "Elsewhere", amount: 5, accountId: account.id },
    ...transactions,
  ];
  account.balance -= 5;
  const { balance } = account;
  await remove.click();
  await expect(question).toHaveCount(0);
  await expect(sheet.getByRole("alert")).toContainText("Your records changed on another device.");
  await expect(count(String(transactions.length + 1))).toBeVisible();
  expect(server.workspace.transactions).toHaveLength(transactions.length + 1);
  expect(server.writes).toBe(0);
  await start.click();
  await remove.click();
  await expect(sheet).toHaveCount(0);
  expect(server.workspace.transactions).toHaveLength(0);
  expect(must(server.workspace.accounts[0], "account").balance).toBe(balance);

  // Undo needs the connection as well, and can be pressed again.
  server.offline = true;
  await undo.click();
  await expect(page.getByText("There is no connection, so nothing was changed.")).toBeVisible();
  server.offline = false;
  await undo.click();
  await expect(page.getByText("Restored.", { exact: true })).toBeVisible();
  expect(server.workspace.transactions).toHaveLength(transactions.length + 1);
  expect(named(server.workspace, "Elsewhere")).toHaveLength(1);
});

test("an undo of clearing everything is waited for when signing out, and named when it takes long", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 }),
    { transactions, accounts } = server.workspace;
  await page.goto("/#/app/settings");
  await page.getByRole("button", { name: /^Start fresh/ }).click();
  const sheet = page.getByTestId("start-fresh");
  await sheet.getByRole("radio", { name: "Clear all", exact: true }).click();
  server.sent.clear();
  await sheet.getByRole("button", { name: "Clear all", exact: true }).click();
  await page.getByTestId("confirm-sheet").getByRole("button", { name: "Clear everything", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  expect([server.workspace.transactions.length, server.workspace.accounts.length]).toEqual([0, 0]);
  // Shared accounts are in tables of their own, and nothing was asked of those.
  expect([...server.sent]).toEqual(["/rest/v1/northline_workspaces"]);

  server.delay.read = 9000;
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("Bringing your records back…")).toBeVisible();
  const out = page.getByRole("button", { name: "Sign out of workspace", exact: true });
  await out.press("Enter");
  await expect(page.getByText("Signing out now loses what is not saved yet: Undo")).toBeVisible({ timeout: 8000 });
  await expect(page).toHaveURL(/#\/app\/settings$/);
  await expect(page.getByText("Restored.")).toBeVisible({ timeout: 10_000 });
  server.delay.read = 50;
  await out.press("Enter");
  await expect(page).toHaveURL(/#\/login$/);
  expect(server.workspace.transactions).toHaveLength(transactions.length);
  expect(server.workspace.accounts).toHaveLength(accounts.length);
});

for (const alsoWaits of [false, true])
  test(`a delete that is undone without a connection keeps what another device saved${alsoWaits ? ", with another change waiting" : ""}`, async ({ page }) => {
    const server = await cloud(page, { read: 50, write: 50 });
    await go(page, "Transactions");
    await add(page, "Karak", "1.5");
    await expect.poll(() => server.writes).toBe(1);
    await expect(page.getByText("Transaction saved.")).toHaveCount(0, { timeout: 15_000 });
    const before = balance(server.workspace);
    server.offline = true;
    if (alsoWaits) await add(page, "Bread", "0.5");
    await choose(page, "Karak", "Delete");
    await expect(row(page, "Karak")).toHaveCount(0);
    const waits = page.getByText(/Not on the server yet/);
    await expect(waits).toBeVisible();
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(row(page, "Karak")).toHaveCount(1);
    // The delete never left, so only the other change still waits.
    if (alsoWaits) await expect(waits).toBeVisible();
    else {
      await expect(page.getByRole("status")).toHaveText("Restored.");
      await expect(waits).toHaveCount(0);
    }
    // Meanwhile another device gives it another name.
    must(named(server.workspace, "Karak")[0], "Karak").name = "Karak and cake";
    server.offline = false;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(row(page, "Karak and cake")).toHaveCount(1);
    if (alsoWaits) await expect(page.getByText("All your changes are saved.")).toBeVisible();
    await expect(waits).toHaveCount(0);
    expect(server.writes).toBe(alsoWaits ? 2 : 1);
    expect(named(server.workspace, "Karak and cake")).toHaveLength(1);
    expect(named(server.workspace, "Bread")).toHaveLength(alsoWaits ? 1 : 0);
    expect(balance(server.workspace)).toBe(before - (alsoWaits ? 0.5 : 0));
    await page.reload();
    await expect(row(page, "Karak and cake")).toHaveCount(1);
  });

test("what an undo leaves no room for is still told after it", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 });
  server.workspace.tags = [{ id: "trip", name: "Trip", color: "#23566d" }];
  await page.goto("/#/app/tags");
  await expect(page.getByText("Trip", { exact: true })).toBeVisible();
  await go(page, "Settings");
  await page.getByRole("button", { name: /^Start fresh/ }).click();
  const sheet = page.getByTestId("start-fresh");
  await sheet.getByRole("radio", { name: "Clear all", exact: true }).click();
  await sheet.getByRole("button", { name: "Clear all", exact: true }).click();
  await page.getByTestId("confirm-sheet").getByRole("button", { name: "Clear everything", exact: true }).click();
  await expect(sheet).toHaveCount(0);

  server.delay.write = 6000;
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await page.goto("/#/app/tags");
  await page.getByRole("button", { name: "New tag", exact: true }).first().click();
  await page.getByLabel("Tag name", { exact: true }).fill("Trip");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const told = page.getByText(/so this was not saved: Trip/);
  await expect(told).toBeVisible({ timeout: 10_000 });
  await expect(told).toContainText("Restored.");
  expect(server.workspace.tags).toHaveLength(1);
});
