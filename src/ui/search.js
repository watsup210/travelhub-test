import { routePicker, bindPicker } from "./transit.js";
import { locate } from "./location.js";
import { state, persist } from "../core/state.js";
import { go, renderPage, wire } from "./navigation.js";
import { esc, normalize, $, inDay } from "../core/format.js";
import { focusControl } from "../trips/bus.js";
import { btn, walkLevels, modeToggles } from "./common.js";
import { today, resetTrip, planState } from "../trips/history.js";
import { settings } from "./results.js";
import { customPlaceForm } from "./pins.js";
import { picks } from "./pages.js";
import { roadKey, savedRoad, getRoad } from "../core/roads.js";
import { findPlace, isOnline, isChosen, resolveExact, setSelectedPlace } from "../core/search.js";
import {
  suggestOnline,
  nearbyAlternative,
  showSearchError,
  populateSuggest,
  cancelLookup,
  searchStatus,
  onlinePlaces,
} from "./suggestions.js";
import { distanceKm } from "../core/routing.js";
function chooseMode(name) {
  const mode = name.split(" ")[0];
  if (!state.allowedModes.includes(mode)) state.allowedModes = [...state.allowedModes, mode];
  go("search");
  state.focusMode = name;
  renderPage();
}

function placeField(label, id, value) {
  return (
    '<div class="pfield station"><label for="' +
    id +
    '">' +
    label +
    '</label><button type="button" class="lookup-online" id="online' +
    id +
    '">Search online</button><div class="entry"><input class="pinput" autocomplete="off" enterkeyhint="search" id="' +
    id +
    '" aria-controls="' +
    id +
    'Suggest" aria-expanded="false" value="' +
    esc(value) +
    '" placeholder="Place or coordinates"><button class="clear" type="button" data-clear="' +
    id +
    '" aria-label="Clear ' +
    label +
    '">×</button></div><div class="suggest" id="' +
    id +
    'Suggest"></div></div>'
  );
}
function pageSearch() {
  return (
    "<h1>Plan a journey</h1>" +
    focusControl() +
    routePicker() +
    '<label class="online-option"><input type="checkbox" id="useOnline" ' +
    (state.online ? "checked" : "") +
    ">Online suggestions and car routes</label>" +
    '<p class="hint credits">Online search sends text to Photon. When enabled, routing sends both selected points to OSRM. <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a></p><div class="pcard form-card">' +
    '<button type="button" id="locate" class="pbutton ghost small">Use my location</button><div class="hint" id="gpsStatus" role="status"></div>' +
    placeField("From", "fieldA", state.a) +
    '<div id="alternativea"></div>' +
    '<div class="swaprow">' +
    btn("Swap", "swap", "ghost small") +
    "</div>" +
    placeField("To", "fieldB", state.b) +
    '<div id="alternativeb"></div>' +
    '<button type="button" id="browse">Where can I go?</button><p id="searchStatus" role="status" class="hint">' +
    esc(state.searchMsg || "") +
    "</p></div>" +
    '<div class="tabs">' +
    ["depart", "arrive"]
      .map(
        (s, i) =>
          '<button data-timemode="' +
          s +
          '" class="' +
          (state.timeMode === s ? "on" : "") +
          '">' +
          (i ? "Arrive by" : "Depart at") +
          "</button>",
      )
      .join("") +
    "</div>" +
    '<div class="split"><div class="pfield"><label for="tripDate">Date</label><input class="pinput" type="date" id="tripDate" min="' +
    today() +
    '" value="' +
    esc(state.tripDate) +
    '"></div><div class="pfield"><label for="time">Time</label><input class="pinput" type="time" id="time" value="' +
    esc(state.time) +
    '"></div></div>' +
    walkLevels() +
    '<details class="more" id="options"><summary>More options · ' +
    state.people +
    (state.people === 1 ? " passenger" : " passengers") +
    "</summary>" +
    (state.timeMode === "depart"
      ? '<label for="latestArrival">Latest arrival · same day (optional)</label><input class="pinput" type="time" id="latestArrival" value="' +
        esc(state.windowEnd || "") +
        '">'
      : "") +
    settings() +
    modeToggles() +
    '</details><div class="alert" role="alert" id="searchError" style="display:none"></div>' +
    btn("Find routes →", "find", "full") +
    customPlaceForm() +
    '<details class="more"><summary>Suggested trips</summary>' +
    picks() +
    "</details>"
  );
}
function readyPair() {
  return (
    state.a &&
    state.b &&
    normalize(state.a) !== normalize(state.b) &&
    findPlace(state.a) &&
    findPlace(state.b) &&
    state.time &&
    state.tripDate
  );
}
async function submitJourney() {
  if (!state.time || !state.tripDate) return showSearchError("Select a date and time.");
  if (state.tripDate < today()) return showSearchError("Choose today or a future date.");
  for (const key of ["a", "b"]) {
    const input = $(key === "a" ? "fieldA" : "fieldB"),
      v = input.value.trim();
    const p = isChosen(key, v) ? state[key + "Place"] : resolveExact(v);
    if (!p) {
      input.focus();
      populateSuggest(input.id, key);
      return showSearchError(
        !v ? "Choose two different locations." : "Select both locations from the suggestions.",
      );
    }
    setSelectedPlace(key, p);
    input.value = p.name;
  }
  if (normalize(state.a) !== normalize(state.b) && distanceKm(state.a, state.b) < 0.001)
    return showSearchError(
      "Both places share the same approximate coordinates. Choose a nearby stop instead.",
    );
  if (normalize(state.a) === normalize(state.b)) return showSearchError("Choose two different locations.");
  const latest = state.timeMode === "depart" ? state.windowEnd : "";
  if (latest && inDay(latest) <= inDay(state.time))
    return showSearchError("Latest arrival must be after departure.");
  cancelLookup();
  const external = isOnline(state.aPlace) || isOnline(state.bPlace);
  const points = roadKey(state.aPlace, state.bPlace);
  let road = state.road?.points === points ? state.road : savedRoad(points);
  let notice = "";
  const transitOnly =
    state.focusMode?.startsWith("Bus") || state.focusMode === "Coach" || !state.allowedModes.includes("Ride");
  if (external && transitOnly) return showSearchError("Enable rides or choose directory stops for transit.");
  if (state.online && !transitOnly) {
    const button = $("find");
    if (!button || button.disabled) return;
    const stamp = () =>
      JSON.stringify([
        state.aPlace,
        state.bPlace,
        state.time,
        state.tripDate,
        state.windowEnd,
        state.online,
        state.allowedModes,
      ]);
    const start = stamp();
    button.disabled = true;
    const originalLabel = button.textContent;
    button.textContent = "Checking the car route…";
    $("searchError").style.display = "none";
    searchStatus("Checking the car route…");
    const result = await getRoad(points);
    button.textContent = originalLabel;
    button.disabled = false;
    if ($("find") !== button) return;
    if (start !== stamp()) return searchStatus("Settings changed. Find routes again.");
    searchStatus("");
    if (result.blocked)
      return showSearchError("No suitable road route found. Try a different pick-up or destination.");
    if (!result.unavailable) road = result;
    else if (!external || road)
      notice = "Road service unavailable. Using saved distances or local estimates.";
    else
      return showSearchError(
        "Road service unavailable. Retry or choose directory stops. Your selections are kept.",
      );
  }
  if (external && !road)
    return showSearchError("Enable online suggestions and car routes to check this address.");
  resetTrip();
  state.road = road || null;
  state.notice = notice;
  state.filter = state.focusMode || "All";
  state.focusMode = "";
  state.deadline = latest || null;
  state.history = state.history.filter((h) => h.a !== state.a || h.b !== state.b);
  state.history.unshift({ ...planState(), mode: state.timeMode });
  state.history = state.history.slice(0, 15);
  persist();
  go("results");
}

