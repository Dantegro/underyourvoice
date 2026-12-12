// The player's own movement and hands, by real keys, with collisions: every way into every room walked through, walking and
// running and crouching, and everything that can be used (doors, lamps, drawers, taps, the piano, curtains, hiding places, the
// things lying about) aimed at and used with the use key, then a thing taken and thrown. Fails on getting stuck, ending up
// inside furniture or a wall (invariants.mjs), a use that does nothing, no prompt where something is aimed at, or console errors.
// Needs the dev server. About two minutes.
//
//   npm run rounds                      a 12-room house, clear night
//   npm run rounds -- --case 777 --query "rooms=9&weather=fog"
//   npm run rounds -- --only walk       or use, moves (walk, run, crouch, throw)
//
// The keys are the defaults (CONTROLS in controls.ts), since a test browser starts with none of its own. Turning to face the
// way is set between frames, not done with the mouse: what's checked is the keys and the collisions.
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const only = arg("only", null);
const runs = (part) => !only || only.split(",").includes(part);
const KEY = { forward: "KeyW", run: "ShiftLeft", crouch: "KeyC", use: "KeyE" };

const game = await open({ port: Number(arg("port", 5173)), caseNumber: Number(arg("case", 12345)), query: arg("query", "rooms=12&weather=clear"), lights: "keep", solids: true });
const { page } = game;
// The ghost far off and resting: it isn't what's checked, and it moves doors and things.
await game.run(() => window.ghost.rest());
const problems = [];
const check = (ok, what) => {
  if (!ok) problems.push(what);
  if (!ok || args.includes("--all")) console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
};
const where = () => game.run(() => {
  const p = window.world.player.camera.position;
  return { x: p.x, z: p.z, y: p.y, room: window.world.player.room.name };
});

/** Walks with the forward key towards each point in turn, facing it, until there or stuck. */
async function walkTo(points, { most = 9000 } = {}) {
  const began = Date.now();
  let last = await where();
  let lastMoved = Date.now();
  await page.keyboard.down(KEY.forward);
  try {
    for (const [x, z] of points) {
      for (;;) {
        const at = await where();
        const d = Math.hypot(x - at.x, z - at.z);
        if (d < 0.35) break;
        await game.run(([x, z]) => {
          const cam = window.world.player.camera;
          cam.rotation.y = Math.atan2(x - cam.position.x, z - cam.position.z);
        }, [x, z]);
        if (Math.hypot(at.x - last.x, at.z - last.z) > 0.05) [last, lastMoved] = [at, Date.now()];
        if (Date.now() - lastMoved > 1500) return { stuck: at };
        if (Date.now() - began > most) return { slow: at };
        await page.waitForTimeout(60);
      }
    }
  } finally {
    await page.keyboard.up(KEY.forward);
  }
  return { at: await where() };
}

const began = Date.now();
const doors = await game.run(() => window.world.doors.forEach((d) => !d.isOpen && d.open()));

if (runs("walk")) {
  // One way into each room, through its doorway and back, as walk.mjs goes, but on the player's own legs.
  const ways = await game.run(() => {
    const done = new Set();
    const list = [];
    for (const link of window.world.house.links) {
      const [a, b] = link.rooms;
      if (done.has(a.name) && done.has(b.name)) continue;
      done.add(a.name);
      done.add(b.name);
      const p = [link.point.x, link.point.z];
      // Into the room along the line from the doorway to its middle, a step past the door's swing: further, and furniture is
      // in the way of a straight line, which a player would walk round.
      const inside = (r) => {
        const c = [(r.minX + r.maxX) / 2 - p[0], (r.minZ + r.maxZ) / 2 - p[1]];
        const l = Math.hypot(...c);
        const far = Math.min(1, 0.7 * l);
        return [p[0] + (c[0] / l) * far, p[1] + (c[1] / l) * far];
      };
      list.push({ a: a.name, b: b.name, from: inside(a), door: p, to: inside(b) });
    }
    return list;
  });
  for (const way of ways) {
    await game.place({ x: way.from[0], z: way.from[1], yaw: 0 });
    await page.waitForTimeout(150);
    const there = await walkTo([way.door, way.to]);
    const arrived = there.at && there.at.room === way.b;
    check(arrived, `walk ${way.a} -> ${way.b}${there.stuck ? `: stuck at ${there.stuck.x.toFixed(2)}, ${there.stuck.z.toFixed(2)} in the ${there.stuck.room}` : there.slow ? ": too slow" : arrived ? "" : `: ended in the ${there.at.room}`}`);
    if (!arrived) continue;
    const back = await walkTo([way.door, way.from]);
    check(back.at && back.at.room === way.a, `walk ${way.b} -> ${way.a}${back.stuck ? `: stuck at ${back.stuck.x.toFixed(2)}, ${back.stuck.z.toFixed(2)} in the ${back.stuck.room}` : back.slow ? ": too slow" : ""}`);
  }
  console.log(`walked ${ways.length} ways and back in ${((Date.now() - began) / 1000).toFixed(0)} s`);
}

