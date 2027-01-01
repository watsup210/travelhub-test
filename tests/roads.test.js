import test from "node:test";
import assert from "node:assert/strict";
import { state } from "../src/core/state.js";
import { fromPhoton, isOnline } from "../src/core/search.js";
import { parseRoad, roadKey, savedRoad } from "../src/core/roads.js";
import { roadStops } from "../src/core/catalog.js";
import { allRoutes } from "../src/core/planner.js";
import roads from "../data/roads.json" with { type: "json" };

const point = {
  geometry: { coordinates: [106.6980365, 10.7725301] },
  properties: {
    osm_type: "W",
    osm_id: 39514795,
    name: "Chợ Bến Thành",
    countrycode: "VN",
    street: "Công trường Quách Thị Trang",
    city: "Thành phố Hồ Chí Minh",
  },
};
const feature = (properties) => ({ ...point, properties: { ...point.properties, ...properties } });
const [market] = fromPhoton({ features: [point] });
const station = roadStops.get("Ga Sài Gòn");
const points = roadKey(market, station);
const payload = {
  code: "Ok",
  waypoints: [{ distance: 58.77 }, { distance: 33.07 }],
  routes: [{ duration: 286.1, distance: 3238.7, legs: [{ steps: [{ mode: "driving" }] }] }],
};

test("real address, street number, country and duplicates", () => {
  assert.ok(isOnline(market));
  assert.match(market.name, /Công trường Quách Thị Trang/);
  const results = fromPhoton({
    features: [
      point,
      point,
      feature({ countrycode: "LA" }),
      feature({ countrycode: null }),
      feature({ name: "<script>" }),
      feature({ osm_value: "ferry_terminal" }),
      feature({ district: "Phú Quốc" }),
      feature({ name: "", street: "Example", housenumber: "101", osm_id: 2 }),
    ],
  });
  assert.equal(results.length, 2);
  assert.ok(results[1].name.startsWith("101 Example"));
});

test("saved road distances are directional and anchored in the directory", () => {
  const coords = new Set(Array.from(roadStops.values(), (p) => p.lon + "," + p.lat));
  assert.equal(roads.length, 5);
  assert.equal(new Set(roads.map((r) => r.points)).size, roads.length);
  for (const r of roads) {
    assert.ok(r.points.split(";").every((key) => coords.has(key)));
    assert.ok(r.offsets.length === 2 && r.offsets.every((x) => x >= 0 && x <= 250));
    assert.ok(r.min > 0 && r.km > 0);
  }
  assert.equal(savedRoad(points).km, 3.2387);
  assert.equal(savedRoad(roadKey(station, market)).km, 3.7025);
});

test("road data reject ferries, missing roads, distant access and invalid responses", () => {
  const road = parseRoad(payload, points);
  assert.equal(road.min, 5);
  assert.deepEqual(road.offsets, [59, 34]);
  for (const code of ["NoRoute", "NoSegment"]) assert.ok(parseRoad({ code }, points).blocked);
  const ferry = structuredClone(payload);
  ferry.routes[0].legs[0].steps.push({ mode: "ferry" });
  assert.ok(parseRoad(ferry, points).blocked);
  const far = structuredClone(payload);
  far.waypoints[1].distance = 250.01;
  assert.ok(parseRoad(far, points).blocked);
  assert.throws(() => parseRoad({}, points));
  assert.throws(() => parseRoad({ ...payload, waypoints: [] }, points));
});

test("external pair requires an exact road and cannot invent transit or reuse a reversed journey", () => {
  const a = { ...market, lon: 106.698111 };
  const b = station;
  Object.assign(state, { a: a.name, b: b.name, aPlace: a, bPlace: b, road: null });
  assert.deepEqual(allRoutes(), []);
  state.road = parseRoad(payload, roadKey(a, b));
  const rows = allRoutes();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].legs[0].name, "Car");
  assert.equal(rows[0].duration, 10);
  state.allowedModes = ["Bus", "Coach"];
  assert.deepEqual(allRoutes(), []);
  Object.assign(state, { a: b.name, b: a.name, aPlace: b, bPlace: a, allowedModes: ["Ride"] });
  assert.deepEqual(allRoutes(), []);
});

test("an invalid walk detour cannot suppress nearby direct rides", () => {
  for (const b of ["Bệnh viện Từ Dũ", "Đại học Khoa học Tự nhiên TP.HCM"]) {
    Object.assign(state, { a: "TP. Hồ Chí Minh", b, aPlace: null, bPlace: null, road: null });
    assert.ok(allRoutes().some((r) => r.legs.length === 1 && r.legs[0].name === "Car"));
  }
});
