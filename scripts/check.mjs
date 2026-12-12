// Every check there is, at three depths, one after the other, with a summary at the end. Needs the dev server for all but tsc.
//
//   npm run check                quick, after any change: types, smoke (four visits at once), walking by real keys, the ten
//                                endings, a visit left and taken up, pacing --quick (each about two minutes)
//   npm run check -- full        before a commit: quick, plus playing together, the doorway walk, and every playstyle once
//                                instead of pacing --quick
//   npm run check -- release     before a release (~45 min, leave it running): full, plus the whole pacing matrix, second visits, the desktop app,
//                                pacing for two officers, speed on both graphics cards, the walk on the integrated one, and the packaged app if it's built
//
//   --changed                    only the steps whose files changed since each last passed here (out/check/passed.json),
//                                so a step that failed runs again, and one nothing of has changed is skipped. Use it while
//                                working: `npm run check -- --changed` after a change, `npm run check -- full --changed` before a commit.
//
// What it can't tell: whether it's frightening, and what a person would do. For that, play it with `npm run record`.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";

const flags = process.argv.slice(2);
const changedOnly = flags.includes("--changed");
const level = flags.find((f) => !f.startsWith("--")) ?? "quick";
const LEVELS = ["quick", "full", "release"];
if (!LEVELS.includes(level)) {
  console.error(`Unknown level ${level}: ${LEVELS.join(", ")}`);
  process.exit(1);
}
const deep = LEVELS.indexOf(level);

// What each step watches, for --changed: source files by name (without .ts), and the scripts it runs. A step also watches the
// scripts every run uses. When unsure, a file belongs: a step run for nothing costs minutes, one skipped wrongly a bug.
const BY_EVERY_RUN = ["scripts/drive.mjs", "scripts/launch.mjs", "scripts/invariants.mjs", "package.json", "vite.config.mjs", "index.html"];
/** Only how it looks, sounds or is shown: what the simulation never reads. */
const NOT_PLAY = ["lens", "shadows", "spill", "lampBounce", "lightFields", "bounce", "textures", "wallpaper", "rugs", "paintings", "recipes", "painter", "drawn", "rehearsal", "glare", "dust", "bend", "shade", "sculpt", "handset", "grip", "viewMotion", "pace", "backdrop", "flaws", "overhead", "sounds", "samples", "speech", "lexicon", "soundMaker", "menu", "storage", "desktop", "debug", "devTools", "together", "mirror", "channel", "guestRadio", "made", "officer"];
const LOOKS = ["lens", "shadows", "spill", "lampBounce", "lightFields", "bounce", "sight", "textures", "wallpaper", "rugs", "paintings", "recipes", "painter", "drawn", "rehearsal", "glare", "dust", "bend", "shade", "sculpt", "pace", "backdrop", "flaws", "pictures", "exterior", "overhead", "kit", "house", "furnish", "furniture", "fittings", "fog", "weather", "window", "yard", "main", "babylon"];
const TOGETHER = ["together", "mirror", "pursuit", "channel", "guestRadio", "made", "officer", "uniform", "main", "world", "ghost", "ghostActions", "figure", "door", "walkie", "dispatch", "search", "hide", "player", "audio", "clock", "lostTime", "hold", "notebook", "server/relay.mjs"];
const MOVING = ["player", "controls", "bumps", "door", "openables", "props", "hide", "house", "furnish", "furniture", "kit", "aims", "main", "world", "fittings", "attic", "window"];
const ENDING = ["endings", "claim", "ghost", "ghostActions", "door", "hold", "readback", "reading", "log", "child", "leading", "taken", "walkie", "dispatch", "statement", "testimony", "caseFile", "lostTime", "main", "world", "menu", "storage", "score"];
// Every module with a `keep`/`restore` that `kept.ts` calls, or that it reads or imports to put a visit back.
const KEPT = ["kept", "clock", "hold", "taken", "testimony", "log", "claim", "door", "lostTime", "rhythm", "caseNumber", "menu", "main", "notebook", "storage", "house", "finds", "keepsakes", "walkie", "player", "fuses", "pumps", "garageFinds", "welfare", "records", "motelCase", "reading", "shift", "unitDoors", "endRoom", "gags", "ghostActions", "ghost", "stethoscope", "recorder", "calling", "dispatch", "flashCamera", "seep", "relief", "scrawl", "hide", "statement", "tape", "movers", "site"];
// What decides when and how often anything happens: quick pacing runs for these. Anything else in play can shift it too, but
// seldom, and every playstyle is run for all of play before a commit (`full`).
const PACED = ["ghost", "ghostActions", "rhythm", "hold", "taken", "search", "thread", "answers", "habits", "pursuit", "hide", "den", "heart", "walkie", "dispatch", "clock"];
const src = (names) => (f) => names.some((n) => f === `src/${n}.ts` || f === n);
const anySrc = (f) => f.startsWith("src/") || f.startsWith("server/");
const play = (f) => f.startsWith("src/") && !NOT_PLAY.some((n) => f === `src/${n}.ts`);
const scripts = (...names) => (f) => names.some((n) => f === `scripts/${n}`);

