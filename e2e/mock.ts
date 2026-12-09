import type { Page, Route } from "@playwright/test";

import { quantityCorrectionLine } from "../src/lib/inventory/inventory";

const now = new Date().toISOString();
const yesterday = new Date(Date.now() - 86_400_000).toISOString();

const NAMES = [
  ["m1", "CZ00001", "Test Block", "c1", "piece", 4, 1, "A1-1", false],
  ["m2", "CZ00002", "Firebreak Flex Duct R1.0 6m x 150mm", "c1", "metre", 24, 10, "A1-2", false],
  ["m3", "CZ00003", "Flexible duct 200", "c1", "metre", 8, 10, "A1-3", true],
  ["m4", "CZ00004", "Rigid duct 150", "c1", "length", 16, 4, "A2-1", false],
  ["m5", "CZ00005", "Firebreak Flex Duct R1.0 6m x 200mm", "c2", "piece", 30, 6, "B1-1", false],
  ["m6", "CZ00006", "Elbow 45 150", "c2", "piece", 2, 6, "B1-2", true],
  ["m7", "CZ00007", "Y branch 150", "c2", "piece", 11, 2, "B1-3", false],
  ["m8", "CZ00008", "Joiner 150", "c2", "piece", 40, 8, "B2-1", false],
  ["m9", "CZ00009", "Damper 150", "c2", "piece", 5, 2, "B2-2", false],
  ["m10", "CZ00010", "Grille 300x150", "c2", "piece", 7, 2, "B2-3", false],
  ["m11", "CZ00011", "Firebreak Flex Duct R1.0 6m x 250mm", "c3", "roll", 14, 4, "C1-1", false],
  ["m12", "CZ00012", "Duct tape", "c3", "roll", 1, 4, "C1-1", true],
  ["m13", "CZ00013", "Cable ties 200", "c3", "box", 22, 5, "C1-2", false],
  ["m14", "CZ00014", "Mastic sealant", "c3", "piece", 9, 3, "C1-2", false],
  ["m15", "CZ00015", "Hangar strap", "c3", "roll", 6, 2, "C1-3", false],
  ["m16", "CZ00016", "Screws 10g", "c3", "box", 3, 2, "C2-1", false],
  ["m17", "CZ00017", "Wall bracket", "c2", "pair", 12, 4, "B3-1", false],
  ["m18", "CZ00018", "Canvas connector", "c1", "piece", 18, 4, "A3-1", false],
  ["m19", "CZ00019", "Reducer 200-150", "c2", "piece", 0, 2, "B3-2", true],
  ["m20", "CZ00020", "Cap 150", "c2", "piece", 15, 4, "B3-3", false],
  ["m21", "CZ00021", "Worm drive clamp", "c3", "piece", 48, 10, "C2-2", false],
  ["m22", "CZ00022", "Spin-in collar", "c2", "piece", 6, 2, "B4-1", false],
] as const;

function palletCells(bay: string, zone: string, levels: number, sortBase: number, notes: Record<string, string> = {}) {
  const rows = [];
  for (let col = 1; col <= 2; col += 1) {
    for (let level = 1; level <= levels; level += 1) {
      const code = `${bay}${col}-${level}`;
      rows.push({ code, zone, bay, col, level, sort: sortBase + col * 10 + level, notes: notes[code] ?? "" });
    }
  }
  return rows;
}

