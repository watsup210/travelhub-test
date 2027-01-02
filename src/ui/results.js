import { busCards } from "./national.js";
import { state } from "../core/state.js";
import { readyPair } from "./search.js";
import { btn, modeIcon } from "./common.js";
import { earliestLateArrival, filterRoutes, plan, allRoutes, withinLimits } from "../core/planner.js";
import { summary } from "./pages.js";
import { esc, money, fmt, clockDay, dur, inDay, clock, $ } from "../core/format.js";
import { prefix } from "../trips/history.js";
import { busSelectionNotice } from "../trips/bus.js";
import { providerTools, service, personalScores } from "./providers.js";
import { paths } from "../core/routing.js";
import { renderPage, wire, activeRoute } from "./navigation.js";
function shortlist(rows) {
  if (!rows.length) return [];
  const best = (fn) => rows.reduce((a, b) => (fn(b) < fn(a) ? b : a));
  const top = new Set([
    rows[0],
    best((r) => r.cost),
    best((r) => (state.timeMode === "depart" ? r.end : -r.start)),
  ]);
  for (const r of rows) {
    if (top.size === 3) break;
    if (![...top].some((x) => x.title === r.title)) top.add(r);
  }
  return rows.filter((r) => top.has(r));
}
function pageResults(compare = false) {
  if (!readyPair())
    return (
      '<h1>Routes</h1><p class="hint">Choose your starting point and destination first.</p>' +
      btn("Plan a journey", "editAB", "full")
    );
  const full = filterRoutes(),
    top = shortlist(full);
  const routes = state.expand ? full : top;
  const lowest = Math.min(...full.map((r) => r.cost));
  const fastest = Math.min(...full.map((r) => (state.timeMode === "depart" ? r.end : -r.start)));
  const note = {
    Balanced: "Ranked by your fare, time and transfer preferences.",
    Cheapest: "Lowest group fare first.",
    Fastest:
      state.timeMode === "depart"
        ? "Earliest arrival first."
        : "Latest departure that meets your arrival time.",
  }[state.sort];
  const guide = compare ? "" : busCards(full.some((r) => r.legs.every((l) => l.relation)));
  const onlyGuide = guide && !full.length;
  const head =
    (onlyGuide ? "" : '<div class="section-kicker">Estimated fares and travel times</div>') +
    '<div class="titlepair"><h1>' +
    (compare ? "Compare" : "Pick a route") +
    "</h1>" +
    btn("Edit", "editAB", "ghost small") +
    "</div>" +
    summary() +
    (state.notice
      ? '<div class="notice">' +
        esc(state.notice) +
        (prefix
          ? "<br>Remaining journey only · " +
            money(prefix.legs.reduce((n, e) => n + e.cost, 0)) +
            " paid so far."
          : "") +
        "</div>"
      : "") +
    (onlyGuide
      ? ""
      : '<div class="tabs">' +
        ["Balanced", "Cheapest", "Fastest"]
          .map(
            (s) =>
              '<button data-sort="' +
              s +
              '" class="' +
              (state.sort === s ? "on" : "") +
              '">' +
              s +
              "</button>",
          )
          .join("") +
        "</div>" +
        '<p class="hint">' +
        note +
        (state.people > 1 ? " Fares cover the entire group." : "") +
        "</p>") +
    '<div class="tools"><select class="pinput" aria-label="Filter by mode" id="modeFilter">' +
    [
      "All",
      "Ride",
      "Bus",
      "Coach",
      ...["Bus 04", "Bus 20", "Bus 65", "Bus 152"].filter(
        (name) => state.filter === name || allRoutes().some((r) => r.legs.some((e) => e.name === name)),
      ),
    ]
      .map((s) => '<option value="' + s + '">' + (s === "All" ? "All modes" : s) + "</option>")
      .join("") +
    "</select>" +
    (compare
      ? btn("Back to results", "backResults", "ghost small")
      : full.length > 1
        ? btn("Compare", "toCompare", "ghost small")
        : "") +
    "</div>" +
    guide +
    busSelectionNotice() +
    slots() +
    providerTools(full) +
    choiceReasons(full);
  if (!full.length) return guide ? head : head + empty(true);
  const first = routes[0];
  const signed = (n, unit) => (n > 0 ? "+" : "") + fmt(n) + " " + unit;
  const cards = routes
    .map((r, i) => {
      const flags = [
        !i ? "Recommended" : "",
        r.cost === lowest ? "Cheapest" : "",
        (state.timeMode === "depart" ? r.end : -r.start) === fastest ? "Fastest" : "",
      ].filter(Boolean);
      const modes = r.legs
        .map((e) => "<span>" + modeIcon(e.mode) + esc(service(e)) + "</span>")
        .join("<i>›</i>");
      const delta = compare
        ? '<div class="delta">' +
          (i
            ? signed(r.cost - first.cost, "₫") +
              " · " +
              signed(r.duration - first.duration, "min") +
              " · " +
              signed(r.walk - first.walk, "m")
            : "Comparison baseline") +
          "</div>"
        : "";
      return (
        '<button class="choice ' +
        (!i ? "best" : "") +
        '" data-route="' +
        esc(r.id) +
        '">' +
        (flags.length ? '<div class="pick-label">' + flags.join(" · ") + "</div>" : "") +
        '<div class="prow"><strong>' +
        clockDay(r.start) +
        " → " +
        clockDay(r.end) +
        "</strong><b>" +
        money(r.cost) +
        '</b></div><div class="journey-modes">' +
        modes +
        "</div><small>" +
        dur(r.duration) +
        " · " +
        r.transfers +
        (r.transfers === 1 ? " transfer · " : " transfers · ") +
        r.walk +
        " m walking</small>" +
        r.legs
          .slice(1)
          .map((leg, k) =>
            leg.mode === "Bus" && r.legs[k].mode === "Bus"
              ? '<div class="transfer-label">Change at ' +
                esc(leg.from) +
                " · " +
                (leg.start - r.legs[k].end) +
                " min</div>"
              : "",
          )
          .join("") +
        (r.legs[0].road
          ? '<div class="road-note">' +
            r.km.toFixed(1) +
            " km · OSRM · " +
            esc(r.legs[0].road.date) +
            " · No live traffic</div>"
          : '<div class="road-note">' +
            r.km.toFixed(1) +
            (r.legs.every((e) => e.relation)
              ? " km · Mapped stops · Simulated times"
              : " km · Local estimates") +
            "</div>") +
        (state.people > 1 ? "<div>≈ " + money(r.cost / state.people) + " / person</div>" : "") +
        personalScores(r) +
        delta +
        "</button>"
      );
    })
    .join("");
  const other =
    full.length > top.length
      ? btn(state.expand ? "Show less" : "Show all " + full.length + " options", "moreRoutes", "ghost full")
      : "";
  return (
    head +
    (compare
      ? '<p class="hint">Differences from the first option in fare, time and walking distance.</p>'
      : "") +
    (state.expand ? other : "") +
    cards +
    (state.expand ? "" : other)
  );
}
function empty(withEdit = false) {
  const p = paths(),
    m = p.filter((path) => path.every((e) => e.mode === "Walk" || state.allowedModes.includes(e.mode)));
  const candidates = m.map((path) => plan(path));
  const possible = candidates.filter(
    (r) => r && (!state.deadline || r.end + 1440 * (state.dayOffset || 0) <= inDay(state.deadline)),
  );
  const other = allRoutes().length;
  const missed = !other && earliestLateArrival(candidates, state);
  const reason = missed
    ? "Earliest estimated arrival: " +
      clockDay(missed.end) +
      ". Late by " +
      missed.late +
      " min. Try leaving earlier or edit the arrival limit."
    : !p.length
      ? "No matching route between these places."
      : !m.length
        ? "The selected modes do not connect these locations."
        : !possible.length
          ? "No departure fits your time, group size and preferences. Try a different time or change your filters."
          : other
            ? "Your filter hides other available options."
            : "No route fits your walking limit.";
  return (
    '<div role="status" class="pcard"><h2>No matching route</h2><p>' +
    reason +
    "</p>" +
    (!withEdit ? btn("Edit journey", "editAB", "full") : "") +
    (other
      ? btn("Show all modes", "unfilter", "full")
      : p.length
        ? btn("Reset filters", "resetLimits", "ghost full")
        : btn("Change places", "changePlaces", "full") +
          (!state.deadline && !prefix ? '<button id="browse">Where can I go?</button>' : "")) +
    "</div>"
  );
}
function navIcon(name) {
  const paths = {
    home: "M3 10L12 3 21 10V21H15V14H9V21H3Z",
    search: "M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21",
    results: "M4 7H20L16 3M20 17H4L8 21",
    saved: "M6 3H18V21L12 17L6 21Z",
    prefs:
      "M3 7H7M11 7H21M3 17H13M17 17H21M11 7A2 2 0 1 1 7 7A2 2 0 1 1 11 7M17 17A2 2 0 1 1 13 17A2 2 0 1 1 17 17",
  };
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
function timeline(r) {
  const i = state.page === "live" ? Math.min(state.step, r.legs.length) : 0,
    n = r.legs.length;
  return (
    '<div class="diagram"><svg viewBox="0 0 320 95"><path d="M16 54H304" stroke="#bed1ef" stroke-width="5"/><path d="M16 54H' +
    (16 + (i * 288) / n) +
    '" stroke="#216be6" stroke-width="5"/>' +
    Array.from({ length: n + 1 }, (_, k) => {
      const x = 16 + (k * 288) / n,
        e = r.legs[k];
      return (
        '<circle cx="' +
        x +
        '" cy="54" r="' +
        (k === i ? 9 : 5) +
        '" fill="' +
        (k <= i ? "#1769eb" : "#8299bf") +
        '"/><text x="' +
        x +
        '" y="83">' +
        clock(e ? e.start : r.end) +
        "</text>" +
        (e
          ? '<text x="' +
            (x + 144 / n) +
            '" y="30">' +
            { Bus: "Bus", Ride: "Ride", Coach: "Coach", Walk: "Walk" }[e.mode] +
            "</text>"
          : "")
      );
    }).join("") +
    "</svg><small>Schematic · " +
    r.legs
      .map((e) => e.from)
      .concat(r.legs.at(-1).to)
      .map(esc)
      .join(" → ") +
    "</small></div>"
  );
}
function settings() {
  return (
    '<label>Passengers<select class="pinput" id="people">' +
    [1, 2, 3, 4]
      .map((n) => "<option " + (n === state.people ? "selected" : "") + ">" + n + "</option>")
      .join("") +
    '</select></label><label><input type="checkbox" id="safe" ' +
    (state.safe ? "checked" : "") +
    '> Avoid motorbikes and night travel (22–05)</label><p class="hint">One passenger per bike, three per car. Four people use two cars.</p>'
  );
}
// Reuse the planner for the slot picker so that the feeder leg, transfer
// time, group settings and walking limit also apply to the coach choice.
function slots() {
  if (!state.allowedModes.includes("Coach")) return "";
  const available = new Map();
  for (const path of paths()) {
    const c = path.find((e) => e.mode === "Coach");
    if (!c || !path.every((e) => e.mode === "Walk" || state.allowedModes.includes(e.mode))) continue;
    if (state.filter !== "All" && !path.some((e) => e.mode === state.filter || e.name === state.filter))
      continue;
    for (const time of c.times) {
      const tag = c.name + " · " + clock(time);
      if (available.has(tag)) continue;
      const option = plan(path, tag);
      if (option && withinLimits(option)) available.set(tag, option.coach.start);
    }
  }
  if (!available.size && !state.slot) return "";
  const sorted = Array.from(available).sort((a, b) => a[1] - b[1]);
  return (
    '<label class="slot-label" for="slot">Coach departure</label><select class="pinput" id="slot"><option value="">Automatic</option>' +
    sorted
      .map(
        ([name, minute]) =>
          '<option value="' +
          esc(name) +
          '" ' +
          (state.slot === name ? "selected" : "") +
          ">" +
          esc(name) +
          (minute < 0 ? " previous day" : minute >= 1440 ? " next day" : "") +
          "</option>",
      )
      .join("") +
    (state.slot && !available.has(state.slot)
      ? '<option selected value="' + esc(state.slot) + '">' + esc(state.slot) + " · unavailable</option>"
      : "") +
    "</select>"
  );
}

function enhance() {
  for (const k of ["people", "safe", "slot"])
    if ($(k))
      $(k).onchange = () => {
        let scroll = $("view").scrollTop;
        const details = $("options")?.open;
        state.expand = false;
        state[k] = k === "people" ? +$(k).value : k === "safe" ? $(k).checked : $(k).value;
        state.selected = null;
        state.seat = null;
        renderPage();
        if (details && $("options")) $("options").open = true;
        if (k !== "slot") $("view").scrollTop = scroll;
      };
  wire("moreRoutes", () => {
    state.expand = !state.expand;
    renderPage();
  });
  wire("delay", () => {
    const e = activeRoute().legs[state.step];
    state.delay = 15;
    $("missed").click();
  });
}

function choiceReasons(rows) {
  if (!rows.length) return "";
  const x = rows[0],
    low = rows.reduce((a, b) => (a.cost < b.cost ? a : b)),
    early = rows.reduce((a, b) => (a.end < b.end ? a : b));
  const diff = x.cost - low.cost,
    minutes = x.end - early.end;
  return (
    '<div class="reason">' +
    (diff ? "Above lowest fare · " + money(diff) : "Lowest group fare") +
    " <span>·</span> " +
    (state.timeMode === "arrive"
      ? "Arrive by " + esc(state.time)
      : minutes
        ? minutes + " min after earliest arrival"
        : "Earliest arrival") +
    (state.deadline ? " · Arrive by " + esc(state.deadline) : "") +
    "</div>"
  );
}
function tripBreakdown(r) {
  const wait = r.duration - r.legs.reduce((s, l) => s + l.min, 0);
  const lines = r.legs
    .map(
      (l, i) =>
        "<li><span>" +
        esc(service(l)) +
        (l.quoted ? " · Your quote" : "") +
        "</span><b>" +
        money(l.cost) +
        "</b></li>",
    )
    .join("");
  return (
    '<details class="more trip-cost"><summary>Trip breakdown · ' +
    money(r.cost) +
    "</summary><ul>" +
    lines +
    '</ul><div class="split"><b>Group total</b><b>' +
    money(r.cost) +
    '</b></div><p class="hint">Time in transit · ' +
    dur(r.duration - wait) +
    "<br>Waiting and access · " +
    dur(wait) +
    "</p></details>"
  );
}

function pageCompare() {
  return pageResults(true);
}

export { empty, timeline, navIcon, tripBreakdown, settings, pageResults, pageCompare, enhance };
