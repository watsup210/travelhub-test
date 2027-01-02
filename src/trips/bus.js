import { stopGuide, transferGuide } from "../ui/transit.js";
import { pinnedSegment, stopsFor } from "../core/transit.js";
import { read, write } from "../core/storage.js";
import { edges } from "../core/network.js";
import { service, eligible, rideBrand } from "../ui/providers.js";
import { modeIcon, toast } from "../ui/common.js";
import { esc, clockDay, $, clock, dur, money } from "../core/format.js";
import { state, changeDate } from "../core/state.js";
import { run, sameTrip, checkpoint } from "./history.js";
import { paths } from "../core/routing.js";
import { bookedLeg, bookingKey, syncReceipts } from "./receipts.js";
import { plan, withinLimits, allRoutes } from "../core/planner.js";
import { activeRoute, renderPage, wire } from "../ui/navigation.js";
import { busReference } from "../ui/sources.js";
import { selectedSeat } from "./coach.js";
import { setSelectedPlace, findPlace } from "../core/search.js";
import { chooseMode } from "../ui/search.js";
import { saveCalendar } from "./calendar.js";
import { bindLate } from "./guide.js";
const lineStore = "travelhub-lines-v6";
let lines = read(lineStore, [])
  .map(
    (x) =>
      pinnedSegment(x.key) ||
      edges.find((e) => e.mode === "Bus" && e.from === x.from && e.to === x.to && e.name === x.name),
  )
  .filter(Boolean);
