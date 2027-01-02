import test from "node:test";
import assert from "node:assert/strict";
import { busMatches, findBus, busCards } from "../src/ui/national.js";
import { state } from "../src/core/state.js";
const a = busMatches("nga tu cau hoa an")[0];
test("Dong Nai stop search and direct bus", () => {
  const b = busMatches("Công viên Biên Hùng")[0];
  const [first] = findBus(a, b);
  assert.equal(first.legs.length, 1);
  assert.equal(first.legs[0].line.ref, "02");
  assert.equal(first.legs[0].points[1].name, "Ngã ba Hồ Văn Đại");
  assert.deepEqual(findBus(a, a), []);
});
test("transfers use the same platform and respect walking limits", () => {
  const b = busMatches("Trường Tiểu học Trảng Dài")[0];
  const routes = findBus(a, b, 900);
  assert.ok(routes.length);
  for (const { legs, x, y } of routes) {
    assert.equal(legs.length, 2);
    assert.equal(legs[0].points.at(-1), legs[1].points[0]);
    assert.ok(x + y <= 900);
  }
  Object.assign(state, { a: a.name, b: b.name, aPlace: a, bPlace: b, filter: "Bus", deadline: "08:55" });
  assert.equal(busCards(false), "");
});
