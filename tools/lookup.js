// Local development server only. Never accept arbitrary upstream URLs.
const next = new Map();
export async function lookup(req, res) {
  const query = new URL(req.url, "http://localhost").searchParams;
  const road = req.url.startsWith("/api/road?");
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  const fail = (status) => {
    res.writeHead(status);
    res.end("{}");
  };
  if (req.method !== "GET" || req.headers["sec-fetch-site"] === "cross-site") return fail(403);
  let url;
  if (road) {
    const points = query.get("points") || "";
    if (!/^\d{3}(?:\.\d{1,8})?,\d{1,2}(?:\.\d{1,8})?;\d{3}(?:\.\d{1,8})?,\d{1,2}(?:\.\d{1,8})?$/.test(points))
      return fail(400);
    for (const item of points.split(";")) {
      const [lon, lat] = item.split(",").map(Number);
      if (lat < 8 || lat > 23.5 || lon < 102 || lon > 110) return fail(400);
    }
    url =
      "https://router.project-osrm.org/route/v1/driving/" +
      points +
      "?overview=false&steps=true&radiuses=250;250";
  } else {
    const q = query.get("q")?.trim();
    if (!q || q.length < 2 || q.length > 180) return fail(400);
    url = "https://photon.komoot.io/api/?" + new URLSearchParams({ q, limit: "12", countrycode: "VN" });
  }
  if (Date.now() < next.get(road)) return fail(429);
  next.set(road, Date.now() + 1050);
  try {
    const data = await fetch(url, {
      headers: { "User-Agent": "TravelHubStudent/1.0 (https://github.com/watsup210/travelhub-test)" },
      signal: AbortSignal.timeout(12500),
      redirect: "error",
    });
    if (!data.ok && data.status !== 400) return fail(502);
    const json = await data.json();
    res.end(JSON.stringify(json));
  } catch {
    fail(503);
  }
}
