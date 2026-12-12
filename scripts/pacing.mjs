// How a visit is paced for different players: when the ghost first does anything, how much it does each minute, how bunched it
// comes, which threads builds follow, when each stage, silence and search comes, what it takes of them and by which route, and
// the longest time with nothing to notice. Then each run is held to the targets for a public demo (TARGETS) and marked PASS or
// WARN. Simulated fast, the hold left to grow by itself. Needs the dev server.
//
//   npm run pacing                                   12 minutes each, all four hauntings, the wandering bot
//   npm run pacing -- --bot cautious                 one playstyle (wander, still, cautious, investigator, rusher, camper, leaver)
//   npm run pacing -- --quick                        cautious, investigator and rusher, every haunting, 8 minutes: about a minute
//   npm run pacing -- --matrix                       every playstyle x haunting x 3 cases, 15 minutes, with a summary of WARNs
//   npm run pacing -- --matrix --seeds 1 --bots cautious,rusher --haunting spiteful
//   npm run pacing -- --minutes 8 --haunting spiteful --case 777 --quiet
//   npm run pacing -- --before                       with the pacing, threads and answers of 2026-11-29 switched off at runtime
//   npm run pacing -- --quick --baseline             keep this run as what later runs of the same kind are held to
//   npm run pacing -- --matrix --visit 3             as somebody who has been twice (leaving as them starts on the third visit):
//                                                    only then can it sign off as them and leave
//   npm run pacing -- --site motel                   the motel, held to its own kept runs
//   npm run pacing -- --failed                      only what warned, failed or didn't finish last time, as it was run
//   npm run pacing -- --finish new --bots investigator --seeds 3   played to the reading (`experienced` with --visit 3)
//   npm run pacing -- --fresh                        other play seeds than last time (printed), not held to anything kept
//   npm run pacing -- --quick --count fuse,pump      also how many times each run the ghost did these actions
//   npm run pacing -- --bot investigator --minutes 10 --watch out/polish/before
//                                                    played in real time and drawn, to be watched: a .webm of each visit and a
//                                                    frame every 10 s (<bot>-<haunting>-<site>-NNNN.jpg) with its notes so far in
//                                                    <...>.json, into that folder. Held to runs kept for watching, not the rest
//
// Play is seeded and nothing is drawn, so the same command gives the same runs until the game changes. Each kind of run (its
// options) is held to the one kept in out/pacing/ (the first, or --baseline): the same is "pacing untouched"; more WARNs than
// it by over a margin fails (exit 1), as does any console error or broken invariant. If the change was meant, keep it.
//
// The bots move the camera along straight lines between doorways and room middles: no collisions, so this is about how often,
// in what order and in answer to what, never how it looks or sounds. What each does (`BOTS`) is what the game reacts to: speed,
// light, the radio, hiding in silences, fear at what they notice, carrying its things, throwing, going to see. A bot isn't a
// person, so the targets are ranges a person's play should fall in, not exact goals.
import { open } from "./drive.mjs";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { BOTS, TARGETS } from "./targets.mjs";

/** The threads that go somewhere, as against going about its business. */
const DIRECTED = ["coming", "leading", "testing", "keeping"];

// `--failed`: only the visits that warned, failed or never finished last time, with that run's options and seeds.
const replay = process.argv.includes("--failed") ? (existsSync("out/pacing/failed.json") ? JSON.parse(readFileSync("out/pacing/failed.json", "utf8")) : { args: [], visits: [] }) : null;
const args = replay ? replay.args : process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
// `--quick`: the three that differ most, every haunting once, 8 minutes, all at once. About a minute: for while working.
const quick = args.includes("--quick");
const matrix = args.includes("--matrix") || quick;
const before = args.includes("--before");
const quiet = args.includes("--quiet") || matrix;
// `--finish new|experienced`: they work the case to its end, the reading, as somebody new to the game or somebody who has played
// it would (`FINISHING`), and the visit stops when it's done: how long a whole visit takes. Kept runs aren't held to or made.
const finishing = arg("finish", null);
if (finishing && !["new", "experienced"].includes(finishing)) throw new Error("--finish new or --finish experienced");
const minutes = Number(arg("minutes", finishing ? 60 : quick ? 8 : matrix ? 15 : 12));
const firstCase = Number(arg("case", 12345));
// `--site motel`: the motel (notes/maps.md), held to runs kept for it.
const site = arg("site", "house");
// Which visit of theirs it is. The first is a game of its own (`isFirstVisit`): nobody alive in the house, no calls as dispatch,
// and it can't leave as them. From the second, what they kept is one visit that ended with a call left standing.
const visitNumber = Number(arg("visit", 1));
const keptBefore = visitNumber > 1 ? { cases: Array.from({ length: visitNumber - 1 }, (_, i) => ({ number: 12000 + i, ending: "signed", minutes: 12, calls: 3, caught: 2, found: 3, of: 6 })) } : null;
const seeds = Number(arg("seeds", quick ? 1 : matrix ? 3 : 1));
const hauntings = arg("haunting", null) ? [arg("haunting")] : ["grieving", "unaware", "unfinished", "spiteful"];
const ALL_BOTS = ["cautious", "investigator", "rusher", "camper", "leaver"];
// Play's own chance is seeded (`?play=`), the same for the same playstyle, haunting and case unless `--fresh` (or `--play n`):
// a run that differs from the last one's is the game having changed, not luck, and any run can be had again from its seed.
const playBase = args.includes("--fresh") ? Math.floor(Math.random() * 1e6) : Number(arg("play", 1));
if (args.includes("--fresh")) console.log(`play seeds from --play ${playBase}`);
const playOf = (bot, caseNumber) => (playBase * 100003 + caseNumber * 7 + Object.keys(BOTS).indexOf(bot)) % 2 ** 31;
const bots = arg("bots", null)?.split(",") ?? (arg("bot", null) ? [arg("bot")] : quick ? ["cautious", "investigator", "rusher"] : matrix ? ALL_BOTS : [args.includes("--still") ? "still" : "wander"]);

