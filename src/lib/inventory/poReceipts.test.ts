import assert from "node:assert/strict";
import test from "node:test";

import { emptyPoReceiptDraft, packingSlipFileError, poReceiptHaystack, validatePoReceipt } from "./poReceipts.ts";
import type { PoReceipt } from "./types.ts";

test("a PO, a job, and who ordered it are required", () => {
  const result = validatePoReceipt(emptyPoReceiptDraft());
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.errors.poNumber, "Enter the PO number.");
  assert.equal(result.errors.jobNumber, "Enter the job.");
  assert.equal(result.errors.orderedBy, "Choose who ordered it.");
  assert.equal(result.errors.operator, "Choose who received it.");
});

test("supplier, items, and the packing slip note are optional", () => {
  const result = validatePoReceipt({
    ...emptyPoReceiptDraft("Jack Li", "2026-12-02"),
    poNumber: " PO14931 ",
    jobNumber: " JB13037 ",
    orderedBy: " Sam Sun ",
    items: "  Return air box\n1 x pop  ",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.poNumber, "PO14931");
  assert.equal(result.value.jobNumber, "JB13037");
  assert.equal(result.value.orderedBy, "Sam Sun");
  assert.equal(result.value.supplierId, "");
  assert.equal(result.value.siteAddress, "");
  assert.equal(result.value.items, "Return air box\n1 x pop");
});

test("the three live deliveries stay searchable", () => {
  const rows: PoReceipt[] = [
    {
      id: "1",
      poNumber: "PO14931",
      supplierId: "s1",
      jobNumber: "JB13037",
      siteAddress: "",
      receivedOn: "2026-12-02",
      orderedBy: "",
      operator: "Jack Li",
      items: "Return Air Box 790L x 440W x 300D, 5mm insulation, 1 x D300 pop-fit (custom)",
      slipNote: "",
      location: "",
      photoPath: "",
      createdAt: "2026-12-02T03:02:02.687Z",
    },
    {
      id: "2",
      poNumber: "PO14859",
      supplierId: "s1",
      jobNumber: "",
      siteAddress: "33 King St, Camberwell",
      receivedOn: "2026-12-02",
      orderedBy: "",
      operator: "Jack Li",
      items: "1000 x 210 RA box, 2 x 250 pop, 100mm deep, with filter (custom)",
      slipNote: "",
      location: "",
      photoPath: "",
      createdAt: "2026-12-02T03:02:02.687Z",
    },
    {
      id: "3",
      poNumber: "PO14864",
      supplierId: "s1",
      jobNumber: "",
      siteAddress: "",
      receivedOn: "2026-12-02",
      orderedBy: "",
      operator: "Jack Li",
      items: "Aluminium Flexible 150mm 6m",
      slipNote: "Ideal Vent packing slip Doc 10985, INV2611117709, slip dated 1/12/2026",
      location: "L1-3/L2-3",
      photoPath: "",
      createdAt: "2026-12-02T04:55:31.955Z",
    },
  ];
  assert.match(poReceiptHaystack(rows[0], "Ideal Vent Supply"), /jb13037/);
  assert.match(poReceiptHaystack(rows[1], "Ideal Vent Supply"), /camberwell/);
  assert.match(poReceiptHaystack(rows[2], "Ideal Vent Supply"), /inv2611117709/);
  assert.match(poReceiptHaystack(rows[2], "Ideal Vent Supply"), /l1-3\/l2-3/);
});

test("location is optional and stays out of the packing slip", () => {
  const blank = validatePoReceipt({
    ...emptyPoReceiptDraft("Jack Li", "2026-12-02"),
    poNumber: "PO15001",
    jobNumber: "JB14001",
    orderedBy: "Jack Li",
  });
  assert.equal(blank.ok, true);
  if (!blank.ok) return;
  assert.equal(blank.value.location, "");
  assert.equal(blank.value.slipNote, "");

  const placed = validatePoReceipt({
    ...emptyPoReceiptDraft("Jack Li", "2026-12-02"),
    poNumber: "PO15001",
    jobNumber: "JB14001",
    orderedBy: "Jack Li",
    slipNote: "Doc 10985",
    location: "  L1-3/L2-3  ",
  });
  assert.equal(placed.ok, true);
  if (!placed.ok) return;
  assert.equal(placed.value.location, "L1-3/L2-3");
  assert.equal(placed.value.slipNote, "Doc 10985");

  const tooLong = validatePoReceipt({
    ...emptyPoReceiptDraft("Jack Li", "2026-12-02"),
    poNumber: "PO15001",
    jobNumber: "JB14001",
    orderedBy: "Jack Li",
    location: "L".repeat(161),
  });
  assert.equal(tooLong.ok, false);
  if (tooLong.ok) return;
  assert.equal(tooLong.errors.location, "Location must be 160 characters or fewer.");
});

test("a packing slip photo has to be a small image", () => {
  assert.equal(packingSlipFileError(new File(["x"], "slip.txt", { type: "text/plain" })), "Use a JPEG, PNG, or WebP photo.");
  assert.equal(packingSlipFileError(new File([new Uint8Array(6)], "slip.jpg", { type: "image/jpeg" })), "");
});
