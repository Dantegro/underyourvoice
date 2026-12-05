// Every check there is, at three depths, one after the other, with a summary at the end. Needs the dev server for all but tsc.
//
//   npm run check                quick, after any change (~3 min): types, smoke (four visits at once), pacing --quick
//   npm run check -- full        before a commit (~10 min): quick, plus playing together, the doorway walk, and every playstyle once
//   npm run check -- release     before a release (~45 min, leave it running): full, plus the whole pacing matrix, the desktop app,
//                                pacing for two officers, speed on both graphics cards, the walk on the integrated one, and the packaged app if it's built
//
// What it can't tell: whether it's frightening, and what a person would do. For that, play it with `npm run record`.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

const level = process.argv[2] ?? "quick";
const LEVELS = ["quick", "full", "release"];
if (!LEVELS.includes(level)) {
  console.error(`Unknown level ${level}: ${LEVELS.join(", ")}`);
  process.exit(1);
}
const deep = LEVELS.indexOf(level);

const steps = [
  ["types", "npx", ["tsc", "--noEmit"]],
  ["smoke", "node", ["scripts/smoke.mjs"]],
  deep < 1 && ["pacing (quick)", "node", ["scripts/pacing.mjs", "--quick"]],
  deep >= 1 && ["together", "node", ["scripts/together.mjs"]],
  deep >= 1 && ["doorway walk", "node", ["scripts/walk.mjs"]],
  deep === 1 && ["pacing (every playstyle once)", "node", ["scripts/pacing.mjs", "--matrix", "--seeds", "1"]],
  deep >= 2 && ["pacing (matrix)", "node", ["scripts/pacing.mjs", "--matrix"]],
  deep >= 2 && ["pacing together (real time)", "node", ["scripts/pacing-together.mjs"]],
  deep >= 2 && ["smoke in the desktop app", "node", ["scripts/smoke.mjs", "--desktop", "--jobs", "1"]],
  deep >= 2 && ["speed", "node", ["scripts/perf.mjs"]],
  deep >= 2 && ["speed, integrated graphics", "node", ["scripts/perf.mjs", "--igpu"]],
  deep >= 2 && ["doorway walk, integrated graphics", "node", ["scripts/walk.mjs", "--igpu"]],
  deep >= 2 && existsSync("release") && ["packaged app", "node", ["scripts/packaged.mjs"]],
].filter(Boolean);

{
  try {
    await fetch("http://localhost:5173/");
  } catch {
    console.error("Nothing at localhost:5173. Start it with npm run dev.");
    process.exit(1);
  }
}

const results = [];
const began = Date.now();
for (const [name, command, args] of steps) {
  const start = Date.now();
  console.log(`\n=== ${name}`);
  // Output as it comes, and the end of it kept for the summary.
  const tail = [];
  // Whole lines only: a chunk can end mid-line. WARNs counted over all of it, not only the tail kept.
  let partial = "";
  let warned = false;
  const code = await new Promise((done) => {
    const child = spawn(command, args, { shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"] });
    const take = (chunk) => {
      process.stdout.write(chunk);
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
  // Pacing's WARNs are for reading, not failing: it exits 0 and they're counted from what it printed.
  results.push({ name, ok: code === 0, warned, seconds: (Date.now() - start) / 1000, tail });
}

console.log(`\n=== ${level} check, ${((Date.now() - began) / 60000).toFixed(1)} min`);
for (const r of results) console.log(`${r.ok ? (r.warned ? "warn" : "ok  ") : "FAIL"}  ${r.name}  (${r.seconds.toFixed(0)} s)`);
const failed = results.filter((r) => !r.ok);
for (const r of failed) console.log(`\n${r.name}:\n  ${r.tail.join("\n  ")}`);
process.exit(failed.length ? 1 : 0);
