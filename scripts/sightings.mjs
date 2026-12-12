// The sighting stage: puts on any way the ghost shows itself, on demand, in the real game, and records it. For judging how a
// sighting looks and how well it can be seen, without waiting for the ghost to choose it. Needs the dev server.
//
//   npm run sightings                         every sighting, once each, stage 2, lamps off, flashlight on
//   npm run sightings -- peek dash guise:gown  only these (a kind after a colon picks a variant: guise:coat, lintel:side, ...)
//   npm run sightings -- --stage 0 --lit       a hold stage, with the lamps on
//   npm run sightings -- --dark                flashlight off as well
//   npm run sightings -- --look at             turn to look straight at it once it's there ("at"), never ("none"), or after a
//                                              moment as a player would (the default, "after")
//   npm run sightings -- --secs 5 --video      longer, and a .webm of the whole run for a person to watch
//   npm run sightings -- --case 777 --query "rooms=9&weather=fog"
//   npm run sightings -- --repeat 3            each one three times, from different places
//   npm run sightings -- --set "figure.presence = 0.003"   a variant, set live in the page first
//   npm run sightings -- --seed 4              where it's put on is chosen the same way each run, to compare variants
//
// For each it writes, in out/sightings (or --out): <name>.png, a contact sheet of the frames with the time, a box round where
// the figure is and how visible it is; and summary.json. Read the sheet with an image viewer (or the Read tool).
//
// How visible: before it appears, the frame is kept as a clean plate. Each frame after, `seen` is how much the picture changed
// where the figure is (mean change in luminance, 0..1, in its box on screen), `spot` the brightest point it added there (its
// eyes in the dark, which the mean never shows), and `area` the share of the screen it covers. Notes written, stings and jolts
// are printed under each, so a sighting that happened but didn't count shows as one.
// Around 0.01 is hard to make out at all on a dark screen, 0.03 is plain to anyone looking, 0.1 is unmistakable. Lights that
// fail as it's looked at change the whole picture too, which `frame` (the change over the whole screen) shows.
//
// The ghost is kept from doing anything else meanwhile, and `world.noAttacks` is on. What it's planned on is searched for: the
// player is put at random places until the sighting's own rules allow it there, so each run is from a different place unless
// --case and the same order are kept.
import { mkdirSync, writeFileSync } from "node:fs";
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const valued = new Set(["stage", "look", "secs", "case", "query", "out", "repeat", "port", "fps", "set", "seed"]);
const names = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && valued.has(args[i - 1].slice(2))));

export const SIGHTINGS = ["peek", "cross", "dash", "dash:ahead", "dash:hall", "lintel:above", "lintel:side", "hang:sway", "hang:drop", "pane", "lurk", "guise:coat", "guise:gown", "guise:covered", "guise:form", "guise:chair", "loom", "present", "waits:entry", "waits:door", "afar", "gap", "end", "routine", "appear", "doorway", "shadow", "corner", "flit", "beamshadow", "cast", "trail", "seeming", "caught", "caught:low", "caught:under", "den:bed", "den:curtain"];

const out = arg("out", "out/sightings");
const secs = Number(arg("secs", 4));
const fps = Number(arg("fps", 6));
const look = arg("look", "after");
const repeat = Number(arg("repeat", 1));
const options = { stage: Number(arg("stage", 2)), lit: flag("lit"), torch: !flag("dark"), seed: arg("seed", null) };
mkdirSync(out, { recursive: true });

const game = await open({ port: Number(arg("port", 5173)), caseNumber: Number(arg("case", 12345)), query: arg("query", "rooms=12&weather=clear"), video: flag("video") ? out : null });
const { page } = game;
await page.evaluate(() => window.walkie.skipIntro?.());
// --set "figure.presence = 0.003": a live change to try a variant without reloading.
if (arg("set", null)) await page.evaluate(arg("set", null));
const summary = [];

