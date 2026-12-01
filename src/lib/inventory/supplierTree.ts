import type { Category, Material, Supplier, SupplierProduct } from "@/lib/inventory/types";

/** 产品页的供应商树。供应商来自 supplier_products，物料仍只有一个 category_id。 */
export type CompareKind = "pair-coil" | "insulated" | "nude" | "semi-rigid" | "spiral";

export interface SupplierTreeNode {
  id: string;
  label: string;
  depth: number;
  supplierId: string | null;
  compare: CompareKind | null;
  rating: string | null;
  materialIds: string[];
  children: SupplierTreeNode[];
}

const LEVEL2_ORDER = ["Pair Coil", "Duct Work", "AC Unit", "Piping Support", "Consumable Items", "Grilles", "Equipment", "Other"];
const DUCT_ORDER = ["Thermal Ducting (Insulated)", "Nude Duct", "Semi Rigid", "Spiral"];
const RATING_ORDER = ["R0.6", "R1.0", "R1.5", "R2"];
const AC_ROOTS = new Set(["Altherma", "Controllers", "Ducted Accessories", "Ducted Systems", "Multi Systems", "Rooftop", "SkyAir", "Split Systems", "VRV"]);
const PIPING = new Set(["Condenser Brackets", "Pipe Supports", "Pipe Ducting", "Copper Tube & Fittings", "Line Fittings", "Zoomlock"]);
const AIRSMART_DUCT = new Set(["Airsmart - SmartFlex Final Flex Duct", "Airsmart - SmartFlow Primary Duct", "Airsmart - SmartFlow Duct Accessories"]);
const AIRSMART_GRILLES = new Set(["Airsmart - Linear Grilles", "Airsmart - Round Air Grilles"]);
const AIRSMART_CONSUMABLE = new Set(["Airsmart - Consumables", "Airsmart - Tools"]);

export const COMPARE_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "All types" },
  { value: "pair-coil", label: "Pair Coil" },
  { value: "insulated", label: "Thermal Ducting (Insulated)" },
  { value: "nude", label: "Nude Duct" },
  { value: "semi-rigid", label: "Semi Rigid" },
  { value: "spiral", label: "Spiral" },
];

interface Group {
  level2: string;
  level3: string | null;
  level4: string | null;
  compare: CompareKind | null;
  rating: string | null;
}

function namesFrom(categories: Category[], categoryId: string): { root: string; self: string } {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const self = byId.get(categoryId);
  const selfName = self?.nameEn.trim() || self?.nameZh.trim() || "";
  let root = selfName;
  const seen = new Set<string>();
  let current = self;
  while (current?.parentId && !seen.has(current.id)) {
    seen.add(current.id);
    const parent = byId.get(current.parentId);
    if (!parent) break;
    root = parent.nameEn.trim() || parent.nameZh.trim();
    current = parent;
  }
  return { root, self: selfName };
}

export function insulationRating(name: string): string | null {
  if (/R0\.?6/i.test(name)) return "R0.6";
  if (/R1\.?5/i.test(name)) return "R1.5";
  if (/R2(\.0)?([^0-9]|$)/i.test(name)) return "R2";
  if (/R1(\.0)?([^0-9.]|$)/i.test(name)) return "R1.0";
  return null;
}

function isSemiRigid(material: Material): boolean {
  return /semi[- ]?rigid/i.test(material.nameEn) || /^(SRAD|ASRD)/i.test(material.sku);
}

function isNude(material: Material): boolean {
  return /nude/i.test(material.nameEn);
}

