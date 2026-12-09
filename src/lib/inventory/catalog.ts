import type {
  Category,
  CategoryDraft,
  CategoryErrors,
  Employee,
  EmployeeErrors,
  Supplier,
  SupplierDraft,
  SupplierErrors,
  SupplierOfferDraft,
  SupplierOfferInput,
  SupplierProduct,
} from "./types";
import { bilingualLabel } from "@/lib/format";
import { normalizeText } from "./inventory";

export const MAX_PRICE = 999999.99;

const LIMITS = {
  categoryZh: 80,
  categoryEn: 120,
  supplier: 80,
  contact: 120,
  code: 80,
  productName: 120,
  notes: 200,
  sortOrder: 100_000,
  employee: 40,
};

function tooLong(value: string, max: number, label: string): string | null {
  return value.length > max ? `${label} cannot be longer than ${max} characters.` : null;
}

/** 顶级在前，下级紧跟在上级后面。缺失上级的类别附在末尾。 */
export function categoriesInTreeOrder(categories: Category[]): { category: Category; depth: number }[] {
  const byParent = new Map<string | null, Category[]>();
  for (const category of categories) {
    const key = category.parentId;
    const list = byParent.get(key) ?? [];
    list.push(category);
    byParent.set(key, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder || bilingualLabel(a.nameZh, a.nameEn).localeCompare(bilingualLabel(b.nameZh, b.nameEn), "zh"));
  }
  const seen = new Set<string>();
  const ordered: { category: Category; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const category of byParent.get(parentId) ?? []) {
      if (seen.has(category.id)) continue;
      seen.add(category.id);
      ordered.push({ category, depth });
      walk(category.id, depth + 1);
    }
  };
  walk(null, 0);
  const pending = categories.filter((category) => !seen.has(category.id));
  pending.sort(
    (a, b) => a.sortOrder - b.sortOrder || bilingualLabel(a.nameZh, a.nameEn).localeCompare(bilingualLabel(b.nameZh, b.nameEn), "zh"),
  );
  for (const category of pending) {
    if (seen.has(category.id)) continue;
    seen.add(category.id);
    ordered.push({ category, depth: 0 });
    walk(category.id, 1);
  }
  return ordered;
}

