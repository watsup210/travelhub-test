import { read, write } from "./storage.js";
// One session per browser tab. Only user choices and saved trips are persisted.
const state = {
  maxWalk: 900,
  people: 1,
  slot: "",
  safe: false,
  en: false,
  tripDate: new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }),
  allowedModes: ["Ride", "Bus", "Coach"],
  seatByJourney: read("th11-seats", {}),
  compareOnlyAvailable: true,
  page: "home",
  a: "",
  b: "",
  timeMode: "depart",
  time: "08:30",
  filter: "All",
  sort: "Balanced",
  selected: null,
  booked: null,
  seat: null,
  step: 0,
  missed: false,
  review: 0,
  history: read("th11-history", []),
  saved: read("th11-saved", []),
  reviews: read("th11-reviews", []),
  pref: read("th11-pref", { cost: 55, speed: 65, walk: true, transfers: true, largeText: false }),
  departSearch: "",
  arrivalSearch: "",
  aPlace: null,
  bPlace: null,
  online: false,
  road: null,
  searchMsg: "",
  searchToken: 0,
};

const SAIGON_TERMINAL = "Bến xe buýt Sài Gòn",
  BINH_KHANH = "Bến xe buýt Bình Khánh",
  HCMC = "TP. Hồ Chí Minh",
  DALAT = "Đà Lạt",
  EAST_TERMINAL = "Bến xe Miền Đông Mới",
  CAMPUS = "VGU Campus",
  BIEN_HOA = "Biên Hòa",
  BEN_THANH = "Chợ Bến Thành";

const changeDate = (m) =>
  new Date(Date.parse(state.tripDate + "T00:00Z") + Math.floor(m / 1440) * 86400000)
    .toISOString()
    .slice(0, 10);

let browserSaved = true;
function persist() {
  const ok = [
    ["history", state.history],
    ["saved", state.saved],
    ["pref", state.pref],
    ["reviews", state.reviews],
  ].map(([k, v]) => write("th11-" + k, v));
  browserSaved = ok.every(Boolean);
  return browserSaved;
}

export {
  EAST_TERMINAL,
  state,
  CAMPUS,
  BEN_THANH,
  changeDate,
  SAIGON_TERMINAL,
  persist,
  BINH_KHANH,
  BIEN_HOA,
  HCMC,
  DALAT,
  browserSaved,
};
