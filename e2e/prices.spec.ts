import { expect, test } from "@playwright/test";

import { mockSupabase } from "./mock";

test("prices show ex GST and the inc GST amount", async ({ page }) => {
  await mockSupabase(page);
  for (const [width, height, name] of [
    [390, 844, "phone"],
    [829, 690, "fold"],
    [1440, 900, "desktop"],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("#/materials");
    const row = page.getByTestId("catalogue-row").filter({ hasText: "Test Block", visible: true });
    await expect(row).toBeVisible();
    await expect(row).toContainText("$8.00 ex GST");
    await expect(row).toContainText("$8.80 inc GST");
    if (width >= 1024) await expect(page.getByRole("columnheader", { name: "Price (ex GST)" })).toBeVisible();
    await page.screenshot({ path: `test-results/screens/prices-list-${name}.png`, animations: "disabled" });
    await row.getByRole("button", { name: /Test Block/ }).click();
    const detail = page.getByTestId("material-detail");
    const suppliers = detail.getByRole("tab", { name: "Suppliers" });
    if (width < 1024) {
      await expect(suppliers).toBeVisible();
      await suppliers.click();
    }
    await expect(detail).toContainText("$8.00 ex GST");
    await expect(detail).toContainText("$8.80 inc GST");
    await page.screenshot({ path: `test-results/screens/prices-detail-${name}.png`, animations: "disabled" });
  }
});
