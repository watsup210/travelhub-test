import test from "node:test";
import assert from "node:assert/strict";
import {
  directions,
  busPlaces,
  busPaths,
  stopsFor,
  pinnedSegment,
  directionFor,
} from "../src/core/transit.js";
import { state } from "../src/core/state.js";
import { directory, indexKey } from "../src/core/catalog.js";
import { edges } from "../src/core/network.js";
import { plan, filterRoutes, withinLimits } from "../src/core/planner.js";
const a = "Bến xe An Sương",
  b = "Bến xe buýt Bình Khánh";

test("each platform is searchable and ordered along its own direction", () => {
  assert.equal(new Set(directions.map((d) => d.relation)).size, 8);
  assert.equal(new Set(directions.flatMap((d) => d.stops.map((s) => s.id))).size, 252);
  for (const p of busPlaces()) assert.equal(directory.get(indexKey(p.name)).name, p.name);
  for (const d of directions) {
    const start = d.stops[0],
      end = d.stops.at(-1);
    assert.equal(start.offset, 0);
    assert.equal(end.offset, d.minutes);
    assert.equal(d.times[0], d.first);
    assert.equal(d.times.at(-1), d.last);
    assert.ok(d.times.every((t, i) => !i || t > d.times[i - 1]));
    assert.ok(d.stops.every((s, i) => !i || (s.at > d.stops[i - 1].at && s.offset >= d.stops[i - 1].offset)));
    const trip = busPaths(start.station, end.station).find((path) => path[0].relation === d.relation);
    assert.equal(trip.length, 1);
    assert.deepEqual(stopsFor(trip[0]), d.stops);
    assert.deepEqual(pinnedSegment(trip[0].key), trip[0]);
    assert.ok(
      directions.some(
        (x) =>
          x.line === d.line && x.stops[0].station === end.station && x.stops.at(-1).station === start.station,
      ),
    );
  }
  for (const e of edges.filter((e) => e.relation)) assert.deepEqual(e.times, directionFor(e).times);
  assert.equal(pinnedSegment("osmbus_17373204_9_2"), undefined);
  assert.deepEqual(busPaths(a, a), []);
  assert.deepEqual(busPaths(a, "Unknown"), []);
});

test("intermediate stops use directional times, fares and service cutoffs", () => {
  Object.assign(state, { timeMode: "depart", time: "08:30", tripDate: "2027-01-02", people: 2 });
  for (const d of directions) {
    const x = d.stops[2],
      y = d.stops.at(-3);
    const path = busPaths(x.station, y.station).find((p) => p[0].relation === d.relation);
    const e = path[0];
    assert.equal(e.times[0], d.first + x.offset);
    assert.equal(e.times.at(-1), d.last + x.offset);
    assert.equal(plan(path).cost, 0);
    assert.equal(plan(path, "", {}, { [e.key]: e.times.at(-1) }), undefined);
    assert.equal(plan(path, "", {}, { [e.key]: e.times[0] + 1 }), undefined);
    assert.ok(e.km > 0 && e.km < d.km);
    state.tripDate = "2028-01-01";
    assert.equal(plan(path).cost, 2 * d.fare);
    state.tripDate = "2027-01-02";
  }
  state.time = "23:59";
  assert.ok(busPaths(a, b).every((p) => !plan(p)));
});
test("one change accounts for walking, minimum transfer time, locks and arrival limits", () => {
  Object.assign(state, {
    a,
    b,
    filter: "Bus 04",
    timeMode: "depart",
    time: "08:30",
    tripDate: "2027-01-02",
    people: 1,
    maxWalk: 900,
    allowedModes: ["Bus"],
  });
  const opts = busPaths(a, b);
  assert.deepEqual(opts.map((p) => p[0].name).sort(), ["Bus 04", "Bus 65"]);
  for (const path of opts) {
    const r = plan(path),
      [first, second] = r.legs;
    assert.equal(first.to, second.from);
    assert.equal(second.name, "Bus 20");
    assert.equal(r.walk, first.name === "Bus 65" ? 30 : 250);
    assert.notEqual(stopsFor(first).at(-1).id, stopsFor(second)[0].id);
    const earliest = first.end + Math.ceil(r.walk / 75) + 6;
    assert.equal(
      second.start,
      second.times.find((t) => t >= earliest),
    );
    const early = second.times.findLast((t) => t < earliest);
    assert.equal(plan(path, "", {}, { [second.key]: early }), undefined);
    state.maxWalk = r.walk - 1;
    assert.ok(!withinLimits(r));
    state.maxWalk = r.walk;
    assert.ok(withinLimits(r));
    state.maxWalk = 900;
    state.timeMode = "arrive";
    state.time = "10:40";
    const back = plan(path);
    assert.ok(back.end <= 640 && back.legs[1].start - back.legs[0].end >= second.prep);
    state.timeMode = "depart";
    state.time = "08:30";
  }
  assert.deepEqual(
    filterRoutes().map((r) => r.title),
    ["Bus 04 → Bus 20"],
  );
  state.allowedModes = ["Ride"];
  assert.deepEqual(filterRoutes(), []);
});

test("a shared platform requires no walk, while distinct bays are never treated as the same stop", () => {
  for (const start of busPlaces())
    for (const end of busPlaces()) {
      for (const path of busPaths(start.name, end.name)) {
        assert.equal(path[0].from, start.name);
        assert.equal(path.at(-1).to, end.name);
        for (const e of path) assert.ok(e.begin < e.finish && e.min >= 1 && e.km > 0 && e.from !== e.to);
        if (path.length === 2) {
          const [first, second] = path;
          assert.equal(first.to, second.from);
          const exit = stopsFor(first).at(-1),
            entry = stopsFor(second)[0];
          assert.equal(second.walk === 0, exit.id === entry.id);
          if (second.walk)
            assert.ok(["Trạm trung chuyển Hàm Nghi", "Bến xe buýt Sài Gòn"].includes(entry.station));
        }
      }
    }
});