// Run by itself, after the rest: what it measures is timing, which another step's windows beside it change. Two at a
// time, a minimised host's window sent 8 times in 3 s rather than 11 (`together`), pacing together's windows timed out
// loading, and speed was measured with another check drawing beside it.
const ALONE = "alone";
const steps = [
  ["types", "npx", ["tsc", "--noEmit"], [(f) => f.startsWith("src/") || f === "tsconfig.json"]],
  ["smoke", "node", ["scripts/smoke.mjs"], [anySrc, scripts("smoke.mjs")]],
  ["walking by real keys", "node", ["scripts/rounds.mjs"], [src(MOVING), scripts("rounds.mjs")]],
  ["endings", "node", ["scripts/endings.mjs"], [src(ENDING), scripts("endings.mjs")]],
  ["the drive there", "node", ["scripts/ride.mjs"], [src(["ride", "terminal", "car", "walkie", "weather", "main", "cabin", "seated", "player", "audio", "mirror"]), scripts("ride.mjs", "drive.mjs")]],
  ["a visit left and taken up", "node", ["scripts/resume.mjs"], [src(KEPT), scripts("resume.mjs")]],
  deep < 1 && ["pacing (quick)", "node", ["scripts/pacing.mjs", "--quick"], [src(PACED), scripts("pacing.mjs", "targets.mjs")]],
  deep >= 1 && ["together", "node", ["scripts/together.mjs"], [src(TOGETHER), scripts("together.mjs")], ALONE],
  deep >= 1 && ["doorway walk", "node", ["scripts/walk.mjs"], [src(LOOKS), scripts("walk.mjs")]],
  deep === 1 && ["pacing (every playstyle once)", "node", ["scripts/pacing.mjs", "--matrix", "--seeds", "1"], [play, scripts("pacing.mjs", "targets.mjs")]],
  deep >= 2 && ["pacing (matrix)", "node", ["scripts/pacing.mjs", "--matrix"], [play, scripts("pacing.mjs", "targets.mjs")]],
  deep >= 2 && ["pacing (somebody who's been before)", "node", ["scripts/pacing.mjs", "--matrix", "--visit", "3", "--seeds", "2"], [play, scripts("pacing.mjs", "targets.mjs")]],
  deep >= 2 && ["pacing together (real time)", "node", ["scripts/pacing-together.mjs"], [src(TOGETHER), play, scripts("pacing-together.mjs")], ALONE],
  deep >= 2 && ["smoke in the desktop app", "node", ["scripts/smoke.mjs", "--desktop", "--jobs", "1"], [anySrc, (f) => f.startsWith("desktop/"), scripts("smoke.mjs")]],
  deep >= 2 && ["speed", "node", ["scripts/perf.mjs"], [src(LOOKS), anySrc, scripts("perf.mjs")], ALONE],
  deep >= 2 && ["speed, integrated graphics", "node", ["scripts/perf.mjs", "--igpu"], [anySrc, scripts("perf.mjs")], ALONE],
  deep >= 2 && ["doorway walk, integrated graphics", "node", ["scripts/walk.mjs", "--igpu"], [src(LOOKS), scripts("walk.mjs")]],
  deep >= 2 && existsSync("release") && ["packaged app", "node", ["scripts/packaged.mjs"], [() => true]],
].filter(Boolean);

// Every file a step could watch, and what's in it now.
const files = new Map();
const add = (path) => {
  if (!existsSync(path)) return;
  if (statSync(path).isDirectory()) for (const name of readdirSync(path)) add(`${path}/${name}`);
  else files.set(path, createHash("sha1").update(readFileSync(path)).digest("hex"));
};
for (const path of ["src", "scripts", "server", "desktop", "package.json", "vite.config.mjs", "index.html", "tsconfig.json"]) add(path);
const RECORD = "out/check/passed.json";
const passed = existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, "utf8")) : {};
const watched = (watches) => new Map([...files].filter(([f]) => BY_EVERY_RUN.includes(f) || watches.some((w) => w(f))));
const changedFor = (name, watches) => {
  const was = passed[name];
  if (!was) return ["never passed here"];
  const now = watched(watches);
  return [...new Set([...now.keys(), ...Object.keys(was)])].filter((f) => now.get(f) !== was[f]);
};

{
  // The dev server may be on either of localhost's addresses, and fetch tries only one.
  const up = async (host) => fetch(`http://${host}:5173/`).then(() => true, () => false);
  if (!(await up("127.0.0.1")) && !(await up("[::1]"))) {
    console.error("Nothing at localhost:5173. Start it with npm run dev.");
    process.exit(1);
  }
}