export function categoryPath(categories: Category[], categoryId: string): string {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const names: string[] = [];
  const seen = new Set<string>();
  let current = byId.get(categoryId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    names.push(bilingualLabel(current.nameZh, current.nameEn));
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return names.reverse().join(" / ");
}

export function descendantIds(categories: Category[], categoryId: string): Set<string> {
  const ids = new Set<string>([categoryId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const category of categories) {
      if (category.parentId && ids.has(category.parentId) && !ids.has(category.id)) {
        ids.add(category.id);
        grew = true;
      }
    }
  }
  return ids;
}

export function categorySelectOptions(categories: Category[], excludeIds: Set<string> = new Set()): { value: string; label: string }[] {
  return categoriesInTreeOrder(categories)
    .filter(({ category }) => !excludeIds.has(category.id))
    .map(({ category }) => ({
      value: category.id,
      label: categoryPath(categories, category.id),
    }));
}

type CategoryResult =
  | { ok: true; value: { nameZh: string; nameEn: string; parentId: string | null; sortOrder: number } }
  | { ok: false; errors: CategoryErrors };

function sameName(left: string, right: string): boolean {
  return left.localeCompare(right, "zh", { sensitivity: "accent" }) === 0;
}

/** 校验类别。editingId 为正在修改的类别。中英文至少填一个。 */
export function validateCategory(categories: Category[], draft: CategoryDraft, editingId: string | undefined): CategoryResult {
  const errors: CategoryErrors = {};
  const existing = editingId ? categories.find((category) => category.id === editingId) : undefined;
  if (editingId && !existing) errors.form = "That category could not be found.";

  const nameZh = normalizeText(draft.nameZh);
  const nameEn = normalizeText(draft.nameEn);
  if (!nameZh && !nameEn) errors.nameZh = "Enter an English name or a Chinese name.";
  const nameZhTooLong = tooLong(nameZh, LIMITS.categoryZh, "Chinese name");
  if (nameZhTooLong) errors.nameZh = nameZhTooLong;
  const nameEnTooLong = tooLong(nameEn, LIMITS.categoryEn, "English name");
  if (nameEnTooLong) errors.nameEn = nameEnTooLong;

  let parentId: string | null = null;
  if (draft.parentId && draft.parentId !== "root") {
    const parent = categories.find((category) => category.id === draft.parentId);
    if (!parent) errors.parentId = "Choose a valid parent category.";
    else if (editingId && (parent.id === editingId || descendantIds(categories, editingId).has(parent.id))) {
      errors.parentId = "A category cannot sit under itself.";
    } else parentId = parent.id;
  }

  const sortText = draft.sortOrder.trim();
  let sortOrder = 0;
  if (!sortText) sortOrder = 0;
  else if (!/^-?\d+$/.test(sortText)) errors.sortOrder = "Sort order must be a whole number.";
  else {
    sortOrder = Number(sortText);
    if (sortOrder < -LIMITS.sortOrder || sortOrder > LIMITS.sortOrder) {
      errors.sortOrder = `Sort order must be between -${LIMITS.sortOrder} and ${LIMITS.sortOrder}.`;
    }
  }

  if (!errors.nameZh && !errors.nameEn) {
    const siblingTaken = categories.some(
      (category) =>
        category.id !== editingId &&
        category.parentId === parentId &&
        sameName(category.nameZh, nameZh) &&
        sameName(category.nameEn, nameEn),
    );
    if (siblingTaken) errors.nameZh = "A category with the same names already exists at this level.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { nameZh, nameEn, parentId, sortOrder } };
}

export function categoryDeleteError(categories: Category[], materials: { categoryId: string }[], categoryId: string): string | null {
  if (!categories.some((category) => category.id === categoryId)) return "Category not found.";
  if (categories.some((category) => category.parentId === categoryId)) return "Move or delete the child categories first.";
  if (materials.some((material) => material.categoryId === categoryId)) return "Materials still use this category, so it cannot be deleted.";
  return null;
}

type SupplierResult = { ok: true; value: { name: string; contact: string; notes: string } } | { ok: false; errors: SupplierErrors };

export function validateSupplier(suppliers: Supplier[], draft: SupplierDraft, editingId: string | undefined): SupplierResult {
  const errors: SupplierErrors = {};
  if (editingId && !suppliers.some((supplier) => supplier.id === editingId)) errors.form = "That supplier could not be found.";

  const name = normalizeText(draft.name);
  const contact = normalizeText(draft.contact);
  const notes = normalizeText(draft.notes);
  if (!name) errors.name = "Enter a supplier name.";
  const nameTooLong = tooLong(name, LIMITS.supplier, "Supplier name");
  if (nameTooLong) errors.name = nameTooLong;
  const contactTooLong = tooLong(contact, LIMITS.contact, "Contact");
  if (contactTooLong) errors.contact = contactTooLong;
  const notesTooLong = tooLong(notes, LIMITS.notes, "Notes");
  if (notesTooLong) errors.notes = notesTooLong;
  if (
    name &&
    suppliers.some(
      (supplier) => supplier.id !== editingId && supplier.name.localeCompare(name, "zh", { sensitivity: "accent" }) === 0,
    )
  ) {
    errors.name = "A supplier with that name already exists.";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, contact, notes } };
}

export function supplierDeleteError(
  suppliers: Supplier[],
  products: SupplierProduct[],
  movements: { supplierId: string }[],
  supplierId: string,
): string | null {
  if (!suppliers.some((supplier) => supplier.id === supplierId)) return "Supplier not found.";
  if (movements.some((movement) => movement.supplierId === supplierId)) return "Receipts still name this supplier, so it cannot be deleted.";
  if (products.some((product) => product.supplierId === supplierId)) return "Remove this supplier's offers first.";
  return null;
}

/** 价格：非负，最多两位小数。 */
export function parsePrice(input: string): { ok: true; value: number } | { ok: false; error: string } {
  const text = input.trim();
  if (!text) return { ok: false, error: "Enter a price excluding GST." };
  if (text.includes(",") || text.includes("，")) return { ok: false, error: "Use a decimal point, not a comma." };
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(text)) return { ok: false, error: "Price allows at most 2 decimal places." };
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0) return { ok: false, error: "Price cannot be negative." };
  if (value > MAX_PRICE) return { ok: false, error: `Price cannot exceed ${MAX_PRICE}.` };
  return { ok: true, value };
}

export function offerIdentity(supplierId: string, supplierCode: string, supplierProductName: string): string {
  return `${supplierId}\u0000${supplierCode}\u0000${supplierProductName.toLowerCase()}`;
}

type OfferResult = { ok: true; value: SupplierOfferInput[] } | { ok: false; error: string };

