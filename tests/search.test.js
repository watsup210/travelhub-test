import test from "node:test";
import assert from "node:assert/strict";
import { lookup, resolveExact, fromPhoton } from "../src/core/search.js";
import { PLACES } from "../src/core/catalog.js";

test("all offline names resolve to their own record first", () => {
  assert.equal(PLACES.length, 946);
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
  assert.equal(lookup("10.948, 106.823")[0].name, "Ga Biên Hòa");
});
test("road searches exclude islands, water attractions and offshore pins", () => {
  for (const name of [
    "cat ba",
    "PQC",
    "Cô Tô",
    "Côn Đảo",
    "Phú Quốc",
    "Lý Sơn",
    "Vịnh Hạ Long",
    "Chợ nổi Cái Răng",
    "10.21716, 103.95929",
  ]) {
    assert.deepEqual(lookup(name), [], name);
    assert.ok(!resolveExact(name));
  }
  const feature = (lon, lat) => ({
    geometry: { coordinates: [lon, lat] },
    properties: { name: "Place", countrycode: "VN", osm_id: 21, osm_type: "N" },
  });
  assert.deepEqual(fromPhoton({ features: [feature(103.95929, 10.21716)] }), []);
  const [result] = fromPhoton({ features: [feature(106.823, 10.948)] });
  assert.deepEqual([result.name, result.lat, result.lon], ["Place", 10.948, 106.823]);
});
