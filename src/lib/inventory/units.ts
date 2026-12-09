/** 计量单位。integer = true 时只能记整数。 */
export const UNITS = [
  { code: "piece", label: "piece", en: "piece", integer: true },
  { code: "set", label: "set", en: "set", integer: true },
  { code: "unit", label: "unit", en: "unit", integer: true },
  { code: "roll", label: "roll", en: "roll", integer: true },
  { code: "bottle", label: "bottle", en: "bottle", integer: true },
  { code: "box", label: "box", en: "box", integer: true },
  { code: "pair", label: "pair", en: "pair", integer: true },
  { code: "pack", label: "pack", en: "pack", integer: true },
  { code: "length", label: "length", en: "length", integer: true },
  { code: "metre", label: "metre", en: "metre", integer: false },
  { code: "kg", label: "kilogram", en: "kilogram", integer: false },
  { code: "litre", label: "litre", en: "litre", integer: false },
  { code: "sqm", label: "square metre", en: "square metre", integer: false },
] as const;

export type UnitCode = (typeof UNITS)[number]["code"];

/** A unit the screen can show. `code` is the stored value. */
export type Unit = {
  code: string;
  label: string;
  en: string;
  integer: boolean;
};

const unitsByCode = new Map<string, Unit>(UNITS.map((unit) => [unit.code, unit]));
const warnedUnits = new Set<string>();

function warnUnknownUnit(code: string): void {
  if (warnedUnits.has(code)) return;
  warnedUnits.add(code);
  console.warn(`Shared inventory has an unknown unit "${code}".`);
}

export function isUnitCode(code: string): code is UnitCode {
  return unitsByCode.has(code);
}

/**
 * Keeps a unit read from shared inventory.
 * Known codes, including pack, pass through. Any other code is kept as stored
 * and warned once, so one new unit cannot stop the catalogue from loading.
 */
export function acceptSharedUnit(code: string): string {
  if (!isUnitCode(code)) warnUnknownUnit(code);
  return code;
}

export function getUnit(code: string): Unit {
  const unit = unitsByCode.get(code);
  if (unit) return unit;
  warnUnknownUnit(code);
  return { code, label: code, en: code, integer: false };
}
