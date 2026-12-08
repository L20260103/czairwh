import type { Category, Material, Supplier, SupplierProduct } from "@/lib/inventory/types";

/** 产品页左侧的供应商树。供应商下面是类别表里的真实路径，不按类别名写死分组。 */
export interface SupplierTreeNode {
  id: string;
  label: string;
  depth: number;
  supplierId: string | null;
  /** 这个节点对应的类别。供应商根节点和未分类是 null。 */
  categoryId: string | null;
  /** 叶子类别按 specs.r_value 拆出来的一组。类别节点本身是 null。 */
  rating: string | null;
  materialIds: string[];
  children: SupplierTreeNode[];
}

export interface PriceCell {
  materialId: string;
  price: number;
  note: string;
  code: string;
}

/** 比较表的一行。同一规格的物料共用一行，每个供应商一格。 */
export interface ComparisonRow {
  id: string;
  size: string;
  haystack: string;
  cells: Map<string, PriceCell[]>;
}

export interface ComparisonScope {
  categoryIds?: readonly string[] | null;
  /** 只比较这个 R 值。来自树节点，不看来类别叫什么。 */
  rValue?: string | null;
}

interface Draft {
  category: Category;
  direct: Material[];
  children: Map<string, Draft>;
}

function categoryLabel(category: Category): string {
  return category.nameEn.trim() || category.nameZh.trim() || "Untitled";
}

function canonical(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/\s+/g, " ");
  return text || null;
}

/** 规格里的 R 值。数字 0.6 和文字 R0.6 都收成 R0.6。没有这个规格就是 null。 */
export function rValueLabel(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return `R${String(value)}`;
  const text = canonical(value);
  if (!text) return null;
  const compact = text.replace(/\s+/g, "");
  if (/^r\d/i.test(compact)) return compact.replace(/^r/i, "R");
  if (/^\d/.test(compact)) return `R${compact}`;
  return compact;
}

function rRank(value: string): number {
  const match = value.match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
}

function compareRating(a: string, b: string): number {
  const delta = rRank(a) - rRank(b);
  return delta !== 0 ? delta : a.localeCompare(b, "en");
}

function measurement(value: string, unit: "mm" | "m"): string {
  const compact = value.replace(/\s+/g, "");
  if (new RegExp(`${unit}$`, "i").test(compact)) return compact;
  if (/[a-z]/i.test(compact)) return compact;
  return `${compact}${unit}`;
}

function firstValue(specs: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(specs, key)) continue;
    const value = canonical(specs[key]);
    if (value) return value;
  }
  return null;
}

function lengthText(specs: Record<string, unknown>): string {
  const length = firstValue(specs, ["length", "length_m"]);
  return length ? measurement(length, "m") : "";
}

function sizePhrase(specs: Record<string, unknown>): string {
  const diameter = firstValue(specs, ["diameter_mm", "diameter", "duct_diameter_mm", "size_mm"]);
  const length = lengthText(specs);
  if (diameter && length) return `${measurement(diameter, "mm")} x ${length}`;
  if (diameter) return measurement(diameter, "mm");
  return firstValue(specs, ["size"]) ?? "";
}

/** 报价、页码、备注不算产品规格，避免同一尺寸因为价格本字段对不上。 */
function isIdentitySpec(key: string): boolean {
  const name = key.toLowerCase();
  if (name.startsWith("price")) return false;
  if (name === "page" || name === "pdf_page" || name.endsWith("_page")) return false;
  if (name === "note" || name === "notes" || name === "description" || name === "description_as_printed") return false;
  if (name === "brand" || name === "brand_supplier" || name === "gst" || name.endsWith("_basis")) return false;
  if (name.startsWith("web_specs_") || name.startsWith("stock_status")) return false;
  if (name === "similar_existing_sku" || name === "specs_source" || name === "category_note" || name === "group_note") return false;
  if (name === "ordered_by" || name === "purchased_by") return false;
  return true;
}

