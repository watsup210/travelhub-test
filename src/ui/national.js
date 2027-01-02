import feed from "../../data/vietnam-buses.json" with { type: "json" };
import { normalize, esc } from "../core/format.js";
import { state } from "../core/state.js";
import { busPaths, directions } from "../core/transit.js";

const nodes = new Map();
for (const [id, network, ref, name, operator, raw] of feed.routes) {
  const corrected = directions.find((d) => d.relation === id);
  const ids = corrected ? corrected.stops.map((s) => s.id) : raw;
  if (network === "Phú Quốc" || ids.length < 2 || ids.some((k) => !feed.stops[k])) continue;
  const line = { id, network, ref, name, operator, ids };

  ids.forEach((k, i) => {
    const [label, lat, lon] = feed.stops[k];
    if (!nodes.has(k))
      nodes.set(k, {
        id: "vnstop-" + k,
        name: label || "OSM " + k,
        lat,
        lon,
        group: "Bus",
        source: "OpenStreetMap",
        key: normalize(label),
        visits: [],
      });
    nodes.get(k).visits.push({ line, i });
  });
}
export function busMatches(q) {
  const v = normalize(q);
  if (v.length < 3) return [];
  const matches = [];
  for (const p of nodes.values()) {
    if (!p.key.includes(v)) continue;
    const detail = [...new Set(p.visits.map((x) => x.line.network + " · " + x.line.ref))].join(", ");
    matches.push({ ...p, detail, rank: p.key === v ? 0 : p.key.startsWith(v) ? 1 : 2 });
  }
  return matches.sort((a, b) => a.rank - b.rank).slice(0, 8);
}
export function busPoint(p) {
  const n = nodes.get(Number(p?.id?.split("-")[1]));
  return !!n && n.id === p.id && n.name === p.name && p.lat === n.lat && p.lon === n.lon;
}
const node = (k) => nodes.get(k);
const distance = (a, b) => Math.hypot((a.lat - b.lat) * 111200, (a.lon - b.lon) * 109000);
const walk = (a, b) => Math.ceil((distance(a, b) * 1.35) / 10) * 10;
function segment(line, i, j) {
  if (i >= j) return;
  const points = line.ids.slice(i, j + 1).map(node);
  let length = 0;
  for (let k = 1; k < points.length; k++) {
    const gap = distance(points[k - 1], points[k]);
    if (gap > 3000) return;
    length += gap;
  }
  if (!length || length > distance(points[0], points.at(-1)) * 3 + 500) return;
  return { line, points, length };
}
export function findBus(a, b, limit = 900) {
  if (!a?.lat || !b?.lat || distance(a, b) < 60) return [];
  const from = [],
    to = new Map(),
    best = new Map();
  for (const p of nodes.values()) {
    const x = walk(a, p),
      y = walk(b, p);
    if (x <= Math.min(limit || 1200, 1200)) for (const v of p.visits) from.push({ ...v, x });
    if (y <= Math.min(limit || 1200, 1200))
      for (const v of p.visits) {
        if (!to.has(v.line)) to.set(v.line, []);
        to.get(v.line).push({ ...v, y });
      }
  }
  function add(legs, x, y) {
    if (legs.includes(undefined) || (limit && x + y > limit)) return;
    const key = legs.map((l) => l.line.id).join("-");
    const score = legs.reduce((s, l) => s + l.length, 0) + 5 * (x + y) + 3000 * (legs.length - 1);
    if (score > distance(a, b) * 4 + 4500) return;
    if (!best.has(key) || best.get(key).score > score) best.set(key, { legs, x, y, score });
  }
  for (const { line, i, x } of from) {
    for (const { i: j, y } of to.get(line) || []) add([segment(line, i, j)], x, y);
    for (let k = i + 1; k < line.ids.length; k++) {
      for (const v of node(line.ids[k]).visits) {
        if (
          !to.has(v.line) ||
          v.line === line ||
          (line.ref && line.ref === v.line.ref && line.network === v.line.network)
        )
          continue;
        for (const end of to.get(v.line))
          if (end.i > v.i) add([segment(line, i, k), segment(v.line, v.i, end.i)], x, end.y);
      }
    }
  }
  return [...best.values()].sort((a, b) => a.score - b.score).slice(0, 3);
}
const label = (l) => "Bus " + esc(l.line.ref || l.line.name);
const pin = (p) =>
  '<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' +
  p.lat +
  "," +
  p.lon +
  '">' +
  esc(p.name) +
  " ↗</a>";
