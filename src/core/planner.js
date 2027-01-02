import { state, changeDate } from "./state.js";
import { inDay, clock } from "./format.js";
import { groupFare, quoteFor, coveredFare } from "./pricing.js";
import { prepare, paths, routeCache } from "./routing.js";
import { scoreJourney, compareJourneys } from "./ranking.js";
// Apply service times forward for departure searches and backward for arrival deadlines.
function withinLimits(r) {
  return (
    r &&
    (!state.deadline || r.end + 1440 * (state.dayOffset || 0) <= inDay(state.deadline)) &&
    (!state.maxWalk || r.walk <= Math.max(0, state.maxWalk))
  );
}

// A late option is an explanation only. Never loosen the active search.
export function earliestLateArrival(candidates, request) {
  if (!request.deadline || request.timeMode !== "depart") return null;
  const deadline = inDay(request.deadline);
  let earliest = Infinity;
  for (const trip of candidates) {
    if (!trip || (request.maxWalk && trip.walk > request.maxWalk)) continue;
    if (
      request.filter !== "All" &&
      !trip.modes.includes(request.filter) &&
      !trip.legs?.some((e) => e.name === request.filter)
    )
      continue;
    const end = trip.end + 1440 * (request.dayOffset || 0);
    if (end <= deadline) return null;
    earliest = Math.min(earliest, end);
  }
  return earliest === Infinity ? null : { end: earliest, late: earliest - deadline };
}

function plan(path, slot = state.slot, quotes = state.quotes, buses = state.buses) {
  // A selected bus is an absolute service minute, including previous/next day.
  // Only paths containing the selected directional edge qualify.
  if (Object.keys(buses || {}).some((key) => !path.some((e) => e.mode === "Bus" && String(e.key) === key)))
    return;
  const chosenBus = (e) => e.mode === "Bus" && Number.isInteger(buses?.[e.key]);
  if (
    slot &&
    !path.some((e) => e.mode === "Coach" && e.times.some((t) => e.name + " · " + clock(t) === slot))
  )
    return;
  if ((state.people > 1 || state.safe) && path.some((e) => e.name === "Motorbike")) return;
  path = path.map((e) => ({
    ...e,
    cost: groupFare(e, state.people),
    ...quoteFor(e, quotes),
    times: e.mode === "Coach" && slot ? e.times.filter((t) => e.name + " · " + clock(t) === slot) : e.times,
  }));

  const rev = state.timeMode === "arrive",
    target = inDay(state.time),
    legs = [],
    ride = (e) => e.mode === "Ride";
  let departure = target;
  if (!rev && slot) {
    const j = path.findIndex((e) => e.mode === "Coach");
    let latest = path[j].times[0] - 15;
    for (const e of path.slice(0, j).reverse()) {
      latest -= e.min;
      if (e.times) {
        if (chosenBus(e) && buses[e.key] > latest) return;
        latest = chosenBus(e) ? buses[e.key] : (e.times.findLast((x) => x <= latest) ?? -1440);
      }
      latest -= prepare(e, path.indexOf(e));
    }
    if (latest < target) return;
    departure = latest;
  }
  let cursor = rev ? target : departure;
  for (const e of rev ? [...path].reverse() : path) {
    const prep = prepare(e, path.indexOf(e));
    let start = rev ? cursor - e.min : cursor + prep;
    if (e.times) {
      const grid = rev
        ? [...e.times.map((t) => t - 1440), ...e.times]
        : [...e.times, ...e.times.map((t) => t + 1440)];
      const valid = chosenBus(e) ? grid.filter((t) => t === buses[e.key]) : grid;
      start = rev ? valid.findLast((t) => t <= start) : valid.find((t) => t >= start);
    }
    if (start == null || start < -1440 + prep) return;
    const end = start + e.min;
    if (e.relation && coveredFare(changeDate(start))) e.cost = 0;
    legs[rev ? "unshift" : "push"]({ ...e, start, end, prep });
    cursor = rev ? start - prep : end;
  }
  const start = rev ? cursor : departure,
    end = legs.at(-1).end,
    duration = end - start;
  if (
    duration > 1080 ||
    (!rev && legs[0].start >= 1440) ||
    (rev && end < 0) ||
    legs.some((e, i) => e.start - (i ? legs[i - 1].end : start) > 240)
  )
    return;
  if (
    state.safe &&
    (Math.floor(start / 1440) !== Math.floor(end / 1440) ||
      inDay(clock(start)) < 300 ||
      inDay(clock(end)) >= 1320)
  )
    return;
  const modes = [...new Set(legs.map((e) => e.mode).filter((m) => m !== "Walk"))],
    cost = legs.reduce((n, e) => n + e.cost, 0),
    walk = legs.reduce((n, e) => n + e.walk, 0);
  const coach = legs.find((e) => e.mode === "Coach"),
    provider = coach?.name || legs[0].name;
  const family = path.map((e) => e.key).join("-"),
    id = family + "x" + state.people + "@" + legs.map((e) => e.start).join("-");
  const transfers = Math.max(0, legs.filter((e) => e.mode !== "Walk").length - 1);

  const { avg, score } = scoreJourney({ cost, duration, walk, transfers, family }, state.reviews, state.pref);
  return {
    id,
    family,
    title: legs.map((e) => e.name).join(" → "),
    legs,
    modes,
    start,
    end,
    duration,
    cost,
    walk,
    transfers,
    score,
    provider,
    coach,
    avg,
    km: legs.reduce((n, e) => n + e.km, 0),
    source: coach
      ? provider === "FUTA"
        ? "futa"
        : "kumho"
      : legs.some((e) => e.name === "Bus 20")
        ? "bus20"
        : "grab2026",
    basis: "scenario",
    caveat: "Schedules and seats are simulated. Fares are estimates.",
  };
}
function allRoutes() {
  if (!state.time || !state.tripDate || !state.a || !state.b) return [];
  const graph = paths();
  const key = JSON.stringify([
    state.time,
    state.tripDate,
    state.quotes,
    state.buses,
    state.timeMode,
    state.slot,
    state.people,
    state.safe,
    state.maxWalk,
    state.sort,
    state.deadline,
    state.dayOffset,
    state.pref,
    state.reviews,
  ]);
  if (routeCache.plan?.graph !== graph || routeCache.plan.key !== key)
    routeCache.plan = { graph, key, value: calculateRoutes() };
  return routeCache.plan.value;
}
function calculateRoutes() {
  return paths()
    .filter((p) => p.every((e) => e.mode === "Walk" || state.allowedModes.includes(e.mode)))
    .map((path) => plan(path))
    .filter(withinLimits)
    .sort((a, b) => compareJourneys(a, b, state));
}
function filterRoutes() {
  return allRoutes().filter(
    (r) =>
      state.filter === "All" || r.modes.includes(state.filter) || r.legs.some((e) => e.name === state.filter),
  );
}

export { filterRoutes, plan, allRoutes, withinLimits };
