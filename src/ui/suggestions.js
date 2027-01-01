import { nearbyPlaces } from "./location.js";
import { state } from "../core/state.js";
import { $, normalize, esc } from "../core/format.js";
import {
  SEARCH_CACHE,
  isOnline,
  ONLINE_ENDPOINT,
  fromPhoton,
  normalizedPlace,
  setSelectedPlace,
  lookup,
  recentMatches,
  isChosen,
} from "../core/search.js";
import { localServer } from "../core/roads.js";
import { excludedNames, nearbyStop, indexKey, PLACES, landmarks } from "../core/catalog.js";
import { distanceKm } from "../core/routing.js";
import { inspectBatch } from "./discovery.js";
let lastOnlineLookup = 0;
let currentSearchController = null;
function searchStatus(text) {
  state.searchMsg = text;
  const box = $("searchStatus");
  if (box) box.textContent = text;
}
function showSearchError(text) {
  const err = $("searchError");
  if (err) {
    err.textContent = text;
    err.style.display = "block";
    if (!document.activeElement?.id?.startsWith("field")) err.scrollIntoView({ block: "nearest" });
  }
}

let debounce;
export function suggestOnline(id, key) {
  const q = $(id).value.trim();
  if (!state.online || q.length < 3 || q.length > 180 || /^\d+[.]?\d*\s*,/.test(q)) return;
  debounce = setTimeout(() => onlinePlaces(id, key, true), 700);
}

async function onlinePlaces(id, key, automatic = false) {
  const input = $(id);
  if (!input || (automatic && document.activeElement !== input)) return;
  const q = input.value.trim();
  if (excludedNames.has(indexKey(q)))
    return showSearchError("No matching road stop. Try a mainland town or terminal.");
  if (q.length > 180) return showSearchError("Shorten your search to 180 characters.");
  if (q.length < 2) return showSearchError("Enter at least 2 characters to search online.");
  if (!automatic) input.focus();
  $("searchError").style.display = "none";
  cancelLookup();
  const token = state.searchToken;
  const current = () =>
    token === state.searchToken &&
    $(id) === input &&
    input.value.trim() === q &&
    document.activeElement === input;
  const cacheKey = q.toLowerCase();
  searchStatus("Searching OpenStreetMap…");
  try {
    let results = SEARCH_CACHE.get(cacheKey);
    if (!results) {
      const wait = 1200 - (Date.now() - lastOnlineLookup);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      if (!current()) return;
      const ctrl = (currentSearchController = new AbortController());
      lastOnlineLookup = Date.now();
      const url = localServer() ? new URL("/api/places", location.origin) : new URL(ONLINE_ENDPOINT);
      url.search = new URLSearchParams({ q, limit: "12", countrycode: "VN" });
      const timeout = setTimeout(() => ctrl.abort(), 14500);
      try {
        const response = await fetch(url, { signal: ctrl.signal, referrerPolicy: "no-referrer" });
        if (!response.ok) throw Error("Unavailable");
        const data = await response.json();
        if (!current()) return;
        results = fromPhoton(data);
        if (SEARCH_CACHE.size >= 50) SEARCH_CACHE.delete(SEARCH_CACHE.keys().next().value);
        SEARCH_CACHE.set(cacheKey, results);
      } finally {
        clearTimeout(timeout);
      }
    }
    if (!current()) return;
    if ($(id + "Suggest").querySelector(".cursor")) return searchStatus("");
    const local = lookup(q);
    const matches = automatic
      ? [...local.slice(0, 2), ...results, ...local.slice(2)]
      : [...results, ...local];
    if (results.length) showMatches(id, key, matches.slice(0, 12));
    else populateSuggest(id, key);
    searchStatus(
      results.length
        ? "Online addresses support direct car routes. Choose a directory stop for transit."
        : "No online match. Try a street name and city.",
    );
  } catch {
    if (!current()) return;
    searchStatus("Online search unavailable. Directory search still works.");
    populateSuggest(id, key);
  }
}
function cancelLookup() {
  clearTimeout(debounce);
  state.searchToken++;
  if (currentSearchController) {
    currentSearchController.abort();
    currentSearchController = null;
  }
}
function showMatches(id, key, matches) {
  const input = $(id),
    out = $(id + "Suggest");
  if (!input || !out) return;
  out.replaceChildren();
  input.setAttribute("aria-expanded", String(!!matches.length));
  matches.forEach((p, i) => {
    const item = normalizedPlace(p),
      b = document.createElement("button");
    b.type = "button";
    b.id = id + "Result" + i;
    const source =
      p.km != null
        ? "≈ " + Math.max(0.01, p.km).toFixed(2) + " km"
        : item.source === "curated"
          ? "Offline"
          : item.source;
    b.innerHTML =
      "<b>" + esc(item.name) + "</b><small>" + esc(item.detail) + " · " + esc(source) + "</small>";
    b.onmousedown = (e) => e.preventDefault();
    b.onclick = () => {
      cancelLookup();
      setSelectedPlace(key, item);
      input.value = item.name;
      out.replaceChildren();
      input.setAttribute("aria-expanded", "false");
      input.blur();
      searchStatus(
        isOnline(item)
          ? "Online addresses support direct car routes. Choose a directory stop for transit."
          : "",
      );
      nearbyAlternative(key);
      $("searchError").style.display = "none";
      if (key === "a" && !$("fieldB").value) $("fieldB").focus({ preventScroll: true });
    };
    out.appendChild(b);
  });
  out.scrollTop = 0;
}
export function nearbyAlternative(key) {
  const el = $("alternative" + key);
  if (!el) return;
  el.replaceChildren();
  const place = state[key + "Place"];
  if (!isOnline(place)) return;
  const stop = nearbyStop(place, 3);
  if (!stop) return;
  const radius =
    111 * Math.hypot(place.lat - stop.lat, (place.lon - stop.lon) * Math.cos((stop.lat * Math.PI) / 180));
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pbutton ghost small";
  button.textContent = "Use nearby stop" + " · " + stop.name + " (≈ " + radius.toFixed(2) + " km)";
  button.onclick = () => {
    cancelLookup();
    setSelectedPlace(key, stop);
    $("field" + key.toUpperCase()).value = stop.name;
    el.replaceChildren();
    $("searchError").style.display = "none";
    searchStatus("");
  };
  el.append(button);
}