const warnings = [];
const results = [];
// Several visits at once, each its own browser (`--jobs`, 8 for the matrix): one at a time the matrix took 45 minutes, and a mistake
// found at the end cost all of it again. A one-minute visit first, so anything broken shows in seconds, not after the lot.
// Six whenever there's more than one visit: a dozen one at a time took six times as long for nothing (2026-12-07).
const jobs = Number(arg("jobs", 6));
// Visible, on the graphics card: headless, eight loading at once never got as far as the door. One loads at a time (`loading`),
// since that's the graphics card's work; the visits themselves are only script, and run side by side.
const headless = args.includes("--headless");
// `--watch <folder>`: real time, drawn, recorded. The same bots, at the speed a person would see them.
const watch = arg("watch", null);
if (watch) mkdirSync(watch, { recursive: true });
// How many load at once (`--loads`): the simulating is quick now, so loading the house is most of a run. One at a time made a quick
// run three minutes; eight headless at once never got in.
const loads = Number(arg("loads", 3));
let loadingNow = 0;
const waiting = [];
const loadSlot = async () => {
  if (loadingNow >= loads) await new Promise((ok) => waiting.push(ok));
  loadingNow++;
};
const loadDone = () => {
  loadingNow--;
  waiting.shift()?.();
};
if (replay && !replay.visits.length) {
  console.log("Nothing failed last time.");
  process.exit(0);
}
if (matrix && !replay) {
  const trial = await visit(bots[0], hauntings[0], firstCase, 60);
  if (trial.errors.length) {
    console.log(`Stopped: the game logged errors in a one-minute visit.\n  ${trial.errors.slice(0, 5).join("\n  ")}`);
    process.exit(1);
  }
}
// A different case for each haunting and seed (the same for every playstyle, so those compare): 12345 to 12347 all made a ghost
// that goes by light, so nothing measured before 2026-12-05 had one that goes by sound or the heart.
const queue = replay ? [...replay.visits] : bots.flatMap((bot) => hauntings.flatMap((haunting, h) => Array.from({ length: seeds }, (_, seed) => ({ bot, haunting, caseNumber: firstCase + seed * 3 + h * 37 }))));
await Promise.all(
  Array.from({ length: Math.min(jobs, queue.length) }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const { bot, haunting, caseNumber } = job;
      const r = await visit(bot, haunting, caseNumber);
      results.push(r);
      const failed = TARGETS.filter((t) => (!t.who || t.who(bot)) && !t.check(r));
      for (const t of failed) warnings.push(`${bot} ${haunting} case ${caseNumber} play ${r.play}: ${t.name}${t.show ? ` (${t.show(r)})` : ""}`);
      console.log(`${failed.length ? "WARN" : "PASS"}  ${bot.padEnd(12)} ${haunting.padEnd(10)} case ${caseNumber} play ${r.play}  ${(r.length / 60).toFixed(1)} min  first ${r.firstNoticed?.toFixed(0) ?? "-"} s, quiet ${r.longestQuiet.toFixed(0)} s, search ${r.firstSearch === null ? "-" : (r.firstSearch / 60).toFixed(1) + " min"} (${r.searches}, caused ${r.caused}, silences ${r.silences}/${r.falseSilences} false), stages ${[1, 2, 3].map((n) => (r.stages[n] === undefined ? "-" : (r.stages[n] / 60).toFixed(1))).join("/")}, found ${r.found} (lost ${r.lost}), taken ${r.takings.map((t) => `${t.what}@${(t.at / 60).toFixed(1)}:${t.route}`).join(" ") || "-"}, sightings ${r.sightings}, directed ${r.directed === null ? "-" : Math.round(r.directed * 100) + "%"}, undone answered ${r.firstUndone === null ? "-" : r.firstUndoAnswer === null ? "never" : `${(r.firstUndoAnswer - r.firstUndone).toFixed(0)} s after`} (${r.undoAnswers}), fixation ${r.fixation.item ?? "-"} ${r.fixation.steps}/4; nudges ${r.nudges.done}/${r.nudges.tried}, driest ${JSON.stringify(r.dry)}; bot did ${Object.entries(r.did).map(([k, v]) => `${k} ${v}`).join(", ")}; claim peak ${r.claim.peak}, unsure ${r.claim.unsure.map((t) => (t / 60).toFixed(1)).join("/") || "-"}, signed off ${r.claim.began.map((b) => `${(b.t / 60).toFixed(1)} (level ${b.level}, ${b.standing} standing, lost ${b.lost})`).join(" ") || "-"}, contested ${r.claim.contested} (refused ${JSON.stringify(r.claim.refused)}), beaten ${r.claim.beaten.length}, taken ${r.claim.taken === null ? "-" : (r.claim.taken / 60).toFixed(1)}${arg("count") ? `; ${arg("count").split(",").map((a) => `${a} ${r.acts?.[a] ?? 0}`).join(", ")}` : ""}`);
      if (!matrix) for (const f of r.finds) console.log(`        found at ${((f.t - 0) / 60).toFixed(1)}: ${f.hidden ? "hidden" : "in the open"}, by ${f.by}, ${f.d} m${f.sameRoom ? "" : " (other room)"}, light ${f.light ? "on" : "off"}, lamp ${f.lamp ? "on" : "off"}, heart ${f.heart}, it goes by ${f.sense}${f.hidden ? `, breath ${f.breath}${f.holding ? " held" : ""}${f.lookingIn ? ", looking in" : ""}, known ${f.known}` : ""}${f.taken ? ", has their heart" : ""}`);
    }
  }),
);
// A console error or a broken invariant is a failure, not a WARN.
const errored = results.filter((r) => r.errors.length);
for (const r of errored) console.log(`FAIL  ${r.bot} ${r.haunting} case ${r.caseNumber} play ${r.play}:\n  ${[...new Set(r.errors)].slice(0, 5).join("\n  ")}`);
// Kept for `record.mjs` to set a person's visit beside.
mkdirSync("out/pacing", { recursive: true });
const saved = JSON.stringify({ at: new Date().toISOString(), args, results }, null, 1);
writeFileSync("out/pacing/last.json", saved);
// And under its own options, since two runs at once both write last.json.
writeFileSync(`out/pacing/last-${kind()}.json`, saved);
// For `--failed`: what to run again after a fix.
// Played to the end, the targets are for 12 minutes of it: only what didn't finish.
const again = results.filter((r) => r.errors.length || (finishing ? r.finish?.done === null : TARGETS.some((t) => (!t.who || t.who(r.bot)) && !t.check(r))));
writeFileSync("out/pacing/failed.json", JSON.stringify({ args, visits: again.map(({ bot, haunting, caseNumber }) => ({ bot, haunting, caseNumber })) }));
if (again.length) console.log(`
${again.length} warned, failed or didn't finish: npm run pacing -- --failed runs those again`);
const regressed = compare();
process.exitCode = errored.length || regressed ? 1 : 0;
if (results.length > 1) {
  // One run is noisy: what happens in play isn't seeded. So by playstyle, the middle of each and how often.
  const median = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);
  const min = (x) => (x === null || x === undefined ? "-" : (x / 60).toFixed(1));
  console.log("\nby playstyle (medians, minutes):");
  for (const bot of bots) {
    const rs = results.filter((r) => r.bot === bot);
    // `--failed` may run none of a playstyle.
    if (rs.length === 0) continue;
    const share = (f) => `${rs.filter(f).length}/${rs.length}`;
    console.log(`  ${bot.padEnd(12)} first search ${min(median(rs.filter((r) => r.firstSearch !== null).map((r) => r.firstSearch)))} (had one ${share((r) => r.searches > 0)}), stages ${[1, 2, 3].map((n) => min(median(rs.filter((r) => r.stages[n] !== undefined).map((r) => r.stages[n])))).join("/")} (last reached ${share((r) => r.stages[3] !== undefined)}, every call caught ${share((r) => r.complete)}), searches ${median(rs.map((r) => r.searches))}, found ${median(rs.map((r) => r.found))}, quiet ${median(rs.map((r) => r.longestQuiet)).toFixed(0)} s, sighting ${share((r) => r.sightings > 0)}, taken first ${min(median(rs.filter((r) => r.takings.length).map((r) => r.takings[0].at)))}, voice by talking ${share((r) => r.takings.some((t) => t.what === "voice" && t.route === "talked"))}, hold from ${Object.entries(rs.reduce((o, r) => { for (const [k, v] of Object.entries(r.hold ?? {})) o[k] = (o[k] ?? 0) + v / rs.length; return o; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(" ")}, by sense ${["light", "sound", "heart"].map((x) => `${x} ${rs.filter((r) => r.sense === x).length} found ${median(rs.filter((r) => r.sense === x).map((r) => r.found)) ?? "-"}`).join(", ")}`);
  }
  if (finishing) {
    // How long a whole visit takes, from going in to it let go: when dispatch said how, the first try, how many, and done.
    console.log(`\nworked to the end (${finishing}, minutes):`);
    for (const bot of bots) {
      const rs = results.filter((r) => r.bot === bot && r.finish);
      const done = rs.filter((r) => r.finish.done !== null);
      console.log(`  ${bot.padEnd(12)} outside first ${min(median(rs.map((r) => r.finish.outside)))}, done in ${done.length}/${rs.length}: ${done.map((r) => min(r.finish.done)).sort((a, b) => a - b).join(" ")}, median ${min(median(done.map((r) => r.finish.done)))}; told how ${min(median(rs.filter((r) => r.finish.told !== null).map((r) => r.finish.told)))}, first try ${min(median(rs.filter((r) => r.finish.tries.length).map((r) => r.finish.tries[0].t)))}, tries ${median(rs.map((r) => r.finish.tries.length))}, wrong by ${["place", "thing", "act"].map((w) => `${w} ${rs.reduce((n, r) => n + r.finish.tries.filter((t) => t.wrong === w).length, 0)}`).join(", ")}`);
    }
  }
  // Leaving as them, by playstyle: how many visits it tried in, when first, by which way, and how they came out.
  console.log("\nleaving as them:");
  for (const bot of bots) {
    const rs = results.filter((r) => r.bot === bot);
    const tried = rs.filter((r) => r.claim.began.length);
    const firsts = tried.map((r) => r.claim.began[0]);
    console.log(`  ${bot.padEnd(12)} lost time ${rs.map((r) => r.lost).join(" ")}; claim peak median ${median(rs.map((r) => r.claim.peak))}, doubted once ${rs.filter((r) => r.claim.unsure.length > 0).length}/${rs.length} twice ${rs.filter((r) => r.claim.unsure.length > 1).length}/${rs.length}; signed off in ${tried.length}/${rs.length} (first at ${min(median(firsts.map((b) => b.t)))} min; ${rs.flatMap((r) => r.claim.began).filter((b) => b.level < 1).length} of ${rs.flatMap((r) => r.claim.began).length} tries let off by lost time, not believed), beaten ${rs.reduce((n, r) => n + r.claim.beaten.length, 0)}, taken ${rs.filter((r) => r.claim.taken !== null).length}/${rs.length}`);
  }
  // How searches found them, by playstyle: hidden or not, and what gave them away most.
  for (const bot of bots) {
    const finds = results.filter((r) => r.bot === bot).flatMap((r) => r.finds);
    if (!finds.length) continue;
    const count = (f) => finds.filter(f).length;
    console.log(`  ${bot}: ${finds.length} finds, hidden ${count((f) => f.hidden)}, light on ${count((f) => f.light)}, lamp on ${count((f) => f.lamp)}, by light ${count((f) => f.by === "light")} sound ${count((f) => f.by === "sound")} heart ${count((f) => f.by === "heart")}, heart over 0.5 ${count((f) => f.heart > 0.5)}, median ${finds.map((f) => f.d).sort((a, b) => a - b)[Math.floor(finds.length / 2)]} m`);
  }
  console.log(`\n${results.length} runs, ${results.length - new Set(warnings.map((w) => w.split(":")[0])).size} clean.`);
  const byTarget = {};
  for (const w of warnings) {
    const name = w.slice(w.indexOf(": ") + 2).replace(/ \(.*\)$/, "");
    (byTarget[name] ??= []).push(w.slice(0, w.indexOf(": ")) + (w.match(/ \((.*)\)$/) ? ` (${w.match(/ \((.*)\)$/)[1]})` : ""));
  }
  // One run missing a target is chance as often as not: what counts is how many of the runs it's asked of miss it. Over a
  // quarter of them (and more than one) is how the game plays; fewer is a seed.
  for (const [name, runs] of Object.entries(byTarget)) {
    const target = TARGETS.find((t) => t.name === name);
    const of = results.filter((r) => !target.who || target.who(r.bot)).length;
    const often = runs.length > 1 && runs.length / of > 0.25;
    console.log(`  WARN ${name}: ${runs.length} of ${of}${often ? ", OFTEN: how it plays, not a seed" : ""}\n    ${runs.join("\n    ")}`);
  }
}

