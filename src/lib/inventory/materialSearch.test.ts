import assert from "node:assert/strict";
import test from "node:test";

import { materialMatchesQuery } from "./locations.ts";
import { searchWords, textHasAllWords } from "./materialSearch.ts";

const tee15 = {
  sku: "CZ00169",
  czCode: "CZ00169",
  nameEn: "PVC Equal Tee-15mm",
  nameZh: "PVC Equal Tee-15mm",
};
const tee20 = {
  sku: "CZ00170",
  czCode: "CZ00170",
  nameEn: "PVC Equal Tee-20mm",
  nameZh: "PVC Equal Tee-20mm",
};
const drain = {
  sku: "CZ02179",
  czCode: "CZ02179",
  nameEn: "AC&R PVC Drain Pipe (3.9m)-20mm",
  nameZh: "AC&R PVC Drain Pipe (3.9m)-20mm",
};
const socket = {
  sku: "CZ00143",
  czCode: "CZ00143",
  nameEn: "PVC D/enc Socket-15mm",
  nameZh: "PVC D/enc Socket-15mm",
};
const copper = {
  sku: "CZ00888",
  czCode: "CZ88888",
  nameEn: "Copper elbow",
  nameZh: "紫铜弯头",
};

test("search words keep punctuation and ignore empty space", () => {
  assert.deepEqual(searchWords("  PVC   Equal  Tee "), ["pvc", "equal", "tee"]);
  assert.deepEqual(searchWords("AC&R drain 20mm"), ["ac&r", "drain", "20mm"]);
  assert.deepEqual(searchWords("D/enc socket"), ["d/enc", "socket"]);
  assert.deepEqual(searchWords("Pipe (3.9m)-20mm"), ["pipe", "(3.9m)-20mm"]);
  assert.deepEqual(searchWords("   "), []);
});

test("words match in any order without needing to sit next to each other", () => {
  const name = "PVC Equal Tee-15mm";
  assert.equal(textHasAllWords(name, "PVC Equal Tee"), true);
  assert.equal(textHasAllWords(name, "tee 15"), true);
  assert.equal(textHasAllWords(name, "15 tee"), true);
  assert.equal(textHasAllWords(name, "tee 20"), false);
  assert.equal(textHasAllWords("AC&R PVC Drain Pipe (3.9m)-20mm", "AC&R drain 20mm"), true);
  assert.equal(textHasAllWords("PVC D/enc Socket-15mm", "D/enc socket"), true);
  assert.equal(textHasAllWords(name, ""), true);
});

test("a material matches on SKU, CZ code, either name, or a supplier barcode", () => {
  assert.equal(materialMatchesQuery(tee15, "PVC Equal Tee"), true);
  assert.equal(materialMatchesQuery(tee20, "PVC Equal Tee"), true);
  assert.equal(materialMatchesQuery(tee15, "tee 15"), true);
  assert.equal(materialMatchesQuery(tee20, "tee 15"), false);
  assert.equal(materialMatchesQuery(drain, "ac&r drain 20mm"), true);
  assert.equal(materialMatchesQuery(socket, "d/enc socket"), true);
  assert.equal(materialMatchesQuery(copper, "紫铜弯头"), true);
  assert.equal(materialMatchesQuery(copper, "CZ88888"), true);
  assert.equal(materialMatchesQuery(copper, "CZ00888"), true);
  assert.equal(materialMatchesQuery(tee15, "BAR-15", "BAR-15"), true);
  assert.equal(materialMatchesQuery(tee15, ""), false);
  assert.equal(materialMatchesQuery(tee15, "missing-word tee"), false);
});
