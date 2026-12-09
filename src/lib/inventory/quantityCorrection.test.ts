import assert from "node:assert/strict";
import test from "node:test";

import {
  applyMovementQuantityCorrection,
  createEmptyState,
  movementAdjustsCell,
  movementRemoteError,
  movementStockDeltaCents,
  quantityCorrectionLine,
  validateMovementCorrection,
} from "./inventory.ts";
import type { Material, Movement } from "./types.ts";

const material: Material = {
  id: "m1",
  sku: "CZ00813",
  czCode: "CZ00813",
  nameZh: "",
  nameEn: "Loose item",
  categoryId: "c1",
  unit: "piece",
  minStock: 0,
  active: true,
  note: "",
  specs: {},
  createdAt: "",
  needsRestock: false,
};

const metre: Material = { ...material, id: "m2", sku: "CZ00002", czCode: "CZ00002", unit: "metre", nameEn: "Duct" };

function row(partial: Partial<Movement> & Pick<Movement, "id" | "type" | "quantity">): Movement {
  return {
    at: "2026-12-01T00:00:00.000Z",
    materialId: "m1",
    beforeQty: 0,
    afterQty: partial.quantity,
    operator: "Jack Li",
    jobNumber: "",
    recipient: "",
    supplierId: "",
    supplierCode: "",
    unitPriceExGst: null,
    placementMode: "none",
    placementQty: null,
    poNumber: "",
    reference: "",
    notes: "",
    locationCode: "",
    ...partial,
  };
}

const at = new Date("2026-12-09T03:00:00.000Z");

function stateWith(movements: Movement[], materials: Material[] = [material]) {
  return { ...createEmptyState(), materials, movements };
}

test("the audit line records the old quantity, the new quantity, the date, and the operator", () => {
  assert.equal(
    quantityCorrectionLine(30, 25, "Jack Li", at),
    "Qty corrected 30 -> 25 on 9 Dec 2026 by Jack Li",
  );
});

test("a receipt with no location changes the stock book and does not touch a shelf", () => {
  const receipt = row({ id: "mv", type: "receipt", quantity: 12, beforeQty: 0, afterQty: 12 });
  assert.equal(movementAdjustsCell(receipt), false);
  assert.equal(movementStockDeltaCents("receipt", 12, 10), -200);
  const result = validateMovementCorrection(
    stateWith([receipt]),
    receipt,
    { quantity: "10", operator: "Jack Li", jobNumber: "", recipient: "", reference: "", notes: "" },
    at,
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.quantityValue, 10);
  assert.equal(result.value.quantityChanged, true);
  const next = applyMovementQuantityCorrection(stateWith([receipt]).movements, receipt, {
    ...receipt,
    quantity: 10,
    afterQty: 10,
    notes: quantityCorrectionLine(12, 10, "Jack Li", at),
  });
  assert.equal(next[0]?.quantity, 10);
  assert.equal(next[0]?.afterQty, 10);
  assert.equal(next[0]?.locationCode, "");
  assert.equal(next[0]?.notes, "Qty corrected 12 -> 10 on 9 Dec 2026 by Jack Li");
  assert.equal(material.sku, "CZ00813");
  assert.equal(material.nameEn, "Loose item");
});

test("a receipt on a shelf plans an increase, and an issue plans the reverse", () => {
  const receipt = row({
    id: "in",
    type: "receipt",
    quantity: 30,
    beforeQty: 0,
    afterQty: 30,
    locationCode: "A1-1",
    placementMode: "adjust",
  });
  assert.equal(movementAdjustsCell(receipt), true);
  assert.equal(movementStockDeltaCents("receipt", 30, 25), -500);
  assert.equal(movementStockDeltaCents("issue", 30, 25), 500);
  assert.equal(movementStockDeltaCents("return", 4, 6), 200);
  const issue = row({
    id: "out",
    type: "issue",
    quantity: 5,
    beforeQty: 30,
    afterQty: 25,
    at: "2026-12-02T00:00:00.000Z",
    jobNumber: "J-1",
    recipient: "Sam Sun",
    locationCode: "A1-1",
    placementMode: "adjust",
  });
  const corrected = applyMovementQuantityCorrection([receipt, issue], receipt, { ...receipt, quantity: 25, afterQty: 25 });
  assert.equal(corrected[0]?.quantity, 25);
  assert.equal(corrected[1]?.quantity, 5);
  assert.equal(corrected[1]?.jobNumber, "J-1");
  assert.equal(corrected[1]?.beforeQty, 25);
  assert.equal(corrected[1]?.afterQty, 20);
  assert.equal(corrected[1]?.locationCode, "A1-1");
  assert.equal(corrected[1]?.notes, "");
});

