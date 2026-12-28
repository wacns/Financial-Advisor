import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { DEMO_STORAGE_KEY } from "../../src/locale.ts";

const inEnglish = "Welcome to FinancialAdvisor.",
  inArabic = "مرحباً بك في FinancialAdvisor.",
  supabase = "https://srwzgwodlpylezdaipce.supabase.co/**";

test.beforeEach(({ page }) =>
  page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (request) => request.abort()),
);

/** Closes the app and opens it again, with only what the device has saved. */
async function start(page: Page, route: string) {
  await page.goto("about:blank");
  await page.goto(`/#/${route}`);
}
async function chooseInDemo(page: Page, language: "ar" | "en") {
  await start(page, "demo/settings");
  await page.getByRole("button", { name: /^(Workspace preferences|تفضيلات مساحة العمل)$/ }).click();
  await page.getByLabel(/^(Language|اللغة)$/).selectOption(language);
  await page.getByRole("button", { name: /^(Save|حفظ)$/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", language);
  await expect(page.getByTestId("entry-dialog")).toHaveCount(0);
}
async function expectSignIn(page: Page, heading: string, dir: string) {
  await expect(page.getByRole("heading", { level: 1 }).last()).toHaveText(heading);
  await expect(page.locator("html")).toHaveAttribute("dir", dir);
}

test("a device where no language was chosen starts in English", async ({ page }) => {
  await start(page, "login");
  await expectSignIn(page, inEnglish, "ltr");
  await page.getByRole("link", { name: "Explore the demo" }).click();
  await expect(page.getByRole("heading", { name: "A clearer picture, Fatima." })).toBeVisible();
  await start(page, "login");
  await expectSignIn(page, inEnglish, "ltr");
});

test("the sign-in screen starts in the language chosen last", async ({ page }) => {
  await chooseInDemo(page, "ar");
  // Twice, as starting must not replace the saved language.
  for (let i = 0; i < 2; i++) {
    await start(page, "login");
    await expectSignIn(page, inArabic, "rtl");
  }
  await chooseInDemo(page, "en");
  await start(page, "login");
  await expectSignIn(page, inEnglish, "ltr");
});

test("a new demo opens in the language of the sign-in screen, also after a reset", async ({ page }) => {
  await chooseInDemo(page, "ar");
  await page.evaluate((key) => localStorage.removeItem(key), DEMO_STORAGE_KEY);
  await start(page, "login");
  await page.getByRole("link", { name: "استكشف التجربة" }).click();
  await expect(page.getByRole("button", { name: "مغادرة المساحة التجريبية" })).toBeVisible();
  await start(page, "demo/settings");
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "إعادة بيانات التجربة" }).click();
  await expect(page.getByRole("status")).toHaveText("تمت استعادة البيانات التجريبية.");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
});

test("a new person's workspace loads and opens in the language of the sign-in screen", async ({ page }) => {
  await chooseInDemo(page, "ar");
  const user = {
    id: "70000000-0000-4000-8000-000000000002",
    email: "new-person@example.test",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { provider: "email" },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url"),
    expires = Math.floor(Date.now() / 1000) + 3600,
    access = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: user.id, aud: "authenticated", exp: expires })}.test-signature`;
  await page.addInitScript(
    (session) => localStorage.setItem("sb-srwzgwodlpylezdaipce-auth-token", session),
    JSON.stringify({
      access_token: access,
      refresh_token: "test-refresh",
      token_type: "bearer",
      expires_at: expires,
      expires_in: 3600,
      user,
    }),
  );
  let writes = 0,
    release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(supabase, async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname;
    if (path.endsWith("/user")) return route.fulfill({ json: user });
    if (path.endsWith("/northline_workspaces")) {
      if (request.method() !== "GET") writes++;
      await held;
      // No workspace is stored for this person yet.
      return route.fulfill({ json: [] });
    }
    return route.fulfill({ json: {} });
  });
  await start(page, "app/overview");
  await expect(page.getByText("جارٍ فتح مساحة عملك في FinancialAdvisor…")).toBeVisible();
  release();
  await expect(page.getByRole("button", { name: "تسجيل الخروج من مساحة العمل" })).toBeVisible();
  await expect(page.getByText("جارٍ فتح مساحة عملك في FinancialAdvisor…")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  // Opening a workspace saves nothing by itself.
  expect(writes).toBe(0);
});
