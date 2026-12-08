export type SupplierOrderStatus = "awaiting_reply" | "confirmed" | "partial" | "delivered" | "cancelled";

export interface SupplierOrder {
  id: string;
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
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierOrderDraft {
  poNumber: string;
  supplierId: string;
  supplierEmail: string;
  job: string;
  siteAddress: string;
  items: string;
  orderedOn: string;
  orderedTime: string;
  requiredOn: string;
  requiredTime: string;
  deliveryAddress: string;
  replyOn: string;
  replyTime: string;
  supplierReplyNote: string;
  notes: string;
  createdBy: string;
}

export interface SupplierOrderErrors {
  poNumber?: string;
  supplierEmail?: string;
  job?: string;
  orderedOn?: string;
  requiredOn?: string;
  replyOn?: string;
  createdBy?: string;
}

const STATUSES: SupplierOrderStatus[] = ["awaiting_reply", "confirmed", "partial", "delivered", "cancelled"];

export function isSupplierOrderStatus(value: string): value is SupplierOrderStatus {
  return STATUSES.includes(value as SupplierOrderStatus);
}

export function statusLabel(status: SupplierOrderStatus): string {
  if (status === "awaiting_reply") return "Awaiting reply";
  if (status === "confirmed") return "Confirmed";
  if (status === "partial") return "Partial";
  if (status === "delivered") return "Delivered";
  return "Cancelled";
}

function melbourneParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Melbourne",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

function melbourneOffsetMinutes(instant: Date): number {
  const parts = melbourneParts(instant);
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  return Math.round((asUtc - instant.getTime()) / 60000);
}

/** Tomorrow at 09:00 Australia/Melbourne, as an ISO instant. */
export function nextMelbourneMorning(from = new Date()): string {
  const today = melbourneParts(from);
  const next = new Date(Date.UTC(Number(today.year), Number(today.month) - 1, Number(today.day) + 1, 9, 0));
  const offset = melbourneOffsetMinutes(next);
  const instant = new Date(next.getTime() - offset * 60000);
  const corrected = melbourneOffsetMinutes(instant);
  return new Date(next.getTime() - corrected * 60000).toISOString();
}

export function melbourneDateAndTime(iso: string): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return { date: "", time: "" };
  const parts = melbourneParts(parsed);
  return { date: `${parts.day}/${parts.month}/${parts.year}`, time: `${parts.hour}:${parts.minute}` };
}

export function melbourneLocalToIso(dateAu: string, time: string): string {
  const match = dateAu.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match || !/^\d{2}:\d{2}$/.test(time)) return "";
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const [hour, minute] = time.split(":").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return "";
  const wall = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (wall.getUTCFullYear() !== year || wall.getUTCMonth() + 1 !== month || wall.getUTCDate() !== day) return "";
  const offset = melbourneOffsetMinutes(wall);
  const instant = new Date(wall.getTime() - offset * 60000);
  const corrected = melbourneOffsetMinutes(instant);
  return new Date(wall.getTime() - corrected * 60000).toISOString();
}

export function emptySupplierOrderDraft(createdBy: string, now = new Date()): SupplierOrderDraft {
  const ordered = melbourneDateAndTime(now.toISOString());
  const reply = melbourneDateAndTime(nextMelbourneMorning(now));
  return {
    poNumber: "",
    supplierId: "",
    supplierEmail: "",
    job: "",
    siteAddress: "",
    items: "",
    orderedOn: ordered.date,
    orderedTime: ordered.time,
    requiredOn: "",
    requiredTime: "",
    deliveryAddress: "",
    replyOn: reply.date,
    replyTime: reply.time,
    supplierReplyNote: "",
    notes: "",
    createdBy,
  };
}

export function draftFromOrder(order: SupplierOrder): SupplierOrderDraft {
  const ordered = melbourneDateAndTime(order.orderedAt);
  const required = melbourneDateAndTime(order.requiredDeliveryAt);
  const reply = melbourneDateAndTime(order.replyBy);
  return {
    poNumber: order.poNumber,
    supplierId: order.supplierId,
    supplierEmail: order.supplierEmail,
    job: order.job,
    siteAddress: order.siteAddress,
    items: order.items,
    orderedOn: ordered.date,
    orderedTime: ordered.time,
    requiredOn: required.date,
    requiredTime: required.time,
    deliveryAddress: order.deliveryAddress,
    replyOn: reply.date,
    replyTime: reply.time,
    supplierReplyNote: order.supplierReplyNote,
    notes: order.notes,
    createdBy: order.createdBy,
  };
}

function clean(value: string, max: number): string {
  return value.trim().replace(/\s+/g, " ").slice(0, max);
}