// How long each step took when it last ran here, to say what's coming before it's waited for.
const TOOK = "out/check/took.json";
const took = existsSync(TOOK) ? JSON.parse(readFileSync(TOOK, "utf8")) : {};
{
  const due = steps.filter(([name, , , watches]) => !changedOnly || changedFor(name, watches).length);
  const seconds = due.reduce((sum, [name]) => sum + (took[name] ?? 0), 0);
  const unknown = due.filter(([name]) => !(name in took)).length;
  if (due.length) console.log(`${due.length} of ${steps.length} steps to run, about ${(seconds / 60).toFixed(1)} min one after the other and less two at a time${unknown ? ` and ${unknown} not timed yet` : ""}: ${due.map(([name]) => `${name}${name in took ? ` ${Math.round(took[name])} s` : ""}`).join(", ")}`);
}

const results = [];
const began = Date.now();
let stopped = false;
// Two steps at a time (`--lanes=1` for one): each mostly waits on its own windows. `together`, what a step prints is kept
// and shown when it's done, so two don't come out line by line through each other.
const lanes = Number(flags.find((f) => f.startsWith("--lanes="))?.slice(8) ?? 2);
const run = async ([name, command, args, watches], together) => {
  // As they were when it started: changed while it ran, it runs again next time.
  const record = Object.fromEntries(watched(watches));
  // Types that don't hold fail everything after them the slow way.
  if (stopped) {
    results.push({ name, ok: false, unrun: true, seconds: 0, tail: [] });
    return;
  }
  if (changedOnly) {
    const changed = changedFor(name, watches);
    if (!changed.length) {
      console.log(`\n=== ${name}: nothing it watches changed since it last passed`);
      results.push({ name, ok: true, skipped: true, seconds: 0, tail: [] });
      return;
    }
    console.log(`\n=== ${name} (${changed.length > 4 ? `${changed.length} files` : changed.join(", ")} changed)`);
  }
  const start = Date.now();
  if (!changedOnly) console.log(`\n=== ${name}`);
  // Output as it comes, and the end of it kept for the summary.
  const tail = [];
  // Whole lines only: a chunk can end mid-line. WARNs counted over all of it, not only the tail kept.
  let partial = "";
  let warned = false;
  const said = [];
  const code = await new Promise((done) => {
    const child = spawn(command, args, { shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"] });
    const take = (chunk) => {
      if (together) said.push(chunk);
      else process.stdout.write(chunk);
      const lines = (partial + String(chunk)).split("\n");
      partial = lines.pop();
      if (lines.some((l) => /^\s*WARN /.test(l))) warned = true;
      tail.push(...lines.filter(Boolean));
      tail.splice(0, Math.max(0, tail.length - 12));
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    child.on("close", done);
  });
  if (partial) {
    if (/^\s*WARN /.test(partial)) warned = true;
    tail.push(partial);
    tail.splice(0, Math.max(0, tail.length - 12));
  }
  if (together) console.log(`\n=== ${name}, done\n${said.join("")}`);
  // Pacing's WARNs are for reading, not failing: it exits 0 and they're counted from what it printed.
  results.push({ name, ok: code === 0, warned, seconds: (Date.now() - start) / 1000, tail });
  if (name === "types" && code !== 0) stopped = true;
  if (code === 0) {
    passed[name] = record;
    took[name] = (Date.now() - start) / 1000;
    mkdirSync("out/check", { recursive: true });
    writeFileSync(RECORD, JSON.stringify(passed));
    writeFileSync(TOOK, JSON.stringify(took));
  }
};
// Types by themselves first: nothing else is worth starting if they fail.
const queue = steps.filter((s) => s[4] !== ALONE);
const alone = steps.filter((s) => s[4] === ALONE);
await run(queue.shift(), false);
await Promise.all(
  Array.from({ length: Math.max(1, Math.min(lanes, queue.length)) }, async () => {
    for (let step = queue.shift(); step; step = queue.shift()) await run(step, lanes > 1);
  }),
);
for (const step of alone) await run(step, false);
results.sort((a, b) => steps.findIndex((s) => s[0] === a.name) - steps.findIndex((s) => s[0] === b.name));

console.log(`\n=== ${level} check, ${((Date.now() - began) / 60000).toFixed(1)} min`);
for (const r of results) console.log(`${r.unrun ? "----" : r.skipped ? "skip" : r.ok ? (r.warned ? "warn" : "ok  ") : "FAIL"}  ${r.name}${r.unrun ? "  (not run: the types failed)" : r.skipped ? "" : `  (${r.seconds.toFixed(0)} s)`}`);
const failed = results.filter((r) => !r.ok && !r.unrun);
for (const r of failed) console.log(`\n${r.name}:\n  ${r.tail.join("\n  ")}`);
process.exit(failed.length ? 1 : 0);
