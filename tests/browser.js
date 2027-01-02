import { chromium } from "playwright";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { serve } from "../tools/dev.js";

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const server = await serve();
const origin = "http://127.0.0.1:" + server.address().port;
const failures = [];
async function exercise(url, width = 390) {
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    timezoneId: "Asia/Ho_Chi_Minh",
  });
  page.setDefaultTimeout(6500);
  page.on("pageerror", (e) => failures.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) failures.push(r.url());
  });
  await page.route("**/*", (route) => {
    const request = route.request().url();
    if (request.startsWith("http") && new URL(request).origin !== origin) {
      failures.push(request);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(url);
  const click = (s) => page.locator(s).first().click();
  const text = () => page.innerText("#view");
  async function plan(mode, a, b, time = "08:30", people = 1, deadline = "") {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await click(mode ? '[data-focus="' + mode + '"]' : "#homePlan");
    for (const [field, value] of [
      ["#fieldA", a],
      ["#fieldB", b],
    ]) {
      await page.fill(field, value);
      await page.press(field, "Enter");
    }
    await page.fill("#time", time);
    if (people > 1 || deadline) {
      await click("#options summary");
      await page.selectOption("#people", String(people));
      if (deadline) await page.fill("#latestArrival", deadline);
    }
    await click("#find");
  }
  async function cheapest() {
    await click("[data-sort=Cheapest]");
    await click(".choice");
  }
  await plan("", "ga bien hoa", "vgu", "08:30", 1, "09:10");
  assert.match(await text(), /Earliest estimated arrival: 09:11. Late by 1 min/);
  assert.equal(await page.locator(".choice").count(), 0);
  await click(".langbtn");
  await page.getByText(/trễ 1 phút/).waitFor();
  await click(".langbtn");
  await plan("", "ga bien hoa", "vgu");
  await cheapest();
  assert.match(await text(), /28,000/);
  await click("#startTrip");
  await click("#nextStep");
  await page.reload();
  await click("#resumeTrip");
  assert.match(await text(), /Thủ Dầu Một/);
  await click("#nextStep");
  await click("#nextStep");
  await click('[data-rate="4"]');
  await click("#submitReview");
  await page.reload();
  await click("[data-nav=saved]");
  assert.match(await text(), /VGU Campus/);
  assert.equal(await page.locator("#resumeTrip").count(), 0);
  await plan("Bus", "Bến xe buýt Bình Khánh", "Bến xe buýt Sài Gòn", "20:00");
  await cheapest();
  await click("[data-bus]");
  assert.match(await page.innerText("#busPreview"), /Last bus/);
  await click("#busClose");
  await click("#backResults");
  await click("#editAB");
  await page.fill("#time", "20:01");
  await click("#find");
  assert.match(await text(), /No matching route/);
  await click("#unfilter");
  assert.ok(await page.locator(".choice").count());
  await plan("Coach", "TP. Hồ Chí Minh", "Đà Lạt", "08:30", 2);
  await cheapest();
  assert.match(await text(), /698,000/);
  await click('[data-booking="1"]');
  await click("#seatHelp");
  assert.equal(await page.locator("[data-pick-seat]:enabled[aria-pressed=true]").count(), 2);
  await click("#confirmDemo");
  await click("#bookingDone");
  await page.locator("#bookingDialog").waitFor({ state: "detached" });
  await click("#startTrip");
  await click("#boarded");
  await click("#nextStep");
  await click("#arrivalDelay summary");
  await page.fill("#lateMins", "15");
  assert.match(await page.innerText("#laterStatus"), /needs to change/);
  await click("#acceptDelay");
  assert.match(await text(), /21:15/);
  await plan("Ride", "Chợ Bến Thành", "Bến xe buýt Bình Khánh");
  await cheapest();
  await click('[data-leg="0"][data-brand="1"]');
  await click("[data-alternate]");
  await click('[data-booking="0"]');
  await click('[data-switch="Grab"]');
  await click("#fareEdit summary");
  await page.fill("#quotedCost", "157000");
  await page.fill("#quotedWait", "16");
  await click("#applyQuote");
  await click("#confirmDemo");
  await click("#bookingDone");
  await page.locator("#bookingDialog").waitFor({ state: "detached" });
  assert.match(await text(), /157,000/);
  await page.setViewportSize({ width: 320, height: 700 });
  await click("#abtn");
  await click(".langbtn");
  await page.locator("[data-l=vi].on").waitFor();
  assert.ok(
    await page.evaluate(
      () => document.querySelector("#view").scrollWidth <= document.querySelector("#view").clientWidth + 1,
    ),
  );
  assert.deepEqual(failures, []);
  await page.close();
  console.log("Passed workflow at " + width + "px:", url);
}
async function testLocation() {
  let page = await browser.newPage({
    permissions: ["geolocation"],
    geolocation: { latitude: 10.772123, longitude: 106.698123, accuracy: 20 },
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(5000);
  await page.goto(origin);
  await page.click("#homePlan");
  await page.click("#fieldA");
  await page.waitForSelector("#fieldAResult0 small:text('km')");
  assert.equal(await page.innerText("#fieldAResult0 b"), "Chợ Bến Thành");
  assert.equal(await page.locator("#fieldASuggest button").count(), 3);
  await page.click("#fieldAResult0");
  await page.click("#fieldB");
  assert.match(await page.innerText("#fieldBSuggest"), /km/);
  assert.doesNotMatch(await page.innerText("#fieldBSuggest"), /Chợ Bến Thành/);
  assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes("10.772123"));
  await page.close();
  page = await browser.newPage({ permissions: [] });
  page.setDefaultTimeout(5000);
  await page.goto(origin);
  await page.reload();
  await page.click("#homePlan");
  await page.click("#locate");
  await page.waitForSelector("#gpsStatus:text('blocked')");
  await page.fill("#fieldB", "ho guom");
  await page.waitForSelector("#fieldBResult0 b:text('Hồ Gươm')");
  await page.close();
  console.log("Location, exclusion, denied permission and manual fallback passed");
}
async function testOnline(url) {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => failures.push(e.message));
  let requests = 0,
    mode = "blocked";
  const direct = url.startsWith("file:");
  await page.route(direct ? "https://photon.komoot.io/**" : "**/api/places?*", (route) => {
    requests++;
    const params = new URL(route.request().url()).searchParams;
    assert.equal(params.get("countrycode"), "VN");
    if (params.get("q") === "No service") return route.abort();
    return route.fulfill({
      json: {
        features: [
          {
            properties: {
              countrycode: "VN",
              name: "Address test",
              osm_id: 42,
              osm_type: "N",
              street: "Test street",
              housenumber: "17",
            },
            geometry: { coordinates: [106.698111, 10.7725] },
          },
        ],
      },
    });
  });
  await page.route(direct ? "https://router.project-osrm.org/**" : "**/api/road?*", async (route) => {
    assert.match(decodeURIComponent(route.request().url()), /106.698111,10.7725;106.6771769,10.7824171/);
    if (mode === "error") return route.abort();
    if (mode === "blocked") return route.fulfill({ status: 400, json: { code: "NoRoute" } });
    if (mode === "slow") await new Promise((resolve) => setTimeout(resolve, 500));
    return route.fulfill({
      json: {
        code: "Ok",
        waypoints: [{ distance: 2 }, { distance: 7 }],
        routes: [{ distance: 3456, duration: 602, legs: [{ steps: [{ mode: "driving" }] }] }],
      },
    });
  });
  try {
    await page.goto(url);
    await page.click("#homePlan");
    await page.fill("#fieldB", "ga sai gon");
    await page.press("#fieldB", "Enter");
    assert.equal(requests, 0);
    await page.check("#useOnline");
    await page.fill("#fieldA", "No service");
    await page.waitForSelector("#searchStatus:text('unavailable')");
    await page.fill("#fieldA", "Address test");
    await page.click("#fieldASuggest button:has-text('Photon')");
    assert.match(await page.inputValue("#fieldA"), /17 Test street/);
    await page.waitForSelector("#alternativea button");
    await page.click("#find");
    await page.waitForSelector("#searchError:text('No suitable road')");
    assert.match(await page.inputValue("#fieldA"), /17 Test street/);
    mode = "error";
    await page.click("#find");
    await page.waitForSelector("#searchError:text('unavailable')");
    mode = "slow";
    await page.click("#find");
    await page.fill("#time", "10:30");
    await page.waitForSelector("#searchStatus:text('Settings changed')");
    await page.click("#find");
    await page.waitForSelector(".choice:has-text('OSRM')");
    assert.equal(await page.locator(".choice").count(), 1);
    await page.click(".choice");
    const link = new URL(await page.locator(".directions").getAttribute("href"));
    assert.equal(link.searchParams.get("origin"), "10.7725,106.698111");
    assert.equal(link.searchParams.get("destination"), "10.7824171,106.6771769");
    assert.equal(link.searchParams.get("avoid"), "ferries");
    await page.click("#saveTrip");
    await page.reload();
    await page.click("[data-nav=saved]");
    await page.click("[data-open='0']");
    assert.match(await page.innerText("#view"), /Road access offsets/);
    await page.click("#startTrip");
    await page.reload();
    await page.click("#resumeTrip");
    await page.click("#nextStep");
    assert.match(await page.innerText("#view"), /Arrived/);
    assert.equal(requests, 2);
    console.log("Online addresses, network failure, stale request and saved route passed:", url);
  } finally {
    await page.close();
  }
}
async function testBusTransfer(url) {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    timezoneId: "Asia/Ho_Chi_Minh",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(5000);
  const click = (s) => page.locator(s).first().click();
  try {
    await page.goto(url);
    await click("[data-focus=Bus]");
    assert.equal(await page.locator(".bus-picker").count(), 0);
    await page.fill("#fieldA", "Bến xe An Sương");
    await page.press("#fieldA", "Enter");
    await page.fill("#fieldB", "Bến xe buýt Bình Khánh");
    await page.press("#fieldB", "Enter");
    await page.fill("#time", "08:30");
    await click("#find");
    assert.match(await page.innerText(".choice:has-text('Bus 65')"), /Change at Bến xe buýt Sài Gòn/);
    await click(".choice:has-text('Bus 04')");
    const guide = page.locator(".bus-change").first();
    assert.match(await guide.innerText(), /Walk about 250 m/);
    const link = new URL(await guide.locator("a[href*='dir/']").getAttribute("href"));
    assert.equal(link.searchParams.get("travelmode"), "walking");
    assert.notEqual(link.searchParams.get("origin"), link.searchParams.get("destination"));
    await click(".stop-list summary");
    assert.equal(await page.locator(".stop-list[open] li").count(), 33);
    await click('[data-bus="0"]');
    const before = await page.innerText("#busConnection");
    await page.selectOption("#busRun", { index: 1 });
    assert.notEqual(await page.innerText("#busConnection"), before);
    await click("#pinLine");
    assert.equal(await page.getAttribute("#pinLine", "aria-pressed"), "true");
    await click("#busClose");
    await click("#startTrip");
    await click("#boarded");
    const next = () => page.innerText(".stop-progress strong");
    const first = await next();
    await click('[data-move="1"]');
    const second = await next();
    assert.notEqual(first, second);
    await page.reload();
    await click("#resumeTrip");
    assert.equal(await next(), second);
    await click('[data-move="-1"]');
    assert.equal(await next(), first);
    await click(".stop-list summary");
    await click('[data-at-stop="31"]');
    assert.match(await page.innerText(".stop-progress"), /Get ready to get off/);
    await click("#nextStep");
    await click(".langbtn");
    assert.match(await guide.innerText(), /Trạm đầu tiên sau khi lên xe/);
    assert.ok(await page.locator("#view").evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await click(".langbtn");
    await click("#missed");
    assert.match(
      await page.innerText("#view"),
      /Missed departure at 09:55. Replanning from Trạm trung chuyển Hàm Nghi/,
    );
    assert.ok(await page.locator(".choice:has-text('Bus 20')").count());
    assert.deepEqual(errors, []);
    console.log("Bus transfer, stop progression, resumption and missed service passed:", url);
  } finally {
    await page.close();
  }
}
try {
  await testBusTransfer(pathToFileURL("index.html").href);
  await testBusTransfer(origin);
  await testOnline(origin);
  await testOnline(pathToFileURL("index.html").href);
  await testLocation();
  await exercise(pathToFileURL("index.html").href);
  await exercise(origin);
  await exercise(pathToFileURL("index.html").href, 1366);
  await exercise(origin, 1366);
} finally {
  server.close();
  await browser.close();
}
