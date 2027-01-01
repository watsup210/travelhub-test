// Normalise clock time to hours and fares to units of 100,000 VND. Lower scores rank first.
function scoreJourney({ cost, duration, walk, transfers, family }, reviews, p) {
  const ratings = reviews.filter((r) => r.family === family);
  const avg = ratings.length ? ratings.reduce((s, r) => s + r.score, 0) / ratings.length : 3;
  const score =
    ((p.cost * cost) / 100000 + (p.speed * duration) / 60) / (p.cost + p.speed || 1) +
    (p.walk ? walk / 1000 : 0) +
    (p.transfers ? transfers * 0.25 : 0) +
    (3 - avg) * 0.08;

  return { avg, score };
}
function compareJourneys(a, b, { sort, timeMode }) {
  return sort === "Fastest"
    ? (timeMode === "depart" ? a.end - b.end : b.start - a.start) || a.duration - b.duration
    : sort === "Cheapest"
      ? a.cost - b.cost || a.duration - b.duration
      : a.score - b.score;
}
export { scoreJourney, compareJourneys };