export function materialGroup(material: Material, categories: Category[]): Group {
  const { root, self } = namesFrom(categories, material.categoryId);
  if (root === "Pair Coil" || self === "Pair Coil") {
    return { level2: "Pair Coil", level3: self === "Pair Coil" ? null : self, level4: null, compare: "pair-coil", rating: null };
  }
  const duct = root === "Ducting" || self === "Ducting" || AIRSMART_DUCT.has(self);
  if (duct) {
    if (isSemiRigid(material)) return { level2: "Duct Work", level3: "Semi Rigid", level4: null, compare: "semi-rigid", rating: null };
    if (isNude(material)) return { level2: "Duct Work", level3: "Nude Duct", level4: null, compare: "nude", rating: null };
    if (self === "Spiral Ducting") return { level2: "Duct Work", level3: "Spiral", level4: null, compare: "spiral", rating: null };
    const rating = insulationRating(material.nameEn);
    if (self === "Thermal Ducting" || ((self.includes("SmartFlow Primary") || self.includes("SmartFlex")) && rating)) {
      return { level2: "Duct Work", level3: "Thermal Ducting (Insulated)", level4: rating, compare: "insulated", rating };
    }
    return { level2: "Duct Work", level3: self, level4: null, compare: null, rating: null };
  }
  if (PIPING.has(self)) return { level2: "Piping Support", level3: self, level4: null, compare: null, rating: null };
  if (root === "Installation Consumables" || AIRSMART_CONSUMABLE.has(self)) {
    return { level2: "Consumable Items", level3: self, level4: null, compare: null, rating: null };
  }
  if (AIRSMART_GRILLES.has(self)) return { level2: "Grilles", level3: self, level4: null, compare: null, rating: null };
  if (root === "Airsmart") return { level2: "Equipment", level3: self, level4: null, compare: null, rating: null };
  if (AC_ROOTS.has(root)) return { level2: "AC Unit", level3: root, level4: self === root ? null : self, compare: null, rating: null };
  return { level2: "Other", level3: self, level4: null, compare: null, rating: null };
}

interface Bucket {
  ids: Set<string>;
  children: Map<string, Bucket>;
  compare: CompareKind | null;
  rating: string | null;
}

function bucket(): Bucket {
  return { ids: new Set(), children: new Map(), compare: null, rating: null };
}

function take(map: Map<string, Bucket>, key: string): Bucket {
  const found = map.get(key);
  if (found) return found;
  const next = bucket();
  map.set(key, next);
  return next;
}

function sortedKeys(keys: string[], order: string[]): string[] {
  return keys.slice().sort((a, b) => {
    const ai = order.indexOf(a);
    const bi = order.indexOf(b);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    return a.localeCompare(b, "en");
  });
}

function orderFor(label: string): string[] {
  if (label === "Duct Work") return DUCT_ORDER;
  if (label === "Thermal Ducting (Insulated)") return RATING_ORDER;
  return [];
}

function toNodes(map: Map<string, Bucket>, depth: number, supplierId: string, prefix: string, order: string[]): SupplierTreeNode[] {
  return sortedKeys([...map.keys()], order).map((label) => {
    const child = map.get(label)!;
    const id = `${prefix}/${label}`;
    return {
      id,
      label,
      depth,
      supplierId,
      compare: child.compare,
      rating: child.rating,
      materialIds: [...child.ids],
      children: toNodes(child.children, depth + 1, supplierId, id, orderFor(label)),
    };
  });
}

export function buildSupplierTree(categories: Category[], materials: Material[], offers: SupplierProduct[], suppliers: Supplier[]): SupplierTreeNode[] {
  const active = new Map(materials.filter((material) => material.active).map((material) => [material.id, material]));
  const bySupplier = new Map<string, Map<string, Bucket>>();
  const supplierIds = new Map(offers.map((offer) => [offer.supplierId, new Set<string>()]));
  for (const offer of offers) {
    const material = active.get(offer.materialId);
    if (!material) continue;
    supplierIds.get(offer.supplierId)?.add(material.id);
    const group = materialGroup(material, categories);
    const levels = bySupplier.get(offer.supplierId) ?? new Map<string, Bucket>();
    bySupplier.set(offer.supplierId, levels);
    const level2 = take(levels, group.level2);
    level2.ids.add(material.id);
    if (group.level2 === "Pair Coil") level2.compare = "pair-coil";
    if (!group.level3) continue;
    const level3 = take(level2.children, group.level3);
    level3.ids.add(material.id);
    if (group.level3 === "Thermal Ducting (Insulated)") level3.compare = "insulated";
    if (group.level3 === "Nude Duct") level3.compare = "nude";
    if (group.level3 === "Semi Rigid") level3.compare = "semi-rigid";
    if (group.level3 === "Spiral") level3.compare = "spiral";
    if (!group.level4) continue;
    const level4 = take(level3.children, group.level4);
    level4.ids.add(material.id);
    level4.compare = group.compare;
    level4.rating = group.level4;
  }
  return suppliers
    .filter((supplier) => (supplierIds.get(supplier.id)?.size ?? 0) > 0)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map((supplier) => ({
      id: supplier.id,
      label: supplier.name,
      depth: 0,
      supplierId: supplier.id,
      compare: null,
      rating: null,
      materialIds: [...(supplierIds.get(supplier.id) ?? [])],
      children: toNodes(bySupplier.get(supplier.id) ?? new Map(), 1, supplier.id, supplier.id, LEVEL2_ORDER),
    }));
}

