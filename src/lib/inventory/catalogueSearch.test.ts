import assert from "node:assert/strict";
import test from "node:test";

import { catalogueSearchPlan } from "./catalogueSearch.ts";

test("catalogue words are ANDed and reserved characters stay inside quotes", () => {
  const tee = catalogueSearchPlan("PVC Equal Tee");
  assert.equal(tee.groups.length, 3);
  assert.match(tee.groups[0] ?? "", /name_en\.ilike\."\*pvc\*"/);
  assert.doesNotMatch(tee.groups.join("\n"), /description_as_printed|specs->>brand/);
  assert.match(tee.groups[1] ?? "", /name_en\.ilike\."\*equal\*"/);
  assert.match(tee.groups[2] ?? "", /name_en\.ilike\."\*tee\*"/);

  const drain = catalogueSearchPlan("AC&R drain 20mm");
  assert.match(drain.groups[0] ?? "", /name_en\.ilike\."\*ac&r\*"/);
  assert.match(drain.groups[1] ?? "", /name_en\.ilike\."\*drain\*"/);
  assert.match(drain.groups[2] ?? "", /name_en\.ilike\."\*20mm\*"/);

  const socket = catalogueSearchPlan("D/enc socket");
  assert.match(socket.groups[0] ?? "", /name_en\.ilike\."\*d\/enc\*"/);

  const sized = catalogueSearchPlan("Pipe (3.9m)-20mm");
  assert.equal(sized.groups.length, 2);
  assert.match(sized.groups[1] ?? "", /name_en\.ilike\."\*\(3\.9m\)-20mm\*"/);
  assert.doesNotMatch(sized.groups[1] ?? "", /ilike\.\*\(/);

  const comma = catalogueSearchPlan("1,000");
  assert.match(comma.groups[0] ?? "", /sku\.ilike\."\*1,000\*"/);
});

test("a size token still allows a short gap, and wildcards typed by hand are not passed through", () => {
  const size = catalogueSearchPlan("250-200");
  assert.match(size.groups[0] ?? "", /name_en\.ilike\."\*250_200\*"/);
  const typed = catalogueSearchPlan("PVC*");
  assert.match(typed.groups[0] ?? "", /name_en\.ilike\."\*pvc\*"/);
  assert.equal(catalogueSearchPlan("   ").groups.length, 0);
});
