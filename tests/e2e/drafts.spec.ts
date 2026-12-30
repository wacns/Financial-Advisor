import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { demoState } from "../../src/finance.ts";
import { normalizeWorkspace } from "../../src/domain/model.ts";

const DRAFTS = "financial-advisor-drafts-v1:demo";
const modal = (p: Page) => p.getByTestId("entry-dialog");
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const amount = (p: Page) => p.getByLabel("Amount (BHD)", { exact: true });
const stored = (p: Page, key = DRAFTS) =>
  p.evaluate((name) => localStorage.getItem(name), key);
async function turnOn(p: Page) {
  await p.goto("/#/demo/settings");
  await button(p, "Keep drafts on this device").click();
  await expect(p.getByTestId("draft-settings")).toContainText(
    "Drafts are on for this device.",
  );
  await p.goto("/#/demo/transactions");
}
async function start(p: Page) {
  await button(p, "Add transaction").click();
  await amount(p).fill("4.321");
  await p.getByLabel("Description").fill("Invented bookshop");
}

test("drafts are off in a browser until chosen, and leaving a changed form asks first", async ({
  page: p,
}) => {
  await p.goto("/#/demo/transactions");
  const prompts: string[] = [];
  p.on("dialog", (dialog) => {
    prompts.push(dialog.type());
    dialog.accept().catch(() => {});
  });
  await button(p, "Add transaction").click();
  await button(p, "Cancel").click();
  await p.reload();
  expect(prompts).toEqual([]);
  await start(p);
  await expect(p.getByTestId("draft-status")).toContainText("Not saved yet.");
  await p.reload();
  expect(prompts).toEqual(["beforeunload"]);
  expect(await stored(p)).toBeNull();
  await start(p);
  await button(p, "Cancel").click();
  await button(p, "Add transaction").click();
  await expect(amount(p)).toHaveValue("");
});

test("a draft survives a reload, can be restored, and is deleted once the entry is saved", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await turnOn(p);
  await start(p);
  // No wait: leaving at once must still save what was typed last.
  await p.reload();
  await button(p, "Add transaction").click();
  await expect(modal(p)).toContainText("You have an unfinished entry");
  await expect(amount(p)).toHaveCount(0);
  await p.screenshot({ path: "artifacts/draft-offer.png" });
  await button(p, "Restore draft").click();
  await expect(amount(p)).toHaveValue("4.321");
  await expect(p.getByLabel("Description")).toHaveValue("Invented bookshop");
  await expect(p.getByTestId("draft-status")).toContainText("Draft saved");
  await p.getByTestId("draft-status").scrollIntoViewIfNeeded();
  await p.screenshot({ path: "artifacts/draft-saved.png" });
  await button(p, "Save").click();
  await expect(modal(p)).toHaveCount(0);
  await p.getByLabel("Search transactions").fill("Invented bookshop");
  await expect(p.getByTestId("transaction-row")).toHaveCount(1);
  expect(await stored(p)).toBeNull();
  await button(p, "Add transaction").click();
  await expect(amount(p)).toHaveValue("");
  expect(errors).toEqual([]);
});

test("closing or changing page keeps a draft, and discarding deletes it", async ({
  page: p,
}) => {
  await turnOn(p);
  await start(p);
  await button(p, "Close and keep draft").click();
  await expect(modal(p)).toHaveCount(0);
  await button(p, "Add transaction").click();
  await button(p, "Restore draft").click();
  await p.getByLabel("Description").fill("Invented museum");
  await p.goto("/#/demo/goals");
  await expect(modal(p)).toHaveCount(0);
  // Another form is unaffected.
  await button(p, "New goal").click();
  await expect(p.getByLabel("Goal name")).toHaveValue("");
  await button(p, "Cancel").click();
  await p.goto("/#/demo/transactions");
  await button(p, "Add transaction").click();
  await button(p, "Restore draft").click();
  await expect(p.getByLabel("Description")).toHaveValue("Invented museum");
  await button(p, "Discard draft").click();
  await expect(modal(p)).toHaveCount(0);
  expect(await stored(p)).toBeNull();
  await start(p);
  await button(p, "Close and keep draft").click();
  await button(p, "Add transaction").click();
  await button(p, "Discard draft").click();
  await expect(amount(p)).toHaveValue("");
});

test("a draft stays after a rejected save, and a failed draft write is reported", async ({
  page: p,
}) => {
  await turnOn(p);
  await button(p, "Add transaction").click();
  await p.getByLabel("Description").fill("Invented bakery");
  await button(p, "Save").click();
  await expect(modal(p).getByRole("alert")).toBeVisible();
  await expect.poll(() => stored(p)).toContain("Invented bakery");
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw Error("Storage is full.");
    };
  });
  await p.getByLabel("Description").fill("Invented bakery again");
  await expect(modal(p)).toContainText("The draft could not be saved.");
  await expect(p.getByLabel("Description")).toHaveValue("Invented bakery again");
});