for (const name of names.length ? names : SIGHTINGS) {
  for (let round = 0; round < repeat; round++) {
    const label = repeat > 1 ? `${name.replace(":", "-")}-${round + 1}` : name.replace(":", "-");
    const staged = await page.evaluate(stage, { name, ...options, seed: options.seed === null ? null : Number(options.seed) * 1000 + SIGHTINGS.indexOf(name) * 10 + round });
    if (!staged.ok) {
      console.log(`--    ${name}: couldn't be set up (${staged.why})`);
      summary.push({ name, ok: false, why: staged.why });
      continue;
    }
    // A frame without it, from where they stand, to tell what it changes.
    await page.evaluate(() => window.sightingStage.plate());
    if (!(await page.evaluate(() => window.sightingStage.go()))) {
      console.log(`--    ${name}: planned, but wouldn't show`);
      summary.push({ name, ok: false, why: "wouldn't show" });
      continue;
    }
    const frames = [];
    const started = Date.now();
    let looked = look === "at";
    if (looked) await page.evaluate(() => window.sightingStage.lookAt());
    while (Date.now() - started < secs * 1000) {
      const t = (Date.now() - started) / 1000;
      if (!looked && look === "after" && t > Math.min(1.5, secs / 3)) {
        looked = true;
        await page.evaluate(() => window.sightingStage.lookAt());
      }
      const m = await page.evaluate(() => window.sightingStage.measure());
      const jpeg = await page.screenshot({ type: "jpeg", quality: 72 });
      frames.push({ t: +t.toFixed(2), ...m, jpeg: jpeg.toString("base64") });
      await page.waitForTimeout(Math.max(0, 1000 / fps - 60));
    }
    await page.evaluate(() => window.sightingStage.end());
    // What it wrote down may come a few seconds after: anything said before the stage ends.
    frames.at(-1)?.said?.push(...(await page.evaluate(() => window.__sightingLog.splice(0))));
    const said = frames.flatMap((f) => f.said ?? []);
    const peak = frames.reduce((a, f) => Math.max(a, f.seen ?? 0), 0);
    const spot = frames.reduce((a, f) => Math.max(a, f.spot ?? 0), 0);
    const showing = frames.filter((f) => f.box).length;
    const plain = frames.reduce((a, f) => Math.max(a, f.plain ?? 0), 0);
    await sheet(`${out}/${label}.png`, `${name}  ${staged.detail}`, frames);
    console.log(`ok    ${name.padEnd(14)} peak seen ${peak.toFixed(3)}, spot ${spot.toFixed(3)}, plain ${plain.toFixed(3)}, there in ${showing}/${frames.length} frames  ${staged.detail}${said.length ? `\n        ${said.join(" | ")}` : ""}`);
    summary.push({ name, ok: true, detail: staged.detail, peak: +peak.toFixed(4), spot: +spot.toFixed(4), said, frames: frames.map(({ jpeg, ...f }) => f) });
  }
}
writeFileSync(`${out}/summary.json`, JSON.stringify(summary, null, 1));
if (game.errors.length) console.log("console errors:", [...new Set(game.errors)].slice(0, 5));
await game.close();
console.log(`\nSheets in ${out}/`);

