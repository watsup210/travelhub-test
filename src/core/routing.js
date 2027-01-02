import { busPaths } from "./transit.js";
import { roadKey, savedRoad } from "./roads.js";
import { findPlace, isOnline } from "./search.js";
import { edges, hubs } from "./network.js";
import { directory, indexKey, canon } from "./catalog.js";
import { estimatedGrabFare } from "./pricing.js";
import { state } from "./state.js";
// Estimate access to nearby hubs before enumerating bounded, loop-free paths.
function position(n) {
  const p = findPlace(n);
  return p?.lat && p.lon ? [p.lat, p.lon] : undefined;
}
function distanceKm(a, b) {
  const p = position(a),
    q = position(b);
  return p && q
    ? Math.hypot((p[0] - q[0]) * 111, (p[1] - q[1]) * 111 * Math.cos(((p[0] + q[0]) * Math.PI) / 360))
    : Infinity;
}
function access(from, to, max) {
  const d = distanceKm(from, to);
  if (!d || d > max) return [];
  const existing = edges.filter((e) => e.from === from && e.to === to);
  const km = Math.max(0.3, Math.round(d * 12.5) / 10);
  const options = [];
  function link(mode, name, min, cost, walk = 0) {
    options.push({
      from,
      to,
      mode,
      name,
      min,
      cost,
      walk,
      km,
      times: null,
      key: "geo" + indexKey(from) + "_" + indexKey(to) + "_" + name,
      estimated: true,
    });
  }
  if (km <= 1.5 && !existing.some((e) => e.mode === "Walk"))
    link("Walk", "Walk", Math.ceil(km * 14), 0, Math.round(km * 1000));
  if (existing.some((e) => e.mode === "Ride")) return options;
  for (const kind of ["bike", "car"]) {
    const min = Math.ceil(km * 2.3) + (kind === "car" ? 4 : 2);
    link("Ride", kind === "car" ? "Car" : "Motorbike", min, estimatedGrabFare(kind, km, min));
  }
  return options;
}
function connections(a, b) {
  const links = access(a, b, 38);
  for (const h of hubs) {
    if (h !== a && h !== b) {
      links.push(...access(a, h, 12), ...access(h, b, 12));
    }
  }
  return links;
}

const routeCache = {};
function paths() {
  let external = false;
  for (const key of ["a", "b"]) {
    const point = directory.get(indexKey(state[key] || ""));
    const selected = state[key + "Place"];
    if (isOnline(selected) && selected.name === state[key]) {
      external = true;
      continue;
    }
    if (!point || point.name !== state[key]) return [];
    if (selected?.name === point.name && (point.lat !== selected.lat || point.lon !== selected.lon))
      return [];
  }
  const points = roadKey(findPlace(state.a), findPlace(state.b));
  const road = state.road?.points === points ? state.road : savedRoad(points);
  if (external && !road) return [];
  const id = JSON.stringify([state.a, state.b, points, state.allowedModes, road]);
  if (routeCache.graph?.id !== id) {
    let value = external ? [] : makePaths();
    if (!external) {
      const mapped = busPaths(state.a, state.b);
      if (mapped.length) {
        // Full trips on line 20 already exist in the multimodal graph.
        const extra = mapped.filter(
          (p) => p.length !== 1 || !value.some((v) => v.length === 1 && v[0].relation === p[0].relation),
        );
        value = extra.concat(value);
      }
    }
    if (road && road.km > 0 && road.min > 0 && road.source === "OSRM") {
      // A car profile cannot validate a motorbike route, bus service or walking link.
      value = value.filter((path) => !(path.length === 1 && path[0].name === "Car"));
      value.push([
        {
          from: state.a,
          to: state.b,
          name: "Car",
          mode: "Ride",
          key: "road-" + points,
          km: road.km,
          min: road.min,
          cost: estimatedGrabFare("car", road.km, road.min),
          times: null,
          walk: 0,
          estimated: true,
          road,
        },
      ]);
    }
    routeCache.graph = { id, value };
  }
  return routeCache.graph.value;
}
function makePaths() {
  if (!state.a || !state.b || canon(state.a) === canon(state.b)) return [];
  const network = edges.concat(connections(canon(state.a), canon(state.b)));

  const adj = new Map();
  for (const e of network) {
    if (!adj.has(e.from)) adj.set(e.from, []);
    adj.get(e.from).push(e);
  }
  const out = [],
    dest = canon(state.b);
  function visit(x, path, seen) {
    if (x === dest) {
      if (path.length && path.filter((e) => e.mode === "Coach").length <= 1) out.push(path);
      return;
    }
    if (path.length === 5) return;
    for (const e of adj.get(x) || [])
      if (!seen.includes(e.to) && !(e.mode === "Ride" && path.at(-1)?.mode === "Ride"))
        visit(e.to, [...path, e], [...seen, e.to]);
  }
  visit(canon(state.a), [], [canon(state.a)]);
  // Discard invalid walk/ride chains before they can shorten the detour limit.
  const feasible = out.filter(
    (p) => !(p.length > 1 && p.some((e) => e.mode === "Walk") && !p.some((e) => e.times)),
  );
  const allowed = feasible.filter((p) =>
    p.every((e) => e.mode === "Walk" || state.allowedModes.includes(e.mode)),
  );
  const distance = (p) => p.reduce((n, e) => n + e.km, 0),
    shortest = Math.min(...allowed.map(distance));
  return feasible.filter((p) => p.length === 1 || distance(p) <= shortest * 1.35);
}
function prepare(e, i) {
  if (e.mode === "Walk") return 0;
  if (e.mode === "Coach") return 15;
  if (e.mode === "Ride") return e.pickup ?? 5;
  return Math.ceil(e.walk / 75) + (i > 0 ? 6 : 0);
}

export { distanceKm, prepare, paths, routeCache };
