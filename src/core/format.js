const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
const normalize = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();
const fmt = (n) => Number(n).toLocaleString("en-US"),
  money = (n) => fmt(Math.round(n)) + " ₫",
  clock = (m) => {
    m = ((Math.round(m) % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  };
const inDay = (t) => {
  const [h, m] = String(t || "08:30")
    .split(":")
    .map(Number);
  return h * 60 + m;
};

const clockDay = (m) => clock(m) + (m < 0 ? " previous day" : m >= 1440 ? " next day" : "");

const dur = (n) =>
  n < 60 ? n + " min" : Math.floor(n / 60) + " h " + (n % 60 || "") + (n % 60 ? " min" : "");

export { normalize, $, esc, inDay, clock, money, fmt, clockDay, dur };
