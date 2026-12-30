import { test, expect } from "@playwright/test";

test("shared React mobile tabs navigate and notifications explain native availability", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/demo/overview");
  await expect(page.locator("ion-app")).toHaveCount(0);
  const tabs = page.getByTestId("mobile-tabs");
  await expect(tabs).toBeVisible();
  await tabs.getByRole("link", { name: "Calendar", exact: true }).click();
  await expect(page).toHaveURL(/demo\/calendar/);
  await expect(page.getByTestId("calendar-grid")).toBeVisible();
  await tabs.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.getByTestId("notification-settings")).toContainText(
    "Mobile app feature",
  );
  await expect(page.getByTestId("notification-settings")).toContainText(
    "installed mobile app",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

for (const width of [320, 390, 800]) {
  test(`nothing covers the sign-in form at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/#/login");
    const parts = [
      page.getByRole("heading", { name: "Welcome to FinancialAdvisor." }),
      page.getByRole("button", { name: "Continue with Google", exact: true }),
      page.getByLabel("Email address"),
      page.getByLabel("Password"),
      page.getByRole("button", { name: "Sign in", exact: true }),
      page.getByRole("button", { name: "Create an account", exact: true }),
      page.getByRole("link", { name: "Explore the demo", exact: true }),
    ];
    let end = 0;
    for (const part of parts) {
      await expect(part).toBeVisible();
      const box = await part.boundingBox();
      if (!box) throw Error("The sign-in screen was not laid out.");
      expect(box.y).toBeGreaterThanOrEqual(end);
      end = box.y + box.height;
    }
    // The last line of the form can be scrolled to.
    const last = page.getByRole("link", { name: "Explore the demo", exact: true });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
  });
}