/** Lays the frames out on one picture, with the time, the box and how visible it was in each. */
async function sheet(path, title, frames) {
  const cols = 4;
  const picked = frames.length > 16 ? frames.filter((_, i) => i % Math.ceil(frames.length / 16) === 0) : frames;
  const sheetPage = await page.context().newPage();
  const png = await sheetPage.evaluate(
    async ({ picked, cols, title }) => {
      const [w, h] = [400, 225];
      const rows = Math.ceil(picked.length / cols);
      const canvas = Object.assign(document.createElement("canvas"), { width: cols * w, height: rows * h + 28 });
      const c = canvas.getContext("2d");
      c.fillStyle = "#111";
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = "#ddd";
      c.font = "16px sans-serif";
      c.fillText(title, 8, 20);
      for (const [i, f] of picked.entries()) {
        const img = new Image();
        img.src = `data:image/jpeg;base64,${f.jpeg}`;
        await img.decode();
        const [x, y] = [(i % cols) * w, 28 + Math.floor(i / cols) * h];
        c.drawImage(img, x, y, w, h);
        if (f.box) {
          // Close up, as it is and three times as bright, to judge its shape whatever the light: bottom right of the frame.
          const [bx, by, bw, bh] = [f.box[0], f.box[1], f.box[2] - f.box[0], f.box[3] - f.box[1]];
          const size = Math.max(bh * 1.25, bw * 1.6, 0.12);
          const [cx, cy] = [bx + bw / 2, by + bh / 2];
          const [sx, sy, sw, sh] = [(cx - (size * 0.75 * h) / w / 2) * img.width, (cy - size / 2) * img.height, ((size * 0.75 * h) / w) * img.width, size * img.height];
          const [iw, ih] = [96, 128];
          for (const [n, gain] of [[0, 1], [1, 3]]) {
            const [ix, iy] = [x + w - (2 - n) * (iw + 2), y + h - ih - 2];
            c.filter = gain === 1 ? "none" : `brightness(${gain})`;
            c.drawImage(img, sx, sy, sw, sh, ix, iy, iw, ih);
            c.filter = "none";
            c.strokeStyle = "#555";
            c.strokeRect(ix, iy, iw, ih);
          }
          c.strokeStyle = "rgba(255,60,60,0.8)";
          c.strokeRect(x + f.box[0] * w, y + f.box[1] * h, (f.box[2] - f.box[0]) * w, (f.box[3] - f.box[1]) * h);
        }
        c.fillStyle = "rgba(0,0,0,0.6)";
        c.fillRect(x, y, w, 18);
        c.fillStyle = "#fff";
        c.font = "12px monospace";
        c.fillText(`${f.t.toFixed(1)}s  seen ${f.seen == null ? "-" : f.seen.toFixed(3)}  spot ${f.spot == null ? "-" : f.spot.toFixed(2)}  plain ${f.plain == null ? "-" : f.plain.toFixed(3)}  frame ${f.frame.toFixed(3)}${f.looking ? "  looking" : ""}`, x + 4, y + 13);
      }
      return canvas.toDataURL("image/png").split(",")[1];
    },
    { picked, cols, title },
  );
  writeFileSync(path, Buffer.from(png, "base64"));
  await sheetPage.close();
}

