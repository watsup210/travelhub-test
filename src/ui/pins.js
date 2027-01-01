import { btn, toast } from "./common.js";
import { excludedNames, nearbyStop, myPins, pin, indexKey, directory, addPrivatePoint, PLACES } from "../core/catalog.js";
import { esc, $ } from "../core/format.js";
import { wire, renderPage } from "./navigation.js";
import { resolveExact, setSelectedPlace, forgetRecent } from "../core/search.js";
import { clearDiscovery } from "./discovery.js";
import { write } from "../core/storage.js";
import { searchStatus } from "./suggestions.js";
import { state } from "../core/state.js";
function customPlaceForm() {
  return (
    '<details class="more" id="personal"><summary>Add a place offline</summary>' +
    '<p class="hint">Save a nickname for a listed road stop using its coordinates.</p>' +
    '<label>Name or address<input class="pinput" id="pinName" maxlength="96" autocomplete="off"></label>' +
    '<label>Latitude, longitude<input class="pinput" id="pinCoords" placeholder="10.948, 106.823"></label>' +
    '<div class="btnrow">' +
    btn("Use as start", "pinA", "ghost small") +
    btn("Use as destination", "pinB", "ghost small") +
    '</div><p role="status" id="pinError"></p>' +
    myPins
      .map(
        (p, i) =>
          '<div class="feedback"><span>' +
          esc(p.name) +
          '</span><button class="pbutton ghost small" data-unpin="' +
          i +
          '">Remove</button></div>',
      )
      .join("") +
    "</details>"
  );
}
function pinEvents(root) {
  for (const side of ["A", "B"])
    wire("pin" + side, () => {
      const name = $("pinName").value.trim(),
        p = pin($("pinCoords").value),
        msg = $("pinError");
      if (!p || indexKey(name).length < 2 || pin(name) || /^\d+\s*,/.test(name))
        return (msg.textContent = "Enter a name and valid coordinates in Vietnam.");
      if (excludedNames.has(indexKey(name)) || !nearbyStop(p, 0.001)) return (msg.textContent = "Use coordinates of a listed road stop.");
      if (resolveExact(name) || directory.has(indexKey(name)))
        return (msg.textContent = "Choose a different name for this pin.");
      const item = { name, lat: p.lat, lon: p.lon };
      myPins.push(item);
      addPrivatePoint(item);
      clearDiscovery();
      const ok = write("th5-pins", myPins);
      const chosen = directory.get(indexKey(name));
      setSelectedPlace(side.toLowerCase(), chosen);
      $("field" + side).value = name;
      renderPage();
      searchStatus(ok ? "Place saved" : "Saved in this tab only");
      $("field" + side).scrollIntoView({ block: "nearest" });
    });
  root.querySelectorAll("[data-unpin]").forEach(
    (b) =>
      (b.onclick = () => {
        const x = myPins.splice(+b.dataset.unpin, 1)[0],
          k = indexKey(x.name),
          p = directory.get(k);
        if (p?.source === "Saved here") {
          PLACES.splice(PLACES.indexOf(p), 1);
          directory.delete(k);
        }
        forgetRecent(x.name);
        for (const key of ["a", "b"])
          if (state[key] === x.name) {
            state[key] = "";
            state[key + "Place"] = null;
            state.selected = null;
          }
        const ok = write("th5-pins", myPins);
        clearDiscovery();
        renderPage();
        $("personal").open = true;
        if (!ok) toast("Changed in this tab only");
      }),
  );
}

export { customPlaceForm, pinEvents };