export function findSupplierNode(nodes: SupplierTreeNode[], id: string): SupplierTreeNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const child = findSupplierNode(node.children, id);
    if (child) return child;
  }
  return null;
}

/** 这一支如果正好是该供应商在这些类别里的全部物料，目录查询可以按类别收窄，不必传几千个 id。 */
export function branchUsesCategories(node: SupplierTreeNode, materials: Material[], offers: SupplierProduct[]): boolean {
  if (!node.supplierId || node.depth === 0 || node.rating) return false;
  const ids = new Set(node.materialIds);
  const categories = new Set(materials.filter((material) => ids.has(material.id)).map((material) => material.categoryId));
  if (categories.size === 0) return false;
  for (const material of materials) {
    if (!material.active || !categories.has(material.categoryId)) continue;
    const linked = offers.some((offer) => offer.materialId === material.id && offer.supplierId === node.supplierId);
    if (linked && !ids.has(material.id)) return false;
  }
  return true;
}

export function compareKindForNode(node: SupplierTreeNode): string | null {
  if (!node.compare) return null;
  if (node.compare === "insulated" && node.rating) return `insulated:${node.rating}`;
  if (node.compare === "insulated" && node.label !== "Thermal Ducting (Insulated)" && node.label !== "Duct Work") return null;
  return node.compare;
}

export function impliedCompare(search: string): string | null {
  const text = search.trim().toLowerCase();
  if (!text) return null;
  if (text.includes("pair coil")) return "pair-coil";
  if (text.includes("semi rigid") || text.includes("semi-rigid")) return "semi-rigid";
  if (text.includes("nude")) return "nude";
  if (text.includes("spiral")) return "spiral";
  if (/r0\.?6/.test(text)) return "insulated:R0.6";
  if (/r1\.?5/.test(text)) return "insulated:R1.5";
  if (/\br2\b/.test(text)) return "insulated:R2";
  if (/r1(\.0)?/.test(text) || text.includes("insulated") || text.includes("thermal")) return "insulated";
  return null;
}

export interface PriceCell {
  materialId: string;
  price: number;
  note: string;
  code: string;
}

/** 比较表只看当前选中的供应商和类别。空数组表示这个范围里没有物料。 */
export interface ComparisonScope {
  supplierId?: string | null;
  categoryIds?: readonly string[] | null;
}

export interface ComparisonRow {
  size: string;
  haystack: string;
  cells: Map<string, PriceCell[]>;
}

function trimNumber(raw: string): string {
  const value = Number(raw);
  if (!Number.isFinite(value)) return raw;
  return Number.isInteger(value) ? String(value) : String(value);
}

