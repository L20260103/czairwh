import type {
  Category,
  DerivedMovement,
  InventoryState,
  Material,
  MaterialDraft,
  MaterialErrors,
  Movement,
  MovementCorrectionDraft,
  MovementDraft,
  MovementErrors,
  MovementTextDraft,
  MovementTextErrors,
  MovementType,
  ReorderSuggestion,
  StockStatus,
} from "./types";
import { normalizeSpecs } from "./specs";
import { getUnit, isUnitCode } from "./units";

/** 数量内部按 1/100 存成整数计算，避免浮点误差。 */
export const QTY_SCALE = 100;
/** 单笔数量上限。 */
export const MAX_QUANTITY = 99999.99;
/** 30 秒内完全相同的一笔视为重复提交。 */
export const DUPLICATE_WINDOW_MS = 30_000;
/** 各文本字段的最大字数。 */
export const MAX_LENGTH = {
  sku: 32,
  nameZh: 80,
  nameEn: 120,
  operator: 40,
  job: 40,
  recipient: 40,
  reference: 80,
  notes: 200,
  supplierCode: 80,
  po: 80,
};

export function createEmptyState(): InventoryState {
  return {
    categories: [],
    materials: [],
    suppliers: [],
    supplierProducts: [],
    movements: [],
    employees: [],
    lastOperator: "",
    commonItems: [],
    restockLogs: [],
    poReceipts: [],
    toolCheckouts: [],
  };
}

/** 数量 → 百分位整数。 */
export function toCents(value: number): number {
  return Number.isFinite(value) ? Math.round(value * QTY_SCALE) : Number.NaN;
}

/** 百分位整数 → 数量。 */
export function fromCents(cents: number): number {
  return cents / QTY_SCALE;
}

/** 显示数量：去掉多余的 0，最多两位小数。 */
export function formatQty(value: number): string {
  const cents = toCents(value);
  if (!Number.isFinite(cents)) return "—";
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = Math.trunc(abs / QTY_SCALE);
  const frac = abs % QTY_SCALE;
  if (frac === 0) return `${sign}${whole}`;
  if (frac % 10 === 0) return `${sign}${whole}.${frac / 10}`;
  return `${sign}${whole}.${String(frac).padStart(2, "0")}`;
}

/** 去掉首尾空白，并把连续空白合并为一个空格。 */
export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** 用于比较的工单号键（忽略大小写和多余空白）。 */
export function normalizeKey(value: string): string {
  return normalizeText(value).toLowerCase();
}

/** 一笔流水对库存的影响（百分位）：出库为负。 */
export function signedCents(type: MovementType, quantity: number): number {
  const cents = toCents(quantity);
  return type === "issue" ? -cents : cents;
}

export function onHandCents(state: InventoryState, materialId: string): number {
  let total = 0;
  for (const movement of state.movements) {
    if (movement.materialId === materialId) total += signedCents(movement.type, movement.quantity);
  }
  return total;
}

/** 某物料当前库存。 */
export function getOnHand(state: InventoryState, materialId: string): number {
  return fromCents(onHandCents(state, materialId));
}

/** 一次扫完全部流水，得到每个物料的库存（百分位）。没有流水的物料不在表里。 */
export function onHandCentsByMaterial(state: InventoryState): Map<string, number> {
  const totals = new Map<string, number>();
  for (const movement of state.movements) {
    totals.set(movement.materialId, (totals.get(movement.materialId) ?? 0) + signedCents(movement.type, movement.quantity));
  }
  return totals;
}

/**
 * 至少记过一笔出入库的物料。
 * 库存后来变成 0 的仍在集合里；只有供应商目录、从没入过库的不在。
 */
export function stockedMaterialIds(state: InventoryState): Set<string> {
  const ids = new Set<string>();
  for (const movement of state.movements) ids.add(movement.materialId);
  return ids;
}

function compareByTime(a: Movement, b: Movement): number {
  const diff = Date.parse(a.at) - Date.parse(b.at);
  return diff !== 0 && Number.isFinite(diff) ? diff : a.id.localeCompare(b.id);
}

/** 按时间顺序重新推算每笔流水前后的库存。 */
export function withDerivedBalances(state: InventoryState): DerivedMovement[] {
  const sorted = state.movements.slice().sort(compareByTime);
  const running = new Map<string, number>();
  return sorted.map((movement) => {
    const before = running.get(movement.materialId) ?? 0;
    const after = before + signedCents(movement.type, movement.quantity);
    running.set(movement.materialId, after);
    return { ...movement, derivedBefore: fromCents(before), derivedAfter: fromCents(after) };
  });
}

