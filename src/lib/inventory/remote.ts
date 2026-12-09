import { catalogueSearchPlan, CATALOGUE_PAGE_SIZE, postgrestIlike } from "@/lib/inventory/catalogueSearch";
import { createId, materialsWithRestock } from "@/lib/inventory/inventory";
import type {
  Category,
  Employee,
  InventoryState,
  Material,
  Movement,
  MovementTextDraft,
  MovementType,
  PoReceipt,
  ToolCheckout,
  RestockLog,
  Supplier,
  SupplierProduct,
} from "@/lib/inventory/types";
import { normalizeSpecs } from "@/lib/inventory/specs";
import { isUnitCode } from "@/lib/inventory/units";
import { supabase } from "@/lib/supabase/client";

const MATERIAL_COLUMNS =
  "id, sku, cz_code, name_zh, name_en, category_id, unit, min_stock, active, note, created_at, specs";
const RESTOCK_LOG_COLUMNS = "id, material_id, flagged_at, restocked_at";
const MOVEMENT_COLUMNS =
  "id, at, type, material_id, quantity, before_qty, after_qty, operator, job_number, recipient, supplier_id, supplier_code, unit_price_ex_gst, placement_mode, placement_qty, po_number, reference, notes, location_code";
const CATEGORY_COLUMNS = "id, name_zh, name_en, parent_id, sort_order, created_at";
const SUPPLIER_COLUMNS = "id, name, contact, notes, updated_at";
const OFFER_COLUMNS =
  "id, material_id, supplier_id, supplier_code, supplier_product_name, price_ex_gst, currency, notes, updated_at";
const EMPLOYEE_COLUMNS = "id, name, active, sort_order, created_at";
const PO_RECEIPT_COLUMNS =
  "id, po_number, supplier_id, job_number, ordered_by, site_address, received_on, operator, items, slip_note, location, photo_path, created_at";
const TOOL_CHECKOUT_COLUMNS =
  "id, tool_name, employee_id, checked_out_at, job, returned_at, note, operator, created_at";

type DbError = { message: string; code?: string };

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object") throw new Error(`Shared inventory has an unrecognised ${label}.`);
  return value as Record<string, unknown>;
}

function asString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`Shared inventory has an invalid ${label}.`);
  return value;
}

function asText(value: unknown, label: string): string {
  if (typeof value !== "string") throw new Error(`Shared inventory has an invalid ${label}.`);
  return value;
}

function asOptionalString(value: unknown): string {
  if (value == null) return "";
  if (typeof value !== "string") throw new Error("Shared inventory has a text field that could not be read.");
  return value;
}

function asNumber(value: unknown, label: string): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(number)) throw new Error(`Shared inventory has an invalid ${label}.`);
  return number;
}

function asOptionalTimestamp(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new Error("Shared inventory has a time field that could not be read.");
  return value;
}

function asBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") throw new Error(`Shared inventory has an invalid ${label}.`);
  return value;
}

function asMovementType(value: unknown): MovementType {
  if (value === "receipt" || value === "issue" || value === "return") return value;
  throw new Error("Shared inventory has a movement type that could not be read.");
}

function asOptionalNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  return asNumber(value, "Unit price");
}

function asPlacementMode(value: unknown): "adjust" | "set" | "none" {
  if (value === "set" || value === "none" || value === "adjust") return value;
  return "none";
}

function mapCategory(value: unknown): Category {
  const row = asRecord(value, "Category");
  const parent = row.parent_id;
  const nameZh = asText(row.name_zh, "Category Chinese name");
  const nameEn = asText(row.name_en, "Category English name");
  if (!nameZh.trim() && !nameEn.trim()) throw new Error("Shared inventory has a category with no name.");
  return {
    id: asString(row.id, "Category"),
    nameZh,
    nameEn,
    parentId: parent == null ? null : asString(parent, "Parent category"),
    sortOrder: asNumber(row.sort_order, "Category sort"),
    createdAt: asString(row.created_at, "Category time"),
  };
}

function mapMaterial(value: unknown): Material {
  const row = asRecord(value, "Material");
  const unit = asString(row.unit, "Unit");
  if (!isUnitCode(unit)) throw new Error(`Shared inventory has an unknown unit "${unit}".`);
  const nameZh = asText(row.name_zh, "Material Chinese name");
  const nameEn = asText(row.name_en, "Material English name");
  if (!nameZh.trim() && !nameEn.trim()) throw new Error("Shared inventory has a material with no name.");
  return {
    id: asString(row.id, "Material"),
    sku: asString(row.sku, "SKU"),
    czCode: asString(row.cz_code, "CZ code"),
    nameZh,
    nameEn,
    categoryId: asString(row.category_id, "Category"),
    unit,
    minStock: asNumber(row.min_stock, "Minimum stock"),
    active: asBoolean(row.active, "Active flag"),
    note: asOptionalString(row.note),
    specs: normalizeSpecs(row.specs),
    createdAt: asString(row.created_at, "Material time"),
    needsRestock: false,
  };
}

