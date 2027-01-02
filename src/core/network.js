import { fullBus20 } from "./transit.js";
import { estimatedGrabFare } from "./pricing.js";
import routes from "../../data/routes.json" with { type: "json" };
import schedules from "../../data/schedules.json" with { type: "json" };
// Each corridor has two directions. Preserve the order for saved service keys.
const edges = routes.flatMap(
  ({ from, to, mode, name, km, min, cost, walk, service, reverse = service }, i) => {
    if (mode === "Ride") cost = estimatedGrabFare(name === "Car" ? "car" : "bike", km, min);
    const leg = { mode, name, km, min, cost, walk };
    return [
      { ...leg, from, to, times: schedules[service] ?? null, key: i * 2 },
      { ...leg, from: to, to: from, times: schedules[reverse] ?? null, key: i * 2 + 1 },
    ];
  },
);
for (const e of edges) if (e.name === "Bus 20") Object.assign(e, fullBus20(e.from));
const hubs = [...new Set(edges.map((e) => e.from))];

export { edges, hubs };
