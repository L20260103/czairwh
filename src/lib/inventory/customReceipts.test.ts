import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { emptyCustomReceiptDraft, validateCustomIssue, validateCustomReceipt } from "./customReceipts.ts";

const samples = [
  {
    poNumber: "PO14931",
    jobText: "JB13037",
    description: "Return Air Box 790L x 440W x 300D, 5mm insulation, 1 x D300 pop-fit (custom)",
  },
  {
    poNumber: "PO14859",
    jobText: "33 King St, Camberwell",
    description: "1000 x 210 RA box, 2 x 250 pop, 100mm deep, with filter (custom)",
  },
];

describe("custom receipts", () => {
  it("requires a PO number, supplier, description, and who received it", () => {
    const result = validateCustomReceipt(emptyCustomReceiptDraft());
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.ok(result.errors.poNumber);
    assert.ok(result.errors.supplierId);
    assert.ok(result.errors.description);
    assert.ok(result.errors.operator);
  });

  it("accepts the two live custom deliveries", () => {
    for (const sample of samples) {
      const result = validateCustomReceipt({
        ...emptyCustomReceiptDraft("Jack Li", "2026-12-02"),
        ...sample,
        supplierId: "ideal",
        quantity: "1",
      });
      assert.equal(result.ok, true);
      if (!result.ok) return;
      assert.equal(result.value.quantity, 1);
      assert.equal(result.value.poNumber, sample.poNumber);
    }
  });

  it("requires a destination and a taker before issuing", () => {
    const missing = validateCustomIssue({ issuedOn: "2026-12-02", issuedJob: "", issuedTo: "", note: "" });
    assert.equal(missing.ok, false);
    const ok = validateCustomIssue({ issuedOn: "2026-12-02", issuedJob: "JB13037", issuedTo: "Jack Li", note: "" });
    assert.equal(ok.ok, true);
  });
});
