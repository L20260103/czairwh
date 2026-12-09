import assert from "node:assert/strict";
import test from "node:test";

import { createEmptyState, materialsWithRestock, movementPlacement, movementRemoteError, parseUnitPrice, postMovement, saveMaterial } from "./inventory.ts";
import type { Material, Movement, Supplier } from "./types.ts";

const material: Material = {
  id: "m1",
  sku: "CZ00001",
  czCode: "CZ00001",
  nameZh: "",
  nameEn: "Duct",
  categoryId: "c1",
  unit: "piece",
  minStock: 0,
  active: true,
  note: "",
  specs: { size: "150", price_your: "12", supplier_code: "KEEP", brand: "Old", price_indoor_list: "9" },
  createdAt: "",
  needsRestock: false,
};

const supplier: Supplier = { id: "s1", name: "Ideal Vent Supply", contact: "", notes: "", updatedAt: "" };

function receipt(quantity: number): Movement {
  return {
    id: "mv-prior",
    at: "2026-12-01T00:00:00.000Z",
    type: "receipt",
    materialId: "m1",
    quantity,
    beforeQty: 0,
    afterQty: quantity,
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
  };
}

test("parseUnitPrice accepts a blank and a two-decimal price", () => {
  assert.deepEqual(parseUnitPrice("  "), { ok: true, value: null });
  assert.deepEqual(parseUnitPrice("8.50"), { ok: true, value: 8.5 });
  const comma = parseUnitPrice("8,50");
  assert.equal(comma.ok, false);
});

test("a receipt carries the supplier code and price, and does not write them into specs", () => {
  const state = {
    ...createEmptyState(),
    categories: [{ id: "c1", nameZh: "", nameEn: "Ducting", parentId: null, sortOrder: 0, createdAt: "" }],
    materials: [material],
    suppliers: [supplier],
  };
  const posted = postMovement(
    state,
    {
      type: "receipt",
      materialId: "m1",
      quantity: "2",
      operator: "Jack Li",
      jobNumber: "",
      recipient: "",
      supplierId: "s1",
      supplierCode: " CRBB ",
      unitPrice: "8.50",
      reference: "",
      notes: "",
      locationCode: "A1-1",
    },
    { id: "mv-new", at: "2026-12-08T00:00:00.000Z" },
  );
  assert.equal(posted.ok, true);
  if (!posted.ok) return;
  assert.equal(posted.movement.supplierCode, "CRBB");
  assert.equal(posted.movement.unitPriceExGst, 8.5);
  assert.equal(posted.movement.placementMode, "adjust");
  assert.equal(posted.movement.placementQty, null);
  assert.equal(posted.movement.beforeQty, 0);
  assert.equal(posted.movement.afterQty, 2);
  assert.equal(posted.state.materials[0]?.specs.size, "150");
  assert.equal(posted.state.materials[0]?.specs.supplier_code, "KEEP");
  assert.equal("supplier" in (posted.state.materials[0]?.specs ?? {}), false);

  const saved = saveMaterial(
    state,
    {
      sku: "",
      nameZh: "",
      nameEn: "Duct",
      categoryId: "c1",
      unit: "piece",
      minStock: "0",
      active: true,
      note: "",
      specs: material.specs,
    },
    { id: "m1", now: "2026-12-08T00:00:00.000Z" },
  );
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.equal(saved.material.specs.size, "150");
  assert.equal(saved.material.specs.supplier_code, undefined);
  assert.equal(saved.material.specs.price_your, undefined);
  assert.equal(saved.material.specs.brand, undefined);
  assert.equal(saved.material.specs.price_indoor_list, undefined);
  assert.equal(saved.material.specs.price, undefined);
});

test("needs restock follows an open restock log row", () => {
  const other = { ...material, id: "m2", needsRestock: false };
  const flagged = materialsWithRestock(
    [{ ...material, needsRestock: true }, other],
    [
      { materialId: "m1", restockedAt: "2026-12-01T00:00:00.000Z" },
      { materialId: "m2", restockedAt: null },
    ],
  );
  assert.equal(flagged[0]?.needsRestock, false);
  assert.equal(flagged[1]?.needsRestock, true);
});

test("a stocktake still stores the stock delta and sets the cell to the count", () => {
  const state = { ...createEmptyState(), materials: [material], movements: [receipt(5)] };
  const posted = postMovement(
    state,
    {
      type: "issue",
      materialId: "m1",
      quantity: "2",
      operator: "Jack Li",
      jobNumber: "",
      recipient: "",
      supplierId: "",
      reference: "Stocktake out",
      notes: "",
      locationCode: "A1-1",
      stocktake: true,
      countedQuantity: 3,
    },
    { id: "mv-count", at: "2026-12-08T01:00:00.000Z" },
  );
  assert.equal(posted.ok, true);
  if (!posted.ok) return;
  assert.equal(posted.movement.quantity, 2);
  assert.equal(posted.movement.beforeQty, 5);
  assert.equal(posted.movement.afterQty, 3);
  assert.equal(posted.movement.placementMode, "set");
  assert.equal(posted.movement.placementQty, 3);
  assert.equal(posted.movement.supplierId, "");
});

test("a stocktake write-down keeps an empty job and recipient and the Stocktake out reference", () => {
  const state = { ...createEmptyState(), materials: [material], movements: [receipt(5)] };
  const posted = postMovement(
    state,
    {
      type: "issue",
      materialId: "m1",
      quantity: "2",
      operator: "Jack Li",
      jobNumber: "should-be-cleared",
      recipient: "should-be-cleared",
      supplierId: "s1",
      reference: "Stocktake out",
      notes: "",
      locationCode: "A1-1",
      stocktake: true,
      countedQuantity: 3,
    },
    { id: "mv-write-down", at: "2026-12-08T02:00:00.000Z" },
  );
  assert.equal(posted.ok, true);
  if (!posted.ok) return;
  assert.equal(posted.movement.type, "issue");
  assert.equal(posted.movement.reference, "Stocktake out");
  assert.equal(posted.movement.jobNumber, "");
  assert.equal(posted.movement.recipient, "");
  assert.equal(posted.movement.supplierId, "");
  assert.equal(posted.movement.afterQty, 3);
});

test("skipping the shelf leaves placement_mode none", () => {
  assert.deepEqual(movementPlacement({ type: "receipt", materialId: "m1", quantity: "1", operator: "", jobNumber: "", recipient: "", supplierId: "", reference: "", notes: "", locationCode: "A1-1", skipLocationAdjust: true }, "A1-1"), {
    placementMode: "none",
    placementQty: null,
  });
});

test("database stock and cell refusals become field errors", () => {
  assert.deepEqual(
    movementRemoteError("Could not save this movement（CZ_STOCK_SHORT: Not enough stock. On hand is 2. Cannot issue 5.）"),
    { quantity: "Not enough stock. On hand is 2. Cannot issue 5." },
  );
  assert.deepEqual(
    movementRemoteError("CZ_CELL_SHORT: This cell only has 1. That is too much to issue."),
    { quantity: "This cell only has 1. That is too much to issue." },
  );
});