if (runs("moves")) {
  // Walking, running and crouched, each for a second and a half down the longest clear line in the hallway.
  const hall = await game.room("hallway");
  const long = hall.maxX - hall.minX > hall.maxZ - hall.minZ;
  const start = long ? [hall.minX + 0.6, (hall.minZ + hall.maxZ) / 2] : [(hall.minX + hall.maxX) / 2, hall.minZ + 0.6];
  const yaw = long ? Math.PI / 2 : 0;
  const pace = async (keys) => {
    await game.place({ x: start[0], z: start[1], yaw });
    await page.waitForTimeout(200);
    const a = await where();
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(1500);
    for (const k of [...keys].reverse()) await page.keyboard.up(k);
    const b = await where();
    return { d: Math.hypot(b.x - a.x, b.z - a.z), y: a.y };
  };
  const walked = await pace([KEY.forward]);
  const ran = await pace([KEY.run, KEY.forward]);
  await page.keyboard.press(KEY.crouch);
  await page.waitForTimeout(500);
  const crouched = await pace([KEY.forward]);
  const low = await where();
  await page.keyboard.press(KEY.crouch);
  await page.waitForTimeout(500);
  const up = await where();
  check(walked.d > 0.8, `walking covers ground (${walked.d.toFixed(2)} m in 1.5 s)`);
  check(ran.d > walked.d * 1.3, `running is faster than walking (${ran.d.toFixed(2)} against ${walked.d.toFixed(2)} m)`);
  check(crouched.d < walked.d * 0.8 && crouched.d > 0.1, `crouched is slower (${crouched.d.toFixed(2)} m)`);
  check(low.y < up.y - 0.2, `crouching lowers the eyes, and standing raises them (${low.y.toFixed(2)} then ${up.y.toFixed(2)})`);
}

if (runs("use")) {
  const from = Date.now();
  // Everything there is to use, the things lying about cut down to their keepsakes and a few others.
  const count = await game.run(() => {
    const { world } = window;
    // A use that only makes a sound (a dry tap) still makes a noise the ghost can hear.
    window.__noises = 0;
    world.onNoise.add(() => window.__noises++);
    const items = world.items.filter((i) => i.isResting);
    const keep = new Set([...world.keepsakes.all.map((k) => k.mesh), ...items.slice(0, 6).map((i) => i.mesh)]);
    window.__usable = world.interactables.filter((i) => i && i.mesh && i !== world.radio && i.mesh.isEnabled() && (!world.items.includes(i) || keep.has(i.mesh)));
    return window.__usable.length;
  });
  let used = 0;
  let unreachable = [];
  for (let n = 0; n < count; n++) {
    // Somewhere to stand to aim at it: round it at arm's length, in the room it's in, out of anything solid, and aimed at it
    // then, nothing else first.
    const spot = await game.run((n) => {
      const { world, simulate } = window;
      const thing = window.__usable[n];
      const cam = world.player.camera;
      const box = thing.mesh.getBoundingInfo().boundingBox;
      const c = box.centerWorld;
      const room = world.roomAt(c);
      const solids = world.house.solids.filter((m) => m.isEnabled() && m.checkCollisions).map((m) => m.getBoundingInfo().boundingBox);
      const clear = (x, z) => !solids.some((b) => x > b.minimumWorld.x - 0.25 && x < b.maximumWorld.x + 0.25 && z > b.minimumWorld.z - 0.25 && z < b.maximumWorld.z + 0.25 && b.minimumWorld.y < 1.2 && b.maximumWorld.y > 0.3);
      const name = thing.mesh.name;
      for (const d of [0.8, 1.1, 1.4, 0.6])
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const [x, z] = [c.x + Math.sin(a) * d, c.z + Math.cos(a) * d];
          if (x < room.minX + 0.25 || x > room.maxX - 0.25 || z < room.minZ + 0.25 || z > room.maxZ - 0.25 || !clear(x, z)) continue;
          cam.position.set(x, cam.position.y, z);
          cam.setTarget(c.clone());
          cam.cameraRotation.set(0, 0);
          cam.cameraDirection.set(0, 0, 0);
          cam.computeWorldMatrix(true);
          simulate(0.001);
          if (world.player.aimedAt === thing) return { name, x, z, yaw: cam.rotation.y, pitch: cam.rotation.x, label: thing.label() };
        }
      return { name, missing: true };
    }, n);
    if (spot.missing) {
      unreachable.push(spot.name);
      continue;
    }
    // Drawn a few frames from there, then the prompt, then the key. Walking settles the eyes a little lower or higher than
    // they were put, which can take the aim off something small: aimed again until it's on it.
    const aim = async () => {
      for (let tries = 0; tries < 5; tries++) {
        await page.waitForTimeout(120);
        const on = await game.run((n) => {
          const thing = window.__usable[n];
          const prompt = document.getElementById("prompt");
          if (window.world.player.aimedAt === thing) return { prompt: prompt.hidden ? "" : prompt.textContent };
          window.world.player.camera.setTarget(thing.mesh.getBoundingInfo().boundingBox.centerWorld.clone());
          return null;
        }, n);
        // The prompt follows the aim a frame later.
        if (on?.prompt) return on;
      }
      return null;
    };
    // Used with the key while aimed at it, and once more if nothing came of it and the aim had slipped off it meanwhile.
    let on = await aim();
    if (!on) {
      unreachable.push(spot.name);
      continue;
    }
    let changed = false;
    for (let tries = 0; tries < 2 && !changed; tries++) {
      if (tries > 0 && !(on = await aim())) break;
      const before = await game.run(signature, n);
      await page.keyboard.press(KEY.use);
      await page.waitForTimeout(450);
      changed = before !== (await game.run(signature, n));
      if (!changed && (await game.run((n) => window.world.player.aimedAt === window.__usable[n], n))) break;
    }
    used++;
    check(changed || !spot.label, `using ${spot.name} ("${spot.label}") changes something`);
    // As it was, for the next.
    await game.run((n) => {
      const { world } = window;
      const thing = window.__usable[n];
      world.player.hiding?.leave();
      if (world.player.holding) world.player.letGoOf();
      if (thing.isRunning) thing.interact();
    }, n);
    await page.waitForTimeout(80);
  }
  check(unreachable.length <= Math.max(2, count * 0.15), `nowhere to stand to use ${unreachable.length} of ${count}: ${unreachable.join(", ")}`);
  console.log(`used ${used} of ${count} things in ${((Date.now() - from) / 1000).toFixed(0)} s${unreachable.length ? `; couldn't stand anywhere to use ${unreachable.join(", ")}` : ""}`);
}