const seedTables: Record<string, unknown[]> = {
  categories: [
    { id: "c1", name_zh: "", name_en: "Ducting", parent_id: null, sort_order: 1, created_at: now },
    { id: "c2", name_zh: "", name_en: "Fittings", parent_id: null, sort_order: 2, created_at: now },
    { id: "c3", name_zh: "", name_en: "Consumables", parent_id: null, sort_order: 3, created_at: now },
  ],
  materials: NAMES.map(([id, sku, name, category, unit, onHand, min, location, restock]) => ({
    id,
    sku,
    cz_code: sku,
    name_zh: "",
    name_en: name,
    category_id: category,
    unit,
    location,
    min_stock: min,
    active: true,
    note: "",
    created_at: now,
    specs:
      id === "m1"
        ? {
            diameter_mm: "150",
            length_m: "6",
            r_value: "1.0",
            material: "Aluminium",
            colour: "Mill finish",
            wall_mm: "0.5",
            insulation: "Glasswool",
            jacket: "Reinforced aluminium",
            operating_temp: "-20 to 80 C",
            fire_rating: "Non-combustible core",
            standard: "AS 4254.1",
            joining: "Draw band and sealant",
            support: "Every 1.5 m",
            pressure: "Positive and negative 500 Pa",
            velocity: "15 m/s",
            weight_kg: "1.2",
            carton_qty: "4",
            country: "Australia",
            zz_scroll_marker: "Scroll marker zeta",
            supplier: "Old Brand Co",
            supplier_code: "OLD-CODE",
            brand: "Old Brand Co",
            brand_supplier: "Old Brand Co",
            price_your: "99",
            price_ex_gst: "12",
            price_as_printed: "99",
            description_as_printed: "PRINTED BLOCK",
            price_indoor_list: "80",
          }
        : {},
    needs_restock: restock,
  })),
  suppliers: [{ id: "s1", name: "Ideal Vent Supply", contact: "", notes: "", updated_at: now }],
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
  stock_movements: NAMES.flatMap(([id, , , , , onHand], index) => {
    const issuedToday = index === 1 || index === 4 || index === 10;
    const rows = [
      {
        id: `mv-${id}`,
        at: yesterday,
        type: "receipt",
        material_id: id,
        quantity: onHand + (issuedToday ? 1 : 0),
        before_qty: 0,
        after_qty: onHand + (issuedToday ? 1 : 0),
        operator: "Jack Li",
        job_number: "",
        recipient: "",
        supplier_id: "s1",
        reference: "",
        notes: "",
        location_code: "",
      },
    ];
    if (issuedToday) {
      rows.push({
        id: `iss-${id}`,
        at: now,
        type: "issue",
        material_id: id,
        quantity: 1,
        before_qty: onHand + 1,
        after_qty: onHand,
        operator: "Jack Li",
        job_number: "J-2401",
        recipient: "Sam Sun",
        supplier_id: null,
        reference: "",
        notes: "",
        location_code: "",
      });
    }
    return rows;
  }),
  employees: [
    { id: "e1", name: "Jack Li", active: true, sort_order: 1, created_at: now },
    { id: "e2", name: "Sam Sun", active: true, sort_order: 2, created_at: now },
  ],
  po_receipts: [
    {
      id: "pr1",
      po_number: "PO14931",
      supplier_id: "s1",
      job_number: "JB13037",
      ordered_by: null,
      site_address: "",
      received_on: "2026-12-02",
      operator: "Jack Li",
      items: "Return Air Box 790L x 440W x 300D, 5mm insulation, 1 x D300 pop-fit (custom)",
      slip_note: "",
      photo_path: "",
      created_at: "2026-12-02T03:02:02.687Z",
    },
    {
      id: "pr2",
      po_number: "PO14859",
      supplier_id: "s1",
      job_number: "",
      ordered_by: null,
      site_address: "33 King St, Camberwell",
      received_on: "2026-12-02",
      operator: "Jack Li",
      items: "1000 x 210 RA box, 2 x 250 pop, 100mm deep, with filter (custom)",
      slip_note: "",
      photo_path: "",
      created_at: "2026-12-02T03:02:02.687Z",
    },
    {
      id: "pr3",
      po_number: "PO14864",
      supplier_id: "s1",
      job_number: "JB11772",
      ordered_by: null,
      site_address: "",
      received_on: "2026-12-02",
      operator: "Jack Li",
      items: "Aluminium Flexible 150mm 6m (carton of 12, AFLEXD1506); 3 x standard WPL 200x200; 3 x standard Cushion box 200x200 D150 (suit 200x200 WPL)",
      slip_note: "Ideal Vent packing slip Doc 10985, INV2611117709, slip dated 1/12/2026",
      location: "L1-3/L2-3",
      photo_path: "",
      created_at: "2026-12-02T04:55:31.955Z",
    },
    {
      id: "pr4",
      po_number: "PO14866",
      supplier_id: "s1",
      job_number: "JB17028",
      ordered_by: null,
      site_address: "34 Nicholas Street, Ashburton VIC 3147",
      received_on: "2026-12-02",
      operator: "Jack Li",
      items: "",
      slip_note: "Daikin delivery note",
      photo_path: "",
      created_at: "2026-12-02T05:50:01.299Z",
    },
    {
      id: "pr5",
      po_number: "PO14391",
      supplier_id: null,
      job_number: "JB11899",
      ordered_by: "Jack Li",
      site_address: "15 Davis Avenue, Camberwell",
      received_on: "2026-12-03",
      operator: "Jack Li",
      items: "",
      slip_note: "Ventech Grilles; Ventech invoice VG261026_873",
      photo_path: "",
      created_at: "2026-12-02T23:13:00.000Z",
    },
  ],
  tool_checkouts: [
    {
      id: "tc1",
      tool_name: "Scissor lift",
      employee_id: "e2",
      checked_out_at: "2026-12-02T05:19:00.000Z",
      job: "JB16868",
      returned_at: null,
      note: "",
      operator: "Jack Li",
      created_at: "2026-12-02T05:19:00.000Z",
    },
  ],
  app_settings: [{ setting_key: "common_items", setting_value: "[\"CZ00002\",\"CZ00005\",\"CZ00011\"]" }],
  service_part_receipts: [
    {
      id: "sp1",
      po_number: "PO-SERVICE-1",
      manufacturer: "Daikin Australia",
      received_at: "2026-12-03",
      job: "JB11899 - 15 Davis Avenue",
      received_by: "Jack Li",
      notes: "TEST fixture. Not a real delivery.",
      created_at: "2026-12-03T00:00:00.000Z",
    },
    {
      id: "sp2",
      po_number: "PO-SERVICE-2",
      manufacturer: "Hisense",
      received_at: "2026-12-02",
      job: "",
      received_by: "",
      notes: "TEST fixture. Not a real delivery.",
      created_at: "2026-12-02T00:00:00.000Z",
    },
  ],
  service_part_lines: [
    { id: "spl1", receipt_id: "sp1", part_name: "TEST fan motor", part_number: "DK-100", qty: 1 },
    { id: "spl2", receipt_id: "sp1", part_name: "TEST sensor", part_number: "DK-200", qty: 2 },
    { id: "spl3", receipt_id: "sp1", part_name: "TEST pcb", part_number: "DK-300", qty: 1 },
    { id: "spl4", receipt_id: "sp2", part_name: "TEST filter", part_number: "HS-9", qty: 1 },
  ],
  supplier_orders: [
    {
      id: "so-overdue",
      po_number: "PO-FOLLOW-1",
      supplier_id: "s1",
      supplier_email: "orders@ideal.example",
      job: "JB11899",
      site_address: "15 Davis Avenue",
      items: "TEST fixture for order follow-up. Not a real order.",
      ordered_at: "2026-12-01T00:00:00.000Z",
      required_delivery_at: "2027-03-01T22:00:00.000Z",
      delivery_address: "15 Davis Avenue, Camberwell",
      reply_by: "2026-12-01T22:00:00.000Z",
      status: "awaiting_reply",
      confirmed_at: null,
      last_chased_at: "2026-12-02T00:00:00.000Z",
      chase_count: 1,
      supplier_reply_note: "",
      notes: "Fixture only",
      created_by: "Jack Li",
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-02T00:00:00.000Z",
    },
    {
      id: "so-soon",
      po_number: "PO-FOLLOW-2",
      supplier_id: null,
      supplier_email: "sales@example.com",
      job: "JB17028",
      site_address: "",
      items: "TEST fixture. Not a real order.",
      ordered_at: "2026-12-02T00:00:00.000Z",
      required_delivery_at: null,
      delivery_address: "",
      reply_by: "2026-12-20T22:00:00.000Z",
      status: "awaiting_reply",
      confirmed_at: null,
      last_chased_at: null,
      chase_count: 0,
      supplier_reply_note: "",
      notes: "",
      created_by: "Jack Li",
      created_at: "2026-12-02T00:00:00.000Z",
      updated_at: "2026-12-02T00:00:00.000Z",
    },
    {
      id: "so-confirmed",
      po_number: "PO-FOLLOW-3",
      supplier_id: "s1",
      supplier_email: "",
      job: "JB13037",
      site_address: "",
      items: "TEST fixture. Not a real order.",
      ordered_at: "2026-12-02T00:00:00.000Z",
      required_delivery_at: null,
      delivery_address: "",
      reply_by: "2026-12-04T22:00:00.000Z",
      status: "confirmed",
      confirmed_at: "2026-12-02T02:00:00.000Z",
      last_chased_at: null,
      chase_count: 0,
      supplier_reply_note: "They confirmed the date.",
      notes: "",
      created_by: "Jack Li",
      created_at: "2026-12-02T00:00:00.000Z",
      updated_at: "2026-12-02T02:00:00.000Z",
    },
    {
      id: "so-delivered",
      po_number: "PO-FOLLOW-4",
      supplier_id: "s1",
      supplier_email: "",
      job: "JB10001",
      site_address: "",
      items: "TEST fixture. Not a real order.",
      ordered_at: "2026-12-01T00:00:00.000Z",
      required_delivery_at: null,
      delivery_address: "",
      reply_by: "2026-12-05T22:00:00.000Z",
      status: "delivered",
      confirmed_at: "2026-12-02T02:00:00.000Z",
      last_chased_at: "2026-12-03T00:00:00.000Z",
      chase_count: 2,
      supplier_reply_note: "",
      notes: "",
      created_by: "Jack Li",
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-03T00:00:00.000Z",
    },
    {
      id: "so-partial",
      po_number: "PO-FOLLOW-5",
      supplier_id: "s1",
      supplier_email: "",
      job: "JB10002",
      site_address: "",
      items: "TEST fixture. Part delivered, rest on backorder. Not a real order.",
      ordered_at: "2026-12-01T00:00:00.000Z",
      required_delivery_at: null,
      delivery_address: "Warehouse",
      reply_by: "2026-12-06T22:00:00.000Z",
      status: "partial",
      confirmed_at: null,
      last_chased_at: "2026-12-04T00:00:00.000Z",
      chase_count: 1,
      supplier_reply_note: "Some lines are on backorder.",
      notes: "",
      created_by: "Jack Li",
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-04T00:00:00.000Z",
    },
  ],
  storage_locations: [
    { code: "A1-1", zone: "A", bay: "A", col: 1, level: 1, sort: 1, notes: "" },
    ...palletCells("G", "Right Wall Racking", 4, 700),
    ...palletCells("H", "Right Wall Racking", 4, 800),
    ...palletCells("K", "Front Wall Racking", 3, 1100, {
      "K1-2": "3 rolls, not in stock",
      "K2-2": "3 rolls, not in stock",
      "K1-3": "2 x Daikin FBA85BVMA",
    }),
    ...palletCells("L", "Front Wall Racking", 3, 1200, {
      "L1-1": "Profix electrical materials · not in stock",
      "L1-3": "Grilles for PO14391, PO13164, PO13290, PO13859, PO14320, PO10557",
      "L2-3": "Grilles for PO14391, PO13164, PO13290, PO13859, PO14320, PO10557",
    }),
    ...palletCells("M", "Right Wall Racking", 4, 1300),
  ],
  material_locations: [],
  restock_log: NAMES.flatMap(([id, , , , , , , , restock]) =>
    restock ? [{ id: `restock-${id}`, material_id: id, flagged_at: yesterday, restocked_at: null }] : [],
  ),
};