function identityValue(key: string, value: unknown): string | null {
  if (key === "r_value") return rValueLabel(value);
  if (key === "length" || key === "length_m") {
    const text = canonical(value);
    return text ? measurement(text, "m") : null;
  }
  if (key === "diameter_mm" || key === "diameter" || key === "duct_diameter_mm" || key === "size_mm") {
    const text = canonical(value);
    return text ? measurement(text, "mm") : null;
  }
  return canonical(value);
}

function identityEntries(specs: Record<string, unknown>): [string, string][] {
  const entries: [string, string][] = [];
  for (const key of Object.keys(specs).sort()) {
    if (!isIdentitySpec(key)) continue;
    const value = identityValue(key, specs[key]);
    if (value) entries.push([key, value]);
  }
  return entries;
}

function specSignature(material: Material): string {
  const entries = identityEntries(material.specs ?? {});
  if (entries.length === 0) return `material:${material.id}`;
  return entries.map(([key, value]) => `${key}=${value}`).join("\n");
}

function comparisonLabel(material: Material): string {
  const specs = material.specs ?? {};
  const rating = rValueLabel(specs.r_value);
  const size = sizePhrase(specs);
  if (rating && size) return `${rating} · ${size}`;
  if (size) return size;
  const imperial = canonical(specs.imperial);
  if (imperial) {
    const length = lengthText(specs);
    return length ? `${imperial} · ${length}` : imperial;
  }
  if (rating) return rating;
  const values = identityEntries(specs).map(([, value]) => value);
  if (values.length > 0) return values.slice(0, 3).join(" · ");
  return material.nameEn.trim() || material.sku;
}

function toCategoryNodes(drafts: Draft[], depth: number, supplierId: string, parentsWithChildren: Set<string>): SupplierTreeNode[] {
  const sorted = drafts.slice().sort((a, b) => {
    const order = a.category.sortOrder - b.category.sortOrder;
    if (order !== 0) return order;
    const name = categoryLabel(a.category).localeCompare(categoryLabel(b.category), "en");
    return name !== 0 ? name : a.category.id.localeCompare(b.category.id);
  });
  return sorted.map((draft) => {
    const childNodes = toCategoryNodes([...draft.children.values()], depth + 1, supplierId, parentsWithChildren);
    const isLeaf = !parentsWithChildren.has(draft.category.id);
    const ratings = new Map<string, string[]>();
    if (isLeaf) {
      for (const material of draft.direct) {
        const rating = rValueLabel(material.specs?.r_value);
        if (!rating) continue;
        const bucket = ratings.get(rating) ?? [];
        bucket.push(material.id);
        ratings.set(rating, bucket);
      }
    }
    const ratingNodes: SupplierTreeNode[] = [...ratings.keys()].sort(compareRating).map((rating) => ({
      id: `${supplierId}/c/${draft.category.id}/r/${encodeURIComponent(rating)}`,
      label: rating,
      depth: depth + 1,
      supplierId,
      categoryId: draft.category.id,
      rating,
      materialIds: ratings.get(rating) ?? [],
      children: [],
    }));
    const ids = new Set(draft.direct.map((material) => material.id));
    for (const child of childNodes) for (const id of child.materialIds) ids.add(id);
    return {
      id: `${supplierId}/c/${draft.category.id}`,
      label: categoryLabel(draft.category),
      depth,
      supplierId,
      categoryId: draft.category.id,
      rating: null,
      materialIds: [...ids],
      children: [...childNodes, ...ratingNodes],
    };
  });
}