export function validateSupplierOrder(draft: SupplierOrderDraft): { ok: true; value: Omit<SupplierOrder, "id" | "status" | "confirmedAt" | "lastChasedAt" | "chaseCount" | "createdAt" | "updatedAt"> } | { ok: false; errors: SupplierOrderErrors } {
  const errors: SupplierOrderErrors = {};
  const poNumber = clean(draft.poNumber, 40);
  const job = clean(draft.job, 80);
  const email = clean(draft.supplierEmail, 120);
  const createdBy = clean(draft.createdBy, 40);
  if (!poNumber) errors.poNumber = "Enter the PO number.";
  if (!job) errors.job = "Enter the job.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.supplierEmail = "Enter a valid email.";
  const orderedAt = melbourneLocalToIso(draft.orderedOn, draft.orderedTime);
  if (!orderedAt) errors.orderedOn = "Enter when it was ordered.";
  const replyBy = melbourneLocalToIso(draft.replyOn, draft.replyTime);
  if (!replyBy) errors.replyOn = "Enter when they should reply.";
  if (!createdBy) errors.createdBy = "Choose who recorded it.";
  const wantsDelivery = Boolean(draft.requiredOn.trim() || draft.requiredTime.trim());
  const requiredDeliveryAt = wantsDelivery ? melbourneLocalToIso(draft.requiredOn, draft.requiredTime || "09:00") : "";
  if (wantsDelivery && !requiredDeliveryAt) errors.requiredOn = "Enter a real delivery date.";
  if (Object.keys(errors).length > 0 || !orderedAt || !replyBy) return { ok: false, errors };
  return {
    ok: true,
    value: {
      poNumber,
      supplierId: draft.supplierId.trim(),
      supplierEmail: email,
      job,
      siteAddress: clean(draft.siteAddress, 160),
      items: draft.items.trim().slice(0, 2000),
      orderedAt,
      requiredDeliveryAt,
      deliveryAddress: clean(draft.deliveryAddress, 160),
      replyBy,
      supplierReplyNote: draft.supplierReplyNote.trim().slice(0, 500),
      notes: draft.notes.trim().slice(0, 500),
      createdBy,
    },
  };
}

/** The date in the heading. A required delivery wins. Otherwise the reply deadline. */
export function orderDueAt(order: SupplierOrder): string {
  return order.requiredDeliveryAt || order.replyBy;
}

/** Melbourne wall time, for example 7 Dec, 14:00. Midnight is the date only. */
export function formatOrderDue(iso: string): string {
  if (!iso) return "No due time";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Melbourne",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const day = `${get("day")} ${get("month")}`;
  if (get("hour") === "00" && get("minute") === "00") return day;
  return `${day}, ${get("hour")}:${get("minute")}`;
}

/** The required delivery has passed and the order is still open. A missed reply is not overdue. */
export function isDeliveryOverdue(order: SupplierOrder, now = new Date()): boolean {
  if (order.status === "delivered" || order.status === "cancelled") return false;
  if (!order.requiredDeliveryAt) return false;
  const due = new Date(order.requiredDeliveryAt).getTime();
  return !Number.isNaN(due) && due < now.getTime();
}

/** The supplier has not replied, and the reply deadline has passed, but the delivery is not overdue. */
export function isReplyLate(order: SupplierOrder, now = new Date()): boolean {
  if (order.status !== "awaiting_reply" || isDeliveryOverdue(order, now)) return false;
  const reply = new Date(order.replyBy).getTime();
  return !Number.isNaN(reply) && reply < now.getTime();
}

const DUE_SOON_MS = 3 * 24 * 60 * 60 * 1000;

export function isDueSoon(order: SupplierOrder, now = new Date()): boolean {
  if (isDeliveryOverdue(order, now)) return false;
  if (order.status === "delivered" || order.status === "cancelled") return false;
  if (!order.requiredDeliveryAt) return false;
  const due = new Date(order.requiredDeliveryAt).getTime();
  return !Number.isNaN(due) && due >= now.getTime() && due <= now.getTime() + DUE_SOON_MS;
}

export type OrderListFilter = SupplierOrderStatus | "chased" | "all";

/**
 * Chased is only for an order that was chased and is still awaiting a reply.
 * Marking it confirmed, partial, delivered, or cancelled takes it off this list.
 */
export function isOpenChased(order: SupplierOrder): boolean {
  if (order.status !== "awaiting_reply") return false;
  return order.chaseCount > 0 || order.lastChasedAt.trim() !== "";
}

export function orderMatchesFilter(order: SupplierOrder, filter: OrderListFilter): boolean {
  if (filter === "all") return true;
  if (filter === "chased") return isOpenChased(order);
  if (filter === "awaiting_reply") return order.status === "awaiting_reply" && !isOpenChased(order);
  return order.status === filter;
}

export function chaseCardLine(order: SupplierOrder): string {
  const count = order.chaseCount > 0 ? order.chaseCount : order.lastChasedAt.trim() ? 1 : 0;
  if (count <= 0) return "";
  const times = `Chased ${count} ${count === 1 ? "time" : "times"}`;
  if (!order.lastChasedAt.trim()) return times;
  const when = formatOrderDue(order.lastChasedAt);
  return when ? `${times} · ${when}` : times;
}

export function chaseSummary(order: SupplierOrder): string {
  const count = order.chaseCount > 0 ? order.chaseCount : order.lastChasedAt.trim() ? 1 : 0;
  if (count <= 0) return "Not chased yet.";
  const times = `Chased ${count} ${count === 1 ? "time" : "times"}.`;
  if (!order.lastChasedAt.trim()) return times;
  return `${times} Last chased ${formatOrderDue(order.lastChasedAt)}.`;
}

const STATUS_RANK: Record<SupplierOrderStatus, number> = {
  awaiting_reply: 0,
  confirmed: 1,
  partial: 2,
  delivered: 3,
  cancelled: 4,
};

export function compareOrders(a: SupplierOrder, b: SupplierOrder): number {
  const rank = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (rank !== 0) return rank;
  const aDue = new Date(a.replyBy).getTime();
  const bDue = new Date(b.replyBy).getTime();
  if (a.status === "awaiting_reply") return aDue - bDue;
  return bDue - aDue || a.poNumber.localeCompare(b.poNumber);
}
