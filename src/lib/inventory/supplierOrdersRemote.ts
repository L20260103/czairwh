import { supabase } from "@/lib/supabase/client";
import { isSupplierOrderStatus, type SupplierOrder, type SupplierOrderStatus } from "@/lib/inventory/supplierOrders";

const COLUMNS =
  "id, po_number, supplier_id, supplier_email, job, site_address, items, ordered_at, required_delivery_at, delivery_address, reply_by, status, confirmed_at, last_chased_at, chase_count, supplier_reply_note, notes, created_by, created_at, updated_at";

export type OrderFailure = { ok: false; error: string };

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") throw new Error("An order row could not be read.");
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function mapSupplierOrder(value: unknown): SupplierOrder {
  const row = asRecord(value);
  const status = text(row.status);
  if (!isSupplierOrderStatus(status)) throw new Error("An order has an unknown status.");
  return {
    id: text(row.id),
    poNumber: text(row.po_number),
    supplierId: row.supplier_id == null ? "" : text(row.supplier_id),
    supplierEmail: text(row.supplier_email),
    job: text(row.job),
    siteAddress: text(row.site_address),
    items: text(row.items),
    orderedAt: text(row.ordered_at),
    requiredDeliveryAt: text(row.required_delivery_at),
    deliveryAddress: text(row.delivery_address),
    replyBy: text(row.reply_by),
    status,
    confirmedAt: text(row.confirmed_at),
    lastChasedAt: text(row.last_chased_at),
    chaseCount: typeof row.chase_count === "number" ? row.chase_count : 0,
    supplierReplyNote: text(row.supplier_reply_note),
    notes: text(row.notes),
    createdBy: text(row.created_by),
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at),
  };
}

function failure(error: { message?: string } | null, fallback: string): OrderFailure {
  return { ok: false, error: error?.message ? `${fallback} (${error.message})` : fallback };
}

export async function listSupplierOrders(): Promise<{ ok: true; orders: SupplierOrder[] } | OrderFailure> {
  const { data, error } = await supabase.from("supplier_orders").select(COLUMNS).order("reply_by").limit(500);
  if (error) return failure(error, "Could not load orders");
  try {
    return { ok: true, orders: (data ?? []).map(mapSupplierOrder) };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : "Could not read orders." };
  }
}

export async function insertSupplierOrder(
  value: Omit<SupplierOrder, "id" | "status" | "confirmedAt" | "lastChasedAt" | "chaseCount" | "createdAt" | "updatedAt"> & { id: string },
): Promise<{ ok: true } | OrderFailure> {
  const { error } = await supabase.from("supplier_orders").insert({
    id: value.id,
    po_number: value.poNumber,
    supplier_id: value.supplierId || null,
    supplier_email: value.supplierEmail,
    job: value.job,
    site_address: value.siteAddress,
    items: value.items,
    ordered_at: value.orderedAt,
    required_delivery_at: value.requiredDeliveryAt || null,
    delivery_address: value.deliveryAddress,
    reply_by: value.replyBy,
    status: "awaiting_reply",
    supplier_reply_note: value.supplierReplyNote,
    notes: value.notes,
    created_by: value.createdBy,
  });
  if (error) return failure(error, "Could not save this order");
  return { ok: true };
}

export async function patchSupplierOrder(
  id: string,
  patch: Partial<{
    poNumber: string;
    supplierId: string;
    supplierEmail: string;
    job: string;
    siteAddress: string;
    items: string;
    orderedAt: string;
    requiredDeliveryAt: string;
    deliveryAddress: string;
    replyBy: string;
    status: SupplierOrderStatus;
    confirmedAt: string;
    lastChasedAt: string;
    chaseCount: number;
    supplierReplyNote: string;
    notes: string;
  }>,
): Promise<{ ok: true } | OrderFailure> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.poNumber !== undefined) row.po_number = patch.poNumber;
  if (patch.supplierId !== undefined) row.supplier_id = patch.supplierId || null;
  if (patch.supplierEmail !== undefined) row.supplier_email = patch.supplierEmail;
  if (patch.job !== undefined) row.job = patch.job;
  if (patch.siteAddress !== undefined) row.site_address = patch.siteAddress;
  if (patch.items !== undefined) row.items = patch.items;
  if (patch.orderedAt !== undefined) row.ordered_at = patch.orderedAt;
  if (patch.requiredDeliveryAt !== undefined) row.required_delivery_at = patch.requiredDeliveryAt || null;
  if (patch.deliveryAddress !== undefined) row.delivery_address = patch.deliveryAddress;
  if (patch.replyBy !== undefined) row.reply_by = patch.replyBy;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.confirmedAt !== undefined) row.confirmed_at = patch.confirmedAt || null;
  if (patch.lastChasedAt !== undefined) row.last_chased_at = patch.lastChasedAt || null;
  if (patch.chaseCount !== undefined) row.chase_count = patch.chaseCount;
  if (patch.supplierReplyNote !== undefined) row.supplier_reply_note = patch.supplierReplyNote;
  if (patch.notes !== undefined) row.notes = patch.notes;
  const { error } = await supabase.from("supplier_orders").update(row).eq("id", id);
  if (error) return failure(error, "Could not update this order");
  return { ok: true };
}
