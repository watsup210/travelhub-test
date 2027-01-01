import { read, write } from "../core/storage.js";
import { esc, clock, inDay, money } from "../core/format.js";
import { today, reopenSaved, planState } from "./history.js";
import { renderPage, activeRoute } from "../ui/navigation.js";
import { toast } from "../ui/common.js";
import { state, changeDate } from "../core/state.js";
import { operatorId, providerLink, tripServices, eligible } from "../ui/providers.js";
import { tripKey, selectedSeat } from "./coach.js";
import { showBooking } from "../ui/booking.js";
// A receipt carries a copy of the complete selected itinerary. Other confirmed
// legs are linked by their exact departure, even when another search is open.
const voidKey = "th-v5-cancelled";
let cancelled = read(voidKey, []).filter((x) => x.key && x.date);
function cancelledList() {
  if (!cancelled.length) return "";
  return (
    '<details class="more"><summary>Cancelled demos · ' +
    cancelled.length +
    "</summary>" +
    cancelled
      .map(
        (x, i) =>
          '<div class="old-demo"><b>' +
          esc(x.name) +
          "</b><p>" +
          esc(x.from) +
          " → " +
          esc(x.to) +
          "</p><small>" +
          esc(x.date) +
          " · " +
          esc(x.time) +
          (x.seats ? " · Seat " + esc(x.seats) : "") +
          '</small><div class="btnrow">' +
          (x.date >= today()
            ? '<button class="pbutton ghost small" data-restore="' + i + '">Restore demo</button>'
            : "") +
          '<button class="pbutton ghost small" data-forget="' +
          i +
          '">Delete</button></div></div>',
      )
      .join("") +
    "</details>"
  );
}
function deleteVoid(key) {
  cancelled = cancelled.filter((x) => x.key !== key);
  return write(voidKey, cancelled);
}
function bookActions(root) {
  root.querySelectorAll("[data-receipt]").forEach(
    (b) =>
      (b.onclick = () => {
        const x = demoBookings[+b.dataset.receipt];
        if (x?.plan) reopenSaved(x.plan);
      }),
  );
  root.querySelectorAll("[data-forget]").forEach(
    (b) =>
      (b.onclick = () => {
        if (!b.dataset.ask) {
          b.dataset.ask = 1;
          b.textContent = "Confirm deletion";
          return;
        }
        const ok = deleteVoid(cancelled[+b.dataset.forget].key);
        renderPage();
        if (!ok) toast("Changed in this tab only");
      }),
  );
  root.querySelectorAll("[data-restore]").forEach(
    (b) =>
      (b.onclick = () => {
        const x = cancelled[+b.dataset.restore];
        if (!x || x.date < today() || demoBookings.some((d) => d.key === x.key)) return;
        if (x.seatKey) {
          const current = state.seatByJourney[x.seatKey];
          if (
            (current && current.seat !== x.seats) ||
            x.seats.split(", ").some((n) => occupiedByOtherGroup(x.seatKey, n))
          ) {
            toast("Seats changed. Review the new selection first.");
            return;
          }
          state.seatByJourney[x.seatKey] = { seat: x.seats, provider: x.brand };
        }
        demoBookings.unshift(x);
        const ok = [storeDemos(), deleteVoid(x.key), write("th11-seats", state.seatByJourney)].every(Boolean);
        renderPage();
        toast(ok ? "Demo restored" : "Saved in this tab only");
      }),
  );
}

const bookingStore = "travelhub-demo-bookings-4";
let bookingsTemporary = false;
let demoBookings = read(bookingStore, []).filter((x) => typeof x.key === "string");
function storeDemos() {
  bookingsTemporary = !write(bookingStore, demoBookings);
  return !bookingsTemporary;
}