function mapRestockLog(value: unknown): RestockLog {
  const row = asRecord(value, "Restock log");
  return {
    id: asString(row.id, "Restock log"),
    materialId: asString(row.material_id, "Restock material"),
    flaggedAt: asString(row.flagged_at, "Flagged time"),
    restockedAt: asOptionalTimestamp(row.restocked_at),
  };
}

function mapSupplier(value: unknown): Supplier {
  const row = asRecord(value, "Supplier");
  return {
    id: asString(row.id, "Supplier"),
    name: asString(row.name, "Supplier name"),
    contact: asOptionalString(row.contact),
    notes: asOptionalString(row.notes),
    updatedAt: asString(row.updated_at, "Supplier time"),
  };
}

function mapOffer(value: unknown): SupplierProduct {
  const row = asRecord(value, "Offer");
  const currency = asString(row.currency, "Currency");
  if (currency !== "AUD") throw new Error(`Offers only use AUD. Read "${currency}".`);
  return {
    id: asString(row.id, "Offer"),
    materialId: asString(row.material_id, "Offer material"),
    supplierId: asString(row.supplier_id, "Offer supplier"),
    supplierCode: asOptionalString(row.supplier_code),
    supplierProductName: asString(row.supplier_product_name, "Supplier product name"),
    priceExGst: asNumber(row.price_ex_gst, "Price ex GST"),
    currency: "AUD",
    notes: asOptionalString(row.notes),
    updatedAt: asString(row.updated_at, "Offer time"),
  };
}

function mapEmployee(value: unknown): Employee {
  const row = asRecord(value, "Employee");
  const name = asString(row.name, "Employee name").trim();
  if (name.length < 1 || name.length > 40) throw new Error("Shared inventory has an invalid employee name.");
  return {
    id: asString(row.id, "Employee"),
    name,
    active: asBoolean(row.active, "Employee status"),
    sortOrder: asNumber(row.sort_order, "Employee sort"),
    createdAt: asString(row.created_at, "Employee time"),
  };
}

function mapMovement(value: unknown): Movement {
  const row = asRecord(value, "Movement");
  return {
    id: asString(row.id, "Movement"),
    at: asString(row.at, "Movement time"),
    type: asMovementType(row.type),
    materialId: asString(row.material_id, "Movement material"),
    quantity: asNumber(row.quantity, "Quantity"),
    beforeQty: asNumber(row.before_qty, "Quantity before"),
    afterQty: asNumber(row.after_qty, "Quantity after"),
    operator: asString(row.operator, "Operator"),
    jobNumber: asOptionalString(row.job_number),
    recipient: asOptionalString(row.recipient),
    supplierId: row.supplier_id == null ? "" : asString(row.supplier_id, "Supplier"),
    supplierCode: asOptionalString(row.supplier_code),
    unitPriceExGst: asOptionalNumber(row.unit_price_ex_gst),
    placementMode: asPlacementMode(row.placement_mode),
    placementQty: asOptionalNumber(row.placement_qty),
    poNumber: asOptionalString(row.po_number),
    reference: asOptionalString(row.reference),
    notes: asOptionalString(row.notes),
    locationCode: asOptionalString(row.location_code),
  };
}

function mapPoReceipt(value: unknown): PoReceipt {
  const row = asRecord(value, "PO receipt");
  return {
    id: asString(row.id, "PO receipt"),
    poNumber: asString(row.po_number, "PO number"),
    supplierId: row.supplier_id == null ? "" : asString(row.supplier_id, "Supplier"),
    jobNumber: asOptionalString(row.job_number),
    siteAddress: asOptionalString(row.site_address),
    receivedOn: asString(row.received_on, "Received date").slice(0, 10),
    orderedBy: asOptionalString(row.ordered_by),
    operator: asString(row.operator, "Operator"),
    items: asOptionalString(row.items),
    slipNote: asOptionalString(row.slip_note),
    location: asOptionalString(row.location),
    photoPath: asOptionalString(row.photo_path),
    createdAt: asString(row.created_at, "Created"),
  };
}

function poReceiptWrite(receipt: Omit<PoReceipt, "id" | "createdAt">) {
  return {
    po_number: receipt.poNumber,
    supplier_id: receipt.supplierId || null,
    job_number: receipt.jobNumber,
    site_address: receipt.siteAddress,
    received_on: receipt.receivedOn,
    ordered_by: receipt.orderedBy || null,
    operator: receipt.operator,
    items: receipt.items,
    slip_note: receipt.slipNote,
    location: receipt.location || null,
    photo_path: receipt.photoPath,
  };
}

