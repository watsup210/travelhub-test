import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { state } from "../src/core/state.js";
import { allRoutes, earliestLateArrival } from "../src/core/planner.js";
const defaults = structuredClone(state);
beforeEach(() =>
  Object.assign(state, defaults, {
    a: "Ga Biên Hòa",
    b: "VGU Campus",
    tripDate: "2027-01-01",
    sort: "Cheapest",
    deadline: null,
  }),
);

test("changing priority reorders options without dropping feasible paths", () => {
  const cheapest = allRoutes();
  assert.equal(cheapest.length, 45);
  assert.deepEqual([cheapest[0].cost, cheapest[0].duration, cheapest[0].walk], [28000, 146, 900]);
  state.sort = "Fastest";
  assert.equal(allRoutes().length, 45);
  assert.deepEqual([allRoutes()[0].cost, allRoutes()[0].duration], [378000, 41]);
});
test("walking cap restricts eligible paths", () => {
  state.maxWalk = 300;
  assert.equal(allRoutes().length, 14);
  assert.equal(allRoutes()[0].cost, 117000);
});
test("a deadline admits an exact arrival and rejects one minute late", () => {
  for (const [deadline, count] of [
    ["10:30", 2],
    ["10:01", 2],
    ["09:11", 1],
    ["09:10", 0],
  ]) {
    state.deadline = deadline;
    assert.equal(allRoutes().length, count);
  }
});
test("identical endpoints produce no route", () => {
  state.b = state.a;
  assert.deepEqual(allRoutes(), []);
});
test("two travellers share their last car after the coach", () => {
  Object.assign(state, { a: "TP. Hồ Chí Minh", b: "Đà Lạt", people: 2 });
  const first = allRoutes()[0];
  assert.deepEqual(
    first.legs.map((l) => l.mode),
    ["Bus", "Coach", "Ride"],
  );
  assert.deepEqual(
    first.legs.map((l) => l.cost),
    [14000, 640000, 44000],
  );
  assert.equal(first.cost, 698000);
  assert.equal(first.duration, 771);
});

test("explain a missed deadline without adding a late trip to results", () => {
  const options = allRoutes();
  state.deadline = "09:10";
  assert.deepEqual(earliestLateArrival(options, state), { end: 551, late: 1 });
  assert.equal(allRoutes().length, 0);
  state.deadline = "09:11";
  assert.equal(earliestLateArrival(options, state), null);
});

test("no misleading arrival when the required mode or walking limit excludes it", () => {
  const request = { timeMode: "depart", deadline: "23:50", filter: "Bus", maxWalk: 300 };
  const bus = { end: 1450, walk: 300, modes: ["Bus"] };
  assert.equal(earliestLateArrival([null, {...bus, walk: 301}, {...bus, modes: ["Ride"]}], request), null);
  assert.deepEqual(earliestLateArrival([bus], request), {end: 1450, late: 20});
});
