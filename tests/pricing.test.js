import test from "node:test";
import assert from "node:assert/strict";
import { groupFare, coveredFare, quoteFor } from "../src/core/pricing.js";
import { state } from "../src/core/state.js";
import { scoreJourney } from "../src/core/ranking.js";

test("charge by passenger for transit and by car for ride groups", () => {
  assert.equal(groupFare({ mode: "Bus", cost: 7000 }, 2), 14000);
  assert.equal(groupFare({ mode: "Coach", cost: 320000 }, 2), 640000);
  const car = { mode: "Ride", cost: 44000 };
  assert.equal(groupFare(car, 3), 44000);
  assert.equal(groupFare(car, 4), 88000);
});
test("sample bus fare window is inclusive", () => {
  assert.deepEqual(["2026-06-30", "2026-07-01", "2027-12-31", "2028-01-01"].map(coveredFare), [
    false,
    true,
    true,
    false,
  ]);
});
test("rides reject stale quotes and impossible pickup waits", () => {
  const ride = { mode: "Ride", key: 1 };
  const price = { price: 53000, pickup: 5, date: state.tripDate, people: 1 };
  assert.equal(quoteFor(ride, { 1: price }).cost, 53000);
  for (const patch of [{ people: 2 }, { date: "2000-01-01" }, { pickup: 121 }, { price: 0 }]) {
    assert.deepEqual(quoteFor(ride, { 1: { ...price, ...patch } }), {});
  }
});
test("a review only adjusts its own route family", () => {
  const route = { cost: 100000, duration: 60, walk: 0, transfers: 0, family: "A" };
  assert.equal(scoreJourney(route, [{ family: "B", score: 5 }], state.pref).score, 1);
  assert.equal(scoreJourney(route, [{ family: "A", score: 5 }], state.pref).score, 0.84);
});