async function visit(bot, haunting, caseNumber, only = null) {
  const style = BOTS[bot];
  // When a leaver goes comes from the play seed, like the rest: by chance here, the same command gave other visits each time.
  const chance = ((playOf(bot, caseNumber) * 9301 + 49297) % 233280) / 233280;
  const length = only ?? (style.leaves ? Math.round(60 * (style.leaves[0] + chance * (style.leaves[1] - style.leaves[0]))) : minutes * 60);
  await loadSlot();
  let game;
  try {
    game = await open({ caseNumber, play: playOf(bot, caseNumber), frozen: !args.includes("--draw") && !watch, query: `site=${site}&haunting=${haunting}&weather=clear`, headless, lights: "keep", calm: false, kept: keptBefore, video: watch });
  } finally {
    loadDone();
  }
  const { page } = game;
  await page.evaluate(({ style, before, finish, watch }) => {
    const { world, ghost: g } = window;
    // Fast, the bots step the game themselves; watched, the game goes at its own pace, drawn, and they act on each frame.
    const advance = watch
      ? () => new Promise((next) => requestAnimationFrame(() => next(Math.min(0.1, window.scene.getEngine().getDeltaTime() / 1000))))
      : (dt) => (window.simulate(dt), dt);
    const log = (window.pacing = { entered: world.player.enteredAt ?? world.clock.time, acts: [], threads: [], stages: [], notes: [], undone: 0 });
    if (before) {
      // As it was: 12 s of grace, lulls the same length at every stage, no threads, no runs of things, no answers.
      const r = g.rhythm;
      r.openingEnds = world.clock.time;
      r.length = function (phase) {
        const LASTS = { lull: [32, 78], build: [38, 80], peak: [32, 60] };
        const BY_STAGE = { lull: [1.1, 1, 0.85, 0.65], build: [1, 1, 0.9, 0.8], peak: [1, 1, 1.1, 1.3] };
        const [min, max] = LASTS[phase];
        return (min + Math.random() * (max - min)) * BY_STAGE[phase][world.hold.stage] * (phase === "lull" ? 1 / world.wakefulness : 1);
      };
      g.threads.begin = () => {};
      g.answers.update = () => {};
      g.act = function (action) {
        const now = world.clock.time;
        this.perform(action);
        if (Math.random() < 0.15) this.nextDecision = now + 1 + Math.random() * 2.5;
        else this.nextDecision = Math.max(now, this.nextDecision) + 2 + Math.random() * 3;
      };
    }
    // What the hold was earned by, and how far it had got at each stage.
    log.hold = {};
    const addHold = world.hold.add.bind(world.hold);
    world.hold.add = (what, amount = 1) => {
      const was = world.hold.level;
      addHold(what, amount);
      log.hold[what] = (log.hold[what] ?? 0) + world.hold.level - was;
    };
    const perform = g.perform.bind(g);
    g.perform = (action) => {
      log.acts.push({ t: world.clock.time, name: action.name, phase: g.rhythm.name, thread: g.threads.kind, stage: world.hold.stage });
      return perform(action);
    };
    const beginThread = g.threads.begin.bind(g.threads);
    g.threads.begin = (...args) => {
      beginThread(...args);
      log.threads.push({ t: world.clock.time, kind: g.threads.kind, stage: world.hold.stage });
    };
    // When each thing they'd have noticed happened, and the rest of what's reported.
    Object.assign(log, { noticed: [], kinds: {}, timeline: [], silences: 0, falseSilences: 0, searches: [], caused: 0, lost: 0, sightings: 0, takings: [], did: { radio: 0, hid: 0, picked: 0, threw: 0, answered: 0, checked: 0, logs: 0, caught: 0, missed: 0, obeyed: 0, calledOut: 0 }, finds: [] });
    // Leaving as them: how far dispatch came to believe it, when they said so, when it signed off and how that went.
    const { claim } = world;
    log.claim = { peak: 0, unsure: [], began: [], beaten: [], taken: null, contested: 0 };
    const beginClaim = claim.begin.bind(claim);
    claim.begin = () => {
      log.claim.began.push({ t: world.clock.time, level: +claim.level.toFixed(2), standing: claim.standing, lost: log.lost });
      beginClaim();
    };
    const beat = claim.beat.bind(claim);
    claim.beat = () => {
      const done = beat();
      if (done) log.claim.beaten.push(world.clock.time);
      return done;
    };
    claim.onTaken = () => (log.claim.taken = world.clock.time);
    // Why dispatch couldn't tell it was them, while it was leaving.
    log.claim.refused = {};
    const cantBeSure = world.walkie.dispatch.cantBeSure.bind(world.walkie.dispatch);
    world.walkie.dispatch.cantBeSure = (why) => {
      if (claim.isOpen) log.claim.refused[why] = (log.claim.refused[why] ?? 0) + 1;
      return cantBeSure(why);
    };
    const noteSight = g.noteSight.bind(g);
    g.noteSight = (text, kind, ...rest) => {
      if (kind !== "search") log.sightings++;
      return noteSight(text, kind, ...rest);
    };
    const r = g.rhythm;
    // What it did out of turn for there having been nothing to notice (`DROUGHT_NUDGE`), and whether it could.
    log.nudges = { tried: 0, done: 0 };
    // When it did again what the bot had undone (`Answers.undo`), and when the bot first undid anything.
    log.undoAnswers = [];
    log.firstUndone = null;
    const undo = g.answers.undo.bind(g.answers);
    g.answers.undo = (due) => (log.undoAnswers.push(world.clock.time), undo(due));
    const tryTo = g.tryTo.bind(g);
    g.tryTo = (name) => {
      const ok = tryTo(name);
      if (["footsteps", "knock", "door", "creep", "whisper"].includes(name)) log.nudges.tried++, ok && log.nudges.done++;
      return ok;
    };
    let causedAt = -Infinity;
    const lostThem = r.lostThem.bind(r);
    r.lostThem = () => {
      const was = r.searchAt;
      lostThem();
      if (r.searchAt !== was) causedAt = world.clock.time;
    };
    const begin = world.lost.begin.bind(world.lost);
    world.lost.begin = (...a) => {
      log.lost++;
      return begin(...a);
    };
    // Which route last gave it each, for when it's got.
    const taken = world.taken;
    const route = {};
    for (const [method, what] of [["heardVoice", "voice"], ["answered", "voice"], ["heartLearned", "heart"], ["racing", "heart"], ["learned", "ways"]]) {
      const was = taken[method].bind(taken);
      taken[method] = (...a) => {
        route[what] = method === "learned" ? a[0] : method === "heardVoice" ? a[2] : method;
        return was(...a);
      };
    }
    const take = taken.take.bind(taken);
    taken.take = (prefer) => {
      for (const t of ["voice", "heart", "ways"]) if (!taken.got(t)) route[t] = "found";
      return take(prefer);
    };
    // What's actually written: some of what's noticed is crowded out, and that the player never sees either.
    const add = world.notebook.add.bind(world.notebook);
    world.notebook.add = (entry, ...a) => {
      log.notes.push(world.clock.time);
      log.noticed.push(world.clock.time);
      if (entry?.kind) log.kinds[entry.kind] = (log.kinds[entry.kind] ?? 0) + 1;
      log.timeline.push([world.clock.time, entry?.kind ?? "-"]);
      lastNote = { time: world.clock.time, room: entry?.room };
      // What happened, heard again in the room it happened in: where, as far as anybody can be told.
      if (entry?.kind === "residual" && log.finish) log.finish.heard = true;
      // Only on top of what the game's own heart takes from it, and only for what's seen happening, not what's come across.
      if (style.fear && FRIGHTENING.has(entry?.kind)) world.heart.frighten(style.fear * (0.6 + 0.4 * Math.random()));
      return add(entry, ...a);
    };
    let lastNote = null;
    const FRIGHTENING = new Set(["glimpse", "figure", "shadow"]);

    const rooms = world.rooms;
    const links = world.house.links.filter((l) => l.rooms.every((r) => rooms.includes(r)));
    const middle = (r) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 });
    const between = ([a, b]) => a + Math.random() * (b - a);
    const player = world.player;
    const cam = player.camera;
    let room = player.room;
    let stayUntil = 0;
    let lastStage = 0;
    let legs = [];
    let wasHushed = false;
    let wasSearching = false;
    let hidUntil = 0;
    let hurrying = false;
    let reactAt = Infinity;
    let lureSeen = null;
    let callAt = world.clock.time + (style.callsOut ? between([30, style.callsOut]) : Infinity);
    let checking = false;
    let answering = false;
    let radioAt = world.clock.time + (style.radio ? between([20, style.radio]) : Infinity);
    let throwAt = world.clock.time + 40;
    const camp = style.camps ? rooms.filter((r) => r !== world.house.rooms.hallway && world.hides.some((s) => s.room === r))[0] ?? room : null;
    // The way through doorways from one room to another.
    const path = (from, to) => {
      const came = new Map([[from, null]]);
      const queue = [from];
      while (queue.length) {
        const at = queue.shift();
        if (at === to) break;
        for (const l of links.filter((l) => l.rooms.includes(at))) {
          const next = l.rooms[0] === at ? l.rooms[1] : l.rooms[0];
          if (!came.has(next)) came.set(next, { at, link: l }), queue.push(next);
        }
      }
      const out = [];
      for (let at = to; came.get(at); at = came.get(at).at) out.unshift({ x: came.get(at).link.point.x, z: came.get(at).link.point.z }, middle(at));
      return out;
    };
    const plan = () => {
      if (finishing()) return;
      let to;
      if (camp && room !== camp) to = camp;
      else if (style.follows && lastNote && world.clock.time - lastNote.time < 15) to = rooms.find((r) => r.name === lastNote.room);
      // Looking round for what was left behind, as somebody working the case would.
      else if (style.carries && !player.holding && Math.random() < 0.4) to = world.keepsakes.all.find((k) => k.isResting && k.room !== room)?.room;
      if (!to || to === room) {
        const out = links.filter((l) => l.rooms.includes(room));
        const link = out[Math.floor(Math.random() * out.length)];
        to = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
      }
      lastNote = null;
      legs = path(room, to);
      // Its things lying in the way, picked up.
      if (style.carries && !player.holding) {
        const k = world.keepsakes.all.find((k) => k.room === to && k.isResting);
        if (k) legs.push({ x: k.mesh.position.x, z: k.mesh.position.z, pick: k });
      }
      room = to;
    };
    const light = (standing) => {
      const on = style.light === "on" || (style.light === "standing" && !standing);
      // Dark through the silence and the search after it, as dispatch says.
      player.flashlightOn = on && !((wasHushed || wasSearching) && style.onSilence);
      if (style.light === "lamp" && player.room === camp && !camp.lit && !camp.dead) {
        const s = world.switches.find((s) => s.room === camp);
        if (s) s.interact(), player.markUsed(s), world.habits.used(s);
      }
    };
    const hide = () => {
      const spots = world.hides.filter((s) => s.room === player.room);
      // A camper goes back to the same place every time; anyone else takes whichever.
      const spot = style.camps ? spots.sort((a, b) => b.known - a.known)[0] : spots[Math.floor(Math.random() * spots.length)];
      if (!spot) return false;
      cam.position.x = spot.front.x;
      cam.position.z = spot.front.z;
      spot.interact();
      if (!player.hiding) return false;
      hidUntil = world.clock.time + 40;
      log.did.hid++;
      return true;
    };
    let nextUndo = 0;
    /** When a fuse was first seen out (`fuses.ts`): a player goes and puts it back, in about the time it takes to reach the board in the dark. */
    let fuseOutAt = null;
    let [claimSeen, contestAt] = [false, Infinity];
    let [liveSeen, liveAt] = [0, Infinity];

    // Working it out (`--finish`): once dispatch has said how, a while thinking it over, then a guess at the room, whose thing and
    // what it needs. What they've been told settles it (the room, by hearing it there or having it on the log); the rest is a guess,
    // right as often as somebody new or somebody who has played gets it right. When it goes wrong dispatch says which part it
    // thinks it was, and only that is guessed again.
    const FINISHING = {
      new: { think: [150, 330], again: [60, 150], search: [120, 300], act: 0.45, thing: 0.5, place: 0.3 },
      experienced: { think: [45, 150], again: [30, 90], search: [60, 150], act: 0.75, thing: 0.75, place: 0.5 },
    };
    const skill = finish ? FINISHING[finish] : null;
    const fin = finish ? (log.finish = { told: null, tries: [], done: null, heard: Boolean(log.finish?.heard), readyAt: Infinity, searched: new Set() }) : null;
    const RIGHT = { grieving: "read", unaware: "truth", unfinished: "return", spiteful: "charge" }[g.haunting.name];
    const ruledOut = { place: new Set(), thing: new Set(), act: new Set() };
    let guess = null;
    let waitingSince = null;
    const guessPlace = () => {
      const { past } = world;
      if (fin.heard || world.log.known.includes("where") || Math.random() < skill.place) return past.place;
      const others = rooms.filter((r) => r !== past.place && r !== world.house.rooms.hallway && !ruledOut.place.has(r));
      return others.length ? others[Math.floor(Math.random() * others.length)] : past.place;
    };
    const guessThing = () => {
      const { keepsakes } = world;
      const other = keepsakes.all.find((k) => k !== keepsakes.own);
      if (ruledOut.thing.has(other) || !other) return keepsakes.own;
      if (ruledOut.thing.has(keepsakes.own)) return other;
      return Math.random() < skill.thing ? keepsakes.own : other;
    };
    const guessAct = () => {
      const left = ["read", "truth", "return", "charge"].filter((a) => !ruledOut.act.has(a));
      if (left.includes(RIGHT) && Math.random() < skill.act) return RIGHT;
      const wrong = left.filter((a) => a !== RIGHT);
      return wrong.length ? wrong[Math.floor(Math.random() * wrong.length)] : RIGHT;
    };
    // Where they're making for while working it out: their guess at its thing, then the room.
    const finishing = () => {
      if (!fin || !guess || world.clock.time < fin.readyAt || world.reading.isOn || world.reading.isDone) return false;
      const k = guess.thing;
      // Not come across yet: the bot knows where it is, a player has to look for it first.
      if (!k.isFound && !fin.searched.has(k)) {
        fin.searched.add(k);
        fin.readyAt = world.clock.time + between(skill.search);
        return false;
      }
      if (player.holding !== k) {
        if (!k.isResting || !k.room) return false;
        if (player.holding) player.letGoOf();
        legs = path(player.room, k.room);
        legs.push({ x: k.mesh.position.x, z: k.mesh.position.z, pick: k });
        room = k.room;
        return true;
      }
      if (player.room === guess.place) return false;
      legs = path(player.room, guess.place);
      room = guess.place;
      return true;
    };
    if (fin) {
      const w = world.walkie;
      const was = w.receiveNow.bind(w);
      fin.over = [];
      w.receiveNow = (reply, cue) => {
        if (world.reading.isOn) fin.over.push(`${Math.round(world.clock.time)} ${reply.speaker ?? "dispatch"}: ${reply.line.slice(0, 50)}`);
        if (fin.over.length > 12) fin.over.shift();
        return was(reply, cue);
      };
    }
    window.goRound = async (seconds) => {
      let dt = 0.05;
      for (let t = 0; t < seconds; t += dt) {
        const now = world.clock.time;
        // Out, on their feet or carried (`shift.ts`), or it went as them: the visit's over, and so is the run.
        if (world.walkie.isSignedOff) {
          log.over ??= now;
          return;
        }
        if (world.hold.stage > lastStage) log.stages.push({ t: now, stage: (lastStage = world.hold.stage) });
        // Silences and searches as they start.
        const hushed = g.rhythm.isHushed;
        if (hushed && !wasHushed) {
          log.silences++;
          log.noticed.push(now);
          // Not at once, and not always.
          reactAt = Math.random() < (style.slips ?? 0) ? Infinity : now + between(style.react ?? [0, 0]);
        }
        if (now >= reactAt) {
          reactAt = Infinity;
          if (style.onSilence === "hide" && !player.hiding && !hide()) {
            // Nowhere here: quickly to the nearest room that has somewhere, as a frightened player would.
            const near = rooms.filter((x) => x !== player.room && world.hides.some((h) => h.room === x)).map((x) => ({ x, p: path(player.room, x) })).filter((o) => o.p.length).sort((a, b) => a.p.length - b.p.length)[0];
            if (near) {
              legs = near.p;
              room = near.x;
              hurrying = true;
              stayUntil = 0;
            }
          }
          else if (style.onSilence === "dark") stayUntil = now + 12;
          else if (style.onSilence === "away") {
            // As dispatch says: dark, and out of sight, which in the open means out of the room it'll come to first.
            const out = links.filter((l) => l.rooms.includes(player.room));
            const link = out[Math.floor(Math.random() * out.length)];
            if (link) {
              const next = link.rooms[0] === player.room ? link.rooms[1] : link.rooms[0];
              legs = path(player.room, next);
              room = next;
              hurrying = true;
              stayUntil = 0;
            }
          }
        }
        wasHushed = hushed;
        const searching = Boolean(g.search);
        if (searching && !wasSearching) {
          log.searches.push(now);
          // Brought on by what they did: slipping it with one due, the silence and all, a search follows within about 20 s.
          if (now - causedAt < 25) log.caused++;
        }
        if (!searching && wasSearching && hidUntil > now) hidUntil = now + 3 + Math.random() * 4;
        wasSearching = searching;
        // How it found them, as it comes for them.
        const sr = g.search;
        if (sr && sr.arrivesAt !== null && !sr.logged) {
          sr.logged = true;
          const p = sr.parts;
          const by = Object.entries(p).sort((a, b) => b[1] - a[1])[0][0];
          log.finds.push({ t: now, hidden: Boolean(player.hiding?.isIn), by, light: player.flashlightOn, lamp: player.room.lit, heart: +world.heart.intensity.toFixed(2), d: +g.playerDistance.toFixed(1), sense: g.sense, sameRoom: g.room === player.room, breath: +(player.hiding?.breath ?? 0).toFixed(2), holding: Boolean(player.hiding?.isHolding), lookingIn: Boolean(sr.checking?.isThere && sr.checking.spot === player.hiding?.spot), known: player.hiding?.spot.known ?? 0, taken: world.taken.has("heart") });
        }
        for (const what of ["voice", "heart", "ways"]) if (taken.got(what) && !log.takings.some((x) => x.what === what)) log.takings.push({ what, at: now, route: route[what] ?? "?" });

        // It going from room to room looking for them isn't a quiet stretch either: its note only comes afterwards.
        if (searching && now - (log.noticed[log.noticed.length - 1] ?? 0) > 5) log.noticed.push(now);
        const isDown = world.lost.isOn || player.isOut;
        // The reading: standing in it, still, lamp or not, whatever comes. Nothing else of theirs goes on.
        if (fin && world.reading.isDone) {
          fin.done = now;
          return;
        }
        if (fin && world.reading.isOn) {
          if (fin.stuck) Object.assign(fin.stuck, { on: Math.round(now), scared: world.heart.isScared, rate: Math.round(world.heart.rate ?? -1), busy: world.walkie.isBusy, waiting: world.reading.isWaiting, at: world.reading.at, lines: world.reading.lines.length, act: guess.act, inRoom: player.room.name, signedOff: world.walkie.isSignedOff });
          legs = [];
          reactAt = Infinity;
          dt = await advance(dt);
          continue;
        }
        // The motel never tells them (notes/maps.md): there it's on once they've found out who and what for it.
        const toldEnd = world.motel ? world.reading.missing(world.past.place) === null : world.walkie.hasToldEnd;
        // When each call was made and when the first was caught: what being told how to end it waits on.
        log.calls = world.testimony.calls.map((c) => Math.round(c.time));
        if (world.log.caught.length > 0) log.firstCaught ??= Math.round(now);
        // What dispatch was waiting on, each step it could have said how it's ended and didn't.
        if (fin && !toldEnd && !world.motel) {
          const wk = world.walkie;
          // Known as `Walkie.updateTelling` counts it: from calls caught and from what the papers and the place gave away.
          const known = new Set([...world.log.known, ...world.reading.foundOut]).size;
          const why = known === 0 ? "nothing known" : world.hold.stage < 2 && known < 2 ? "too early" : wk.now < wk.tellsAt ? "waiting its turn" : wk.signedOff ? "signed off" : !wk.isCalm ? `not calm: ${world.notebook.isWriting ? "writing" : wk.now - (world.notebook.noticed.at(-1)?.time ?? -1e9) <= 8 ? "just noticed" : wk.isBusy ? "busy" : wk.isOff ? "radio off" : world.claim.isOpen ? "claim" : world.heart.isScared ? "scared" : wk.isAway ? "away" : "else"}` : !wk.canSend ? "jammed" : wk.isAsked ? "asked" : !world.isIndoors(player.position) ? "outside" : wk.toTell ? "telling something else" : wk.isBusy ? "busy" : "other";
          (log.untold ??= {})[why] = (log.untold[why] ?? 0) + 1;
        }
        if (fin && fin.told === null && toldEnd) {
          fin.told = now;
          fin.readyAt = now + between(skill.think);
          guess = { place: guessPlace(), thing: guessThing(), act: guessAct() };
        }
        // Heard it there since guessing: that settles the room.
        if (fin && guess && (fin.heard || world.log.known.includes("where"))) guess.place = world.past.place;
        if (fin && guess) {
          const k = guess.thing;
          fin.stuck = { holding: player.holding === k, room: player.room.name, place: guess.place.name, kRoom: k.room?.name ?? null, resting: k.isResting, found: k.isFound, offered: world.reading.isOffered, claim: claim.isOpen, lost: world.lost.isOn, hiding: Boolean(player.hiding), out: player.isOut, legs: legs.length, ready: Math.round(fin.readyAt - now) };
        }
        // There, with it, and it on offer: ask for it.
        if (fin && guess && now >= fin.readyAt && !isDown && !player.hiding && player.holding === guess.thing && player.room === guess.place) {
          legs = [];
          stayUntil = Math.max(stayUntil, now + 1);
          // Asked for from the radio's menu, which needs it on.
          if (world.walkie.isOff) world.walkie.switchPower();
          if (world.reading.isOffered && !world.walkie.isOff && !world.walkie.isBusy) {
            waitingSince = null;
            // A charge is in somebody's name, one of two (`Past.by`): known as well as the act is, and the other one after it fails.
            guess.by ??= Math.random() < skill.act ? world.past.by : [world.past.household, world.past.other.household].find((h) => h !== world.past.by) ?? world.past.by;
            world.reading.begin(guess.place, guess.act, guess.by);
            const wrong = world.reading.wrong;
            // Not started: dispatch hasn't been given who it was and what was done to them (`Reading.missing`). Back to looking.
            const missing = world.reading.isOn ? null : world.reading.missing(guess.place);
            fin.tries.push({ t: now, wrong: missing ? `missing ${missing}` : wrong, place: guess.place.name, thing: guess.thing === world.keepsakes.own ? "own" : "other", act: guess.act });
            if (missing) fin.readyAt = now + between(skill.again);
            else if (wrong) {
              // Dispatch no longer says which part it was (2026-12-08). They work it out as well as they work anything out, and
              // otherwise doubt one of the three at random.
              const parts = ["place", "thing", "act"];
              const doubted = Math.random() < skill.thing ? wrong : parts[Math.floor(Math.random() * 3)];
              if (doubted === "name") guess.by = world.past.by;
              else if (doubted === wrong) ruledOut[wrong].add(wrong === "place" ? guess.place : wrong === "thing" ? guess.thing : guess.act);
              if (doubted === "place") guess.place = guessPlace();
              else if (doubted === "thing") guess.thing = guessThing();
              else if (doubted !== "name") guess.act = guessAct();
              fin.readyAt = now + between(skill.again);
            }
          } else if (waitingSince === null) waitingSince = now;
          else if (now - waitingSince > 30 && guess.place !== world.past.place) {
            // Never offered here (a passage): not the room.
            ruledOut.place.add(guess.place);
            guess.place = guessPlace();
            waitingSince = null;
          }
        }
        // It has gone home as them: that's the visit.
        if (log.claim.taken !== null) return;
        log.claim.peak = Math.max(log.claim.peak, claim.level);
        if (world.walkie.saidUnsure > log.claim.unsure.length) log.claim.unsure.push(now);
        // Hearing themselves sign off, most say so to dispatch (still and calm, as a heart check asks); some only stand there.
        if (claim.isOpen && !claimSeen && !isDown) {
          claimSeen = true;
          if (Math.random() < Math.min(0.95, (style.catches ?? 0) + 0.4)) contestAt = now + between(style.react ?? [1, 3]) + 2;
        }
        if (!claim.isOpen) [claimSeen, contestAt] = [false, Infinity];
        if (claim.isOpen && now >= contestAt && !isDown) {
          const cw = world.walkie;
          if (cw.isOff) cw.switchPower();
          const at = cw.isBusy || cw.tape ? -1 : cw.available().findIndex((c) => /still inside/i.test(c.label));
          if (at >= 0) {
            if (!cw.isInHand) cw.toggle();
            cw.choices = cw.available();
            cw.choose(at);
            if (cw.isInHand) cw.putAway();
            log.claim.contested++;
            contestAt = now + 12;
            // Standing still for it.
            legs = [];
            stayUntil = Math.max(stayUntil, now + 12);
          } else contestAt = now + 1;
        }
        // The longest it thought they'd had nothing, and what it was at then: for when that and the notes disagree.
        // When it kept away after letting them be (`Rhythm.withdraw`): that quiet is meant, and isn't held to the longest.
        if (g.rhythm.isWithdrawn && !log.withdrawn) log.withdrawn = { from: now, to: null };
        if (!g.rhythm.isWithdrawn && log.withdrawn && log.withdrawn.to === null) log.withdrawn.to = now;
        const dry = now - g.rhythm.noticedAt(now);
        if (dry > (log.dry?.s ?? 0)) log.dry = { s: Math.round(dry), phase: g.rhythm.name, hidden: Boolean(player.hiding), quiet: Boolean(g.quiet), rest: g.isAtRest, search: Boolean(g.search), down: isDown };
        if (isDown) {
          // Gone under isn't a quiet stretch: it's the worst thing that happens to them.
          if (now - (log.noticed[log.noticed.length - 1] ?? 0) > 5) log.noticed.push(now);
          legs = [];
          room = player.room;
        } else if (player.hiding) {
          // Holding their breath with it near, and letting go before it's too much.
          const h = player.hiding;
          // Only with it in here and close, so there's breath left when it matters, and out once it has gone.
          const close = g.room === player.room && g.playerDistance < 3;
          // Let go with half the air left, so as not to gasp (strain tops out at 0.46, so it never said when).
          if (h.isIn && !h.isHolding && close) h.holdBreath();
          else if (h.isHolding && (h.air < 0.5 || !close)) h.letGo();
          if (now > hidUntil && !searching) {
            h.leave();
            room = player.room;
            stayUntil = now + 4;
          }
        } else if ((style.onSilence === "dark" || (style.onSilence === "away" && !legs.length)) && (hushed || searching)) {
          // Go dark and don't move: still, until it's over.
          light(true);
          player.sprinting = false;
          stayUntil = Math.max(stayUntil, now + 2);
        } else if (now < stayUntil) {
          light(true);
          player.sprinting = false;
          cam.rotation.y += dt * 0.6 * Math.sin(now * 0.7);
        } else {
          if (!legs.length) {
            plan();
            stayUntil = now + between(style.stay);
          }
          const to = legs[0];
          if (to) {
            light(false);
            player.sprinting = Boolean(style.running);
            const dx = to.x - cam.position.x;
            const dz = to.z - cam.position.z;
            const d = Math.hypot(dx, dz);
            const step = (hurrying ? Math.max(style.speed, 2.2) : style.speed) * dt;
            if (d < step || (to.pick && d < 0.9)) {
              legs.shift();
              if (to.pick && !player.holding && to.pick.isResting) player.take(to.pick), log.did.picked++;
              if (!legs.length) {
                stayUntil = now + between(style.stay);
                // In the motel a room is clear once it's been looked through (`MotelCase.unlooked`): most do, as they'd be asked,
                // a moment after stopping in it; the careless skip some.
                const { motelCase } = world;
                const here = player.room;
                if (motelCase) world.clock.after(between([1.5, 4]), () => {
                  for (const spot of motelCase.unlooked(here)) if (player.room === here && !player.hiding && Math.random() > (style.slips ?? 0)) motelCase.look(spot);
                });
                // Whatever's left lying about there, read as they'd read it, most of the time: the reading needs who and what (`Reading.missing`).
                world.clock.after(between([2, 5]), () => {
                  for (const find of world.finds.all) if (find.room === here && player.room === here && !player.hiding && !world.finds.found.includes(find) && Math.random() > (style.slips ?? 0) * 2) {
                    world.finds.read(find);
                    world.finds.putDown();
                  }
                });
                if (hurrying && (g.rhythm.isHushed || g.search)) hide();
                hurrying = false;
              }
            } else if (!player.collapse.isActive) {
              // Their legs gone (`collapse.ts`), they stay down until they're up again, as a player would; and the eyes are as
              // low as crouching has them, or getting up raised them from 1.6 to over 2. Over what they stand on: the garage's
              // pit is a metre and a half down, and 1.6 over the yard there read as lifted.
              cam.position.x += (dx / d) * step;
              cam.position.z += (dz / d) * step;
              cam.position.y = 1.6 + (player.standing ?? 0) - player.lowered;
              cam.rotation.y = Math.atan2(dx, dz) + 0.5 * Math.sin((now * Math.PI * 2) / 3);
            }
          }
        }
        // Dispatch: answering what they're asked, keeping still and calm to be heard (a heart check), and on the log, saying which
        // calls they never made. A player catches most of the ghost's but not all, and now and then disowns one of their own.
        const w = world.walkie;
        if (!isDown && style.radio) {
          if (w.watching) {
            if (!checking) log.did.checked++;
            checking = true;
            stayUntil = Math.max(stayUntil, now + 1);
          } else checking = false;
          if (w.isAsked && !w.isBusy && !answering) {
            answering = true;
            // A moment to think, as anyone would.
            world.clock.after(1.5 + Math.random() * 2, () => {
              answering = false;
              if (!w.isAsked || w.isBusy) return;
              const choices = w.answers();
              if (!choices.length) return;
              if (!w.isInHand) w.toggle();
              w.choices = choices;
              // Mostly what they noticed, sometimes "nothing". Asked what's in a motel room, what they saw there, unless careless.
              const seen = w.reporting ? ["shut", "broken", "staying", "kept"].indexOf(world.motelCase.states.get(player.room)) : -1;
              w.choose(seen >= 0 && Math.random() > (style.slips ?? 0) ? seen : Math.random() < 0.8 ? 0 : choices.length - 1);
              log.did.answered++;
            });
          }
          // Its call as it's made (`Walkie.checkLive`): the radio keys itself, and most who catch calls say so there and then,
          // standing still for dispatch to listen. Less often than off the tape: it has to be noticed, and it's the worst moment.
          if (now < world.deniableUntil && liveSeen !== world.deniableUntil) {
            liveSeen = world.deniableUntil;
            if (Math.random() < 0.75 * (style.catches ?? 0)) liveAt = now + between(style.react ?? [1, 3]) + 1.5;
          }
          if (now >= liveAt) {
            liveAt = Infinity;
            const at = w.isBusy || w.tape || w.isOff || player.hiding ? -1 : w.available().findIndex((c) => /wasn't me/i.test(c.label));
            if (at >= 0) {
              if (!w.isInHand) w.toggle();
              w.choices = w.available();
              w.choose(at);
              if (w.isInHand) w.putAway();
              log.did.live = (log.did.live ?? 0) + 1;
              legs = [];
              stayUntil = Math.max(stayUntil, now + 12);
              // Dispatch was still answering the call: said as soon as there's a gap, as anybody would, while it can be.
            } else if (now < world.deniableUntil) liveAt = now + 0.5;
          }
          const tape = w.tape;
          if (tape && tape.canObject && tape.lines[tape.index] && tape.judged !== tape.index) {
            tape.judged = tape.index;
            const line = tape.lines[tape.index];
            const isGhosts = Boolean(line.call);
            if (isGhosts && Math.random() < (style.catches ?? 0)) {
              world.clock.after(0.6 + Math.random(), () => tape.canObject && tape.object());
              log.did.caught++;
            } else if (isGhosts) log.did.missed++;
            else if (Math.random() < 0.04) world.clock.after(0.8, () => tape.canObject && tape.object());
          }
        }
        // Dispatch's voice sending them somewhere: often they go, true or not.
        if (!isDown && g.lure && g.lure !== lureSeen && !player.hiding) {
          lureSeen = g.lure;
          const to = g.lure.room;
          if (to && Math.random() < (style.obeys ?? 0)) {
            world.clock.after(between([2, 6]), () => {
              if (player.hiding || world.lost.isOn) return;
              legs = path(player.room, to);
              room = to;
              stayUntil = 0;
              log.did.obeyed++;
            });
          }
        }
        // Calling out loud into the house, as somebody does who thinks there's somebody there.
        if (!isDown && now >= callAt) {
          callAt = now + between([style.callsOut * 0.6, style.callsOut * 1.4]);
          if (!player.hiding && world.walkie.isFree) {
            world.calling.choose(Math.floor(Math.random() * 3));
            log.did.calledOut++;
          }
        }
        // Calling dispatch, as they would to ask for something: their log first, when there's something new on it.
        if (!isDown && now >= radioAt) {
          radioAt = now + between([style.radio * 0.6, style.radio * 1.4]);
          // Found the second time, it leaves their radio switched off (lostTime.ts): going to call, they find it so and switch
          // it on, and call next time. Left off for the rest of the visit, as it was until 2026-12-06, the ghost answered for
          // them all night and every such visit ended with it leaving as them, which was the bot's doing.
          if (w.isOff && !w.isSignedOff && !player.hiding) {
            w.switchPower();
            log.did.switchedOn = (log.did.switchedOn ?? 0) + 1;
            radioAt = now + between([4, 10]);
          } else if (!w.isBusy && !w.isSignedOff && !w.isOff && !w.tape) {
            const choices = w.available();
            if (choices.length) {
              if (!w.isInHand) w.toggle();
              w.choices = choices;
              const logAt = world.log.hasNew && !world.log.isClosed ? choices.findIndex((c) => /log/i.test(c.label)) : -1;
              if (logAt >= 0) log.did.logs++;
              w.choose(logAt >= 0 && Math.random() < 0.7 ? logAt : Math.floor(Math.random() * choices.length));
              log.did.radio++;
              if (w.isInHand) w.putAway();
            }
          }
        }
        // Something picked up and thrown, to see.
        if (style.throws && !isDown && !player.hiding && now >= throwAt) {
          throwAt = now + 45 + Math.random() * 45;
          const item = world.items.find((i) => i.room === player.room && i.isResting && Math.hypot(i.mesh.position.x - cam.position.x, i.mesh.position.z - cam.position.z) < 4);
          if (item && !player.holding) {
            player.take(item);
            player.throwHeld();
            log.did.threw++;
          }
        }
        if (world.fuses?.out.length && !isDown) {
          fuseOutAt ??= now;
          if (now - fuseOutAt > 40) {
            [...world.player.byMesh.values()].find((i) => i.mesh.name === "fuse-board")?.interact();
            log.did.mended = (log.did.mended ?? 0) + 1;
            fuseOutAt = null;
          }
        } else fuseOutAt = null;
        // Undoing what it did near them, now and then, as a player shutting what came open.
        if (style.undoes && !isDown && now >= nextUndo) {
          nextUndo = now + 1;
          for (const d of g.answers.doings ?? []) {
            const thing = d.thing.kind === "door" ? d.thing.door : d.thing.kind === "lamp" ? world.switches.find((s) => s.room === d.thing.room) : d.thing.window;
            const at = d.thing.kind === "door" ? thing.center : d.thing.kind === "lamp" ? d.thing.room.light.position : thing.center;
            if (!thing || Math.hypot(at.x - cam.position.x, at.z - cam.position.z) > 6 || Math.random() > 0.15) continue;
            thing.interact();
            world.player.markUsed(thing);
            world.habits.used(thing);
            log.undone++;
            log.firstUndone ??= world.clock.time;
            break;
          }
        }
        dt = await advance(dt);
      }
    };
  }, { style, before, finish: finishing, watch: !!watch });
  // Nothing drawn while it runs (`--draw` to keep it): a pacing visit is script, and six windows drawing the house fought over the
  // graphics card for nothing. Simulated in two-minute pieces, which is all the page is asked for.
  // Watched, a frame every 10 s and what's been noticed so far, to judge from beside the video.
  const name = `${bot}-${haunting}-${site}`;
  let frames = 0;
  const framing = watch
    ? setInterval(() => {
        page.screenshot({ path: `${watch}/${name}-${String(frames++).padStart(4, "0")}.jpg`, type: "jpeg", quality: 75 }).catch(() => {});
      }, 10000)
    : null;
  for (let done = 0; done < length; done += 120) {
    await page.evaluate((s) => window.goRound(s), Math.min(120, length - done));
    if (finishing && (await page.evaluate(() => window.pacing.finish?.done !== null && window.pacing.finish?.done !== undefined))) break;
    if (await page.evaluate(() => window.pacing.over !== undefined)) break;
  }
  if (framing) {
    clearInterval(framing);
    const seen = await page.evaluate(() => ({ entered: window.world.player.enteredAt, notes: window.world.notebook.entries.map((e) => ({ t: Math.round(e.time), kind: e.kind, room: e.room, text: e.text })), acts: window.pacing.acts }));
    writeFileSync(`${watch}/${name}.json`, JSON.stringify(seen, null, 1));
  }
  await game.problems();
  const log = await page.evaluate(() => ({ ...window.pacing, entered: window.world.player.enteredAt ?? window.pacing.entered, trace: [...window.ghost.threads.trace], holdLevel: window.world.hold.level, found: window.world.taken.found, ended: window.world.clock.time, sense: window.ghost.sense, complete: window.world.hold.isComplete, fixation: { steps: window.ghost.fixation.step, item: window.ghost.fixation.item?.mesh.name ?? null } }));
  const rel = (t) => t - log.entered;
  const noticed = log.noticed.map(rel).filter((t) => t >= 0).sort((a, b) => a - b);
  let longestQuiet = 0;
  // The same without the time it kept away after letting them be.
  let longestBesides = 0;
  const away = log.withdrawn ? [rel(log.withdrawn.from), rel(log.withdrawn.to ?? log.ended)] : null;
  for (let i = 0, last = 60; i <= noticed.length; i++) {
    // To when it stopped, from going in: the clock was running before they were through the door.
    const t = i < noticed.length ? noticed[i] : rel(log.ended);
    if (t < 60) continue;
    longestQuiet = Math.max(longestQuiet, t - last);
    const overlap = away ? Math.max(0, Math.min(t, away[1]) - Math.max(last, away[0])) : 0;
    longestBesides = Math.max(longestBesides, t - last - overlap);
    last = t;
  }
  const result = {
    bot,
    haunting,
    caseNumber,
    play: playOf(bot, caseNumber),
    // To when they were out, if that was before the run was.
    length: log.over === undefined ? length : Math.min(length, rel(log.over)),
    over: log.over === undefined ? null : rel(log.over),
    firstNoticed: noticed[0] ?? null,
    longestQuiet,
    longestBesides,
    withdrawn: away && away.map((t) => Math.round(t)),
    // Every time something was noticed, and how many of each kind of note: for how bunched and how alike it was.
    noticed: noticed.map((t) => Math.round(t)),
    kinds: log.kinds,
    timeline: log.timeline.map(([t, kind]) => `${Math.round(rel(t))} ${kind}`),
    firstSearch: log.searches.length ? rel(log.searches[0]) : null,
    searches: log.searches.length,
    caused: log.caused,
    silences: log.silences,
    falseSilences: log.silences - log.searches.length,
    stages: Object.fromEntries(log.stages.map((s) => [s.stage, rel(s.t)])),
    found: log.found,
    lost: log.lost,
    claim: { ...log.claim, peak: +log.claim.peak.toFixed(2), unsure: log.claim.unsure.map(rel), began: log.claim.began.map((b) => ({ ...b, t: rel(b.t) })), beaten: log.claim.beaten.map(rel), taken: log.claim.taken === null ? null : rel(log.claim.taken) },
    takings: log.takings.map((t) => ({ ...t, at: rel(t.at) })),
    sightings: log.sightings,
    acts: Object.fromEntries([...new Set(log.acts.map((a) => a.name))].map((n) => [n, log.acts.filter((a) => a.name === n).length])),
    did: log.did,
    finds: log.finds,
    errors: game.errors,
    nudges: log.nudges,
    sense: log.sense,
    hold: log.hold,
    complete: log.complete,
    dry: log.dry,
    // Once it has noticed them, how much of what it does while something builds is along a thread that goes somewhere (its steps
    // included). Lulls are its own time, mostly what's found later, and not counted.
    directed: (() => {
      const after = log.acts.filter((a) => a.stage >= 1 && a.phase !== "lull" && a.phase !== "hush");
      return after.length ? after.filter((a) => DIRECTED.includes(a.thread)).length / after.length : null;
    })(),
    firstUndone: log.firstUndone === null ? null : rel(log.firstUndone),
    firstUndoAnswer: (() => {
      const t = log.undoAnswers.find((t) => log.firstUndone !== null && t >= log.firstUndone);
      return t === undefined ? null : rel(t);
    })(),
    undoAnswers: log.undoAnswers.length,
    fixation: log.fixation,
    calls: log.calls ?? [],
    firstCaught: log.firstCaught ?? null,
    untold: log.untold ?? {},
    finish: log.finish ? { stuck: log.finish.done === null ? { ...log.finish.stuck, over: log.finish.over } : undefined, outside: log.entered, told: log.finish.told === null ? null : rel(log.finish.told), done: log.finish.done === null ? null : rel(log.finish.done), heard: log.finish.heard, tries: log.finish.tries.map((t) => ({ ...t, t: rel(t.t) })) } : null,
  };
  if (!quiet) report(log, rel, bot, haunting, length);
  if (game.errors.length) console.log(`  console: ${game.errors.slice(0, 3).join("\n")}`);
  await game.close();
  return result;
}