/** 校验某物料的全部报价。otherProducts 是其他物料上的报价，用来撞唯一键。 */
export function validateOffers(
  drafts: SupplierOfferDraft[],
  suppliers: Supplier[],
  otherProducts: SupplierProduct[],
): OfferResult {
  const value: SupplierOfferInput[] = [];
  const seen = new Set(otherProducts.map((product) => offerIdentity(product.supplierId, product.supplierCode, product.supplierProductName)));
  for (const draft of drafts) {
    const supplierId = draft.supplierId;
    if (!supplierId || !suppliers.some((supplier) => supplier.id === supplierId)) return { ok: false, error: "Choose a supplier for the offer." };
    const supplierCode = normalizeText(draft.supplierCode);
    const supplierProductName = normalizeText(draft.supplierProductName);
    const notes = normalizeText(draft.notes);
    const codeTooLong = tooLong(supplierCode, LIMITS.code, "Supplier code");
    if (codeTooLong) return { ok: false, error: codeTooLong };
    if (!supplierProductName) return { ok: false, error: "Enter the supplier's product name." };
    const nameTooLong = tooLong(supplierProductName, LIMITS.productName, "Supplier product name");
    if (nameTooLong) return { ok: false, error: nameTooLong };
    const notesTooLong = tooLong(notes, LIMITS.notes, "Offer notes");
    if (notesTooLong) return { ok: false, error: notesTooLong };
    const price = parsePrice(draft.price);
    if (!price.ok) return price;
    const identity = offerIdentity(supplierId, supplierCode, supplierProductName);
    if (seen.has(identity)) {
      return { ok: false, error: "This supplier already has an offer with the same code and product name. The code may repeat, but the product name must differ." };
    }
    seen.add(identity);
    value.push({
      id: draft.id,
      supplierId,
      supplierCode,
      supplierProductName,
      priceExGst: price.value,
      notes,
    });
  }
  return { ok: true, value };
}

/** Lowest ex-GST offer for this material and supplier. Used to prefill a receipt. */
export function cheapestSupplierOffer(
  products: readonly SupplierProduct[],
  materialId: string,
  supplierId: string,
): SupplierProduct | null {
  const matches = products.filter((product) => product.materialId === materialId && product.supplierId === supplierId);
  if (matches.length === 0) return null;
  return (
    matches
      .slice()
      .sort(
        (a, b) =>
          a.priceExGst - b.priceExGst || a.supplierCode.localeCompare(b.supplierCode) || a.id.localeCompare(b.id),
      )[0] ?? null
  );
}

/** Price field text. Whole dollars stay without a decimal. */
export function formatOfferPriceInput(value: number): string {
  if (!Number.isFinite(value)) return "";
  const cents = Math.round(Math.abs(value) * 100);
  const whole = Math.trunc(cents / 100);
  const frac = cents % 100;
  if (frac === 0) return String(whole);
  if (frac % 10 === 0) return `${whole}.${frac / 10}`;
  return `${whole}.${String(frac).padStart(2, "0")}`;
}

/** 入库时优先带上的供应商：这条物料最低报价的那一家。没有报价时返回空字符串。 */
export function preferredSupplierId(products: SupplierProduct[], materialId: string): string {
  return cheapestOffers(products, materialId)[0]?.supplierId ?? "";
}

/** 同一物料里价格最低的报价。并列的全部返回。 */
export function cheapestOffers(products: SupplierProduct[], materialId: string): SupplierProduct[] {
  const rows = products.filter((product) => product.materialId === materialId);
  if (rows.length === 0) return [];
  const lowest = Math.min(...rows.map((product) => product.priceExGst));
  return rows.filter((product) => product.priceExGst === lowest);
}

export function supplierName(suppliers: Supplier[], supplierId: string): string {
  return suppliers.find((supplier) => supplier.id === supplierId)?.name ?? "Missing supplier";
}

/** Distinct suppliers with an offer for this material, sorted by name. */
export function materialSupplierIds(products: SupplierProduct[], suppliers: Supplier[], materialId: string): string[] {
  const ids = new Set<string>();
  for (const product of products) {
    if (product.materialId === materialId && product.supplierId) ids.add(product.supplierId);
  }
  return [...ids].sort((a, b) => supplierName(suppliers, a).localeCompare(supplierName(suppliers, b), "en"));
}

/** Supplier for a map receipt. One supplier is used automatically. Several must be chosen. None stays blank. */
export function receiptSupplierId(
  supplierIds: string[],
  chosen: string,
): { ok: true; supplierId: string } | { ok: false; error: string } {
  if (supplierIds.length <= 1) return { ok: true, supplierId: supplierIds[0] ?? "" };
  if (supplierIds.includes(chosen)) return { ok: true, supplierId: chosen };
  return { ok: false, error: "Choose a supplier." };
}

