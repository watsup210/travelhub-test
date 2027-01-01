import test from "node:test";
import assert from "node:assert/strict";
import { edges, hubs } from "../src/core/network.js";
import { PLACES } from "../src/core/catalog.js";
import { state } from "../src/core/state.js";
import { allRoutes, plan } from "../src/core/planner.js";
import { prepare } from "../src/core/routing.js";
import { inDay, clock } from "../src/core/format.js";

test("every directed service has valid endpoints, charges and times", () => {
  assert.equal(edges.length, 216);
  assert.equal(hubs.length, 58);
  const names = new Set(PLACES.map((p) => p.name));
  for (const leg of edges) {
    assert.ok(names.has(leg.from) && names.has(leg.to), leg.from + " to " + leg.to);
    assert.ok(leg.km > 0 && leg.min > 0 && leg.cost >= 0);
    if (!["Bus", "Coach"].includes(leg.mode)) continue;
    assert.ok(leg.times.length);
    for (const [i, start] of leg.times.entries()) {
      assert.ok(start >= 0 && start < 1440 && (i === 0 || start > leg.times[i - 1]));
      if (leg.mode === "Bus") {
        Object.assign(state, { a: leg.from, b: leg.to, time: clock(start - prepare(leg, 0)), maxWalk: 0 });
        const option = plan([leg], "", {}, { [leg.key]: start });
        assert.equal(option.end, start + leg.min);
        assert.equal(plan([leg], "", {}, { [leg.key]: start - 1 }), undefined);
      }
    }
  }
});

test("all returned trips respect endpoints, transfer time, fares and passenger limits", () => {
  const profiles = [
    ["depart", "08:30", 1, 900, false],
    ["arrive", "10:00", 2, 300, false],
    ["depart", "20:30", 4, 0, true],
    ["arrive", "00:15", 1, 900, false],
  ];
  let queries = 0,
    matches = 0,
    journeys = 0;
  for (const a of ["Ga Biên Hòa", "Ga Hà Nội", "Ga Đà Nẵng", "TP. Hồ Chí Minh"]) {
    for (const { name: b } of PLACES) {
      if (a === b) continue;
      for (const [timeMode, time, people, maxWalk, safe] of profiles) {
        Object.assign(state, { a, b, tripDate: "2027-01-01", timeMode, time, people, maxWalk, safe });
        const options = allRoutes();
        queries++;
        if (options.length) matches++;
        for (const r of options) {
          journeys++;
          assert.ok(Number.isFinite(r.score + r.cost + r.duration + r.walk + r.km));
          assert.equal(r.duration, r.end - r.start);
          assert.ok(timeMode === "depart" ? r.start >= inDay(time) : r.end <= inDay(time));
          if (safe) assert.ok(r.start >= 300 && r.end < 1320);
          if (maxWalk) assert.ok(r.walk <= maxWalk);
          let at = a,
            minute = r.start,
            cost = 0,
            walk = 0;
          for (const leg of r.legs) {
            assert.equal(leg.from, at);
            assert.ok(leg.start >= minute + leg.prep);
            assert.equal(leg.end - leg.start, leg.min);
            assert.ok(leg.min > 0 && leg.cost >= 0);
            if (leg.times) assert.ok(leg.times.includes((leg.start + 1440) % 1440));
            if (people > 1 || safe) assert.notEqual(leg.name, "Motorbike");
            at = leg.to;
            minute = leg.end;
            cost += leg.cost;
            walk += leg.walk;
          }
          assert.deepEqual([at, minute, cost, walk], [b, r.end, r.cost, r.walk]);
        }
      }
    }
  }
  // Update only after reviewing changes to the sample network.
  assert.deepEqual([queries, matches, journeys], [12416, 1585, 24293]);
});