/** 流水，最新的在前。 */
export function movementsNewestFirst(state: InventoryState): DerivedMovement[] {
  return withDerivedBalances(state).slice().reverse();
}

/** 记录的前后数量与重新推算结果不一致的笔数。 */
export function countBalanceMismatches(state: InventoryState): number {
  return withDerivedBalances(state).filter(
    (m) =>
      toCents(m.beforeQty) !== toCents(m.derivedBefore) || toCents(m.afterQty) !== toCents(m.derivedAfter),
  ).length;
}

/** 某工单某物料的出库 / 退库合计，以及还能退多少。 */
export function getJobBalance(state: InventoryState, materialId: string, jobNumber: string) {
  const key = normalizeKey(jobNumber);
  let issued = 0;
  let returned = 0;
  if (!key) return { issued: 0, returned: 0, returnable: 0 };
  for (const movement of state.movements) {
    if (movement.materialId !== materialId || normalizeKey(movement.jobNumber) !== key) continue;
    if (movement.type === "issue") issued += toCents(movement.quantity);
    if (movement.type === "return") returned += toCents(movement.quantity);
  }
  return {
    issued: fromCents(issued),
    returned: fromCents(returned),
    returnable: fromCents(Math.max(0, issued - returned)),
  };
}

/** The flag is an open restock_log row. A completed row does not keep the product flagged. */
export function materialsWithRestock<T extends { id: string; needsRestock: boolean }>(
  materials: readonly T[],
  logs: readonly { materialId: string; restockedAt: string | null }[],
): T[] {
  const open = new Set<string>();
  for (const log of logs) {
    if (log.restockedAt == null) open.add(log.materialId);
  }
  return materials.map((material) => {
    const needsRestock = open.has(material.id);
    if (material.needsRestock === needsRestock) return material;
    return { ...material, needsRestock };
  });
}

export function getStockStatus(minStock: number, onHand: number): StockStatus {
  if (toCents(minStock) <= 0) return "untracked";
  return toCents(onHand) < toCents(minStock) ? "low" : "ok";
}

/** 顶级耗材类别。中文名或英文名对上一个即可，不要求两个都写。 */
export const CONSUMABLES_ROOT_NAME_ZH = "安装耗材";
export const CONSUMABLES_ROOT_NAME_EN = "Installation Consumables";

function isConsumablesRoot(category: Category): boolean {
  if (category.parentId != null) return false;
  const nameZh = normalizeText(category.nameZh);
  const nameEn = normalizeText(category.nameEn);
  return nameZh === CONSUMABLES_ROOT_NAME_ZH || nameEn === CONSUMABLES_ROOT_NAME_EN;
}

/**
 * 需要低库存 / 补货提醒的类别。
 * 按 name_zh「安装耗材」或 name_en「Installation Consumables」找到顶级根，
 * 再从每个类别沿 parent_id 往上走；能走到这个根的（含根自己）都算。
 * 不按固定个数截断。找不到根时返回空集，任何物料都不提醒。
 */
export function consumableCategoryIds(categories: Category[]): Set<string> {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const ids = new Set<string>();
  for (const start of categories) {
    const seen = new Set<string>();
    let current: Category | undefined = start;
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      if (isConsumablesRoot(current)) {
        for (const id of seen) ids.add(id);
        break;
      }
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
  }
  return ids;
}

/**
 * 建议补到最低库存的数量。
 * 没入过库，或不在安装耗材子树里，一律是 0：不算缺货。
 * 最低库存为 0 的也不补。
 */
export function reorderShortfall(minStock: number, onHand: number, stocked: boolean, consumable: boolean): number {
  if (!stocked || !consumable || toCents(minStock) <= 0) return 0;
  const shortfall = toCents(minStock) - toCents(onHand);
  return shortfall > 0 ? fromCents(shortfall) : 0;
}

/**
 * 低于最低库存、至少有过一笔流水、并且类别属于「安装耗材」或其下级的物料。
 * 按缺口比例排序，并给出建议补货量。
 * 没入过库的目录货，以及机器、风管、风口等非耗材，不算缺货，也不建议补货。
 */
