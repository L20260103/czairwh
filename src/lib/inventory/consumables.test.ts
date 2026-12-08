import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Category, InventoryState, Material, Movement } from "./types.ts";
import { consumableCategoryIds, createEmptyState, getReorderSuggestions } from "./inventory.ts";

function category(id: string, nameEn: string, parentId: string | null, nameZh = ""): Category {
  return { id, nameZh, nameEn, parentId, sortOrder: 0, createdAt: "" };
}

function material(id: string, categoryId: string, minStock: number): Material {
  return {
    id,
    sku: id,
    czCode: "",
    nameZh: "",
    nameEn: id,
    categoryId,
    unit: "piece",
    location: "",
    minStock,
    active: true,
    note: "",
    specs: {},
    createdAt: "",
    needsRestock: false,
  };
}

function receipt(materialId: string, quantity: number): Movement {
  return {
    id: `mv-${materialId}`,
    at: "2026-01-01T00:00:00.000Z",
    type: "receipt",
    materialId,
    quantity,
    beforeQty: 0,
    afterQty: quantity,
    operator: "",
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

describe("consumableCategoryIds", () => {
  const categories = [
    category("daikin", "Daikin Australia", null),
    category("split", "Split Systems", "daikin"),
    category("wall", "Wall mounted", "split"),
    category("cons", "Installation Consumables", null, "安装耗材"),
    category("fast", "Fasteners", "cons"),
    category("screws", "Screws", "fast"),
    category("nested-name", "Installation Consumables", "daikin"),
  ];

  it("includes every depth under the top-level consumables category", () => {
    const ids = consumableCategoryIds(categories);
    assert.equal(ids.has("cons"), true);
    assert.equal(ids.has("fast"), true);
    assert.equal(ids.has("screws"), true);
  });

  it("does not treat a nested copy of the name, or an air-conditioner category, as consumable", () => {
    const ids = consumableCategoryIds(categories);
    assert.equal(ids.has("nested-name"), false);
    assert.equal(ids.has("daikin"), false);
    assert.equal(ids.has("split"), false);
    assert.equal(ids.has("wall"), false);
  });

  it("keeps reorder on stocked consumables after categories move under a new parent", () => {
    const state: InventoryState = {
      ...createEmptyState(),
      categories,
      materials: [material("screw", "screws", 5), material("head", "wall", 5)],
      movements: [receipt("screw", 1), receipt("head", 1)],
    };
    const suggestions = getReorderSuggestions(state).map((item) => item.material.id);
    assert.deepEqual(suggestions, ["screw"]);
  });
});