const walking = (a, b, m) =>
  m
    ? '<p><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=' +
      a.lat +
      "," +
      a.lon +
      "&destination=" +
      b.lat +
      "," +
      b.lon +
      '&travelmode=walking">Walk about ' +
      m +
      " m ↗</a> · " +
      esc(b.name) +
      "</p>"
    : "";
let options = [];
export function busCards(hasMapped) {
  options = [];
  if (
    hasMapped ||
    state.safe ||
    state.deadline ||
    state.timeMode === "arrive" ||
    busPaths(state.a, state.b).length ||
    !state.allowedModes.includes("Bus") ||
    !["Bus", "All"].includes(state.filter) ||
    state.slot ||
    Object.keys(state.buses || {}).length
  )
    return "";
  const a = state.aPlace,
    b = state.bPlace;
  options = findBus(a, b, state.maxWalk);
  if (!options.length) return "";
  return (
    '<section class="bus-plan"><h2>Bus directions</h2><p class="hint">Map only · Times and fares unavailable. Check service and stop order before travel.</p>' +
    options
      .map(
        ({ legs, x, y }, i) =>
          "<details><summary>" +
          legs.map(label).join(" → ") +
          "<small>" +
          (legs.length === 1 ? "Direct bus" : "Change at " + esc(legs[0].points.at(-1).name)) +
          " · " +
          (x + y) +
          " m walking</small></summary>" +
          walking(a, legs[0].points[0], x) +
          legs
            .map(
              ({ line, points }, k) =>
                "<article><strong>" +
                (k ? "Change buses · " : "") +
                label({ line }) +
                "</strong><small>" +
                esc(line.name) +
                (line.operator ? " · " + esc(line.operator) : "") +
                "</small>" +
                "<p>Board at " +
                pin(points[0]) +
                "</p><p>Next stop · " +
                esc(points[1].name) +
                "</p>" +
                "<details><summary>Route and stops · " +
                (points.length - 1) +
                "</summary><ol>" +
                points.map((p) => "<li>" + pin(p) + "</li>").join("") +
                "</ol></details>" +
                "<p>Get off at " +
                pin(points.at(-1)) +
                "</p>" +
                (legs[k + 1] ? "<p>Stay at the same mapped stop.</p>" : "") +
                "</article>",
            )
            .join("") +
          walking(legs.at(-1).points.at(-1), b, y) +
          '<button class="pbutton full" data-guide="' +
          i +
          '">Start guide</button><div role="status"></div></details>',
      )
      .join("") +
    '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></section>'
  );
}
export function bindGuides() {
  document.querySelectorAll("[data-guide]").forEach((button) => {
    const { legs, x, y } = options[+button.dataset.guide];
    const steps = [];
    if (x) steps.push(walking(state.aPlace, legs[0].points[0], x));
    for (const [i, l] of legs.entries()) {
      steps.push(
        (i ? "Change buses · " : "") +
          label(l) +
          " · Board at " +
          pin(l.points[0]) +
          "<small>" +
          esc(l.line.name) +
          "</small>",
      );
      l.points
        .slice(1)
        .forEach((p, j) => steps.push((j === l.points.length - 2 ? "Get off at " : "Next stop · ") + pin(p)));
    }
    if (y) steps.push(walking(legs.at(-1).points.at(-1), state.bPlace, y));
    let index = 0;
    const box = button.nextElementSibling;
    function paint() {
      button.style.display = "none";
      box.innerHTML =
        "<article><strong>" +
        (steps[index] || "Arrived") +
        '</strong></article><div class="stop-actions"><button type="button" ' +
        (index ? "" : "disabled") +
        '>Previous step</button><button type="button">' +
        (index === steps.length ? "Close" : "I’m here · Next step") +
        "</button></div>";
      box.firstElementChild.nextElementSibling.firstElementChild.onclick = () => {
        index--;
        paint();
      };
      box.lastElementChild.lastElementChild.onclick = () => {
        if (index === steps.length) {
          index = 0;
          button.style.display = "";
          box.replaceChildren();
        } else {
          index++;
          paint();
        }
      };
      box.scrollIntoView({ block: "center" });
    }
    button.onclick = paint;
  });
}
