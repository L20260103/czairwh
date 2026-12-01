import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Category, Material, Supplier, SupplierProduct } from "./types.ts";
import { branchUsesCategories, buildComparison, buildSupplierTree, findSupplierNode } from "./supplierTree.ts";

function category(id: string, nameEn: string, parentId: string | null, sortOrder: number, nameZh = ""): Category {
  return { id, nameZh, nameEn, parentId, sortOrder, createdAt: "" };
}

function material(id: string, categoryId: string, specs: Record<string, unknown> = {}, nameEn = id): Material {
  return {
    id,
    sku: id,
    czCode: "",
    nameZh: "",
    nameEn,
    categoryId,
    unit: "piece",
    location: "",
    minStock: 0,
    active: true,
    note: "",
    specs,
    createdAt: "",
    needsRestock: false,
  };
}

function supplier(id: string, name = id): Supplier {
  return { id, name, contact: "", notes: "", updatedAt: "" };
}

function offer(id: string, materialId: string, supplierId: string, price: number): SupplierProduct {
  return {
    id,
    materialId,
    supplierId,
    supplierCode: id,
    supplierProductName: "",
    priceExGst: price,
    currency: "AUD",
    notes: "",
    updatedAt: "",
  };
}

function labels(nodes: { label: string; children: { label: string; children: unknown[] }[] }[]): string[] {
  return nodes.map((node) => node.label);
}

describe("buildSupplierTree", () => {
  it("follows parent_id, name_en, and sort_order at any depth", () => {
    const categories = [
      category("daikin", "Daikin Australia", null, 2, "大金"),
      category("split", "Split Systems", "daikin", 1, "分体"),
      category("wall", "Wall mounted", "split", 4, "挂机"),
      category("floor", "Floor standing", "split", 1, "落地"),
      category("duct", "Ducting", null, 1),
      category("spiral", "Spiral Duct", "duct", 9),
      category("nude", "Nude Duct", "duct", 1),
    ];
    const materials = [
      material("m-wall", "wall"),
      material("m-floor", "floor"),
      material("m-nude", "nude"),
      material("m-spiral", "spiral"),
    ];
    const suppliers = [supplier("s", "Polyaire")];
    const offers = materials.map((item, index) => offer(`o${index}`, item.id, "s", 10));
    const tree = buildSupplierTree(categories, materials, offers, suppliers);
    const root = tree[0];
    assert.deepEqual(labels(root.children), ["Ducting", "Daikin Australia"]);
    const ducting = root.children[0];
    assert.equal(ducting.label, "Ducting");
    assert.deepEqual(labels(ducting.children), ["Nude Duct", "Spiral Duct"]);
    const daikin = root.children[1];
    assert.equal(daikin.label, "Daikin Australia");
    assert.deepEqual(labels(daikin.children), ["Split Systems"]);
    assert.deepEqual(labels(daikin.children[0].children), ["Floor standing", "Wall mounted"]);
    assert.equal(daikin.children[0].children[0].materialIds.includes("m-floor"), true);
    assert.equal(daikin.materialIds.includes("m-wall"), true);
  });

  it("uses the Chinese name only when the English name is blank", () => {
    const categories = [category("c", "", null, 0, "风管")];
    const tree = buildSupplierTree(categories, [material("m", "c")], [offer("o", "m", "s", 1)], [supplier("s")]);
    assert.equal(tree[0].children[0].label, "风管");
  });

  it("groups a leaf by specs.r_value and ignores the category name", () => {
    const categories = [
      category("parent", "Not Flex", null, 0),
      category("leaf", "Widgets", "parent", 0),
      category("other", "Flex Duct", null, 1),
    ];
    const materials = [
      material("a", "leaf", { r_value: "R1.5", diameter_mm: 200, length: "6 m" }),
      material("b", "leaf", { r_value: "R0.6", diameter_mm: 150, length: "6 m" }),
      material("c", "leaf", { r_value: 2, diameter_mm: 300, length: "6 m" }),
      material("plain", "leaf", { diameter_mm: 100 }),
      material("held", "parent", { r_value: "R1.0" }),
      material("named", "other", { diameter_mm: 250 }),
    ];
    const offers = materials.map((item, index) => offer(`o${index}`, item.id, "s", 5));
    const tree = buildSupplierTree(categories, materials, offers, [supplier("s")]);
    const widgets = findSupplierNode(tree, "s/c/leaf");
    assert.ok(widgets);
    assert.deepEqual(labels(widgets.children), ["R0.6", "R1.5", "R2"]);
    assert.deepEqual(findSupplierNode(tree, "s/c/leaf/r/R0.6")?.materialIds, ["b"]);
    assert.equal(widgets.materialIds.includes("plain"), true);
    assert.equal(widgets.rating, null);
    const parent = findSupplierNode(tree, "s/c/parent");
    assert.ok(parent);
    assert.equal(parent.children.some((child) => child.rating), false);
    assert.equal(parent.children.some((child) => child.label === "R1.0"), false);
    const flex = findSupplierNode(tree, "s/c/other");
    assert.ok(flex);
    assert.equal(flex.label, "Flex Duct");
    assert.deepEqual(flex.children, []);
  });

  it("puts a material with no category under Uncategorised", () => {
    const tree = buildSupplierTree([], [material("m", "missing")], [offer("o", "m", "s", 1)], [supplier("s")]);
    assert.equal(tree[0].children[0].label, "Uncategorised");
    assert.equal(tree[0].children[0].categoryId, null);
  });

  it("lists one material under every supplier that sells it", () => {
    const categories = [category("c", "Pair Coil", null, 0)];
    const materials = [material("m", "c")];
    const tree = buildSupplierTree(
      categories,
      materials,
      [offer("a", "m", "alpha", 1), offer("b", "m", "poly", 2)],
      [supplier("poly", "Polyaire"), supplier("alpha", "Alpha")],
    );
    assert.deepEqual(
      tree.map((node) => node.label),
      ["Alpha", "Polyaire"],
    );
    assert.equal(tree[0].children[0].materialIds[0], "m");
    assert.equal(tree[1].children[0].materialIds[0], "m");
  });
});