export async function insertPoReceipt(
  receipt: Omit<PoReceipt, "createdAt">,
): Promise<{ ok: true } | RemoteFailure> {
  const { error } = await supabase.from("po_receipts").insert({
    id: receipt.id,
    ...poReceiptWrite(receipt),
  });
  if (error) return failure(error, "Could not save this receipt");
  return { ok: true };
}

export async function updatePoReceipt(
  receipt: Omit<PoReceipt, "createdAt">,
): Promise<{ ok: true } | RemoteFailure> {
  const { error } = await supabase
    .from("po_receipts")
    .update({ ...poReceiptWrite(receipt), updated_at: new Date().toISOString() })
    .eq("id", receipt.id);
  if (error) return failure(error, "Could not update this receipt");
  return { ok: true };
}

export async function uploadPackingSlip(receiptId: string, file: File): Promise<{ ok: true; path: string } | RemoteFailure> {
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${receiptId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("packing-slips").upload(path, file, {
    contentType: file.type || "image/jpeg",
    upsert: false,
  });
  if (error) return { ok: false, error: error.message || "Could not save the packing slip photo." };
  return { ok: true, path };
}

function mapToolCheckout(value: unknown): ToolCheckout {
  const row = asRecord(value, "Tool checkout");
  return {
    id: asString(row.id, "Tool checkout"),
    toolName: asString(row.tool_name, "Tool"),
    employeeId: asString(row.employee_id, "Employee"),
    checkedOutAt: asString(row.checked_out_at, "Checked out"),
    job: asOptionalString(row.job),
    returnedAt: row.returned_at == null ? "" : asString(row.returned_at, "Returned"),
    note: asOptionalString(row.note),
    operator: asString(row.operator, "Operator"),
    createdAt: asString(row.created_at, "Created"),
  };
}

export async function insertToolCheckout(
  checkout: Omit<ToolCheckout, "returnedAt" | "createdAt">,
): Promise<{ ok: true } | RemoteFailure> {
  const { error } = await supabase.from("tool_checkouts").insert({
    id: checkout.id,
    tool_name: checkout.toolName,
    employee_id: checkout.employeeId,
    checked_out_at: checkout.checkedOutAt,
    job: checkout.job,
    note: checkout.note,
    operator: checkout.operator,
  });
  if (error) return failure(error, "Could not save this checkout");
  return { ok: true };
}

export async function returnToolCheckout(id: string, returnedAt: string): Promise<{ ok: true } | RemoteFailure> {
  const { error } = await supabase.from("tool_checkouts").update({ returned_at: returnedAt }).eq("id", id).is("returned_at", null);
  if (error) return failure(error, "Could not mark this tool returned");
  return { ok: true };
}

export function packingSlipUrl(path: string): string {
  if (!path) return "";
  return supabase.storage.from("packing-slips").getPublicUrl(path).data.publicUrl;
}

export type RemoteFailure = { ok: false; error: string; code?: string };

/** PostgREST 默认单次最多返回 1000 行。range 两端都包含，所以一页是 from .. from+999。 */
const PAGE_SIZE = 1000;

type Page<T> = { data: T[] | null; error: DbError | null };

/**
 * 按调用方给定的稳定顺序把整张表读完。
 * 某一页不足 1000 行就停止。不同表各自循环，由调用方用 Promise.all 并行。
 */
async function fetchAllRows<T>(loadPage: (from: number, to: number) => PromiseLike<Page<T>>): Promise<Page<T>> {
  const rows: T[] = [];
  let from = 0;
  let previousTail = "";
  for (;;) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await loadPage(from, to);
    if (error) return { data: [], error };
    const page = data ?? [];
    const tail = page.length > 0 ? pageIdentity(page[page.length - 1]) : "";
    if (page.length === PAGE_SIZE && tail !== "" && tail === previousTail) {
      return { data: [], error: { message: "Paging did not advance, so reading stopped." } };
    }
    rows.push(...page);
    if (page.length < PAGE_SIZE) return { data: rows, error: null };
    previousTail = tail;
    from += PAGE_SIZE;
  }
}

function pageIdentity(row: unknown): string {
  if (!row || typeof row !== "object") return "";
  const record = row as Record<string, unknown>;
  if (typeof record.id === "string") return record.id;
  if (typeof record.setting_key === "string") return record.setting_key;
  return "";
}

