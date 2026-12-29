import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { Workspace } from "../../src/domain/types.ts";
import { demoState } from "../../src/finance.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import { must } from "../../src/guards.ts";

const user = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "sam@example.com",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: { provider: "google" },
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};
function token() {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: user.id, aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.test-signature`;
}
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** A signed-in workspace whose server takes as long as a phone on a weak connection. */
async function cloud(page: Page, delay: { read: number; write: number }) {
  const server = {
    workspace: normalizeWorkspace(demoState()),
    reads: 0,
    writes: 0,
    offline: false,
    delay,
  };
  await page.route("https://northline-test.supabase.co/**", async (route) => {
    const request = route.request(),
      { pathname } = new URL(request.url());
    if (server.offline) return route.abort("internetdisconnected");
    if (pathname.endsWith("/token"))
      return route.fulfill({
        json: { access_token: token(), refresh_token: "test-refresh", token_type: "bearer", expires_in: 3600, user },
      });
    if (pathname.endsWith("/authorize"))
      return route.fulfill({ contentType: "text/html", body: "<p>Mock consent</p>" });
    if (pathname.endsWith("/user")) return route.fulfill({ json: user });
    if (pathname.startsWith("/rest/v1/")) {
      if (request.method() === "POST") {
        // TS-ESCAPE: the app under test writes this record; the test stores its workspace as sent.
        const record: { data: Workspace } = request.postDataJSON();
        await wait(server.delay.write);
        server.workspace = record.data;
        server.writes++;
        return route.fulfill({ status: 201, json: {} });
      }
      server.reads++;
      // What the server held when it was asked, however long the answer takes.
      const data = structuredClone(server.workspace);
      await wait(server.delay.read);
      return route.fulfill({ json: { data } });
    }
    return route.fulfill({ json: { chatgpt: { signInConfigured: false } } });
  });
  await page.goto("/#/login");
  await page.getByRole("button", { name: "Continue with Google", exact: true }).click();
  await expect(page.getByText("Mock consent")).toBeVisible();
  await page.goto("/?code=mock-google-code");
  await expect(page).toHaveURL(/#\/app\/overview$/);
  await expect(page.getByTestId("balance")).toBeVisible();
  return server;
}

test("a change is kept when the page changes before it is saved", async ({ page }) => {
  const server = await cloud(page, { read: 300, write: 900 });
  const name = must(server.workspace.transactions[0], "transaction").name;
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await page.getByRole("button", { name: `Pin ${name}`, exact: true }).first().click();
  await page.getByRole("link", { name: "Accounts", exact: true }).click();
  await expect.poll(() => server.writes).toBe(1);
  await page.getByRole("button", { name: "Add account", exact: true }).first().click();
  await page.getByLabel("Account name", { exact: true }).fill("Holiday savings");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(() => server.writes).toBe(2);
  expect(server.workspace.accounts.map((a) => a.name)).toContain("Holiday savings");
  expect(server.workspace.transactions.filter((t) => t.pinned)).toHaveLength(1);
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
  for (const name of ["Transactions", "Budgets", "Accounts"])
    await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Renamed on the phone", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.body.dataset.loadedAgain)).toBeUndefined();
});

test("an answer that is older than a save does not undo it", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 });
  const name = must(server.workspace.transactions[0], "transaction").name;
  server.delay.read = 1200;
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await page.getByRole("button", { name: `Pin ${name}`, exact: true }).first().click();
  const unpin = page.getByRole("button", { name: `Unpin ${name}`, exact: true });
  await expect(unpin).toHaveCount(1);
  await page.waitForTimeout(1500);
  await expect(unpin).toHaveCount(1);
});

test("the pages stay open without a connection", async ({ page }) => {
  const server = await cloud(page, { read: 50, write: 50 });
  server.offline = true;
  await page.getByRole("link", { name: "Accounts", exact: true }).click();
  await expect(page.getByTestId("account-detail").first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/#\/app\/accounts$/);
});
