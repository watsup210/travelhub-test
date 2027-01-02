import { read, write } from "../core/storage.js";
import { state, changeDate, persist } from "../core/state.js";
import { activeRoute, go, wire, renderPage } from "../ui/navigation.js";
import { toast } from "../ui/common.js";
import { esc, $, inDay, clock, money, dur } from "../core/format.js";
import { roadStops, pin } from "../core/catalog.js";
import { selectedSeat } from "./coach.js";
import { service, reviewOperator, eligible } from "../ui/providers.js";
import { bookedLeg } from "./receipts.js";
import { findPlace } from "../core/search.js";
const logKey = "th-finished-en";
let completed = read(logKey, []),
  prefix = null,
  run = null,
  stored = true;
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
const progressKey = "th-plus-in-progress-v2";
let pending = read(progressKey, null),
  memoryOnly = false;
if (
  pending &&
  (!pending.plan ||
    !pending.run ||
    !Number.isInteger(pending.step) ||
    completed.some((t) => t.id === pending.run.id))
)
  pending = null;
function planState() {
  const {
    a,
    b,
    aPlace,
    bPlace,
    time,
    timeMode,
    tripDate,
    people,
    maxWalk,
    safe,
    allowedModes,
    sort,
    slot,
    dayOffset,
    deadline,
  } = state;
  return {
    road: state.road,
    buses: { ...state.buses },
    quotes: { ...state.quotes },
    rideDefault: state.rideDefault,
    brands: { ...state.brands },
    a,
    b,
    aPlace,
    bPlace,
    time,
    timeMode,
    tripDate,
    people,
    maxWalk,
    safe,
    allowedModes: [...allowedModes],
    sort,
    slot,
    dayOffset,
    deadline,
  };
}
function resetTrip() {
  state.brands = {};
  state.buses = {};
  state.quotes = {};
  prefix = run = null;
  Object.assign(state, {
    road: null,
    filter: "All",
    review: 0,
    step: 0,
    expand: false,
    slot: "",
    seat: null,
    notice: "",
    selected: null,
    deadline: null,
    dayOffset: 0,
    searchMsg: "",
    delay: 0,
  });
}
function checkpoint() {
  const r = activeRoute();
  if (!run || !r || state.step >= r.legs.length) return;
  pending = { plan: planState(), step: state.step, run, stop: r.legs[state.step].to };
  memoryOnly = !write(progressKey, pending);
}
function clearPending() {
  pending = null;
  try {
    localStorage.removeItem(progressKey);
  } catch {}
}
function sameTrip(r) {
  return !!(
    pending &&
    r &&
    pending.run.route === r.id &&
    pending.plan.a === state.a &&
    pending.plan.b === state.b &&
    pending.plan.tripDate === state.tripDate &&
    pending.plan.time === state.time &&
    pending.plan.timeMode === state.timeMode
  );
}
function continuePlan() {
  if (!pending) return;
  resetTrip();
  Object.assign(state, pending.plan, { selected: pending.run.route, step: pending.step });
  const r = activeRoute();
  if (!r || !r.legs[state.step]) {
    clearPending();
    state.selected = null;
    toast("Trip changed. Choose another route.");
    go("results");
    return;
  }
  run = pending.run;
  go("live");
}
function progressBanner() {
  if (!pending) return "";
  return (
    '<section class="resume"><button id="resumeTrip"><span>Resume journey · ' +
    (pending.step + 1) +
    "</span><strong>" +
    esc(pending.stop) +
    "</strong><small>" +
    esc(pending.run.a) +
    " → " +
    esc(pending.plan.b) +
    '</small></button><button id="endTrip" aria-label="End journey">×</button></section>'
  );
}
function progressEvents() {
  wire("resumeTrip", continuePlan);
  wire("endTrip", () => {
    if (!$("endTrip").dataset.ask) {
      $("endTrip").dataset.ask = "yes";
      $("endTrip").textContent = "End trip?";
      return;
    }
    clearPending();
    run = prefix = null;
    state.step = 0;
    renderPage();
  });
  wire("previousStep", () => {
    if (state.step > 0) {
      run.boarded = null;
      run.stopIndex = 0;
      state.step--;
      checkpoint();
      renderPage();
    }
  });
  wire("changePlaces", () => go("search"));
  wire("unfilter", () => {
    state.filter = "All";
    state.expand = false;
    go("results");
  });
}
function startOrResume() {
  const r = activeRoute();
  if (!r) return;
  if (sameTrip(r)) return continuePlan();
  if (pending && !prefix && !$("startTrip").dataset.ask) {
    $("startTrip").dataset.ask = "yes";
    $("startTrip").textContent = "Replace current journey?";
    toast("Tap again to replace your unfinished journey.");
    return;
  }
  state.selected = r.id;
  startLog(r);
  state.review = 0;
  state.step = 0;
  state.missed = false;
  checkpoint();
  go("live");
}
function nextLeg() {
  const r = activeRoute();
  if (!r || state.step >= r.legs.length) return;
  if (!run || run.route !== r.id) startLog(r);
  run.boarded = null;
  run.stopIndex = 0;
  state.step++;
  if (state.step === r.legs.length) {
    finishLog(r);
    clearPending();
  } else checkpoint();
  renderPage();
}
function reopenRecent(r) {
  resetTrip();
  Object.assign(state, {
    road: r.road || null,
    rideDefault: r.rideDefault || "Grab",
    brands: { ...r.brands },
    a: r.a,
    b: r.b,
    aPlace: roadStops.get(r.a) || r.aPlace || pin(r.a) || null,
    bPlace: roadStops.get(r.b) || r.bPlace || pin(r.b) || null,
    timeMode: r.mode || "depart",
    deadline: r.deadline || null,
    dayOffset: r.dayOffset || 0,
    time: r.time || "08:30",
    tripDate: r.tripDate >= today() ? r.tripDate : today(),
    people: r.people || 1,
    allowedModes: r.allowedModes || ["Ride", "Bus", "Coach"],
    maxWalk: r.maxWalk ?? 900,
    safe: r.safe || false,
    sort: r.sort || "Balanced",
  });
  go("results");
}
function reopenSaved(r) {
  resetTrip();
  state.buses = { ...r.buses };
  state.quotes = { ...r.quotes };
  Object.assign(state, {
    road: r.road || null,
    rideDefault: r.rideDefault || "Grab",
    brands: { ...r.brands },
    a: r.a,
    b: r.b,
    time: r.time,
    timeMode: r.mode,
    selected: r.route,
    tripDate: r.tripDate || today(),
    allowedModes: r.allowedModes || ["Ride", "Bus", "Coach"],
    aPlace: roadStops.get(r.a) || r.aPlace || null,
    bPlace: roadStops.get(r.b) || r.bPlace || null,
    people: r.people || 1,
    safe: r.safe,
    slot: r.slot || "",
    maxWalk: r.maxWalk ?? 900,
    deadline: r.deadline,
    dayOffset: r.dayOffset || 0,
    sort: r.sort || "Balanced",
  });
  const route = activeRoute();
  if (!route || state.tripDate < today()) {
    state.selected = null;
    state.slot = "";
    state.tripDate = state.tripDate < today() ? today() : state.tripDate;
    state.buses = {};
    state.quotes = {};
    state.notice = "The saved time or route has changed. Check the new options.";
    go("results");
    return;
  }
  state.seat = selectedSeat(route)?.seat || null;
  go("detail");
}

