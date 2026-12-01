// How a visit is paced: when the ghost first does anything, how much it does each minute, how bunched it comes (episodes),
// which threads builds follow, and how often it answers what was undone. One visit per haunting, simulated fast, the hold
// left to grow by itself. Needs the dev server.
//
//   npm run pacing                      12 minutes each, all four hauntings
//   npm run pacing -- --minutes 8 --haunting spiteful --case 777
//   npm run pacing -- --still           a player who mostly stands about, to compare
//   npm run pacing -- --before          with the pacing, threads and answers of 2026-11-29 switched off at runtime, as it was
//
// The camera goes room to room along straight lines, stops in each for a while looking about, and now and then undoes
// what the ghost did to doors and lamps near it, as a player shutting what opened would. No collisions, so it's about how
// often and in what order, never how it looks or sounds.
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const minutes = Number(arg("minutes", 12));
const caseNumber = Number(arg("case", 12345));
const still = args.includes("--still");
const before = args.includes("--before");
const hauntings = arg("haunting", null) ? [arg("haunting")] : ["grieving", "unaware", "unfinished", "spiteful"];

for (const haunting of hauntings) {
  const game = await open({ caseNumber, query: `haunting=${haunting}&weather=clear`, headless: false, lights: "keep", calm: false });
  const { page } = game;
  await page.evaluate(({ still, before }) => {
    const { world, ghost: g } = window;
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
    const begin = g.threads.begin.bind(g.threads);
    g.threads.begin = () => {
      begin();
      log.threads.push({ t: world.clock.time, kind: g.threads.kind, stage: world.hold.stage });
    };
    const add = world.notebook.addOnceOver.bind(world.notebook);
    world.notebook.addOnceOver = (...a) => {
      log.notes.push(world.clock.time);
      return add(...a);
    };
    const rooms = world.rooms;
    const links = world.house.links.filter((l) => l.rooms.every((r) => rooms.includes(r)));
    const middle = (r) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 });
    let room = world.player.room;
    let stayUntil = 0;
    let lastStage = 0;
    const legs = [];
    const plan = () => {
      const out = links.filter((l) => l.rooms.includes(room));
      const link = out[Math.floor(Math.random() * out.length)];
      const next = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
      legs.push({ x: link.point.x, z: link.point.z }, middle(next));
      room = next;
    };
    const cam = world.player.camera;
    let nextUndo = 0;
    window.goRound = (seconds) => {
      const dt = 0.05;
      for (let t = 0; t < seconds; t += dt) {
        const now = world.clock.time;
        if (world.hold.stage > lastStage) log.stages.push({ t: now, stage: (lastStage = world.hold.stage) });
        if (now < stayUntil) {
          cam.rotation.y += dt * 0.6 * Math.sin(now * 0.7);
        } else {
          if (!legs.length) {
            plan();
            stayUntil = now + (still ? 20 + Math.random() * 40 : 4 + Math.random() * 14);
          }
          const to = legs[0];
          const dx = to.x - cam.position.x;
          const dz = to.z - cam.position.z;
          const d = Math.hypot(dx, dz);
          if (d < 1.4 * dt) {
            legs.shift();
            if (!legs.length) stayUntil = now + (still ? 20 + Math.random() * 40 : 4 + Math.random() * 14);
          } else {
            cam.position.x += (dx / d) * 1.4 * dt;
            cam.position.z += (dz / d) * 1.4 * dt;
            cam.position.y = 1.6;
            cam.rotation.y = Math.atan2(dx, dz) + 0.5 * Math.sin((now * Math.PI * 2) / 3);
          }
        }
        // Undoing what it did near them, now and then, as a player shutting what came open.
        if (now >= nextUndo) {
          nextUndo = now + 1;
          for (const d of g.answers.doings ?? []) {
            const thing = d.thing.kind === "door" ? d.thing.door : d.thing.kind === "lamp" ? world.switches.find((s) => s.room === d.thing.room) : d.thing.window;
            const at = d.thing.kind === "door" ? thing.center : d.thing.kind === "lamp" ? d.thing.room.light.position : thing.center;
            if (!thing || Math.hypot(at.x - cam.position.x, at.z - cam.position.z) > 6 || Math.random() > 0.15) continue;
            thing.interact();
            world.player.markUsed(thing);
            world.habits.used(thing);
            log.undone++;
            break;
          }
        }
        window.simulate(dt);
      }
    };
  }, { still, before });
  for (let done = 0; done < minutes * 60; done += 30) {
    await page.evaluate(() => window.goRound(30));
    await page.waitForTimeout(50);
  }
  const log = await page.evaluate(() => ({ ...window.pacing, entered: window.world.player.enteredAt ?? window.pacing.entered, trace: [...window.ghost.threads.trace], holdLevel: window.world.hold.level }));
  const own = log.acts.filter((a) => a.name !== "thread");
  const rel = (t) => t - log.entered;
  const first = own[0] ? rel(own[0].t).toFixed(0) : "none";
  const perMinute = Array.from({ length: minutes }, (_, m) => own.filter((a) => rel(a.t) >= m * 60 && rel(a.t) < (m + 1) * 60).length);
  const gaps = own.slice(1).map((a, i) => a.t - own[i].t);
  const bins = { "<6s": gaps.filter((g) => g < 6).length, "6-15": gaps.filter((g) => g >= 6 && g < 15).length, "15-30": gaps.filter((g) => g >= 15 && g < 30).length, "30+": gaps.filter((g) => g >= 30).length };
  const count = (list, key) => list.reduce((o, a) => ((o[a[key] ?? "none"] = (o[a[key] ?? "none"] ?? 0) + 1), o), {});
  console.log(`\n${haunting}: ${minutes} min${still ? ", standing about" : ""}${before ? ", as before" : ""}`);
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
  if (game.errors.length) console.log(`  console: ${game.errors.slice(0, 3).join("\n")}`);
  await game.close();
}