describe("branchUsesCategories", () => {
  it("uses the category for a full branch and material ids for an R-value slice", () => {
    const categories = [category("leaf", "Flex Duct", null, 0)];
    const materials = [
      material("a", "leaf", { r_value: "R0.6" }),
      material("b", "leaf", { r_value: "R1.0" }),
    ];
    const offers = [offer("oa", "a", "s", 1), offer("ob", "b", "s", 2)];
    const tree = buildSupplierTree(categories, materials, offers, [supplier("s")]);
    const leaf = findSupplierNode(tree, "s/c/leaf");
    const rating = findSupplierNode(tree, "s/c/leaf/r/R0.6");
    assert.ok(leaf && rating);
    assert.equal(branchUsesCategories(leaf, materials, offers), true);
    assert.equal(branchUsesCategories(rating, materials, offers), false);
  });
});

describe("buildComparison", () => {
  it("lines up the same specs across suppliers and ignores price-book fields and category names", () => {
    const shared = { diameter_mm: 200, length: "6 m", r_value: "R1.0" };
    const materials = [
      material("a", "flex", { ...shared, price_as_printed: "10", pdf_page: 3, description_as_printed: "FIREBREAK" }, "Firebreak Flex"),
      material("b", "other-name", { diameter_mm: "200", length: "6m", r_value: "R1.0", price_book_page: 9 }, "Other brand"),
      material("c", "flex", { ...shared, r_value: "R0.6" }, "Smaller"),
      material("spiral", "spiral", {}, "Spiral tube 200"),
    ];
    const offers = [
      offer("oa", "a", "poly", 12),
      offer("ob", "b", "alpha", 11),
      offer("oc", "c", "poly", 9),
      offer("os", "spiral", "poly", 8),
    ];
    const suppliers = [supplier("poly", "Polyaire"), supplier("alpha", "Alpha")];
    const compared = buildComparison(materials, offers, suppliers, { categoryIds: ["flex", "other-name", "spiral"] });
    const sized = compared.rows.filter((row) => row.size === "R1.0 · 200mm x 6m");
    assert.equal(sized.length, 1);
    assert.equal(sized[0].cells.get("poly")?.[0].price, 12);
    assert.equal(sized[0].cells.get("alpha")?.[0].price, 11);
    assert.equal(compared.rows.some((row) => row.size === "R0.6 · 200mm x 6m"), true);
    const onlyR = buildComparison(materials, offers, suppliers, { categoryIds: ["flex", "other-name"], rValue: "R0.6" });
    assert.deepEqual(
      onlyR.rows.map((row) => row.size),
      ["R0.6 · 200mm x 6m"],
    );
    const loose = buildComparison([materials[3]], offers, suppliers, { categoryIds: ["spiral"] });
    assert.equal(loose.rows.length, 1);
    assert.equal(loose.rows[0].size, "Spiral tube 200");
    assert.equal(loose.rows[0].id.startsWith("material:"), true);
  });
});
