import assert from "node:assert/strict";
import test from "node:test";

import { formatDollars, formatPricePair, incGstAmount } from "./gst.ts";

test("inc GST is 10 percent rounded to the cent", () => {
  assert.equal(incGstAmount(25), 27.5);
  assert.equal(incGstAmount(8), 8.8);
  assert.equal(incGstAmount(10.05), 11.06);
  assert.equal(formatDollars(25), "$25.00");
  assert.equal(formatPricePair(25), "$25.00 ex GST · $27.50 inc GST");
});
