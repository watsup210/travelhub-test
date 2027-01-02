import { stopsFor } from "../core/transit.js";
import { stopGuide, transferGuide } from "../ui/transit.js";
import { $, clockDay, esc, clock, dur, money } from "../core/format.js";
import { activeRoute, wire, go, renderPage } from "../ui/navigation.js";
import { state, changeDate } from "../core/state.js";
import { btn } from "../ui/common.js";
import { lookup, resolveExact, findPlace, normalizedPlace } from "../core/search.js";
import { canon } from "../core/catalog.js";
import { distanceKm } from "../core/routing.js";
import {
  snapshot,
  retainProgress,
  run,
  completed,
  memoryOnly,
  stored,
  finishLog,
  clearPending,
} from "./history.js";
import { selectedSeat } from "./coach.js";
import { service, providerReviews } from "../ui/providers.js";
import { empty, timeline } from "../ui/results.js";
import { busReference } from "../ui/sources.js";
import { busButton, boardingAction } from "./bus.js";
import { bookingButton } from "../ui/booking.js";
// A clock for rehearsal. It never calls nextLeg or attributes a position to GPS.
let ticker = null;
function guideClock(r, e) {
  return (
    '<section class="rehearse"><div class="clock-head"><b>Practice clock</b><span id="simNow"></span></div>' +
    '<div id="simStatus" role="status"></div><progress id="stageProgress" max="' +
    e.min +
    '" value="0"></progress>' +
    '<div class="sim-actions"><button id="playClock">Play ×60</button><button id="nearStop">Preview reminder</button></div></section>'
  );
}
function bindClock() {
  clearInterval(ticker);
  ticker = null;
  if (!$("playClock")) return;
  const r = activeRoute(),
    e = r.legs[state.step],
    start = e.start,
    total = e.min,
    button = $("playClock");
  let sec = 0,
    playing = false,
    since;
  function paint() {
    const elapsed = Math.min(total, Math.floor(sec)),
      remaining = total - elapsed;
    $("simNow").textContent = clockDay(start + elapsed);
    $("stageProgress").value = elapsed;
    $("simStatus").textContent =
      (remaining > 5 ? "Next stop" : remaining ? "Almost there" : "Confirm arrival below") +
      " · " +
      e.to +
      " · " +
      remaining +
      " min";
    $("simStatus").classList.toggle("soon", remaining <= 5);
    button.textContent = playing ? "Pause" : remaining ? "Play ×60" : "Replay";
  }
  function pause() {
    playing = false;
    clearInterval(ticker);
    ticker = null;
    paint();
  }
  button.onclick = () => {
    if (playing) {
      pause();
      return;
    }
    if (sec >= total) sec = 0;
    since = Date.now() - sec * 1000;
    playing = true;
    paint();
    ticker = setInterval(() => {
      if (!button.isConnected) {
        clearInterval(ticker);
        return;
      }
      sec = Math.min(total, (Date.now() - since) / 1000);
      if (
        sec >= total ||
        document.hidden ||
        $("bookingDialog") ||
        !$("playOverlay").classList.contains("open")
      )
        pause();
      else paint();
    }, 300);
  };
  $("nearStop").onclick = () => {
    sec = Math.max(0, total - Math.min(5, Math.ceil(total / 2)));
    pause();
  };
  paint();
}
function rerouteUI(r, e) {
  return (
    '<details class="more" id="reroute"><summary>Off route or delayed?</summary>' +
    '<p class="hint">Start again from your current stop. Completed legs stay in the trip. Report time since the last confirmed stop, including any detour.</p>' +
    '<label>Current stop<input class="pinput" id="actualStop" autocomplete="off" value="' +
    esc(e.from) +
    '"></label>' +
    '<div id="actualMatches"></div><div class="split"><label>Extra minutes<input class="pinput" id="extraTime" type="number" min="0" max="1440" value="15"></label>' +
    '<label>Extra cost (VND)<input class="pinput" id="extraFare" type="number" min="0" max="999999999" value="0"></label></div>' +
    '<p id="detourError" role="alert"></p>' +
    btn("Find a new route", "newRoute", "full ghost") +
    "</details>"
  );
}
function bindDetour() {
  const f = $("actualStop");
  if (!f) return;
  let selected = null;
  f.oninput = () => {
    selected = null;
    const list = $("actualMatches");
    list.replaceChildren();
    if (!f.value.trim()) return;
    lookup(f.value)
      .slice(0, 4)
      .forEach((p) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = p.name;
        b.onclick = () => {
          f.value = p.name;
          selected = p;
          list.replaceChildren();
        };
        list.append(b);
      });
  };
  wire("newRoute", () => {
    const r = activeRoute(),
      e = r.legs[state.step],
      err = $("detourError");
    const p =
      selected || resolveExact(f.value.trim()) || (e.from === f.value.trim() ? findPlace(e.from) : null);
    const mins = $("extraTime").valueAsNumber,
      fare = $("extraFare").valueAsNumber;
    if (!p || p.name === state.b || canon(p.name) === canon(state.b) || distanceKm(p.name, state.b) < 0.001) {
      err.textContent = "Choose a stop other than the destination.";
      return;
    }
    if (
      !Number.isInteger(mins) ||
      mins < 0 ||
      mins > 1440 ||
      !Number.isInteger(fare) ||
      fare < 0 ||
      fare > 999999999 ||
      (p.name !== e.from && !mins)
    ) {
      err.textContent = "Check the detour time and cost.";
      return;
    }
    const base = state.step ? r.legs[state.step - 1].end : r.start,
      next = base + mins;
    const kept = snapshot(r, state.step);
    if (p.name !== e.from || fare || mins)
      kept.legs.push({
        name: "Reported detour",
        from: e.from,
        to: p.name,
        date: changeDate(base),
        time: clock(base),
        end: clock(next),
        cost: fare,
        walk: 0,
        mode: "Detour",
      });
    const left = state.maxWalk
      ? Math.max(0, state.maxWalk - r.legs.slice(0, state.step).reduce((n, l) => n + l.walk, 0)) || -1
      : 0;
    retainProgress(kept);
    Object.assign(state, {
      a: p.name,
      aPlace: normalizedPlace(p),
      tripDate: changeDate(next),
      deadline: state.timeMode === "arrive" ? state.time : state.deadline,
      dayOffset: (state.dayOffset || 0) + Math.floor(next / 1440),
      time: clock(next),
      timeMode: "depart",
      filter: "All",
      step: 0,
      selected: null,
      maxWalk: left,
      expand: false,
      slot: "",
      buses: {},
      quotes: {},
      seat: null,
      notice: "Replanning from " + p.name + ". Existing demos stay in Saved.",
    });
    go("results");
  });
}