function bookingKey(e, id = operatorId(e)) {
  return JSON.stringify([
    e.from,
    e.to,
    changeDate(e.start),
    clock(e.start),
    e.name,
    id,
    state.people,
    ...(e.quoted ? [e.cost, e.prep] : []),
  ]);
}
function bookedLeg(e) {
  return demoBookings.find((x) => x.key === bookingKey(e));
}
function occupiedByOtherGroup(seatKey, n) {
  const departure = seatKey.slice(0, seatKey.lastIndexOf("|"));
  return demoBookings.some(
    (d) =>
      d.seatKey &&
      d.seatKey !== seatKey &&
      d.seatKey.slice(0, d.seatKey.lastIndexOf("|")) === departure &&
      d.seats.split(", ").includes(String(n)),
  );
}
function seatBlocked(c, i) {
  return (
    (i + Math.floor(inDay(clock(c.start)) / 60) + c.key) % 5 === 0 ||
    occupiedByOtherGroup(tripKey({ coach: c }), i + 1)
  );
}
function setDemoSeats(r, seats) {
  const key = tripKey(r);
  const old = selectedSeat(r)?.seat;
  if (old !== seats) demoBookings = demoBookings.filter((x) => x.key !== bookingKey(r.coach));
  if (seats) state.seatByJourney[key] = { seat: seats, provider: r.provider };
  else delete state.seatByJourney[key];
  state.seat = seats || null;
  const ok = write("th11-seats", state.seatByJourney);
  return storeDemos() && ok;
}

function bookingHistory() {
  if (!demoBookings.length) return "";
  return (
    "<h2>Demo bookings</h2>" +
    (bookingsTemporary ? '<p class="hint">Saved in this tab only</p>' : "") +
    demoBookings
      .map(
        (x, i) =>
          '<div class="pcard receipt"><b>' +
          esc(x.name) +
          "</b><p>" +
          esc(x.from) +
          " → " +
          esc(x.to) +
          "</p><small>" +
          esc(x.date) +
          " · " +
          esc(x.time) +
          " · " +
          Number(x.people) +
          (x.people === 1 ? " passenger" : " passengers") +
          (x.seats ? " · Seat " + esc(x.seats) : "") +
          '</small><div class="receipt-sum">' +
          money(x.cost) +
          '</div><div class="receipt-line">' +
          (x.plan ? '<button class="pbutton ghost small" data-receipt="' + i + '">Open trip</button>' : "") +
          providerLink(x.brand) +
          '<button data-cancel-demo="' +
          i +
          '">Cancel demo</button></div></div>',
      )
      .join("")
  );
}
function removeDemo(item) {
  demoBookings = demoBookings.filter((x) => x.key !== item.key);
  if (item.seatKey && state.seatByJourney[item.seatKey]?.seat === item.seats) {
    delete state.seatByJourney[item.seatKey];
    write("th11-seats", state.seatByJourney);
    if (activeRoute()?.coach && tripKey(activeRoute()) === item.seatKey) state.seat = null;
  }
  cancelled = [item, ...cancelled.filter((x) => x.key !== item.key)].slice(0, 30);
  const ok = write(voidKey, cancelled);
  return storeDemos() && ok;
}
function bookingEvents(root) {
  root
    .querySelectorAll("[data-booking]")
    .forEach((b) => (b.onclick = () => showBooking(+b.dataset.booking, b)));
  root.querySelectorAll("[data-cancel-demo]").forEach(
    (b) =>
      (b.onclick = () => {
        if (!b.dataset.confirm) {
          b.dataset.confirm = "1";
          b.textContent = "Confirm cancellation";
          return;
        }
        const ok = removeDemo(demoBookings[+b.dataset.cancelDemo]);
        renderPage();
        toast(ok ? "Demo cancelled" : "Changed in this tab only");
      }),
  );
}

function syncReceipts(r) {
  const plan = { ...planState(), route: r.id, mode: state.timeMode, routeName: tripServices(r) };
  let changed = false;
  for (const x of demoBookings) {
    if (
      x.plan?.a === state.a &&
      x.plan?.b === state.b &&
      r.legs.some((l) => eligible(l) && x.key === bookingKey(l))
    ) {
      x.plan = plan;
      changed = true;
    }
  }
  if (changed) storeDemos();
}

function rememberReceipt(record) {
  demoBookings = [record, ...demoBookings.filter((x) => x.key !== record.key)];
}
export {
  bookedLeg,
  bookingKey,
  seatBlocked,
  demoBookings,
  bookingsTemporary,
  removeDemo,
  setDemoSeats,
  deleteVoid,
  rememberReceipt,
  storeDemos,
  bookingHistory,
  cancelledList,
  syncReceipts,
  bookActions,
  bookingEvents,
};
