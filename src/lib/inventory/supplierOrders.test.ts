import assert from "node:assert/strict";
import test from "node:test";

import { compareOrders, emptySupplierOrderDraft, formatOrderDue, isOverdue, nextMelbourneMorning, orderDueAt, type SupplierOrder } from "./supplierOrders.ts";

function order(patch: Partial<SupplierOrder>): SupplierOrder {
  return {
    id: "1",
    poNumber: "PO1",
    supplierId: "",
    supplierEmail: "",
    job: "JB1",
    siteAddress: "",
    items: "",
    orderedAt: "2026-12-01T00:00:00.000Z",
    requiredDeliveryAt: "",
    deliveryAddress: "",
    replyBy: "2026-12-20T22:00:00.000Z",
    status: "awaiting_reply",
    confirmedAt: "",
    lastChasedAt: "",
    chaseCount: 0,
    supplierReplyNote: "",
    notes: "",
    createdBy: "Jack Li",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...patch,
  };
}

test("next Melbourne morning is 09:00 the following day", () => {
  assert.equal(nextMelbourneMorning(new Date("2026-12-02T13:00:00.000Z")), "2026-12-03T22:00:00.000Z");
});

test("the reply-by field is prefilled with that morning", () => {
  const draft = emptySupplierOrderDraft("Jack Li", new Date("2026-12-02T13:00:00.000Z"));
  assert.equal(draft.replyOn, "04/12/2026");
  assert.equal(draft.replyTime, "09:00");
});

test("the heading due time is the required delivery in Melbourne", () => {
  const row = order({
    requiredDeliveryAt: "2026-12-07T03:00:00.000Z",
    replyBy: "2026-12-03T22:00:00.000Z",
  });
  assert.equal(orderDueAt(row), "2026-12-07T03:00:00.000Z");
  assert.equal(formatOrderDue(orderDueAt(row)), "7 Dec, 14:00");
  assert.equal(isOverdue(row, new Date("2026-12-04T05:00:00.000Z")), true);
});

test("overdue awaiting replies sort ahead of later ones", () => {
  const late = order({ id: "late", poNumber: "LATE", replyBy: "2026-12-01T22:00:00.000Z" });
  const soon = order({ id: "soon", poNumber: "SOON", replyBy: "2026-12-20T22:00:00.000Z" });
  const confirmed = order({ id: "ok", poNumber: "OK", status: "confirmed" });
  assert.equal(isOverdue(late, new Date("2026-12-03T00:00:00.000Z")), true);
  assert.deepEqual([soon, confirmed, late].sort(compareOrders).map((item) => item.poNumber), ["LATE", "SOON", "OK"]);
});
