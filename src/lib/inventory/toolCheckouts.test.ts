import assert from "node:assert/strict";
import test from "node:test";

import { emptyToolCheckoutDraft, formatOutDuration, formatSydney, previousToolNames, sydneyLocalToIso, validateReturnTime, validateToolCheckout } from "./toolCheckouts.ts";
import type { ToolCheckout } from "./types.ts";

test("16:19 on 2 Dec 2026 in Sydney is 05:19 UTC", () => {
  assert.equal(sydneyLocalToIso("02/12/2026", "16:19"), "2026-12-02T05:19:00.000Z");
  assert.equal(formatSydney("2026-12-02T05:19:00.000Z"), "02/12/2026 16:19");
});

test("a tool and a person are required", () => {
  const result = validateToolCheckout(emptyToolCheckoutDraft("Jack Li", new Date("2026-12-02T05:19:00.000Z")));
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.errors.toolName, "Enter the tool.");
  assert.equal(result.errors.employeeId, "Choose who has it.");
});

test("the scissor lift checkout is valid and suggests its name later", () => {
  const result = validateToolCheckout({
    ...emptyToolCheckoutDraft("Jack Li", new Date("2026-12-02T05:19:00.000Z")),
    toolName: " Scissor lift ",
    employeeId: "sam",
    date: "02/12/2026",
    time: "16:19",
    job: "",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.toolName, "Scissor lift");
  assert.equal(result.value.checkedOutAt, "2026-12-02T05:19:00.000Z");
  const row: ToolCheckout = {
    id: "1",
    toolName: result.value.toolName,
    employeeId: "sam",
    checkedOutAt: result.value.checkedOutAt,
    job: "",
    returnedAt: "",
    note: "",
    operator: "Jack Li",
    createdAt: result.value.checkedOutAt,
  };
  assert.deepEqual(previousToolNames([row, { ...row, id: "2", toolName: "Scissor lift" }]), ["Scissor lift"]);
  assert.equal(formatOutDuration(row.checkedOutAt, new Date("2026-12-02T07:19:00.000Z")), "2h 0m");
});

test("a return cannot be earlier than the checkout", () => {
  const early = validateReturnTime("02/12/2026", "16:00", "2026-12-02T05:19:00.000Z");
  assert.equal(early.ok, false);
  const ok = validateReturnTime("02/12/2026", "18:00", "2026-12-02T05:19:00.000Z");
  assert.equal(ok.ok, true);
});