/** 入库、出库、退库表单默认操作人。名单里有同名员工就用名单上的写法。 */
export const DEFAULT_OPERATOR_NAME = "Jack Li";

/** 领用人空态。出库仍要手选；不要改成上次记住的人。 */
export const RECIPIENT_PLACEHOLDER = "Choose a recipient";

/**
 * 操作人一律先选 Jack Li。
 * 上次记住的操作人（app_settings.last_operator）和本机 localStorage 都不能覆盖这个默认值。
 */
export function defaultOperatorName(employees: Employee[]): string {
  const matches = employees.filter(
    (employee) =>
      normalizeText(employee.name).localeCompare(DEFAULT_OPERATOR_NAME, "en", { sensitivity: "accent" }) === 0,
  );
  const match = matches.find((employee) => employee.active) ?? matches[0];
  return match?.name ?? DEFAULT_OPERATOR_NAME;
}

/**
 * 领用人默认留空，由用户手选。
 * 不读上次流水、app_settings，也不读 localStorage / sessionStorage。
 */
export function defaultRecipientName(): string {
  return "";
}

/** 每个类别名下的物料数，含全部下级。 */
export function categoryMaterialCounts(categories: Category[], materials: { categoryId: string }[]): Map<string, number> {
  const direct = new Map<string, number>();
  for (const material of materials) {
    direct.set(material.categoryId, (direct.get(material.categoryId) ?? 0) + 1);
  }
  const children = new Map<string, string[]>();
  for (const category of categories) {
    if (!category.parentId) continue;
    const list = children.get(category.parentId) ?? [];
    list.push(category.id);
    children.set(category.parentId, list);
  }
  const totals = new Map<string, number>();
  const visit = (id: string, stack: Set<string>): number => {
    const cached = totals.get(id);
    if (cached !== undefined) return cached;
    if (stack.has(id)) return direct.get(id) ?? 0;
    stack.add(id);
    let sum = direct.get(id) ?? 0;
    for (const child of children.get(id) ?? []) sum += visit(child, stack);
    stack.delete(id);
    totals.set(id, sum);
    return sum;
  };
  for (const category of categories) visit(category.id, new Set());
  return totals;
}

/** 员工按 sort_order，再按姓名。下拉和员工页用同一顺序。 */
export function compareEmployees(a: Employee, b: Employee): number {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id);
}

type EmployeeNameResult = { ok: true; name: string } | { ok: false; errors: EmployeeErrors };

/** 员工姓名：去掉多余空白，1 到 40 字，不能和现有姓名重复。 */
export function validateEmployeeName(employees: Employee[], name: string, editingId?: string): EmployeeNameResult {
  const errors: EmployeeErrors = {};
  if (editingId && !employees.some((employee) => employee.id === editingId)) errors.form = "That employee could not be found.";
  const normalized = normalizeText(name);
  if (!normalized) errors.name = "Enter a name.";
  const nameTooLong = tooLong(normalized, LIMITS.employee, "Name");
  if (nameTooLong) errors.name = nameTooLong;
  if (
    normalized &&
    employees.some(
      (employee) =>
        employee.id !== editingId &&
        normalizeText(employee.name).localeCompare(normalized, "en", { sensitivity: "accent" }) === 0,
    )
  ) {
    errors.name = "An employee with that name already exists.";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, name: normalized };
}

/** Supplier names for search. Brand is not stored on the material. */
export function supplierNamesByMaterial(
  products: Pick<SupplierProduct, "materialId" | "supplierId">[],
  suppliers: Pick<Supplier, "id" | "name">[],
): Map<string, string> {
  const names = new Map(suppliers.map((supplier) => [supplier.id, supplier.name.trim()]));
  const map = new Map<string, string>();
  for (const product of products) {
    const name = names.get(product.supplierId)?.trim();
    if (!name) continue;
    const existing = map.get(product.materialId);
    if (!existing) map.set(product.materialId, name);
    else if (!existing.toLowerCase().includes(name.toLowerCase())) map.set(product.materialId, `${existing} ${name}`);
  }
  return map;
}

/** 搜索用。每个物料的供应商编码拼成小写字符串，大小写不敏感的部分匹配用 includes。 */
export function supplierCodesByMaterial(products: Pick<SupplierProduct, "materialId" | "supplierCode">[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const product of products) {
    const code = product.supplierCode.trim().toLowerCase();
    if (!code) continue;
    const existing = map.get(product.materialId);
    map.set(product.materialId, existing ? `${existing} ${code}` : code);
  }
  return map;
}
