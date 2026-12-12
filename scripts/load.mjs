// How long the page takes to get to the title, and where the time goes: each phase the game marks as it loads (`mark` in
// main.ts), from the address being asked for. Needs the dev server.
//   node scripts/load.mjs                      one load with the test browser's kept profile (shaders and files kept)
//   GHOST_COLD=1 node scripts/load.mjs         from nothing, as somebody's first load is
//   node scripts/load.mjs --runs 3             several, one after the other, and the median of each phase
//   node scripts/load.mjs --profile            also the functions that took the most processor time while loading
//   node scripts/load.mjs --site motel --port 5174
import { browse } from "./launch.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args[at + 1];
};
const has = (name) => args.includes(`--${name}`);
const runs = Number(arg("runs", "1"));
const url = `http://localhost:${arg("port", "5173")}/?case=${arg("case", "12345")}&site=${arg("site", "house")}`;

const all = [];
for (let run = 0; run < runs; run++) {
  const { page, close } = await browse({ args: ["--mute-audio", "--force_high_performance_gpu"], viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  let cdp = null;
  if (has("profile")) {
    cdp = await page.context().newCDPSession(page);
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 500 });
    await cdp.send("Profiler.start");
  }
  const asked = Date.now();
  await page.goto(url, { waitUntil: "commit" });
  await page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 240000, polling: 100 }).catch((e) => {
    console.log("never ready:", errors.slice(0, 5).join("\n") || e.message);
    process.exit(1);
  });
  const marks = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const at = { html: nav?.responseEnd ?? 0 };
    for (const m of performance.getEntriesByType("mark")) if (m.name.startsWith("load:")) at[m.name.slice(5)] = m.startTime;
    return at;
  });
  // From outside, for a version of the game without the marks.
  marks.title = Date.now() - asked;
  all.push(marks);
  console.log(`run ${run + 1}: ${Object.entries(marks).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join("  ")}`);
  if (cdp) {
    const { profile } = await cdp.send("Profiler.stop");
    const nodes = new Map(profile.nodes.map((n) => [n.id, n.callFrame]));
    const self = new Map();
    const byFile = new Map();
    for (const id of profile.samples) {
      const f = nodes.get(id);
      const file = f.url.split("/").pop().split("?")[0] || f.functionName;
      const where = `${f.functionName || "(anonymous)"}  ${file}:${f.lineNumber + 1}`;
      self.set(where, (self.get(where) ?? 0) + 1);
      byFile.set(file, (byFile.get(file) ?? 0) + 1);
    }
    // With everything it called: what to look at first.
    const parent = new Map();
    for (const n of profile.nodes) for (const child of n.children ?? []) parent.set(child, n.id);
    const whole = new Map();
    for (const id of profile.samples) {
      const seen = new Set();
      for (let at = id; at !== undefined; at = parent.get(at)) {
        const f = nodes.get(at);
        if (!f.url) continue;
        const where = `${f.functionName || "(anonymous)"}  ${f.url.split("/").pop().split("?")[0]}:${f.lineNumber + 1}`;
        if (!seen.has(where)) whole.set(where, (whole.get(where) ?? 0) + 1);
        seen.add(where);
      }
    }
    const share = (n) => `${((100 * n) / profile.samples.length).toFixed(1).padStart(5)}%`;
    console.log("\nWith what they called, of the game's own files:");
    for (const [where, n] of [...whole].filter(([w]) => w.includes(".ts:")).sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(`${share(n)}  ${where}`);
    console.log("\nMost processor time while loading, by function:");
    for (const [where, n] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`${share(n)}  ${where}`);
    console.log("\nBy file:");
    for (const [file, n] of [...byFile].sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(`${share(n)}  ${file}`);
  }
  if (errors.length) console.log("errors:", errors.slice(0, 5).join("\n"));
  await close();
}
if (runs > 1) {
  const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const keys = Object.keys(all[0]);
  console.log(`median: ${keys.map((k) => `${k} ${(median(all.map((m) => m[k] ?? NaN)) / 1000).toFixed(1)}`).join("  ")}`);
}
