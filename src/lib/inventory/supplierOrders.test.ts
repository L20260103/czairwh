import assert from "node:assert/strict";
import test from "node:test";

import { chaseCardLine, chaseSummary, compareOrders, emptySupplierOrderDraft, formatOrderDue, isDeliveryOverdue, isOpenChased, isReplyLate, nextMelbourneMorning, orderDueAt, orderMatchesFilter, type SupplierOrder } from "./supplierOrders.ts";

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
  assert.equal(formatOrderDue("2026-12-06T13:00:00.000Z"), "7 Dec");
  const now = new Date("2026-12-04T05:00:00.000Z");
  assert.equal(isDeliveryOverdue(row, now), false);
  assert.equal(isReplyLate(row, now), true);
});

test("overdue means the required delivery has passed and the order is still open", () => {
  const now = new Date("2026-12-08T00:00:00.000Z");
  const open = order({ requiredDeliveryAt: "2026-12-07T03:00:00.000Z", status: "confirmed", replyBy: "2026-12-01T22:00:00.000Z" });
  const done = order({ requiredDeliveryAt: "2026-12-07T03:00:00.000Z", status: "delivered" });
  const cancelled = order({ requiredDeliveryAt: "2026-12-07T03:00:00.000Z", status: "cancelled" });
  assert.equal(isDeliveryOverdue(open, now), true);
  assert.equal(isReplyLate(open, now), false);
  assert.equal(isDeliveryOverdue(done, now), false);
  assert.equal(isDeliveryOverdue(cancelled, now), false);
});

test("a chased order moves to Chased until it is confirmed, partial, delivered, or cancelled", () => {
  const chased = order({ chaseCount: 2, lastChasedAt: "2026-12-02T00:00:00.000Z", status: "awaiting_reply" });
  const confirmed = order({ chaseCount: 1, lastChasedAt: "2026-12-03T00:00:00.000Z", status: "confirmed" });
  const fresh = order({ chaseCount: 0, lastChasedAt: "", status: "awaiting_reply" });
  const partial = order({ chaseCount: 3, lastChasedAt: "2026-12-04T00:00:00.000Z", status: "partial" });
  const delivered = order({ chaseCount: 4, lastChasedAt: "2026-12-02T00:00:00.000Z", status: "delivered" });
  const cancelled = order({ chaseCount: 1, lastChasedAt: "2026-12-02T00:00:00.000Z", status: "cancelled" });
  assert.equal(isOpenChased(chased), true);
  assert.equal(isOpenChased(confirmed), false);
  assert.equal(isOpenChased(fresh), false);
  assert.equal(isOpenChased(partial), false);
  assert.equal(isOpenChased(delivered), false);
  assert.equal(isOpenChased(cancelled), false);
  assert.equal(orderMatchesFilter(chased, "chased"), true);
  assert.equal(orderMatchesFilter(chased, "awaiting_reply"), false);
  assert.equal(orderMatchesFilter(chased, "confirmed"), false);
  assert.equal(orderMatchesFilter(confirmed, "chased"), false);
  assert.equal(orderMatchesFilter(confirmed, "confirmed"), true);
  assert.equal(orderMatchesFilter(fresh, "chased"), false);
  assert.equal(orderMatchesFilter(fresh, "awaiting_reply"), true);
  assert.equal(orderMatchesFilter(partial, "partial"), true);
  assert.equal(orderMatchesFilter(partial, "chased"), false);
  assert.equal(orderMatchesFilter(partial, "awaiting_reply"), false);
  assert.equal(orderMatchesFilter(partial, "confirmed"), false);
  assert.equal(orderMatchesFilter(partial, "all"), true);
  assert.equal(orderMatchesFilter(delivered, "chased"), false);
  assert.equal(orderMatchesFilter(delivered, "delivered"), true);
  assert.equal(orderMatchesFilter(cancelled, "all"), true);
  assert.equal(chaseCardLine(fresh), "");
  assert.equal(chaseSummary(fresh), "Not chased yet.");
  assert.equal(chaseCardLine(chased), "Chased 2 times · 2 Dec, 11:00");
  assert.equal(chaseSummary(chased), "Chased 2 times. Last chased 2 Dec, 11:00.");
  assert.equal(chaseCardLine(delivered), "Chased 4 times · 2 Dec, 11:00");
  const now = new Date("2026-12-08T00:00:00.000Z");
  assert.equal(isDeliveryOverdue(order({ status: "partial", requiredDeliveryAt: "2026-12-07T03:00:00.000Z" }), now), true);
});

test("overdue awaiting replies sort ahead of later ones", () => {
  const late = order({ id: "late", poNumber: "LATE", replyBy: "2026-12-01T22:00:00.000Z" });
  const soon = order({ id: "soon", poNumber: "SOON", replyBy: "2026-12-20T22:00:00.000Z" });
  const confirmed = order({ id: "ok", poNumber: "OK", status: "confirmed" });
  assert.equal(isReplyLate(late, new Date("2026-12-03T00:00:00.000Z")), true);
  assert.deepEqual([soon, confirmed, late].sort(compareOrders).map((item) => item.poNumber), ["LATE", "SOON", "OK"]);
});