function storeTrips() {
  try {
    localStorage.setItem(logKey, JSON.stringify(completed));
    stored = true;
  } catch {
    stored = false;
  }
}
function startLog(r) {
  const base = prefix || {
    a: state.a,
    aPlace: state.aPlace,
    bPlace: state.bPlace,
    date: changeDate(r.start),
    start: inDay(clock(r.start)),
    legs: [],
    brands: { ...state.brands },
    rideDefault: state.rideDefault,
    allowedModes: [...state.allowedModes],
    safe: state.safe,
    maxWalk: state.maxWalk,
  };
  run = {
    ...base,
    boarded: null,
    id: Date.now(),
    people: state.people,
    b: state.b,
    sort: state.sort,
    route: r.id,
  };
  prefix = null;
}
function snapshot(r, n) {
  const prior = run?.legs || [];
  const legs = prior.concat(
    r.legs.slice(0, n).map((e) => ({
      name: service(e),
      operator: reviewOperator(e),
      mode: e.mode,
      walk: e.walk,
      from: e.from,
      to: e.to,
      date: changeDate(e.start),
      time: clock(e.start),
      end: clock(e.end),
      cost: e.cost,
      demoConfirmed: !!(eligible(e) && bookedLeg(e)),
      seat: e.mode === "Coach" ? selectedSeat(r)?.seat : null,
    })),
  );
  return { ...run, boarded: null, legs };
}
function finishLog(r) {
  if (!run || run.route !== r.id) startLog(r);
  if (completed.some((x) => x.id === run.id)) return;
  const trip = snapshot(r, r.legs.length);
  trip.arrival = changeDate(r.end) + " · " + clock(r.end);
  trip.minutes =
    Math.round((Date.parse(state.tripDate) - Date.parse(trip.date)) / 86400000) * 1440 + r.end - trip.start;
  trip.total = trip.legs.reduce((n, e) => n + e.cost, 0);
  completed.unshift(trip);
  storeTrips();
}
function archive() {
  const en = state.en;
  return (
    "<h2>" +
    (en ? "Completed trips" : "Completed trips") +
    "</h2>" +
    (completed.length
      ? completed
          .map(
            (x, i) =>
              `<div class="pcard"><strong>${esc(x.a)} → ${esc(x.b)}</strong><p class="hint">${esc(x.date)} · ${clock(x.start)} · ${x.people} ${en ? "pax" : "passengers"}${x.rating ? " · " + x.rating + " ★" : ""}</p><b>${money(x.total)} · ${dur(x.minutes)}</b><details style="margin:12px 0"><summary>${en ? "Trip details" : "Trip details"}</summary>${x.legs.map((e) => `<p>${esc(e.date)} · ${esc(e.time)}<br>${esc(e.from)} → ${esc(e.to)}<br>${esc(e.name)} · ${money(e.cost)} ${e.seat ? " · " + (en ? "Seat " : "Seat ") + esc(e.seat) : ""}${e.demoConfirmed ? " · Demo confirmed" : ""}</p>`).join("")}<small>${en ? "Arrival" : "Arrival"} · ${esc(x.arrival)}</small></details><div class="split"><button class="pbutton small" data-repeat="${i}">${en ? "Plan again" : "Plan again"}</button><button class="pbutton ghost small" data-remove="${i}">${en ? "Delete" : "Delete"}</button></div></div>`,
          )
          .join("")
      : '<p class="hint">' + (en ? "No trips yet" : "Completed trips appear here automatically.") + "</p>")
  );
}
function historyEvents(root) {
  root.querySelectorAll("[data-repeat]").forEach(
    (el) =>
      (el.onclick = () => {
        const x = completed[el.dataset.repeat];
        resetTrip();
        Object.assign(state, {
          brands: { ...x.brands },
          rideDefault: x.rideDefault || "Grab",
          a: x.a,
          b: x.b,
          aPlace: roadStops.get(x.a) || x.aPlace || findPlace(x.a),
          bPlace: roadStops.get(x.b) || x.bPlace || findPlace(x.b),
          people: x.people,
          safe: x.safe,
          maxWalk: x.maxWalk,
          allowedModes: [...x.allowedModes],
          timeMode: "depart",
          time: clock(x.start),
          tripDate: new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }),
          sort: x.sort,
          step: 0,
          selected: null,
          seat: null,
          filter: "All",
          review: 0,
          searchMsg: "",
        });
        go("search");
      }),
  );
  root.querySelectorAll("[data-remove]").forEach(
    (el) =>
      (el.onclick = () => {
        if (!el.dataset.confirm) {
          el.dataset.confirm = "1";
          el.textContent = state.en ? "Confirm" : "Confirm deletion";
          return;
        }
        const removed = completed.splice(+el.dataset.remove, 1)[0];
        state.reviews = state.reviews.filter((x) => x.tripId !== removed.id);
        persist();
        storeTrips();
        renderPage();
      }),
  );
}

// Keep completed legs exactly once while searching for a replacement.
function retainProgress(completedLegs) {
  prefix = completedLegs;
  run = null;
}
export {
  prefix,
  sameTrip,
  completed,
  run,
  today,
  reopenSaved,
  planState,
  snapshot,
  retainProgress,
  memoryOnly,
  stored,
  finishLog,
  clearPending,
  progressBanner,
  archive,
  checkpoint,
  resetTrip,
  pending,
  continuePlan,
  historyEvents,
  progressEvents,
  reopenRecent,
  startOrResume,
  nextLeg,
  startLog,
  storeTrips,
};
