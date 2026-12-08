import { searchWords, textHasAllWords } from "./materialSearch";
import type { Material } from "@/lib/inventory/types";

/** Corner between top-wall F and right-wall G. One location, not a rack. */
export const PIPE_AREA_CODE = "Pipe Area";
const LEGACY_PIPE_AREA_CODE = "水管区";

export function isPipeAreaCode(code: string): boolean {
  return code === PIPE_AREA_CODE || code === LEGACY_PIPE_AREA_CODE;
}

/** 只有这个货位代码是固定回收箱。别的格子即使备注相同也不锁。 */
export const RECYCLING_BIN_CODE = "I1-1";
export const RECYCLING_BIN_LABEL = "Recycling bin";

export function isRecyclingBinCode(code: string): boolean {
  return code === RECYCLING_BIN_CODE;
}

/** 仓库平面上的一个货位。`col` 为空是中间小货架。`notes` 是位置备注，不依附物料，空格子也能有。 */
export interface StorageLocation {
  code: string;
  zone: string;
  bay: string;
  col: number | null;
  level: number;
  sort: number;
  notes: string;
}

/** 物料放在某个货位上的一条记录。同一物料可以占多个货位。 */
export interface MaterialPlacement {
  id: string;
  materialId: string;
  locationCode: string;
  /** 这个货位上的数量，单位跟物料自己的单位。 */
  quantity: number;
  notes: string;
  createdAt: string;
}

export function materialMatchesQuery(
  material: Pick<Material, "sku" | "czCode" | "nameEn" | "nameZh">,
  query: string,
  supplierCodes = "",
  specs = "",
): boolean {
  if (searchWords(query).length === 0) return false;
  const haystack = [material.sku, material.czCode, material.nameEn, material.nameZh, supplierCodes, specs].join(" ");
  return textHasAllWords(haystack, query);
}

export function placementsByCode(placements: MaterialPlacement[]): Map<string, MaterialPlacement[]> {
  const map = new Map<string, MaterialPlacement[]>();
  for (const placement of placements) {
    const list = map.get(placement.locationCode);
    if (list) list.push(placement);
    else map.set(placement.locationCode, [placement]);
  }
  return map;
}

/** 第 3 层在前，方便正面图从上往下画。 */
export function levelsDescending(cells: StorageLocation[]): number[] {
  return [...new Set(cells.map((cell) => cell.level))].sort((a, b) => b - a);
}

/** 有列号时从左到右；小货架没有列，返回 `[null]`。 */
export function columnKeys(cells: StorageLocation[]): Array<number | null> {
  const cols = new Set<number>();
  let missing = false;
  for (const cell of cells) {
    if (cell.col == null) missing = true;
    else cols.add(cell.col);
  }
  if (cols.size === 0) return missing ? [null] : [];
  return [...cols].sort((a, b) => a - b);
}

export function cellAt(cells: StorageLocation[], col: number | null, level: number): StorageLocation | undefined {
  return cells.find((cell) => cell.col === col && cell.level === level);
}

/** Level 2 of bay K is one slot across both columns. The two codes stay in the database. */
export const K_PIPE_CODES = ["K1-2", "K2-2"] as const;
export const K_PIPE_LABEL = "K1-2 + K2-2 · 100mm black pipe";

/** Level 3 of bay L is one slot for now. Delete this entry to draw L1-3 and L2-3 apart again. */
export const L_GRILLE_CODES = ["L1-3", "L2-3"] as const;
export const L_GRILLE_LABEL = "L1-3 + L2-3 · Grilles";
export const L_GRILLE_NOTE = "Grilles for PO14391, PO13164, PO13290, PO13859, PO14320, PO10557";

/** Wide cells drawn across both columns. Each code remains its own storage location. */
export const JOINED_SLOTS = [
  { codes: K_PIPE_CODES, label: K_PIPE_LABEL },
  { codes: L_GRILLE_CODES, label: L_GRILLE_LABEL },
] as const;

export function kPipeCells(cells: StorageLocation[]): StorageLocation[] | null {
  return joinedSlot(cells, K_PIPE_CODES[0])?.cells ?? null;
}

export function joinedSlot(
  cells: StorageLocation[],
  code: string,
): { cells: StorageLocation[]; codes: readonly string[]; label: string } | null {
  const spec = JOINED_SLOTS.find((slot) => (slot.codes as readonly string[]).includes(code));
  if (!spec) return null;
  const found = spec.codes.map((item) => cells.find((cell) => cell.code === item));
  if (found.some((cell) => cell == null)) return null;
  return { cells: found as StorageLocation[], codes: spec.codes, label: spec.label };
}
