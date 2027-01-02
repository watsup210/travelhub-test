import {bindGuides} from "./national.js";
import { filterRoutes } from "../core/planner.js";
import { state, persist, browserSaved, changeDate } from "../core/state.js";
import { $, clock } from "../core/format.js";
import { bindClock, bindDetour, pageLive } from "../trips/guide.js";
import { pinEvents } from "./pins.js";
import { bookActions, bookingEvents, setDemoSeats } from "../trips/receipts.js";
import { waitEvents } from "../trips/observations.js";
import { cancelLookup } from "./suggestions.js";
import {
  pending,
  sameTrip,
  run,
  continuePlan,
  prefix,
  historyEvents,
  progressEvents,
  reopenRecent,
  planState,
  startOrResume,
  nextLeg,
  startLog,
  retainProgress,
  snapshot,
  completed,
  storeTrips,
  stored,
  reopenSaved,
} from "../trips/history.js";
import { selectedSeat, pageCoach } from "../trips/coach.js";
import { pageHome, pageDetail, pageSaved, pagePrefs } from "./pages.js";
import { pageSearch, readyPair, submitJourney, wireSearch } from "./search.js";
import { pageResults, pageCompare, navIcon, enhance } from "./results.js";
import { reachableEvents } from "./discovery.js";
import { wireTransit } from "../trips/bus.js";
import { bindProviders, tripServices } from "./providers.js";
import { PLACES } from "../core/catalog.js";
import { toast } from "./common.js";
import { findPlace } from "../core/search.js";
function activeRoute() {
  const r = filterRoutes();
  if (state.selected) {
    return r.find((x) => x.id === state.selected) || null;
  }
  return r[0] || null;
}

function wireExtensions(root) {
  if ($("latestArrival")) $("latestArrival").oninput = (e) => (state.windowEnd = e.target.value);
  bindClock();
  bindDetour();
  pinEvents(root);
  bookActions(root);
  waitEvents(root);
}

function go(page) {
  const priorPage = state.page;
  if (state.page === "search") {
    cancelLookup();
    state.searchMsg = "";
  }
  if (page === "search" && state.maxWalk < 0) state.maxWalk = 0;

  state.page = page;
  if (page === "live" && pending && (!sameTrip(activeRoute()) || !run)) return continuePlan();
  if (page === "live" && state.step >= (activeRoute()?.legs.length || 0)) state.step = 0;
  if (page === "search") {
    state.searchMsg = "";
    state.windowEnd = state.deadline && !prefix && !state.dayOffset ? state.deadline : "";
    state.buses = {};
    state.quotes = {};
    state.slot = "";
    state.selected = null;
    state.focusMode =
      ["compare", "results"].includes(priorPage) && state.filter !== "All" ? state.filter : "";
    state.dayOffset = 0;
    state.deadline = null;
    state.notice = "";
  }
  if (page === "coach") state.seat = selectedSeat(activeRoute())?.seat || null;
  renderPage();
}

