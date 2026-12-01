import type { Material, SupplierProduct } from "@/lib/inventory/types";

export interface ScanMatch {
  material: Material;
  via: "cz" | "sku" | "supplier";
}

function same(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

/** 先 CZ 码，再 SKU，再供应商货号。都是整段相等，不是包含。 */
export function resolveScan(code: string, materials: Material[], offers: SupplierProduct[]): ScanMatch[] {
  const needle = code.trim();
  if (!needle) return [];
  const active = materials.filter((material) => material.active);
  const byCz = active.filter((material) => same(material.czCode, needle));
  if (byCz.length > 0) return byCz.map((material) => ({ material, via: "cz" }));
  const bySku = active.filter((material) => same(material.sku, needle));
  if (bySku.length > 0) return bySku.map((material) => ({ material, via: "sku" }));
  const ids = new Set(offers.filter((offer) => same(offer.supplierCode, needle)).map((offer) => offer.materialId));
  return active.filter((material) => ids.has(material.id)).map((material) => ({ material, via: "supplier" }));
}