test("turning drafts off or leaving the workspace deletes saved drafts", async ({
  page: p,
}) => {
  await turnOn(p);
  await start(p);
  await button(p, "Close and keep draft").click();
  await p.goto("/#/demo/settings");
  await button(p, "Turn off and delete drafts").click();
  await expect(p.getByTestId("draft-settings")).toContainText(
    "Drafts are off for this device.",
  );
  expect(await stored(p)).toBeNull();
  await turnOn(p);
  await start(p);
  await button(p, "Close and keep draft").click();
  expect(await stored(p)).toContain("Invented bookshop");
  await p.goto("/#/demo/settings");
  await button(p, "Leave demo").click();
  await expect(p).toHaveURL(/#\/login$/);
  expect(await stored(p)).toBeNull();
});

test("drafts read correctly in Arabic on a phone", async ({ page: p }) => {
  const state = normalizeWorkspace(demoState());
  state.settings.language = "ar";
  await p.setViewportSize({ width: 360, height: 800 });
  await p.addInitScript((value) => {
    localStorage.setItem("northline-bh-demo-v1", value);
    localStorage.setItem("financial-advisor-keep-drafts:demo", "yes");
  }, JSON.stringify(state));
  await p.goto("/#/demo/settings");
  const card = p.getByTestId("draft-settings");
  await expect(card).toContainText("الإدخالات غير المكتملة");
  // Every sentence on the card is translated.
  expect(await card.innerText()).not.toMatch(/[A-Za-z]{3,}/);
  await card.scrollIntoViewIfNeeded();
  await p.screenshot({ path: "artifacts/draft-settings-ar.png" });
  await p.goto("/#/demo/goals");
  await button(p, "هدف جديد").click();
  const name = modal(p).locator('input[name="name"]');
  await name.fill("هدف تجريبي");
  await expect(p.getByTestId("draft-status")).toContainText(
    "حُفظت المسودة على هذا الجهاز",
  );
  await p.screenshot({ path: "artifacts/draft-saved-ar.png" });
  await button(p, "إغلاق مع الاحتفاظ بالمسودة").click();
  await button(p, "هدف جديد").click();
  await expect(modal(p)).toContainText("لديك إدخال غير مكتمل");
  await p.screenshot({ path: "artifacts/draft-offer-ar.png" });
  expect(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await button(p, "استعادة المسودة").click();
  await expect(name).toHaveValue("هدف تجريبي");
});

test("a signed-in user's draft stays on the device, belongs to that user and is deleted at sign-out", async ({
  page: p,
}) => {
  const uid = "11111111-1111-4111-8111-111111111111",
    key = `financial-advisor-drafts-v1:${uid}`,
    other = "financial-advisor-drafts-v1:another-user",
    sent: string[] = [];
  const user = {
    id: uid,
    email: "test@example.com",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { provider: "email" },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  const enc = (v: unknown) =>
    Buffer.from(JSON.stringify(v)).toString("base64url");
  const access = `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ sub: uid, aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.test-signature`;
  await p.route("https://srwzgwodlpylezdaipce.supabase.co/**", (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname;
    sent.push(request.postData() || "");
    if (path.endsWith("/user")) return route.fulfill({ json: user });
    if (path.endsWith("/logout")) return route.fulfill({ status: 204 });
    if (path.endsWith("/northline_workspaces"))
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
    return route.fulfill({ json: {} });
  });
  await p.goto("/#/login");
  await p.evaluate(
    ({ access, user, uid }) => {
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
      );
      localStorage.setItem(`financial-advisor-keep-drafts:${uid}`, "yes");
    },
    { access, user, uid },
  );
  await p.goto("/#/app/goals");
  await p.reload();
  await button(p, "New goal").click();
  await p.getByLabel("Goal name").fill("Invented bicycle");
  await button(p, "Close and keep draft").click();
  expect(await stored(p, key)).toContain("Invented bicycle");
  // The same browser's demo, and any other user, has separate drafts.
  expect(await stored(p)).toBeNull();
  await p.evaluate((name) => localStorage.setItem(name, "[]"), other);
  await p.reload();
  await button(p, "New goal").click();
  await button(p, "Restore draft").click();
  await expect(p.getByLabel("Goal name")).toHaveValue("Invented bicycle");
  await button(p, "Close and keep draft").click();
  await p.goto("/#/app/settings");
  await button(p, "Sign out").click();
  await expect(p).toHaveURL(/#\/login$/);
  await expect.poll(() => stored(p, key)).toBeNull();
  expect(await stored(p, other)).toBe("[]");
  expect(sent.join()).not.toContain("Invented bicycle");
});
