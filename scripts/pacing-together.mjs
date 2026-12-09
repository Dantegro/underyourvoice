// Pacing for two officers in one house: a host and a guest, joined as players join, each walked by a bot at real speed, since a
// guest's game follows the host's over the line and can't be run fast. Measures, for each officer apart, what `pacing.mjs` measures
// for one: when they first had something to notice, the longest stretch with nothing, how many searches were after them, and how
// often it found them. The point is that the guest isn't left out: a house that's busy for the host and quiet for the guest fails.
// Needs the dev server.
//
//   npm run pacing:together                       6 minutes, every haunting, two pairs at a time (about 15 minutes)
//   npm run pacing:together -- --minutes 4 --haunting spiteful
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const port = arg("port", "5173");
const base = `http://localhost:${port}/`;
const minutes = Number(arg("minutes", 6));
const pairs = Number(arg("pairs", 2));
const hauntings = arg("haunting", null) ? [arg("haunting")] : ["grieving", "unaware", "unfinished", "spiteful"];
/** What each officer's visit is held to: something within 90 s, and no stretch with nothing for longer than the solo target allows. */
const QUIET_MOST = 90;
const FIRST_BY = 90;

// One browser, a context each: kept profiles (`browse` in launch.mjs) were no faster here, since it waits on real time (2026-12-09).
const browser = await chromium.launch({
  headless: false,
  args: ["--mute-audio", "--force_high_performance_gpu", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});

async function officer() {
  const context = await browser.newContext({ viewport: { width: 640, height: 400 } });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e.stack ?? e).slice(0, 400)));
  await page.addInitScript(() => {
    let locked = null;
    const changed = () => setTimeout(() => document.dispatchEvent(new Event("pointerlockchange")));
    Object.defineProperty(Document.prototype, "pointerLockElement", { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () {
      locked = this;
      changed();
      return Promise.resolve();
    };
    Document.prototype.exitPointerLock = () => {
      locked = null;
      changed();
    };
  });
  return { page, errors, context };
}

const ready = (page) => page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 180000 });

/** In the page: what this officer notices, and a bot that walks room to room, going dark and still while the house is quiet. */
function drive({ isHost, seed }) {
  const { world } = window;
  const log = (window.paced = { noticed: [], entered: world.clock.time });
  const add = world.notebook.add.bind(world.notebook);
  world.notebook.add = (entry, ...a) => {
    log.noticed.push(world.clock.time);
    return add(entry, ...a);
  };
  const rooms = world.rooms;
  const middle = (r) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 });
  const links = world.house.links.filter((l) => l.rooms.every((r) => rooms.includes(r)));
  const cam = world.player.camera;
  let rnd = seed;
  const random = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  let room = world.player.room;
  let legs = [];
  let stayUntil = 0;
  window.quiet = false;
  setInterval(() => {
    const now = world.clock.time;
    if (world.lost?.isOn || world.player.isOut) return (legs = []);
    // Dark and still through a silence and the search after it, as dispatch says. The host's game says when (`window.quiet`).
    world.player.flashlightOn = !window.quiet;
    if (window.quiet || now < stayUntil) return void (cam.rotation.y += 0.03);
    if (!legs.length) {
      const out = links.filter((l) => l.rooms.includes(room));
      const link = out[Math.floor(random() * out.length)];
      if (!link) return;
      const next = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
      legs = [{ x: link.point.x, z: link.point.z }, middle(next)];
      room = next;
    }
    const to = legs[0];
    const dx = to.x - cam.position.x;
    const dz = to.z - cam.position.z;
    const d = Math.hypot(dx, dz);
    const step = 1.2 * 0.05;
    if (d < step) {
      legs.shift();
      if (!legs.length) stayUntil = now + 4 + random() * 12;
      return;
    }
    cam.position.x += (dx / d) * step;
    cam.position.z += (dz / d) * step;
    cam.position.y = 1.7;
    cam.rotation.y = Math.atan2(dx, dz);
  }, 50);
  if (!isHost) return;
  // Only the host's game has the ghost: who it looked for and who it found.
  const g = window.ghost;
  const host = world.player;
  Object.assign(log, { searches: { host: 0, guest: 0 }, found: { host: 0, guest: 0 } });
  let was = null;
  setInterval(() => {
    const s = g.search;
    if (s && s !== was) log.searches[s.officer === host ? "host" : "guest"]++;
    was = s;
  }, 100);
  const begin = world.lost.begin.bind(world.lost);
  world.lost.begin = (...a) => {
    log.found[world.lost.elsewhere ? "guest" : "host"]++;
    return begin(...a);
  };
}

