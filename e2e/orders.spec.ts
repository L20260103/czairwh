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
    await expect(page.getByTestId("order-chase")).toContainText("Chased 1 time");
    await page.screenshot({ path: `test-results/screens/orders-detail-${name}.png`, animations: "disabled" });
    await page.getByTestId("order-more").click();
    await expect(page.getByTestId("order-detail")).toContainText("JB11899");
  }
});

async function blockedReason(page: Page, testId: string): Promise<string> {
  const button = page.getByTestId(testId);
  await expect(button).toBeVisible();
  return button.evaluate((el) => {
    const box = el.getBoundingClientRect();
    if (box.width < 8 || box.height < 8) return "too small";
    const dock = document.querySelector("[data-testid='phone-chrome']");
    const dockBox = dock instanceof HTMLElement && getComputedStyle(dock).display !== "none" ? dock.getBoundingClientRect() : null;
    const samples: [number, number][] = [
      [box.left + box.width / 2, box.top + box.height / 2],
      [Math.min(box.right - 8, box.left + 12), box.bottom - 4],
      [Math.max(box.left + 8, box.right - 12), box.bottom - 4],
    ];
    for (const [x, y] of samples) {
      if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return "off screen";
      if (dockBox && y >= dockBox.top - 1) return "under the bottom bar";
      const target = document.elementFromPoint(x, y);
      if (!target || (target !== el && !el.contains(target))) {
        const label = target instanceof HTMLElement ? target.getAttribute("aria-label") || target.tagName : "nothing";
        return `covered by ${label}`;
      }
    }
    return "";
  });
}

test("recording a chase is visible and the chased list keeps open orders", async ({ page }) => {
  const mock = await mockSupabase(page);
  const layouts = [
    ["360", 360, 720, "dark"],
    ["412", 412, 915, "light"],
    ["760", 760, 900, "dark"],
    ["desktop", 1440, 900, "light"],
  ] as const;
  for (const [name, width, height, scheme] of layouts) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("#/orders?tab=sent");
    await page.getByTestId("order-filter-chased").click();
    await expect(page.getByTestId("order-filter-chased")).toHaveClass(/oui-chip-on/);
    await expect(page.getByTestId("order-row")).toHaveCount(1);
    await expect(page.getByTestId("order-row")).toContainText("PO-FOLLOW-1");
    await expect(page.getByTestId("order-chase-line")).toContainText("Chased 1 time");
    await expect(page.getByText("PO-FOLLOW-4")).toHaveCount(0);
    await page.screenshot({ path: `test-results/screens/orders-chased-list-${name}.png`, animations: "disabled" });
    await page.getByTestId("order-row").click();
    await expect(page.getByTestId("order-chase")).toContainText("Chased 1 time");
    await expect(page.getByTestId("order-chase")).toContainText("Last chased");
    for (const testId of ["order-confirm", "order-deliver", "order-chase-now", "order-cancel", "order-edit"]) {
      await expect.poll(() => blockedReason(page, testId)).toBe("");
    }
    if (width < 768) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const covered = await page.evaluate(() => {
        const more = document.querySelector("[data-testid='order-more']")?.getBoundingClientRect();
        const bar = document.querySelector("[data-testid='order-action-bar']")?.getBoundingClientRect();
        if (!more || !bar) return true;
        return more.bottom > bar.top + 1;
      });
      expect(covered).toBe(false);
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await page.screenshot({ path: `test-results/screens/orders-chased-detail-${name}.png`, animations: "disabled" });
  }

  await page.setViewportSize({ width: 360, height: 720 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("#/orders?id=so-soon");
  await expect(page.getByTestId("order-chase")).toHaveText("Not chased yet.");
  await expect.poll(() => blockedReason(page, "order-chase-now")).toBe("");
  await page.getByTestId("order-chase-now").click();
  await expect(page.getByTestId("order-chase")).toContainText("Chased 1 time");
  await expect(page.locator("[data-sonner-toast]").last()).toContainText("Chase recorded");
  await page.getByTestId("order-chase-now").click();
  await expect(page.getByTestId("order-chase")).toContainText("Chased 2 times");
  await expect.poll(() =>
    mock.payloads().filter((item) => item.method === "PATCH" && item.table === "supplier_orders").map((item) => item.body),
  ).toEqual([
    expect.objectContaining({ chase_count: 1 }),
    expect.objectContaining({ chase_count: 2 }),
  ]);
  const chasedAt = mock.payloads().filter((item) => item.method === "PATCH" && item.table === "supplier_orders").map((item) => (item.body as { last_chased_at?: string }).last_chased_at);
  expect(chasedAt.every((value) => typeof value === "string" && value.length > 10)).toBe(true);
  await page.getByTestId("order-detail").getByRole("button", { name: "Orders" }).click();
  const chasedCard = page.getByTestId("order-row").filter({ hasText: "PO-FOLLOW-2" });
  await expect(chasedCard.getByTestId("order-chase-line")).toContainText("Chased 2 times");
  await page.getByTestId("order-filter-chased").click();
  await expect(page.getByTestId("order-row")).toHaveCount(2);
  await expect(page.getByText("PO-FOLLOW-3")).toHaveCount(0);
  await expect(page.getByText("PO-FOLLOW-4")).toHaveCount(0);
  await page.getByTestId("order-filter-awaiting_reply").click();
  await expect(page.getByTestId("order-row").filter({ hasText: "PO-FOLLOW-2" })).toBeVisible();
  await page.getByTestId("order-filter-confirmed").click();
  await expect(page.getByTestId("order-row")).toHaveCount(1);
  await expect(page.getByTestId("order-row")).toContainText("PO-FOLLOW-3");
  await expect(page.getByTestId("order-row").getByTestId("order-chase-line")).toHaveCount(0);
  await page.getByTestId("order-filter-delivered").click();
  await expect(page.getByTestId("order-row")).toContainText("PO-FOLLOW-4");
  await expect(page.getByTestId("order-chase-line")).toContainText("Chased 2 times");
});
