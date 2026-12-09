export type MovementType = "receipt" | "issue" | "return";

export interface Category {
  id: string;
  nameZh: string;
  nameEn: string;
  parentId: string | null;
  sortOrder: number;
  createdAt: string;
}

export interface Material {
  id: string;
  sku: string;
  /** Coolzone barcode, assigned by the database. */
  czCode: string;
  nameZh: string;
  nameEn: string;
  categoryId: string;
  /** Stored unit. Known codes use the list in units.ts. Anything else is shown as stored. */
  unit: string;
  minStock: number;
  active: boolean;
  note: string;
  /** 技术参数。空对象表示没有。列是 jsonb，not null，默认 {}。 */
  specs: Record<string, unknown>;
  createdAt: string;
  /** True while restock_log has an open row for this product. */
  needsRestock: boolean;
}

/** One flag-and-tick cycle. restockedAt is null until it is marked restocked. */
export interface RestockLog {
  id: string;
  materialId: string;
  flaggedAt: string;
  restockedAt: string | null;
}

export interface Supplier {
  id: string;
  name: string;
  contact: string;
  notes: string;
  updatedAt: string;
}

/** 某供应商对某内部物料的一条报价。货号在同一供应商下也可以重复。 */
export interface SupplierProduct {
  id: string;
  materialId: string;
  supplierId: string;
  supplierCode: string;
  supplierProductName: string;
  priceExGst: number;
  currency: "AUD";
  notes: string;
  updatedAt: string;
}

export interface Movement {
  id: string;
  at: string;
  type: MovementType;
  materialId: string;
  quantity: number;
  beforeQty: number;
  afterQty: number;
  operator: string;
  jobNumber: string;
  recipient: string;
  /** 只有入库会填。空字符串表示没选供应商。 */
  supplierId: string;
  reference: string;
  notes: string;
  /** 记在仓库地图的哪个货位。空字符串表示没指定。 */
  locationCode: string;
  /** Supplier's own code, stored on the movement and copied to supplier_products. */
  supplierCode: string;
  /** Unit price ex GST sent with a receipt. Null when the form left it blank. */
  unitPriceExGst: number | null;
  /** adjust changes the cell by the quantity. set writes placementQty. none leaves the cell alone. */
  placementMode: "adjust" | "set" | "none";
  /** Absolute cell quantity when placementMode is set. Null otherwise. */
  placementQty: number | null;
  /** Optional PO number. Empty when this movement does not record one. */
  poNumber: string;
}

/** 流水 + 根据全部流水重新推算出的前后数量。 */
export interface DerivedMovement extends Movement {
  derivedBefore: number;
  derivedAfter: number;
}

/** A purchase order that arrived. It is not stock. */
export interface PoReceipt {
  id: string;
  poNumber: string;
  supplierId: string;
  jobNumber: string;
  siteAddress: string;
  receivedOn: string;
  /** Who placed the order. Empty when the row was recorded before this field existed. */
  orderedBy: string;
  operator: string;
  items: string;
  slipNote: string;
  /** Where the received goods were put. Empty when not recorded. Not a stock movement. */
  location: string;
  photoPath: string;
  createdAt: string;
}

/** A tool signed out to a person. It is not stock. */
export interface ToolCheckout {
  id: string;
  toolName: string;
  employeeId: string;
  checkedOutAt: string;
  job: string;
  returnedAt: string;
  note: string;
  operator: string;
  createdAt: string;
}

/** 公司员工。操作人和领用人从在职名单里选，流水里仍只存姓名。 */
export interface Employee {
  id: string;
  name: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface InventoryState {
  categories: Category[];
  materials: Material[];
  suppliers: Supplier[];
  supplierProducts: SupplierProduct[];
  movements: Movement[];
  employees: Employee[];
  lastOperator: string;
  /** CZ codes starred into the Common tab. Stored as app_settings.common_items. */
  commonItems: string[];
  /** Every restock flag and tick. Completed rows stay after the product is flagged again. */
  restockLogs: RestockLog[];
  /** Purchase orders that arrived. Never included in stock on hand. */
  poReceipts: PoReceipt[];
  /** Tools signed out. Never included in stock on hand. */
  toolCheckouts: ToolCheckout[];
}

/** 记账表单的原始输入（数量是字符串）。 */
export interface MovementDraft {
  type: string;
  materialId: string;
  quantity: string;
  operator: string;
  jobNumber: string;
  recipient: string;
  supplierId: string;
  reference: string;
  notes: string;
  /** 可选。空字符串表示这笔流水不记到具体货位。 */
  locationCode?: string;
  /** 盘点差额。不要求工单号和领用人。 */
  stocktake?: boolean;
  /** 盘点后这个货位应有的数量。 */
  countedQuantity?: number;
  /**
   * 流水仍记下 locationCode，但不改货位数量。
   * 地图放入时，未上架库存和新增入库要合成一次货位写入，避免加两次。
   */
  skipLocationAdjust?: boolean;
  /** Receipt only. Blank stays off the offer update. */
  supplierCode?: string;
  /** Receipt only. Blank means do not change the saved price. */
  unitPrice?: string;
  /** Optional. Empty stays null on the movement. */
  poNumber?: string;
}

/** 物料表单的原始输入。 */
export interface MaterialDraft {
  sku: string;
  nameZh: string;
  nameEn: string;
  categoryId: string;
  unit: string;
  minStock: string;
  active: boolean;
  note: string;
  /** 技术参数。新建时默认 {}。 */
  specs: Record<string, unknown>;
}

export interface CategoryDraft {
  nameZh: string;
  nameEn: string;
  /** "root" 表示顶级。 */
  parentId: string;
  sortOrder: string;
}

export interface SupplierDraft {
  name: string;
  contact: string;
  notes: string;
}

/** 物料对话框里正在编辑的一条报价。price 仍是字符串。 */
export interface SupplierOfferDraft {
  /** 已保存的行有 id；新行只有本地 key。 */
  id?: string;
  key: string;
  supplierId: string;
  supplierCode: string;
  supplierProductName: string;
  price: string;
  notes: string;
}

export interface SupplierOfferInput {
  id?: string;
  supplierId: string;
  supplierCode: string;
  supplierProductName: string;
  priceExGst: number;
  notes: string;
}

/** 流水里允许事后修改的文字。物料、类型和时间不在这里。 */
export interface MovementTextDraft {
  operator: string;
  jobNumber: string;
  recipient: string;
  reference: string;
  notes: string;
}

/** Text plus the quantity, which can be corrected after the movement is posted. */
export interface MovementCorrectionDraft extends MovementTextDraft {
  quantity: string;
}

export type MovementErrors = Partial<Record<keyof MovementDraft | "form", string>>;
export type MovementTextErrors = Partial<Record<keyof MovementCorrectionDraft | "form", string>>;
export type MaterialErrors = Partial<Record<keyof MaterialDraft | "form" | "offers", string>>;
export type CategoryErrors = Partial<Record<keyof CategoryDraft | "form", string>>;
export type SupplierErrors = Partial<Record<keyof SupplierDraft | "form", string>>;
export type EmployeeErrors = Partial<Record<"name" | "form", string>>;

export type StockStatus = "untracked" | "low" | "ok";

export interface ReorderSuggestion {
  material: Material;
  onHand: number;
  suggested: number;
}
