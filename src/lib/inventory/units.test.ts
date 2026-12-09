import assert from "node:assert/strict";
import test from "node:test";

import { parseQuantity } from "./inventory.ts";
import { UNITS, acceptSharedUnit, getUnit, isUnitCode } from "./units.ts";

const ALLOWED = [
  "piece",
  "set",
  "unit",
  "roll",
  "bottle",
  "box",
  "pair",
  "pack",
  "length",
  "metre",
  "kg",
  "litre",
  "sqm",
] as const;

test("pack is an allowed whole-number unit, listed after pair", () => {
  assert.deepEqual(
    UNITS.map((unit) => unit.code),
    [...ALLOWED],
  );
  const pair = UNITS.findIndex((unit) => unit.code === "pair");
  const pack = UNITS.findIndex((unit) => unit.code === "pack");
  assert.equal(pack, pair + 1);
  assert.equal(isUnitCode("pack"), true);
  const unit = getUnit("pack");
  assert.equal(unit.label, "pack");
  assert.equal(unit.en, "pack");
  assert.equal(unit.integer, true);
  assert.equal(getUnit("box").integer, true);
});

test("pack is accepted, and an unknown unit is shown as stored instead of throwing", () => {
  const warnings: unknown[][] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => {
    warnings.push(args);
  };
  try {
    assert.equal(acceptSharedUnit("pack"), "pack");
    assert.equal(getUnit("pack").label, "pack");
    assert.equal(warnings.length, 0);

    assert.equal(acceptSharedUnit("crate"), "crate");
    const shown = getUnit("crate");
    assert.equal(shown.label, "crate");
    assert.equal(shown.en, "crate");
    assert.equal(shown.code, "crate");
    assert.equal(acceptSharedUnit("crate"), "crate");
    assert.equal(getUnit("crate").label, "crate");
  } finally {
    console.warn = original;
  }
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0]?.[0], 'Shared inventory has an unknown unit "crate".');
});

test("a pack quantity is a whole number, and the label stays pack", () => {
  const whole = parseQuantity("2", "pack", "movement");
  assert.equal(whole.ok, true);
  if (whole.ok) assert.equal(whole.value, 2);

  const fraction = parseQuantity("2.5", "pack", "movement");
  assert.equal(fraction.ok, false);
  if (!fraction.ok) assert.equal(fraction.error, "pack only accepts whole numbers.");

  const box = parseQuantity("2.5", "box", "movement");
  assert.equal(box.ok, false);
  if (!box.ok) assert.equal(box.error, "box only accepts whole numbers.");
});
