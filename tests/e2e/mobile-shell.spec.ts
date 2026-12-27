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
  test(`the sign-in form is not covered by the welcome panel at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/#/login");
    const panel = page
      .getByText("Made for your financial life in Bahrain · BHD")
      .locator("..");
    const form = page.getByText("YOUR NEXT CHAPTER STARTS HERE");
    await expect(form).toBeVisible();
    const panelBox = await panel.boundingBox(),
      formBox = await form.boundingBox();
    if (!panelBox || !formBox) throw Error("The sign-in screen was not laid out.");
    expect(formBox.y).toBeGreaterThanOrEqual(panelBox.y + panelBox.height);
    // The last line of the form can be scrolled to.
    const last = page.getByText("Your space. Your pace. Your financial life.");
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
  });
}
