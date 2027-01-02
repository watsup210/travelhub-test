import { state } from "../core/state.js";
import { routeCache, distanceKm } from "../core/routing.js";
import { allRoutes } from "../core/planner.js";
import { $, inDay, esc, dur, money } from "../core/format.js";
import { isOnline, isChosen, resolveExact, setSelectedPlace } from "../core/search.js";
import { populateSuggest, showSearchError, cancelLookup } from "./suggestions.js";
import { today } from "../trips/history.js";
import { PLACES, indexKey, searchWords, nicknames } from "../core/catalog.js";
import { go, renderPage, wire } from "./navigation.js";
import { submitJourney } from "./search.js";
// Reuse all filters from the trip planner. Changes to destination and cache
// exist only within this synchronous batch, never across frames.
function inspectBatch(origin, items, found) {
  const { a, b, aPlace, bPlace, sort, filter, slot, buses, quotes, dayOffset, deadline } = state;
  const previousGraph = routeCache.graph,
    previousPlan = routeCache.plan;
  try {
    Object.assign(state, {
      a: origin.name,
      aPlace: origin,
      filter: "All",
      slot: "",
      buses: {},
      quotes: {},
      deadline: state.timeMode === "depart" ? state.windowEnd || null : null,
      dayOffset: 0,
    });
    for (const point of items) {
      if (point.name === state.a) continue;
      state.b = point.name;
      state.bPlace = point;
      if (distanceKm(state.a, state.b) < 0.001) continue;
      const rows = allRoutes();
      if (!rows.length) continue;
      const extract = (r) => r && { minutes: r.duration, fare: r.cost, title: r.title };
      found.push({
        point,
        All: extract(rows[0]),
        ride: extract(rows.find((r) => r.modes.includes("Ride"))),
        coach: extract(rows.find((r) => r.coach)),
        bus: extract(rows.find((r) => r.modes.includes("Bus"))),
      });
    }
  } finally {
    Object.assign(state, { a, b, aPlace, bPlace, sort, filter, slot, buses, quotes, dayOffset, deadline });
    routeCache.graph = previousGraph;
    routeCache.plan = previousPlan;
  }
}
let discoveryCache = null;
function showReachable() {
  const dialog = $("reachable");
  if (!dialog || dialog.open) return;
  const origin = isChosen("a", state.a) ? state.aPlace : resolveExact(state.a);
  if (isOnline(origin))
    return showSearchError("Select a directory stop to browse bus and coach connections.");
  if (!origin) {
    const field = $("fieldA");
    if (field) {
      field.focus();
      populateSuggest("fieldA", "a");
      showSearchError("Choose your starting point first.");
    }
    return;
  }
  if (!state.time || !state.tripDate || state.tripDate < today()) {
    showSearchError("Choose today or a future date.");
    return;
  }
  if (state.timeMode === "depart" && state.windowEnd && inDay(state.windowEnd) <= inDay(state.time))
    return showSearchError("Latest arrival must be after departure.");
  cancelLookup();
  const cacheKey = JSON.stringify([
    origin.name,
    origin.lat,
    origin.lon,
    state.tripDate,
    state.windowEnd,
    PLACES.length,
    state.time,
    state.timeMode,
    state.safe,
    state.allowedModes,
    state.people,
    state.maxWalk,
    state.sort,
    state.pref,
    state.reviews,
  ]);
  const found = discoveryCache?.key === cacheKey ? discoveryCache.items : [];
  let index = 0,
    limit = 12,
    kind = state.focusMode?.split(" ")[0].toLowerCase() || "All";
  const choices = $("reachableList"),
    status = $("reachableStatus");
  $("reachableOrigin").textContent =
    origin.name +
    " · " +
    (state.timeMode === "arrive" ? "Arrive by " : "Depart at ") +
    state.time +
    " · " +
    state.people +
    (state.people === 1 ? " passenger" : " passengers");
  function paint() {
    const query = indexKey(searchWords($("within").value)),
      alias = nicknames.get(query);
    const rows = found
      .filter(
        (x) =>
          (kind === "All" || x[kind]) &&
          (!query || alias === x.point.name || x.point.keys.some((k) => k.includes(query))),
      )
      .sort((a, b) => a[kind].minutes - b[kind].minutes || a[kind].fare - b[kind].fare);
    status.textContent = rows.length + " / " + found.length + " reachable destinations";
    choices.replaceChildren();
    if (!rows.length) {
      const msg = document.createElement("p");
      msg.className = "hint";
      msg.textContent = found.length
        ? "Try another name or mode."
        : "No matching route. Try changing the time, mode or walking limit.";
      choices.append(msg);
      return;
    }
    for (const x of rows.slice(0, limit)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "destination";
      btn.innerHTML =
        "<strong>" +
        esc(x.point.name) +
        "</strong><small>" +
        dur(x[kind].minutes) +
        " · " +
        money(x[kind].fare) +
        "</small>";
      btn.onclick = async () => {
        dialog.close();
        if (state.page !== "search") go("search");
        for (const [key, item] of [
          ["a", origin],
          ["b", x.point],
        ]) {
          setSelectedPlace(key, item);
          $(key === "a" ? "fieldA" : "fieldB").value = item.name;
        }
        state.focusMode = "";
        await submitJourney();
        if (state.page === "results" && kind !== "All") {
          state.filter = kind === "bus" ? "Bus" : kind === "ride" ? "Ride" : "Coach";
          renderPage();
        }
      };
      choices.append(btn);
    }
    if (rows.length > limit) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "pbutton ghost full";
      more.textContent = "Show more";
      more.onclick = () => {
        limit += 12;
        paint();
      };
      choices.append(more);
    }
  }
  $("within").value = "";
  $("within").disabled = true;
  choices.replaceChildren();
  $("within").oninput = () => {
    limit = 12;
    paint();
    choices.scrollTop = 0;
  };
  dialog.querySelectorAll("[data-kind]").forEach((el) => {
    el.classList.toggle("on", el.dataset.kind === kind);
    el.disabled = true;
    el.onclick = () => {
      kind = el.dataset.kind;
      limit = 12;
      dialog.querySelectorAll("[data-kind]").forEach((k) => k.classList.toggle("on", k === el));
      paint();
      choices.scrollTop = 0;
    };
  });
  status.textContent = "Checking available routes…";
  dialog.showModal();
  const job = Symbol();
  dialog.job = job;
  if (found.length) {
    index = PLACES.length;
  }
  function scan() {
    if (!dialog.isConnected || !dialog.open || dialog.job !== job) return;
    const stop = Math.min(PLACES.length, index + 65);
    inspectBatch(origin, PLACES.slice(index, stop), found);
    index = stop;
    if (index < PLACES.length) {
      status.textContent = "Checking available routes… " + Math.round((index * 100) / PLACES.length) + "%";
      requestAnimationFrame(scan);
      return;
    }
    discoveryCache = { key: cacheKey, items: found };
    $("within").disabled = false;
    dialog.querySelectorAll("[data-kind]").forEach((el) => (el.disabled = false));
    paint();
    choices.scrollTop = 0;
  }
  requestAnimationFrame(scan);
}
function reachableEvents() {
  if (!$("browse")) return;
  const dialog = document.createElement("dialog");
  dialog.id = "reachable";
  dialog.setAttribute("aria-labelledby", "reachableTitle");
  dialog.innerHTML =
    '<div class="titlepair"><h2 id="reachableTitle">Where can I go?</h2><button id="closeReachable" aria-label="Close" autofocus>×</button></div><p id="reachableOrigin"></p><input id="within" type="search" class="pinput" aria-label="Filter destinations" placeholder="Filter destinations"><div class="tabs"><button data-kind="All">All</button><button data-kind="ride">Ride</button><button data-kind="bus">Bus</button><button data-kind="coach">Coach</button></div><small role="status" id="reachableStatus"></small><div id="reachableList"></div><p class="dialognote">Estimated time and fare for the first route. Filters show places with at least one journey using that mode.</p>';
  $("view").append(dialog);
  wire("browse", showReachable);
  wire("closeReachable", () => dialog.close());
}

function clearDiscovery() {
  discoveryCache = null;
}
export { inspectBatch, clearDiscovery, reachableEvents };