const pageFns = {
  home: pageHome,
  search: pageSearch,
  results: pageResults,
  compare: pageCompare,
  detail: pageDetail,
  coach: pageCoach,
  live: pageLive,
  saved: pageSaved,
  prefs: pagePrefs,
};
function openPage(id = "home") {
  if (id === "live" && pending) {
    $("playOverlay").classList.add("open");
    continuePlan();
    return;
  }
  if (["detail", "live", "coach", "results", "compare"].includes(id) && !readyPair()) id = "search";
  state.page = id;
  if (id === "search") {
    state.buses = {};
    state.quotes = {};
    state.focusMode = "";
    state.slot = "";
    state.selected = null;
    state.dayOffset = 0;
    state.deadline = null;
    state.notice = "";
  }
  $("playOverlay").classList.add("open");
  renderPage();
}
function renderPage() {
  if (!$("playOverlay").classList.contains("open")) return;
  $("view").innerHTML = pageFns[state.page]();
  $("phoneNav").innerHTML = [
    ["home", "⌂", "Home"],
    ["search", "⌕", "Plan"],
    ["results", "⇄", "Routes"],
    ["saved", "♡", "Saved"],
    ["prefs", "☷", "More"],
  ]
    .map(
      ([id, icon, label]) =>
        '<button data-nav="' +
        id +
        '" class="' +
        (state.page === id ||
        (id === "results" && ["coach", "detail", "live", "compare"].includes(state.page))
          ? "on"
          : "") +
        '"><span>' +
        navIcon(id) +
        "</span>" +
        label +
        "</button>",
    )
    .join("");
  $("phoneNav")
    .querySelectorAll("button")
    .forEach(
      (b) =>
        (b.onclick = () => {
          if (b.dataset.nav === "results" && state.page === "search") submitJourney();
          else go(b.dataset.nav);
        }),
    );
  const view = $("view");
  view.style.fontSize = state.pref.largeText ? "16px" : "";
  wirePage();
  historyEvents(view);
  enhance();
  progressEvents();
  reachableEvents();
  wireExtensions(view);
  wireTransit(view);
  view.scrollTop = 0;
  view.classList.toggle("big", state.pref.largeText);
  document.querySelectorAll(".abtn").forEach((x) => {
    x.classList.toggle("on", !!state.pref.largeText);
    x.setAttribute("aria-pressed", !!state.pref.largeText);
  });
}
function wire(id, fn) {
  let e = $(id);
  if (e) e.onclick = fn;
}

