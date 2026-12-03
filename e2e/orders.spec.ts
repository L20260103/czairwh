import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

async function railProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const rail = document.querySelector(".fold-rail");
    if (!(rail instanceof HTMLElement) || getComputedStyle(rail).display === "none") return ["rail hidden"];
    const problems: string[] = [];
    const box = rail.getBoundingClientRect();
    if (rail.scrollHeight - rail.clientHeight > 1) problems.push(`overflow ${rail.scrollHeight - rail.clientHeight}`);
    for (const link of rail.querySelectorAll("a")) {
      const item = link.getBoundingClientRect();
      const name = (link.textContent || "").trim();
      if (item.top < box.top - 1 || item.bottom > box.bottom + 1 || item.right > box.right + 1) problems.push(`${name} clipped`);
    }
    return problems;
  });
}

test("order follow-up lists the overdue reply first", async ({ page }) => {
  const mock = await mockSupabase(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("#/orders");
  const rows = page.getByTestId("order-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("PO-FOLLOW-1");
  await expect(rows.first()).toContainText("JB11899");
  await expect(rows.first()).toHaveAttribute("data-overdue", "true");
  await expect(rows.nth(1)).toContainText("PO-FOLLOW-2");
  await page.getByTestId("order-filter-confirmed").click();
  await expect(page.getByTestId("order-row")).toHaveCount(1);
  await expect(page.getByTestId("order-row")).toContainText("PO-FOLLOW-3");
  await page.getByTestId("order-filter-awaiting_reply").click();
  await page.getByTestId("order-confirm").first().click();
  await expect.poll(() => mock.writes().some((line) => line.startsWith("PATCH supplier_orders"))).toBe(true);
  await page.getByTestId("order-new").click();
  await expect(page.getByTestId("order-form")).toBeVisible();
  await expect(page.getByTestId("order-reply-time")).toHaveValue("09:00");
  await page.getByTestId("order-reply-on").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/screens/orders-form-phone.png", animations: "disabled" });
});

test("order screenshots", async ({ page }) => {
  await mockSupabase(page);
  for (const [name, width, height] of [
    ["phone", 390, 844],
    ["fold", 829, 690],
    ["desktop", 1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("#/orders");
    await expect(page.getByText("PO-FOLLOW-1")).toBeVisible();
    if (width === 829) expect(await railProblems(page)).toEqual([]);
    await page.screenshot({ path: `test-results/screens/orders-list-${name}.png`, animations: "disabled" });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("#/orders?id=so-overdue");
  await expect(page.getByTestId("order-chase")).toContainText("Chased 1 time");
  await page.screenshot({ path: "test-results/screens/orders-detail-phone.png", animations: "disabled" });
});
