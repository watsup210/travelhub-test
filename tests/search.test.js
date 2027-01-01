import test from "node:test";
import assert from "node:assert/strict";
import { lookup } from "../src/core/search.js";
import { PLACES } from "../src/core/catalog.js";

test("all offline names resolve to their own record first", () => {
  assert.equal(PLACES.length, 794);
  for (const p of PLACES) assert.equal(lookup(p.name)[0], p, p.name);
});
test("Vietnamese spelling, aliases and airport codes", () => {
  for (const [text, expected] of [
    ["GA BIEN HOA", "Ga Biên Hòa"],
    ["vgu", "VGU Campus"],
    ["DAD", "Sân bay Đà Nẵng"],
    ["ben thanh market", "Chợ Bến Thành"],
  ]) {
    assert.equal(lookup(text)[0].name, expected);
  }
});
test("blank and invalid coordinates do not silently select a place", () => {
  assert.deepEqual(lookup(" "), []);
  assert.deepEqual(lookup("99, 200"), []);
  assert.equal(lookup("10.948, 106.823")[0].lat, 10.948);
});
