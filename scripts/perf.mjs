// What each frame costs: per room, and for each costly part of the picture. Needs the dev server (`npm run dev`).
//   npm run perf                       every room, then what each part costs in the living room
//   npm run perf -- --port 5174        another folder's server
//   npm run perf -- --profile          also the functions that took the most processor time while walking
//   npm run perf -- --rooms kitchen,study --case 777 --screen 1920x1080
//   npm run perf -- --igpu             on the laptop's integrated graphics, which a browser gets unless told otherwise
//   npm run perf -- --desktop          in the desktop app, whose screen is the real one (--screen is left out)
//   npm run perf -- --baseline         keep this run as what later runs on this graphics card are held to
//   npm run perf -- --weather storm    a weather (rain and lightning cost most)
//   npm run perf -- --full             drawn at the whole --screen, as played full screen, not in a 1600x900 window
// `p99` is the slowest frame in a hundred, start to start, which is what's felt as a stutter: the medians hide it. Each room's
// has to be under 11.1 ms, 90 a second, the least the game is held to; the line after the rooms says which aren't.
// It fails on console errors, and on the mean over the rooms costing much more than the kept run on the same graphics card
// (out/perf/, kept by the first run on a card or with --baseline): BUDGET says how much more.
// Times are milliseconds a frame, medians: cpu is scene.render(), sim the game's own update inside it, gpu from a timer
// query. The picture is held at the quality's sharpness ("balanced" unless --quality), so runs compare.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { launch } from "./launch.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args[at + 1];
};
const has = (name) => args.includes(`--${name}`);
const port = arg("port", "5173");
const url = `http://localhost:${port}/?case=${arg("case", "12345")}&site=${arg("site", "house")}${arg("weather", null) ? `&weather=${arg("weather")}` : ""}`;
const quality = arg("quality", "balanced");
// Sharpness is worked out from the screen, which Playwright says is 1280x720 unless told. The user's is 2560x1440.
const [screenWidth, screenHeight] = arg("screen", "2560x1440").split("x").map(Number);

try {
  await fetch(url);
} catch {
  console.error(`Nothing at ${url}. Start it with npm run dev.`);
  process.exit(1);
}

// A 1600x900 window unless --full: full screen at 2560x1440 is 2.56 times the pixels, which is what a player's stutter is felt at.
const [width, height] = has("full") ? [screenWidth, screenHeight] : [1600, 900];
const runner = await launch({ desktop: has("desktop"), headless: has("headless"), igpu: has("igpu"), width, height });
const page = await runner.open({ viewport: { width, height }, screen: { width: screenWidth, height: screenHeight } });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));

await page.addInitScript((quality) => {
  localStorage.setItem("under-your-voice.quality", quality);
  // A window that isn't in front is refused the mouse, so capture is faked. Bugs in capture itself won't show here.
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
  window.__draws = 0;
  const gl = WebGL2RenderingContext.prototype;
  for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
    const draw = gl[name];
    gl[name] = function (...a) {
      window.__draws++;
      return draw.apply(this, a);
    };
  }
}, quality);

const loadedAt = Date.now();
await page.goto(url);
await page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 180000 });
const loading = (Date.now() - loadedAt) / 1000;
await page.mouse.click(800, 450);
await page.waitForTimeout(2500);
await page.click("#go");
await page.waitForFunction(() => document.getElementById("menu").hidden);
await page.waitForTimeout(1000);

const setup = await page.evaluate(() => {
  const { scene, pace, perf, world } = window;
  const engine = scene.getEngine();
  pace.most = 1000;
  perf.hold();
  const gl = engine._gl;
  const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const stats = (window.__stats = {});
  // `gaps`: from one frame's start to the next, which is what the player sees as smooth or not, all of a frame's work and the
  // wait for the screen together. The slowest of them is what the bar's 99th percentile is about, not the median.
  let last = 0;
  window.__reset = () => ((last = 0), Object.assign(stats, { frames: 0, cpu: [], sim: [], gpu: [], draws: [], active: [], gaps: [], from: performance.now() }));
  window.__reset();
  let simFrom = 0;
  scene.onBeforeRenderObservable.add(() => (simFrom = performance.now()), -1, true);
  scene.onBeforeRenderObservable.add(() => stats.sim.push(performance.now() - simFrom));
  let waiting = [];
  let n = 0;
  const render = scene.render.bind(scene);
  scene.render = (...a) => {
    const draws = window.__draws;
    // Every third frame, so the queries don't pile up.
    const query = timer && n++ % 3 === 0 ? gl.createQuery() : null;
    if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    const from = performance.now();
    if (last) stats.gaps.push(from - last);
    last = from;
    render(...a);
    stats.cpu.push(performance.now() - from);
    if (query) {
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      waiting.push(query);
    }
    waiting = waiting.filter((q) => {
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return true;
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) stats.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q);
      return false;
    });
    stats.frames++;
    stats.draws.push(window.__draws - draws);
    stats.active.push(scene.getActiveMeshes().length);
  };
  window.__place = (name) => {
    const room = world.rooms.find((r) => r.name === name);
    const camera = world.player.camera;
    // In a corner, looking across to the far one, with the lamp on.
    camera.position.set(room.minX + 0.6, 1.6, room.minZ + 0.6);
    camera.setTarget(camera.position.clone().set(room.maxX, 1, room.maxZ));
    room.setLit(true);
  };
  return { rooms: world.rooms.map((r) => r.name), renderer: engine.getGlInfo().renderer, size: `${engine.getRenderWidth()}x${engine.getRenderHeight()}`, timer: !!timer };
});

