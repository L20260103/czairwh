import { expect, test } from "@playwright/test";

import { mockSupabase } from "./mock";

const catalogue = [
  { id: "tee15", sku: "CZ00169", name_en: "PVC Equal Tee-15mm", name_zh: "PVC Equal Tee-15mm" },
  { id: "tee20", sku: "CZ00170", name_en: "PVC Equal Tee-20mm", name_zh: "PVC Equal Tee-20mm" },
  { id: "drain", sku: "CZ02179", name_en: "AC&R PVC Drain Pipe (3.9m)-20mm" },
  { id: "socket", sku: "CZ00143", name_en: "PVC D/enc Socket-15mm" },
  { id: "copper", sku: "CZ00888", name_en: "Copper elbow", name_zh: "紫铜弯头" },
  { id: "old", sku: "CZ00999", name_en: "PVC Equal Tee-obsolete", active: false },
  { id: "bar", sku: "CZ00777", name_en: "Scan only widget", supplier_code: "BARCODE77" },
];

async function searchHeader(page: import("@playwright/test").Page, query: string) {
  const box = page.getByRole("search").getByLabel("Search SKU, name or scan barcode");
  await box.fill(query);
  await box.press("Enter");
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockSupabase(page, { catalogue });
});

test("the inventory list stays on stocked materials until someone searches", async ({ page }) => {
  await page.goto("#/inventory");
  await expect(page.getByRole("table", { name: "Inventory" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Inventory" })).toContainText("Test Block");
  await expect(page.getByRole("table", { name: "Inventory" })).not.toContainText("PVC Equal Tee");
});

test("the header search finds active materials that have never been stocked", async ({ page }) => {
  await page.goto("#/");
  await expect(page.getByRole("search").getByLabel("Search SKU, name or scan barcode")).toBeVisible();

  await searchHeader(page, "PVC Equal Tee");
  const table = page.getByRole("table", { name: "Inventory" });
  await expect(table).toContainText("PVC Equal Tee-15mm");
  await expect(table).toContainText("PVC Equal Tee-20mm");
  await expect(table).not.toContainText("PVC Equal Tee-obsolete");

  await searchHeader(page, "tee 15");
  await expect(table).toContainText("PVC Equal Tee-15mm");
  await expect(table).not.toContainText("PVC Equal Tee-20mm");

  await searchHeader(page, "AC&R drain 20mm");
  await expect(table).toContainText("AC&R PVC Drain Pipe (3.9m)-20mm");

  await searchHeader(page, "D/enc socket");
  await expect(table).toContainText("PVC D/enc Socket-15mm");

  await searchHeader(page, "紫铜弯头");
  await expect(table).toContainText("Copper elbow");

  await searchHeader(page, "CZ00170");
  await expect(table).toContainText("PVC Equal Tee-20mm");

  await searchHeader(page, "BARCODE77");
  await expect(table).toContainText("Scan only widget");
});

test("stock search uses the same word match for an unstocked material", async ({ page }) => {
  await page.goto("#/move");
  await page.getByLabel("Scan or search a material").fill("tee 15");
  const matches = page.getByRole("list", { name: "Material matches" });
  await expect(matches).toContainText("PVC Equal Tee-15mm");
  await expect(matches).not.toContainText("PVC Equal Tee-20mm");
  await expect(matches).not.toContainText("PVC Equal Tee-obsolete");
});