function tableFrom(url: URL): string {
  const parts = url.pathname.split("/");
  return parts[parts.length - 1] ?? "";
}

export interface CatalogueFixture {
  id: string;
  sku: string;
  name_en: string;
  name_zh?: string;
  /** Defaults to active. Inactive rows stay out of search. */
  active?: boolean;
  /** Supplier barcode. No stock movement is added. */
  supplier_code?: string;
  /** Stored unit. Defaults to piece. An unknown value must still load. */
  unit?: string;
}

/** Answers Supabase from memory. Nothing is sent to the live project. */
export async function mockSupabase(
  page: Page,
  options?: {
    extraMaterials?: number;
    delayOffsetMs?: number;
    catalogue?: CatalogueFixture[];
    stockMovements?: Record<string, unknown>[];
    placements?: Record<string, unknown>[];
  },
) {
  const writes: string[] = [];
  const payloads: { method: string; table: string; body: unknown }[] = [];
  const tables = structuredClone(seedTables);
  if (options?.stockMovements?.length) {
    (tables.stock_movements as Record<string, unknown>[]).push(...options.stockMovements);
  }
  if (options?.placements?.length) {
    (tables.material_locations as Record<string, unknown>[]).push(...options.placements);
  }
  const extra = options?.extraMaterials ?? 0;
  const delayOffsetMs = options?.delayOffsetMs ?? 0;
  if (extra > 0) {
    (tables.suppliers as Record<string, unknown>[]).push({
      id: "s-alpha",
      name: "Alpha Supply",
      contact: "",
      notes: "",
      updated_at: now,
    });
  }
  for (const item of options?.catalogue ?? []) {
    (tables.materials as Record<string, unknown>[]).push({
      id: item.id,
      sku: item.sku,
      cz_code: item.sku,
      name_zh: item.name_zh ?? "",
      name_en: item.name_en,
      category_id: "c2",
      unit: item.unit ?? "piece",
      location: "",
      min_stock: 0,
      active: item.active !== false,
      note: "",
      created_at: now,
      specs: {},
      needs_restock: false,
    });
    if (item.supplier_code) {
      (tables.supplier_products as Record<string, unknown>[]).push({
        id: `offer-${item.id}`,
        material_id: item.id,
        supplier_id: "s1",
        supplier_code: item.supplier_code,
        supplier_product_name: item.name_en,
        price_ex_gst: 1,
        currency: "AUD",
        notes: "",
        updated_at: now,
      });
    }
  }
  for (let index = 0; index < extra; index += 1) {
    const number = index + 1;
    const sku = `CZ9${String(number).padStart(4, "0")}`;
    (tables.materials as Record<string, unknown>[]).push({
      id: `mx${number}`,
      sku,
      cz_code: sku,
      name_zh: "",
      name_en: `Brass Union MFL 1/2 x 3/8 ${number}`,
      category_id: "c1",
      unit: "piece",
      location: "",
      min_stock: 0,
      active: true,
      note: "",
      created_at: now,
      specs: {},
      needs_restock: false,
    });
    (tables.supplier_products as Record<string, unknown>[]).push({
      id: `ox${number}`,
      material_id: `mx${number}`,
      supplier_id: "s-alpha",
      supplier_code: `AS-${number}`,
      supplier_product_name: "Brass Union",
      price_ex_gst: 18.5,
      currency: "AUD",
      notes: "",
      updated_at: now,
    });
  }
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
      let rows = tables[table] ?? [];
      const idEq = url.searchParams.get("id");
      if (idEq?.startsWith("eq.")) {
        const id = idEq.slice(3);
        rows = rows.filter((row) => (row as { id?: string }).id === id);
      }
      const materialEq = url.searchParams.get("material_id");
      if (materialEq?.startsWith("eq.")) {
        const id = materialEq.slice(3);
        rows = rows.filter((row) => (row as { material_id?: string }).material_id === id);
      }
      if (url.searchParams.get("restocked_at") === "is.null") {
        rows = rows.filter((row) => (row as { restocked_at?: unknown }).restocked_at == null);
      }
      const paging = url.searchParams.has("offset");
      const active = url.searchParams.get("active");
      const filtered = paging && active === "eq.true" ? rows.filter((row) => (row as { active?: boolean }).active !== false) : rows;
      const offset = paging ? Number(url.searchParams.get("offset") ?? "0") : 0;
      const limitRaw = url.searchParams.get("limit");
      const limit = paging && limitRaw != null ? Number(limitRaw) : filtered.length;
      const slice = filtered.slice(offset, offset + limit);
      if (paging && offset > 0 && delayOffsetMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayOffsetMs));
      }
      const end = slice.length === 0 ? offset : offset + slice.length - 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: {
          "content-range": filtered.length === 0 ? "*/0" : `${offset}-${end}/${filtered.length}`,
          "access-control-expose-headers": "content-range",
        },
        body: JSON.stringify(slice),
      });
      return;
    }
    writes.push(`${method} ${table}`);
    const body = request.postDataJSON() as Record<string, unknown> | null;
    payloads.push({ method, table, body });
    if (table === "po_receipts" && method === "POST" && body) {
      (tables.po_receipts as Record<string, unknown>[]).push({ photo_path: "", slip_note: "", location: null, items: "", job_number: "", site_address: "", created_at: new Date().toISOString(), ...body });
    }
    if (table === "po_receipts" && method === "PATCH" && body) {
      const id = url.searchParams.get("id")?.replace(/^eq\./, "");
      const row = (tables.po_receipts as Record<string, unknown>[]).find((item) => item.id === id);
      if (row) Object.assign(row, body);
    }
    if (table === "tool_checkouts" && method === "POST" && body) {
      (tables.tool_checkouts as Record<string, unknown>[]).push({ returned_at: null, job: "", note: "", created_at: new Date().toISOString(), ...body });
    }
    if (table === "service_part_receipts" && method === "POST" && body) {
      (tables.service_part_receipts as Record<string, unknown>[]).push({ notes: "", job: "", received_by: "", created_at: new Date().toISOString(), ...body });
    }
    if (table === "service_part_lines" && method === "POST" && body) {
      const rows = Array.isArray(body) ? body : [body];
      (tables.service_part_lines as Record<string, unknown>[]).push(...rows);
    }
    if (table === "supplier_orders" && method === "POST" && body) {
      (tables.supplier_orders as Record<string, unknown>[]).push({ status: "awaiting_reply", chase_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...body });
    }
    if (table === "supplier_orders" && method === "PATCH" && body) {
      const id = url.searchParams.get("id")?.replace(/^eq\./, "");
      const row = (tables.supplier_orders as Record<string, unknown>[]).find((item) => item.id === id);
      if (row) Object.assign(row, body);
    }
    if (table === "tool_checkouts" && method === "PATCH" && body) {
      const id = url.searchParams.get("id")?.replace(/^eq\./, "");
      const row = (tables.tool_checkouts as Record<string, unknown>[]).find((item) => item.id === id);
      if (row) Object.assign(row, body);
    }
    if (table === "correct_movement_quantity" && method === "POST" && body) {
      const rows = tables.stock_movements as Record<string, unknown>[];
      const row = rows.find((item) => item.id === body.movement_id);
      if (!row) {
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({ code: "P0001", message: "CZ_QTY: That movement is no longer in the list." }),
        });
        return;
      }
      const oldQty = Number(row.quantity);
      const nextQty = Number(body.quantity);
      const type = String(row.type);
      const delta = type === "issue" ? oldQty - nextQty : nextQty - oldQty;
      const location = String(row.location_code ?? "").trim();
      const mode = row.placement_mode == null ? "none" : String(row.placement_mode);
      const touches = location !== "" && (mode === "adjust" || mode === "set");
      if (touches) {
        const placements = tables.material_locations as Record<string, unknown>[];
        const cell = placements.find((item) => item.material_id === row.material_id && item.location_code === location);
        const current = cell ? Number(cell.quantity) : 0;
        const nextCell = Math.round((current + delta) * 100) / 100;
        if (nextCell < 0) {
          await route.fulfill({
            status: 400,
            contentType: "application/json",
            body: JSON.stringify({
              code: "P0001",
              message: `CZ_CELL_SHORT: This cell only has ${current}. The correction would make it negative.`,
            }),
          });
          return;
        }
        if (cell && nextCell === 0) {
          tables.material_locations = placements.filter((item) => item !== cell);
        } else if (cell) {
          cell.quantity = nextCell;
          if (mode === "set") row.placement_qty = Math.round((Number(row.placement_qty ?? oldQty) + delta) * 100) / 100;
        } else if (nextCell > 0) {
          placements.push({
            id: `pl-${row.id}`,
            material_id: row.material_id,
            location_code: location,
            quantity: nextCell,
            notes: null,
            created_at: now,
          });
        }
      }
      const line = quantityCorrectionLine(oldQty, nextQty, String(body.operator ?? ""), new Date());
      const userNotes = String(body.notes ?? "").trim();
      row.quantity = nextQty;
      row.after_qty = Number(row.before_qty) + (type === "issue" ? -nextQty : nextQty);
      row.operator = body.operator;
      row.job_number = body.job_number;
      row.recipient = body.recipient;
      row.reference = body.reference;
      row.notes = userNotes ? `${userNotes}\n${line}` : line;
      for (const other of rows) {
        if (other.id === row.id || other.material_id !== row.material_id) continue;
        const later = String(other.at) > String(row.at) || (other.at === row.at && String(other.id) > String(row.id));
        if (!later) continue;
        other.before_qty = Number(other.before_qty) + delta;
        other.after_qty = Number(other.after_qty) + delta;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(row),
      });
      return;
    }
    if (table === "stock_movements" && method === "POST" && body) {
      if (body.notes === "reject-cell") {
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({
            code: "P0001",
            message: "CZ_CELL_SHORT: This cell only has 1. That is too much to issue.",
          }),
        });
        return;
      }
      const row = { ...body };
      if (body.notes === "db-balance") {
        row.before_qty = 70;
        row.after_qty = 72;
      }
      (tables.stock_movements as Record<string, unknown>[]).push(row);
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(row),
      });
      return;
    }
    if ((table === "materials" || table === "restock_log") && body && !Array.isArray(body) && (method === "POST" || method === "PATCH")) {
      const rows = (tables[table] ?? []) as Record<string, unknown>[];
      tables[table] = rows;
      const idFromQuery = url.searchParams.get("id")?.replace(/^eq\./, "");
      const id = typeof body.id === "string" ? body.id : idFromQuery;
      const existing = id ? rows.find((item) => item.id === id) : undefined;
      if (existing) Object.assign(existing, body);
      else rows.unshift(body);
      await route.fulfill({
        status: method === "POST" ? 201 : 200,
        contentType: "application/json",
        body: JSON.stringify(existing ?? body),
      });
      return;
    }
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify(body ?? { id: "new" }),
    });
  });
  return {
    writes: () => writes.slice(),
    payloads: () => payloads.slice(),
    snapshot: () =>
      structuredClone({
        stock_movements: tables.stock_movements,
        material_locations: tables.material_locations,
        materials: tables.materials,
      }),
  };
}
