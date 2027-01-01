import {
  eligible,
  operators,
  operatorId,
  rideProduct,
  providerLink,
  rideBrands,
  tripServices,
  service,
} from "./providers.js";
import {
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
} from "../trips/receipts.js";
import { modeIcon } from "./common.js";
import { esc, clockDay, clock, $, money, dur } from "../core/format.js";
import { busButton } from "../trips/bus.js";
import { state, changeDate } from "../core/state.js";
import { tripKey, selectedSeat, seatSuggestion } from "../trips/coach.js";
import { paths } from "../core/routing.js";
import { plan, withinLimits } from "../core/planner.js";
import { activeRoute, renderPage } from "./navigation.js";
import { sameTrip, planState } from "../trips/history.js";
import { calendarControl, saveCalendar } from "../trips/calendar.js";
function quoteFields(q) {
  return (
    '<details id="fareEdit"><summary>Use a provider quote</summary><p>Enter the total shown in your app for this group and the wait for pickup.</p>' +
    '<div class="quote-input"><label>Group fare (VND)<input id="quotedCost" inputmode="numeric" maxlength="9" value="' +
    (q?.price || "") +
    '"></label>' +
    '<label>Wait (min)<input id="quotedWait" inputmode="numeric" maxlength="3" value="' +
    (q?.pickup ?? 5) +
    '"></label></div>' +
    '<button id="applyQuote">Update preview</button><span id="quoteMsg" role="status"></span></details>'
  );
}

function bookingButton(e, i, detail = false) {
  if (!eligible(e)) return "";
  const done = bookedLeg(e);
  const info = operators[operatorId(e)];
  return (
    '<button class="open-booking" data-booking="' +
    i +
    '" aria-haspopup="dialog">' +
    modeIcon(e.name === "Motorbike" ? "Motorbike" : e.mode) +
    "<span>" +
    (done ? "View demo booking" : e.mode === "Ride" ? "Book a ride" : "Book coach") +
    " · " +
    esc(info.title) +
    (detail ? "<small>" + clockDay(e.start) + " · " + esc(e.from) + " → " + esc(e.to) + "</small>" : "") +
    '</span><span aria-hidden="true">›</span></button>'
  );
}
function bookingShortcuts(r) {
  const legs = r.legs.map((e, i) => ({ e, i })).filter((x) => eligible(x.e) || x.e.mode === "Bus");
  if (!legs.length) return "";
  return (
    '<div class="quick-reserve"><div class="reserve-label">Journey services</div>' +
    legs
      .map(({ e, i }) => (e.mode === "Bus" ? busButton(e, i) : bookingButton(e, i, legs.length > 1)))
      .join("") +
    "</div>"
  );
}

