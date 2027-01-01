import { state } from "./state.js";
import HCMC_GRAB_2026 from "../../data/fares.json" with { type: "json" };
function estimatedGrabFare(kind, km, mins) {
  const p = HCMC_GRAB_2026[kind];
  return Math.round((p.base + Math.max(0, km - 2) * p.km + Math.max(0, mins - 4) * p.time) / 1000) * 1000;
}

const coveredFare = (day) => day >= "2026-07-01" && day <= "2027-12-31";

function quoteFor(e, quotes) {
  const q = quotes?.[e.key];
  return e.mode === "Ride" &&
    q &&
    q.date === state.tripDate &&
    q.people === state.people &&
    Number.isInteger(q.price) &&
    q.price > 0 &&
    Number.isInteger(q.pickup) &&
    q.pickup >= 0 &&
    q.pickup <= 120
    ? { cost: q.price, pickup: q.pickup, quoted: true }
    : {};
}

function groupFare(leg, people) {
  return leg.cost * (leg.mode === "Ride" ? Math.ceil(people / 3) : people);
}
export { estimatedGrabFare, groupFare, quoteFor, coveredFare };