/** Runs in the page: sets the sighting up, and leaves `window.sightingStage` to start, measure and end it. */
async function stage({ name, stage, lit, torch, seed }) {
  const [kind, variant] = name.split(":");
  const { world, ghost: g, scene, figure } = window;
  const { player, rooms, clock } = world;
  const cam = player.camera;
  const { Vector3, Matrix } = await import("/src/babylon.ts");
  const { Seeming } = await import("/src/guise.ts");

  // Nothing else from it meanwhile.
  const still = () => {
    g.halt();
    g.glimpse?.stop?.();
    g.glimpse = null;
    g.manifested = false;
    g.pending = null;
    g.search = null;
    g.intent = null;
    g.figure.hide();
    if (g.shade.isShowing) g.shade.hide();
    if (g.cast.isShowing) g.cast.hide();
    if (g.trail.isShowing) g.trail.hide();
    g.nextDecision = g.nextChance = g.nextMistake = g.nextMishear = clock.time + 1e6;
    g.perceived = null;
    g.lastShown = -Infinity;
    g.readyAt.clear();
  };
  // Stood up and out again after caught:low or caught:under.
  if (player.hiding) {
    player.hiding.stop();
    player.hiding = null;
  }
  if (player.isCrouched) {
    player.isCrouched = false;
    for (let i = 0; i < 30; i++) window.simulate(0.05);
  }
  // The house's bedroom's, or in the motel any unit's.
  const beds = world.hides.filter((h) => h.kind === "bed");
  const underBed = beds.find((h) => h.room.name === "bedroom") ?? beds[0];
  if (kind === "caught" && variant === "under" && !underBed) throw new Error("caught:under needs a bed to hide under, and there's none here");
  still();
  world.hold.keepAt(stage);
  world.noAttacks = kind !== "caught";
  for (const r of rooms) if (r.lit !== lit) r.setLit(lit);
  player.flashlightOn = torch && kind !== "loom";
  // The flashlight's light follows the switch over a while.
  for (let i = 0; i < 20; i++) window.simulate(0.05);
  if (!player.flashlightOn) player.flashlight.intensity = 0;
  g.agitation = 0.5;

  const neighbours = (room) => rooms.filter((r) => r === room || world.house.links.some((l) => l.rooms.includes(r) && l.rooms.includes(room)));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const place = (at, yaw) => {
    // Left down on the floor by something earlier in the run, they're got up; the eyes start where they are and rise with
    // the getting up, as the game has them (at standing height at once, they were 1.2 m over a body still on the floor).
    player.collapse.drop();
    cam.position.set(at.x, 1.6 - player.lowered, at.z);
    cam.rotation.set(0.05, yaw, 0);
    cam.cameraRotation?.set(0, 0);
    scene.render();
  };

  // Each: what it needs, and how to plan and show it. `plan` returns something true when it can be seen from here.
  const doors = world.doors.filter((d) => d.rooms.every((r) => r.name !== "outside"));
  let door = null;
  let denSpot = null;
  /** How fast dash:ahead was planned for them turning, kept since what's simulated meanwhile settles `player.turning`. */
  let aheadRate = 0;
  const ways = {
    peek: { plan: () => g.planPeek(), show: () => g.peek() },
    cross: { plan: () => { const p = g.planCrossing(); return p && player.canSee(p.middle) && p; }, show: () => g.cross() },
    // dash:ahead, while they turn, at a doorway not yet in view; dash:hall, out of one doorway off their passage into another.
    dash: {
      player: variant === "hall" ? () => {
        const room = pick(rooms.filter((r) => ["hallway", "back hall", "passage", "reception", "corridor"].includes(r.name)));
        return room && { at: room.randomPoint(), yaw: Math.random() * Math.PI * 2 };
      } : undefined,
      before: variant === "ahead" ? () => (aheadRate = player.turning = (Math.random() < 0.5 ? -1 : 1) * 2.5) : undefined,
      plan: () => {
        const p = g.planDash();
        if (!p || (variant === "hall") !== Boolean(p.via)) return null;
        return (variant === "ahead" ? !player.canSee(p.middle) : player.canSee(p.middle)) && p;
      },
      show: () => {
        g.dash();
        // Ahead: it's timed for them turning, so they turn as it goes, at the rate it was planned for, for as long as it lasts.
        if (variant !== "ahead") return;
        const rate = aheadRate;
        let left = 0.8;
        const turn = scene.onBeforeAnimationsObservable.add(() => {
          const dt = scene.getEngine().getDeltaTime() / 1000;
          cam.rotation.y += rate * Math.min(dt, left);
          left -= dt;
          if (left <= 0) scene.onBeforeAnimationsObservable.remove(turn);
        });
      },
    },
    lintel: { plan: () => { const p = g.planLintel(); return p && (!variant || (variant === "side") === (p.way === "side")) && p; }, show: () => g.lintel() },
    hang: { plan: () => { const p = g.planHang(); return p && (!variant || (variant === "drop") === g.hangFaced(p)) && p; }, show: () => g.hang() },
    pane: { plan: () => g.planPane(), show: () => g.pane() },
    lurk: { plan: () => g.planLurk(), show: () => g.lurk() },
    // Only where it can be seen from: the planner also takes it out of sight, for them to come on.
    guise: { plan: () => { const p = g.planGuise(); return p && (!variant || p.thing.likeness.kind === variant) && player.hasLineOfSight(p.thing.front) && p; }, show: () => g.guise() },
    loom: { plan: () => g.planLoom(), show: () => g.loom() },
    afar: { plan: () => g.planAfar(), show: () => g.standAfar() },
    gap: { plan: () => g.planGap(), show: () => g.standInGap() },
    end: { before: () => player.flicker.start(6, 0.4), plan: () => g.planFarEnd(), show: () => g.farEnd() },
    routine: {
      // From a few steps into a room next door, looking through the doorway toward where it goes.
      player: () => {
        g.planRoutine();
        const place = g.routinePlace;
        if (!place) return null;
        const link = pick(world.house.links.filter((l) => l.rooms.includes(place.room)));
        const other = link.rooms[0] === place.room ? link.rooms[1] : link.rooms[0];
        // On the line from its place out through the doorway, so the doorway frames it.
        const out = link.point.subtract(place.at).multiplyByFloats(1, 0, 1).normalize();
        const at = link.point.add(out.scale(1.2 + Math.random() * 2.5)).multiplyByFloats(1, 0, 1);
        return other.contains(at) ? { at, yaw: Math.atan2(place.at.x - at.x, place.at.z - at.z) } : null;
      },
      ghost: () => g.routinePlace.room.randomPoint(),
      plan: () => g.planRoutine(), show: () => g.routine(), why: () => {
        const p = g.routinePlace;
        if (p === null) return "no room in the house has anywhere for a routine";
        if (g.hasTurned) return "it has turned already";
        const seen = p.at.add(new Vector3(0, 1.5, 0));
        return `its place is by the ${p.window ? "window" : "wall"} in the ${p.room.name}; last from the ${player.room.name}, ${Math.hypot(p.at.x - player.position.x, p.at.z - player.position.z).toFixed(1)} m, ${player.hasLineOfSight(seen) ? "in sight" : "out of sight"}, it in the ${g.room.name}`;
      } },
    appear: { plan: () => g.planAppearance(), show: () => g.appear() },
    present: { plan: () => g.planPresent(), show: () => g.present() },
    // A step back from a doorway and looking at it, as they'd come up to open the door or walk in.
    waits: {
      player: () => {
        const link = pick(world.house.links.filter((l) => l.rooms.every((r) => r.name !== "outside")));
        const room = pick(link.rooms);
        const middle = new Vector3((room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2);
        const at = link.point.add(middle.subtract(link.point).multiplyByFloats(1, 0, 1).normalize().scale(1.2)).multiplyByFloats(1, 0, 1);
        return room.contains(at) ? { at, yaw: Math.atan2(link.point.x - at.x, link.point.z - at.z) } : null;
      },
      plan: () => {
        const near = doors.find((d) => d.rooms.includes(player.room) && Math.hypot(d.spec.point.x - player.position.x, d.spec.point.z - player.position.z) < 2);
        g.waitFor = variant === "door" ? near && { way: "door", door: near } : { way: "entry" };
        const p = g.waitFor && g.planWithin();
        g.waitFor = null;
        return p;
      },
      show: () => g.within(),
    },
    doorway: {
      plan: () => {
        door = pick(doors);
        const [a, b] = door.rooms;
        if (player.room !== b && player.room !== a) return null;
        const from = player.room === a ? b : a;
        return g.standInDoorway(door, from) && door;
      },
      shows: true,
    },
    shadow: { plan: () => g.shade.plan(), show: (p) => g.shadeNow(p) },
    flit: { plan: () => g.shade.planDart(), show: (p) => g.shadeNow(p) },
    beamshadow: { plan: () => g.shade.planBeam(), show: (p) => g.shadeNow(p) },
    corner: { plan: () => g.shade.planStill(), show: (p) => g.shadeNow(p) },
    cast: { plan: () => g.planCast(), show: () => g.castNow() },
    trail: { plan: () => g.trail.canStart(), show: () => g.trailNow() },
    seeming: { plan: () => world.guises.seeming(), show: (thing) => (g.glimpse = new Seeming(world, figure, thing)) },
    // In somewhere a person would hide (den:bed under one, den:curtain behind the shower's, den:wardrobe, where nothing shows),
    // looked at from a few steps out in front of it and a little to one side. Put there outright: by itself it only gets in unseen.
    den: {
      player: () => {
        denSpot = pick(world.hides.filter((h) => h.kind === (variant ?? "bed")));
        if (!denSpot) return null;
        const out = denSpot.front.subtract(denSpot.eye).multiplyByFloats(1, 0, 1).normalize();
        const aside = new Vector3(out.z, 0, -out.x).scale((Math.random() - 0.5) * 2.4);
        const at = denSpot.front.add(out.scale(0.4 + Math.random() * 2.6)).addInPlace(aside).multiplyByFloats(1, 0, 1);
        return denSpot.room.contains(at) ? { at, yaw: Math.atan2(denSpot.eye.x - at.x, denSpot.eye.z - at.z) } : null;
      },
      plan: () => denSpot && player.hasLineOfSight(new Vector3(denSpot.front.x, 0.4, denSpot.front.z)) && { spot: denSpot, worth: 1 },
      show: (p) => { g.denPlan = p; g.den(); },
    },
    // Shown in finding out whether there's room in front of them for it.
    caught: {
      // caught:low, crouched; caught:under, hidden under the bedroom's bed (its face comes down to theirs, never through the floor).
      player: variant === "under" ? () => ({ at: underBed.front, yaw: underBed.place.heading + Math.PI }) : undefined,
      before: () => {
        if (variant === "low") {
          player.isCrouched = true;
          for (let i = 0; i < 30; i++) window.simulate(0.05);
          cam.position.y = 1.6 - player.lowered;
        } else if (variant === "under") {
          player.hide(underBed);
          for (let i = 0; i < 30; i++) window.simulate(0.05);
        }
      },
      plan: () => { world.visibility = Math.max(1, world.visibility); return g.catchInFront(); },
      shows: true,
      again: () => g.catchInFront(),
    },
  };
  const way = ways[kind];
  if (!way) return { ok: false, why: `no such sighting: ${kind}` };
  // Every door open, as most are by the middle of a visit, or ajar for a gap.
  for (const d of doors) {
    if (kind === "gap") {
      if (!d.isOpen) d.ease();
    } else if (!d.isWide) d.open();
  }
  for (let i = 0; i < 40; i++) window.simulate(0.1);

  // Seeded, the search goes the same way each run.
  const random = Math.random;
  if (seed !== null) {
    let s = seed >>> 0;
    Math.random = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  let plan = null;
  let tries = 0;
  for (; tries < 600 && !plan; tries++) {
    const chosen = way.player?.();
    if (way.player && !chosen) continue;
    const room = chosen ? world.roomAt(chosen.at) : pick(rooms);
    const at = chosen?.at ?? room.randomPoint();
    if (!room.isClear(at, 0.35)) continue;
    place(at, chosen?.yaw ?? Math.random() * Math.PI * 2);
    way.before?.();
    const near = neighbours(room);
    const ghostAt = way.ghost?.() ?? pick(near).randomPoint();
    g.position.set(ghostAt.x, 0, ghostAt.z);
    plan = way.plan();
    if (way.shows && plan) break;
    if (!plan) still();
  }
  Math.random = random;
  if (!plan) return { ok: false, why: `nowhere to see it from in ${tries} tries${way.why?.() ? `: ${way.why()}` : ""}` };
  const shown = way.shows ? null : plan;
  // Shown already in finding out whether it could be: put away until it's time.
  if (way.shows) still();

  // Where the figure is on screen, as a share of the width and height, if any of it's showing.
  const box = () => {
    const engine = scene.getEngine();
    const [w, h] = [engine.getRenderWidth(), engine.getRenderHeight()];
    // Its shadow on a wall or the floor, if that's all there is of it.
    const meshes = figure.root.isEnabled() ? figure.meshes.filter((m) => m.isEnabled() && m.isVisible && m.name !== "figure-murk") : [g.trail].filter((s) => s.isShowing).map((s) => s.mesh);
    // With nothing drawn to throw it, a shadow is only where it falls: round the middle of that.
    const fallen = !figure.root.isEnabled() && g.shade.isShowing ? g.shade.center : null;
    if (meshes.length === 0 && !fallen) return null;
    let [x0, y0, x1, y1] = [1, 1, 0, 0];
    const viewport = cam.viewport.toGlobal(w, h);
    if (fallen) {
      for (const [dx, dy, dz] of [[-1, -1, -1], [1, -1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, -1], [1, 1, -1], [-1, 1, 1], [1, 1, 1]]) {
        const p = Vector3.Project(new Vector3(fallen.x + dx * 0.8, Math.max(0, fallen.y + dy * 0.9), fallen.z + dz * 0.8), Matrix.IdentityReadOnly, cam.getTransformationMatrix(), viewport);
        if (p.z < 0 || p.z > 1) continue;
        [x0, y0, x1, y1] = [Math.min(x0, p.x / w), Math.min(y0, p.y / h), Math.max(x1, p.x / w), Math.max(y1, p.y / h)];
      }
    }
    for (const m of meshes) {
      m.computeWorldMatrix(true);
      for (const v of m.getBoundingInfo().boundingBox.vectorsWorld) {
        const p = Vector3.Project(v, Matrix.IdentityReadOnly, cam.getTransformationMatrix(), viewport);
        if (p.z < 0 || p.z > 1) continue;
        [x0, y0, x1, y1] = [Math.min(x0, p.x / w), Math.min(y0, p.y / h), Math.max(x1, p.x / w), Math.max(y1, p.y / h)];
      }
    }
    [x0, y0, x1, y1] = [Math.max(0, x0), Math.max(0, y0), Math.min(1, x1), Math.min(1, y1)];
    return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
  };
  // The frame on screen as luminance, every fourth pixel, top row first, and where the figure was in it. The box is worked out
  // before ViewMotion takes back what it moved the camera by for the frame, or it's off by the sway.
  const grab = () =>
    new Promise((done) => {
      const engine = scene.getEngine();
      let drawnBox = null;
      const early = scene.onAfterRenderObservable.add(
        () => {
          drawnBox = box();
          scene.onAfterRenderObservable.remove(early);
        },
        undefined,
        true,
      );
      engine.onEndFrameObservable.addOnce(() => {
        const gl = engine._gl;
        const [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
        const px = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        // Each 4 by 4 block's mean, and its brightest: one pixel of each was taken, and missed its eyes altogether.
        const [gw, gh] = [Math.floor(w / 4), Math.floor(h / 4)];
        const luma = new Float32Array(gw * gh);
        const top = new Float32Array(gw * gh);
        for (let y = 0; y < gh; y++)
          for (let x = 0; x < gw; x++) {
            let [sum, most] = [0, 0];
            for (let dy = 0; dy < 4; dy++)
              for (let dx = 0; dx < 4; dx++) {
                const i = ((h - 1 - (y * 4 + dy)) * w + x * 4 + dx) * 4;
                const l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
                sum += l;
                most = Math.max(most, l);
              }
            luma[y * gw + x] = sum / 16;
            top[y * gw + x] = most;
          }
        done({ luma, top, gw, gh, box: drawnBox });
      });
    });

  let platePicture = null;
  let plateView = null;
  let aim = null;
  const view = () => [cam.rotation.x, cam.rotation.y, cam.position.x, cam.position.z];
  /** A frame without the figure, from where the camera is now: for one frame it isn't drawn. */
  // Its shadow cast through a doorway is drawn into the lamp's light, with no mesh of its own to leave out: once the view has
  // moved there's no plate without it, so how visible it is isn't known from then on.
  let unmeasured = false;
  const plate = async () => {
    // Its shadows on the floor and walls are left out as well, or what they change would be in the plate.
    const hidden = [figure.root, g.shade.root, g.trail.mesh, g.trail.wall].filter((m) => m?.isEnabled());
    for (const m of hidden) m.setEnabled(false);
    platePicture = await grab();
    for (const m of hidden) m.setEnabled(true);
    plateView = view();
  };
  // What the game wrote down or sounded for it, as it happened: whether it counted, which the frames can't say.
  const log = (window.__sightingLog ??= []);
  if (!window.__sightingLogged) {
    window.__sightingLogged = true;
    const { notebook, audio } = world;
    const add = notebook.addOnceOver.bind(notebook);
    notebook.addOnceOver = (event, ...rest) => (log.push(`note: ${event?.text ?? event?.kind ?? "?"}`), add(event, ...rest));
    const jolt = audio.jolt.bind(audio);
    audio.jolt = (...a) => (log.push("jolt"), jolt(...a));
    const sting = audio.sting.bind(audio);
    audio.sting = (...a) => (log.push("sting"), sting(...a));
  }
  log.length = 0;
  window.sightingStage = {
    plate,
    go: () => {
      if (way.again) return way.again();
      if (way.shows) return g.standInDoorway(door, player.room === door.rooms[0] ? door.rooms[1] : door.rooms[0]);
      way.show(shown);
      return true;
    },
    /** Turns them to look straight at it, over a third of a second, as a player would. */
    lookAt: () => {
      const target = (g.glimpse?.head ?? (g.manifested ? g.head : null) ?? (g.shade.isShowing ? g.shade.center : null) ?? (g.cast.isShowing ? g.cast.at : null) ?? (g.trail.isShowing ? g.trail.center : null))?.clone?.();
      if (!target) return;
      const from = cam.rotation.y;
      const to = Math.atan2(target.x - cam.position.x, target.z - cam.position.z);
      const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
      const pitch = Math.atan2(-(target.y - cam.position.y), Math.hypot(target.x - cam.position.x, target.z - cam.position.z));
      let t = 0;
      if (aim) scene.onBeforeAnimationsObservable.remove(aim);
      aim = scene.onBeforeAnimationsObservable.add(() => {
        t = Math.min(1, t + scene.getEngine().getDeltaTime() / 1000 / 0.33);
        const e = t * t * (3 - 2 * t);
        cam.rotation.y = from + turn * e;
        cam.rotation.x = 0.05 + (pitch - 0.05) * e;
        if (t >= 1) scene.onBeforeAnimationsObservable.remove(aim);
      });
    },
    measure: async () => {
      // Once the view has moved, what it changes has to be judged against the view as it is now.
      if (view().some((v, i) => Math.abs(v - plateView[i]) > 0.003)) {
        if (g.cast.isShowing) unmeasured = true;
        await plate();
      }
      const picture = await grab();
      const b = picture.box;
      let frame = 0;
      for (let i = 0; i < picture.luma.length; i++) frame += Math.abs(picture.luma[i] - platePicture.luma[i]);
      frame /= picture.luma.length;
      let seen = null;
      let spot = null;
      if (b && !unmeasured) {
        const { gw, gh } = picture;
        let [sum, n, most] = [0, 0, 0];
        for (let y = Math.max(0, Math.floor(b[1] * gh)); y < Math.min(gh, Math.ceil(b[3] * gh)); y++)
          for (let x = Math.max(0, Math.floor(b[0] * gw)); x < Math.min(gw, Math.ceil(b[2] * gw)); x++) {
            sum += Math.abs(picture.luma[y * gw + x] - platePicture.luma[y * gw + x]);
            most = Math.max(most, picture.top[y * gw + x] - platePicture.top[y * gw + x]);
            n++;
          }
        seen = n ? +(sum / n).toFixed(4) : null;
        // The brightest point it added: its eyes, or an ember, which a mean over its box never shows.
        spot = n ? +most.toFixed(4) : null;
      }
      const glimpse = g.glimpse;
      // What the game itself reads off the screen there (onScreen.ts), against which it decides whether it was seen.
      const head = glimpse?.head ?? (g.manifested ? g.head : null);
      const read = head ? g.onScreen.plainness(head, "figure", glimpse ?? g) : null;
      const plain = typeof read === "number" ? read : null;
      const said = log.splice(0);
      return { said, box: b, seen, spot, plain: plain == null ? null : +plain.toFixed(4), area: b ? +((b[2] - b[0]) * (b[3] - b[1])).toFixed(4) : 0, frame: +frame.toFixed(4), looking: !!glimpse && player.isFacing(glimpse.head, 0.95), showing: !!glimpse || g.manifested || g.shade.isShowing || g.cast.isShowing || g.trail.isShowing };
    },
    end: () => {
      if (aim) scene.onBeforeAnimationsObservable.remove(aim);
      still();
      for (const r of rooms) r.flicker.start(0, 0);
      player.flicker.start(0, 0);
    },
  };
  const detail = [
    `stage ${stage}`,
    lit ? "lamps on" : "lamps off",
    player.flashlightOn ? "flashlight" : "no flashlight",
    `in the ${player.room.name}`,
    `it in the ${world.roomAt(g.position).name}`,
    plan?.way ? `way ${plan.way}` : "",
    plan?.thing ? plan.thing.likeness.kind : "",
    // What it's seen against there, and how much likelier that makes it (1 if that isn't weighed for this one).
    g.plannedHead?.(kind) ? `against ${g.against(g.plannedHead(kind)).toFixed(3)}, x${g.standsOutFor({ name: kind }).toFixed(2)}` : "",
    `${tries} tries`,
  ].filter(Boolean);
  return { ok: true, detail: detail.join(", ") };
}