function wireSearch() {
  wire("find", submitJourney);
  bindPicker((a, b, line) => {
    cancelLookup();
    setSelectedPlace("a", findPlace(a));
    setSelectedPlace("b", findPlace(b));
    if (!state.allowedModes.includes("Bus")) state.allowedModes = [...state.allowedModes, "Bus"];
    state.focusMode = line ? "Bus " + line : "Bus";
    state.searchMsg = "";
    renderPage();
  });
  const online = $("useOnline");
  if (online)
    online.onchange = () => {
      cancelLookup();
      state.online = online.checked;
      searchStatus("");
      $("searchError").style.display = "none";
    };
  let active = "fieldA";
  const refresh = () => {
    const field = document.activeElement;
    if (field?.id === "fieldA" || field?.id === "fieldB") {
      const key = field.id === "fieldA" ? "a" : "b";
      if (!field.value.trim() || isChosen(key, field.value)) populateSuggest(field.id, key, true);
    }
  };
  wire("locate", () => {
    if (state.a && !state.b) active = "fieldB";
    $(active).focus();
    locate(refresh, true);
  });
  document.querySelectorAll("[data-clear]").forEach(
    (b) =>
      (b.onclick = () => {
        const x = $(b.dataset.clear);
        x.value = "";
        x.dispatchEvent(new Event("input"));
        x.focus();
      }),
  );
  for (const [id, key] of [
    ["fieldA", "a"],
    ["fieldB", "b"],
  ]) {
    const input = $(id);
    if (!input) continue;
    nearbyAlternative(key);
    const out = $(id + "Suggest");
    input.oninput = () => {
      cancelLookup();
      state[key] = input.value;
      state[key + "Place"] = null;
      nearbyAlternative(key);
      state.selected = state.seat = null;
      $("searchError").style.display = "none";
      searchStatus("");
      populateSuggest(id, key);
      suggestOnline(id, key);
    };
    input.onclick = () => {
      if (!input.value.trim() || isChosen(key, input.value)) locate(refresh);
    };
    input.onfocus = () => {
      active = id;
      cancelLookup();
      const other = id === "fieldA" ? "fieldB" : "fieldA";
      $(other + "Suggest").replaceChildren();
      $(other).setAttribute("aria-expanded", "false");
      input.select();
      populateSuggest(id, key, true);
    };
    input.onblur = () => {
      cancelLookup();
      if (state.searchMsg === "Searching OpenStreetMap…") searchStatus("");
      setTimeout(() => {
        if (
          $(id) === input &&
          document.activeElement !== input &&
          !out.contains(document.activeElement) &&
          document.activeElement !== $("online" + id) &&
          !$("online" + id)?.disabled
        ) {
          out.replaceChildren();
          input.setAttribute("aria-expanded", "false");
        }
      }, 180);
    };
    input.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === "Escape") {
        cancelLookup();
        out.replaceChildren();
        input.setAttribute("aria-expanded", "false");
        return;
      }
      if (!out.children.length && ["ArrowUp", "ArrowDown"].includes(e.key)) populateSuggest(id, key);
      const buttons = [...out.querySelectorAll("button")];
      if (!buttons.length || (!input.value.trim() && e.key === "Enter" && !out.querySelector(".cursor")))
        return;
      let i = buttons.findIndex((b) => b.classList.contains("cursor"));
      if (["ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        buttons[i]?.classList.remove("cursor");
        i =
          i < 0
            ? e.key === "ArrowDown"
              ? 0
              : buttons.length - 1
            : (i + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
        buttons[i].classList.add("cursor");
        buttons[i].scrollIntoView({ block: "nearest" });
      }
      if (e.key === "Enter") {
        e.preventDefault();
        buttons[Math.max(i, 0)].click();
      }
    };
    wire("online" + id, () => onlinePlaces(id, key));
  }
}

export { readyPair, chooseMode, submitJourney, pageSearch, wireSearch };