// Retain the same feeder and onward edges. Each alternative must fit the full journey.
function coachRuns(route, index, locked) {
  const list = [{ route, slot: state.slot }];
  if (locked) return list;
  const orig = route.coach;
  const used = new Set([tripKey(route)]);
  for (const path of paths()) {
    const c = path[index];
    if (
      !c ||
      c.mode !== "Coach" ||
      c.from !== orig.from ||
      c.to !== orig.to ||
      path.length !== route.legs.length
    )
      continue;
    if (!path.every((l, i) => i === index || l.key === route.legs[i].key)) continue;
    for (const minute of c.times) {
      const slot = c.name + " · " + clock(minute);
      const other = plan(path, slot);
      if (!withinLimits(other) || used.has(tripKey(other))) continue;
      if (
        route.legs.some(
          (l, j) => j !== index && eligible(l) && bookedLeg(l) && bookingKey(l) !== bookingKey(other.legs[j]),
        )
      )
        continue;
      used.add(tripKey(other));
      list.push({ route: other, slot });
    }
  }
  return list.sort((a, b) => a.route.coach.start - b.route.coach.start);
}
function showBooking(i, trigger) {
  const initial = activeRoute();
  if (!initial || !eligible(initial.legs[i]) || $("bookingDialog")) return;
  const coach = initial.legs[i].mode === "Coach",
    locked = state.page === "live" || sameTrip(initial);
  const options = coach ? coachRuns(initial, i, locked) : [{ route: initial, slot: state.slot }];
  let choice = options.find((x) => x.route === initial),
    brand = operatorId(initial.legs[i]);
  let draftQuotes = { ...state.quotes };
  const comparisons = new Map();
  const currentQuote = draftQuotes[initial.legs[i].key];
  if (!coach && currentQuote) comparisons.set(brand, { quote: currentQuote, r: initial });
  function comparePanel() {
    if (!comparisons.size || locked) return "";
    return (
      '<section class="quote-table"><b>Your quotes</b><small>Group fare · Pickup wait · Trip arrival</small>' +
      Array.from(
        comparisons,
        ([name, { quote, r }]) =>
          '<button data-compare-brand="' +
          name +
          '" aria-pressed="' +
          (brand === name) +
          '">' +
          "<strong>" +
          name +
          "</strong><span>" +
          money(quote.price) +
          "</span><span>" +
          quote.pickup +
          " min</span><span>" +
          clockDay(r.end) +
          "</span></button>",
      ).join("") +
      "</section>"
    );
  }
  function recalculate(q) {
    const path = paths().find(
      (p) => p.length === initial.legs.length && p.every((x, j) => x.key === initial.legs[j].key),
    );
    if (!path) return false;
    const tmp = { ...draftQuotes };
    const key = initial.legs[i].key;
    if (q) tmp[key] = q;
    else delete tmp[key];
    const updated = plan(path, state.slot, tmp);
    if (
      !withinLimits(updated) ||
      initial.legs.some(
        (l, j) => j !== i && eligible(l) && bookedLeg(l) && bookingKey(l) !== bookingKey(updated.legs[j]),
      )
    )
      return false;
    draftQuotes = tmp;
    choice = { route: updated, slot: state.slot };
    return true;
  }
  let chosen = [],
    finished = false,
    localOnly = false;
  const dialog = document.createElement("dialog");
  dialog.id = "bookingDialog";
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "bookingTitle");
  dialog.className = state.pref.largeText ? "booking-big" : "";
  const startY = $("view").scrollTop;
  document.body.append(dialog);
  function restoreSeats() {
    const current =
      state.page === "coach" && choice.route === initial && !finished
        ? state.seat
        : selectedSeat(choice.route)?.seat;
    chosen = current ? current.split(", ").filter((n) => !seatBlocked(choice.route.coach, +n - 1)) : [];
  }
  restoreSeats();
  function close() {
    dialog.close();
  }
  dialog.addEventListener(
    "close",
    () => {
      dialog.remove();
      if (finished) {
        renderPage();
        const root = $("view");
        root.scrollTop = startY;
        const next = root.querySelector('[data-booking="' + i + '"]');
        if (next) next.focus({ preventScroll: true });
      } else if (trigger.isConnected) trigger.focus({ preventScroll: true });
    },
    { once: true },
  );
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) close();
  });
  function stop(e, from) {
    const time = from ? e.start : e.end;
    return (
      '<div class="sheet-stop"><span>' +
      clock(time) +
      (changeDate(time) !== changeDate(e.start) ? "<small>+1</small>" : "") +
      "</span><i></i><div><small>" +
      (from ? "Pick-up" : "Drop-off") +
      "</small><strong>" +
      esc(from ? e.from : e.to) +
      "</strong></div></div>"
    );
  }
  function seatPicker(e) {
    return (
      '<div class="sheet-row"><b>Choose seats</b><span id="seatCount"></span></div>' +
      '<button id="seatHelp" type="button">' +
      (state.people > 1 ? "Find seats together" : "Suggest a window seat") +
      '</button><small id="seatReason" role="status"></small><div class="seat-map">' +
      Array.from({ length: 16 }, (_, k) => {
        const n = String(k + 1);
        return (
          '<button aria-label="Seat ' +
          n +
          '" data-pick-seat="' +
          n +
          '" aria-pressed="' +
          chosen.includes(n) +
          '" ' +
          (seatBlocked(e, k) ? "disabled" : "") +
          ">" +
          n +
          "</button>"
        );
      }).join("") +
      '</div><div class="legend"><span>Available</span><span>Selected</span><span>Unavailable</span></div>'
    );
  }
  function draw() {
    const r = choice.route,
      e = r.legs[i],
      p = operators[brand],
      day = changeDate(e.start);
    const item = demoBookings.find((x) => x.key === bookingKey(e, brand));
    const isSaved = !!item;
    const type = coach ? "Coach" : rideProduct(e, brand);
    const riders = state.people + (state.people === 1 ? " passenger" : " passengers");
    dialog.style.setProperty("--accent", p.color);
    dialog.style.setProperty("--pale", p.tint);
    const external = providerLink(brand);
    const schedule =
      coach && !locked && !isSaved && options.length > 1
        ? '<label class="sheet-label" for="runSelect">Coach & departure</label><select id="runSelect">' +
          options
            .map((x, k) => {
              const c = x.route.coach;
              return (
                '<option value="' +
                k +
                '" ' +
                (x === choice ? "selected" : "") +
                ">" +
                clockDay(c.start) +
                " · " +
                esc(operators[c.name].title) +
                " · " +
                money(c.cost) +
                "</option>"
              );
            })
            .join("") +
          "</select>"
        : "";
    const switches =
      !coach && !locked && !isSaved
        ? '<div class="ride-switch">' +
          rideBrands
            .map(
              (x) =>
                '<button data-switch="' + x + '" aria-pressed="' + (brand === x) + '">' + x + "</button>",
            )
            .join("") +
          "</div>"
        : "";
    const openSeats = coach
      ? Array.from({ length: 16 }, (_, k) => !seatBlocked(e, k)).filter(Boolean).length
      : 0;
    const changed = choice.route.id !== initial.id || choice.route.cost !== initial.cost;
    const applied = r.id === activeRoute()?.id && r.cost === activeRoute()?.cost && brand === operatorId(e);
    const tripNote = changed
      ? '<div class="change-note"><b>' +
        (applied ? "Updated journey" : "New journey times") +
        "</b><br>" +
        clockDay(r.start) +
        " → " +
        clockDay(r.end) +
        " · " +
        money(r.cost) +
        (applied ? "" : "<br>Check connecting times. Earlier demos stay in Saved.") +
        "</div>"
      : "";
    function useChoice() {
      if (coach && r.id !== activeRoute()?.id) {
        state.slot = choice.slot;
        state.selected = r.id;
        state.step = 0;
      }
      if (!coach) {
        state.quotes = { ...draftQuotes };
        state.selected = r.id;
        state.brands = { ...state.brands, [e.key]: brand };
      } else state.seat = selectedSeat(r)?.seat || null;
      finished = true;
    }
    const prep = coach
      ? '<p class="at-stop">Arrive by ' +
        clockDay(e.start - 15) +
        " · " +
        money(e.cost / state.people) +
        " / person</p>"
      : "";
    const fare =
      '<div class="sheet-fare"><div><b>' +
      (coach ? "Coach fare" : "Ride fare") +
      "</b><small>" +
      riders +
      " · " +
      dur(e.min) +
      "</small></div><strong>" +
      money(e.cost) +
      "</strong></div>";
    const note = e.quoted
      ? "Your group quote · " + e.prep + " min pickup wait."
      : coach
        ? "Illustrative seats. Check the actual stop and time with the operator."
        : "All ride brands share one estimated fare. Check availability in the provider app.";
    dialog.innerHTML =
      '<div class="sheet"><header><div><small>TRAVELHUB  /  BOOKING DEMO</small><h2 id="bookingTitle">' +
      esc(p.title) +
      '</h2></div><button id="bookingClose" aria-label="Close">×</button></header>' +
      '<div class="sheet-body">' +
      (isSaved
        ? '<div class="booking-ok" role="status">✓ ' +
          (localOnly || bookingsTemporary ? "Saved in this tab only" : "Demo confirmed") +
          "</div>"
        : "") +
      '<div class="sheet-row service-head"><b>' +
      modeIcon(e.name === "Motorbike" ? "Motorbike" : e.mode) +
      type +
      "</b><span>" +
      day +
      "</span></div>" +
      '<div class="sheet-stops">' +
      stop(e, true) +
      stop(e, false) +
      "</div>" +
      switches +
      schedule +
      prep +
      (coach && !isSaved ? "<small>" + openSeats + " / 16 seats available</small>" : "") +
      (!coach && !locked && !isSaved ? comparePanel() + quoteFields(draftQuotes[e.key]) : "") +
      (coach
        ? isSaved
          ? '<div class="sheet-row"><b>Seats</b><strong>' + esc(item.seats) + "</strong></div>"
          : seatPicker(e)
        : "") +
      tripNote +
      fare +
      '<p class="sheet-info">' +
      (brand === "Demo coach" ? "HubCoach is fictional." : note) +
      "</p>" +
      (isSaved ? calendarControl(r, i) : "") +
      '<div class="handoff"><button id="copyLeg">Copy trip details</button>' +
      external +
      "</div>" +
      '<div id="copyNote" role="status"></div></div>' +
      "<footer><p>No real booking or payment.</p>" +
      (isSaved
        ? '<button id="bookingDone" class="sheet-main">' +
          (applied ? "Back to trip" : "Use this booking") +
          '</button><button id="undoBooking">Cancel demo</button>'
        : '<button id="confirmDemo" class="sheet-main">' +
          (coach ? "Confirm demo seats" : "Confirm demo ride") +
          "</button>") +
      "</footer></div>";
    $("bookingClose").onclick = close;
    if (isSaved) dialog.querySelector("[data-calendar]").onclick = () => saveCalendar(r, [i]);
    if (isSaved) {
      $("bookingDone").onclick = () => {
        if (!applied) useChoice();
        close();
      };
      $("undoBooking").onclick = () => {
        const btn = $("undoBooking");
        if (!btn.dataset.ask) {
          btn.dataset.ask = "true";
          btn.textContent = "Confirm cancellation";
          return;
        }
        localOnly = !removeDemo(item);
        finished = true;
        restoreSeats();
        draw();
        $("bookingClose").focus({ preventScroll: true });
      };
    }
    if ($("runSelect"))
      $("runSelect").onchange = (event) => {
        choice = options[+event.target.value];
        brand = choice.route.coach.name;
        restoreSeats();
        draw();
        ($("runSelect") || $("bookingDone")).focus({ preventScroll: true });
      };
    dialog.querySelectorAll("[data-switch],[data-compare-brand]").forEach(
      (b) =>
        (b.onclick = () => {
          const pick = b.dataset.switch || b.dataset.compareBrand;
          if (brand === pick && !$("confirmDemo").disabled) return;
          if (!recalculate(comparisons.get(pick)?.quote || null)) {
            $("fareEdit").open = true;
            $("quoteMsg").textContent = "No matching route with the standard pickup time.";
            return;
          }
          brand = pick;
          draw();
          dialog.querySelector('[data-switch="' + brand + '"]')?.focus({ preventScroll: true });
        }),
    );
    if ($("applyQuote")) {
      const disable = () => {
        $("confirmDemo").disabled = true;
        $("quoteMsg").textContent = "Update the preview before confirming.";
      };
      $("quotedCost").oninput = disable;
      $("quotedWait").oninput = disable;
      $("applyQuote").onclick = () => {
        const price = $("quotedCost").value.trim(),
          wait = $("quotedWait").value.trim();
        if (!/^\d{1,9}$/.test(price) || +price < 1 || !/^\d{1,3}$/.test(wait) || +wait > 120) {
          $("quoteMsg").textContent = "Enter a positive fare and 0–120 minutes.";
          return;
        }
        if (
          !recalculate({ price: +price, pickup: +wait, date: state.tripDate, people: state.people, brand })
        ) {
          $("quoteMsg").textContent = "No matching route. Check pickup time and connections.";
          return;
        }
        comparisons.set(brand, { quote: draftQuotes[e.key], r: choice.route });
        draw();
        $("confirmDemo")?.focus({ preventScroll: true });
      };
    }
    if ($("seatHelp") && openSeats < state.people) {
      $("seatHelp").disabled = true;
      $("seatReason").textContent = "Too few seats. Choose another departure.";
    }
    if ($("seatHelp"))
      $("seatHelp").onclick = () => {
        const pick = seatSuggestion(e, state.people);
        if (pick.seats.length === state.people) chosen = pick.seats;
        $("seatReason").textContent = pick.note;
        updateSeats();
      };
    function updateSeats() {
      if (!$("seatCount")) return;
      $("seatCount").textContent = chosen.length + " / " + state.people;
      $("confirmDemo").disabled = chosen.length !== state.people;
      for (const b of dialog.querySelectorAll("[data-pick-seat]")) {
        b.setAttribute("aria-pressed", chosen.includes(b.dataset.pickSeat));
      }
    }
    dialog.querySelectorAll("[data-pick-seat]").forEach(
      (b) =>
        (b.onclick = () => {
          $("seatReason").textContent = "";
          const n = b.dataset.pickSeat;
          if (chosen.includes(n)) chosen = chosen.filter((x) => x !== n);
          else {
            if (chosen.length >= state.people) chosen.shift();
            chosen.push(n);
          }
          updateSeats();
        }),
    );
    updateSeats();
    $("copyLeg").onclick = async () => {
      const text = [
        coach ? p.title + " · " + type : type,
        e.from + " → " + e.to,
        day + " " + clock(e.start),
        riders,
        coach && item?.seats ? "Demo seats " + item.seats : "",
        coach ? "Arrive by " + clockDay(e.start - 15) : "",
      ]
        .filter(Boolean)
        .join("\n");
      const note = $("copyNote");
      try {
        await navigator.clipboard.writeText(text);
        note.textContent = "Copied";
      } catch {
        const box = document.createElement("textarea");
        box.readOnly = true;
        box.value = text;
        note.replaceChildren(box);
        box.focus();
        box.select();
      }
    };
    if (!isSaved)
      $("confirmDemo").onclick = () => {
        if (coach && chosen.length !== state.people) return;
        useChoice();
        if (coach) localOnly = !setDemoSeats(r, chosen.join(", "));
        const record = {
          plan: { ...planState(), route: r.id, mode: state.timeMode, routeName: tripServices(r) },
          key: bookingKey(e, brand),
          brand,
          name: service(e),
          from: e.from,
          to: e.to,
          date: day,
          time: clock(e.start),
          cost: e.cost,
          people: state.people,
          seats: coach ? chosen.join(", ") : "",
          seatKey: coach ? tripKey(r) : null,
        };
        // Keep the other receipts on this exact journey in sync with a new leg.
        for (const x of demoBookings) {
          if (
            x.plan?.a === state.a &&
            x.plan?.b === state.b &&
            r.legs.some((l) => eligible(l) && x.key === bookingKey(l))
          )
            x.plan = record.plan;
        }
        deleteVoid(record.key);
        rememberReceipt(record);
        localOnly = !storeDemos() || localOnly;
        draw();
        $("bookingDone").focus({ preventScroll: true });
      };
  }
  draw();
  dialog.showModal();
}

export { showBooking, bookingButton, bookingShortcuts };