if (runs("moves")) {
  // Picked up and thrown with a click: it flies, and lands or breaks (the invariants watch the floor). Out of any hiding place
  // the last use left them getting out of first: nothing is held in one (`Player.update`).
  await page.waitForFunction(() => !window.world.player.hiding, null, { timeout: 5000 }).catch(() => {});
  const item = await game.run(() => {
    const { world } = window;
    const item = world.items.find((i) => i.isResting && i.room === world.player.room) ?? world.items.find((i) => i.isResting);
    world.player.take(item);
    return item.mesh.name;
  });
  await page.waitForTimeout(300);
  const held = await game.run(() => window.world.player.holding?.mesh.name);
  await page.mouse.click(640, 360);
  let landed = null;
  for (let i = 0; i < 40 && !landed?.resting; i++) {
    await page.waitForTimeout(200);
    landed = await game.run((name) => {
      const item = window.world.items.find((i) => i.mesh.name === name);
      // At rest, or in pieces: glass breaks.
      return { resting: item.isDone && !item.held, held: item.held, y: +item.mesh.position.y.toFixed(2) };
    }, item);
  }
  check(held === item && !landed.held && landed.resting, `${item} taken, thrown with a click, and at rest (${JSON.stringify(landed)})`);
}

const problemsNow = await game.problems();
for (const e of [...new Set(problemsNow)].slice(0, 8)) check(false, e);
console.log(`\n${problems.length ? `${problems.length} problems` : "all well"} in ${((Date.now() - began) / 1000).toFixed(0)} s`);
await game.close();
process.exit(problems.length ? 1 : 0);

/** Run in the page: what using a thing could change, as text. */
function signature(n) {
  const { world } = window;
  const thing = window.__usable[n];
  const m = thing.mesh;
  const r = (v) => (typeof v === "number" ? +v.toFixed(2) : v);
  const pose = (mesh) => [mesh.position.x, mesh.position.y, mesh.position.z, mesh.rotation.x, mesh.rotation.y, mesh.rotation.z, mesh.rotationQuaternion?.y ?? 0, mesh.scaling.y].map(r);
  return JSON.stringify({
    pose: pose(m),
    parts: thing.meshes?.map(pose),
    held: world.player.holding?.mesh.name ?? null,
    hiding: Boolean(world.player.hiding),
    lit: world.rooms.map((x) => x.lit).join(),
    state: ["isOpen", "isRunning", "playedAt", "angle", "open", "isDrawn", "gap"].map((k) => r(thing[k])),
    door: thing.isTried,
    inHand: world.walkie.isInHand,
    noises: window.__noises,
  });
}
