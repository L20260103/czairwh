import { formatQty } from "@/lib/inventory/inventory";
import type { MovementType } from "@/lib/inventory/types";

/** Day and month in Sydney, for example 2 Dec. Date-only values keep that calendar day. */
export function formatShortSydneyDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00Z`) : new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Australia/Sydney",
    day: "numeric",
    month: "short",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const } : {}),
  }).format(date);
  return formatted.replace(",", "");
}

/** Calendar date in Sydney, for example 2 Dec 2026. */
export function formatSydneyDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Australia/Sydney",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** 墨尔本时间，例如 2026/11/04 10:20。 */
export function formatMelbourneTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Melbourne",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/** 库位文本。null 和空白都当成没填，不参与搜索命中「null」。 */
export function locationText(location: string | null | undefined): string {
  if (typeof location !== "string") return "";
  return location.trim().replace(/\s+/g, " ");
}

/** 单独一格里的库位。没填时用「—」，和工单号、备注的空值一样。 */
export function displayLocation(location: string | null | undefined): string {
  return locationText(location) || "—";
}

/** 用「 · 」拼接非空片段。库位为空时不占一段；全部为空时返回「—」。 */
export function joinMeta(parts: Array<string | null | undefined>): string {
  const seen = new Set<string>();
  const text = parts
    .map((part) => (part ?? "").trim())
    .filter((part) => {
      if (!part) return false;
      const key = part.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(" · ");
  return text || "—";
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * 一边已经包含另一边（忽略大小写和连续空格）时，再拼一次就是重复。
 * 例如中文名里已经写了 WiFi Kit，或中英文都是 iZone。
 */
export function nameRepeats(nameZh: string, nameEn: string): boolean {
  const zh = normalizeName(nameZh);
  const en = normalizeName(nameEn);
  if (!zh || !en) return true;
  return zh.includes(en) || en.includes(zh);
}

/**
 * English name for the UI. Uses name_en when it is present, otherwise name_zh.
 * If both are the same text, it is shown once.
 */
export function bilingualLabel(nameZh: string, nameEn: string): string {
  const zh = nameZh.trim();
  const en = nameEn.trim();
  if (en && zh && normalizeName(en) === normalizeName(zh)) return en;
  return en || zh;
}

/** A material has one name, stored in name_en. */
export function materialName(material: { nameEn: string } | null | undefined): string {
  return material?.nameEn.trim() ?? "";
}

/** Stored values that stay readable in English before the data migration runs. */
const STORED_TEXT: Record<string, string> = {
  水管区: "Pipe Area",
  顶墙货架: "Top Wall Racking",
  右墙货架: "Right Wall Racking",
  前墙货架: "Front Wall Racking",
  小货架: "Small Racking",
  回收垃圾箱: "Recycling bin",
  清洁工具: "Cleaning tools",
  盘点入库: "Stocktake in",
  盘点出库: "Stocktake out",
  库存调整: "Stock adjustment",
  放入货位: "Placed on map",
  移出货位: "Removed from map",
  待补: "Pending",
};

/** Show the English form of a known stored value. Other text is unchanged. */
export function displayStoredText(value: string | null | undefined): string {
  if (typeof value !== "string") return "";
  const text = value.trim();
  return STORED_TEXT[text] ?? value;
}

/** 未含 GST 的澳元价格，例如 A$12.50。导出表格仍用这个写法。 */
export function formatAud(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value < 0 ? "-" : "";
  return `${sign}A$${Math.abs(value).toFixed(2)}`;
}

export { formatDollars, formatPricePair, incGstAmount } from "@/lib/gst";

/**
 * Job text stored on a movement. A Tradify-style value such as
 * "JB16965 - 3 Dane Street, Box Hill Nth" is shown as the number plus the place.
 * A blank job is "—".
 */
export function formatJobText(jobNumber: string | null | undefined): string {
  const text = displayStoredText(jobNumber).trim();
  if (!text) return "—";
  const split = text.match(/^(JB\d+)\s*[-–—]\s*(.+)$/i);
  if (split) return `${split[1].toUpperCase()} · ${split[2].trim()}`;
  if (/^JB\d+$/i.test(text)) return text.toUpperCase();
  return text;
}

/** Employee stored on a movement. Blank is "—". */
export function formatPersonText(name: string | null | undefined): string {
  return displayStoredText(name).trim() || "—";
}

export function movementTypeLabel(type: MovementType): string {
  switch (type) {
    case "receipt":
      return "Receipt";
    case "issue":
      return "Issue";
    default:
      return "Return";
  }
}

/** Success toast shared by the movement page and the catalogue dialog. */
export function postedMovementSummary(movement: {
  type: MovementType;
  quantity: number;
  beforeQty: number;
  afterQty: number;
}): string {
  return `${movementTypeLabel(movement.type)} saved: ${formatQty(movement.quantity)}. On hand ${formatQty(movement.beforeQty)} → ${formatQty(movement.afterQty)}`;
}

