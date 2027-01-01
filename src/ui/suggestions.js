import { nearbyPlaces } from "./location.js";
import { state } from "../core/state.js";
import { $, normalize, esc } from "../core/format.js";
import {
  SEARCH_CACHE,
  curated,
  ONLINE_ENDPOINT,
  fromPhoton,
  normalizedPlace,
  setSelectedPlace,
  lookup,
  recentMatches,
  isChosen,
} from "../core/search.js";
import { excludedNames, indexKey, PLACES, landmarks } from "../core/catalog.js";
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

async function onlinePlaces(id, key) {
  const input = $(id);
  if (!input) return;
  const q = input.value.trim();
  if (excludedNames.has(indexKey(q))) return showSearchError("No matching road stop. Try a mainland town or terminal.");
  if (q.length < 2) return showSearchError("Enter at least 2 characters to search online.");
  let button = $("online" + id);
  if (button) button.disabled = true;
  const token = ++state.searchToken;
  searchStatus("Searching Vietnam using the public Photon demo…");
  try {
    if (SEARCH_CACHE.has(normalize(q))) {
      const cached = SEARCH_CACHE.get(normalize(q));
      input.focus();
      showMatches(id, key, [...cached, ...curated(q)].slice(0, 12));
      searchStatus("Choose a listed road stop near the search result.");
      return;
    }
    if (currentSearchController) currentSearchController.abort();
    const ctrl = (currentSearchController = new AbortController());
    const elapsed = Date.now() - lastOnlineLookup;
    if (elapsed < 1200) await new Promise((resolve) => setTimeout(resolve, 1200 - elapsed));
    if (token !== state.searchToken || $(id) !== input) return;
    lastOnlineLookup = Date.now();
    const url = new URL(ONLINE_ENDPOINT);
    url.searchParams.set("q", q);
    url.searchParams.set("limit", "12");
    url.searchParams.set("countrycode", "VN");
    const timeout = setTimeout(() => ctrl.abort(), 10000);
    let response;
    try {
      response = await fetch(url.toString(), {
        signal: ctrl.signal,
        headers: { Accept: "application/json" },
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) throw Error("Provider HTTP " + response.status);
    const data = await response.json();
    if (token !== state.searchToken || input !== $(id) || $(id)?.value.trim() !== q) return;
    const results = fromPhoton(data);
    SEARCH_CACHE.set(normalize(q), results);
    const combined = [...results, ...curated(q)]
      .filter((p, i, a) => a.findIndex((t) => normalize(t.name) === normalize(p.name)) === i)
      .slice(0, 12);
    input.focus();
    showMatches(id, key, combined);
    searchStatus(
      results.length
        ? "Choose a listed road stop near the search result."
        : "No listed road stop nearby. Try a mainland town or terminal.",
    );
  } catch (e) {
    if (token !== state.searchToken || $(id) !== input) return;
    input.focus();
    if (e.name === "AbortError")
      searchStatus("Online search timed out or was cancelled. Offline destinations are still available.");
    else
      searchStatus(
        "Public place server unavailable (" + e.message + "). You can still select offline destinations.",
      );
    populateSuggest(id, key);
  } finally {
    if (button) button.disabled = false;
  }
}

function cancelLookup() {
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
    const source = p.km != null ? "≈ " + Math.max(0.01, p.km).toFixed(2) + " km" : item.source === "curated" ? "Offline" : item.source;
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
      searchStatus("");
      $("searchError").style.display = "none";
      if (key === "a" && !$("fieldB").value) $("fieldB").focus({ preventScroll: true });
    };
    out.appendChild(b);
  });
  out.scrollTop = 0;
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
  if (!q && other === "a" && isChosen("a", state.a) && state.time && state.tripDate) {
    const picks = [];
    const featured = PLACES.filter((p) => landmarks.includes(p.name) && p.name !== state.a)
      .sort((a, b) => distanceKm(state.a, a.name) - distanceKm(state.a, b.name));
    inspectBatch(state.aPlace, featured, picks);
    if (!picks.length) {
      const nearby = PLACES.filter((p) => p.name !== state.a)
        .map((p) => [p, distanceKm(state.a, p.name)])
        .sort((a, b) => a[1] - b[1])
        .slice(0, 6);
      inspectBatch(state.aPlace, nearby.map((x) => x[0]), picks);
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
