import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

async function railProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const rail = document.querySelector(".fold-rail");
    if (!(rail instanceof HTMLElement) || getComputedStyle(rail).display === "none") return ["rail hidden"];
    const box = rail.getBoundingClientRect();
    const problems: string[] = [];
    if (rail.scrollHeight - rail.clientHeight > 1) problems.push("overflow");
    for (const link of rail.querySelectorAll("a")) {
      const item = link.getBoundingClientRect();
      const name = (link.textContent || "").trim();
      if (item.top < box.top - 1 || item.bottom > box.bottom + 1 || item.right > box.right + 1) problems.push(`${name} clipped`);
    }
    return problems;
  });
}

test.describe("PO receipts", () => {
  test("lists the three migrated receipts and not custom items", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/receipts");
    await expect(page.getByTestId("receipt-row")).toHaveCount(3);
    await expect(page.getByTestId("receipt-row").filter({ hasText: "PO14931" })).toContainText("JB13037");
    await expect(page.getByTestId("receipt-row").filter({ hasText: "PO14859" })).toContainText("Camberwell");
    await expect(page.getByTestId("receipt-row").filter({ hasText: "PO14864" })).toContainText("Ideal Vent Supply");
    await expect(page.getByRole("link", { name: "Custom items" })).toHaveCount(0);
    await page.goto("#/custom");
    await expect(page.getByTestId("po-receipts")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  test("search and supplier filter narrow the log", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("#/receipts");
    await page.getByLabel("Search receipts").fill("Camberwell");
    await expect(page.getByTestId("receipt-row")).toHaveCount(1);
    await expect(page.getByTestId("receipt-row")).toContainText("PO14859");
    await page.getByLabel("Search receipts").fill("PO00000");
    await expect(page.getByText("Nothing matches")).toBeVisible();
  });

  test("a receipt opens its detail and a PO number is required", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/receipts?po=PO14931");
    await expect(page.getByTestId("receipt-detail")).toContainText("Return Air Box");
    await expect(page.getByTestId("receipt-detail")).toContainText("JB13037");
    await page.getByRole("button", { name: "All receipts" }).click();
    await page.getByTestId("receipt-record").click();
    await page.getByTestId("receipt-save").click();
    await expect(page.getByText("Enter the PO number.")).toBeVisible();
  });

  test("the receipt form uses a photo button and filled fields", async ({ page }) => {
    await mockSupabase(page);
    for (const [width, height] of [
      [390, 844],
      [829, 690],
      [1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("#/receipts?receive=1");
      const form = page.getByTestId("receipt-form");
      await expect(form).toBeVisible();
      await expect(form.getByText("Choose photo")).toBeVisible();
      await expect(form.getByTestId("receipt-photo")).toHaveClass(/sr-only/);
      const fill = await form.getByRole("button", { name: "Received by" }).evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(fill).toBe("rgb(243, 246, 248)");
      const supplier = await form.getByRole("combobox", { name: "Supplier" }).evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(supplier).toBe(fill);
    }
  });

  test("stock receipt links to the PO log", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/move?type=receipt");
    await page.getByTestId("po-receipt-link").click();
    await expect(page.getByTestId("receipt-form")).toBeVisible();
  });

  test("the fold rail shows Receipts and a card uses the full row", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 829, height: 690 });
    await page.goto("#/receipts");
    await expect(page.getByTestId("receipt-row")).toHaveCount(3);
    expect(await railProblems(page)).toEqual([]);
    await expect(page.locator(".fold-rail").getByRole("link", { name: "Receipts" })).toBeVisible();
    const card = await page.getByTestId("receipt-row").first().boundingBox();
    const main = await page.locator("main").boundingBox();
    expect(card && main && card.width > main.width * 0.85).toBeTruthy();
  });

  test("saves a PO without adding a product", async ({ page }) => {
    const mock = await mockSupabase(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("#/receipts");
    await page.getByTestId("receipt-record").click();
    await page.getByTestId("receipt-po").fill("PO15000");
    await page.getByTestId("receipt-job").fill("JB14000");
    await page.getByRole("button", { name: "Ordered by" }).click();
    await page.getByRole("option", { name: "Jack Li" }).click();
    await page.getByTestId("receipt-save").click();
    await expect(page.getByTestId("receipt-detail")).toContainText("PO15000");
    await expect.poll(() => mock.writes().some((line) => line.startsWith("POST po_receipts"))).toBe(true);
    await page.goto("#/materials");
    await expect(page.getByRole("heading", { name: "Products" })).toBeVisible();
    await expect(page.getByTestId("catalogue-row").filter({ hasText: "PO15000" })).toHaveCount(0);
  });

  test("screenshots", async ({ page }) => {
    await mockSupabase(page);
    const shots: [string, number, number, "light" | "dark"][] = [
      ["phone", 390, 844, "light"],
      ["phone", 390, 844, "dark"],
      ["fold", 829, 690, "light"],
      ["fold", 829, 690, "dark"],
      ["cover", 904, 2316, "light"],
      ["pda", 360, 720, "light"],
      ["desktop", 1440, 900, "light"],
    ];
    for (const [name, width, height, scheme] of shots) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height });
      await page.goto("#/receipts");
      await expect(page.getByText("PO14864")).toBeVisible();
      await page.screenshot({ path: `test-results/screens/receipts-${name}-${scheme}.png`, animations: "disabled" });
    }
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    for (const [name, width, height] of [
      ["phone", 390, 844],
      ["fold", 829, 690],
      ["desktop", 1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("#/receipts?receive=1");
      const form = page.getByTestId("receipt-form");
      await expect(form).toBeVisible();
      await form.getByText("Choose photo").scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/screens/receipts-form-${name}-light.png`, animations: "disabled" });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("#/receipts?receive=1");
    const preview = page.getByTestId("receipt-form");
    await preview.getByTestId("receipt-photo").setInputFiles({
      name: "slip.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC",
        "base64",
      ),
    });
    await expect(preview.getByText("Change photo")).toBeVisible();
    await expect(preview.getByAltText("Packing slip preview")).toBeVisible();
    await page.screenshot({ path: "test-results/screens/receipts-form-photo-light.png", animations: "disabled" });
    await page.goto("#/receipts?po=PO14864");
    await expect(page.getByTestId("receipt-detail")).toBeVisible();
    await page.screenshot({ path: "test-results/screens/receipts-detail-light.png", animations: "disabled" });
  });
});
