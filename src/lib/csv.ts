import { displayStoredText, formatAud, formatMelbourneTime, locationText, movementTypeLabel } from "@/lib/format";
import { categoryPath, cheapestOffers, supplierName } from "@/lib/inventory/catalog";
import { flattenedSpecKeys, specCsvCells, uniqueSpecHeaders } from "@/lib/inventory/specs";
import {
  consumableCategoryIds,
  formatQty,
  getOnHand,
  getReorderSuggestions,
  reorderShortfall,
  stockedMaterialIds,
  withDerivedBalances,
} from "@/lib/inventory/inventory";
import type { InventoryState, Material } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";

function escapeCell(value: unknown): string {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(escapeCell).join(",")).join("\r\n");
}

function materialNames(material: Material): [string, string] {
  return [material.nameZh, material.nameEn];
}

function cheapestText(state: InventoryState, materialId: string): [string, string, string, string] {
  const best = cheapestOffers(state.supplierProducts, materialId)[0];
  if (!best) return ["", "", "", ""];
  return [supplierName(state.suppliers, best.supplierId), best.supplierCode, best.supplierProductName, formatAud(best.priceExGst)];
}

/** 库存快照 CSV。常用技术参数各占一列，其余键放进「其余参数」JSON。 */
export function inventorySnapshotCsv(state: InventoryState): string {
  const materials = state.materials.slice().sort((a, b) => a.sku.localeCompare(b.sku));
  const specKeys = flattenedSpecKeys(materials);
  const header = [
    "SKU",
    "Chinese name",
    "English name",
    "Category",
    "Unit",
    "Location",
    "Minimum stock",
    "On hand",
    "Suggested reorder",
    "Cheapest supplier",
    "Supplier code",
    "Supplier product name",
    "Price ex GST",
    "Notes",
    ...uniqueSpecHeaders(specKeys),
    "Other specs",
  ];
  const stockedIds = stockedMaterialIds(state);
  const consumableIds = consumableCategoryIds(state.categories);
  const rows = materials.map((material) => {
    const stocked = stockedIds.has(material.id);
    const consumable = consumableIds.has(material.categoryId);
    const onHand = getOnHand(state, material.id);
    // 没入过库的目录货，以及安装耗材以外的物料，不算缺货，建议补货量记 0。
    const suggested = reorderShortfall(material.minStock, onHand, stocked, consumable);
    const [nameZh, nameEn] = materialNames(material);
    return [
      material.sku,
      nameZh,
      nameEn,
      categoryPath(state.categories, material.categoryId),
      getUnit(material.unit).label,
      displayStoredText(locationText(material.location)),
      formatQty(material.minStock),
      formatQty(onHand),
      formatQty(suggested),
      ...cheapestText(state, material.id),
      material.note,
      ...specCsvCells(material.specs, specKeys),
    ];
  });
  return toCsv([header, ...rows]);
}

/** 全部流水 CSV（按时间顺序，前后数量用重算结果）。 */
export function movementsCsv(state: InventoryState): string {
  const header = [
    "Time (Melbourne)",
    "Type",
    "SKU",
    "Chinese name",
    "English name",
    "Unit",
    "Quantity",
    "Before",
    "After",
    "Operator",
    "Job",
    "Recipient",
    "Supplier",
    "Reference",
    "Notes",
  ];
  const materials = new Map(state.materials.map((m) => [m.id, m]));
  const rows = withDerivedBalances(state).map((movement) => {
    const material = materials.get(movement.materialId);
    return [
      formatMelbourneTime(movement.at),
      movementTypeLabel(movement.type),
      material?.sku ?? "",
      material?.nameZh ?? "",
      material?.nameEn ?? "",
      material ? getUnit(material.unit).label : "",
      formatQty(movement.quantity),
      formatQty(movement.derivedBefore),
      formatQty(movement.derivedAfter),
      displayStoredText(movement.operator),
      displayStoredText(movement.jobNumber),
      displayStoredText(movement.recipient),
      movement.supplierId ? supplierName(state.suppliers, movement.supplierId) : "",
      displayStoredText(movement.reference),
      displayStoredText(movement.notes),
    ];
  });
  return toCsv([header, ...rows]);
}

/** 待补货建议 CSV。 */
export function reorderCsv(state: InventoryState): string {
  const header = [
    "SKU",
    "Chinese name",
    "English name",
    "Category",
    "Unit",
    "Location",
    "On hand",
    "Minimum stock",
    "Suggested reorder",
    "Cheapest supplier",
    "Supplier code",
    "Supplier product name",
    "Price ex GST",
    "Note",
  ];
  const explanation = "Suggestion only. No purchase order is sent. Suggested quantity is minimum stock minus on hand. Price is the lowest ex-GST offer.";
  const rows = getReorderSuggestions(state).map((item) => [
    item.material.sku,
    item.material.nameZh,
    item.material.nameEn,
    categoryPath(state.categories, item.material.categoryId),
    getUnit(item.material.unit).label,
    displayStoredText(locationText(item.material.location)),
    formatQty(item.onHand),
    formatQty(item.material.minStock),
    formatQty(item.suggested),
    ...cheapestText(state, item.material.id),
    explanation,
  ]);
  return toCsv([header, ...rows]);
}

/** 在浏览器里触发下载。 */
export function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
