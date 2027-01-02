import { state, persist } from "../core/state.js";
import { $ } from "../core/format.js";
import PAIRS from "../../data/vietnamese.json" with { type: "json" };
function setupLanguage() {
  const RULES = [
    [/Includes 6 min for transfers\./g, "Đã tính 6 phút dự phòng để đổi xe."],
    [/(\d+) stops? remaining/g, "Còn $1 trạm"],
    [/(\d+) stops? to ride/g, "Đi $1 trạm"],
    [/Bus (04|65|152)\b/g, "Tuyến $1"],
    [
      /Earliest estimated arrival: (.+?)\. Late by (\d+) min\. Try leaving earlier or edit the arrival limit\./g,
      "Dự kiến đến sớm nhất lúc $1, trễ $2 phút. Hãy thử đi sớm hơn hoặc đổi hạn đến.",
    ],
    [/(\d+) h (\d+) min/g, "$1 giờ $2 phút"],
    [/(\d+) h\b(?! \d)/g, "$1 giờ"],
    [/(\d+) min travel/g, "$1 phút di chuyển"],
    [/Access and waiting (\d+) min/g, "Chờ và đi tới điểm lên xe $1 phút"],
    [/(\d+) min\b/g, "$1 phút"],
    [/(\d+) passengers?/g, "$1 hành khách"],
    [/(\d+) transfers?/g, "$1 lần đổi tuyến"],
    [/(\d+) m walking/g, "đi bộ $1 m"],
    [/Walk (\d+) m/g, "Đi bộ $1 m"],
    [/Up to (\d+) m on foot in total\./g, "Đi bộ tối đa $1 m trong cả chuyến."],
    [/Compare (\d+) options/g, "So sánh $1 lựa chọn"],
    [/Show (\d+) more/g, "Xem thêm $1"],
    [
      /Select (\d+) seats?\. Seats are saved separately for each departure\./g,
      "Chọn $1 ghế. Ghế được lưu riêng cho từng chuyến.",
    ],
    [/Please select (\d+) seats?/g, "Vui lòng chọn $1 ghế"],
    [/Arrive at (.+?) at (\d)/g, "Đến $1 lúc $2"],
    [
      /Missed departure at (\d\d:\d\d)\. Replanning from (.+?)\./g,
      "Lỡ chuyến lúc $1. Đang lập lại lộ trình từ $2.",
    ],
    [
      /15-minute delay from (\d\d:\d\d)\. Replanning from (.+?)\./g,
      "Trễ 15 phút tại $1. Đang lập lại lộ trình từ $2.",
    ],
    [/Selected (.+?) for ([AB])\./g, "Đã chọn $1 cho điểm $2."],
    [/Screen (\d+) \/ (\d+)/g, "Màn hình $1 / $2"],
    [/Next · /g, "Tiếp theo · "],
    [/(\d{1,3}(?:,\d{3})+)/g, (m) => m.replace(/,/g, ".")],
    [/(\d+)\.(\d)(?= km)/g, "$1,$2"],
  ];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const MAP = new Map();
  for (const [en, vi] of PAIRS) {
    MAP.set(en, vi);
    const up = en.toUpperCase();
    if (up !== en && !MAP.has(up)) MAP.set(up, vi.toUpperCase());
  }
  const keys = [...MAP.keys()].sort((a, b) => b.length - a.length);
  const BIG = new RegExp("(?<![\\p{L}\\d])(?:" + keys.map(esc).join("|") + ")(?![\\p{L}])", "gu");
  const tr = (s) => {
    let t = s;
    for (const [re, r] of RULES) t = t.replace(re, r);
    return t.replace(BIG, (m) => MAP.get(m) ?? m);
  };
  let lang = "en";
  try {
    lang = localStorage.getItem("th-lang") === "vi" ? "vi" : "en";
  } catch {}
  const touched = new Set(),
    ATTR = ["placeholder", "aria-label", "title"];
  function tNode(n) {
    const v = n.nodeValue;
    if (!v || !v.trim()) return;
    const o = n.__th;
    if (o && v === o.vi) return;
    const vi = tr(v);
    n.__th = { en: v, vi };
    touched.add(n);
    if (vi !== v) n.nodeValue = vi;
  }
  function tAttrs(el) {
    for (const a of ATTR) {
      const v = el.getAttribute && el.getAttribute(a);
      if (!v) continue;
      const k = "__th_" + a,
        o = el[k];
      if (o && v === o.vi) continue;
      const vi = tr(v);
      el[k] = { en: v, vi };
      touched.add(el);
      if (vi !== v) el.setAttribute(a, vi);
    }
  }
  function walk(root) {
    if (root.nodeType === 3) {
      if (root.parentElement && !["SCRIPT", "STYLE"].includes(root.parentElement.tagName)) tNode(root);
      return;
    }
    if (root.nodeType !== 1 || ["SCRIPT", "STYLE"].includes(root.tagName)) return;
    tAttrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) {
        if (!["SCRIPT", "STYLE"].includes(n.parentElement.tagName)) tNode(n);
      } else if (!["SCRIPT", "STYLE"].includes(n.tagName)) tAttrs(n);
    }
  }
  const mo = new MutationObserver((ms) => {
    if (lang !== "vi") return;
    for (const n of touched) if (!n.isConnected) touched.delete(n);
    for (const m of ms) {
      if (!m.target.isConnected) continue;
      if (m.type === "characterData") tNode(m.target);
      else if (m.type === "attributes") tAttrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  function restore() {
    for (const n of touched) {
      if (!n.isConnected) continue;
      if (n.nodeType === 3) {
        const o = n.__th;
        if (o && n.nodeValue === o.vi) n.nodeValue = o.en;
        n.__th = null;
      } else
        for (const a of ATTR) {
          const o = n["__th_" + a];
          if (o && n.getAttribute(a) === o.vi) n.setAttribute(a, o.en);
          n["__th_" + a] = null;
        }
    }
    touched.clear();
  }
  function paint() {
    document.querySelectorAll(".abtn").forEach((x) => {
      x.classList.toggle("on", !!state.pref.largeText);
      x.setAttribute("aria-pressed", !!state.pref.largeText);
    });
    document.documentElement.lang = lang;
    document.querySelectorAll(".langbtn").forEach((b) => {
      b.querySelector("[data-l=en]").classList.toggle("on", lang === "en");
      b.querySelector("[data-l=vi]").classList.toggle("on", lang === "vi");
      b.setAttribute("aria-pressed", lang === "vi");
    });
  }
  function setLang(l) {
    lang = l;
    try {
      localStorage.setItem("th-lang", l);
    } catch {}
    if (l === "vi") walk(document.body);
    else restore();
    paint();
  }
  window.setLang = setLang;
  document
    .querySelectorAll(".langbtn")
    .forEach((b) => b.addEventListener("click", () => setLang(lang === "vi" ? "en" : "vi")));
  document.querySelectorAll(".abtn").forEach((b) =>
    b.addEventListener("click", () => {
      state.pref.largeText = !state.pref.largeText;
      persist();
      $("view").classList.toggle("big", state.pref.largeText);
      $("view").style.fontSize = state.pref.largeText ? "16px" : "";
      paint();
    }),
  );
  mo.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTR,
  });
  paint();
  if (lang === "vi") walk(document.body);
}
export { setupLanguage };