function wirePage() {
  const root = $("view");
  bindProviders(root);
  bookingEvents(root);
  root
    .querySelectorAll("[data-recent]")
    .forEach((b) => (b.onclick = () => reopenRecent(state.history[+b.dataset.recent])));
  root.querySelectorAll("[data-place]").forEach(
    (b) =>
      (b.onclick = () => {
        state.b = b.dataset.place;
        state.bPlace = PLACES.find((p) => p.name === state.b);
        state.selected = null;
        go("search");
      }),
  );
  wire("homePlan", () => go("search"));
  wire("sampleLong", () => {
    state.a = "TP. Hồ Chí Minh";
    state.b = "Đà Lạt";
    state.aPlace = PLACES.find((p) => p.name === state.a);
    state.bPlace = PLACES.find((p) => p.name === state.b);
    go("search");
  });
  wire("swap", () => {
    cancelLookup();
    state.selected = state.seat = null;
    state.step = 0;
    state.slot = "";
    state.searchMsg = "";
    [state.a, state.b] = [state.b, state.a];
    [state.aPlace, state.bPlace] = [state.bPlace, state.aPlace];
    renderPage();
  });
  wire("editAB", () => go("search"));
  wire("toCompare", () => {
    if (filterRoutes().length) go("compare");
    else toast("No matching routes for the active filter");
  });
  wire("fromCompare", () => go("prefs"));
  wire("liveDetail", () => go("detail"));
  wire("liveSaved", () => go("saved"));
  wire("coachBack", () => go("detail"));
  root.querySelectorAll("[data-walk]").forEach(
    (b) =>
      (b.onclick = () => {
        state.maxWalk = +b.dataset.walk;
        state.selected = null;
        root.querySelectorAll("[data-walk]").forEach((x) => x.classList.toggle("on", x === b));
        const h = $("walkHint");
        if (h)
          h.textContent = {
            300: "Up to 300 m on foot in total.",
            900: "Up to 900 m on foot in total.",
            0: "No limit on walking.",
          }[state.maxWalk];
      }),
  );
  wire("resetLimits", () => {
    Object.assign(state, {
      safe: false,
      slot: "",
      buses: {},
      maxWalk: 900,
      filter: "All",
      allowedModes: ["Ride", "Bus", "Coach"],
      selected: null,
    });
    go("results");
  });

  wireSearch();
  root.querySelectorAll("[data-timemode]").forEach(
    (b) =>
      (b.onclick = () => {
        state.selected = null;
        state.timeMode = b.dataset.timemode;
        renderPage();
      }),
  );
  let t = $("time");
  if (t) t.onchange = () => ((state.selected = null), (state.time = t.value));
  root.querySelectorAll("[data-pair]").forEach(
    (b) =>
      (b.onclick = () => {
        [state.a, state.b] = b.dataset.pair.split("|");
        state.aPlace = PLACES.find((p) => p.name === state.a) || null;
        state.bPlace = PLACES.find((p) => p.name === state.b) || null;
        state.selected = null;
        state.dayOffset = 0;
        state.deadline = null;
        state.notice = "";
        go("search");
      }),
  );
  root.querySelectorAll("[data-sort]").forEach(
    (b) =>
      (b.onclick = () => {
        state.sort = b.dataset.sort;
        state.selected = null;
        state.expand = false;
        renderPage();
      }),
  );
  bindGuides();
  let mode = $("modeFilter");
  if (mode) {
    mode.value = state.filter;
    mode.onchange = () => {
      state.filter = mode.value;
      state.expand = false;
      state.selected = null;
      renderPage();
    };
  }
  root.querySelectorAll("[data-route]").forEach(
    (b) =>
      (b.onclick = () => {
        state.step = 0;
        state.selected = b.dataset.route;
        state.seat = selectedSeat(activeRoute())?.seat || null;
        go("detail");
      }),
  );
  wire("saveTrip", () => {
    let r = activeRoute();
    const old = state.saved.find(
      (x) => x.a === state.a && x.b === state.b && x.route === r.id && x.tripDate === state.tripDate,
    );
    if (old) {
      Object.assign(old, planState(), { routeName: tripServices(r), mode: state.timeMode });
      persist();
    }
    if (
      r &&
      !state.saved.some(
        (s) => s.a === state.a && s.b === state.b && s.route === r.id && s.tripDate === state.tripDate,
      )
    ) {
      state.saved.unshift({
        ...planState(),
        a: state.a,
        b: state.b,
        time: state.time,
        mode: state.timeMode,
        route: r.id,
        people: state.people,
        safe: state.safe,
        slot: state.slot,
        deadline: state.deadline,
        maxWalk: state.maxWalk,
        routeName: tripServices(r),
        tripDate: state.tripDate,
        allowedModes: [...state.allowedModes],
        aPlace: state.aPlace,
        bPlace: state.bPlace,
      });
      persist();
    }
    toast(browserSaved ? "Trip saved" : "Saved in this tab only");
  });
  wire("startTrip", startOrResume);
  wire("toCoach", () => go("coach"));
  root.querySelectorAll("[data-seat]").forEach(
    (b) =>
      (b.onclick = () => {
        let a = state.seat ? state.seat.split(", ") : [],
          x = b.dataset.seat;
        if (a.includes(x)) a = a.filter((k) => k !== x);
        else {
          if (a.length >= state.people) a.shift();
          a.push(x);
        }
        state.seat = a.join(", ");
        let y = root.scrollTop;
        renderPage();
        root.scrollTop = y;
      }),
  );
  wire("book", () => {
    if (!state.seat || state.seat.split(", ").length !== state.people) {
      toast("Please select " + state.people + (state.people === 1 ? " seat" : " seats") + "");
      return;
    }
    const r = activeRoute();
    const seatSaved = setDemoSeats(r, state.seat);
    state.booked = { seat: state.seat, name: r.provider, route: r.id, tripDate: state.tripDate };
    toast(seatSaved ? "Demo seats saved" : "Saved in this tab only");
    go("detail");
  });
  wire("nextStep", nextLeg);
  wire("missed", () => {
    const r = activeRoute(),
      e = r.legs[state.step],
      walked = r.legs.slice(0, state.step).reduce((n, l) => n + l.walk, 0);
    if (!run || run.route !== r.id) startLog(r);
    retainProgress(snapshot(r, state.step));
    const shift = state.delay || 1;
    state.delay = 0;
    state.slot = "";
    const next = e.start + shift,
      day = Math.floor(next / 1440);
    const deadline = state.timeMode === "arrive" ? state.time : state.deadline;
    state.tripDate = changeDate(next);
    state.dayOffset = (state.dayOffset || 0) + day;
    state.deadline = deadline;
    if (state.maxWalk) state.maxWalk = Math.max(-1, state.maxWalk - walked) || -1;
    Object.assign(state, {
      a: e.from,
      aPlace: findPlace(e.from),
      time: clock(next),
      timeMode: "depart",
      buses: {},
      quotes: {},
      step: 0,
      selected: null,
      filter: "All",
      seat: null,
      expand: false,
      notice:
        (shift === 15 ? "Running 15 minutes late for " : "Missed departure at ") +
        clock(e.start) +
        ". Replanning from " +
        e.from +
        ". " +
        (deadline ? "Arrive by " + deadline + ". Select Edit to change the time." : ""),
    });
    go("results");
  });
  root.querySelectorAll("[data-rate]").forEach(
    (b) =>
      (b.onclick = () => {
        state.review = +b.dataset.rate;
        renderPage();
      }),
  );
  wire("submitReview", () => {
    if (!state.review) {
      toast("Choose a rating from 1 to 5");
      return;
    }
    const trip = completed.find((x) => x.id === run?.id);
    if (trip) {
      trip.rating = state.review;
      trip.feedback = Object.fromEntries(
        [...root.querySelectorAll("[data-feedback]")]
          .filter((x) => x.value)
          .map((x) => [x.dataset.feedback, +x.value]),
      );
      storeTrips();
    }
    state.reviews = state.reviews.filter((x) => !trip || x.tripId !== trip.id);
    state.reviews.unshift({
      tripId: trip?.id,
      family: activeRoute().family,
      score: state.review,
      date: new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }),
      route: activeRoute()?.id || "unknown",
    });
    persist();
    toast(browserSaved && stored ? "Rating saved" : "Saved in this tab only");
    go("saved");
  });
  root
    .querySelectorAll("[data-open]")
    .forEach((b) => (b.onclick = () => reopenSaved(state.saved[+b.dataset.open])));
  root.querySelectorAll("[data-del]").forEach(
    (b) =>
      (b.onclick = () => {
        if (!b.dataset.confirm) {
          b.textContent = "Confirm deletion";
          b.dataset.confirm = "yes";
          return;
        }
        state.saved.splice(+b.dataset.del, 1);
        persist();
        renderPage();
      }),
  );
  for (const [id, key, label] of [
    ["costSlider", "cost", "costValue"],
    ["speedSlider", "speed", "speedValue"],
  ]) {
    let el = $(id);
    if (el)
      el.oninput = () => {
        state.pref[key] = +el.value;
        $(label).textContent = el.value;
        persist();
      };
  }
  for (const [id, key] of [
    ["prefWalk", "walk"],
    ["prefTransfers", "transfers"],
    ["prefLarge", "largeText"],
  ]) {
    let el = $(id);
    if (el)
      el.onchange = () => {
        state.pref[key] = el.checked;
        persist();
        if (key === "largeText") renderPage();
      };
  }
  wire("applyPrefs", () => {
    persist();
    state.sort = "Balanced";
    state.selected = null;
    go(readyPair() ? "results" : "search");
  });
  const dt = $("tripDate");
  if (dt)
    dt.onchange = () => {
      state.tripDate = dt.value;
      state.selected = null;
      state.seat = null;
    };
  root.querySelectorAll("[data-allow]").forEach(
    (c) =>
      (c.onchange = () => {
        const active = [...root.querySelectorAll("[data-allow]:checked")].map((x) => x.dataset.allow);
        if (!active.length) {
          c.checked = true;
          toast("At least one transport type must remain enabled");
          return;
        }
        state.allowedModes = active;
        if (state.focusMode && !active.includes(state.focusMode.split(" ")[0])) {
          state.focusMode = "";
          $("focusMode")?.remove();
        }
        state.selected = null;
        state.filter = "All";
      }),
  );
  wire("backResults", () => go("results"));
  wire("replan", () => {
    state.missed = false;
    state.selected = null;
    state.filter = "All";
    go("results");
  });
}

export { renderPage, wire, activeRoute, go, openPage };
