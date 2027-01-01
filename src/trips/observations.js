import { read, write } from "../core/storage.js";
import { SAIGON_TERMINAL, BINH_KHANH } from "../core/state.js";
import { today } from "./history.js";
import { btn, toast } from "../ui/common.js";
import { esc, $, inDay } from "../core/format.js";
import { renderPage, wire } from "../ui/navigation.js";
import { edges } from "../core/network.js";
const fieldKey = "th5-wait-study";
let waitLog = read(fieldKey, []).filter((o) => Number.isFinite(o.observed) && Number.isFinite(o.model));
function fieldLogUI() {
  const mean = waitLog.reduce((n, x) => n + Math.abs(x.model - x.observed), 0) / (waitLog.length || 1);
  return (
    '<details class="more" id="fieldLog"><summary>Bus 20 · Wait study</summary>' +
    '<p class="hint">Record an actual wait measured at a terminal. The comparison uses the demo departure grid. Keep test values separate.</p>' +
    '<label>Terminal<select class="pinput" id="obsFrom"><option value="A">' +
    SAIGON_TERMINAL +
    '</option><option value="B">' +
    BINH_KHANH +
    "</option></select></label>" +
    '<label>Date<input class="pinput" type="date" id="obsDate" max="' +
    today() +
    '" value="' +
    today() +
    '"></label>' +
    '<div class="split"><label>Reached stop<input class="pinput" type="time" id="obsStart"></label>' +
    '<label>Boarded<input class="pinput" type="time" id="obsEnd"></label></div>' +
    btn("Add observation", "addObs", "ghost full") +
    '<p id="obsMsg" role="status"></p>' +
    (waitLog.length
      ? "<b>Mean absolute error · " +
        mean.toFixed(1) +
        " min (" +
        waitLog.length +
        ")</b>" +
        waitLog
          .map(
            (o, i) =>
              '<div class="old-demo"><small>' +
              esc(o.date) +
              " · " +
              esc(o.from) +
              " · " +
              esc(o.start) +
              " → " +
              esc(o.end) +
              "</small><p>Model · " +
              o.model +
              " min / Observed · " +
              o.observed +
              ' min</p><button class="pbutton small ghost" data-obs="' +
              i +
              '">Remove</button></div>',
          )
          .join("") +
        btn("Export CSV", "csvObs", "full")
      : '<p class="hint">No observations yet.</p>') +
    "</details>"
  );
}
function waitEvents(root) {
  function save() {
    const ok = write(fieldKey, waitLog);
    renderPage();
    $("fieldLog").open = true;
    $("fieldLog").scrollIntoView({ block: "start" });
    if (!ok) toast("Saved in this tab only");
  }
  wire("addObs", () => {
    const date = $("obsDate").value,
      from = $("obsFrom").value === "A" ? SAIGON_TERMINAL : BINH_KHANH,
      start = $("obsStart").value,
      end = $("obsEnd").value;
    const bus = edges.find((x) => x.name === "Bus 20" && x.from === from),
      t = inDay(start),
      scheduled = bus.times.find((x) => x >= t);
    if (
      !date ||
      date > today() ||
      !start ||
      !end ||
      inDay(end) < t ||
      scheduled === undefined ||
      t < bus.times[0] - 60
    ) {
      $("obsMsg").textContent = "Check date and times within the service window.";
      return;
    }
    if (waitLog.some((x) => x.date === date && x.from === from && x.start === start && x.end === end)) {
      $("obsMsg").textContent = "Already recorded.";
      return;
    }
    waitLog.unshift({ date, from, start, end, model: scheduled - t, observed: inDay(end) - t });
    save();
  });
  root.querySelectorAll("[data-obs]").forEach(
    (b) =>
      (b.onclick = () => {
        waitLog.splice(+b.dataset.obs, 1);
        save();
      }),
  );
  wire("csvObs", () => {
    const lines = waitLog.map((x) =>
      [x.date, x.from, x.start, x.end, x.model, x.observed, Math.abs(x.observed - x.model)]
        .map((v) => '"' + String(v).replace(/"/g, '""') + '"')
        .join(","),
    );
    const a = document.createElement("a");
    a.download = "TravelHub-waits.csv";
    a.href = URL.createObjectURL(
      new Blob(
        [
          "\ufeffdate,terminal,arrival,boarding,model_min,observed_min,absolute_error_min\n" +
            lines.join("\n"),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
}

export { fieldLogUI, waitEvents };