test("a smaller receipt is refused when a later issue would pass what is left", () => {
  const receipt = row({ id: "in", type: "receipt", quantity: 10, beforeQty: 0, afterQty: 10 });
  const issue = row({
    id: "out",
    type: "issue",
    quantity: 8,
    beforeQty: 10,
    afterQty: 2,
    at: "2026-12-02T00:00:00.000Z",
    jobNumber: "J-1",
    recipient: "Sam Sun",
  });
  const result = validateMovementCorrection(
    stateWith([receipt, issue]),
    receipt,
    { quantity: "1", operator: "Jack Li", jobNumber: "", recipient: "", reference: "", notes: "" },
    at,
  );
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.errors.quantity ?? "", /Not enough stock\. On hand is 2 piece/);
  assert.equal(issue.quantity, 8);
});

test("an issue cannot be raised above the quantity on hand", () => {
  const receipt = row({ id: "in", type: "receipt", quantity: 10, beforeQty: 0, afterQty: 10 });
  const issue = row({
    id: "out",
    type: "issue",
    quantity: 8,
    beforeQty: 10,
    afterQty: 2,
    at: "2026-12-02T00:00:00.000Z",
    jobNumber: "J-1",
    recipient: "Sam Sun",
  });
  const result = validateMovementCorrection(
    stateWith([receipt, issue]),
    issue,
    { quantity: "12", operator: "Jack Li", jobNumber: "J-1", recipient: "Sam Sun", reference: "", notes: "" },
    at,
  );
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.errors.quantity ?? "", /On hand is 10 piece\. Cannot issue 12 piece/);
});

test("a return cannot pass what the job can still take", () => {
  const issue = row({
    id: "out",
    type: "issue",
    quantity: 4,
    beforeQty: 10,
    afterQty: 6,
    jobNumber: "JB1",
    recipient: "Sam Sun",
    locationCode: "A1-1",
    placementMode: "adjust",
  });
  const returned = row({
    id: "back",
    type: "return",
    quantity: 1,
    beforeQty: 6,
    afterQty: 7,
    at: "2026-12-02T00:00:00.000Z",
    jobNumber: "JB1",
    recipient: "Sam Sun",
    locationCode: "A1-1",
    placementMode: "adjust",
  });
  const result = validateMovementCorrection(
    stateWith([
      row({ id: "in", type: "receipt", quantity: 10, beforeQty: 0, afterQty: 10 }),
      issue,
      returned,
    ]),
    returned,
    { quantity: "5", operator: "Jack Li", jobNumber: "JB1", recipient: "Sam Sun", reference: "", notes: "" },
    at,
  );
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.errors.quantity ?? "", /4 piece can still be returned \(issued 4, returned 0\)/);
});

test("a return is still allowed when the job has no issue", () => {
  const returned = row({
    id: "back",
    type: "return",
    quantity: 1,
    beforeQty: 0,
    afterQty: 1,
    jobNumber: "JB-NEW",
    recipient: "Sam Sun",
  });
  const result = validateMovementCorrection(
    stateWith([returned]),
    returned,
    { quantity: "3", operator: "Jack Li", jobNumber: "JB-NEW", recipient: "Sam Sun", reference: "", notes: "" },
    at,
  );
  assert.equal(result.ok, true);
});

