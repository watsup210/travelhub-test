import { busPoint, busMatches } from "../ui/national.js";
import { state } from "./state.js";
import {
  excludedNames,
  nearbyStop,
  roadStops,
  pin,
  PLACES,
  searchWords,
  indexKey,
  nicknames,
} from "./catalog.js";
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
  return !!(
    p &&
    (busPoint(p) ||
      isOnline(p) ||
      PLACES.some((t) => t.name === p.name && t.lat === p.lat && t.lon === p.lon)) &&
    normalize(p.name) === normalize(value)
  );
}

const ONLINE_ENDPOINT = "https://photon.komoot.io/api/";
const HISTORY_LOCATIONS_KEY = "th5-location-history";
let placeRecents = read(HISTORY_LOCATIONS_KEY, []);

function mainland(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= 8 &&
    lat <= 23.5 &&
    lon >= 102 &&
    lon <= 110 &&
    !(lon < 104.12 && lat < 10.5) &&
    !(lat < 8.85 && lon > 106.35 && lon < 106.85)
  );
}
export function isOnline(p) {
  return (
    p?.source === "Photon / OpenStreetMap" &&
    /^osm-[NWR]\d+$/.test(p.id) &&
    mainland(p.lat, p.lon) &&
    !!p.name &&
    !roadStops.has(p.name) &&
    !/[<>&]/.test(p.name)
  );
}

function fromPhoton(data) {
  const results = [];
  for (const f of Array.isArray(data?.features) ? data.features : []) {
    const p = f?.properties;
    if (
      p?.countrycode !== "VN" ||
      !Array.isArray(f.geometry?.coordinates) ||
      !["N", "W", "R"].includes(p.osm_type) ||
      !Number.isSafeInteger(p.osm_id) ||
      ["waterway", "boundary"].includes(p.osm_key) ||
      /^(water|river|lake|bay|sea|island|islet|ferry|ferry_terminal|ocean|reservoir|reef)$/.test(p.osm_value)
    )
      continue;
    const [lon, lat] = f.geometry.coordinates;
    const fields = [
      p.name,
      p.street,
      p.housenumber,
      p.district,
      p.city,
      p.state,
      p.county,
      p.locality,
    ].filter(Boolean);
    if (
      !mainland(lat, lon) ||
      fields.some(
        (x) => typeof x !== "string" || x.length > 150 || /[<>&|]/.test(x) || excludedNames.has(indexKey(x)),
      )
    )
      continue;
    const street = [p.housenumber, p.street].filter(Boolean).join(" ");
    const label = [p.name !== p.street ? p.name : "", street].filter(Boolean).join(", ");
    if (!label) continue;
    const area = [...new Set([p.district, p.city, p.state].filter((x) => x && x !== label))];
    let name = [label, area.at(-1)].filter(Boolean).join(", ");
    if (roadStops.has(name)) name += " · OSM";
    const id = "osm-" + p.osm_type + p.osm_id;
    if (results.some((x) => x.id === id)) continue;
    if (results.some((x) => x.name === name)) name += " · " + (p.district || id);
    if (results.some((x) => x.name === name)) continue;
    results.push(
      normalizedPlace({
        id,
        name,
        lat,
        lon,
        detail: area.join(" · ") || "Vietnam",
        group: "Online result",
        source: "Photon / OpenStreetMap",
      }),
    );
  }
  return results;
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
    .map((p) => (isOnline(p) ? p : roadStops.get(p.name)))
    .filter(Boolean)
    .filter((p) => p.name && (!s || normalize(p.name + " " + p.detail).includes(s)))
    .slice(0, 4);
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
  const local = matches
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1])
    .slice(0, 12);
  const extra = busMatches(q);
  return [
    ...local.filter((p) => normalize(p.name) === normalize(q)),
    ...extra.filter((p) => p.rank === 0),
    ...local.slice(0, 5),
    ...extra,
    ...local,
  ]
    .filter((p, i, a) => a.findIndex((x) => x.name === p.name) === i)
    .slice(0, 12);
}
function resolveExact(v) {
  const label = nicknames.get(indexKey(searchWords(v)));
  return (
    (pin(v) && nearbyStop(pin(v), 0.001)) ||
    lookup(v).find((p) => indexKey(p.name) === indexKey(searchWords(v)) || p.name === label)
  );
}

function forgetRecent(name) {
  placeRecents = placeRecents.filter((p) => p.name !== name);
  write(HISTORY_LOCATIONS_KEY, placeRecents);
}
export {
  SEARCH_CACHE,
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