function mappedInstructions(e, r) {
  const riding = run?.boarded === state.step;
  const stops = stopsFor(e);
  const before = stops.at(-2);
  return (
    '<div class="pcard"><div class="section-kicker">' +
    clockDay(e.start) +
    " → " +
    clockDay(e.end) +
    " · " +
    money(e.cost) +
    "</div>" +
    stopGuide(e, riding ? run.stopIndex || 0 : 0, riding) +
    (stops.length > 2
      ? '<p class="hint">Prepare to get off after <b>' + esc(before.name) + "</b>.</p>"
      : "") +
    "<b>Get off at " +
    esc(stops.at(-1).name) +
    "</b>" +
    (r.legs[state.step + 1] && r.legs[state.step + 1].mode !== "Bus"
      ? "<p>Next · " +
        esc(service(r.legs[state.step + 1])) +
        " · " +
        clockDay(r.legs[state.step + 1].start) +
        "</p>"
      : "") +
    "</div>"
  );
}
function instructions(e, r) {
  const next = r.legs[state.step + 1];
  const action = {
    Ride: "Meet your driver at",
    Walk: "Start walking from",
    Bus: "Board the bus at",
    Coach: "Board the coach at",
  }[e.mode];
  const gap = e.start - (state.step ? r.legs[state.step - 1].end : r.start);
  const advance =
    e.mode === "Coach"
      ? '<p class="earlier">Arrive by ' +
        clockDay(e.start - 15) +
        (selectedSeat(r) ? " · Seat " + esc(selectedSeat(r).seat) : "") +
        "</p>"
      : gap
        ? '<p class="earlier">Access and waiting ' +
          gap +
          " min" +
          (e.walk ? " · " + e.walk + " m walking" : "") +
          "</p>"
        : "";
  return (
    '<div class="pcard"><div class="section-kicker">' +
    clockDay(e.start) +
    " · " +
    esc(service(e)) +
    "</div>" +
    advance +
    "<p>" +
    (run?.boarded === state.step ? "On board from" : action) +
    " <b>" +
    esc(e.from) +
    "</b>.</p><h2>" +
    (e.mode === "Walk" ? "Walk to " : e.mode === "Ride" ? "Ride to " : "Get off at ") +
    esc(e.to) +
    '</h2><p class="hint">' +
    dur(e.min) +
    " · " +
    e.km.toFixed(1) +
    " km · " +
    money(e.cost) +
    "</p><b>Expected arrival · " +
    clockDay(e.end) +
    '</b></div><p class="hint">' +
    (next
      ? "Next · " +
        esc(service(next)) +
        " to " +
        esc(next.to) +
        " at " +
        clockDay(next.start) +
        " · " +
        (next.start - e.end) +
        " min to transfer"
      : "This is your destination.") +
    "</p>"
  );
}
function finishedSummary() {
  const x = completed.find((t) => t.id === run?.id);
  return x
    ? '<div class="pcard"><strong>' +
        esc(x.a) +
        " → " +
        esc(x.b) +
        "</strong><p>" +
        money(x.total) +
        " · " +
        dur(x.minutes) +
        "</p>" +
        esc(x.arrival) +
        "</div>"
    : "";
}
function pageLive() {
  const r = activeRoute();
  if (!r) return empty();
  const e = r.legs[state.step];
  return (
    timeline(r) +
    '<div class="section-kicker">DEMO · ' +
    Math.min(state.step + 1, r.legs.length) +
    " / " +
    r.legs.length +
    '</div><div class="progressbar" role="progressbar" aria-valuemin="0" aria-valuemax="' +
    r.legs.length +
    '" aria-valuenow="' +
    state.step +
    '"><div style="width:' +
    Math.round((100 * Math.min(state.step, r.legs.length)) / r.legs.length) +
    '%"></div></div>' +
    (e
      ? (memoryOnly ? '<p class="hint">Progress is available in this tab only.</p>' : "") +
        (e.relation ? "" : guideClock(r, e)) +
        (state.step > 0 && run?.boarded !== state.step ? transferGuide(r, state.step - 1) : "") +
        (e.relation ? mappedInstructions(e, r) : instructions(e, r)) +
        transferGuide(r, state.step) +
        busReference(e) +
        (e.mode === "Bus" ? busButton(e, state.step) : bookingButton(e, state.step)) +
        boardingAction(r, e) +
        btn(
          state.step === r.legs.length - 1 ? "I’ve arrived · Finish trip" : "I’m here · Next step",
          "nextStep",
          "full",
        ) +
        arrivingLate(e) +
        rerouteUI(r, e) +
        (state.step ? btn("Previous step", "previousStep", "ghost full") : "") +
        (e.times && run?.boarded !== state.step
          ? btn("Missed departure", "missed", "ghost full") +
            btn("I’m 15 minutes late", "delay", "ghost full")
          : "")
      : "<h1>Arrived</h1>" +
        finishedSummary() +
        '<p class="hint">' +
        (stored
          ? "Saved to trip history."
          : "Browser storage is unavailable. This trip is saved for this session only.") +
        "</p>" +
        btn("View trip history", "liveSaved", "ghost full") +
        '<h2>Rate journey</h2><div class="tabs">' +
        [1, 2, 3, 4, 5]
          .map(
            (i) =>
              '<button data-rate="' +
              i +
              '" class="' +
              (i <= state.review ? "on" : "") +
              '">' +
              i +
              "★</button>",
          )
          .join("") +
        "</div>" +
        providerReviews() +
        btn("Save rating", "submitReview", "full")) +
    btn("Details", "liveDetail", "ghost full")
  );
}

