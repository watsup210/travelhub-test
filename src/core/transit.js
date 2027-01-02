import feed from "../../data/hcmc-bus.json" with { type: "json" };

export const directions = feed.directions;
const byRelation = new Map(directions.map((d) => [d.relation, d]));
const interchange = "Bến xe buýt Sài Gòn";
const secondHub = "Trạm trung chuyển Hàm Nghi";
const serving = new Map();
const stations = new Map();

for (const line of directions) {
  const times = [];
  for (let t = line.first; t < line.last; t += line.interval) times.push(t);
  if (line.last - times.at(-1) < 5) times.pop();
  times.push(line.last);
  line.times = times;
  const first = line.stops[0].at,
    span = line.stops.at(-1).at - first;

  line.stops.forEach((s, i) => {
    // Interpolate passage times by distance, allowing two stops in one minute.
    const fraction = (s.at - first) / span;
    s.offset = Math.round(line.minutes * fraction);
    if (!serving.has(s.station)) serving.set(s.station, []);
    serving.get(s.station).push({ line, i });
    if (!stations.has(s.station)) stations.set(s.station, s);
  });
}

export function busPlaces() {
  return [...stations].map(([name, s]) => {
    const refs = [...new Set(serving.get(name).map((x) => x.line.line))];
    return {
      name,
      id: "stop-" + s.id,
      lat: s.lat,
      lon: s.lon,
      detail: "Bus " + refs.join(" / ") + " · TP.HCM",
      source: "OpenStreetMap",
      group: "Bus",
      aliases: refs.map((x) => "bus " + x + " xe buyt " + x).join(" "),
    };
  });
}
export function stopsFor(e) {
  const line = byRelation.get(e?.relation);
  return line ? line.stops.slice(e.begin, e.finish + 1) : [];
}
export function directionFor(e) {
  return byRelation.get(e?.relation);
}
export function fullBus20(from) {
  const line = directions.find((x) => x.line === "20" && x.stops[0].station === from);
  return { relation: line.relation, begin: 0, finish: line.stops.length - 1 };
}

export function separation(a, b) {
  return Math.hypot((a.lat - b.lat) * 111200, (a.lon - b.lon) * 109200);
}
function segment(line, i, j) {
  const a = line.stops[i],
    b = line.stops[j];
  const km = (line.km * (b.at - a.at)) / (line.stops.at(-1).at - line.stops[0].at);
  return {
    mode: "Bus",
    name: "Bus " + line.line,
    key: "osmbus_" + line.relation + "_" + i + "_" + j,
    relation: line.relation,
    begin: i,
    finish: j,
    from: a.station,
    to: b.station,
    km: Math.round(km * 100) / 100,
    min: Math.max(1, b.offset - a.offset),
    cost: line.fare,
    walk: 0,
    times: line.times.map((t) => t + a.offset),
  };
}
export function pinnedSegment(key) {
  const [, id, i, j] = String(key).split("_");
  const line = byRelation.get(+id);
  if (String(key).startsWith("osmbus_") && line && line.stops[i] && line.stops[j] && +i < +j)
    return segment(line, +i, +j);
}

// Search only directed platforms. Transfers require a common platform or a named interchange.
export function busPaths(a, b) {
  if (a === b || !serving.has(a) || !serving.has(b)) return [];
  const direct = [],
    changes = new Map();
  for (const x of serving.get(a))
    for (const y of serving.get(b)) {
      if (x.line === y.line && x.i < y.i) {
        direct.push([segment(x.line, x.i, y.i)]);
        continue;
      }
      if (x.line.line === y.line.line) continue;
      for (let k = x.i + 1; k < x.line.stops.length; k++) {
        const exit = x.line.stops[k];
        if (exit.station === b) break;
        for (const { line, i } of serving.get(exit.station)) {
          if (line !== y.line || i >= y.i || exit.station === a) continue;
          const entry = line.stops[i];
          if (exit.id !== entry.id && ![interchange, secondHub].includes(exit.station)) continue;
          const metres = separation(exit, entry);
          if (metres > 220) continue;
          const first = segment(x.line, x.i, k),
            next = segment(line, i, y.i);
          next.walk = exit.id === entry.id ? 0 : Math.max(20, Math.ceil((metres * 1.45) / 10) * 10);
          const key = first.relation + "-" + next.relation;
          const score = first.min + next.min + Math.ceil(next.walk / 75);
          const prev = changes.get(key);
          if (!prev || score < prev.score) changes.set(key, { score, path: [first, next] });
        }
      }
    }
  if (direct.length) return direct;
  const options = [...changes.values()].sort((x, y) => x.score - y.score);
  return options
    .filter((x) => x.score <= options[0].score + 20)
    .slice(0, 4)
    .map((x) => x.path);
}
