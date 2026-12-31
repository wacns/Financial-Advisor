import { test, expect } from "@playwright/test";
import { demoState } from "../../src/finance.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";
import type { Page } from "@playwright/test";
import type { Workspace } from "../../src/domain/types.ts";
import { must } from "../../src/guards.ts";
import { pageAction } from "./menus.ts";
import { watchErrors } from "./watch-errors.ts";
async function seedDemo(page: Page, input = demoState()) {
  const state = normalizeWorkspace(input);
  await page.addInitScript((value: Workspace) => {
    if (!localStorage.getItem("northline-bh-demo-v1"))
      localStorage.setItem("northline-bh-demo-v1", JSON.stringify(value));
  }, state);
}
const modal = (p: Page) => p.getByTestId("entry-dialog");
/** The fields that are seldom needed wait behind this button. */
const moreDetails = (p: Page) =>
  modal(p).getByRole("button", { name: "More details", exact: true }).click();
test("captured foreign-currency amounts follow the reviewed account currency", async ({
  page: p,
}) => {
  const input = demoState();
  must(input.accounts, "demo accounts").push({
    id: "capture-usd",
    name: "Dollar cash",
    type: "Cash",
    currency: "USD",
    balance: 10,
  });
  await seedDemo(p, input);
  await p.goto("/#/demo/capture");
  await p
    .getByLabel("What did you pay or receive?")
    .fill("Paid USD 1.001 at Cafe on 2026-10-19");
  await p.getByRole("button", { name: "Prepare drafts", exact: true }).click();
  await p.getByRole("button", { name: /^Review entry 1,/ }).click();
  await expect(p.getByLabel("Account", { exact: true })).toHaveValue(
    "capture-usd",
  );
  await expect(p.getByLabel("Amount (USD)", { exact: true })).toHaveValue(
    "1.001",
  );
  await p.getByLabel("Account", { exact: true }).selectOption("current");
  await expect(p.getByLabel("Amount (BHD)", { exact: true })).toHaveValue(
    "1.001",
  );
  await modal(p).getByRole("button", { name: "Cancel", exact: true }).click();
  await p.reload();
  // TS-ESCAPE: the demo workspace the app saved; the assertion below reads it as stored.
  const unchanged: Workspace = await p.evaluate(() =>
    JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))),
  );
  expect(unchanged.accounts.find((a) => a.id === "capture-usd")?.balance).toBe(
    10,
  );
});
test("text capture requires review, preserves precision and blocks duplicate saves", async ({
  page: p,
}) => {
  await seedDemo(p);
  const errors = watchErrors(p);
  await p.goto("/#/demo/capture");
  await p
    .getByLabel("What did you pay or receive?")
    .fill(
      "Paid BHD 1.001 at Capture Cafe on 2026-10-19. Available balance BHD 700",
    );
  const before = await p.evaluate(() =>
    JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))),
  );
  await p.getByRole("button", { name: "Prepare drafts", exact: true }).click();
  await expect(p.getByTestId("capture-draft")).toContainText("BHD 1.001");
  expect(
    await p.evaluate(() =>
      JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))),
    ),
  ).toEqual(before);
  await p.getByRole("button", { name: /^Review entry 1,/ }).click();
  await expect(p.getByLabel("Amount (BHD)", { exact: true })).toHaveValue(
    "1.001",
  );
  await save(p);
  const after = await p.evaluate(() =>
    JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))),
  );
  expect(after.transactions.length).toBe(before.transactions.length + 1);
  await p.getByRole("button", { name: /^Review entry 1,/ }).click();
  await modal(p).getByRole("button", { name: "Save", exact: true }).click();
  await expect(modal(p)).toContainText("already recorded");
  expect(
    await p.evaluate(() =>
      JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))),
    ),
  ).toEqual(after);
  await modal(p).getByRole("button", { name: "Cancel", exact: true }).click();
  await p.getByLabel("Ask the money assistant").fill("How much did I spend?");
  await p.getByRole("button", { name: "Ask assistant", exact: true }).click();
  await expect(p.getByText(/You recorded .* in expenses/)).toBeVisible();
  expect(errors).toEqual([]);
});
test("quick notes become entries, and one without a matching account says so in its row", async ({
  page: p,
}) => {
  await seedDemo(p);
  await p.goto("/#/demo/capture");
  await p
    .getByLabel("What did you pay or receive?")
    .fill("Coffee 1.200, taxi 3\nReceived EUR 3.500 from Employer");
  await p.getByRole("button", { name: "Prepare drafts", exact: true }).click();
  const rows = p.getByTestId("capture-draft");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText("BHD 3.000");
  await p.getByRole("button", { name: /^Review entry 3,/ }).click();
  await expect(rows.nth(2).getByRole("alert")).toHaveText(
    "Add a EUR account before reviewing this entry.",
  );
  await p.getByRole("button", { name: /^Review entry 1,/ }).click();
  await expect(p.getByLabel("Amount (BHD)", { exact: true })).toHaveValue("1.2");
  await expect(rows.nth(2).getByRole("alert")).toHaveCount(0);
});
test("exchange quote preview leaves saved rates untouched until explicit apply", async ({
  page: p,
}) => {
  await seedDemo(p);
  await p.route("https://open.er-api.com/**", (route) =>
    route.fulfill({
      json: {
        result: "success",
        base_code: "BHD",
        time_last_update_unix: Math.floor(Date.now() / 1000),
        rates: {
          BHD: 1,
          USD: 2.66,
          EUR: 2.3,
          GBP: 2,
          SAR: 9.97,
          AED: 9.77,
          KWD: 0.82,
          OMR: 1.02,
          QAR: 9.7,
          INR: 230,
        },
      },
    }),
  );
  await p.goto("/#/demo/currency");
  const before = await p.evaluate(() =>
    JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))),
  );
  await p
    .getByRole("button", { name: "Update rates", exact: true })
    .click();
  const review = p.getByTestId("rate-review");
  await expect(review).toContainText("Review exchange quotes");
  expect(
    await p.evaluate(() =>
      JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))),
    ),
  ).toEqual(before);
  await p
    .getByRole("button", { name: "Apply reviewed rates", exact: true })
    .click();
  await expect(review).toBeHidden();
  const after = await p.evaluate(() =>
    JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))),
  );
  expect(after.settings.rateHistory).toHaveLength(1);
  expect(after.accounts).toEqual(before.accounts);
  expect(after.transactions).toEqual(before.transactions);
});
async function save(p: Page) {
  await modal(p).getByRole("button", { name: "Save", exact: true }).click();
  await expect(modal(p)).toBeHidden();
}
test("contacts, custom tags, transaction pinning and search survive a reload", async ({
  page: p,
}) => {
  const errors = watchErrors(p);
  await p.goto("/#/demo/contacts");
  await p
    .getByRole("button", { name: "New payee or payer", exact: true })
    .first()
    .click();
  await p.getByLabel("Contact name", { exact: true }).fill("Blue Pearl Market");
  await save(p);
  await p.goto("/#/demo/tags");
  await p.getByRole("button", { name: "New tag", exact: true }).first().click();
  await p.getByLabel("Tag name", { exact: true }).fill("Trip 2026");
  await save(p);
  await p.goto("/#/demo/transactions");
  await p.getByRole("button", { name: "Add transaction", exact: true }).click();
  await p.getByLabel("Description", { exact: true }).fill("Travel groceries");
  await p.getByLabel("Amount (BHD)", { exact: true }).fill("1.001");
  await moreDetails(p);
  await p
    .getByLabel("Payee / payer (optional)")
    .selectOption({ label: "Blue Pearl Market" });
  await p.getByLabel("Tags (separated by commas, optional)").fill("Trip 2026");
  await p.getByLabel("Location (optional)").fill("Manama");
  await save(p);
  await p.getByLabel("Search transactions").fill("Pearl Manama");
  await expect(p.getByTestId("transaction-row")).toHaveCount(1);
  await pageAction(p, "Pin", "More for Travel groceries");
  await expect(
    p.getByRole("heading", { name: "Pinned", exact: true }),
  ).toBeVisible();
  await p.reload();
  await p.getByLabel("Search transactions").fill("Travel groceries");
  await p.getByRole("button", { name: "More for Travel groceries", exact: true }).click();
  await expect(p.getByRole("menuitem", { name: "Unpin", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
test("payees and tags show how much they are used, and lead to their transactions", async ({
  page: p,
}) => {
  const input = normalizeWorkspace(demoState()),
    [first] = input.transactions.filter(({ type }) => type === "expense");
  input.payees.push({ id: "market", name: "Blue Pearl Market", role: "payee", note: "" });
  input.tags.push({ id: "unused", name: "Not needed", color: "#694568" });
  must(first, "demo expense").payeeId = "market";
  // A tag that was only typed into a transaction is listed as well.
  must(first, "demo expense").labels = ["Trip 2026"];
  await seedDemo(p, input);
  const errors = watchErrors(p),
    detail = p.getByTestId("detail");
  await p.goto("/#/demo/contacts");
  await expect(p.getByTestId("contact-card")).toContainText("1 transaction");
  await p.getByRole("button", { name: /^Details, Blue Pearl Market/ }).click();
  await expect(detail).toContainText(must(first, "demo expense").name);
  await detail.getByRole("button", { name: "Edit contact", exact: true }).click();
  await p.getByLabel("Contact name", { exact: true }).fill("Blue Pearl Stores");
  await save(p);
  await expect(p.getByTestId("contact-card")).toContainText("Blue Pearl Stores");
  await p.goto("/#/demo/tags");
  await expect(p.getByTestId("tag-row")).toHaveText([/^Trip 2026.*1 transaction/, /Not used yet/]);
  await p.getByRole("button", { name: /^Details, Trip 2026/ }).click();
  await expect(detail).toContainText(must(first, "demo expense").name);
  await detail.getByRole("button", { name: "Edit tag", exact: true }).click();
  await expect(p.getByLabel("Tag name", { exact: true })).toHaveValue("Trip 2026");
  expect(errors).toEqual([]);
});
test("subscription manual payment updates its calendar and history without posting an expense", async ({
  page: p,
}) => {
  await p.goto("/#/demo/subscriptions");
  await p
    .getByRole("button", { name: "New subscription", exact: true })
    .first()
    .click();
  await p
    .getByLabel("Subscription name", { exact: true })
    .fill("Quarterly storage");
  await p.getByLabel("Payment amount", { exact: true }).fill("6");
  await expect(p.getByLabel("Category", { exact: true })).toHaveValue(
    "Utilities",
  );
  await moreDetails(p);
  await p.getByLabel("Repeat every (3 = every third time)").fill("3");
  await p.getByLabel("First due date").fill("2026-01-31");
  await save(p);
  const before = await p.evaluate(() =>
    JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))),
  );
  const detail = p.getByTestId("detail");
  await p.getByRole("button", { name: /^Details, Quarterly storage/ }).click();
  await detail.getByRole("button", { name: "Record payment", exact: true }).click();
  await p.getByLabel("How to record payment").selectOption("manual");
  await save(p);
  const after = await p.evaluate(() =>
    JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))),
  );
  expect(after.transactions).toEqual(before.transactions);
  expect(after.accounts).toEqual(before.accounts);
  await expect(detail.getByTestId("plan-payment")).toContainText("Paid, without an expense");
  await expect(detail).toContainText("30 Apr 2026");
  await expect(p.getByTestId("subscriptions-monthly")).toContainText("2.000");
  await p.reload();
  await expect(p.getByRole("heading", { name: "Overdue", exact: true })).toBeVisible();
  await expect(p.getByTestId("subscription-card")).toContainText("30 Apr 2026");
  // A payment that was only marked can be taken back, after a question.
  await p.getByRole("button", { name: /^Details, Quarterly storage/ }).click();
  await expect(detail).toContainText("Every 3 months");
  await detail.getByRole("button", { name: /^More for/ }).click();
  await p.getByRole("menuitem", { name: "Undo payment" }).click();
  const question = p.getByTestId("confirm-sheet");
  await question.getByRole("button", { name: "Undo payment", exact: true }).click();
  await expect(detail.getByTestId("plan-payment")).toHaveCount(0);
  await expect(detail).toContainText("31 Jan 2026");
});
test("a weekly subscription keeps the subscriptions and forecast pages working", async ({
  page: p,
}) => {
  const errors = watchErrors(p);
  await p.goto("/#/demo/subscriptions");
  await p
    .getByRole("button", { name: "New subscription", exact: true })
    .first()
    .click();
  await p
    .getByLabel("Subscription name", { exact: true })
    .fill("Weekly magazine");
  await p.getByLabel("Payment amount", { exact: true }).fill("1");
  await p
    .getByLabel("Repeats", { exact: true })
    .selectOption("weekly");
  await p.getByLabel("First due date").fill("2026-01-31");
  await save(p);
  const row = p.getByTestId("subscription-card");
  await expect(row).toContainText("Weekly magazine");
  await expect(p.getByTestId("subscriptions-monthly")).toContainText("4.348");
  await expect(p.getByText("1 active subscription", { exact: true })).toBeVisible();
  // The plan is saved, so the page has to open again too.
  await p.reload();
  await expect(row).toContainText("Weekly magazine");
  await p.goto("/#/demo/forecast");
  await expect(p.getByText("Income committed", { exact: true })).toBeVisible();
  await expect(p.getByText("Weekly magazine", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
for (const width of [390, 1280])
  test(`a subscription is only cancelled after asking, and comes back, at ${width}px`, async ({
    page: p,
  }) => {
    await p.setViewportSize({ width, height: 844 });
    const input = normalizeWorkspace(demoState());
    input.subscriptions.push({
      id: "films",
      name: "Films",
      status: "active",
      accountId: "current",
      currency: "BHD",
      category: "Utilities",
      amount: 4,
      frequency: "monthly",
      interval: 1,
      firstDue: "2026-01-31",
      payments: [],
    });
    await seedDemo(p, input);
    await p.goto("/#/demo/subscriptions");
    const status = () =>
      p.evaluate(
        () =>
          JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))).subscriptions[0].status,
      );
    const detail = p.getByTestId("detail"),
      question = p.getByTestId("confirm-sheet"),
      cancel = detail.getByRole("button", { name: "Cancel subscription", exact: true });
    await p.getByRole("button", { name: /^Details, Films/ }).click();
    // The second press of a double click on Save must not reach the actions behind the form.
    await detail.getByRole("button", { name: "Edit subscription", exact: true }).click();
    await modal(p).getByRole("button", { name: "Save", exact: true }).dblclick();
    await expect(modal(p)).toBeHidden();
    await expect(question).toBeHidden();
    expect(await status()).toBe("active");
    // Save lies over the button that closes the details, which the second press may have reached.
    await p.reload();
    await p.getByRole("button", { name: /^Details, Films/ }).click();
    // A double click on the action asks once and answers nothing.
    await cancel.dblclick();
    await expect(question).toBeVisible();
    expect(await status()).toBe("active");
    await question.getByRole("button", { name: "Keep subscription", exact: true }).click();
    await expect(question).toBeHidden();
    expect(await status()).toBe("active");
    await cancel.click();
    await question.getByRole("button", { name: "Cancel subscription", exact: true }).click();
    await expect(question).toBeHidden();
    await expect.poll(status).toBe("cancelled");
    await detail.getByRole("button", { name: "Resume", exact: true }).click();
    await expect.poll(status).toBe("active");
    await expect(detail.getByRole("button", { name: "Record payment" })).toBeVisible();
  });
test("installment schedule records a reviewed expense and allows exact reversal", async ({
  page: p,
}) => {
  await p.goto("/#/demo/installments");
  await p.getByRole("button", { name: "New installment", exact: true }).first().click();
  await p.getByLabel("Installment plan name").fill("Desk plan");
  await p.getByLabel("Total purchase amount").fill("1");
  await p.getByLabel("Number of installments").fill("3");
  await p.getByLabel("First due date").fill("2026-01-31");
  await save(p);
  const row = p.getByTestId("installment-card"),
    detail = p.getByTestId("detail");
  await expect(p.getByTestId("installments-left")).toContainText("1.000");
  await p.getByRole("button", { name: /^Details, Desk plan/ }).click();
  await detail.getByRole("button", { name: "Record payment", exact: true }).click();
  await expect(p.getByLabel("Actual cash amount")).toHaveValue("0.333");
  await save(p);
  await expect(row).toContainText("1 of 3 paid");
  await expect(p.getByTestId("installments-left")).toContainText("0.667");
  await detail.getByRole("button", { name: /^More for/ }).click();
  await p.getByRole("menuitem", { name: "Undo payment" }).click();
  await expect(p.getByRole("status")).toContainText("Deleted.");
  await expect(row).toContainText("0 of 3 paid");
  await expect(p.getByTestId("installments-left")).toContainText("1.000");
  // The notice can be reached, and brings back the expense with its payment.
  await p.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(row).toContainText("1 of 3 paid");
  await expect(p.getByTestId("installments-left")).toContainText("0.667");
});
test("new organization and commitment screens fit a small phone", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 780 });
  const errors = watchErrors(p);
  for (const route of [
    "contacts",
    "tags",
    "subscriptions",
    "installments",
    "transactions",
    "insights",
  ]) {
    await p.goto(`/#/demo/${route}`);
    await expect(p.locator("#app h1").first()).toBeVisible();
    await expect
      .poll(() => p.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(360);
  }
  expect(errors).toEqual([]);
});
test("shared account UI respects viewer access and routes editor writes through scoped RPC", async ({
  page: p,
}) => {
  const uid = "11111111-1111-4111-8111-111111111111",
    accountId = "22222222-2222-4222-8222-222222222222";
  let role = "viewer",
    rows: Record<string, unknown>[] = [],
    workspaceWrites = 0,
    offline = false;
  const user = {
    id: uid,
    email: "test@example.com",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { provider: "email" },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  const enc = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const access = `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ sub: uid, aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.test-signature`;
  await p.addInitScript(
    ({ access, user }) =>
      localStorage.setItem(
        "sb-srwzgwodlpylezdaipce-auth-token",
        JSON.stringify({
          access_token: access,
          refresh_token: "test-refresh",
          token_type: "bearer",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          expires_in: 3600,
          user,
        }),
      ),
    { access, user },
  );
  await p.route(
    "https://srwzgwodlpylezdaipce.supabase.co/**",
    async (route) => {
      const request = route.request(),
        url = new URL(request.url());
      if (url.pathname.endsWith("/user")) return route.fulfill({ json: user });
      if (url.pathname.endsWith("/northline_workspaces")) {
        if (request.method() === "POST") workspaceWrites++;
        return route.fulfill({
          json: {
            data: {
              currency: "BHD",
              accounts: [],
              transactions: [],
              budgets: [],
              goals: [],
            },
          },
        });
      }
      if (url.pathname.endsWith("/rpc/fa_shared")) {
        if (offline) return route.abort();
        // TS-ESCAPE: the shared-account RPC the app under test sends; the assertions below read it as sent.
        const { p_action, p_data }: { p_action: string; p_data: Record<string, unknown> } = request.postDataJSON();
        const account = {
          id: accountId,
          name: "Household",
          currency: "BHD",
          owner_id: "33333333-3333-4333-8333-333333333333",
          role,
          archived: false,
          revision: 0,
          balance: 10 - rows.reduce((n, t) => n + Number(t.amount), 0),
        };
        if (p_action === "list") return route.fulfill({ json: [account] });
        if (p_action === "snapshot")
          return route.fulfill({
            json: {
              account,
              members: [{ user_id: uid, role, display_name: "Test member" }],
              transactions: rows,
              activity: [],
              invites: [],
            },
          });
        if (p_action === "save_transaction") {
          expect(p_data.account_id).toBe(accountId);
          expect(p_data).not.toHaveProperty("owner_id");
          expect(p_data.amount).toBe(0.001);
          rows = [{ ...p_data, actor_id: uid, revision: 1 }];
          return route.fulfill({ json: { id: accountId } });
        }
        throw Error(`Unexpected shared action: ${p_action}`);
      }
      return route.fulfill({ status: 200, json: {} });
    },
  );
  await p.goto("/#/app/shared-accounts");
  // The account that is in use opens by itself.
  await expect(p.getByTestId("shared-account-detail")).toContainText("Viewer");
  await expect(p.getByTestId("shared-account-detail")).toContainText("BHD 10.000");
  await expect(
    p.getByRole("button", { name: "Add shared transaction", exact: true }),
  ).toHaveCount(0);
  expect(workspaceWrites).toBe(0);
  role = "editor";
  await pageAction(p, "Refresh shared accounts");
  await expect(p.getByTestId("shared-account-detail")).toContainText("Editor");
  // At the top of the page, and in the empty list as well.
  await p
    .getByRole("button", { name: "Add shared transaction", exact: true })
    .first()
    .click();
  await p.getByLabel("Shared description").fill("Shared coffee");
  // The database reads no Arabic digits, so it gets the amount as a number.
  await p.getByLabel("Shared amount (BHD)").fill("٠٫٠٠١");
  await save(p);
  await expect(p.getByText("Shared coffee", { exact: true })).toBeVisible();
  // A refresh that fails keeps what was read before, and says that it may be old.
  offline = true;
  await pageAction(p, "Refresh shared accounts");
  const stale = p.getByText("Could not refresh. What you see may be out of date.");
  await expect(stale).toBeVisible();
  await expect(p.getByText("Shared coffee", { exact: true })).toBeVisible();
  await expect(p.getByTestId("shared-account-detail")).toContainText("BHD 9.999");
  offline = false;
  await p.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(stale).toHaveCount(0);
  await expect(p.getByText("Shared coffee", { exact: true })).toBeVisible();
  // From the start there is nothing to keep, so the page says why and offers another try.
  offline = true;
  await p.reload();
  await expect(p.getByText("Could not load your shared accounts")).toBeVisible();
  offline = false;
  await p.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(p.getByText("Shared coffee", { exact: true })).toBeVisible();
  expect(workspaceWrites).toBe(0);
});