async function visit(haunting, caseNumber) {
  const host = await officer();
  const guest = await officer();
  try {
    await Promise.all([host.page.goto(`${base}?case=${caseNumber}&weather=clear&haunting=${haunting}&site=${arg("site", "house")}`), guest.page.goto(base)]);
    await Promise.all([ready(host.page), ready(guest.page)]);
    for (const { page } of [host, guest]) {
      await page.mouse.click(320, 200);
      await page.waitForTimeout(1500);
      await page.click("#together-open");
    }
    await host.page.click("#host");
    await host.page.waitForFunction(() => /code: \w{5}/.test(document.getElementById("together-status").textContent), null, { timeout: 15000 });
    const code = /code: (\w{5})/.exec(await host.page.evaluate(() => document.getElementById("together-status").textContent))[1];
    await guest.page.fill("#join-code", code);
    await guest.page.click("#join");
    await guest.page.waitForURL(/join=/, { timeout: 15000 });
    await ready(guest.page);
    await host.page.waitForFunction(() => /at the car/.test(document.getElementById("together-status").textContent), null, { timeout: 30000 });
    for (const { page } of [host, guest]) {
      if (await page.isVisible("#panel-together")) await page.click("#panel-together .back");
      await page.click("#go");
    }
    await host.page.waitForTimeout(1000);
    await host.page.evaluate(() => window.walkie.skipIntro());
    await guest.page.evaluate(() => window.world.frontDoor.interact());
    await host.page.waitForTimeout(1500);
    // Both in, in the hallway, and off.
    for (const [{ page }, dz] of [[host, -1], [guest, 1]]) {
      await page.evaluate((dz) => {
        const r = window.world.house.rooms.hallway;
        window.world.player.camera.position.set((r.minX + r.maxX) / 2, 1.7, (r.minZ + r.maxZ) / 2 + dz);
      }, dz);
    }
    await host.page.evaluate(drive, { isHost: true, seed: caseNumber });
    await guest.page.evaluate(drive, { isHost: false, seed: caseNumber + 7 });
    const ends = Date.now() + minutes * 60000;
    while (Date.now() < ends) {
      const quiet = await host.page.evaluate(() => window.ghost.rhythm.isHushed || Boolean(window.ghost.search));
      await Promise.all([host, guest].map(({ page }) => page.evaluate((q) => (window.quiet = q), quiet)));
      await host.page.waitForTimeout(1000);
    }
    const [h, g] = await Promise.all([host.page.evaluate(() => ({ ...window.paced, now: window.world.clock.time })), guest.page.evaluate(() => ({ ...window.paced, now: window.world.clock.time }))]);
    const measure = (p) => {
      const times = p.noticed.map((t) => t - p.entered).sort((a, b) => a - b);
      let quiet = 0;
      for (let i = 0, last = 60; i <= times.length; i++) {
        const t = i < times.length ? times[i] : p.now - p.entered;
        if (t < 60) continue;
        quiet = Math.max(quiet, t - last);
        last = t;
      }
      return { first: times[0] ?? null, quiet, notes: times.length };
    };
    return { haunting, host: { ...measure(h), searches: h.searches.host, found: h.found.host }, guest: { ...measure(g), searches: h.searches.guest, found: h.found.guest }, errors: [...new Set([...host.errors, ...guest.errors])] };
  } catch (error) {
    return { haunting, error: String(error).split("\n")[0], errors: [...host.errors, ...guest.errors] };
  } finally {
    await host.context.close();
    await guest.context.close();
  }
}

const queue = hauntings.map((haunting, i) => ({ haunting, caseNumber: 12345 + i * 37 }));
let warned = 0;
let failed = 0;
await Promise.all(
  Array.from({ length: Math.min(pairs, queue.length) }, async (_, lane) => {
    await new Promise((ok) => setTimeout(ok, lane * 8000));
    for (let job = queue.shift(); job; job = queue.shift()) {
      const r = await visit(job.haunting, job.caseNumber);
      if (r.error) {
        failed++;
        console.log(`FAIL  ${r.haunting}: ${r.error}`);
        continue;
      }
      const line = (who, o) => `${who} first ${o.first?.toFixed(0) ?? "-"} s, quiet ${o.quiet.toFixed(0)} s, ${o.notes} notes, ${o.searches} searches after them, found ${o.found}`;
      const bad = ["host", "guest"].filter((who) => r[who].first === null || r[who].first > FIRST_BY || r[who].quiet > QUIET_MOST);
      if (r.errors.length) failed++;
      else if (bad.length) warned++;
      console.log(`${r.errors.length ? "FAIL" : bad.length ? "WARN" : "PASS"}  ${r.haunting.padEnd(10)} ${line("host", r.host)} | ${line("guest", r.guest)}`);
      for (const e of r.errors.slice(0, 3)) console.log(`      console: ${e}`);
    }
  }),
);
console.log(`\n${hauntings.length} visits together, ${failed} failed, ${warned} warned (each officer: something by ${FIRST_BY} s, nothing quiet longer than ${QUIET_MOST} s).`);
await browser.close();
process.exit(failed ? 1 : 0);