export function getReorderSuggestions(state: InventoryState): ReorderSuggestion[] {
  const totals = onHandCentsByMaterial(state);
  const consumableIds = consumableCategoryIds(state.categories);
  return state.materials
    .map((material) => {
      const cents = totals.get(material.id);
      const onHand = fromCents(cents ?? 0);
      const suggested = reorderShortfall(
        material.minStock,
        onHand,
        cents !== undefined,
        consumableIds.has(material.categoryId),
      );
      if (suggested <= 0) return null;
      return { material, onHand, suggested };
    })
    .filter((item): item is ReorderSuggestion => item !== null)
    .sort((a, b) => {
      const ratioA = toCents(a.onHand) / toCents(a.material.minStock);
      const ratioB = toCents(b.onHand) / toCents(b.material.minStock);
      return ratioA !== ratioB ? ratioA - ratioB : a.material.sku.localeCompare(b.material.sku);
    });
}

export function hasMovements(state: InventoryState, materialId: string): boolean {
  return state.movements.some((m) => m.materialId === materialId);
}

type ParseResult = { ok: true; value: number } | { ok: false; error: string };

/** Reference written when a stocktake finds extra stock. */
export const STOCKTAKE_RECEIPT_REFERENCE = "Stocktake in";
/** Reference written when a stocktake finds less stock. No job or recipient. */
export const STOCKTAKE_ISSUE_REFERENCE = "Stocktake out";
/** Reference for quantity that is new to the warehouse when placing on the map. Notes stay empty. */
export const MAP_PLACE_REFERENCE = "Placed on map";
/** Reference when goods leave the map and do not move to another cell. Notes stay empty. */
export const MAP_REMOVE_REFERENCE = "Removed from map";
/** Reference already stored on some adjustments. New rows are not written with the old text. */
export const STOCK_ADJUSTMENT_REFERENCE = "Stock adjustment";

const LEGACY_STOCKTAKE_RECEIPT_REFERENCE = "盘点入库";
const LEGACY_STOCKTAKE_ISSUE_REFERENCE = "盘点出库";

export function isStocktakeReceiptReference(reference: string): boolean {
  return reference === STOCKTAKE_RECEIPT_REFERENCE || reference === LEGACY_STOCKTAKE_RECEIPT_REFERENCE;
}

export function isStocktakeIssueReference(reference: string): boolean {
  return reference === STOCKTAKE_ISSUE_REFERENCE || reference === LEGACY_STOCKTAKE_ISSUE_REFERENCE;
}

/**
 * 往货位上增加 `add` 时，怎样才不把总库存算重。
 * `onHand` 是流水推出的总库存，`located` 是这个物料各货位数量之和。
 * 未上架的部分（总库存减货位合计，少于 0 时当 0）先归到格子里，不记入库。
 * 只有超出总库存的部分才是新入库。
 */
export function planCellIncrease(onHand: number, located: number, add: number): { assign: number; receipt: number } {
  const addCents = toCents(add);
  if (!Number.isFinite(addCents) || addCents <= 0) return { assign: 0, receipt: 0 };
  const unlocated = Math.max(0, toCents(onHand) - toCents(located));
  const assign = Math.min(addCents, unlocated);
  return { assign: fromCents(assign), receipt: fromCents(addCents - assign) };
}

/** 解析数量输入。mode = "minimum" 时允许 0（最低库存）。count 是盘点或改货位数量，也允许 0。 */
export function parseQuantity(input: string, unitCode: string, mode: "minimum" | "movement" | "count"): ParseResult {
  const unit = getUnit(unitCode);
  const text = input.trim();
  const allowZero = mode === "minimum" || mode === "count";
  if (!text) {
    return { ok: false, error: mode === "minimum" ? "Enter a minimum. Use 0 to stop watching it." : "Enter a quantity." };
  }
  if (text.includes(",") || text.includes("，")) {
    return { ok: false, error: "Use a decimal point, for example 2.5, not a comma." };
  }
  if (!/^[0-9.]+$/.test(text)) {
    return { ok: false, error: "Quantity can only contain digits and a decimal point." };
  }
  const pattern = unit.integer ? /^(?:0|[1-9]\d*)$/ : /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/;
  if (!pattern.test(text)) {
    return {
      ok: false,
      error: unit.integer ? `${unit.label} only accepts whole numbers.` : `${unit.label} allows at most 2 decimal places.`,
    };
  }
  const value = fromCents(toCents(Number(text)));
  if (!Number.isFinite(value)) return { ok: false, error: "Quantity is not valid." };
  if (value < 0) return { ok: false, error: "Quantity cannot be negative." };
  if (value === 0) return allowZero ? { ok: true, value: 0 } : { ok: false, error: "Quantity must be greater than 0." };
  if (value > MAX_QUANTITY) return { ok: false, error: `One entry cannot exceed ${formatQty(MAX_QUANTITY)}.` };
  return { ok: true, value };
}