test("pack quantities stay whole numbers, the same way box does", () => {
  const pack: Material = { ...material, id: "mpack", sku: "CZ00900", czCode: "CZ00900", unit: "pack", nameEn: "Cable ties" };
  const receipt = row({ id: "pack-mv", type: "receipt", quantity: 4, beforeQty: 0, afterQty: 4, materialId: "mpack" });
  const fraction = validateMovementCorrection(
    stateWith([receipt], [pack]),
    receipt,
    { quantity: "2.5", operator: "Jack Li", jobNumber: "", recipient: "", reference: "", notes: "" },
    at,
  );
  assert.equal(fraction.ok, false);
  if (!fraction.ok) assert.match(fraction.errors.quantity ?? "", /pack only accepts whole numbers/);

  const whole = validateMovementCorrection(
    stateWith([receipt], [pack]),
    receipt,
    { quantity: "3", operator: "Jack Li", jobNumber: "", recipient: "", reference: "", notes: "" },
    at,
  );
  assert.equal(whole.ok, true);
  if (whole.ok) assert.equal(whole.value.quantityValue, 3);
  assert.equal(pack.nameEn, "Cable ties");
  assert.equal(pack.sku, "CZ00900");
});

test("piece quantities stay whole numbers, and metres keep two decimal places", () => {
  const receipt = row({ id: "mv", type: "receipt", quantity: 4, beforeQty: 0, afterQty: 4 });
  const whole = validateMovementCorrection(
    stateWith([receipt]),
    receipt,
    { quantity: "2.5", operator: "Jack Li", jobNumber: "", recipient: "", reference: "", notes: "" },
    at,
  );
  assert.equal(whole.ok, false);
  if (!whole.ok) assert.match(whole.errors.quantity ?? "", /whole numbers/);

  const duct = row({ id: "duct", type: "receipt", quantity: 4, beforeQty: 0, afterQty: 4, materialId: "m2" });
  const decimal = validateMovementCorrection(
    stateWith([duct], [metre]),
    duct,
    { quantity: "2.5", operator: "Jack Li", jobNumber: "", recipient: "", reference: "", notes: "" },
    at,
  );
  assert.equal(decimal.ok, true);
  if (decimal.ok) assert.equal(decimal.value.quantityValue, 2.5);
});

test("the audit line has to fit in the notes limit", () => {
  const receipt = row({ id: "mv", type: "receipt", quantity: 12, beforeQty: 0, afterQty: 12, notes: "x".repeat(180) });
  const result = validateMovementCorrection(
    stateWith([receipt]),
    receipt,
    { quantity: "11", operator: "Jack Li", jobNumber: "", recipient: "", reference: "", notes: "x".repeat(180) },
    at,
  );
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.errors.notes, "Notes cannot be longer than 200 characters.");
});

test("leaving the quantity unchanged does not require a shorter note for an audit line", () => {
  const receipt = row({ id: "mv", type: "receipt", quantity: 12, beforeQty: 0, afterQty: 12 });
  const result = validateMovementCorrection(
    stateWith([receipt]),
    receipt,
    { quantity: "12", operator: "Sam Sun", jobNumber: "", recipient: "", reference: "DN-1", notes: "x".repeat(180) },
    at,
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.quantityChanged, false);
  assert.equal(result.value.notes.length, 180);
});

test("database refusals land on the quantity or the notes", () => {
  assert.deepEqual(
    movementRemoteError("Could not edit this movement（CZ_CELL_SHORT: This cell only has 2. The correction would make it negative.）"),
    { quantity: "This cell only has 2. The correction would make it negative." },
  );
  assert.deepEqual(movementRemoteError("CZ_RETURN_SHORT: Return exceeds what this job took."), {
    quantity: "Return exceeds what this job took.",
  });
  assert.deepEqual(movementRemoteError("CZ_NOTES: Notes cannot be longer than 200 characters."), {
    notes: "Notes cannot be longer than 200 characters.",
  });
});
