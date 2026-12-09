import { expect, test } from "@playwright/test";

import { mockSupabase } from "./mock";

test("offers hold supplier and price, restock writes the log, and stock rows skip reorder status", async ({ page }) => {
  const mock = await mockSupabase(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("#/materials?item=m1");
  await page.getByRole("tab", { name: "Suppliers" }).click();
  const detail = page.getByTestId("material-detail");
  await expect(detail.getByText("Ideal Vent Supply")).toBeVisible();
  await expect(detail.getByText("CRBB")).toBeVisible();
  await expect(detail.getByTestId("ex-gst-price")).toContainText("$8.00 ex GST");
  await expect(detail).not.toContainText("Old Brand Co");
  await expect(detail).not.toContainText("Your price");
  await expect(detail).not.toContainText("PRINTED BLOCK");
  await expect(detail).not.toContainText("OLD-CODE");

  await page.getByRole("tab", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Specs" }).click();
  const specs = page.getByTestId("spec-list");
  await expect(specs).toContainText("150");
  await expect(specs).toContainText("Aluminium");
  await expect(specs).not.toContainText("Old Brand");
  await expect(specs).not.toContainText("PRINTED");
  await expect(specs).not.toContainText("99");

  await page.goto("#/inventory");
  const belowMin = page.getByRole("heading", { name: "Flexible duct 200" }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");
  await expect(belowMin).toBeVisible();
  await expect(belowMin).not.toContainText(/reorder/i);
  await expect(belowMin).not.toContainText("Below minimum");
  await expect(belowMin).not.toContainText("Suggested");

  const block = page.getByRole("heading", { name: "Test Block", exact: true }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");
  await block.getByTestId("needs-restock").click();
  await expect(block.getByTestId("needs-restock")).toHaveAttribute("data-flagged", "true");
  expect(mock.writes().some((line) => line === "POST restock_log")).toBe(true);
  expect(mock.writes().some((line) => line.includes("materials"))).toBe(false);
  const flagged = mock.payloads().find((item) => item.method === "POST" && item.table === "restock_log");
  expect(flagged?.body).toMatchObject({ material_id: "m1", restocked_at: null });

  await page.goto("#/materials?item=m1");
  await page.getByRole("button", { name: "Edit material" }).click();
  await expect(page.getByLabel("Location (optional)")).toHaveCount(0);
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page.getByText("Material updated")).toBeVisible();
  const saved = mock.payloads().find((item) => item.method === "PATCH" && item.table === "materials");
  const body = saved?.body as Record<string, unknown> | undefined;
  expect(body).toBeTruthy();
  expect(body && "location" in body).toBe(false);
  expect(body && "needs_restock" in body).toBe(false);
  expect(body?.min_stock).toBe(1);
  const writtenSpecs = body?.specs as Record<string, unknown>;
  expect(writtenSpecs.diameter_mm).toBe("150");
  expect(writtenSpecs.supplier).toBeUndefined();
  expect(writtenSpecs.supplier_code).toBeUndefined();
  expect(writtenSpecs.brand).toBeUndefined();
  expect(writtenSpecs.brand_supplier).toBeUndefined();
  expect(writtenSpecs.price_your).toBeUndefined();
  expect(writtenSpecs.price_ex_gst).toBeUndefined();
  expect(writtenSpecs.price_as_printed).toBeUndefined();
  expect(writtenSpecs.description_as_printed).toBeUndefined();
  expect(writtenSpecs.price_indoor_list).toBeUndefined();
});
