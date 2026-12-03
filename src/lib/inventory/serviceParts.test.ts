import assert from "node:assert/strict";
import test from "node:test";

import { emptyServiceDraft, partsSummary, validateServiceDraft } from "./serviceParts.ts";

test("a delivery needs a PO, a manufacturer, and named parts", () => {
  const draft = emptyServiceDraft("03/12/2026");
  draft.poNumber = "PO1";
  draft.lines[0].partName = "Fan motor";
  draft.lines[0].partNumber = "DK-100";
  draft.lines[1].partName = "";
  const result = validateServiceDraft(draft);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.lines.length, 1);
  assert.equal(result.manufacturer, "Daikin Australia");
  assert.equal(partsSummary(3), "3 parts");
  assert.equal(partsSummary(1), "1 part");
});
