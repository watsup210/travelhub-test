import { $ } from "../core/format.js";
import { state } from "../core/state.js";
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (el.style.display = "none"), 2200);
}

function btn(text, id, klass = "") {
  return '<button class="pbutton ' + klass + '" id="' + id + '">' + text + "</button>";
}

function modeIcon(name) {
  const paths = {
    Motorbike:
      '<circle cx="5" cy="16" r="3.5"/><circle cx="19" cy="16" r="3.5"/><path d="M5 16l5-7h5l4 7m-5-11h2l1.5 4H15M5 16h6l4-7M3 9h5l3 7"/>',
    Ride: '<path d="M5 13l1.5-5h11L19 13M4 13h16v5H4z"/><path d="M7 18v2m10-2v2M8 10h8"/>',
    Bus: '<rect x="5" y="3" width="14" height="17" rx="3"/><path d="M5 11h14M8 16h2m4 0h2M8 20v2m8-2v2"/>',
    Coach: '<rect x="4" y="4" width="16" height="15" rx="2"/><path d="M4 11h16M8 16h2m4 0h2M7 19v2m10-2v2"/>',
    Walk: '<circle cx="13" cy="4" r="2"/><path d="M12 7l-3 5 4 2 2 6m-6-8l-4 4m8-4 5 2m-7 0-2 6"/>',
  };
  return (
    '<span class="mode-glyph"><svg viewBox="0 0 24 24" aria-hidden="true">' +
    (paths[name] || paths.Ride) +
    "</svg></span>"
  );
}
function transportStrip() {
  return (
    '<div class="service-strip"><span class="service-pill">' +
    modeIcon("Ride") +
    'Ride-hailing</span><span class="service-pill">' +
    modeIcon("Bus") +
    'Public bus</span><span class="service-pill">' +
    modeIcon("Coach") +
    "Coach</span></div>"
  );
}
function walkLevels() {
  return (
    '<label>Walking limit</label><div class="tabs" id="walkSeg">' +
    [
      [300, "300 m"],
      [900, "900 m"],
      [0, "No limit"],
    ]
      .map(
        ([v, t]) =>
          '<button type="button" data-walk="' +
          v +
          '" class="' +
          ((state.maxWalk > 0 ? state.maxWalk : 0) === v ? "on" : "") +
          '">' +
          t +
          "</button>",
      )
      .join("") +
    '</div><p class="hint" id="walkHint">' +
    {
      300: "Up to 300 m on foot in total.",
      900: "Up to 900 m on foot in total.",
      0: "No limit on walking.",
    }[state.maxWalk > 0 ? state.maxWalk : 0] +
    "</p>"
  );
}
function modeToggles() {
  return (
    '<label class="field-label">Transport</label><div class="option-strip">' +
    [
      ["Ride", "Ride"],
      ["Bus", "Bus"],
      ["Coach", "Coach"],
    ]
      .map(
        ([m, label]) =>
          '<label><input type="checkbox" data-allow="' +
          m +
          '" ' +
          (state.allowedModes.includes(m) ? "checked" : "") +
          ">" +
          label +
          "</label>",
      )
      .join("") +
    "</div>"
  );
}

