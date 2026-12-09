import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

const placedReceipt = {
  id: "mv-shelf",
  at: "2026-12-01T00:00:00.000Z",
  type: "receipt",
  material_id: "m-shelf",
  quantity: 12,
  before_qty: 0,
  after_qty: 12,
  operator: "Jack Li",
  job_number: "",
  recipient: "",
  supplier_id: null,
  supplier_code: null,
  unit_price_ex_gst: null,
  placement_mode: "adjust",
  placement_qty: null,
  po_number: null,
  reference: "",
  notes: "",
  location_code: "A1-1",
};

const movedReceipt = {
  ...placedReceipt,
  id: "mv-moved",
  material_id: "m-moved",
};

async function ready(page: Page) {
  await page.waitForFunction(
    () => document.querySelector("nav[aria-label='Mobile'], aside") !== null || document.body.innerText.includes("Could not"),
    undefined,
    { timeout: 20000 },
  );
}

test("a receipt with no location can have its quantity corrected, and stock refreshes", async ({ page }) => {
  const mock = await mockSupabase(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("#/history");
  await ready(page);
  await page.getByLabel("Scan or search history").fill("CZ00001");
  await page.getByRole("button", { name: /Edit movement/ }).click();
  const quantity = page.getByTestId("movement-edit-quantity");
  await expect(quantity).toHaveValue("4");
  await expect(page.getByText("No location")).toBeVisible();
  await quantity.fill("6");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Movement updated")).toBeVisible();
  const history = page.getByRole("table", { name: "Stock history" });
  await expect(history.getByRole("cell", { name: "+6 piece" })).toBeVisible();
  await expect(history.getByText(/Qty corrected 4 -> 6/)).toBeVisible();

  const after = mock.snapshot();
  const names = (after.materials as { sku: string; name_en: string }[]).map((item) => `${item.sku}:${item.name_en}`);
  expect(names).toContain("CZ00001:Test Block");
  const movements = after.stock_movements as { id: string; material_id: string; quantity: number; notes: string }[];
  const corrected = movements.find((item) => item.id === "mv-m1");
  expect(corrected?.quantity).toBe(6);
  expect(corrected?.notes).toMatch(/Qty corrected 4 -> 6 on .+ by Jack Li/);
  const others = movements.filter((item) => item.id !== "mv-m1");
  expect(others.every((item) => !String(item.notes).includes("Qty corrected"))).toBe(true);
  expect(after.material_locations).toEqual([]);
  expect(mock.writes().filter((line) => line.startsWith("POST correct_movement_quantity"))).toHaveLength(1);
  expect(mock.writes().some((line) => /material_locations|PATCH stock_movements|POST stock_movements/.test(line))).toBe(false);

  await page.goto("#/inventory");
  await ready(page);
  await page.getByLabel("Scan or search inventory").fill("CZ00001");
  await expect(page.getByRole("row", { name: /Test Block/ })).toContainText("6");

  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto("#/materials?item=m1");
  await ready(page);
  await expect(page.getByTestId("detail-stock")).toContainText("6");
  await page.getByRole("tab", { name: "History" }).click();
  const productHistory = page.getByTestId("material-detail").locator("ul");
  await expect(productHistory.getByText("+6", { exact: false })).toBeVisible();
  await expect(productHistory.getByRole("button", { name: /Edit movement/ })).toBeVisible();
});

test("a shelf receipt changes that cell only, and a moved cell is refused", async ({ page }) => {
  const mock = await mockSupabase(page, {
    catalogue: [
      { id: "m-shelf", sku: "CZ00991", name_en: "Shelf collar" },
      { id: "m-moved", sku: "CZ00990", name_en: "Moved collar" },
    ],
    stockMovements: [placedReceipt, movedReceipt],
    placements: [
      { id: "pl-shelf", material_id: "m-shelf", location_code: "A1-1", quantity: 12, notes: null, created_at: "2026-12-01T00:00:00.000Z" },
      { id: "pl-moved", material_id: "m-moved", location_code: "A1-1", quantity: 1, notes: "left behind", created_at: "2026-12-01T00:00:00.000Z" },
    ],
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("#/history");
  await ready(page);
  await page.getByLabel("Scan or search history").fill("CZ00991");
  await page.getByRole("button", { name: /Edit movement/ }).click();
  await expect(page.getByTestId("movement-edit-quantity")).toHaveValue("12");
  await page.getByTestId("movement-edit-quantity").fill("10");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Movement updated")).toBeVisible();

  const saved = mock.snapshot();
  const shelf = (saved.material_locations as { id: string; quantity: number; notes: string | null }[]).find((item) => item.id === "pl-shelf");
  const moved = (saved.material_locations as { id: string; quantity: number; notes: string | null }[]).find((item) => item.id === "pl-moved");
  expect(shelf?.quantity).toBe(10);
  expect(moved?.quantity).toBe(1);
  expect(moved?.notes).toBe("left behind");
  const shelfMove = (saved.stock_movements as { id: string; quantity: number }[]).find((item) => item.id === "mv-shelf");
  const movedMove = (saved.stock_movements as { id: string; quantity: number }[]).find((item) => item.id === "mv-moved");
  expect(shelfMove?.quantity).toBe(10);
  expect(movedMove?.quantity).toBe(12);
  expect((saved.materials as { sku: string; name_en: string }[]).find((item) => item.sku === "CZ00991")?.name_en).toBe("Shelf collar");

  await page.getByLabel("Scan or search history").fill("CZ00990");
  await page.getByRole("button", { name: /Edit movement/ }).click();
  await page.getByTestId("movement-edit-quantity").fill("10");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("movement-edit-form").getByRole("alert")).toHaveText(
    "This cell only has 1. The correction would make it negative.",
  );
  const refused = mock.snapshot();
  expect((refused.stock_movements as { id: string; quantity: number }[]).find((item) => item.id === "mv-moved")?.quantity).toBe(12);
  expect((refused.material_locations as { id: string; quantity: number }[]).find((item) => item.id === "pl-moved")?.quantity).toBe(1);
});

test("the edit dialog fits a phone, a wide phone, a fold, and the desktop", async ({ page }) => {
  await mockSupabase(page);
  const sizes = [
    { name: "360x720", width: 360, height: 720 },
    { name: "412x915", width: 412, height: 915 },
    { name: "760x900", width: 760, height: 900 },
    { name: "1280x800", width: 1280, height: 800 },
  ];
  for (const size of sizes) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("#/history");
    await ready(page);
    await page.getByLabel("Scan or search history").fill("CZ00001");
    await page.getByRole("button", { name: /Edit movement/ }).click();
    const quantity = page.getByTestId("movement-edit-quantity");
    await expect(quantity).toBeVisible();
    await expect(quantity).toHaveValue("4");
    await expect(page.getByLabel("Operator")).toBeVisible();
    await expect(page.getByLabel("Notes")).toBeVisible();
    const box = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(box.scroll).toBeLessThanOrEqual(box.client + 1);
    await page.screenshot({ path: `test-results/edit-qty/${size.name}.png`, fullPage: false });
    await page.keyboard.press("Escape");
    await expect(quantity).toBeHidden();
  }
});
