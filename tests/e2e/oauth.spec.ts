import { test, expect } from "@playwright/test";
import type { Workspace } from "../../src/domain/types.ts";
import { partial } from "../support.ts";
import { demoState } from "../../src/finance.ts";
import { pageAction } from "./menus.ts";
const origin = "http://127.0.0.1:5174";
const user = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "fatima@example.com",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: { provider: "google" },
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};
function token() {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: user.id, aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.test-signature`;
}
test("Google PKCE redirect, callback, verified workspace, and sign-out with mocked Supabase", async ({
  page,
}) => {
  let authorize: URL | undefined,
    exchanges = 0,
    userChecks = 0,
    workspaceReads = 0,
    workspaceWrites = 0;
  let workspace = partial<Workspace>({
    currency: "BHD",
    accounts: [],
    transactions: [],
    budgets: [],
    goals: [],
  });
  await page.route("https://northline-test.supabase.co/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (url.pathname.endsWith("/authorize")) {
      authorize = url;
      return route.fulfill({
        contentType: "text/html",
        body: "<p>Mock Google consent</p>",
      });
    }
    if (url.pathname.endsWith("/token")) {
      exchanges++;
      // TS-ESCAPE: the token request comes from the Supabase client under test; the assertions below read it as sent.
      const data: { auth_code: string; code_verifier: string } = request.postDataJSON();
      expect(url.searchParams.get("grant_type")).toBe("pkce");
      expect(data.auth_code).toBe("mock-google-code");
      expect(data.code_verifier.length).toBeGreaterThan(20);
      return route.fulfill({
        json: {
          access_token: token(),
          refresh_token: "test-refresh",
          token_type: "bearer",
          expires_in: 3600,
          user,
        },
      });
    }
    if (url.pathname.endsWith("/user")) {
      userChecks++;
      return route.fulfill({ json: user });
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      expect(userChecks).toBeGreaterThan(0);
      if (request.method() === "POST") {
        // TS-ESCAPE: the app under test writes this record; the test stores its workspace as sent.
        const record: { user_id: string; data: Workspace } = request.postDataJSON();
        expect(record.user_id).toBe(user.id);
        workspace = record.data;
        workspaceWrites++;
        return route.fulfill({ status: 201, json: {} });
      }
      workspaceReads++;
      expect(url.searchParams.get("user_id")).toBe(`eq.${user.id}`);
      return route.fulfill({ json: { data: workspace } });
    }
    if (url.pathname.endsWith("/logout")) return route.fulfill({ status: 204 });
    // The sign-in page asks which sign-in options are set up. No AI funding is, here.
    if (url.pathname.endsWith("/financial-assistant"))
      return route.fulfill({
        json: {
          hosted: { configured: false, priceCredits: null, pricingVersion: null, purchasesEnabled: false },
          byok: { configured: false, providers: [], sessionOnly: true },
          chatgpt: { signInConfigured: false, planConfigured: false, approvalRequired: true },
          balance: 0,
          recentRequests: [],
        },
      });
    throw Error(`Unexpected Supabase endpoint: ${url.pathname}`);
  });
  await page.goto("/#/login");
  await page
    .getByRole("button", { name: "Continue with Google", exact: true })
    .click();
  await expect(page.getByText("Mock Google consent")).toBeVisible();
  expect(authorize?.searchParams.get("provider")).toBe("google");
  expect(authorize?.searchParams.get("redirect_to")).toBe(`${origin}/`);
  expect(authorize?.searchParams.get("code_challenge_method")).toBe("s256");
  expect(authorize?.searchParams.get("code_challenge")?.length).toBeGreaterThan(
    20,
  );
  await page.goto("/?code=mock-google-code");
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(`${origin}/#/app/overview`);
  expect(exchanges).toBe(1);
  await expect.poll(() => workspaceReads).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await page.getByRole("button", { name: "New project", exact: true }).first().click();
  await page.getByLabel("Project name").fill("Cloud project");
  await page.getByLabel("Project budget (BHD)").fill("100.001");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("project-card")).toContainText("Cloud project");
  // A change is on screen first and reaches the server a moment later.
  await expect.poll(() => workspace.projects[0]?.budget).toBe(100.001);
  expect(workspaceWrites).toBe(1);
  expect(workspace.recurring).toEqual([]);
  expect(workspace.debts).toEqual([]);
  await page.reload();
  await expect(page.getByTestId("project-card")).toContainText("Cloud project");
  await page.getByRole("link", { name: "Accounts", exact: true }).click();
  for (const name of ["Cloud current", "Cloud savings"]) {
    await page
      .getByRole("button", { name: "Add account", exact: true })
      .first()
      .click();
    await page.getByLabel("Account name", { exact: true }).fill(name);
    await page.getByLabel("Current balance (negative for debt)").fill("100");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
  }
  await pageAction(page, "Record transfer");
  await page.getByLabel("Amount (BHD)", { exact: true }).fill("0.001");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect.poll(() => workspace.accounts.map((a) => a.balance)).toEqual([99.999, 100.001]);
  expect(workspace.transactions[0]?.type).toBe("transfer");
  await page.reload();
  await expect(
    page.locator("[data-testid=account-detail]").first(),
  ).toContainText("99.999");
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await page.getByRole("button", { name: "New schedule", exact: true }).first().click();
  await page.getByLabel("Schedule name").fill("Cloud subscription");
  await page.getByLabel("Amount (BHD)", { exact: true }).fill("1.234");
  const dueDate = await page.getByLabel("Next due date").inputValue();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.locator(`[data-testid="calendar-${dueDate}"]`).click();
  await page
    .locator("[data-testid=day-agenda]")
    .getByRole("button", { name: /^Record payment/ })
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("[data-testid=day-agenda]")).toContainText(
    "Recorded",
  );
  await expect.poll(() => workspace.accounts[0]?.balance).toBe(98.765);
  expect(workspace.transactions.filter((t) => t.recurringId)).toHaveLength(1);
  await page.reload();
  await expect(page.locator("[data-testid=day-agenda]")).toContainText(
    "Recorded",
  );
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome to FinancialAdvisor." }),
  ).toBeVisible();
});
test("denied and expired OAuth callbacks display recoverable errors", async ({
  page,
}) => {
  await page.goto(
    "/?error=access_denied&error_description=sensitive-provider-detail",
  );
  await expect(page.locator("#auth-message")).toContainText("cancelled");
  await expect(page).toHaveURL(`${origin}/#/login`);
  await expect(
    page.getByRole("button", { name: "Continue with Google", exact: true }),
  ).toBeEnabled();
  await page.goto("/?code=expired-code");
  await expect(page.locator("#auth-message")).toContainText("expired");
  await expect(page).toHaveURL(`${origin}/#/login`);
});
/** The demo, as someone who chose Arabic left it. */
function arabicDemo() {
  const state = demoState();
  return { ...state, settings: { ...state.settings, language: "ar" } };
}
test("a refused password sign-in is explained in the language on screen", async ({
  page,
}) => {
  let refusal = {};
  await page.route("https://northline-test.supabase.co/**", (route) => {
    const { pathname } = new URL(route.request().url());
    return pathname.endsWith("/token") || pathname.endsWith("/signup")
      ? route.fulfill({ status: 429, json: refusal })
      : route.abort();
  });
  const message = page.locator("#auth-message"),
    limited = { code: 429, error_code: "over_request_rate_limit", msg: "Request rate limit reached" };
  await page.goto("/#/login");
  await page.getByLabel("Email address").fill("fatima@example.com");
  await page.getByLabel("Password").fill("not-a-real-password");
  refusal = limited;
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(message).toHaveText("Request rate limit reached");

  await page.evaluate((state) => localStorage.setItem("northline-bh-demo-v1", state), JSON.stringify(arabicDemo()));
  await page.goto("/#/demo/overview");
  await page.getByRole("button", { name: "مغادرة المساحة التجريبية" }).click();
  await page.getByLabel("البريد الإلكتروني").fill("fatima@example.com");
  await page.getByLabel("كلمة المرور").fill("not-a-real-password");
  const signIn = page.getByRole("button", { name: "تسجيل الدخول", exact: true });
  await signIn.click();
  await expect(message).toHaveText("محاولات كثيرة خلال وقت قصير. انتظر قليلاً ثم حاول مرة أخرى.");
  refusal = { code: 429, error_code: "something_new", msg: "Something new" };
  await signIn.click();
  await expect(message).toHaveText("تعذر إكمال الطلب. حاول مرة أخرى.");
  refusal = {
    code: 429,
    error_code: "over_email_send_rate_limit",
    msg: "For security purposes, you can only request this after 57 seconds.",
  };
  await page.getByRole("button", { name: "إنشاء حساب", exact: true }).click();
  await expect(message).toHaveText("لحماية حسابك، يمكنك المحاولة مرة أخرى بعد ٥٧ ثانية.");
});