const percentile = (a, p) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN);
const median = (a) => percentile(a, 0.5);
const fixed = (x) => (Number.isFinite(x) ? x.toFixed(2) : "-");
async function measure(ms = 1500) {
  await page.evaluate(() => window.__reset());
  await page.waitForTimeout(ms);
  const s = await page.evaluate(() => ({ ...window.__stats, took: performance.now() - window.__stats.from }));
  return { fps: (s.frames / s.took) * 1000, cpu: median(s.cpu), sim: median(s.sim), gpu: median(s.gpu), draws: median(s.draws), active: median(s.active), p99: percentile(s.gaps, 0.99) };
}
/**
 * Waits until what a frame draws has stopped changing. Switching a part off or on (the corners above all, which take the
 * pre-pass with them) has every material's shader worked out again, never asked for while loading, and meanwhile shadows
 * are drawn again frame after frame: once that was most of the 2.5 s measured, and "no corners" read 772 draws.
 */
async function settle(most = 15000) {
  await page.waitForFunction(() => window.scene.meshes.every((m) => !m.isEnabled() || m.isReady(true)), null, { timeout: most, polling: 250 }).catch(() => {});
  let last = NaN;
  for (const until = Date.now() + most; Date.now() < until; ) {
    await page.evaluate(() => window.__reset());
    await page.waitForTimeout(400);
    const draws = await page.evaluate(() => [...window.__stats.draws].sort((a, b) => a - b)[Math.floor(window.__stats.draws.length / 2)]);
    // No frame drawn at all in the while is a frame held up (shaders being worked out), not one that's settled.
    if (draws !== undefined && draws === last) return;
    last = draws;
  }
  console.log("(still settling)");
}
const row = (name, r) => `${name.padEnd(26)}${fixed(r.cpu).padStart(7)}${fixed(r.sim).padStart(7)}${fixed(r.gpu).padStart(7)}${String(r.draws).padStart(7)}${String(r.active).padStart(8)}${r.fps.toFixed(0).padStart(6)}${fixed(r.p99).padStart(7)}`;
const HEAD = `${"".padEnd(26)}${"cpu".padStart(7)}${"sim".padStart(7)}${"gpu".padStart(7)}${"draws".padStart(7)}${"meshes".padStart(8)}${"fps".padStart(6)}${"p99".padStart(7)}`;

console.log(`${setup.renderer}\nDrawn at ${setup.size}, quality ${quality}. Loaded in ${loading.toFixed(0)} s.${setup.timer ? "" : " No GPU timer here."}\n`);

const rooms = arg("rooms", null)?.split(",") ?? setup.rooms;
// Once round first, so that no room is measured while its shaders are worked out.
for (const room of rooms) {
  await page.evaluate((r) => window.__place(r), room);
  await page.waitForTimeout(300);
}
console.log(HEAD);
const all = [];
for (const room of rooms) {
  await page.evaluate((r) => window.__place(r), room);
  await page.waitForTimeout(400);
  const r = await measure();
  all.push(r);
  console.log(row(room, r));
}
const mean = (key) => all.reduce((sum, r) => sum + r[key], 0) / all.length;
console.log(row("mean", { cpu: mean("cpu"), sim: mean("sim"), gpu: mean("gpu"), draws: Math.round(mean("draws")), active: Math.round(mean("active")), fps: mean("fps"), p99: mean("p99") }));
// 90 a second at the slowest: one frame in a hundred may take longer than this, and no more.
const SMOOTH = 1000 / 90;
const rough = rooms.filter((_, i) => all[i].p99 > SMOOTH);
console.log(`slowest frames (p99, ms from one frame to the next): worst ${Math.max(...all.map((r) => r.p99)).toFixed(1)}${rough.length ? `, over ${SMOOTH.toFixed(1)} in ${rough.join(", ")}` : `, all under ${SMOOTH.toFixed(1)}`}`);