function tooLong(value: string, max: number, label: string): string | null {
  return value.length > max ? `${label} cannot be longer than ${max} characters.` : null;
}

/** Blank is "do not send a price". A number is ex GST, at most two decimal places. */
export function parseUnitPrice(input: string): { ok: true; value: number | null } | { ok: false; error: string } {
  const text = input.trim();
  if (!text) return { ok: true, value: null };
  if (text.includes(",") || text.includes("，")) {
    return { ok: false, error: "Use a decimal point, for example 8.50, not a comma." };
  }
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(text)) {
    return { ok: false, error: "Enter a unit price ex GST with at most 2 decimal places." };
  }
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0 || value > 999999.99) {
    return { ok: false, error: "Unit price ex GST must be from 0 to 999999.99." };
  }
  return { ok: true, value };
}

/** How this insert should touch the shelf cell. The database applies it in the same transaction. */
export function movementPlacement(
  draft: MovementDraft,
  locationCode: string,
): { placementMode: "adjust" | "set" | "none"; placementQty: number | null } {
  if (draft.skipLocationAdjust || !locationCode) return { placementMode: "none", placementQty: null };
  if (draft.stocktake) {
    return {
      placementMode: "set",
      placementQty: typeof draft.countedQuantity === "number" ? draft.countedQuantity : null,
    };
  }
  return { placementMode: "adjust", placementQty: null };
}

/** Maps a database refusal onto the movement form. The database text wins over the browser check. */
export function movementRemoteError(message: string): MovementErrors {
  const text = message.trim();
  const stock = text.match(/CZ_STOCK_SHORT:\s*([^（）\n]*)/);
  const cell = text.match(/CZ_CELL_SHORT:\s*([^（）\n]*)/);
  const returned = text.match(/CZ_RETURN_SHORT:\s*([^（）\n]*)/);
  const qty = text.match(/CZ_QTY:\s*([^（）\n]*)/);
  const notes = text.match(/CZ_NOTES:\s*([^（）\n]*)/);
  const offer = text.match(/CZ_OFFER:\s*([^（）\n]*)/);
  if (stock?.[1]?.trim()) return { quantity: stock[1].trim() };
  if (cell?.[1]?.trim()) return { quantity: cell[1].trim() };
  if (returned?.[1]?.trim()) return { quantity: returned[1].trim() };
  if (qty?.[1]?.trim()) return { quantity: qty[1].trim() };
  if (notes?.[1]?.trim()) return { notes: notes[1].trim() };
  if (offer?.[1]?.trim()) return { supplierCode: offer[1].trim() };
  return { form: text };
}

interface NormalizedMovement {
  type: MovementType;
  materialId: string;
  quantity: number;
  operator: string;
  jobNumber: string;
  recipient: string;
  supplierId: string;
  supplierCode: string;
  unitPriceExGst: number | null;
  reference: string;
  notes: string;
  locationCode: string;
  poNumber: string;
}

/** 用于判断“重复提交”的指纹。 */
function movementFingerprint(m: NormalizedMovement): string {
  return [
    m.type,
    m.materialId,
    toCents(m.quantity),
    m.operator.toLowerCase(),
    normalizeKey(m.jobNumber),
    m.recipient.toLowerCase(),
    m.supplierId,
    m.supplierCode.toLowerCase(),
    m.unitPriceExGst ?? "",
    m.reference.toLowerCase(),
    m.notes.toLowerCase(),
    m.locationCode,
  ].join("|");
}

type ValidateMovementResult =
  | { ok: true; value: NormalizedMovement & { before: number; after: number } }
  | { ok: false; errors: MovementErrors };

