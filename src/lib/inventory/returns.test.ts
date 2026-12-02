import assert from "node:assert/strict";
import test from "node:test";

import { createEmptyState, validateMovement } from "./inventory.ts";
import type { Material } from "./types.ts";

const material: Material = {
  id: "m1",
  sku: "CZ00001",
  czCode: "CZ00001",
  nameZh: "",
  nameEn: "Duct",
  categoryId: "c1",
  unit: "piece",
  location: "",
  minStock: 0,
  active: true,
  note: "",
  specs: {},
  createdAt: "",
  needsRestock: false,
};

test("a return needs who brought it back and the job, and the PO is optional", () => {
  const state = { ...createEmptyState(), materials: [material] };
  const missing = validateMovement(
    state,
    {
      type: "return",
      materialId: "m1",
      quantity: "1",
      operator: "Jack Li",
      jobNumber: "",
      recipient: "",
      supplierId: "s1",
      reference: "",
      notes: "",
    },
    "2026-12-02T00:00:00.000Z",
  );
  assert.equal(missing.ok, false);
  if (missing.ok) return;
  assert.equal(missing.errors.jobNumber, "A return needs a job number.");
  assert.equal(missing.errors.recipient, "Choose who returned it.");

  const saved = validateMovement(
    state,
    {
      type: "return",
      materialId: "m1",
      quantity: "2",
      operator: "Jack Li",
      jobNumber: "JB16868",
      recipient: "Sam Sun",
      supplierId: "s1",
      reference: "",
      notes: "",
    },
    "2026-12-02T01:00:00.000Z",
  );
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.equal(saved.value.supplierId, "");
  assert.equal(saved.value.reference, "");
  assert.equal(saved.value.jobNumber, "JB16868");
  assert.equal(saved.value.recipient, "Sam Sun");
  assert.equal(saved.value.after, saved.value.before + 2);
});
