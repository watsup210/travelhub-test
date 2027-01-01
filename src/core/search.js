import { state } from "./state.js";
import { excludedNames, nearbyStop, roadStops, pin, PLACES, searchWords, indexKey, nicknames } from "./catalog.js";
import { normalize } from "./format.js";
import { read, write } from "./storage.js";
const SEARCH_CACHE = new Map();
function findPlace(v) {
  return (
    (state.a === v && state.aPlace) ||
    (state.b === v && state.bPlace) ||
    (pin(v) && nearbyStop(pin(v), 0.001)) ||
    PLACES.find((p) => p.name === v) ||
    placeRecents.find((p) => p.name === v)
  );
}
function normalizedPlace(p) {
  return {
    id: String(p.id || "online-" + p.name),
    name: String(p.name || ""),
    detail: String(p.detail || ""),
    group: p.group || "Search result",
    source: p.source || "live",
    lat: p.lat == null ? null : Number(p.lat),
    lon: p.lon == null ? null : Number(p.lon),
    aliases: p.aliases || "",
  };
}
function setSelectedPlace(key, p) {
  const x = normalizedPlace(p);
  state[key] = x.name;
  state[key + "Place"] = x;
  state.selected = null;
  rememberPlace(x);
}
function isChosen(key, value) {
  const p = state[key + "Place"];
  return !!(p && PLACES.some((t) => t.name === p.name && t.lat === p.lat && t.lon === p.lon) && normalize(p.name) === normalize(value));
}

function normalizeResults(data) {
  return (Array.isArray(data?.places) ? data.places : [])
    .filter((p) => p && p.name && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon)))
    .map(normalizedPlace);
}
const ONLINE_ENDPOINT = "https://photon.komoot.io/api/";
const HISTORY_LOCATIONS_KEY = "th5-location-history";
let placeRecents = read(HISTORY_LOCATIONS_KEY, []);

function fromPhoton(d) {
  return (Array.isArray(d?.features) ? d.features : [])
    .map((f) => {
      const p = f.properties || {};
      const xy = f.geometry?.coordinates || [];
      return normalizedPlace({
        id: "osm-" + (p.osm_id || p.name || Math.random()),
        name:
          [p.housenumber, p.street, p.name === p.street ? "" : p.name, p.city].filter(Boolean).join(", ") ||
          p.city ||
          "Unnamed place",
        detail: [p.district, p.state, p.country].filter(Boolean).join(" · ") || "Vietnam",
        group: "Online result",
        source: "Photon / OpenStreetMap",
        lat: Number(xy[1]),
        lon: Number(xy[0]),
      });
    })
    .filter(
      (p) =>
        p.name &&
        !/[<>&]/.test(p.name) &&
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lon) &&
        p.lat >= 8 &&
        p.lat <= 23.5 &&
        p.lon >= 102 &&
        p.lon <= 110,
    )
    .map((p) => nearbyStop(p))
    .filter((p, i, list) => p && list.indexOf(p) === i);
}
function rememberPlace(p) {
  const x = normalizedPlace(p);
  placeRecents = [
    x,
    ...placeRecents.filter((t) => !(t.id === x.id || normalize(t.name) === normalize(x.name))),
  ].slice(0, 8);
  write(HISTORY_LOCATIONS_KEY, placeRecents);
}
function recentMatches(q) {
  if (excludedNames.has(indexKey(q))) return [];
  const s = normalize(q);
  return placeRecents
    .map((p) => roadStops.get(p.name)).filter(Boolean)
    .filter((p) => p.name && (!s || normalize(p.name + " " + p.detail).includes(s)))
    .slice(0, 4);
}
function curated(q) {
  const v = normalize(q);
  if (!v || excludedNames.has(indexKey(v))) return [];
  return PLACES.map((p) => ({
    p,
    rank:
      normalize(p.name) === v
        ? 0
        : normalize(p.name).startsWith(v)
          ? 1
          : normalize(p.aliases || "")
                .split(" ")
                .includes(v)
            ? 2
            : normalize(p.name + " " + p.detail + " " + (p.aliases || "")).includes(v)
              ? 3
              : 9,
  }))
    .filter((x) => x.rank < 9)
    .sort((a, b) => a.rank - b.rank || a.p.name.localeCompare(b.p.name, "vi"))
    .slice(0, 9)
    .map((x) => x.p);
}

function nearName(x, y) {
  if (x.length < 6 || Math.abs(x.length - y.length) > 1) return false;
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  if (x.length !== y.length)
    return x.slice(i + Number(x.length > y.length)) === y.slice(i + Number(y.length > x.length));
  return (
    x.slice(i + 1) === y.slice(i + 1) ||
    (x[i] === y[i + 1] && x[i + 1] === y[i] && x.slice(i + 2) === y.slice(i + 2))
  );
}
function lookup(q) {
  const point = pin(q);
  if (point) return [nearbyStop(point)].filter(Boolean);
  if (/^\s*\d+[.]?\d*\s*,/.test(q)) return [];
  const phrase = searchWords(q),
    v = indexKey(phrase),
    tokens = phrase.split(" ");
  if (!v || excludedNames.has(indexKey(v))) return [];
  const alias = nicknames.get(v),
    matches = [];
  for (const p of PLACES) {
    let [name, detail, aliases] = p.keys;
    const rank =
      name === v
        ? 0
        : p.name === alias
          ? 1
          : name.startsWith(v)
            ? 2
            : v.length >= 3 && p.tags.includes(v)
              ? 3
              : name.includes(v)
                ? 4
                : v.length >= 3 && aliases.includes(v)
                  ? 5
                  : tokens.every((k) => p.words.split(" ").some((w) => w.startsWith(k)))
                    ? 6
                    : detail.includes(v)
                      ? 7
                      : 12;
    if (rank < 12) matches.push([rank, p]);
  }
  if (!matches.length) for (const p of PLACES) if (nearName(v, p.keys[0])) matches.push([10, p]);
  return matches
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1])
    .slice(0, 12);
}
function resolveExact(v) {
  const label = nicknames.get(indexKey(searchWords(v)));
  return (pin(v) && nearbyStop(pin(v), 0.001)) || lookup(v).find((p) => indexKey(p.name) === indexKey(searchWords(v)) || p.name === label);
}

function forgetRecent(name) {
  placeRecents = placeRecents.filter((p) => p.name !== name);
  write(HISTORY_LOCATIONS_KEY, placeRecents);
}
export {
  SEARCH_CACHE,
  curated,
  ONLINE_ENDPOINT,
  fromPhoton,
  normalizedPlace,
  setSelectedPlace,
  lookup,
  recentMatches,
  isChosen,
  findPlace,
  resolveExact,
  forgetRecent,
};
