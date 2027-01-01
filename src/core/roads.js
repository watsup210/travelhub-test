import snapshots from "../../data/roads.json" with { type: "json" };

const cache = new Map();
export const roadKey = (a, b) => [a, b].map((p) => p.lon + "," + p.lat).join(";");
export function localServer() {
  return location.pathname === "/src/index.html" && ["localhost", "127.0.0.1"].includes(location.hostname);
}

export function savedRoad(points) {
  return cache.get(points) || snapshots.find((r) => r.points === points);
}

export function parseRoad(data, points) {
  if (["NoRoute", "NoSegment"].includes(data?.code)) return { blocked: true };
  const r = data?.routes?.[0];
  const offsets = data?.waypoints?.map((p) => p?.distance);
  if (
    data?.code !== "Ok" ||
    !r ||
    r.legs?.length !== 1 ||
    offsets?.length !== 2 ||
    !offsets.every((n) => Number.isFinite(n) && n >= 0) ||
    ![r.distance, r.duration].every((n) => Number.isFinite(n) && n >= 0)
  )
    throw Error("Invalid route");
  const steps = r.legs[0].steps;
  if (!Array.isArray(steps) || !steps.length || !steps.every((s) => s?.mode)) throw Error("Missing steps");
  if (!r.distance || !r.duration || offsets.some((n) => n > 250) || steps.some((s) => s.mode !== "driving"))
    return { blocked: true };
  return {
    points,
    km: r.distance / 1000,
    min: Math.ceil(r.duration / 60),
    offsets: offsets.map(Math.ceil),
    source: "OSRM",
    date: new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }),
  };
}

let nextRequest = 0;
export async function getRoad(points) {
  if (cache.has(points)) return cache.get(points);
  const url = localServer()
    ? "/api/road?" + new URLSearchParams({ points })
    : "https://router.project-osrm.org/route/v1/driving/" +
      points +
      "?overview=false&steps=true&radiuses=250;250";
  try {
    const wait = Math.max(0, nextRequest - Date.now());
    nextRequest = Date.now() + wait + 1150;
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    const res = await fetch(url, { signal: AbortSignal.timeout(14500), referrerPolicy: "no-referrer" });
    if (!res.ok && res.status !== 400) throw Error("Unavailable");
    const road = parseRoad(await res.json(), points);
    if (!road.blocked) cache.set(points, road);
    return road;
  } catch {
    return { unavailable: true };
  }
}
