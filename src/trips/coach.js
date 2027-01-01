import { changeDate, state } from "../core/state.js";
import { clock, money, clockDay, esc } from "../core/format.js";
import { seatBlocked, bookedLeg } from "./receipts.js";
import { activeRoute } from "../ui/navigation.js";
import { btn } from "../ui/common.js";
import { service, tripServices } from "../ui/providers.js";
import { sourceBadge, sourceLink } from "../ui/sources.js";
import { bookingButton } from "../ui/booking.js";
function tripKey(r) {
  return [
    r?.coach ? changeDate(r.coach.start) : state.tripDate,
    r?.coach?.key,
    clock(r?.coach?.start || 0),
    state.people,
  ].join("|");
}
function selectedSeat(r) {
  if (!r?.coach) return null;
  const item = state.seatByJourney[tripKey(r)];
  if (!item || typeof item.seat !== "string") return null;
  return item.seat.split(", ").some((n) => seatBlocked(r.coach, +n - 1)) ? null : item;
}

// Group preference: fewer rows, then fewer splits at the aisle, then proximity.
function seatSuggestion(e, people) {
  let score = Infinity,
    best = [];
  function visit(start, pick) {
    if (pick.length === people) {
      const rows = pick.map((x) => Math.floor(x / 4)),
        cols = pick.map((x) => x % 4);
      const rank =
        people === 1
          ? Number(![0, 3].includes(cols[0]))
          : (rows.at(-1) - rows[0]) * 100 +
            new Set(pick.map((x) => Math.floor(x / 2))).size * 10 +
            Math.max(...cols) -
            Math.min(...cols);
      if (rank < score) {
        score = rank;
        best = pick;
      }
      return;
    }
    for (let k = start; k < 16; k++) if (!seatBlocked(e, k)) visit(k + 1, [...pick, k]);
  }
  visit(0, []);
  const note = !best.length
    ? "Too few seats. Choose another departure."
    : people === 1
      ? score
        ? "Only aisle seats available."
        : "Window seat selected."
      : score >= 100
        ? "Nearest available seats in different rows."
        : score >= 20
          ? "Same row, across the aisle."
          : "Side by side.";
  return { seats: best.map((x) => String(x + 1)), note };
}

function coachInfo(r) {
  const c = r.coach,
    per = c.cost / state.people;
  const rows = [
    ["Fare per person", money(per) + " (estimate)"],
    ["Pick-up point", c.from + " · arrive by " + clock(c.start - 15)],
    ["Departure", clockDay(c.start)],
    ["Drop-off", c.to + " · " + clockDay(c.end)],
    ["Vehicle", "Limousine, 16 seats (illustrative)"],
  ];
  return (
    '<div class="pcard"><dl class="kv">' +
    rows.map(([k, v]) => "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>").join("") +
    '</dl><p class="hint">Pick-up point, vehicle and fare are illustrative, not from the operator.</p></div>'
  );
}

function pageCoach() {
  const r = activeRoute();
  if (!r || !r.modes.includes("Coach"))
    return "<h1>Choose a coach route first</h1>" + btn("Back to results", "backResults", "ghost full");
  const seatInfo = selectedSeat(r);
  return (
    '<div class="section-kicker">Coach</div><h1>' +
    esc(service(r.coach)) +
    " · " +
    clock(r.coach.start) +
    " · " +
    changeDate(r.coach.start) +
    '</h1><p class="hint">' +
    esc(state.a) +
    " → " +
    esc(state.b) +
    " · " +
    esc(state.tripDate) +
    '</p><div class="pcard">' +
    sourceBadge(r) +
    "<h3>" +
    esc(tripServices(r)) +
    '</h3><div class="metrics"><div><strong>' +
    r.duration +
    ' min</strong><p class="hint">Estimated duration</p></div><div><strong>' +
    money(r.cost) +
    '</strong><p class="hint">Estimated total</p></div></div><p class="source-note">' +
    esc(r.caveat) +
    "</p>" +
    sourceLink(r) +
    "</div><h2>Service details</h2>" +
    coachInfo(r) +
    bookingButton(r.coach, r.legs.indexOf(r.coach)) +
    (bookedLeg(r.coach)
      ? '<div class="pcard"><strong>Saved seats · ' +
        esc(bookedLeg(r.coach).seats) +
        '</strong><p class="hint">Cancel this demo booking to change seats.</p></div>'
      : '<h2>Choose demo seats</h2><div class="pcard"><p class="hint">Select ' +
        state.people +
        (state.people === 1 ? " seat" : " seats") +
        '. Seats are saved separately for each departure.</p><div class="seatgrid">' +
        Array.from({ length: 16 }, (_, i) => {
          const seat = "" + (i + 1),
            taken = seatBlocked(r.coach, i);
          return (
            '<button class="' +
            (taken ? "taken" : state.seat?.split(", ").includes(seat) ? "chosen" : "") +
            '" data-seat="' +
            seat +
            '" ' +
            (taken ? "disabled" : "") +
            ">" +
            seat +
            "</button>" +
            (i % 4 === 1 ? '<span class="aisle"></span>' : "")
          );
        }).join("") +
        '</div><p class="hint">' +
        (seatInfo && seatInfo.seat === state.seat
          ? "Saved seats · " + esc(seatInfo.seat)
          : state.seat
            ? "Selected seats · " + esc(state.seat)
            : "Select an available seat.") +
        "</p>" +
        btn("Save seats", "book", "full") +
        '</div><div class="alert">Simulation only. No seats are reserved or tickets purchased.</div>') +
    btn("Details", "coachBack", "ghost full")
  );
}

export { selectedSeat, tripKey, seatSuggestion, pageCoach };
