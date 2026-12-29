import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { Workspace } from "../../src/domain/types.ts";
const modal = (p: Page) => p.getByTestId("entry-dialog");
const click = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
// Waits for the dialog to close, which happens only after the save finishes.
async function submit(p: Page, name = "Save") {
  await modal(p).getByRole("button", { name, exact: true }).click();
  await expect(modal(p)).toHaveCount(0);
}
const stored = (p: Page): Promise<Workspace> =>
  p.evaluate(() => JSON.parse(String(localStorage.getItem("northline-bh-demo-v1"))));
async function show(p: Page, from: string, to = from) {
  await p.getByLabel("From", { exact: true }).fill(from);
  await p.getByLabel("To", { exact: true }).fill(to);
}
async function addLine(
  p: Page,
  name: string,
  kind: string,
  amount: string,
  month: string,
  until = "",
) {
  await click(p, "Add planned line");
  await modal(p).getByLabel("Line name").fill(name);
  await modal(p).getByLabel("Kind of line").selectOption(kind);
  await modal(p).getByLabel("Monthly amount (BHD)").fill(amount);
  await modal(p).getByLabel("First month").fill(month);
  await modal(p).getByLabel("Last month (optional)").fill(until);
  await submit(p);
}
async function changeAmount(
  p: Page,
  name: string,
  month: string,
  amount: string,
  scope: string,
) {
  await click(p, `Change amount: ${name}`);
  await modal(p).getByLabel("Month to change").fill(month);
  await modal(p).getByLabel("Planned amount (BHD)").fill(amount);
  await modal(p).getByLabel("Applies to").selectOption({ label: scope });
  await submit(p);
}
async function enterBill(p: Page, month: string, amount: string) {
  await show(p, month);
  await p.getByTestId("plan-bill").getByRole("button", { name: /^(Enter|Edit) bill/ }).click();
  await modal(p).getByLabel("Actual card bill (BHD)").fill(amount);
  await submit(p);
}
/** Enters a small plan: salary, one card line, one cash line, from September 2026. */
async function smallPlan(p: Page) {
  await p.goto("/#/demo/monthly-plan");
  await addLine(p, "Salary", "income", "800", "2026-09");
  await addLine(p, "Groceries", "card", "45.250", "2026-09");
  await addLine(p, "Loan", "cash", "150", "2026-09");
}
test("a plan is built, adjusted, paid and kept after reload without touching money records", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/#/demo/monthly-plan");
  await expect(p.getByText(/Add your salary as the first planned line/)).toBeVisible();
  await click(p, "Plan settings");
  await modal(p).getByLabel("Plan start month").fill("2026-09");
  await modal(p).getByLabel("Number of people").fill("2");
  await submit(p);
  const before = await stored(p);
  await smallPlan(p);
  await show(p, "2026-09");
  await expect(p.getByText(/Add your first card bill/)).toBeVisible();
  await changeAmount(p, "Groceries", "2026-10", "50.500", "From this month on");
  await changeAmount(p, "Groceries", "2026-11", "20", "This month only");
  const total = p.getByTestId("plan-card-total");
  for (const [month, amount] of [
    ["2026-09", "45.250"],
    ["2026-10", "50.500"],
    ["2026-11", "20.000"],
    ["2026-12", "50.500"],
  ] as const) {
    await show(p, month);
    await expect(total).toContainText(amount);
  }
  await enterBill(p, "2026-09", "30");
  await enterBill(p, "2026-10", "65.250");
  await expect(p.getByTestId("plan-month-2026-10")).toContainText("20.000");
  await click(p, "Mark paid: Loan");
  await expect(p.getByRole("button", { name: "Mark unpaid: Loan" })).toBeVisible();
  await expect(p.getByTestId("plan-still-to-pay")).toContainText("65.250");
  await click(p, "Mark paid: Card bill");
  await expect(p.getByTestId("plan-still-to-pay")).toContainText("0.000");
  await p.reload();
  await show(p, "2026-10");
  await expect(p.getByTestId("plan-still-to-pay")).toContainText("0.000");
  await show(p, "2026-12", "2026-09");
  await expect(p.getByTestId("plan-bill")).toContainText("1 of 4 paid");
  await expect(p.getByTestId("plan-cash-line")).toContainText("1 of 4 paid");
  await expect(p.getByRole("button", { name: "Mark paid: Loan" })).toBeDisabled();
  await expect(p.getByTestId("plan-net-income")).toContainText("3,200.000");
  // Bills 30 + 65.250 + 50.500 + 20, and four loan payments.
  await expect(p.getByTestId("plan-going-out")).toContainText("765.750");
  await expect(p.getByTestId("plan-each")).toContainText("1,217.125");
  const after = await stored(p);
  expect(after.transactions).toEqual(before.transactions);
  expect(after.accounts).toEqual(before.accounts);
  expect(after.planLines).toHaveLength(3);
  expect(errors).toEqual([]);
});
test("lines can be ended or deleted, and an impossible end month is explained", async ({
  page: p,
}) => {
  await smallPlan(p);
  await click(p, "End line: Loan");
  await modal(p).getByLabel("Last month included").fill("2026-08");
  await modal(p).getByRole("button", { name: "Save", exact: true }).click();
  await expect(modal(p)).toContainText("cannot end before its first month");
  await modal(p).getByLabel("Last month included").fill("2026-10");
  await submit(p);
  await show(p, "2026-11");
  await expect(p.getByTestId("plan-cash-line")).toHaveCount(0);
  await show(p, "2026-10");
  await expect(p.getByTestId("plan-cash-line")).toContainText("150.000");
  await click(p, "Delete line: Loan");
  await submit(p, "Delete");
  await expect(p.getByTestId("plan-cash-line")).toHaveCount(0);
});
for (const language of ["en", "ar"])
  test(`the plan fits a 360px phone in ${language}`, async ({ page: p }) => {
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await smallPlan(p);
    // A shortfall must be readable without colour.
    await enterBill(p, "2026-09", "1234.567");
    await expect(p.getByTestId("plan-left-over")).toContainText(/-.*584\.567/);
    await expect(p.getByTestId("plan-left-over")).toContainText("More is going out");
    await show(p, "2026-09", "2026-12");
    if (language === "ar") {
      await p.evaluate(() => {
        const key = "northline-bh-demo-v1",
          state = JSON.parse(String(localStorage.getItem(key)));
        state.settings.language = "ar";
        localStorage.setItem(key, JSON.stringify(state));
      });
      await p.reload();
      await expect(p.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(p.getByRole("heading", { name: "كل بنود الخطة" })).toBeVisible();
      await p.getByLabel("من", { exact: true }).fill("2026-09");
      await p.getByLabel("إلى", { exact: true }).fill("2026-12");
      // Everything the plan itself writes is translated; only names typed above stay English.
      const reading = await p.evaluate(() =>
        [...document.querySelectorAll('[data-testid="plan-cash-line"] [dir="auto"]')]
          .slice(0, 2)
          .map((node) => node.getBoundingClientRect().right),
      );
      expect(reading).toHaveLength(2);
      // In Arabic the name comes first from the right and its amount follows on the left.
      expect(reading[0]).toBeGreaterThan(reading[1] ?? Infinity);
      const text = await p.getByTestId("plan-to-pay").innerText();
      expect(text.replace(/Loan|BHD/g, "")).not.toMatch(/[A-Za-z]/);
    }
    await p.setViewportSize({ width: 360, height: 780 });
    await expect(p.getByTestId("plan-month-2026-12")).toBeVisible();
    await expect
      .poll(() => p.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(360);
    // Nothing inside the scrolling page is cut off either.
    expect(
      await p.evaluate(() => {
        const wide: string[] = [];
        for (const card of document.querySelectorAll('[data-testid^="plan-"]')) {
          const box = card.getBoundingClientRect();
          if (box.left < 0 || box.right > innerWidth || card.scrollWidth > card.clientWidth + 1)
            wide.push(String(card.getAttribute("data-testid")));
        }
        return wide;
      }),
    ).toEqual([]);
    expect(errors).toEqual([]);
  });