function populateSuggest(id, key, focused = false) {
  const input = $(id);
  if (!input) return;
  const q = normalize(input.value),
    other = key === "a" ? "b" : "a";
  if (!q || (focused && isChosen(key, input.value))) {
    const near = nearbyPlaces().filter((p) => p.name !== state[other]);
    if (near.length) {
      showMatches(id, key, near.slice(0, 3));
      return;
    }
  }
  let list = q
    ? [...lookup(q), ...recentMatches(q)]
    : landmarks.map((name) => PLACES.find((p) => p.name === name)).filter(Boolean);
  if (
    !q &&
    !isOnline(state.aPlace) &&
    other === "a" &&
    isChosen("a", state.a) &&
    state.time &&
    state.tripDate
  ) {
    const picks = [];
    const featured = PLACES.filter((p) => landmarks.includes(p.name) && p.name !== state.a).sort(
      (a, b) => distanceKm(state.a, a.name) - distanceKm(state.a, b.name),
    );
    inspectBatch(state.aPlace, featured, picks);
    if (!picks.length) {
      const nearby = PLACES.filter((p) => p.name !== state.a)
        .map((p) => [p, distanceKm(state.a, p.name)])
        .sort((a, b) => a[1] - b[1])
        .slice(0, 6);
      inspectBatch(
        state.aPlace,
        nearby.map((x) => x[0]),
        picks,
      );
    }
    list = picks.map((x) => x.point).slice(0, landmarks.length);
  }
  list = list
    .filter(
      (p, i, a) =>
        (q || p.name !== state[other]) && a.findIndex((t) => normalize(t.name) === normalize(p.name)) === i,
    )
    .slice(0, 10);
  showMatches(id, key, list);
  if (q && !list.length)
    $(id + "Suggest").innerHTML =
      '<p class="hint empty-suggest">' +
      (/^\d+.*[,]/.test(q)
        ? "No listed road stop nearby. Try a mainland town or terminal."
        : "No matching road stop. Try a mainland town or terminal.") +
      "</p>";
}

export { searchStatus, showSearchError, populateSuggest, cancelLookup, onlinePlaces };