/** 校验一笔入库 / 出库 / 退库。 */
export function validateMovement(
  state: InventoryState,
  draft: MovementDraft,
  at: string,
): ValidateMovementResult {
  const errors: MovementErrors = {};
  const type = draft.type;
  const stocktake = draft.stocktake === true;
  if (type !== "receipt" && type !== "issue" && type !== "return") errors.type = "Choose receipt, issue, or return.";
  if (stocktake && type !== "receipt" && type !== "issue") errors.type = "A stocktake is only a receipt or an issue.";

  const material = state.materials.find((m) => m.id === draft.materialId);
  if (!draft.materialId || !material) errors.materialId = "Choose a material.";
  else if (!material.active) errors.materialId = "This material is inactive and cannot be posted.";

  let quantity = 0;
  if (material && !errors.materialId) {
    const parsed = parseQuantity(draft.quantity, material.unit, "movement");
    if (parsed.ok) quantity = parsed.value;
    else errors.quantity = parsed.error;
  } else if (!draft.quantity.trim()) {
    errors.quantity = "Enter a quantity.";
  }

  const operator = normalizeText(draft.operator);
  const jobNumber = stocktake || type === "receipt" ? "" : normalizeText(draft.jobNumber);
  const recipient = stocktake || type === "receipt" ? "" : normalizeText(draft.recipient);
  const supplierId = type === "receipt" && !stocktake ? draft.supplierId.trim() : "";
  const supplierCode = supplierId ? normalizeText(draft.supplierCode ?? "") : "";
  const reference = normalizeText(draft.reference);
  const notes = normalizeText(draft.notes);
  const locationCode = normalizeText(draft.locationCode ?? "");
  const poNumber = normalizeText(draft.poNumber ?? "");
  let unitPriceExGst: number | null = null;

  if (supplierId && !state.suppliers.some((supplier) => supplier.id === supplierId)) {
    errors.supplierId = "Choose a valid supplier.";
  }
  if (supplierId) {
    const price = parseUnitPrice(draft.unitPrice ?? "");
    if (!price.ok) errors.unitPrice = price.error;
    else unitPriceExGst = price.value;
  }
  const supplierCodeTooLong = tooLong(supplierCode, MAX_LENGTH.supplierCode, "Supplier code");
  if (supplierCodeTooLong) errors.supplierCode = supplierCodeTooLong;
  const poTooLong = tooLong(poNumber, MAX_LENGTH.po, "PO number");
  if (poTooLong) errors.poNumber = poTooLong;

  if (!operator) errors.operator = "Enter an operator.";
  const operatorTooLong = tooLong(operator, MAX_LENGTH.operator, "Operator");
  if (operatorTooLong) errors.operator = operatorTooLong;

  if (stocktake && type === "issue" && !isStocktakeIssueReference(reference)) {
    errors.reference = "Stocktake out reference is not valid.";
  }
  if (stocktake && type === "receipt" && !isStocktakeReceiptReference(reference)) {
    errors.reference = "Stocktake in reference is not valid.";
  }

  if (!stocktake && (type === "issue" || type === "return") && !jobNumber) {
    errors.jobNumber = type === "issue" ? "An issue needs a job number." : "A return needs a job number.";
  }
  const jobTooLong = tooLong(jobNumber, MAX_LENGTH.job, "Job");
  if (jobTooLong) errors.jobNumber = jobTooLong;

  if (!stocktake && type === "issue" && !recipient) errors.recipient = "An issue needs a recipient.";
  if (!stocktake && type === "return" && !recipient) errors.recipient = "Choose who returned it.";
  const recipientTooLong = tooLong(recipient, MAX_LENGTH.recipient, "Recipient");
  if (recipientTooLong) errors.recipient = recipientTooLong;

  const referenceTooLong = tooLong(reference, MAX_LENGTH.reference, "Reference");
  if (referenceTooLong) errors.reference = referenceTooLong;

  const notesTooLong = tooLong(notes, MAX_LENGTH.notes, "Notes");
  if (notesTooLong) errors.notes = notesTooLong;

  if (material && !errors.quantity && quantity > 0) {
    const current = onHandCents(state, material.id);
    if (type === "issue" && toCents(quantity) > current) {
      const unit = getUnit(material.unit);
      errors.quantity = `Not enough stock. On hand is ${formatQty(fromCents(current))} ${unit.label}. Cannot issue ${formatQty(quantity)} ${unit.label}.`;
    }
    if (type === "return" && jobNumber && !errors.jobNumber) {
      const job = getJobBalance(state, material.id, jobNumber);
      if (toCents(job.issued) > 0 && toCents(quantity) > toCents(job.returnable)) {
        const unit = getUnit(material.unit);
        errors.quantity = `Return exceeds what this job took. ${formatQty(job.returnable)} ${unit.label} can still be returned (issued ${formatQty(job.issued)}, returned ${formatQty(job.returned)}).`;
      }
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const normalized: NormalizedMovement = {
    type: type as MovementType,
    materialId: material!.id,
    quantity,
    operator,
    jobNumber,
    recipient,
    supplierId,
    supplierCode,
    unitPriceExGst,
    reference,
    notes,
    locationCode,
    poNumber,
  };
  const atMs = Date.parse(at);
  if (!Number.isFinite(atMs)) return { ok: false, errors: { form: "The posting time is not valid." } };

  const fingerprint = movementFingerprint(normalized);
  const isDuplicate = state.movements.some((existing) => {
    const existingMs = Date.parse(existing.at);
    if (!Number.isFinite(existingMs) || Math.abs(atMs - existingMs) > DUPLICATE_WINDOW_MS) return false;
    return movementFingerprint(existing) === fingerprint;
  });
  if (isDuplicate) {
    return {
      ok: false,
      errors: { form: "This is identical to a movement just saved. Wait a few seconds, or add a note if it is a separate entry." },
    };
  }

  const before = onHandCents(state, normalized.materialId);
  const after = before + signedCents(normalized.type, normalized.quantity);
  return { ok: true, value: { ...normalized, before: fromCents(before), after: fromCents(after) } };
}

type ValidateMovementTextResult =
  | { ok: true; value: MovementTextDraft }
  | { ok: false; errors: MovementTextErrors };

/**
 * 只校验流水上可以事后改的文字：操作人、工单号、领用人、参考单号、备注。
 * 规则和记账时相同（去空白、长度、按类型必填）。不重新计算库存。
 */
export function validateMovementText(type: MovementType, draft: MovementTextDraft): ValidateMovementTextResult {
  const errors: MovementTextErrors = {};
  const reference = normalizeText(draft.reference);
  const stocktakeIssue = type === "issue" && isStocktakeIssueReference(reference);
  const operator = normalizeText(draft.operator);
  const jobNumber = type === "receipt" || stocktakeIssue ? "" : normalizeText(draft.jobNumber);
  const recipient = type === "receipt" || stocktakeIssue ? "" : normalizeText(draft.recipient);
  const notes = normalizeText(draft.notes);

  if (!operator) errors.operator = "Enter an operator.";
  const operatorTooLong = tooLong(operator, MAX_LENGTH.operator, "Operator");
  if (operatorTooLong) errors.operator = operatorTooLong;

  if (!stocktakeIssue && (type === "issue" || type === "return") && !jobNumber) {
    errors.jobNumber = type === "issue" ? "An issue needs a job number." : "A return needs a job number.";
  }
  const jobTooLong = tooLong(jobNumber, MAX_LENGTH.job, "Job");
  if (jobTooLong) errors.jobNumber = jobTooLong;

  if (!stocktakeIssue && type === "issue" && !recipient) errors.recipient = "An issue needs a recipient.";
  if (type === "return" && !recipient) errors.recipient = "Choose who returned it.";
  const recipientTooLong = tooLong(recipient, MAX_LENGTH.recipient, "Recipient");
  if (recipientTooLong) errors.recipient = recipientTooLong;

  const referenceTooLong = tooLong(reference, MAX_LENGTH.reference, "Reference");
  if (referenceTooLong) errors.reference = referenceTooLong;

  const notesTooLong = tooLong(notes, MAX_LENGTH.notes, "Notes");
  if (notesTooLong) errors.notes = notesTooLong;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { operator, jobNumber, recipient, reference, notes } };
}

/** Plain-English audit line. The date is Melbourne, for example 9 Dec 2026. */
export function quantityCorrectionLine(oldQty: number, newQty: number, operator: string, at: Date): string {
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Australia/Melbourne",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(at);
  return `Qty corrected ${formatQty(oldQty)} -> ${formatQty(newQty)} on ${date} by ${operator}`;
}

/**
 * A receipt or return with a shelf placement adds stock to that cell.
 * An issue removes it. No location, or placement mode none, leaves the shelf alone.
 * That is where a receipt goes when it is posted without a location: the stock book only.
 */
export function movementAdjustsCell(movement: Pick<Movement, "locationCode" | "placementMode">): boolean {
  return movement.locationCode.trim() !== "" && (movement.placementMode === "adjust" || movement.placementMode === "set");
}

/** How much stock on hand changes when this movement's quantity changes. An issue is the reverse. */
export function movementStockDeltaCents(type: MovementType, oldQty: number, newQty: number): number {
  const delta = toCents(newQty) - toCents(oldQty);
  return type === "issue" ? -delta : delta;
}

/** Lowest derived balance from this movement through the latest one, in cents. */
export function tightestBalanceCents(movements: readonly Movement[], origin: Movement): number {
  const rows = movements.filter((row) => row.materialId === origin.materialId).slice().sort(compareByTime);
  let running = 0;
  let min = Number.POSITIVE_INFINITY;
  let started = false;
  for (const row of rows) {
    running += signedCents(row.type, row.quantity);
    if (row.id === origin.id) started = true;
    if (started && running < min) min = running;
  }
  return Number.isFinite(min) ? min : 0;
}

/**
 * Replace the corrected movement and shift later stored balances by the same stock difference.
 * Later movements keep their quantity. Only before and after move, so the running book stays true.
 */
export function applyMovementQuantityCorrection(
  movements: readonly Movement[],
  previous: Movement,
  updated: Movement,
): Movement[] {
  const delta = movementStockDeltaCents(previous.type, previous.quantity, updated.quantity);
  return movements.map((row) => {
    if (row.id === updated.id) return { ...updated };
    if (delta === 0 || row.materialId !== previous.materialId || compareByTime(row, previous) <= 0) return row;
    return {
      ...row,
      beforeQty: fromCents(toCents(row.beforeQty) + delta),
      afterQty: fromCents(toCents(row.afterQty) + delta),
    };
  });
}

export interface MovementCorrectionValue extends MovementTextDraft {
  quantityValue: number;
  quantityChanged: boolean;
}

/**
 * Check a quantity correction the same way a new movement is checked.
 * The shelf itself is checked in the database, which holds the cell quantity.
 */
export function validateMovementCorrection(
  state: InventoryState,
  existing: Movement,
  draft: MovementCorrectionDraft,
  at: Date = new Date(),
): { ok: true; value: MovementCorrectionValue } | { ok: false; errors: MovementTextErrors } {
  const text = validateMovementText(existing.type, draft);
  const errors: MovementTextErrors = text.ok ? {} : { ...text.errors };
  const material = state.materials.find((item) => item.id === existing.materialId);
  let quantityValue = existing.quantity;
  if (!material) errors.form = "That material is no longer in the list.";
  else {
    const parsed = parseQuantity(draft.quantity, material.unit, "movement");
    if (!parsed.ok) errors.quantity = parsed.error;
    else quantityValue = parsed.value;
  }

  const quantityChanged = !errors.quantity && toCents(quantityValue) !== toCents(existing.quantity);
  if (material && quantityChanged && !errors.quantity) {
    const unit = getUnit(material.unit);
    const deltaCents = movementStockDeltaCents(existing.type, existing.quantity, quantityValue);
    const minAfter = tightestBalanceCents(state.movements, existing);
    if (minAfter + deltaCents < 0) {
      errors.quantity =
        existing.type === "issue"
          ? `Not enough stock. On hand is ${formatQty(fromCents(minAfter + toCents(existing.quantity)))} ${unit.label}. Cannot issue ${formatQty(quantityValue)} ${unit.label}.`
          : `Not enough stock. On hand is ${formatQty(fromCents(minAfter))} ${unit.label}. Cannot reduce this ${existing.type} by ${formatQty(fromCents(-deltaCents))} ${unit.label}.`;
    }
    if (existing.type === "return" && text.ok && !errors.quantity) {
      const job = getJobBalance(state, existing.materialId, text.value.jobNumber);
      const sameJob = normalizeKey(existing.jobNumber) === normalizeKey(text.value.jobNumber);
      const returnedOthers = fromCents(toCents(job.returned) - (sameJob ? toCents(existing.quantity) : 0));
      const returnableCents = toCents(job.issued) - toCents(returnedOthers);
      if (toCents(job.issued) > 0 && toCents(quantityValue) > returnableCents) {
        errors.quantity = `Return exceeds what this job took. ${formatQty(fromCents(Math.max(0, returnableCents)))} ${unit.label} can still be returned (issued ${formatQty(job.issued)}, returned ${formatQty(returnedOthers)}).`;
      }
    }
    if (text.ok && !errors.notes && !errors.quantity) {
      const line = quantityCorrectionLine(existing.quantity, quantityValue, text.value.operator, at);
      const combined = text.value.notes ? `${text.value.notes}\n${line}` : line;
      if (combined.length > MAX_LENGTH.notes) errors.notes = "Notes cannot be longer than 200 characters.";
    }
  }

  if (!text.ok || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { ...text.value, quantityValue, quantityChanged } };
}

export type PostMovementResult =
  { ok: true; movement: Movement; state: InventoryState } | { ok: false; errors: MovementErrors };

/** 校验并记一笔流水，返回新的状态。 */
export function postMovement(
  state: InventoryState,
  draft: MovementDraft,
  meta: { id: string; at: string },
): PostMovementResult {
  const result = validateMovement(state, draft, meta.at);
  if (!result.ok) return result;
  const v = result.value;
  const placement = movementPlacement(draft, v.locationCode);
  const movement: Movement = {
    id: meta.id,
    at: meta.at,
    type: v.type,
    materialId: v.materialId,
    quantity: v.quantity,
    beforeQty: v.before,
    afterQty: v.after,
    operator: v.operator,
    jobNumber: v.jobNumber,
    recipient: v.recipient,
    supplierId: v.supplierId,
    supplierCode: v.supplierCode,
    unitPriceExGst: v.unitPriceExGst,
    placementMode: placement.placementMode,
    placementQty: placement.placementQty,
    poNumber: v.poNumber,
    reference: v.reference,
    notes: v.notes,
    locationCode: v.locationCode,
  };
  return {
    ok: true,
    movement,
    state: { ...state, lastOperator: v.operator, movements: [...state.movements, movement] },
  };
}

type MaterialFields = Omit<Material, "id" | "createdAt" | "czCode" | "needsRestock">;

type ValidateMaterialResult = { ok: true; value: MaterialFields } | { ok: false; errors: MaterialErrors };

/** 校验物料表单。editingId 为要修改的物料，新建时为 undefined。 */
export function validateMaterial(
  state: InventoryState,
  draft: MaterialDraft,
  editingId: string | undefined,
): ValidateMaterialResult {
  const errors: MaterialErrors = {};
  const existing = editingId ? state.materials.find((m) => m.id === editingId) : undefined;
  if (editingId && !existing) errors.form = "That material could not be found.";

  const sku = existing?.sku ?? "";

  const nameEn = normalizeText(draft.nameEn);
  const nameZh = existing ? existing.nameZh : "";
  const note = normalizeText(draft.note);
  const categoryId = draft.categoryId.trim();

  if (!nameEn) errors.nameEn = "Enter a name.";
  const nameEnTooLong = tooLong(nameEn, MAX_LENGTH.nameEn, "Name");
  if (nameEnTooLong) errors.nameEn = nameEnTooLong;

  if (!categoryId || categoryId === "none") errors.categoryId = "Choose a category.";
  else if (!state.categories.some((category) => category.id === categoryId)) errors.categoryId = "Choose a valid category.";

  const noteTooLong = tooLong(note, MAX_LENGTH.notes, "Notes");
  if (noteTooLong) errors.note = noteTooLong;

  const keptUnknown = !!existing && draft.unit === existing.unit && !isUnitCode(draft.unit);
  if (!isUnitCode(draft.unit) && !keptUnknown) errors.unit = "Choose a unit.";

  let minStock = 0;
  if (draft.unit.trim()) {
    const parsed = parseQuantity(draft.minStock, draft.unit, "minimum");
    if (parsed.ok) minStock = parsed.value;
    else errors.minStock = parsed.error;
  } else if (!draft.minStock.trim()) {
    errors.minStock = "Enter a minimum. Use 0 to stop watching it.";
  }

  if (existing && existing.unit !== draft.unit && hasMovements(state, existing.id)) {
    errors.unit = "This material has movements, so the unit cannot change.";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      sku,
      nameZh,
      nameEn,
      categoryId,
      unit: draft.unit,
      minStock,
      active: draft.active,
      note,
      specs: normalizeSpecs(draft.specs),
    },
  };
}