/** 数字或「6 m / 150mm」收成 6m、150mm。英寸尺寸保持原样。 */
function measurement(value: unknown, unit: "mm" | "m"): string {
  if (typeof value === "number" && Number.isFinite(value)) return `${trimNumber(String(value))}${unit}`;
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/["″]|inch|\bin\b/i.test(trimmed) && !/mm/i.test(trimmed)) return trimmed.replace(/\s+/g, "");
  const match = trimmed.match(/(\d+(?:\.\d+)?)(?:\s*(mm|m)\b)?/i);
  if (!match?.[1]) return trimmed.replace(/\s+/g, "");
  const suffix = (match[2] ?? unit).toLowerCase() === "mm" ? "mm" : "m";
  return `${trimNumber(match[1])}${suffix}`;
}

function diameterLabel(specs: Material["specs"]): string {
  if (specs.diameter_mm != null && specs.diameter_mm !== "") return measurement(specs.diameter_mm, "mm");
  if (specs.diameter != null && specs.diameter !== "") return measurement(specs.diameter, "mm");
  return "";
}

function lengthLabel(specs: Material["specs"]): string {
  if (specs.length == null || specs.length === "") return "";
  return measurement(specs.length, "m");
}

/** 品名里的 6m x 150mm、150mm x 6m、6m-150mm 都收成 150mm x 6m。 */
function sizeFromName(name: string): { diameter: string; length: string } | null {
  const patterns: Array<{ re: RegExp; diameter: number; length: number }> = [
    { re: /(\d+(?:\.\d+)?)\s*mm\s*[x×]\s*(\d+(?:\.\d+)?)\s*m\b/i, diameter: 1, length: 2 },
    { re: /(\d+(?:\.\d+)?)\s*m\s*[x×]\s*(\d+(?:\.\d+)?)\s*mm\b/i, diameter: 2, length: 1 },
    { re: /(\d+(?:\.\d+)?)\s*m\s*[-–]\s*(\d+(?:\.\d+)?)\s*mm\b/i, diameter: 2, length: 1 },
    { re: /(\d+(?:\.\d+)?)\s*mm\s*[-–]\s*(\d+(?:\.\d+)?)\s*m\b/i, diameter: 1, length: 2 },
  ];
  for (const pattern of patterns) {
    const match = name.match(pattern.re);
    const diameter = match?.[pattern.diameter];
    const length = match?.[pattern.length];
    if (!diameter || !length) continue;
    return { diameter: `${trimNumber(diameter)}mm`, length: `${trimNumber(length)}m` };
  }
  return null;
}

/** 同一 R 值和尺寸用同一个键，例如 R1.0 的 150mm x 6m。规格优先，缺了再拆品名。 */
function sizeOf(material: Material, kind: CompareKind): string {
  const imperial = typeof material.specs.imperial === "string" ? material.specs.imperial.trim() : "";
  if (kind === "pair-coil" && imperial) {
    const length = lengthLabel(material.specs);
    return [imperial, length].filter(Boolean).join(" · ");
  }
  let diameter = diameterLabel(material.specs);
  let length = lengthLabel(material.specs);
  if (!diameter || !length) {
    const parsed = sizeFromName(material.nameEn);
    if (parsed) {
      if (!diameter) diameter = parsed.diameter;
      if (!length) length = parsed.length;
    }
  }
  if (diameter && length) return `${diameter} x ${length}`;
  if (diameter) return diameter;
  if (length) return length;
  return material.nameEn;
}

export function buildComparison(
  kind: string,
  categories: Category[],
  materials: Material[],
  offers: SupplierProduct[],
  suppliers: Supplier[],
  scope?: ComparisonScope,
): { suppliers: Supplier[]; rows: ComparisonRow[] } {
  const rating = kind.startsWith("insulated:") ? kind.slice("insulated:".length) : null;
  const compare: CompareKind = (rating ? "insulated" : kind) as CompareKind;
  const supplierId = scope?.supplierId || null;
  const categoryIds = scope?.categoryIds ? new Set(scope.categoryIds) : null;
  const rows = new Map<string, ComparisonRow>();
  const used = new Set<string>();
  for (const material of materials) {
    if (!material.active) continue;
    if (categoryIds && !categoryIds.has(material.categoryId)) continue;
    const group = materialGroup(material, categories);
    if (group.compare !== compare) continue;
    if (rating && group.rating !== rating) continue;
    const mine = offers.filter((offer) => offer.materialId === material.id && (!supplierId || offer.supplierId === supplierId));
    if (mine.length === 0) continue;
    const size = sizeOf(material, compare);
    const rowKey = `${group.rating ?? ""}\u0000${size}`;
    const label = group.rating ? `${group.rating} · ${size}` : size;
    const row = rows.get(rowKey) ?? { size: label, haystack: label.toLowerCase(), cells: new Map() };
    row.haystack = `${row.haystack} ${material.sku} ${material.czCode} ${material.nameEn}`.toLowerCase();
    rows.set(rowKey, row);
    const insulation = typeof material.specs.insulation === "string" ? material.specs.insulation : "";
    const note = compare === "pair-coil" ? group.level3 ?? insulation : insulation;
    for (const offer of mine) {
      used.add(offer.supplierId);
      const list = row.cells.get(offer.supplierId) ?? [];
      row.haystack = `${row.haystack} ${offer.supplierCode}`.toLowerCase();
      list.push({ materialId: material.id, price: offer.priceExGst, note, code: offer.supplierCode });
      row.cells.set(offer.supplierId, list);
    }
  }
  const columns = suppliers.filter((supplier) => used.has(supplier.id)).slice().sort((a, b) => a.name.localeCompare(b.name, "en"));
  return {
    suppliers: columns,
    rows: [...rows.values()].sort((a, b) => a.size.localeCompare(b.size, "en", { numeric: true })),
  };
}