// Each part off on its own, against the same view with everything on.
const there = setup.rooms.includes("living room") ? "living room" : setup.rooms[0];
await page.evaluate((r) => window.__place(r), there);
await settle();
console.log(`\nIn the ${there}, each part off on its own:\n${HEAD}`);
const all_on = await measure(2500);
console.log(row("everything", all_on));
for (const part of ["corners", "bloom", "grain", "bend", "shadows", "surfaces"]) {
  await page.evaluate((p) => (window.perf[p] = false), part);
  await settle();
  const r = await measure(2500);
  console.log(row(`no ${part}`, r));
  await page.evaluate((p) => (window.perf[p] = true), part);
  await settle();
}

// The other way round: something added. Another officer's flashlight is one more light on every material it reaches.
await page.evaluate(() => (window.perf.company = true));
await settle();
console.log(row("with another officer", await measure(2500)));
await page.evaluate(() => (window.perf.company = false));
await settle();

if (has("profile")) {
  await page.evaluate(() => window.__place("hallway"));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
  await cdp.send("Profiler.start");
  await page.keyboard.down("w");
  for (let i = 0; i < 20; i++) {
    await page.mouse.move(800 + (i % 2 ? 300 : -300), 450, { steps: 5 });
    await page.waitForTimeout(200);
  }
  await page.keyboard.up("w");
  const { profile } = await cdp.send("Profiler.stop");
  const nodes = new Map(profile.nodes.map((n) => [n.id, n.callFrame]));
  const self = new Map();
  for (const id of profile.samples) {
    const f = nodes.get(id);
    const where = `${f.functionName || "(anonymous)"}  ${f.url.split("/").pop().split("?")[0]}:${f.lineNumber + 1}`;
    self.set(where, (self.get(where) ?? 0) + 1);
  }
  console.log("\nMost processor time while walking, by function:");
  for (const [where, count] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`${((100 * count) / profile.samples.length).toFixed(1).padStart(5)}%  ${where}`);
}

if (errors.length) console.log("\nErrors in the console:\n" + [...new Set(errors)].slice(0, 10).join("\n"));
await runner.close();

// Held to the last kept run on this graphics card, the rooms' mean: draws are near exact, times wander a little.
const BUDGET = { draws: [1.15, 10], cpu: [1.35, 0.4], gpu: [1.35, 0.4] };
// An odd screen or house is a setup of its own, never held to (or kept as) the default run's.
const odd = [!has("desktop") && arg("screen", "2560x1440") !== "2560x1440" && `screen ${arg("screen")}`, arg("case", "12345") !== "12345" && `case ${arg("case")}`, has("full") && "full"].filter(Boolean).join(" ");
const card = `${setup.renderer}${has("desktop") ? " app" : ""} ${quality}${odd ? ` ${odd}` : ""}`;
const kept = `out/perf/${card.replace(/[^\w]+/g, "-").slice(0, 120)}.json`;
const now = { cpu: mean("cpu"), gpu: mean("gpu"), draws: mean("draws"), at: new Date().toISOString() };
const over = [];
if (!has("baseline") && !arg("rooms", null) && existsSync(kept)) {
  const was = JSON.parse(readFileSync(kept, "utf8"));
  console.log("");
  for (const [key, [times, plus]] of Object.entries(BUDGET)) {
    if (!Number.isFinite(now[key]) || !Number.isFinite(was[key])) continue;
    const most = was[key] * times + plus;
    console.log(`${key.padEnd(6)} ${now[key].toFixed(2)} against ${was[key].toFixed(2)} kept ${was.at.slice(0, 10)}, at most ${most.toFixed(2)}`);
    if (now[key] > most) over.push(`${key} ${now[key].toFixed(2)} over ${most.toFixed(2)}`);
  }
} else if (!arg("rooms", null)) {
  mkdirSync("out/perf", { recursive: true });
  writeFileSync(kept, JSON.stringify(now, null, 1));
  console.log(`\nKept as what later runs on this card are held to: ${kept}`);
}
if (over.length) console.log(`\nOver budget: ${over.join(", ")}. If it's meant, run again with --baseline.`);
process.exit(errors.length || over.length ? 1 : 0);
