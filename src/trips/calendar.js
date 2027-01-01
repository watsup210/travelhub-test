import { state } from "../core/state.js";
import { eligible, service } from "../ui/providers.js";
import { bookedLeg } from "./receipts.js";
import { money } from "../core/format.js";
// A file download only. Calendar apps choose whether to import or show alerts.
function calendarControl(r, i) {
  return (
    '<div class="calendar"><button data-calendar type="button">' +
    (i == null ? "Export trip to calendar" : "Save reminder") +
    "</button><small>Demo .ics · Import to enable alerts. Check the date before use.</small></div>"
  );
}
function calendarText(r, indices = r.legs.map((_, i) => i)) {
  const stamp = (ms) =>
    new Date(ms)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const at = (m) => stamp(Date.parse(state.tripDate + "T00:00:00+07:00") + m * 60000);
  const escapeICS = (s) =>
    String(s)
      .replace(/\\/g, "\\\\")
      .replace(/\r\n|\r|\n/g, "\\n")
      .replace(/([,;])/g, "\\$1");
  const encoder = new TextEncoder();
  function fold(s) {
    let bytes = 0,
      line = "";
    for (const char of s) {
      const n = encoder.encode(char).length;
      if (bytes + n > 75) {
        line += "\r\n ";
        bytes = 1;
      }
      line += char;
      bytes += n;
    }
    return line;
  }
  const fields = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TravelHub//TravelHub Plus 6//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const i of indices) {
    const e = r.legs[i],
      ticket = eligible(e) && bookedLeg(e);
    const title = "TravelHub Demo · " + service(e) + " → " + e.to;
    const desc = [
      e.from + " → " + e.to,
      "Group · " + money(e.cost),
      ticket?.seats ? "Demo seats " + ticket.seats : "",
      "Practice itinerary. No ticket or payment.",
    ]
      .filter(Boolean)
      .join("\n");
    const uid = Array.from(crypto.getRandomValues(new Uint32Array(4)), (x) =>
      x.toString(16).padStart(8, "0"),
    ).join("");
    fields.push(
      "BEGIN:VEVENT",
      "UID:" + uid + "@travelhub.local",
      "DTSTAMP:" + stamp(Date.now()),
      "DTSTART:" + at(e.start),
      "DTEND:" + at(e.end),
      "SUMMARY:" + escapeICS(title),
      "LOCATION:" + escapeICS(e.from),
      "DESCRIPTION:" + escapeICS(desc),
      "STATUS:TENTATIVE",
    );
    if (e.mode !== "Walk") {
      const early = e.mode === "Coach" ? 15 : Math.max(5, e.prep);
      fields.push(
        "BEGIN:VALARM",
        "TRIGGER:-PT" + early + "M",
        "ACTION:DISPLAY",
        "DESCRIPTION:" + escapeICS("Get ready · " + title),
        "END:VALARM",
      );
      if (e.min > 5)
        fields.push(
          "BEGIN:VALARM",
          "TRIGGER;RELATED=END:-PT5M",
          "ACTION:DISPLAY",
          "DESCRIPTION:" + escapeICS("Next stop · " + e.to),
          "END:VALARM",
        );
    }
    fields.push("END:VEVENT");
  }
  return [...fields, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
function saveCalendar(r, indices) {
  if (!r) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([calendarText(r, indices)], { type: "text/calendar;charset=utf-8" }));
  a.download = "TravelHub-Demo-" + state.tripDate + (indices ? "-leg-" + (indices[0] + 1) : "") + ".ics";
  (document.querySelector("dialog[open]") || document.body).append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export { calendarControl, saveCalendar };