function report(log, rel, bot, haunting, length) {
  const minutes = Math.ceil(length / 60);
  const own = log.acts.filter((a) => a.name !== "thread");
  const first = own[0] ? rel(own[0].t).toFixed(0) : "none";
  const perMinute = Array.from({ length: minutes }, (_, m) => own.filter((a) => rel(a.t) >= m * 60 && rel(a.t) < (m + 1) * 60).length);
  const gaps = own.slice(1).map((a, i) => a.t - own[i].t);
  const bins = { "<6s": gaps.filter((g) => g < 6).length, "6-15": gaps.filter((g) => g >= 6 && g < 15).length, "15-30": gaps.filter((g) => g >= 15 && g < 30).length, "30+": gaps.filter((g) => g >= 30).length };
  const count = (list, key) => list.reduce((o, a) => ((o[a[key] ?? "none"] = (o[a[key] ?? "none"] ?? 0) + 1), o), {});
  console.log(`\n${haunting}, ${bot}: ${minutes} min${before ? ", as before" : ""}`);
  console.log(`  first act ${first}s in (${own[0]?.name ?? "-"}), stages at ${log.stages.map((s) => `${s.stage}:${rel(s.t).toFixed(0)}s`).join(" ") || "none"}`);
  const notesPerMinute = Array.from({ length: minutes }, (_, m) => log.notes.filter((t) => rel(t) >= m * 60 && rel(t) < (m + 1) * 60).length);
  const noteGaps = log.notes.slice(1).map((t, i) => t - log.notes[i]);
  console.log(`  hold ${(log.holdLevel ?? 0).toFixed(2)} from ${Object.entries(log.hold ?? {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ")}`);
  console.log(`  acts a minute  ${perMinute.join(" ")}`);
  console.log(`  notes a minute ${notesPerMinute.join(" ")}   (${log.notes.length}; first ${log.notes[0] ? rel(log.notes[0]).toFixed(0) : "-"}s; gaps <8s ${noteGaps.filter((g) => g < 8).length}, 8-30 ${noteGaps.filter((g) => g >= 8 && g < 30).length}, 30+ ${noteGaps.filter((g) => g >= 30).length})`);
  console.log(`  gaps           ${JSON.stringify(bins)}`);
  console.log(`  threads        ${log.threads.map((t) => `${t.kind ?? "-"}@${rel(t.t).toFixed(0)}`).join(" ")}`);
  console.log(`  acts on thread ${JSON.stringify(count(own, "thread"))}`);
  console.log(`  answers ${own.filter((a) => a.name === "answer").length} (undone by bot ${log.undone}), both ${own.filter((a) => a.name === "both").length}, thread steps ${log.acts.length - own.length}`);
  console.log(`  thread trace   ${(log.trace ?? []).join(" | ")}`);
  console.log(`  last acts      ${own.slice(-12).map((a) => a.name).join(", ")}`);
}

