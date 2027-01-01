import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function loadData() {
  const keys = ["locations", "aliases", "schedules", "routes", "fares", "providers"];
  const entries = await Promise.all(keys.map(async key => [
    key, JSON.parse(await readFile(new URL("../data/" + key + ".json", import.meta.url), "utf8"))
  ]));
  return Object.fromEntries(entries);
}

export function validate({ locations, aliases, schedules, routes, fares, providers }) {
  const names = new Set(), ids = new Set();
  for (const {id, name, lat, lon} of locations) {
    assert(name?.trim() && id && !names.has(name) && !ids.has(id), "Duplicate or missing place: " + name);
    assert(Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat)<=90 && Math.abs(lon)<=180,
      "Invalid coordinates: " + name);
    names.add(name);
    ids.add(id);
  }
  for (const [alias, name] of Object.entries(aliases)) {
    assert(names.has(name), "Unknown alias target: " + alias);
  }
  for (const [key, times] of Object.entries(schedules)) {
    assert(Array.isArray(times) && times.length && times.every((t,i) =>
      Number.isInteger(t) && t>=0 && t<1440 && (!i || t>times[i-1])), "Invalid departures: " + key);
  }
  for (const [i,r] of routes.entries()) {
    const label = "routes.json row " + (i+1) + " (" + r.from + " to " + r.to + ")";
    assert(names.has(r.from) && names.has(r.to) && r.from!==r.to, "Invalid endpoints: " + label);
    assert(["Bus","Coach","Ride","Walk"].includes(r.mode), "Unknown mode: " + label);
    assert(Number.isFinite(r.km) && r.km>0 && Number.isInteger(r.min) && r.min>0 &&
      Number.isInteger(r.walk) && r.walk>=0, "Invalid distance or time: " + label);
    if (r.mode==="Bus" || r.mode==="Coach") {
      for (const key of [r.service, r.reverse ?? r.service]) {
        assert(Object.hasOwn(schedules,key), "Missing schedule " + key + ": " + label);
      }
    } else assert(r.service===undefined && r.reverse===undefined, "Unexpected schedule: " + label);
    if (r.mode==="Ride") assert(["Motorbike","Car"].includes(r.name), "Unknown vehicle: " + label);
    else assert(Number.isInteger(r.cost) && r.cost>=0, "Invalid fare: " + label);
  }
  for (const kind of ["car","bike"]) {
    for (const field of ["base","km","time"]) {
      const value = fares[kind]?.[field];
      assert(Number.isFinite(value) && value>=0, "Invalid " + kind + " fare: " + field);
    }
  }
  for (const [key,provider] of Object.entries(providers)) {
    if (provider.url) assert(new URL(provider.url).protocol==="https:", "Invalid link: " + key);
  }
}