function lineName(e) {
  return e.relation ? e.name : service(e).split(" · ")[0];
}
function favoriteLines() {
  if (!lines.length) return "";
  return (
    '<section class="line-list"><h2>Pinned bus lines</h2>' +
    lines
      .map(
        (e, i) =>
          '<div><button data-line="' +
          i +
          '">' +
          modeIcon("Bus") +
          "<span><strong>" +
          esc(lineName(e)) +
          "</strong><small>" +
          esc(e.from) +
          " → " +
          esc(e.to) +
          '</small></span></button><button data-unpin-line="' +
          i +
          '" aria-label="Unpin line">×</button></div>',
      )
      .join("") +
    "</section>"
  );
}
function focusControl() {
  return state.focusMode
    ? '<button id="focusMode" aria-label="Clear mode filter">Includes ' +
        state.focusMode +
        " <span>×</span></button>"
    : "";
}
function busButton(e, i) {
  return (
    '<button class="line-action" data-bus="' +
    i +
    '" aria-haspopup="dialog">' +
    modeIcon("Bus") +
    "<span>Bus times · " +
    esc(lineName(e)) +
    "<small>" +
    clockDay(e.start) +
    " · " +
    esc(e.from) +
    " → " +
    esc(e.to) +
    '</small></span><span aria-hidden="true">›</span></button>'
  );
}
function busSelectionNotice() {
  if (!Object.keys(state.buses || {}).length) return "";
  return '<button id="clearBus">Selected bus times · Reset</button>';
}
function boardingAction(r, e) {
  if (!e.times || !run) return "";
  return (
    '<button id="boarded" aria-pressed="' +
    (run.boarded === state.step) +
    '">' +
    (run.boarded === state.step ? "On board · Undo" : "I’m on board") +
    "</button>"
  );
}
// Rebuild the whole itinerary before offering a run. Protect confirmed onward services.
function busOptions(r, i) {
  const e = r.legs[i],
    path = paths().find((p) => p.length === r.legs.length && p.every((x, j) => x.key === r.legs[j].key));
  const out = [];
  if (!path) return out;
  const reserved = r.legs.map((x) => eligible(x) && bookedLeg(x));
  const shift = 1440 * Math.floor(e.start / 1440);
  for (const t of e.times) {
    const minute = t + shift;
    const buses = { ...state.buses, [e.key]: minute };
    const next = plan(path, state.slot, state.quotes, buses);
    if (!withinLimits(next)) continue;
    if (reserved.some((b, k) => b && bookingKey(next.legs[k]) !== b.key)) continue;
    out.push({ minute, next, buses });
  }
  return out;
}
function showBus(i, trigger) {
  const r = activeRoute(),
    e = r?.legs[i];
  if (e?.mode !== "Bus" || $("busDialog")) return;
  const locked = state.page === "live" || sameTrip(r);
  const opts = locked ? [] : busOptions(r, i);
  const dialog = document.createElement("dialog");
  dialog.id = "busDialog";
  dialog.className = state.pref.largeText ? "booking-big" : "";
  dialog.setAttribute("aria-labelledby", "busTitle");
  document.body.append(dialog);
  const y = $("view").scrollTop;
  let update = false;
  dialog.addEventListener(
    "close",
    () => {
      dialog.remove();
      if (update) {
        renderPage();
        $("view").scrollTop = y;
      }
      document.querySelector('[data-bus="' + i + '"]')?.focus({ preventScroll: true });
    },
    { once: true },
  );
  dialog.onclick = (ev) => {
    if (ev.target === dialog) dialog.close();
  };
  const options = opts
    .map(
      ({ minute, next }, k) =>
        '<option value="' +
        k +
        '" ' +
        (minute === e.start ? "selected" : "") +
        ">" +
        clock(minute) +
        " → " +
        clock(next.legs[i].end) +
        (minute === e.start ? " · Current" : "") +
        "</option>",
    )
    .join("");
  dialog.innerHTML =
    '<div class="bus-sheet"><header><div><small>PUBLIC BUS / DEMO</small><h2 id="busTitle">' +
    esc(service(e)) +
    '</h2></div><button id="busClose" aria-label="Close">×</button></header>' +
    '<section><div class="bus-period"><strong>' +
    changeDate(e.start) +
    "</strong><span>" +
    clock(e.times[0]) +
    " – " +
    clock(e.times.at(-1)) +
    "</span></div>" +
    '<div class="sheet-stops"><div class="sheet-stop"><span id="busStart"></span><i></i><div><small>Board at</small><strong>' +
    esc(e.from) +
    '</strong></div></div><div class="sheet-stop"><span id="busEnd"></span><i></i><div><small>Get off at</small><strong>' +
    esc(e.to) +
    '</strong></div></div></div><div class="bus-period"><span>' +
    e.km +
    " km · " +
    dur(e.min) +
    "</span><strong>" +
    money(e.cost) +
    " · " +
    state.people +
    (state.people === 1 ? " passenger" : " passengers") +
    "</strong></div>" +
    (opts.length > 1
      ? '<label for="busRun">Available departures</label><select id="busRun">' + options + "</select>"
      : "<p>" +
        (locked
          ? "Journey in progress. Use Missed departure to replan."
          : "No other departure fits this trip.") +
        "</p>") +
    '<div id="busPreview" role="status"></div><div id="busConnection"></div>' +
    "<p>Only times that fit your journey and confirmed demos are shown. Schedules are simulated. No seat reservation is needed.</p>" +
    busReference(e) +
    '<button id="pinLine"></button><small role="status" id="pinStatus"></small></section>' +
    '<footer><button id="useBus"></button></footer></div>';
  function pinLabel() {
    const on = lines.some((line) => line.key === e.key);
    $("pinLine").textContent = on ? "Unpin line" : "Pin this direction";
    $("pinLine").setAttribute("aria-pressed", on);
  }
  pinLabel();
  $("pinLine").onclick = () => {
    const line = lines.find((l) => l.key === e.key) || edges[e.key] || pinnedSegment(e.key);
    lines = lines.includes(line) ? lines.filter((x) => x !== line) : [line, ...lines];
    $("pinStatus").textContent = storeLines() ? "" : "Saved in this tab only";
    pinLabel();
  };
  $("busClose").onclick = () => dialog.close();
  function paint() {
    const pick = $("busRun") ? opts[+$("busRun").value] : null;
    const trip = pick?.next || r,
      b = trip.legs[i],
      n = trip.legs[i + 1];
    const access = b.start - (i ? trip.legs[i - 1].end : trip.start);
    $("busStart").textContent = clock(b.start);
    $("busEnd").textContent = clock(b.end);
    $("busPreview").innerHTML =
      "<b>Full journey</b><strong>" +
      clockDay(trip.start) +
      " → " +
      clockDay(trip.end) +
      " · " +
      money(trip.cost) +
      "</strong><small>Access and waiting · " +
      access +
      " min" +
      (b.walk ? " · " + b.walk + " m walking" : "") +
      "</small>" +
      (n
        ? "<small>Next · " +
          esc(service(n)) +
          " " +
          clockDay(n.start) +
          " · " +
          (n.start - b.end) +
          " min to transfer</small>"
        : "") +
      (clock(b.start) === clock(e.times.at(-1)) ? "<small>Last bus of the day</small>" : "");
    $("busConnection").innerHTML = transferGuide(trip, i - 1) + stopGuide(b) + transferGuide(trip, i);
    $("useBus").textContent = trip.id === r.id ? "Back to trip" : "Use this departure";
    $("useBus").onclick = () => {
      if (trip.id !== r.id && pick && !locked) {
        state.buses = pick.buses;
        state.selected = trip.id;
        state.step = 0;
        state.seat = selectedSeat(trip)?.seat || null;
        update = true;
        syncReceipts(trip);
      }
      dialog.close();
    };
  }
  if ($("busRun")) $("busRun").onchange = paint;
  paint();
  dialog.showModal();
}