export type SaveMaterialResult =
  { ok: true; material: Material; state: InventoryState } | { ok: false; errors: MaterialErrors };

/** 新建或修改物料。 */
export function saveMaterial(
  state: InventoryState,
  draft: MaterialDraft,
  meta: { id: string; now: string },
): SaveMaterialResult {
  const existing = state.materials.find((m) => m.id === meta.id);
  const result = validateMaterial(state, draft, existing ? meta.id : undefined);
  if (!result.ok) return result;
  const material: Material = existing
    ? { ...existing, ...result.value }
    : { id: meta.id, ...result.value, czCode: "", createdAt: meta.now, needsRestock: false };
  const materials = existing
    ? state.materials.map((m) => (m.id === material.id ? material : m))
    : [...state.materials, material];
  return { ok: true, material, state: { ...state, materials } };
}

export type RemoveMaterialResult = { ok: true; state: InventoryState } | { ok: false; error: string };

/** 删除物料（只允许没有流水的物料）。 */
export function removeMaterial(state: InventoryState, materialId: string): RemoveMaterialResult {
  if (!state.materials.some((m) => m.id === materialId)) return { ok: false, error: "Material not found." };
  if (hasMovements(state, materialId)) return { ok: false, error: "A material with movements cannot be deleted. Deactivate it instead." };
  return { ok: true, state: { ...state, materials: state.materials.filter((m) => m.id !== materialId) } };
}

/** 数据库主键用的 UUID。file:// 下没有 randomUUID 时退回 getRandomValues。 */
export function createId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
