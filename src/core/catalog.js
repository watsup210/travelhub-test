import { EAST_TERMINAL } from "./state.js";
import { normalize } from "./format.js";
import { read } from "./storage.js";
import locations from "../../data/locations.json" with { type: "json" };
import aliases from "../../data/aliases.json" with { type: "json" };
const PLACES = locations.map((p) => ({ ...p }));
const nicknames = new Map(Object.entries(aliases));
const canon = (x) => (x === "Miền Đông New Bus Station" ? EAST_TERMINAL : x);

const indexKey = (s) =>
  normalize(s)
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]/g, "");
const directory = new Map(PLACES.map((p) => [indexKey(p.name), p]));
function addPlace(name, lat, lon, detail, aliases = "") {
  const k = indexKey(name);
  let p = directory.get(k);
  if (!p) {
    p = { id: "vn" + PLACES.length, name, detail, source: "curated" };
    PLACES.push(p);
    directory.set(k, p);
  }
  Object.assign(p, { lat, lon, aliases: (p.aliases || "") + " " + aliases });
}

for (const p of PLACES) {
  p.keys = [p.name, p.detail, p.aliases].map((x) => indexKey(x || ""));
}
function pin(q) {
  const m = String(q)
    .trim()
    .match(/^(\d{1,2}(?:\.\d+)?)\s*,\s*(\d{3}(?:\.\d+)?)$/);
  if (!m || +m[1] < 8 || +m[1] > 23.5 || +m[2] < 102 || +m[2] > 110) return null;
  const lat = +m[1],
    lon = +m[2],
    name = lat + ", " + lon;
  return {
    name,
    id: "pin" + name,
    lat,
    lon,
    source: "Coordinates",
    detail: "Custom point · check location",
  };
}

const searchWords = (s) =>
  normalize(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^(truong )?d(h|ai hoc) /, "dai hoc ")
    .replace(/^bv /, "benh vien ")
    .replace(/^sb /, "san bay ")
    .replace(/^bx /, "ben xe ")
    .replace(/^tp hcm\b/, "tphcm")
    .replace(/^nha ga /, "ga ")
    .replace(/\bthanh pho ho chi minh\b/, "tp ho chi minh");
for (const p of PLACES) {
  p.words = searchWords(p.name + " " + p.detail + " " + (p.aliases || ""));
  p.tags = searchWords(p.aliases || "").split(" ");
}

// User-supplied addresses are searchable locally, never guessed by a fuzzy match.
const myPins = read("th5-pins", []).filter(
  (x) => typeof x.name === "string" && x.name.length <= 96 && pin(x.lat + ", " + x.lon),
);
function addPrivatePoint(x) {
  if (directory.has(indexKey(x.name))) return;
  addPlace(x.name, x.lat, x.lon, "Personal pin");
  const p = directory.get(indexKey(x.name));
  Object.assign(p, {
    source: "Saved here",
    keys: [indexKey(x.name), "", ""],
    words: searchWords(x.name),
    tags: [],
  });
}
myPins.forEach(addPrivatePoint);

export { pin, PLACES, searchWords, indexKey, nicknames, canon, myPins, directory, addPrivatePoint };

export const landmarks = [
  "Hồ Gươm",
  "Phố cổ Hội An",
  "Chợ Bến Thành",
  "Vịnh Hạ Long",
  "Cầu Rồng",
  "Đại Nội Huế",
  "Hồ Xuân Hương",
  "Chợ nổi Cái Răng",
  "Tam Cốc",
  "Tháp Bà Ponagar",
  "Hồ Tây",
  "Bến Bạch Đằng",
  "Chợ Đông Ba",
  "Thiền viện Trúc Lâm Đà Lạt",
];