/** What kind of run this is, by its options. */
function kind() {
  return [quick ? "quick" : matrix ? "matrix" : "single", bots.join("+"), hauntings.join("+"), `s${seeds}`, `m${minutes}`, `p${playBase}`, firstCase, ...(site !== "house" ? [site] : []), ...(visitNumber > 1 ? [`v${visitNumber}`] : []), ...(finishing ? [`f${finishing}`] : []), ...(watch ? ["watch"] : [])].join("-");
}

/** Held to the run kept for the same options. True if it's worse by more than chance between seeds would make it. */
function compare() {
  if (args.includes("--fresh") || before || finishing || replay) return false;
  const file = `out/pacing/kept-${kind()}.json`;
  const key = (r) => `${r.bot} ${r.haunting} ${r.caseNumber}`;
  const summary = Object.fromEntries(results.map((r) => [key(r), { warns: TARGETS.filter((t) => (!t.who || t.who(r.bot)) && !t.check(r)).map((t) => t.name), first: r.firstNoticed, quiet: Math.round(r.longestQuiet), search: r.firstSearch && Math.round(r.firstSearch), found: r.found, stages: r.stages }]));
  if (args.includes("--baseline") || !existsSync(file)) {
    writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), summary }, null, 1));
    console.log(`\nKept as what later runs of this kind are held to: ${file}`);
    return false;
  }
  const kept = JSON.parse(readFileSync(file, "utf8"));
  const count = (sum) => Object.values(sum).reduce((n, r) => n + r.warns.length, 0);
  const [now, was] = [count(summary), count(kept.summary)];
  const keys = new Set([...Object.keys(summary), ...Object.keys(kept.summary)]);
  const same = [...keys].every((k) => JSON.stringify(summary[k]) === JSON.stringify(kept.summary[k]));
  if (same) {
    console.log(`\nThe same runs as the kept ones (${kept.at.slice(0, 16)}): nothing changed in how a visit goes.`);
    return false;
  }
  // Between one seed and another a run gains or loses a WARN or two by chance; past that, something changed.
  const margin = Math.max(2, Math.ceil(was * 0.25));
  console.log(`\nAgainst the kept runs (${kept.at.slice(0, 16)}): ${now} WARNs, kept ${was}, at most ${was + margin}.`);
  const byTarget = (sum) => Object.values(sum).flatMap((r) => r.warns).reduce((o, n) => ((o[n] = (o[n] ?? 0) + 1), o), {});
  const [a, b] = [byTarget(summary), byTarget(kept.summary)];
  for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) if ((a[name] ?? 0) !== (b[name] ?? 0)) console.log(`  ${name}: ${b[name] ?? 0} -> ${a[name] ?? 0}`);
  if (now > was + margin) {
    console.log(`Worse than the kept runs by more than chance. If the change meant it, keep these: the same command with --baseline.`);
    return true;
  }
  return false;
}
