import { expect, test } from "@playwright/test";
import { backupText } from "../../src/domain/imports.ts";
import type { Workspace } from "../../src/domain/types.ts";
import { must } from "../../src/guards.ts";
import { emptyWorkspace, fullWorkspace, withTypedText } from "./full-workspace.ts";
import { everyText, readTexts, routes, settle, startWith, visit } from "./visible-texts.ts";

/** Typed as every name and note. The app has these words too, so a typed name it translates is found. */
const typed = "Former member",
  typedInArabic = "عضو سابق";

/** Names, codes and formats that are written the same way in Arabic. Anything else is a text to translate. */
const sameInArabic = [
  // A language is listed by its own name.
  "English",
  ...["FinancialAdvisor", "ExchangeRate-API", "open.er-api.com", "Google", "Supabase"],
  ...["OpenAI", "ChatGPT", "Vercel AI Gateway", "Gateway", "Responses API", "provider/model"],
  ...["Android", "iOS", "Apple Pay", "Review payment", "API", "HTTPS", "PDF", "CSV", "JSON"],
  ...["BHD", "USD", "EUR", "GBP", "SAR", "AED", "KWD", "OMR", "QAR", "INR"],
  // What a file or a link has to contain.
  ...["YYYY-MM-DD", "date,type,amount", "category,name,note,time"],
  "com.wacns.financialadvisor://capture?amount=4.250&currency=BHD&name=Coffee",
  typed,
].sort((a, b) => b.length - a.length);
const inEnglish = (texts: Iterable<string>) =>
  [...texts].filter((text) => {
    const rest = sameInArabic.reduce((left, name) => left.replaceAll(name, ""), text);
    return /[a-z]/i.test(rest.replace(/#[0-9a-f]{6}\b/gi, ""));
  });

function inArabic(state: Workspace) {
  state.settings.language = "ar";
  return state;
}

test.describe("every text is in Arabic", () => {
  test.describe.configure({ mode: "parallel", timeout: 240_000 });
  for (const route of routes) {
    test(`on ${route} with records`, async ({ page }) => {
      const state = inArabic(withTypedText(fullWorkspace(), typed));
      const texts = await everyText(page, route, state);
      expect(inEnglish(texts)).toEqual([]);
      expect([...texts].filter((text) => text.includes(typedInArabic))).toEqual([]);
    });
    test(`on ${route} without records`, async ({ page }) => {
      expect(inEnglish(await everyText(page, route, inArabic(emptyWorkspace())))).toEqual([]);
    });
  }

});

test.describe("every text is in Arabic", () => {
  test("on the sign-in screen", async ({ page }) => {
    await startWith(page, inArabic(emptyWorkspace()));
    await visit(page, "overview");
    await page.getByRole("button", { name: "مغادرة المساحة التجريبية" }).click();
    await expect(page.getByRole("heading", { name: "مرحباً بك في FinancialAdvisor." })).toBeVisible();
    await settle(page);
    expect(inEnglish(await readTexts(page))).toEqual([]);
    await page.getByRole("button", { name: "تسجيل الدخول", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText(
      "أدخل بريدك الإلكتروني وكلمة مرور من 8 أحرف على الأقل.",
    );
  });

  test("after choosing a backup or a CSV file", async ({ page }) => {
    const state = inArabic(withTypedText(fullWorkspace(), typed));
    await startWith(page, state);
    await visit(page, "data");
    const choose = async (button: string, name: string, text: string) => {
      const picking = page.waitForEvent("filechooser");
      await page.getByRole("button", { name: button }).click();
      await (await picking).setFiles({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
    };
    await choose("اختيار ملف نسخة احتياطية", "backup.json", backupText(state));
    await expect(page.getByText("مراجعة النسخة قبل استبدال السجلات")).toBeVisible();
    expect(inEnglish(await readTexts(page))).toEqual([]);
    await page.getByRole("button", { name: "إلغاء الاستعادة" }).click();
    await choose("اختيار ملف CSV", "records.csv", "date,type,amount\n2026-01-05,expense,4.250");
    await page.getByRole("button", { name: "التحقق والاستيراد" }).click();
    await expect(page.getByRole("status")).toContainText("السجلات المستوردة: ١");
    expect(inEnglish(await readTexts(page))).toEqual([]);
  });
});

test("a damaged backup is refused in Arabic", async ({ page }) => {
  const state = inArabic(fullWorkspace());
  await startWith(page, state);
  await visit(page, "data");
  for (const [change, expected] of [
    // Not a list at all, so the browser fails before the app can check it.
    [{ goals: "none" }, "النسخة الاحتياطية غير صالحة. لم يتغير شيء."],
    [{ warranties: "none" }, "أحد السجلات غير صالح أو ناقص. لم يتغير شيء."],
    [{ tags: [{ id: "t", name: "Trip", color: "blue" }] }, "أحد السجلات غير صالح أو ناقص. لم يتغير شيء."],
    [{ settings: { ...state.settings, defaultAccountId: "gone" } }, "الحساب الافتراضي لم يعد موجوداً."],
  ] as const) {
    const picking = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "اختيار ملف نسخة احتياطية" }).click();
    await (await picking).setFiles({
      name: "backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ ...state, ...change })),
    });
    await expect(page.getByRole("alert")).toHaveText(expected);
  }
});

test("names stay as typed when they are also the name of an account type or a category", async ({ page }) => {
  const state = inArabic(fullWorkspace()),
    account = must(state.accounts[0], "first account"),
    transaction = must(state.transactions[0], "first transaction");
  account.name = "Savings";
  transaction.name = "Income";
  await startWith(page, state);
  await visit(page, "accounts");
  await expect(page.getByTestId("account-detail").first()).toContainText("Savings");
  await visit(page, "transactions");
  await expect(page.getByTestId("transaction-row").filter({ hasText: "Income" })).toHaveCount(1);
});
