const read = (key, fallback) => {
  try {
    const val = JSON.parse(localStorage.getItem(key)) ?? fallback;
    if (Array.isArray(fallback))
      return Array.isArray(val) ? val.filter((x) => x && typeof x === "object") : fallback;
    if (fallback && typeof fallback === "object")
      return val && typeof val === "object" && !Array.isArray(val) ? { ...fallback, ...val } : fallback;
    return val;
  } catch {
    return fallback;
  }
};
const write = (key, data) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
};

export { read, write };
