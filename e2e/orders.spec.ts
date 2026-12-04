import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

async function railProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const rail = document.querySelector(".fold-rail");
    if (!(rail instanceof HTMLElement) || getComputedStyle(rail).display === "none") return ["rail hidden"];
    const problems: string[] = [];
    rail.scrollTop = rail.scrollHeight;
    const box = rail.getBoundingClientRect();
    const last = [...rail.querySelectorAll("a")].at(-1);
    if (!last) problems.push("no links");
    else {
      const item = last.getBoundingClientRect();
      const name = (last.textContent || "").trim();
      if (item.height < 8 || item.top < box.top - 2 || item.bottom > box.bottom + 2 || item.right > box.right + 2) problems.push(`${name} not reachable`);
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
  await expect(rows.first()).toContainText("Ideal Vent Supply");
  await expect(rows.first()).toContainText("Ordered by Jack Li");
  await expect(rows.first()).toContainText("Awaiting reply");
  await expect(rows.first()).toContainText("Reply late");
  await expect(rows.first()).not.toContainText("Overdue");
  await expect(rows.first()).not.toContainText("JB11899");
  await expect(rows.first()).not.toContainText("Needs restock");
  await expect(rows.first()).toHaveAttribute("data-overdue", "false");
  await expect(rows.first()).toHaveAttribute("data-reply-late", "true");
  await expect(page.getByTestId("order-confirm")).toHaveCount(0);
  await expect(rows.nth(1)).toContainText("PO-FOLLOW-2");
  await page.getByTestId("order-filter-confirmed").click();
  await expect(page.getByTestId("order-row")).toHaveCount(1);
  await expect(page.getByTestId("order-row")).toContainText("PO-FOLLOW-3");
  await page.getByTestId("order-filter-awaiting_reply").click();
  await rows.first().click();
  await page.getByTestId("order-confirm").click();
  await expect.poll(() => mock.writes().some((line) => line.startsWith("PATCH supplier_orders"))).toBe(true);
  await page.getByTestId("order-detail").getByRole("button", { name: "Orders" }).click();
  await page.getByTestId("order-new").click();
  await expect(page.getByTestId("order-form")).toBeVisible();
  await expect(page.getByTestId("order-reply-time")).toHaveValue("09:00");
  await page.getByTestId("order-reply-on").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/screens/orders-form-phone.png", animations: "disabled" });
});

async function expectSegmentThumb(page: Page) {
  await page.waitForTimeout(350);
  const delta = await page.getByTestId("order-segments").evaluate((root) => {
    const thumb = root.querySelector(".order-segments-thumb");
    const active = root.querySelector("[aria-selected='true']");
    if (!(thumb instanceof HTMLElement) || !(active instanceof HTMLElement)) return 99;
    const pill = thumb.getBoundingClientRect();
    const text = active.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(active);
    const ink = range.getBoundingClientRect();
    return Math.max(Math.abs(pill.left - text.left), Math.abs(pill.right - text.right), Math.abs((ink.left + ink.right) / 2 - (pill.left + pill.right) / 2));
  });
  expect(delta).toBeLessThan(2);
}

test("orders and receipts share one menu entry", async ({ page }) => {
  await mockSupabase(page);
  await page.setViewportSize({ width: 829, height: 690 });
  await page.goto("#/orders?tab=receipts");
  await expectSegmentThumb(page);
  await page.getByTestId("order-tab-sent").click();
  await expectSegmentThumb(page);
  for (const [name, width, height] of [
    ["phone", 412, 915],
    ["desktop", 1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("#/orders?tab=sent");
    await expect(page.getByTestId("order-tab-sent")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("orders-subtitle")).toHaveText("Orders we sent");
    await expectSegmentThumb(page);
    await expect(page.getByTestId("supplier-orders")).toBeVisible();
    await expect(page.getByRole("link", { name: "Receipts History (For Orders)" })).toHaveCount(0);
    await page.screenshot({ path: `test-results/screens/orders-sent-${name}.png`, animations: "disabled" });
    if (name === "desktop") {
      await page.screenshot({ path: "test-results/screens/orders-nav-desktop.png", animations: "disabled" });
    } else {
      await page.getByRole("button", { name: "More" }).click();
      await expect(page.getByRole("link", { name: "Orders" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Receipts History (For Orders)" })).toHaveCount(0);
      await page.screenshot({ path: "test-results/screens/orders-nav-phone.png", animations: "disabled" });
      await page.getByRole("button", { name: "Close" }).click();
      await expect(page.getByRole("dialog")).toBeHidden();
    }
    await page.goto("#/orders?tab=receipts");
    await expect(page.getByTestId("order-tab-receipts")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("orders-subtitle")).toHaveText("Goods that have arrived. Stock unchanged.");
    await expectSegmentThumb(page);
    await page.getByTestId("order-tab-sent").click();
    await expectSegmentThumb(page);
    await page.getByTestId("order-tab-receipts").click();
    await expectSegmentThumb(page);
    await page.goto("#/receipts");
    await expect(page).toHaveURL(/tab=receipts/);
    await expect(page.getByTestId("order-tab-receipts")).toHaveAttribute("aria-selected", "true");
    await expectSegmentThumb(page);
    await expect(page.getByTestId("receipt-row").first()).toBeVisible();
    await page.screenshot({ path: `test-results/screens/orders-receipts-${name}.png`, animations: "disabled" });
  }
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto("#/receipts?po=PO14931");
  await expect(page.getByTestId("receipt-detail")).toBeVisible();
  await page.getByTestId("receipt-detail").getByRole("button", { name: "Receipts" }).click();
  await expect(page.getByTestId("order-tab-receipts")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("receipt-row").first()).toBeVisible();
});

test("order screenshots", async ({ page }) => {
  await mockSupabase(page);
  for (const [name, width, height] of [
    ["cover", 344, 882],
    ["phone", 412, 915],
    ["fold", 829, 690],
    ["desktop", 1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("#/orders");
    await expect(page.getByText("PO-FOLLOW-1")).toBeVisible();
    const radius = await page.getByTestId("order-row").first().evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
    expect(radius).toBe("22px");
    if (width === 829) expect(await railProblems(page)).toEqual([]);
    await page.screenshot({ path: `test-results/screens/orders-list-${name}.png`, animations: "disabled" });
  }
  for (const [name, width, height] of [
    ["cover", 344, 882],
    ["fold", 829, 690],
    ["desktop", 1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("#/orders");
    await page.goto("#/orders?id=so-overdue");
    await expect(page.getByTestId("order-detail").getByTestId("order-due")).toContainText("9 Dec, 09:00");
    await expect(page.getByTestId("order-chase")).toHaveCount(0);
    await page.screenshot({ path: `test-results/screens/orders-detail-${name}.png`, animations: "disabled" });
    await page.getByTestId("order-more").click();
    await expect(page.getByTestId("order-chase")).toContainText("Chased 1 time");
    await expect(page.getByTestId("order-detail")).toContainText("JB11899");
  }
});
