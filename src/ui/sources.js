import { coveredFare } from "../core/pricing.js";
import { changeDate, SAIGON_TERMINAL } from "../core/state.js";
import { esc } from "../core/format.js";
import references from "../../data/references.json" with { type: "json" };
const { primary: ROUTE_SOURCES, additional: EXTRA_SOURCE } = references;
const sourceNote =
  "Reference data are snapshots, not real-time quotes / availability. Calculations exclude demand-based pricing, tolls and unknown waiting.";

// Date-scoped demo rules, with route-specific evidence rather than global fares.
const busEvidence = [
  ["Operating window · 2025", ROUTE_SOURCES.bus20.url],
  [
    "Fare support · 2026",
    "https://tphcm.cdnchinhphu.vn/document/2026/10/6/092026nq-hdnd-17912532326461067203155.pdf#page=5",
  ],
  [
    "Fare support · 2027",
    "https://dangcongsan.vn/boxaydung/tin-tuc-hoat-dong/tp.hcm-mien-ve-xe-buyt-toan-thanh-pho-trong-nam-2027.html",
  ],
];

function busReference(e) {
  if (e.name !== "Bus 20") return "";
  return (
    '<aside class="service-facts"><b>Bus 20 · ' +
    (coveredFare(changeDate(e.start)) ? "Fare covered" : "Reference fare only") +
    "</b><p>" +
    (e.from === SAIGON_TERMINAL ? "04:20 – 21:15" : "04:20 – 20:00") +
    " · 16.93 km · 50 min</p><small>2025 operating window. Intermediate departures are simulated. Check before travel.</small><details><summary>Sources</summary>" +
    busEvidence
      .map(
        ([text, url]) => '<a target="_blank" rel="noopener noreferrer" href="' + url + '">' + text + " ↗</a>",
      )
      .join("") +
    "</details></aside>"
  );
}

function sourceLink(r) {
  if (r.legs.some((e) => e.estimated || e.name.startsWith("Demo")) || r.provider === "Demo coach") return "";
  const s = ROUTE_SOURCES[r.source] || EXTRA_SOURCE[r.source];
  if (r.source === "grab2026" && !r.legs.some((e) => e.mode === "Ride")) return "";
  return s
    ? '<a href="' +
        esc(s.url) +
        '" target="_blank" rel="noopener noreferrer" class="prooflink">Source · ' +
        esc(s.label) +
        "</a>"
    : "";
}

function sourceBadge(r) {
  return r.basis === "published"
    ? '<span class="tag green">Published corridor</span>'
    : r.basis === "scenario"
      ? '<span class="tag orange">Simulation</span>'
      : '<span class="tag">Fare estimate</span>';
}

export { busReference, sourceLink, sourceBadge };