function failure(error: DbError, fallback: string): RemoteFailure {
  const message = error.message?.trim();
  if (error.code === "23505" || message.includes("duplicate key")) {
    if (message.includes("materials_sku")) return { ok: false, error: "SKU already exists.", code: error.code };
    if (message.includes("suppliers_name")) return { ok: false, error: "A supplier with that name already exists.", code: error.code };
    if (message.includes("supplier_products_identity")) {
      return { ok: false, error: "This supplier already has an offer with the same code and product name.", code: error.code };
    }
    if (message.includes("categories_")) return { ok: false, error: "A category with the same name already exists at this level.", code: error.code };
    if (message.includes("employees")) return { ok: false, error: "An employee with that name already exists.", code: error.code };
    if (message.includes("po_receipts_po")) return { ok: false, error: "That PO is already in the log.", code: error.code };
  }
  if (error.code === "23514" && message?.includes("employees")) {
    return { ok: false, error: "An employee name must be 1 to 40 characters.", code: error.code };
  }
  if (error.code === "23503") return { ok: false, error: "Related records still exist, so this cannot be changed.", code: error.code };
  if (error.code === "23514" && message?.includes("stock_movements_")) {
    if (message.includes("operator")) return { ok: false, error: "Operator must be 1 to 40 characters.", code: error.code };
    if (message.includes("return_needs_recipient")) {
      return { ok: false, error: "Choose who returned it.", code: error.code };
    }
    if (message.includes("fields_by_type")) {
      return { ok: false, error: "A receipt cannot have a job or recipient. An issue needs both. A return needs a job and who returned it.", code: error.code };
    }
    if (message.includes("job")) return { ok: false, error: "Job cannot be longer than 40 characters.", code: error.code };
    if (message.includes("recipient")) return { ok: false, error: "Recipient cannot be longer than 40 characters.", code: error.code };
    if (message.includes("reference")) return { ok: false, error: "Reference cannot be longer than 80 characters.", code: error.code };
    if (message.includes("notes")) return { ok: false, error: "Notes cannot be longer than 200 characters.", code: error.code };
  }
  return { ok: false, error: message ? `${fallback}（${message}）` : fallback, code: error.code };
}

export async function loadRemoteState(): Promise<{ ok: true; state: InventoryState } | RemoteFailure> {
  // 七张表同时翻页。每一张表内部按顺序要下一页，直到短页。
  const [categories, materials, suppliers, offers, movements, employees, settings, restockLogs, poReceipts, toolCheckouts] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from("categories")
        .select(CATEGORY_COLUMNS)
        .order("sort_order")
        .order("name_zh")
        .order("name_en")
        .order("id")
        .range(from, to),
    ),
    fetchAllRows((from, to) => supabase.from("materials").select(MATERIAL_COLUMNS).order("sku").order("id").range(from, to)),
    fetchAllRows((from, to) => supabase.from("suppliers").select(SUPPLIER_COLUMNS).order("name").order("id").range(from, to)),
    fetchAllRows((from, to) =>
      supabase.from("supplier_products").select(OFFER_COLUMNS).order("supplier_product_name").order("id").range(from, to),
    ),
    fetchAllRows((from, to) => supabase.from("stock_movements").select(MOVEMENT_COLUMNS).order("at").order("id").range(from, to)),
    fetchAllRows((from, to) =>
      supabase.from("employees").select(EMPLOYEE_COLUMNS).order("sort_order").order("name").order("id").range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase.from("app_settings").select("setting_key, setting_value").order("setting_key").range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase.from("restock_log").select(RESTOCK_LOG_COLUMNS).order("flagged_at", { ascending: false }).order("id").range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase.from("po_receipts").select(PO_RECEIPT_COLUMNS).order("received_on", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase.from("tool_checkouts").select(TOOL_CHECKOUT_COLUMNS).order("checked_out_at", { ascending: false }).order("id").range(from, to),
    ),
  ]);
  const firstError =
    categories.error ??
    materials.error ??
    suppliers.error ??
    offers.error ??
    movements.error ??
    employees.error ??
    settings.error ??
    restockLogs.error ??
    poReceipts.error ??
    toolCheckouts.error;
  if (firstError) return failure(firstError, "Could not read shared inventory");
  try {
    const settingRows = (settings.data ?? []) as { setting_key?: unknown; setting_value?: unknown }[];
    const last = settingRows.find((row) => row.setting_key === "last_operator");
    const common = settingRows.find((row) => row.setting_key === "common_items");
    const restockLogRows = (restockLogs.data ?? []).map(mapRestockLog);
    return {
      ok: true,
      state: {
        categories: (categories.data ?? []).map(mapCategory),
        materials: materialsWithRestock((materials.data ?? []).map(mapMaterial), restockLogRows),
        suppliers: (suppliers.data ?? []).map(mapSupplier),
        supplierProducts: (offers.data ?? []).map(mapOffer),
        movements: (movements.data ?? []).map(mapMovement),
        employees: (employees.data ?? []).map(mapEmployee),
        lastOperator: typeof last?.setting_value === "string" ? last.setting_value : "",
        commonItems: parseCommonItems(common?.setting_value),
        restockLogs: restockLogRows,
        poReceipts: (poReceipts.data ?? []).map(mapPoReceipt),
        toolCheckouts: (toolCheckouts.data ?? []).map(mapToolCheckout),
      },
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Shared inventory data could not be read." };
  }
}

