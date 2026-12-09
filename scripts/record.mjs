// A person playing, measured the way `pacing.mjs` measures its bots, so the bots and the targets can be checked against real play.
// Needs the dev server. Opens a window with sound and the real mouse; play as you would, and close the window when you're done.
//
//   npm run record                                   any haunting
//   npm run record -- --haunting grieving --case 777
//   npm run record -- --site motel
//   npm run record -- --summary                      nobody plays: every visit recorded so far, beside the bots
//
// Writes out/plays/<time>.json and prints the visit beside the targets (`targets.mjs`) and beside the bots of the last pacing run
// (out/pacing/last.json): where you differ from every bot, the bots are what's wrong. It also keeps how you played (`did`: how
// fast, how long in a room, the light, the radio, hiding, what you did at a silence), set beside each bot's settings (`BOTS`),
// which is what to tune them from. A visit where nobody went in isn't kept.
import { browse } from "./launch.mjs";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { BOTS, TARGETS } from "./targets.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const port = arg("port", "5173");
const query = [arg("haunting", null) && `haunting=${arg("haunting")}`, arg("case", null) && `case=${arg("case")}`, `site=${arg("site", "house")}`].filter(Boolean).join("&");

const min = (s) => (s === null || s === undefined ? "-" : (s / 60).toFixed(1));
const median = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);
if (args.includes("--summary")) {
  beside(null);
  process.exit(0);
}

// A kept profile, so the shaders are ready from the last time (`browse`); what the game saved is wiped first, as before.
const browser = await browse({ args: ["--force_high_performance_gpu", "--start-maximized"], viewport: null });
const { page } = browser;
// With nobody there, the window isn't in front and is refused the mouse, so `--auto` never got past the title: capture is faked
// for it, as smoke's is. A person playing gets the real thing.
if (arg("auto", null))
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
await page.goto(`http://localhost:${port}/${query ? `?${query}` : ""}`);
console.log("Play, and close the window when you're done.");
if (arg("auto", null)) {
  await page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 180000 });
  await page.mouse.click(400, 300);
  await page.waitForTimeout(2500);
  await page.click("#go");
}
await page.waitForFunction(() => document.getElementById("menu")?.hidden === true && window.world, null, { timeout: 0 });

// The same things the bots are measured by, sampled as it goes.
await page.evaluate(() => {
  const { world, ghost: g } = window;
  const log = (window.played = { entered: world.player.enteredAt ?? world.clock.time, wentIn: false, noticed: [], silences: 0, searches: [], stages: {}, takings: [], sightings: 0, found: 0, lost: 0, ended: world.clock.time, haunting: g.haunting.name, sense: g.sense });
  // How they played, for tuning the bots: seconds of each, and what they did how often.
  const did = (log.did = { seconds: 0, moving: 0, metres: 0, running: 0, crouched: 0, lightOn: 0, hidden: 0, hides: 0, radio: 0, calledOut: 0, stays: [], rooms: [], reacted: [], slipped: 0 });
  for (const [thing, key] of [[world.walkie, "radio"], [world.calling, "calledOut"]]) {
    const choose = thing.choose.bind(thing);
    thing.choose = (...a) => (did[key]++, choose(...a));
  }
  let last = null;
  let cameIn = null;
  let hushedAt = null;
  const add = world.notebook.add.bind(world.notebook);
  world.notebook.add = (entry, ...a) => {
    log.noticed.push(world.clock.time);
    return add(entry, ...a);
  };
  const noteSight = g.noteSight.bind(g);
  g.noteSight = (text, kind, ...rest) => {
    if (kind !== "search") log.sightings++;
    return noteSight(text, kind, ...rest);
  };
  const begin = world.lost.begin.bind(world.lost);
  world.lost.begin = (...a) => {
    log.lost++;
    return begin(...a);
  };
  let wasHushed = false;
  let wasSearching = false;
  const sample = () => {
    const now = world.clock.time;
    log.ended = now;
    const { player } = world;
    const p = player.camera.position;
    const inside = player.enteredAt != null;
    log.wentIn = inside;
    // Only while the night's going on and they're in it: paused, the clock stands still.
    const dt = last ? now - last.t : 0;
    if (inside && dt > 0 && dt < 5 && !world.lost.isOn && !player.isOut) {
      const d = Math.hypot(p.x - last.x, p.z - last.z);
      did.seconds += dt;
      if (d / dt > 0.3 && !player.hiding) (did.moving += dt), (did.metres += d), player.sprinting && (did.running += dt);
      if (player.isCrouched) did.crouched += dt;
      if (player.flashlightOn) did.lightOn += dt;
      if (player.hiding) did.hidden += dt;
      if (player.hiding && !last.hiding) did.hides++;
      const room = player.room.name;
      if (room !== last.room) {
        if (cameIn !== null) did.stays.push(+(now - cameIn).toFixed(1));
        cameIn = now;
      }
      if (!did.rooms.includes(room)) did.rooms.push(room);
      // At a silence: how long before they put the light out or were hidden, or that they never did.
      if (hushedAt !== null && (!player.flashlightOn || player.hiding)) (did.reacted.push(+(now - hushedAt).toFixed(1)), (hushedAt = null));
    }
    last = { t: now, x: p.x, z: p.z, hiding: Boolean(player.hiding), room: inside ? player.room.name : null };
    // Timed from going in through the door, as the bots are.
    if (world.player.enteredAt != null) log.entered = world.player.enteredAt;
    log.found = world.taken.found;
    if (world.hold.stage > 0 && log.stages[world.hold.stage] === undefined) log.stages[world.hold.stage] = now;
    const hushed = g.rhythm.isHushed;
    if (hushed && !wasHushed) log.silences++, log.noticed.push(now), (hushedAt = now);
    if (!hushed && wasHushed && hushedAt !== null) did.slipped++, (hushedAt = null);
    wasHushed = hushed;
    // As the bots are measured: it looking for them, or having them, isn't a quiet stretch.
    if ((g.search || world.lost.isOn || player.isOut) && now - (log.noticed[log.noticed.length - 1] ?? 0) > 5) log.noticed.push(now);
    if (g.search && !wasSearching) log.searches.push(now);
    wasSearching = Boolean(g.search);
    for (const what of ["voice", "heart", "ways"]) if (world.taken.got(what) && !log.takings.some((t) => t.what === what)) log.takings.push({ what, at: now });
  };
  setInterval(sample, 250);
  window.sampleNow = sample;
});

