import assert from "node:assert/strict";
import { test } from "node:test";

import { personColor, personInitials, receiptAvatar, showOrdererBadge, supplierColor, supplierInitials } from "./avatars.ts";

function contrastWithWhite(hex: string): number {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const raw = ((value >> shift) & 255) / 255;
    return raw <= 0.03928 ? raw / 12.92 : ((raw + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
  return 1.05 / (luminance + 0.05);
}

test("supplier initials match the Orders Sent mark", () => {
  assert.equal(supplierInitials("Ideal Vent Supply"), "IS");
  assert.equal(supplierInitials("Ping"), "PI");
  assert.equal(supplierColor("Ideal Vent Supply"), supplierColor("Ideal Vent Supply"));
});

test("orderer initials and the three named colours stay fixed", () => {
  assert.equal(personInitials("Jack Li"), "JL");
  assert.equal(personInitials("Lawrence Lao"), "LL");
  assert.equal(personInitials("Ping"), "P");
  assert.equal(personColor("Jack Li"), "#0b3a67");
  assert.equal(personColor("  lawrence   lao "), "#6b2d5b");
  assert.equal(personColor("Ping"), "#0f6e56");
  const colors = [personColor("Jack Li"), personColor("Lawrence Lao"), personColor("Ping"), personColor("Sam Sun")];
  assert.equal(new Set(colors).size, colors.length);
  for (const color of colors) assert.ok(contrastWithWhite(color) >= 4.5, color);
});

test("a receipt avatar prefers the supplier, then the orderer", () => {
  assert.deepEqual(receiptAvatar("Ideal Vent Supply", "Jack Li"), { name: "Ideal Vent Supply", initials: "IS" });
  assert.deepEqual(receiptAvatar("", "Ping"), { name: "Ping", initials: "P" });
  assert.equal(receiptAvatar("  ", ""), null);
});

test("the corner badge is hidden when the tile is already the orderer", () => {
  assert.equal(showOrdererBadge("Ideal Vent Supply", "Jack Li"), true);
  assert.equal(showOrdererBadge("", "Jack Li"), false);
  assert.equal(showOrdererBadge("Ideal Vent Supply", ""), false);
});
