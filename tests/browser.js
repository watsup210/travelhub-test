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
  await plan("", "ga bien hoa", "vgu", "08:30", 1, "10:00");
  assert.match(await text(), /Earliest estimated arrival: 10:01. Late by 1 min/);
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
  await page.locator("#bookingDialog").waitFor({state:"detached"});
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
  await page.locator("#bookingDialog").waitFor({state:"detached"});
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
  page = await browser.newPage({permissions: []});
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
try {
  await testLocation();
  await exercise(pathToFileURL("index.html").href);
  await exercise(origin);
  await exercise(pathToFileURL("index.html").href, 1366);
  await exercise(origin, 1366);
} finally {
  server.close();
  await browser.close();
}