function materialRow(material: Material) {
  return {
    id: material.id,
    sku: material.sku,
    cz_code: material.czCode,
    name_zh: material.nameZh,
    name_en: material.nameEn,
    category_id: material.categoryId,
    unit: material.unit,
    min_stock: material.minStock,
    active: material.active,
    note: material.note,
    specs: normalizeSpecs(material.specs),
    created_at: material.createdAt,
  };
}

export async function insertMaterial(material: Material): Promise<{ ok: true; material: Material } | RemoteFailure> {
  const { cz_code: czCode, ...withoutCode } = materialRow(material);
  const row = czCode ? { ...withoutCode, cz_code: czCode } : withoutCode;
  const { data, error } = await supabase.from("materials").insert(row).select(MATERIAL_COLUMNS).single();
  if (error) return failure(error, "Could not save the material");
  try {
    return { ok: true, material: mapMaterial(data) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The saved material could not be read." };
  }
}

export async function updateMaterial(material: Material): Promise<{ ok: true; material: Material } | RemoteFailure> {
  const row = materialRow(material);
  const { id, created_at: createdAt, ...changes } = row;
  const { data, error } = await supabase.from("materials").update(changes).eq("id", id).select(MATERIAL_COLUMNS).single();
  if (error) return failure(error, "Could not save the material");
  void createdAt;
  try {
    return { ok: true, material: mapMaterial(data) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The saved material could not be read." };
  }
}

/** Opens a restock_log row. That open row is the Low stock flag. */
export async function flagNeedsRestock(materialId: string): Promise<{ ok: true; log: RestockLog } | RemoteFailure> {
  const now = new Date().toISOString();
  const { data: inserted, error: insertError } = await supabase
    .from("restock_log")
    .insert({ id: createId(), material_id: materialId, flagged_at: now, restocked_at: null })
    .select(RESTOCK_LOG_COLUMNS)
    .single();
  if (insertError) return failure(insertError, "Could not flag this product");
  try {
    return { ok: true, log: mapRestockLog(inserted) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The restock flag could not be read." };
  }
}

/** Clears an open flag without writing a restocked date. Completed history stays. */
export async function clearNeedsRestock(materialId: string): Promise<{ ok: true } | RemoteFailure> {
  const { error } = await supabase.from("restock_log").delete().eq("material_id", materialId).is("restocked_at", null);
  if (error) return failure(error, "Could not clear the restock flag");
  return { ok: true };
}

/** Closes the open log with today's tick, or writes a new completed row if none is open. */
export async function markRestocked(materialId: string): Promise<{ ok: true; log: RestockLog } | RemoteFailure> {
  const now = new Date().toISOString();
  const { data: openRows, error: readError } = await supabase
    .from("restock_log")
    .select(RESTOCK_LOG_COLUMNS)
    .eq("material_id", materialId)
    .is("restocked_at", null)
    .order("flagged_at", { ascending: false })
    .limit(1);
  if (readError) return failure(readError, "Could not mark this product restocked");
  const open = openRows?.[0];
  const written = open
    ? await supabase.from("restock_log").update({ restocked_at: now }).eq("id", open.id).select(RESTOCK_LOG_COLUMNS).single()
    : await supabase
        .from("restock_log")
        .insert({ id: createId(), material_id: materialId, flagged_at: now, restocked_at: now })
        .select(RESTOCK_LOG_COLUMNS)
        .single();
  if (written.error) return failure(written.error, "Could not mark this product restocked");
  try {
    return { ok: true, log: mapRestockLog(written.data) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The restock record could not be read." };
  }
}

export async function deleteMaterial(id: string): Promise<{ ok: true } | RemoteFailure> {
  const { error } = await supabase.from("materials").delete().eq("id", id);
  if (error) return failure(error, "Could not delete the material");
  return { ok: true };
}

export async function insertMovement(movement: Movement): Promise<{ ok: true; movement: Movement } | RemoteFailure> {
  const { data, error } = await supabase
    .from("stock_movements")
    .insert({
      id: movement.id,
      at: movement.at,
      type: movement.type,
      material_id: movement.materialId,
      quantity: movement.quantity,
      before_qty: movement.beforeQty,
      after_qty: movement.afterQty,
      operator: movement.operator,
      job_number: movement.jobNumber,
      recipient: movement.recipient,
      supplier_id: movement.supplierId || null,
      supplier_code: movement.supplierCode.trim() ? movement.supplierCode.trim() : null,
      unit_price_ex_gst: movement.unitPriceExGst,
      placement_mode: movement.placementMode,
      placement_qty: movement.placementMode === "set" ? movement.placementQty : null,
      po_number: movement.poNumber.trim() ? movement.poNumber.trim() : null,
      reference: movement.reference,
      notes: movement.notes,
      location_code: movement.locationCode || null,
    })
    .select(MOVEMENT_COLUMNS)
    .single();
  if (error) return failure(error, "Could not save this movement");
  try {
    return { ok: true, movement: mapMovement(data) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The saved movement could not be read." };
  }
}

/**
 * 只更新流水的文字列：operator、job_number、recipient、reference、notes。
 * 数量没变时走这里。数量变了则走 correctMovementQuantity，一次改库存。
 */
export async function updateMovementText(
  id: string,
  text: MovementTextDraft,
): Promise<{ ok: true; movement: Movement } | RemoteFailure> {
  const changes = {
    operator: text.operator,
    job_number: text.jobNumber,
    recipient: text.recipient,
    reference: text.reference,
    notes: text.notes,
  };
  const { data, error } = await supabase
    .from("stock_movements")
    .update(changes)
    .eq("id", id)
    .select(MOVEMENT_COLUMNS)
    .single();
  if (error) {
    if (error.code === "PGRST116") return { ok: false, error: "Could not edit this movement. It may have been deleted, or this account cannot update it.", code: error.code };
    return failure(error, "Could not edit this movement");
  }
  try {
    return { ok: true, movement: mapMovement(data) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The edited movement could not be read." };
  }
}

/**
 * One database call changes this movement's quantity and the stock difference.
 * Notes sent here are the operator's notes. The database appends the audit line.
 */
export async function correctMovementQuantity(
  id: string,
  text: MovementTextDraft & { quantityValue: number },
): Promise<{ ok: true; movement: Movement } | RemoteFailure> {
  const { data, error } = await supabase.rpc("correct_movement_quantity", {
    movement_id: id,
    quantity: text.quantityValue,
    operator: text.operator,
    job_number: text.jobNumber,
    recipient: text.recipient,
    reference: text.reference,
    notes: text.notes,
  });
  if (error) {
    if (error.code === "PGRST202") {
      return {
        ok: false,
        error: "CZ_QTY: Quantity could not be saved. The stock correction is not installed on the database yet.",
        code: error.code,
      };
    }
    return failure(error, "Could not edit this movement");
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return { ok: false, error: "The corrected movement could not be read." };
  try {
    return { ok: true, movement: mapMovement(row) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The corrected movement could not be read." };
  }
}

export async function insertEmployee(employee: Employee): Promise<{ ok: true; employee: Employee } | RemoteFailure> {
  const { data, error } = await supabase
    .from("employees")
    .insert({
      id: employee.id,
      name: employee.name,
      active: employee.active,
      sort_order: employee.sortOrder,
      created_at: employee.createdAt,
    })
    .select(EMPLOYEE_COLUMNS)
    .single();
  if (error) return failure(error, "Could not save the employee");
  try {
    return { ok: true, employee: mapEmployee(data) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The saved employee could not be read." };
  }
}

export async function updateEmployee(employee: Employee): Promise<{ ok: true; employee: Employee } | RemoteFailure> {
  const { data, error } = await supabase
    .from("employees")
    .update({
      name: employee.name,
      active: employee.active,
      sort_order: employee.sortOrder,
    })
    .eq("id", employee.id)
    .select(EMPLOYEE_COLUMNS)
    .single();
  if (error) return failure(error, "Could not save the employee");
  try {
    return { ok: true, employee: mapEmployee(data) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The saved employee could not be read." };
  }
}

export async function rememberOperator(operator: string): Promise<{ ok: true } | RemoteFailure> {
  const { error } = await supabase.from("app_settings").upsert(
    { setting_key: "last_operator", setting_value: operator, updated_at: new Date().toISOString() },
    { onConflict: "setting_key" },
  );
  if (error) return failure(error, "Could not remember the operator");
  return { ok: true };
}

/** JSON array of materials.cz_code. Same upsert as last_operator. */
function parseCommonItems(value: unknown): string[] {
  if (typeof value !== "string") return [];
  const text = value.trim();
  if (!text) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const codes: string[] = [];
  for (const item of parsed) {
    if (typeof item !== "string") continue;
    const code = item.trim();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    codes.push(code);
  }
  return codes;
}

export async function saveCommonItems(codes: readonly string[]): Promise<{ ok: true } | RemoteFailure> {
  const { error } = await supabase.from("app_settings").upsert(
    {
      setting_key: "common_items",
      setting_value: JSON.stringify(codes),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "setting_key" },
  );
  if (error) return failure(error, "Could not update Common");
  return { ok: true };
}

export async function insertCategory(category: Category): Promise<{ ok: true; category: Category } | RemoteFailure> {
  const { data, error } = await supabase
    .from("categories")
    .insert({
      id: category.id,
      name_zh: category.nameZh,
      name_en: category.nameEn,
      parent_id: category.parentId,
      sort_order: category.sortOrder,
      created_at: category.createdAt,
    })
    .select(CATEGORY_COLUMNS)
    .single();
  if (error) return failure(error, "Could not save the category");
  try {
    return { ok: true, category: mapCategory(data) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The saved category could not be read." };
  }
}

export async function updateCategory(category: Category): Promise<{ ok: true; category: Category } | RemoteFailure> {
  const { data, error } = await supabase
    .from("categories")
    .update({
      name_zh: category.nameZh,
      name_en: category.nameEn,
      parent_id: category.parentId,
      sort_order: category.sortOrder,
    })
    .eq("id", category.id)
    .select(CATEGORY_COLUMNS)
    .single();
  if (error) return failure(error, "Could not save the category");
  try {
    return { ok: true, category: mapCategory(data) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The saved category could not be read." };
  }
}

export async function deleteCategory(id: string): Promise<{ ok: true } | RemoteFailure> {
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) return failure(error, "Could not delete the category");
  return { ok: true };
}

export async function insertSupplier(supplier: Supplier): Promise<{ ok: true; supplier: Supplier } | RemoteFailure> {
  const { data, error } = await supabase
    .from("suppliers")
    .insert({
      id: supplier.id,
      name: supplier.name,
      contact: supplier.contact,
      notes: supplier.notes,
      updated_at: supplier.updatedAt,
    })
    .select(SUPPLIER_COLUMNS)
    .single();
  if (error) return failure(error, "Could not save the supplier");
  try {
    return { ok: true, supplier: mapSupplier(data) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The saved supplier could not be read." };
  }
}

export async function updateSupplier(supplier: Supplier): Promise<{ ok: true; supplier: Supplier } | RemoteFailure> {
  const { data, error } = await supabase
    .from("suppliers")
    .update({
      name: supplier.name,
      contact: supplier.contact,
      notes: supplier.notes,
      updated_at: supplier.updatedAt,
    })
    .eq("id", supplier.id)
    .select(SUPPLIER_COLUMNS)
    .single();
  if (error) return failure(error, "Could not save the supplier");
  try {
    return { ok: true, supplier: mapSupplier(data) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The saved supplier could not be read." };
  }
}

export async function deleteSupplier(id: string): Promise<{ ok: true } | RemoteFailure> {
  const { error } = await supabase.from("suppliers").delete().eq("id", id);
  if (error) return failure(error, "Could not delete the supplier");
  return { ok: true };
}

export interface CatalogueQuery {
  search: string;
  /** null 表示不按类别收窄。空数组表示筛选后没有类别，直接空结果。 */
  categoryIds: string[] | null;
  supplierId: string | null;
  /** null 表示不按物料 id 收窄。空数组表示没有符合的物料。 */
  materialIds: string[] | null;
  /** 从 0 开始。 */
  page: number;
  pageSize?: number;
}

const ID_CHUNK = 40;

function compareSkuId(a: { sku: string; id: string }, b: { sku: string; id: string }): number {
  return a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

async function supplierNameMaterialIds(patterns: string[]): Promise<string[]> {
  if (patterns.length === 0) return [];
  const nameFilter = patterns.map((pattern) => postgrestIlike("name", pattern)).join(",");
  const { data: suppliers, error } = await supabase.from("suppliers").select("id").or(nameFilter).limit(20);
  if (error || !suppliers || suppliers.length === 0) return [];
  const supplierIds = suppliers
    .map((row) => (row && typeof row === "object" ? (row as { id?: unknown }).id : null))
    .filter((id): id is string => typeof id === "string");
  if (supplierIds.length === 0) return [];
  const { data, error: offerError } = await supabase
    .from("supplier_products")
    .select("material_id")
    .in("supplier_id", supplierIds)
    .limit(80);
  if (offerError || !data) return [];
  const ids = new Set<string>();
  for (const row of data) {
    if (row && typeof row === "object" && typeof (row as { material_id?: unknown }).material_id === "string") {
      ids.add((row as { material_id: string }).material_id);
    }
  }
  return [...ids];
}

async function supplierCodeMaterialIds(patterns: string[]): Promise<string[]> {
  if (patterns.length === 0) return [];
  const filter = patterns.map((pattern) => postgrestIlike("supplier_code", pattern)).join(",");
  const { data, error } = await supabase.from("supplier_products").select("material_id").or(filter).limit(80);
  if (error || !data) return [];
  const ids = new Set<string>();
  for (const row of data) {
    if (row && typeof row === "object" && typeof (row as { material_id?: unknown }).material_id === "string") {
      ids.add((row as { material_id: string }).material_id);
    }
  }
  return [...ids];
}

/**
 * 目录一页。筛选在 Supabase 里做：类别 in、供应商报价、ilike/or、range。
 * 有库存的 id 由调用方按流水合计算好再传进来。
 */
export async function queryCatalogue(
  input: CatalogueQuery,
): Promise<{ ok: true; materials: Material[]; total: number } | RemoteFailure> {
  if (input.categoryIds && input.categoryIds.length === 0) return { ok: true, materials: [], total: 0 };
  if (input.materialIds && input.materialIds.length === 0) return { ok: true, materials: [], total: 0 };

  const pageSize = input.pageSize ?? CATALOGUE_PAGE_SIZE;
  const page = Number.isFinite(input.page) && input.page > 0 ? Math.floor(input.page) : 0;
  const plan = catalogueSearchPlan(input.search);
  const groups: string[] = [];
  for (let index = 0; index < plan.groups.length; index += 1) {
    let group = plan.groups[index] ?? "";
    const patterns = plan.codePatterns[index] ?? [];
    if (patterns.length > 0) {
      const [codeIds, nameIds] = await Promise.all([supplierCodeMaterialIds(patterns), supplierNameMaterialIds(patterns)]);
      const ids = [...new Set([...codeIds, ...nameIds])];
      if (ids.length > 0) group = `${group},id.in.(${ids.join(",")})`;
    }
    groups.push(group);
  }

  const from = page * pageSize;
  const to = from + pageSize - 1;
  const detailSelect = input.supplierId ? `${MATERIAL_COLUMNS},supplier_products!inner(supplier_id)` : MATERIAL_COLUMNS;
  const idSelect = input.supplierId ? "id, sku, supplier_products!inner(supplier_id)" : "id, sku";

  const apply = (columns: string, ids: string[] | null) => {
    let query = supabase.from("materials").select(columns, { count: "exact" }).eq("active", true).order("sku").order("id");
    if (input.categoryIds && input.categoryIds.length > 0) query = query.in("category_id", input.categoryIds);
    if (input.supplierId) query = query.eq("supplier_products.supplier_id", input.supplierId);
    if (ids && ids.length > 0) query = query.in("id", ids);
    for (const group of groups) query = query.or(group);
    return query;
  };

  try {
    if (input.materialIds && input.materialIds.length > ID_CHUNK) {
      const matches: { sku: string; id: string }[] = [];
      for (let index = 0; index < input.materialIds.length; index += ID_CHUNK) {
        const slice = input.materialIds.slice(index, index + ID_CHUNK);
        const { data, error } = await apply(idSelect, slice).range(0, ID_CHUNK - 1);
        if (error) return failure(error, "Could not read the product list");
        for (const row of data ?? []) {
          if (!row || typeof row !== "object") continue;
          const record = row as { id?: unknown; sku?: unknown };
          if (typeof record.id === "string" && typeof record.sku === "string") matches.push({ id: record.id, sku: record.sku });
        }
      }
      matches.sort(compareSkuId);
      const pageIds = matches.slice(from, to + 1).map((row) => row.id);
      if (pageIds.length === 0) return { ok: true, materials: [], total: matches.length };
      const { data, error } = await supabase.from("materials").select(MATERIAL_COLUMNS).in("id", pageIds);
      if (error) return failure(error, "Could not read the product list");
      const byId = new Map<string, Material>();
      for (const row of data ?? []) {
        const material = mapMaterial(row);
        byId.set(material.id, material);
      }
      const materials = pageIds.map((id) => byId.get(id)).filter((material): material is Material => !!material);
      return { ok: true, materials, total: matches.length };
    }

    const { data, error, count } = await apply(detailSelect, input.materialIds).range(from, to);
    if (error) return failure(error, "Could not read the product list");
    const seen = new Set<string>();
    const materials: Material[] = [];
    for (const row of data ?? []) {
      const material = mapMaterial(row);
      if (seen.has(material.id)) continue;
      seen.add(material.id);
      materials.push(material);
    }
    return { ok: true, materials, total: count ?? materials.length };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "The product list could not be read." };
  }
}

export async function replaceMaterialOffers(
  materialId: string,
  offers: SupplierProduct[],
  previous: SupplierProduct[],
): Promise<{ ok: true } | RemoteFailure> {
  const nextIds = new Set(offers.map((offer) => offer.id));
  for (const existing of previous) {
    if (nextIds.has(existing.id)) continue;
    const { error } = await supabase.from("supplier_products").delete().eq("id", existing.id);
    if (error) return failure(error, "Could not delete the offer");
  }
  for (const offer of offers) {
    const row = {
      id: offer.id,
      material_id: materialId,
      supplier_id: offer.supplierId,
      supplier_code: offer.supplierCode,
      supplier_product_name: offer.supplierProductName,
      price_ex_gst: offer.priceExGst,
      currency: "AUD",
      notes: offer.notes,
      updated_at: offer.updatedAt,
    };
    const existed = previous.some((item) => item.id === offer.id);
    const { error } = existed
      ? await supabase.from("supplier_products").update(row).eq("id", offer.id)
      : await supabase.from("supplier_products").insert(row);
    if (error) return failure(error, "Could not save the offer");
  }
  return { ok: true };
}
