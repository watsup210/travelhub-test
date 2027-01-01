import { state } from "../core/state.js";
import { esc, clockDay, money, $, dur } from "../core/format.js";
import { bookedLeg, bookingKey } from "../trips/receipts.js";
import { sameTrip, completed, run } from "../trips/history.js";
import { allRoutes } from "../core/planner.js";
import { toast, modeIcon } from "./common.js";
import { activeRoute, renderPage } from "./navigation.js";
import operators from "../../data/providers.json" with { type: "json" };
// Operator examples are presentation choices. Existing timed coach services
// are actual route objects in the simulation, never a relabelled itinerary.
const rideBrands = ["Grab", "Xanh SM", "be"];
function rideBrand(e) {
  const pick = state.brands?.[e.key] || state.rideDefault;
  return rideBrands.includes(pick) ? pick : "Grab";
}
function service(e) {
  if (e.mode === "Ride") return rideBrand(e) + " · " + e.name;
  if (e.mode === "Coach") {
    if (e.name === "FUTA") return "Phương Trang (FUTA)";
    if (e.name === "Demo coach") return "HubCoach · Demo";
    return e.name;
  }
  if (e.mode === "Bus") {
    if (e.name === "Bus 20") return "Bus 20 · Transport 26";
    const n = [e.from, e.to].join(" ");
    const brand = /Hà Nội|Giáp Bát|Mỹ Đình|Hồ Gươm|Nội Bài/.test(n)
      ? "Transerco"
      : /Sài Gòn|Bình Khánh|Bến Thành|TP. Hồ Chí Minh|Miền Tây/.test(n)
        ? "SaigonBus"
        : "HubBus";
    return brand + " · " + (e.name === "Bus 20" ? "Bus 20" : "Demo bus");
  }
  return e.name;
}
function tripServices(r) {
  return r.legs.map(service).join(" → ");
}
function brandButtons(current, index) {
  return (
    '<div class="brands" role="group" aria-label="Ride provider">' +
    rideBrands
      .map(
        (name, k) =>
          '<button type="button" data-leg="' +
          index +
          '" data-brand="' +
          k +
          '" aria-pressed="' +
          (current === name) +
          '">' +
          name +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function providerTools(rows) {
  if (!rows.length) return "";
  const rides = !Object.keys(state.quotes || {}).length && rows.some((r) => r.modes.includes("Ride"));
  const coaches = new Map();
  for (const r of rows) if (r.coach && !coaches.has(service(r.coach))) coaches.set(service(r.coach), r);
  const alternatives = Array.from(coaches.entries())
    .map(
      ([label, r]) =>
        '<button class="providerRow" data-route="' +
        esc(r.id) +
        '"><strong>' +
        esc(label) +
        "</strong><small>" +
        clockDay(r.coach.start) +
        " · " +
        money(r.cost) +
        " ›</small></button>",
    )
    .join("");
  return (
    '<details id="providers" class="more"><summary>Transport providers</summary>' +
    (rides
      ? "<b>Ride preference</b>" +
        brandButtons(state.rideDefault || "Grab", -1) +
        '<p class="hint">All ride brands use the same fare and time model.</p>'
      : "") +
    (alternatives
      ? '<b>Coach options</b><p class="hint">First match per operator · coach departure and total trip fare</p>' +
        alternatives
      : "") +
    '<p class="hint">Brand examples only. HubBus and HubCoach are fictional. No live availability.</p></details>'
  );
}
function legProvider(e, i, r) {
  if (e.mode === "Walk" || (eligible(e) && bookedLeg(e))) return "";
  if (e.mode === "Ride" && !sameTrip(r) && !Object.keys(state.quotes || {}).length)
    return brandButtons(rideBrand(e), i);
  if (e.mode === "Coach" && !sameTrip(r)) {
    const choices = new Map();
    for (const x of allRoutes()) {
      const c = x.coach;
      if (!c || c.from !== e.from || c.to !== e.to || c.name === e.name || choices.has(c.name)) continue;
      choices.set(c.name, x);
    }
    if (choices.size)
      return (
        '<p class="hint">Alternative coach · full journey</p>' +
        [...choices.values()]
          .map(
            (x) =>
              '<button class="providerRow" data-route="' +
              esc(x.id) +
              '"><strong>' +
              esc(service(x.coach)) +
              "</strong><small>" +
              clockDay(x.start) +
              " → " +
              clockDay(x.end) +
              " · " +
              money(x.cost) +
              " ›</small></button>",
          )
          .join("")
      );
  }
  return "";
}
function bindProviders(root) {
  root.querySelectorAll("[data-brand]").forEach(
    (el) =>
      (el.onclick = () => {
        const y = root.scrollTop,
          index = Number(el.dataset.leg),
          name = rideBrands[Number(el.dataset.brand)];
        if (Object.keys(state.quotes || {}).length) {
          toast("Start a new search to reset custom quotes.");
          return;
        }
        if (index < 0) {
          state.rideDefault = name;
          state.brands = {};
        } else {
          const leg = activeRoute().legs[index];
          state.brands = { ...state.brands, [leg.key]: name };
        }
        renderPage();
        if (index < 0) $("providers").open = true;
        root.scrollTop = y;
      }),
  );
}

function reviewOperator(e) {
  if (e.mode === "Walk") return "";
  return e.mode === "Ride" ? rideBrand(e) : e.mode === "Coach" ? operators[e.name].title : service(e);
}
function reviewStats(name) {
  const data = completed
    .map((t) => t.feedback?.[name])
    .filter((s) => Number.isInteger(s) && s >= 1 && s <= 5);
  return data.length
    ? (data.reduce((a, b) => a + b, 0) / data.length).toFixed(1) + " ★ (" + data.length + ")"
    : "";
}
function personalScores(r) {
  const scores = [...new Set(r.legs.map(reviewOperator))].filter((n) => n && reviewStats(n));
  return scores.length
    ? '<small class="my-ratings">Your ratings · ' +
        scores.map((n) => esc(n) + " " + reviewStats(n)).join(" · ") +
        "</small>"
    : "";
}
function providerReviews() {
  const trip = completed.find((t) => t.id === run?.id);
  const names = [...new Set(trip?.legs.map((l) => l.operator).filter(Boolean))];
  return names.length
    ? '<details class="more"><summary>Rate providers (optional)</summary>' +
        names
          .map(
            (n) =>
              '<label class="feedback">' +
              esc(n) +
              ' <select data-feedback="' +
              esc(n) +
              '"><option value="">Skip</option>' +
              [5, 4, 3, 2, 1].map((x) => '<option value="' + x + '">' + x + " ★</option>").join("") +
              "</select></label>",
          )
          .join("") +
        "</details>"
    : "";
}

function eligible(e) {
  return e && (e.mode === "Ride" || e.mode === "Coach");
}
function operatorId(e) {
  return e.mode === "Coach" ? e.name : rideBrand(e);
}
function providerLink(brand) {
  if (!Object.hasOwn(operators, brand) || !operators[brand].url) return "";
  const label =
    brand === "FUTA" || brand === "Kumho Samco"
      ? "Visit " + brand + " website"
      : "Get " + (brand === "Xanh SM" ? "Green SM" : brand) + " app";
  return (
    '<a class="visit" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" href="' +
    operators[brand].url +
    '">' +
    esc(label) +
    " ↗</a>"
  );
}
function rideProduct(e, brand) {
  const vehicle = e.name === "Motorbike" ? "Bike" : "Car";
  return (brand === "Xanh SM" ? "Green SM " : brand) + vehicle + (state.people > 3 ? " × 2" : "");
}

// Compare the same ride leg on otherwise identical paths. Group and safety
// rules are already enforced in allRoutes(). Do not carry a quote to a new vehicle.
function vehicleChoice(r, i) {
  const e = r.legs[i];
  if (e.mode !== "Ride" || sameTrip(r) || bookedLeg(e) || e.quoted) return "";
  const other = allRoutes().find(
    (x) =>
      x.legs.length === r.legs.length &&
      x.legs.every((l, j) =>
        j === i
          ? l.mode === "Ride" && l.name !== e.name && l.from === e.from && l.to === e.to
          : l.key === r.legs[j].key &&
            (!eligible(l) || !bookedLeg(r.legs[j]) || bookingKey(l) === bookingKey(r.legs[j])),
      ),
  );
  if (!other) return "";
  const alt = other.legs[i];
  return (
    '<button class="vehicle-pick" data-alternate="' +
    esc(other.id) +
    '" data-vehicle="' +
    i +
    '">' +
    modeIcon(alt.name === "Car" ? "Ride" : alt.name) +
    "<span>Switch to " +
    esc(alt.name) +
    "<small>Full journey · " +
    money(other.cost) +
    " · " +
    dur(other.duration) +
    "</small></span><span>›</span></button>"
  );
}

export {
  providerTools,
  service,
  personalScores,
  reviewOperator,
  eligible,
  operatorId,
  providerLink,
  tripServices,
  operators,
  rideProduct,
  rideBrands,
  providerReviews,
  legProvider,
  vehicleChoice,
  rideBrand,
  bindProviders,
};
