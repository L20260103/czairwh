import type { Page, Route } from "@playwright/test";

const now = "2026-01-01T00:00:00.000Z";

const tables: Record<string, unknown[]> = {
  categories: [{ id: "c1", name_zh: "", name_en: "Ducting", parent_id: null, sort_order: 1, created_at: now }],
  materials: [
    {
      id: "m1",
      sku: "CZ00001",
      cz_code: "CZ00001",
      name_zh: "",
      name_en: "Test Block",
      category_id: "c1",
      unit: "piece",
      location: "",
      min_stock: 1,
      active: true,
      note: "",
      created_at: now,
      specs: {},
      needs_restock: false,
    },
  ],
  suppliers: [{ id: "s1", name: "Ideal", contact: "", notes: "", updated_at: now }],
  supplier_products: [
    {
      id: "o1",
      material_id: "m1",
      supplier_id: "s1",
      supplier_code: "CRBB",
      supplier_product_name: "Block",
      price_ex_gst: 8,
      currency: "AUD",
      notes: "",
      updated_at: now,
    },
  ],
  stock_movements: [
    {
      id: "mv1",
      at: now,
      type: "receipt",
      material_id: "m1",
      quantity: 4,
      before_qty: 0,
      after_qty: 4,
      operator: "Jack Li",
      job_number: "",
      recipient: "",
      supplier_id: "s1",
      reference: "",
      notes: "",
      location_code: "",
    },
  ],
  employees: [{ id: "e1", name: "Jack Li", active: true, sort_order: 1, created_at: now }],
  app_settings: [{ setting_key: "common_items", setting_value: [] }],
  restock_log: [],
  storage_locations: [{ code: "A1-1", zone: "A", bay: "A", col: 1, level: 1, sort: 1, notes: "" }],
  material_locations: [],
};

function tableFrom(url: URL): string {
  const parts = url.pathname.split("/");
  return parts[parts.length - 1] ?? "";
}

/** Answers Supabase from memory. Nothing is sent to the live project. */
export async function mockSupabase(page: Page) {
  const writes: string[] = [];
  await page.route("**://*.supabase.co/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.pathname.includes("/rest/v1/")) {
      await route.fulfill({ status: 200, body: "{}" });
      return;
    }
    const table = tableFrom(url);
    const method = request.method();
    if (method === "GET" || method === "HEAD") {
      const rows = tables[table] ?? [];
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "content-range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` },
        body: JSON.stringify(rows),
      });
      return;
    }
    writes.push(`${method} ${table}`);
    const body = request.postDataJSON() as Record<string, unknown> | null;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify(body ?? { id: "new" }),
    });
  });
  return {
    writes: () => writes.slice(),
  };
}
