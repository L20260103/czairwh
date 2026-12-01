import assert from "node:assert/strict";
import test from "node:test";

import { N60B_RESULT_EXTRA, readBarcode } from "./scannerProfiles.ts";

test("reads the Blovedream N60B barcode_string extra", () => {
  assert.equal(readBarcode({ barcode_string: "CZ00001" }, N60B_RESULT_EXTRA), "CZ00001");
});

test("falls back to Newland and scanner-service keys", () => {
  assert.equal(readBarcode({ SCAN_BARCODE1: "CZ00002" }), "CZ00002");
  assert.equal(readBarcode({ scannerdata: "CZ00003" }), "CZ00003");
});

test("ignores blank extras", () => {
  assert.equal(readBarcode({ barcode_string: "  ", value: "CZ00004" }, N60B_RESULT_EXTRA), "CZ00004");
});