function storeLines() {
  return write(
    lineStore,
    lines.map(({ key, name, from, to }) => ({ key, name, from, to })),
  );
}
function wireTransit(root) {
  root.querySelectorAll("[data-bus]").forEach((b) => (b.onclick = () => showBus(+b.dataset.bus, b)));
  root.querySelectorAll("[data-line]").forEach(
    (b) =>
      (b.onclick = () => {
        const e = lines[+b.dataset.line];
        setSelectedPlace("a", findPlace(e.from));
        setSelectedPlace("b", findPlace(e.to));
        chooseMode(e.relation ? e.name : "Bus");
      }),
  );
  root.querySelectorAll("[data-unpin-line]").forEach(
    (b) =>
      (b.onclick = () => {
        lines.splice(+b.dataset.unpinLine, 1);
        const ok = storeLines();
        renderPage();
        if (!ok) toast("Changed in this tab only");
      }),
  );
  root.querySelectorAll("[data-focus]").forEach((b) => (b.onclick = () => chooseMode(b.dataset.focus)));
  wire("focusMode", () => {
    state.focusMode = "";
    $("focusMode").remove();
  });
  wire("clearBus", () => {
    state.buses = {};
    state.selected = null;
    state.seat = null;
    renderPage();
  });
  root.querySelectorAll("[data-move],[data-at-stop]").forEach(
    (b) =>
      (b.onclick = () => {
        if (!run || run.boarded !== state.step) return;
        const e = activeRoute().legs[state.step],
          stops = stopsFor(e);
        const cursor =
          b.dataset.atStop != null ? Number(b.dataset.atStop) : (run.stopIndex || 0) + Number(b.dataset.move);
        if (!Number.isInteger(cursor) || cursor < 0 || cursor >= stops.length - 1) return;
        run.stopIndex = cursor;
        checkpoint();
        renderPage();
        root.querySelector(".stop-progress")?.scrollIntoView({ block: "center" });
      }),
  );
  wire("boarded", () => {
    if (!run) return;
    run.boarded = run.boarded === state.step ? null : state.step;
    run.stopIndex = 0;
    checkpoint();
    const y = root.scrollTop;
    renderPage();
    root.scrollTop = y;
    $("boarded").focus({ preventScroll: true });
    (root.querySelector(".stop-progress") || $("boarded")).scrollIntoView({ block: "center" });
  });
  root.querySelectorAll("[data-calendar]").forEach((b) => (b.onclick = () => saveCalendar(activeRoute())));
  root.querySelectorAll("[data-alternate]").forEach(
    (b) =>
      (b.onclick = () => {
        const x = allRoutes().find((o) => o.id === b.dataset.alternate);
        if (!x) return;
        const i = +b.dataset.vehicle;
        state.brands = { ...state.brands, [x.legs[i].key]: rideBrand(activeRoute().legs[i]) };
        state.selected = x.id;
        state.seat = selectedSeat(x)?.seat || null;
        syncReceipts(x);
        renderPage();
      }),
  );
  bindLate();
}

export { busSelectionNotice, busButton, boardingAction, favoriteLines, focusControl, wireTransit };
