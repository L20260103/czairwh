import { expect, test } from "@playwright/test";

import { mockSupabase } from "./mock";

test("the material unit list offers pack after pair and does not write stock", async ({ page }) => {
  const mock = await mockSupabase(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("#/materials");
  await expect(page.getByRole("table", { name: "Products" }).getByTestId("catalogue-row").first()).toBeVisible();

  await page.getByRole("button", { name: "Add material" }).click();
  await expect(page.getByRole("heading", { name: "Add material" })).toBeVisible();
  await page.locator("#unit").click();

  const options = page.getByRole("option");
  const labels = (await options.allTextContents()).map((label) => label.trim());
  const pair = labels.findIndex((label) => label.startsWith("pair"));
  const pack = labels.findIndex((label) => label.startsWith("pack"));
  expect(pair).toBeGreaterThanOrEqual(0);
  expect(pack).toBe(pair + 1);
  await expect(options.filter({ hasText: "pack · Whole number" })).toBeVisible();
  await expect(options.filter({ hasText: "box · Whole number" })).toBeVisible();

  await options.filter({ hasText: "pack · Whole number" }).click();
  await expect(page.locator("#unit")).toContainText("pack");
  expect(mock.writes()).toEqual([]);
});

test("an unknown stored unit still opens the catalogue and shows the raw text", async ({ page }) => {
  const mock = await mockSupabase(page, {
    catalogue: [
      { id: "m-pack", sku: "CZ00901", name_en: "Pack tape", unit: "pack" },
      { id: "m-crate", sku: "CZ00902", name_en: "Crate fitting", unit: "crate" },
    ],
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("#/materials?q=Crate%20fitting");
  await expect(page.getByRole("alert")).toHaveCount(0);
  const crate = page.getByTestId("catalogue-row").filter({ hasText: "Crate fitting" });
  await expect(crate).toBeVisible();
  await expect(crate).toContainText("0 crate");
  await page.goto("#/materials?q=Pack%20tape");
  const pack = page.getByTestId("catalogue-row").filter({ hasText: "Pack tape" });
  await expect(pack).toBeVisible();
  await expect(pack).toContainText("0 pack");
  expect(mock.writes()).toEqual([]);
});
