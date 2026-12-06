// A person playing, measured the way `pacing.mjs` measures its bots, so the bots and the targets can be checked against real play.
// Needs the dev server. Opens a window with sound and the real mouse; play as you would, and close the window when you're done.
//
//   npm run record                                   any haunting
//   npm run record -- --haunting grieving --case 777
//
// Writes out/plays/<time>.json and prints the visit beside the targets (`targets.mjs`) and beside the bots of the last pacing run
// (out/pacing/last.json): where you differ from every bot, the bots are what's wrong.
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { TARGETS } from "./targets.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const port = arg("port", "5173");
const query = [arg("haunting", null) && `haunting=${arg("haunting")}`, arg("case", null) && `case=${arg("case")}`, `site=${arg("site", "house")}`].filter(Boolean).join("&");

const browser = await chromium.launch({ headless: false, args: ["--force_high_performance_gpu", "--start-maximized"] });
const page = await browser.newPage({ viewport: null });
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
  const log = (window.played = { entered: world.player.enteredAt ?? world.clock.time, noticed: [], silences: 0, searches: [], stages: {}, takings: [], sightings: 0, found: 0, lost: 0, ended: world.clock.time, haunting: g.haunting.name, sense: g.sense });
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
  setInterval(() => {
    const now = world.clock.time;
    log.ended = now;
    // Timed from going in through the door, as the bots are.
    if (world.player.enteredAt != null) log.entered = world.player.enteredAt;
    log.found = world.taken.found;
    if (world.hold.stage > 0 && log.stages[world.hold.stage] === undefined) log.stages[world.hold.stage] = now;
    const hushed = g.rhythm.isHushed;
    if (hushed && !wasHushed) log.silences++, log.noticed.push(now);
    wasHushed = hushed;
    if (g.search && !wasSearching) log.searches.push(now);
    wasSearching = Boolean(g.search);
    for (const what of ["voice", "heart", "ways"]) if (world.taken.got(what) && !log.takings.some((t) => t.what === what)) log.takings.push({ what, at: now });
  }, 250);
});

let played = null;
// `--auto 300`: nobody plays, the night runs that many seconds by itself and the window closes. Only to check this script.
if (arg("auto", null)) {
  await page.evaluate((s) => { for (let t = 0; t < s; t += 0.05) window.simulate(0.05); }, Number(arg("auto")));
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
};
mkdirSync("out/plays", { recursive: true });
const file = `out/plays/${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
writeFileSync(file, JSON.stringify(r, null, 1));

const min = (s) => (s === null || s === undefined ? "-" : (s / 60).toFixed(1));
console.log(`\nYou, ${r.haunting} (goes by ${r.sense}), ${min(length)} min: first ${r.firstNoticed?.toFixed(0) ?? "-"} s, longest quiet ${longestQuiet.toFixed(0)} s, first search ${min(r.firstSearch)} min (${r.searches}, ${r.silences} silences), stages ${[1, 2, 3].map((n) => min(r.stages[n])).join("/")}, found ${r.found}, taken ${r.takings.map((t) => `${t.what}@${min(t.at)}`).join(" ") || "-"}, sightings ${r.sightings}`);
for (const t of TARGETS.filter((t) => !t.who || t.who("person"))) console.log(`  ${t.check(r) ? "PASS" : "WARN"}  ${t.name}${t.show ? ` (${t.show(r)})` : ""}`);

// Beside the bots: the middle of each playstyle at about the same length of visit.
if (existsSync("out/pacing/last.json")) {
  const { at, results } = JSON.parse(readFileSync("out/pacing/last.json", "utf-8"));
  const median = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);
  console.log(`\nBots (pacing run of ${at}), medians:`);
  const row = (name, rs) =>
    console.log(`  ${name.padEnd(12)} first search ${min(median(rs.map((x) => x.firstSearch).filter((x) => x !== null)))}, stages ${[1, 2, 3].map((n) => min(median(rs.map((x) => x.stages[n]).filter((x) => x !== undefined)))).join("/")}, found ${median(rs.map((x) => x.found))}, quiet ${median(rs.map((x) => x.longestQuiet))?.toFixed(0)} s, sightings ${median(rs.map((x) => x.sightings))}, first taken ${min(median(rs.filter((x) => x.takings.length).map((x) => x.takings[0].at)))}`);
  row("you", [r]);
  for (const bot of [...new Set(results.map((x) => x.bot))]) row(bot, results.filter((x) => x.bot === bot));
}
console.log(`\nSaved ${file}`);
