import test from "node:test";
import assert from "node:assert/strict";
import { loadData, validate } from "../tools/validate.js";

const original = await loadData();
test("the full directory and transport data are consistent", () => validate(original));
for (const [name, mutate, problem] of [
  ["duplicate ID", d => d.locations[1].id = d.locations[0].id, /Duplicate/],
  ["unknown stop", d => d.routes[0].from = "Missing", /endpoints/],
  ["missing return timetable", d => d.routes[0].reverse = "Missing", /schedule/],
  ["unsorted times", d => d.schedules.example = [500,490], /departures/],
  ["negative fare", d => d.fares.car.base = -1, /fare/],
  ["broken alias", d => d.aliases.example = "Missing", /alias/],
]) {
  test("reject " + name, () => {
    const data = structuredClone(original);
    mutate(data);
    assert.throws(() => validate(data), problem);
  });
}
