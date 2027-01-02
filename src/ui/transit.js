import { directoryPanel, bindDirectory } from "./national.js";
import { directions, directionFor, stopsFor } from "../core/transit.js";
import { clockDay, esc, $, clock } from "../core/format.js";

const link = (uri, label) =>
  '<a target="_blank" rel="noopener noreferrer" href="' +
  esc(uri) +
  '">' +
  esc(label) +
  '&nbsp;<span aria-hidden="true">↗︎</span></a>';
const coordinate = (s) => s.lat + "," + s.lon;
const pin = (s) =>
  link("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(coordinate(s)), s.name);
const headsign = (e) => directionFor(e)?.stops.at(-1).station || e.to;
const towards = (e) => esc(e.name) + " · Towards " + esc(headsign(e));
const osmCredit = link("https://www.openstreetmap.org/copyright", "© OpenStreetMap contributors");

// Project the selected portion of the route in local metres. Markers are mapped stops, not vehicle GPS.
function trace(e, stops, current) {
  const shape = directionFor(e).shape.filter(([at]) => at > stops[0].at && at < stops.at(-1).at);
  const pt = (lat, lon) => [(lon - stops[0].lon) * 109200, (stops[0].lat - lat) * 111200];
  const markers = stops.map((s) => pt(s.lat, s.lon));
  const road = [markers[0], ...shape.map(([, lat, lon]) => pt(lat, lon)), markers.at(-1)];
  const points = road.concat(markers),
    xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  const scale = Math.min(276 / Math.max(1, w), 135 / Math.max(1, h));
  const pos = ([u, v]) => [
    Math.round(160 + (u - x - w / 2) * scale),
    Math.round(85 + (v - y - h / 2) * scale),
  ];
  const dots = markers
    .map(([u, v], i) => {
      const [cx, cy] = pos([u, v]);
      const end = i === 0 || i === markers.length - 1;
      return (
        '<circle cx="' +
        cx +
        '" cy="' +
        cy +
        '" r="' +
        (end ? 5 : 2.3) +
        '" fill="' +
        (end ? "#102f58" : "white") +
        '" stroke="' +
        (end ? "white" : "#185cd6") +
        '" stroke-width="1.4"/>'
      );
    })
    .join("");
  const [cx, cy] = pos(markers[current] || markers[0]);
  return (
    '<svg class="bus-trace" viewBox="0 0 320 170" aria-label="Bus route outline" role="img">' +
    '<polyline fill="none" stroke="#185cd6" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" points="' +
    road.map((v) => pos(v).join(",")).join(" ") +
    '"/>' +
    dots +
    '<circle cx="' +
    cx +
    '" cy="' +
    cy +
    '" r="6" stroke="white" stroke-width="2" fill="#078160"/></svg>'
  );
}

export function stopGuide(e, current = 0, live = false) {
  const stops = stopsFor(e);
  if (!stops.length) return "";
  const last = stops.length - 1;
  const stopTime = (i) => clockDay(i === last ? e.end : e.start + stops[i].offset - stops[0].offset);
  const next = Math.min(current + 1, last);
  const progress = live
    ? '<div class="stop-progress" role="status"><small>' +
      (next === last ? "Get ready to get off" : "Next stop") +
      " · " +
      stopTime(next) +
      "</small><strong>" +
      esc(stops[next].name) +
      "</strong><span>" +
      (last - current) +
      (last - current === 1 ? " stop remaining" : " stops remaining") +
      "</span>" +
      '<div class="stop-actions"><button type="button" data-move="-1" ' +
      (current === 0 ? "disabled" : "") +
      ">Previous stop</button>" +
      (next < last ? '<button type="button" data-move="1">Passed this stop</button>' : "") +
      "</div></div>"
    : "";
  const list = stops
    .map(
      (s, i) =>
        "<li " +
        (live && i === current ? 'aria-current="step"' : "") +
        "><time>" +
        stopTime(i) +
        "</time><span>" +
        pin(s) +
        (i === 0
          ? "<small>Board here</small>"
          : i === last
            ? "<small>Get off here</small>"
            : live && i === current
              ? "<small>Last confirmed stop</small>"
              : "") +
        "</span>" +
        (live && i > 0 && i < last && i !== current
          ? '<button type="button" data-at-stop="' + i + '">I’m here</button>'
          : "") +
        "</li>",
    )
    .join("");
  return (
    '<div class="stop-guide"><b>' +
    towards(e) +
    '</b><div class="stop-ends">' +
    pin(stops[0]) +
    " → " +
    pin(stops[last]) +
    "</div>" +
    progress +
    '<details class="stop-list"><summary>Route and stops · ' +
    last +
    (last === 1 ? " stop to ride" : " stops to ride") +
    "</summary>" +
    trace(e, stops, current) +
    "<small>Estimated stop times · " +
    osmCredit +
    "</small><ol>" +
    list +
    "</ol></details></div>"
  );
}

export function transferGuide(r, i) {
  const prev = r.legs[i],
    next = r.legs[i + 1];
  if (!prev || !next || next.mode !== "Bus" || prev.mode !== "Bus") return "";
  const exit = stopsFor(prev).at(-1),
    entry = stopsFor(next)[0];
  const gap = next.start - prev.end,
    walk = Math.ceil(next.walk / 75);
  const same = exit && entry && exit.id === entry.id;
  const wait = gap - walk;
  const buffer = wait - 6;
  let between = same
    ? "Stay at the same mapped stop."
    : next.walk
      ? "Walk about " + next.walk + " m · " + walk + " min"
      : "Check the departure bay.";
  if (exit && entry && !same) {
    const query = new URLSearchParams({
      api: "1",
      origin: coordinate(exit),
      destination: coordinate(entry),
      travelmode: "walking",
    });
    between += " · " + link("https://www.google.com/maps/dir/?" + query, "Walking directions");
  }
  const known = exit && entry;
  const after = stopsFor(next)[1];
  const platform = known && !same ? "Different boarding point · " : "";
  const check = after ? "<small>First stop after boarding · <b>" + esc(after.name) + "</b></small>" : "";
  const later = next.times.find((t) => t > ((next.start % 1440) + 1440) % 1440);
  const title = prev.relation && next.relation ? esc(prev.name) + " → " + esc(next.name) : "Change buses";
  return (
    '<aside class="bus-change"><div class="change-top"><b>' +
    title +
    "</b><span>" +
    gap +
    " min to transfer</span></div>" +
    '<div class="change-row"><time>' +
    clockDay(prev.end) +
    "</time><div>Get off at<br><b>" +
    (exit ? pin(exit) : esc(prev.to)) +
    "</b></div></div>" +
    '<div class="change-row"><time>↓</time><div>' +
    between +
    "</div></div>" +
    '<div class="change-row"><time>' +
    clockDay(prev.end + walk) +
    "</time><div>" +
    platform +
    "Wait at<br><b>" +
    (entry ? pin(entry) : esc(next.from)) +
    "</b></div></div>" +
    '<div class="change-row"><time>' +
    clockDay(next.start) +
    "</time><div>Board <b>" +
    (next.relation ? towards(next) : "Demo bus · Towards " + esc(next.to)) +
    "</b>" +
    check +
    "</div></div>" +
    "<small>Planned wait · " +
    wait +
    " min · Includes 6 min for transfers.</small>" +
    (buffer <= 2 ? '<small class="tight">Tight connection. Check the next departure.</small>' : "") +
    "<small>" +
    (later != null ? "Following bus · " + clock(later) : "Last bus of the day") +
    " · Simulated times</small>" +
    "<small>" +
    (known
      ? "Check signs at the stop. Walking distances are estimates."
      : "Demo connection. Exact boarding locations are unavailable.") +
    "</small></aside>"
  );
}

export function routePicker() {
  return (
    '<details class="bus-picker"><summary>HCMC bus lines · 04, 20, 65, 152</summary>' +
    '<div class="line-options">' +
    directions
      .map(
        (d, i) =>
          '<button data-pattern="' +
          i +
          '" type="button"><b>' +
          d.line +
          "</b><span>" +
          esc(d.stops[0].station) +
          " → " +
          esc(d.stops.at(-1).station) +
          "</span></button>",
      )
      .join("") +
    "</div>" +
    '<button class="bus-example" type="button" id="tryChange">Try a transfer · An Sương → Bình Khánh</button></details>' + directoryPanel()
  );
}
export function bindPicker(selectPair) {
  bindDirectory(selectPair);
  document.querySelectorAll("[data-pattern]").forEach(
    (b) =>
      (b.onclick = () => {
        const d = directions[+b.dataset.pattern];
        selectPair(d.stops[0].station, d.stops.at(-1).station, d.line);
      }),
  );
  if ($("tryChange"))
    $("tryChange").onclick = () => selectPair("Bến xe An Sương", "Bến xe buýt Bình Khánh", "");
}
