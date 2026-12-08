import { expect, test } from "@playwright/test";

import { mockSupabase } from "./mock";

test("a receipt is one insert and shows the balance the database returned", async ({ page }) => {
  const mock = await mockSupabase(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("#/move?type=receipt&material=m1");
  await expect(page.getByTestId("selected-material")).toContainText("Test Block");

  await page.getByLabel("Quantity").fill("2");
  await page.locator("#movement-supplier").click();
  await page.getByRole("option", { name: /Ideal Vent Supply/ }).click();
  await expect(page.getByTestId("receipt-supplier-code")).toHaveValue("CRBB");
  await expect(page.getByTestId("receipt-unit-price")).toHaveValue("8");
  await page.getByTestId("receipt-unit-price").fill("9.50");
  await page.locator("#movement-location").click();
  await page.getByRole("option", { name: "A1-1", exact: true }).click();
  await page.getByLabel("Notes (optional)").fill("db-balance");
  await page.getByTestId("submit-movement").click();

  await expect(page.getByText("Receipt saved: 2. On hand 70 → 72")).toBeVisible();
  const posts = mock.payloads().filter((entry) => entry.method === "POST" && entry.table === "stock_movements");
  expect(posts).toHaveLength(1);
  const body = posts[0]?.body as Record<string, unknown>;
  expect(body.supplier_id).toBe("s1");
  expect(body.supplier_code).toBe("CRBB");
  expect(body.unit_price_ex_gst).toBe(9.5);
  expect(body.placement_mode).toBe("adjust");
  expect(body.location_code).toBe("A1-1");
  expect(body.quantity).toBe(2);
  expect(body.before_qty).toBe(4);
  expect(body.after_qty).toBe(6);
  expect(mock.writes().some((line) => /material_locations|app_settings|supplier_products/.test(line))).toBe(false);
});

test("a cell refusal from the database is shown on the form", async ({ page }) => {
  const mock = await mockSupabase(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("#/move?type=issue&material=m1");
  await expect(page.getByTestId("selected-material")).toContainText("Test Block");
  await page.getByLabel("Quantity").fill("1");
  await page.getByLabel("Job").fill("J-2401");
  await page.getByRole("button", { name: "Recipient" }).click();
  await page.getByRole("option", { name: "Sam Sun" }).click();
  await page.getByLabel("Notes (optional)").fill("reject-cell");
  await page.getByTestId("submit-movement").click();
  await expect(page.locator("form").getByRole("alert")).toHaveText("This cell only has 1. That is too much to issue.");
  expect(mock.writes().filter((line) => line.startsWith("POST stock_movements"))).toHaveLength(1);
  expect(mock.writes().some((line) => /material_locations|app_settings/.test(line))).toBe(false);
});
