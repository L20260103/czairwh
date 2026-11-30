/** 计量单位。integer = true 时只能记整数。 */
export const UNITS = [
  { code: "piece", label: "piece", en: "piece", integer: true },
  { code: "set", label: "set", en: "set", integer: true },
  { code: "unit", label: "unit", en: "unit", integer: true },
  { code: "roll", label: "roll", en: "roll", integer: true },
  { code: "bottle", label: "bottle", en: "bottle", integer: true },
  { code: "box", label: "box", en: "box", integer: true },
  { code: "pair", label: "pair", en: "pair", integer: true },
  { code: "length", label: "length", en: "length", integer: true },
  { code: "metre", label: "metre", en: "metre", integer: false },
  { code: "kg", label: "kilogram", en: "kilogram", integer: false },
  { code: "litre", label: "litre", en: "litre", integer: false },
  { code: "sqm", label: "square metre", en: "square metre", integer: false },
] as const;

export type UnitCode = (typeof UNITS)[number]["code"];
export type Unit = (typeof UNITS)[number];

const unitsByCode = new Map<string, Unit>(UNITS.map((unit) => [unit.code, unit]));

export function isUnitCode(code: string): code is UnitCode {
  return unitsByCode.has(code);
}

export function getUnit(code: string): Unit {
  const unit = unitsByCode.get(code);
  if (!unit) throw new Error(`Unknown unit ${code}`);
  return unit;
}

/** 库位建议（下拉提示）。类别不写死在代码里，从数据库的类别表读取。 */
export const LOCATION_SUGGESTIONS = [
  "A-01 copper pipe rack",
  "A-02 insulation rack",
  "A-03 fittings",
  "A-04 pipe",
  "B-01 refrigerant",
  "B-02 gas",
  "C-01 filters",
  "C-03 outlets",
  "D-01 controllers",
  "D-02 cable",
  "E-01 consumables",
];
