import { stopGuide, transferGuide } from "./transit.js";
import { findPlace, isOnline } from "../core/search.js";
import { roadStops, landmarks } from "../core/catalog.js";
import { state, browserSaved } from "../core/state.js";
import { progressBanner, sameTrip, stored, archive } from "../trips/history.js";
import { cityArt, vehicleArt, modeIcon, btn } from "./common.js";
import { navIcon, empty, timeline, tripBreakdown } from "./results.js";
import { favoriteLines } from "../trips/bus.js";
import { esc, clockDay, money, dur } from "../core/format.js";
import { service, legProvider, vehicleChoice } from "./providers.js";
import { busReference, sourceLink } from "./sources.js";
import { activeRoute } from "./navigation.js";
import { bookingShortcuts } from "./booking.js";
import { selectedSeat } from "../trips/coach.js";
import { calendarControl } from "../trips/calendar.js";
import { bookingHistory, cancelledList } from "../trips/receipts.js";
import { fieldLogUI } from "../trips/observations.js";
const samples = [
  ["Ga Sài Gòn", "Chợ Bến Thành"],
  ["TP. Hồ Chí Minh", "Bãi Sau"],
  ["TP. Hồ Chí Minh", "Bến Ninh Kiều"],
];
const picks = () =>
  samples
    .map(
      ([a, b]) =>
        '<button class="pick" data-pair="' + a + "|" + b + '">' + a + " → " + b + " <b>›</b></button>",
    )
    .join("");
function pageHome() {
  const recent = state.history.filter(
    (r) => (roadStops.has(r.a) || isOnline(r.aPlace)) && (roadStops.has(r.b) || isOnline(r.bPlace)),
  );
  return (
    progressBanner() +
    '<div class="home-intro">' +
    cityArt("city") +
    "<h1>Where to?</h1><p>" +
    "Compare routes, fares and travel times</p>" +
    '<button id="homePlan">' +
    navIcon("search") +
    "<span>Plan my journey</span><span>→</span></button></div>" +
    '<div class="mode-rack">' +
    ["Ride", "Bus", "Coach"]
      .map(
        (m, i) =>
          '<button data-focus="' +
          m +
          '">' +
          vehicleArt(m) +
          "<strong>" +
          ["Ride", "Bus", "Coach"][i] +
          "</strong></button>",
      )
      .join("") +
    "</div>" +
    favoriteLines() +
    (recent.length
      ? '<h2>Recent searches</h2><div class="home-list">' +
        recent
          .slice(0, 3)
          .map(
            (r) =>
              '<button data-recent="' +
              state.history.indexOf(r) +
              '">' +
              '<span class="pin-art"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/></svg></span><span><b>' +
              esc(r.b) +
              "</b><small>From " +
              esc(r.a) +
              "</small></span><span>›</span></button>",
          )
          .join("") +
        "</div>"
      : '<h2>Explore southern Vietnam</h2><div class="home-list">' +
        landmarks
          .map(
            (n) =>
              '<button data-place="' +
              n +
              '"><span class="pin-art"><svg viewBox="0 0 24 24"><path d="M12 22S4 14 4 10a8 8 0 1 1 16 0q0 4-8 12Z"/><circle cx="12" cy="10" r="3"/></svg></span><span><b>' +
              n +
              "</b><small>" +
              esc(findPlace(n)?.detail || "Vietnam") +
              "</small></span><span>›</span></button>",
          )
          .join("") +
        "</div>")
  );
}

const summary = () =>
  '<p class="hint">' +
  esc(state.a) +
  " → " +
  esc(state.b) +
  "<br>" +
  esc(state.tripDate) +
  " · " +
  state.people +
  (state.people === 1 ? " passenger · " : " passengers · ") +
  (state.timeMode === "depart" ? "Depart at " : "Arrive by ") +
  esc(state.time) +
  (state.timeMode === "depart" && state.deadline ? " · Arrive by " + esc(state.deadline) : "") +
  "</p>";