let played = null;
// `--auto 300`: nobody plays, the night runs that many seconds by itself and the window closes. Only to check this script.
if (arg("auto", null)) {
  // Stood in the hallway, so that what's measured from going in is.
  for (let done = 0; done < Number(arg("auto")); done++)
    await page.evaluate(() => {
      const { world } = window;
      const r = world.house.rooms.hallway;
      world.player.camera.position.set((r.minX + r.maxX) / 2, world.player.camera.position.y, (r.minZ + r.maxZ) / 2);
      for (let t = 0; t < 1; t += 0.05) window.simulate(0.05);
      window.sampleNow();
    });
  await page.waitForTimeout(3500);
  played = await page.evaluate(() => window.played);
  await page.close();
}
// Read it every few seconds, so closing the window loses nothing.
while (!page.isClosed()) {
  try {
    played = await page.evaluate(() => window.played);
  } catch {
    break;
  }
  await new Promise((ok) => setTimeout(ok, 3000));
}
await browser.close().catch(() => {});
if (!played) process.exit(0);
if (!played.wentIn) {
  console.log("\nNobody went in, so there's nothing to keep.");
  process.exit(0);
}

const rel = (t) => t - played.entered;
const length = rel(played.ended);
const noticed = played.noticed.map(rel).filter((t) => t >= 0).sort((a, b) => a - b);
let longestQuiet = 0;
for (let i = 0, last = 60; i <= noticed.length; i++) {
  const t = i < noticed.length ? noticed[i] : length;
  if (t < 60) continue;
  longestQuiet = Math.max(longestQuiet, t - last);
  last = t;
}
const r = {
  bot: "person",
  haunting: played.haunting,
  sense: played.sense,
  length,
  firstNoticed: noticed[0] ?? null,
  longestQuiet,
  firstSearch: played.searches.length ? rel(played.searches[0]) : null,
  searches: played.searches.length,
  silences: played.silences,
  stages: Object.fromEntries(Object.entries(played.stages).map(([k, v]) => [k, rel(v)])),
  found: played.found,
  lost: played.lost,
  takings: played.takings.map((t) => ({ ...t, at: rel(t.at) })),
  sightings: played.sightings,
  site: arg("site", "house"),
  did: (() => {
    const d = played.did;
    const share = (x) => (d.seconds ? +(x / d.seconds).toFixed(2) : 0);
    return {
      // Metres a second while moving, and the shares of the visit spent moving, running (of moving), crouched, lit and hidden.
      speed: d.moving ? +(d.metres / d.moving).toFixed(2) : null,
      moving: share(d.moving),
      running: d.moving ? +(d.running / d.moving).toFixed(2) : 0,
      crouched: share(d.crouched),
      lightOn: share(d.lightOn),
      hidden: share(d.hidden),
      hides: d.hides,
      // Seconds in a room before going on, the middle one and the middle half.
      stay: median(d.stays),
      stays: [...d.stays].sort((a, b) => a - b).filter((_, i, a) => i === Math.floor(a.length / 4) || i === Math.floor((a.length * 3) / 4)),
      rooms: d.rooms.length,
      // Seconds between calls on the radio and out loud (null: never).
      radio: d.radio ? Math.round(d.seconds / d.radio) : null,
      callsOut: d.calledOut ? Math.round(d.seconds / d.calledOut) : null,
      // At a silence: seconds before the light was out or they were hidden, and how many they did nothing about.
      react: d.reacted,
      slips: d.reacted.length + d.slipped ? +(d.slipped / (d.reacted.length + d.slipped)).toFixed(2) : null,
    };
  })(),
};
// A check of the script isn't somebody playing: kept, it would be set beside the bots as one (`--summary`).
const file = arg("auto", null) ? null : `out/plays/${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
if (file) {
  mkdirSync("out/plays", { recursive: true });
  writeFileSync(file, JSON.stringify(r, null, 1));
}

console.log(`\nYou, ${r.haunting} (goes by ${r.sense}), ${min(length)} min: first ${r.firstNoticed?.toFixed(0) ?? "-"} s, longest quiet ${longestQuiet.toFixed(0)} s, first search ${min(r.firstSearch)} min (${r.searches}, ${r.silences} silences), stages ${[1, 2, 3].map((n) => min(r.stages[n])).join("/")}, found ${r.found}, taken ${r.takings.map((t) => `${t.what}@${min(t.at)}`).join(" ") || "-"}, sightings ${r.sightings}`);
// A target about what only the bots are measured by (leaving as them, what was undone) has nothing of a person's to show.
const shown = (t) => {
  try {
    return t.show ? ` (${t.show(r)})` : "";
  } catch {
    return "";
  }
};
for (const t of TARGETS.filter((t) => !t.who || t.who("person"))) console.log(`  ${t.check(r) ? "PASS" : "WARN"}  ${t.name}${shown(t)}`);

beside(r);
console.log(file ? `\nSaved ${file}` : "\nNot kept: --auto only checks the script.");

/** A visit (or with none, every one kept) beside the bots: what happened in it, then how it was played against how they play. */
function beside(one) {
  const kept = existsSync("out/plays") ? readdirSync("out/plays").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`out/plays/${f}`, "utf-8"))) : [];
  // Before 2026-12-07 a visit where nobody went in was kept too: nothing noticed in it, and nothing done.
  const plays = kept.filter((p) => p.firstNoticed !== null || p.did);
  if (!one && !plays.length) return console.log("No visits recorded yet: npm run record, and play.");
  const row = (name, rs) =>
    console.log(`  ${name.padEnd(14)} first search ${min(median(rs.map((x) => x.firstSearch).filter((x) => x !== null)))}, stages ${[1, 2, 3].map((n) => min(median(rs.map((x) => x.stages[n]).filter((x) => x !== undefined)))).join("/")}, found ${median(rs.map((x) => x.found))}, quiet ${median(rs.map((x) => x.longestQuiet))?.toFixed(0)} s, sightings ${median(rs.map((x) => x.sightings))}, first taken ${min(median(rs.filter((x) => x.takings.length).map((x) => x.takings[0].at)))}`);
  // Beside the bots: the middle of each playstyle at about the same length of visit.
  if (existsSync("out/pacing/last.json")) {
    const { at, results } = JSON.parse(readFileSync("out/pacing/last.json", "utf-8"));
    console.log(`\nWhat happened, beside the bots (pacing run of ${at}), medians:`);
    if (one) row("you", [one]);
    if (plays.length > 1 || !one) row(`all ${plays.length} visits`, plays);
    for (const bot of [...new Set(results.map((x) => x.bot))]) row(bot, results.filter((x) => x.bot === bot));
  }
  // How it was played, beside what each bot is set to: a bot none of the visits is like is one nobody plays as.
  const how = (name, d) =>
    console.log(`  ${name.padEnd(14)} ${d.speed ?? "-"} m/s, moving ${Math.round(d.moving * 100)}% (running ${Math.round(d.running * 100)}% of it), ${d.stay ?? "-"} s a room (${d.stays.join(" to ") || "-"}), ${d.rooms} rooms, light on ${Math.round(d.lightOn * 100)}%, radio every ${d.radio ?? "-"} s, calls out every ${d.callsOut ?? "-"} s, hid ${d.hides} times (${Math.round(d.hidden * 100)}%), at a silence ${d.react.length ? `${median(d.react)} s (${d.react.join(" ")})` : "-"}, did nothing ${d.slips === null ? "-" : `${Math.round(d.slips * 100)}%`}`);
  const played = plays.filter((p) => p.did);
  if (!one?.did && !played.length) return;
  console.log("\nHow it was played:");
  if (one?.did) how("you", one.did);
  for (const p of one ? [] : played) how(`${p.haunting}, ${min(p.length)} min`, p.did);
  console.log("How the bots are set (BOTS in targets.mjs):");
  for (const [name, b] of Object.entries(BOTS).filter(([n]) => !["wander", "still"].includes(n)))
    console.log(`  ${name.padEnd(14)} ${b.speed} m/s${b.running ? " running" : ""}, ${b.stay.join(" to ")} s a room, light ${b.light === "on" ? "on" : b.light === "standing" ? "off standing" : "off, the lamp on"}, radio every ${b.radio || "-"} s, calls out every ${b.callsOut || "-"} s, at a silence ${b.onSilence ?? "nothing"} after ${b.react.join(" to ")} s, does nothing ${Math.round(b.slips * 100)}%${b.leaves ? `, leaves at ${b.leaves.join(" to ")} min` : ""}`);
}