// Controls shared by the planner, guide and receipts. All times use Vietnam local time.
state.buses = {};
state.focusMode = "";

function arrivingLate(e) {
  if (!e.times) return "";
  return (
    '<details id="arrivalDelay" class="more"><summary>My vehicle is delayed</summary>' +
    '<label for="lateMins">Minutes behind schedule</label><input id="lateMins" class="pinput" type="number" min="1" max="240" step="1" value="15">' +
    '<p class="hint" role="status" id="laterStatus"></p>' +
    btn("Confirm late arrival", "acceptDelay", "ghost full") +
    "</details>"
  );
}
function bindLate() {
  if (!$("lateMins")) return;
  const r = activeRoute(),
    i = state.step,
    e = r.legs[i],
    n = r.legs[i + 1];
  function forecast() {
    const m = $("lateMins").valueAsNumber;
    const ok = Number.isInteger(m) && m >= 1 && m <= 240;
    $("acceptDelay").disabled = !ok;
    const msg = ok
      ? "Arrival · " +
        clockDay(e.end + m) +
        " · " +
        e.to +
        (n
          ? " · " +
            (e.end + m + n.prep > n.start
              ? "The next connection needs to change."
              : "The next connection still fits.") +
            " Confirm at this stop to replan the remaining trip."
          : " Confirm at your destination to finish.")
      : "Enter 1–240 minutes.";
    $("laterStatus").textContent = msg;
    return ok ? m : 0;
  }
  $("lateMins").oninput = forecast;
  forecast();
  wire("acceptDelay", () => {
    const delta = forecast();
    if (!delta || !run) return;
    const next = e.end + delta;
    const updated = { ...r, legs: r.legs.map((l, j) => (j === i ? { ...l, end: next } : l)), end: next };
    run.boarded = null;
    if (!n) {
      state.step++;
      finishLog(updated);
      clearPending();
      renderPage();
      return;
    }
    const left = state.maxWalk
      ? Math.max(0, state.maxWalk - r.legs.slice(0, i + 1).reduce((a, b) => a + b.walk, 0)) || -1
      : 0;
    retainProgress(snapshot(updated, i + 1));
    Object.assign(state, {
      a: e.to,
      aPlace: findPlace(e.to),
      tripDate: changeDate(next),
      deadline: state.timeMode === "arrive" ? state.time : state.deadline,
      dayOffset: (state.dayOffset || 0) + Math.floor(next / 1440),
      time: clock(next),
      timeMode: "depart",
      filter: "All",
      step: 0,
      selected: null,
      maxWalk: left,
      expand: false,
      slot: "",
      buses: {},
      quotes: {},
      seat: null,
      notice: "Replanning from " + e.to + ". Existing demos stay in Saved.",
    });
    go("results");
  });
}

export { bindLate, bindClock, bindDetour, pageLive };