function directions(leg) {
  if (leg.name !== "Car") return "";
  const a = findPlace(leg.from),
    b = findPlace(leg.to);
  if (!a || !b) return "";
  const query = new URLSearchParams({
    api: "1",
    origin: a.lat + "," + a.lon,
    destination: b.lat + "," + b.lon,
    travelmode: "driving",
    avoid: "ferries",
  });
  return (
    '<p class="hint credits"><a class="directions" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?' +
    esc(query) +
    '">Check directions in Google Maps ↗</a></p>'
  );
}
function legText(e, i, r) {
  const gap = e.start - (i ? r.legs[i - 1].end : r.start);
  return (
    '<section class="leg"><b class="mode-heading">' +
    modeIcon(e.name === "Motorbike" ? "Motorbike" : e.mode) +
    "<span>" +
    clockDay(e.start) +
    " · " +
    esc(service(e)) +
    "</span></b><p>" +
    esc(e.from) +
    " → " +
    esc(e.to) +
    "</p><small>" +
    (gap ? "Access and waiting " + gap + " min · " : "") +
    e.min +
    " min travel · " +
    e.km.toFixed(1) +
    " km · " +
    money(e.cost) +
    (e.walk && e.mode !== "Walk" ? " · " + e.walk + " m walking" : "") +
    "</small>" +
    (e.road
      ? '<aside class="service-facts"><b>OSRM · ' +
        esc(e.road.date) +
        "</b><p>Road access offsets · " +
        e.road.offsets.map((x) => esc(x) + " m").join(" / ") +
        "</p><small>Driving time excludes traffic. Check pick-up and drop-off points.</small></aside>"
      : "") +
    (e.name === "FUTA"
      ? '<p class="hint credits"><a href="https://futabus.vn/" target="_blank" rel="noopener noreferrer">FUTA ↗</a> · Reference fare · Simulated departure</p>'
      : "") +
    stopGuide(e) +
    directions(e) +
    busReference(e) +
    legProvider(e, i, r) +
    vehicleChoice(r, i) +
    "</section>"
  );
}
function pageDetail() {
  const r = activeRoute();
  if (!r) return empty();
  return (
    '<div class="section-kicker">Trip details</div><h1>' +
    clockDay(r.start) +
    " → " +
    clockDay(r.end) +
    "</h1>" +
    summary() +
    timeline(r) +
    bookingShortcuts(r) +
    tripBreakdown(r) +
    btn(sameTrip(r) ? "Resume journey" : "Start journey", "startTrip", "full") +
    '<div class="pcard"><strong>' +
    money(r.cost) +
    " · " +
    dur(r.duration) +
    '</strong><p class="hint">' +
    r.km.toFixed(1) +
    " km · Walk " +
    r.walk +
    " m</p>" +
    '<p class="hint">Estimated fares and times. Confirm availability with the operator.</p>' +
    r.legs.map((e, i) => legText(e, i, r) + transferGuide(r, i)).join("") +
    "</div>" +
    '<div class="btnrow">' +
    (r.coach
      ? btn(
          selectedSeat(r) ? "Seat " + selectedSeat(r).seat + " · Change seats" : "Choose seats",
          "toCoach",
          "ghost small",
        )
      : "") +
    btn("Save trip", "saveTrip", "ghost small") +
    btn("Back", "backResults", "ghost small") +
    "</div>" +
    calendarControl(r) +
    "<details><summary>Data and estimates</summary><p>HCMC lines 04, 20, 65 and 152 use OpenStreetMap stops. Other bus stops are illustrative. Departures, connections and waits are simulated. FUTA HCMC–Đà Lạt uses a reference fare and duration. Only the fare is referenced for FUTA HCMC–Cần Thơ. Kumho uses an older estimate. The same schedule applies daily. Ride fares use an HCMC model across all locations. Check actual services before traveling.</p>" +
    sourceLink(r) +
    "</details>"
  );
}

function pageSaved() {
  return (
    '<div class="section-kicker">Trips</div><h1>Saved and recent</h1><p class="hint">' +
    (browserSaved && stored ? "Stored in this browser." : "Some changes are saved in this tab only.") +
    "</p>" +
    progressBanner() +
    favoriteLines() +
    bookingHistory() +
    cancelledList() +
    archive() +
    "<h2>Saved</h2>" +
    (state.saved.length
      ? state.saved
          .map(
            (r, i) =>
              '<div class="pcard"><strong>' +
              esc(r.a) +
              " → " +
              esc(r.b) +
              '</strong><p class="hint">' +
              esc(r.routeName) +
              " · " +
              esc(r.tripDate || "undated") +
              " · " +
              esc(r.time) +
              '</p><div class="split"><button class="pbutton ghost small" data-open="' +
              i +
              '">Open</button><button class="pbutton danger small" data-del="' +
              i +
              '">Delete</button></div></div>',
          )
          .join("")
      : '<div class="pcard"><p class="hint">No saved trips yet.</p></div>') +
    "<h2>Recent searches</h2>" +
    (state.history.length
      ? state.history
          .slice(0, 5)
          .map(
            (r, i) =>
              '<button type="button" class="pcard recent" data-recent="' +
              i +
              '"><b>' +
              esc(r.a) +
              " → " +
              esc(r.b) +
              '</b><div class="hint">' +
              esc(r.tripDate || "") +
              " " +
              esc(r.time) +
              "</div></button>",
          )
          .join("")
      : '<p class="hint">No recent searches.</p>')
  );
}

function pagePrefs() {
  return (
    '<div class="section-kicker">Personalize</div><h1>Preferences</h1><p class="hint">Customize Balanced ranking. Your ratings also affect recommendations.</p><div class="pcard"><label class="field-label">Prioritize cost · <b id="costValue">' +
    state.pref.cost +
    '</b></label><input id="costSlider" class="range" type="range" min="0" max="100" value="' +
    state.pref.cost +
    '"><label class="field-label">Prioritize time · <b id="speedValue">' +
    state.pref.speed +
    '</b></label><input id="speedSlider" class="range" type="range" min="0" max="100" value="' +
    state.pref.speed +
    '"><div class="prefline"><div><b>Less walking</b><p>Prefer shorter walks</p></div><input class="switch" type="checkbox" id="prefWalk" ' +
    (state.pref.walk ? "checked" : "") +
    '></div><div class="prefline"><div><b>Fewer transfers</b><p>Prefer fewer legs</p></div><input class="switch" type="checkbox" id="prefTransfers" ' +
    (state.pref.transfers ? "checked" : "") +
    '></div><div class="prefline"><div><b>Larger text</b><p>Increase text size</p></div><input class="switch" type="checkbox" id="prefLarge" ' +
    (state.pref.largeText ? "checked" : "") +
    "></div></div>" +
    btn("Apply", "applyPrefs", "full") +
    '<h2>Ratings</h2><div class="pcard"><p class="hint">' +
    (state.reviews.length ? state.reviews.length + " ratings on this device." : "No ratings yet.") +
    '</p></div><div class="alert">Ratings stay on this device and affect ranking. GPS tracking is off.</div>' +
    fieldLogUI() +
    '<details class="more"><summary>About TravelHub</summary>' +
    '<p class="hint credits">Place data from <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> via all-the-cities (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY</a>), adapted for offline search. Road distances from OSRM and addresses from Photon use <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>. Coordinates and fares are approximate.</p>' +
    "</details>"
  );
}

export { summary, picks, pageHome, pageDetail, pageSaved, pagePrefs };