export function buildSupplierTree(
  categories: Category[],
  materials: Material[],
  offers: SupplierProduct[],
  suppliers: Supplier[],
): SupplierTreeNode[] {
  const active = new Map(materials.filter((material) => material.active).map((material) => [material.id, material]));
  const byId = new Map(categories.map((category) => [category.id, category]));
  const parentsWithChildren = new Set(
    categories.flatMap((category) => (category.parentId ? [category.parentId] : [])),
  );
  const bySupplier = new Map<string, Map<string, Material>>();
  for (const offer of offers) {
    const material = active.get(offer.materialId);
    if (!material) continue;
    const bucket = bySupplier.get(offer.supplierId) ?? new Map<string, Material>();
    bucket.set(material.id, material);
    bySupplier.set(offer.supplierId, bucket);
  }
  return suppliers
    .filter((supplier) => (bySupplier.get(supplier.id)?.size ?? 0) > 0)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id))
    .map((supplier) => {
      const drafts = new Map<string, Draft>();
      const roots = new Map<string, Draft>();
      const uncategorised: Material[] = [];
      const ensureChain = (categoryId: string) => {
        const chain: Category[] = [];
        const seen = new Set<string>();
        let current = byId.get(categoryId);
        while (current && !seen.has(current.id)) {
          seen.add(current.id);
          chain.push(current);
          current = current.parentId ? byId.get(current.parentId) : undefined;
        }
        chain.reverse();
        let parent: Draft | null = null;
        for (const category of chain) {
          let draft = drafts.get(category.id);
          if (!draft) {
            draft = { category, direct: [], children: new Map() };
            drafts.set(category.id, draft);
          }
          if (parent) parent.children.set(category.id, draft);
          else roots.set(category.id, draft);
          parent = draft;
        }
      };
      for (const material of bySupplier.get(supplier.id)?.values() ?? []) {
        if (!byId.has(material.categoryId)) {
          uncategorised.push(material);
          continue;
        }
        ensureChain(material.categoryId);
        const draft = drafts.get(material.categoryId);
        if (draft && !draft.direct.some((item) => item.id === material.id)) draft.direct.push(material);
      }
      const children = toCategoryNodes([...roots.values()], 1, supplier.id, parentsWithChildren);
      if (uncategorised.length > 0) {
        children.push({
          id: `${supplier.id}/uncategorised`,
          label: "Uncategorised",
          depth: 1,
          supplierId: supplier.id,
          categoryId: null,
          rating: null,
          materialIds: uncategorised.map((material) => material.id),
          children: [],
        });
      }
      return {
        id: supplier.id,
        label: supplier.name,
        depth: 0,
        supplierId: supplier.id,
        categoryId: null,
        rating: null,
        materialIds: [...(bySupplier.get(supplier.id)?.keys() ?? [])],
        children,
      };
    });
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

/**
 * 按规格比较当前类别里各供应商的价格。
 * 同一套规格一行。没有规格的物料各自一行，不按类别名归类。
 */
export function buildComparison(
  materials: Material[],
  offers: SupplierProduct[],
  suppliers: Supplier[],
  scope?: ComparisonScope,
): { suppliers: Supplier[]; rows: ComparisonRow[] } {
  const categoryIds = scope?.categoryIds ? new Set(scope.categoryIds) : null;
  const rValue = scope?.rValue ? rValueLabel(scope.rValue) : null;
  const rows = new Map<string, ComparisonRow>();
  const used = new Set<string>();
  for (const material of materials) {
    if (!material.active) continue;
    if (categoryIds && !categoryIds.has(material.categoryId)) continue;
    const rating = rValueLabel(material.specs?.r_value);
    if (rValue && rating !== rValue) continue;
    const mine = offers.filter((offer) => offer.materialId === material.id);
    if (mine.length === 0) continue;
    const signature = specSignature(material);
    const label = comparisonLabel(material);
    const row = rows.get(signature) ?? { id: signature, size: label, haystack: label.toLowerCase(), cells: new Map() };
    row.haystack = `${row.haystack} ${material.sku} ${material.czCode} ${material.nameEn} ${material.nameZh}`.toLowerCase();
    rows.set(signature, row);
    const insulation = typeof material.specs?.insulation === "string" ? material.specs.insulation.trim() : "";
    for (const offer of mine) {
      used.add(offer.supplierId);
      const list = row.cells.get(offer.supplierId) ?? [];
      row.haystack = `${row.haystack} ${offer.supplierCode}`.toLowerCase();
      list.push({ materialId: material.id, price: offer.priceExGst, note: insulation, code: offer.supplierCode });
      row.cells.set(offer.supplierId, list);
    }
  }
  const columns = suppliers.filter((supplier) => used.has(supplier.id)).slice().sort((a, b) => a.name.localeCompare(b.name, "en"));
  return {
    suppliers: columns,
    rows: [...rows.values()].sort((a, b) => a.size.localeCompare(b.size, "en", { numeric: true }) || a.id.localeCompare(b.id)),
  };
}