// Local vector illustrations. These are not tracking maps.
function vehicleArt(mode) {
  const car = mode === "Ride",
    coach = mode === "Coach";
  const body = car
    ? '<path fill="#2262e5" d="M6 36q1-5 9-7l8-9q2-3 9-3h17q6 0 10 4l9 8 12 3q4 1 4 6v5H5Z"/><path fill="#beddff" d="M20 29l8-9h20q5 0 9 4l5 5Z"/><path stroke="#1748aa" stroke-width="3" d="M40 18v12"/><path fill="#103d9e" d="M5 39h79v5H5z"/><path stroke="#83acff" stroke-width="2" d="M8 33h64"/><path fill="#fff" d="M74 33h8v4h-5z"/><rect x="5" y="33" width="5" height="4" rx="1" fill="#fa7351"/>'
    : '<path d="M5 41V14Q5 8 11 8H71Q78 8 80 15L85 30V43H5Z" fill="' +
      (coach ? "#193762" : "#2163e4") +
      '"/>' +
      '<path fill="#b8dbff" d="M9 12H70Q75 12 77 17L80 26H9Z"/>' +
      (coach
        ? '<path d="M5 37Q35 40 55 32L85 29V42H5" fill="#4a8fff"/><path d="M5 35Q35 38 55 30L85 28" stroke="white" fill="none" stroke-width="2"/><path d="M20 11V27M36 11V27M52 11V27M68 11V27" stroke="#193762" stroke-width="1.5"/>'
        : '<path d="M6 31H84V37H6Z" fill="#ffffff"/><path d="M22 11V28M38 11V28M54 11V28M70 11V28" stroke="#2163e4" stroke-width="2"/><path d="M31 14h10v28H31zM59 14h10v28H59z" fill="#153463"/><path d="M36 16v23m28-23v23" stroke="#81b2ff"/><path d="M23 6h31" stroke="#769bed" stroke-width="3"/>') +
      '<path d="M79 36h6v3h-6" fill="#fff1b1"/><rect x="5" y="33" width="4" height="6" fill="#f86a53"/>';
  return (
    '<svg aria-hidden="true" viewBox="0 0 90 56"><ellipse cx="45" cy="48" rx="42" ry="3" fill="#263d671e"/>' +
    body +
    [19, coach ? 68 : 67]
      .map(
        (x) =>
          '<circle cx="' +
          x +
          '" cy="43" r="7" fill="#112443"/><circle cx="' +
          x +
          '" cy="43" r="3.2" fill="#c5dafa"/>',
      )
      .join("") +
    "</svg>"
  );
}
function cityArt(id) {
  const blocks = [
    [0, 26, 24],
    [20, 41, 16],
    [38, 34, 14],
    [58, 52, 14],
    [78, 25, 18],
    [92, 38, 18],
    [134, 24, 18],
    [151, 40, 21],
    [175, 54, 17],
    [194, 31, 24],
    [221, 45, 15],
    [273, 33, 23],
    [301, 57, 24],
    [325, 72, 14],
    [345, 45, 16],
    [360, 58, 24],
    [378, 24, 32],
  ];
  const towers = blocks
    .map(
      ([x, h, w], i) =>
        '<g transform="translate(' +
        x +
        " " +
        (134 - h) +
        ')"><rect width="' +
        w +
        '" height="' +
        h +
        '" rx="1" fill="' +
        ["#8cafe6", "#628fdc", "#4678ce"][i % 3] +
        '"/><path d="M4 3v' +
        (h - 4) +
        'm5 0V3" stroke="#d9f2ff" stroke-opacity=".7" stroke-dasharray="4 4" stroke-width="2"/></g>',
    )
    .join("");
  return (
    '<svg class="sky" aria-hidden="true" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax meet"><defs><linearGradient id="' +
    id +
    '" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#5893f2"/><stop offset="1" stop-color="#b8e2ff"/></linearGradient></defs>' +
    '<rect width="400" height="160" fill="url(#' +
    id +
    ')"/><circle cx="309" cy="50" r="29" fill="#ffdfb0"/>' +
    '<path d="M25 40h52M50 34h31M180 66h45M260 55h37M288 58h30M150 35h12" stroke-linecap="round" stroke="#e5f6ff" stroke-width="3" opacity=".8"/>' +
    '<path fill="#b9dafa" d="M0 106Q76 67 123 90T231 87Q265 70 321 91L400 80V141H0Z"/>' +
    towers +
    '<path fill="#2655ad" d="M96 134V70H104V48H111V29H116V15H119V40H125V55H132V80H138V134Z"/><path stroke="#87bdff" d="M111 29v102m5-112v82m5-59v53m-17-44v66m22-58v55" stroke-width="2"/>' +
    '<path d="M0 131L0 102H30V115H52V98H79V110H102V125H147V109H191V122H224V112H247V124H278V107H312V95H331V109H355V100H381V90H400V138H0" fill="#3366bd"/>' +
    '<path d="M0 129H400V160H0Z" fill="#1b4fa3"/><path d="M30 143h90m-66 6h33m57-10h88m-65 11h80m31-6h41m-30 5h11m14-11h47" stroke="#609deb" stroke-width="2" stroke-linecap="round"/>' +
    '<path fill="none" stroke="#cbe6ff" stroke-width="1.3" d="M86 125L246 58L374 125M112 125L246 63L349 125M139 125L246 69L325 125M165 125L246 75L302 125M190 125L246 81L280 125M216 125L246 88L263 125"/>' +
    '<path d="M233 142L246 46L254 142" fill="none" stroke="#e1f1ff" stroke-width="4"/><path d="M0 130L400 122" stroke="#122f6a" stroke-width="7"/><path d="M0 127L400 119" stroke="#e7f5ff" stroke-width="3"/>' +
    '<path d="M0 148Q16 134 45 146T112 152L146 160H0Z M313 160Q350 143 380 145T400 139V160Z" fill="#102b58"/>' +
    '<g transform="translate(143 99) scale(.49)">' +
    vehicleArt("Bus").replace("<svg ", '<svg width="90" height="56" ') +
    "</g></svg>"
  );
}

export { btn, modeIcon, toast, cityArt, vehicleArt, walkLevels, modeToggles };
