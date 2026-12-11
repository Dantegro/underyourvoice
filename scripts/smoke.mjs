// A quick check that the game still runs, after changes. Needs the dev server (`npm run dev`).
//   npm run smoke                      four visits to the house, every weather, haunting and number of rooms once, two to the motel, one to the garage
//   npm run smoke -- --port 5174       another folder's server
//   npm run smoke -- --case 777        other houses (each visit adds 1 to it)
//   npm run smoke -- --minutes 10      longer in each house, simulated
//   npm run smoke -- --headless        no window, though the graphics may then be the processor's
//   npm run smoke -- --desktop         in the desktop app instead of the browser
//   npm run smoke -- --jobs 1          one visit at a time (four at once otherwise)
//   npm run smoke -- --site motel      the four on the motel (or `station`, the garage) instead, and none to the house (notes/maps.md)
//   npm run smoke -- --quick           three visits, the biggest house, the smallest motel and the garage: for while working
// Each visit goes in, stands in every room for a few real frames, then lets the night run fast. It fails on any error in the
// console, and on the checks below, each for something that once went wrong. Add one when a bug is worth not seeing again.
import { launch } from "./launch.mjs";
import { broken, guard } from "./invariants.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args[at + 1];
};
const has = (name) => args.includes(`--${name}`);
const port = arg("port", "5173");
const firstCase = Number(arg("case", "12345"));
const minutes = Number(arg("minutes", "4"));
// Play's chance seeded (`?play=`) and printed, so what went wrong can be looked at again. Not the same run each time: the
// frames drawn between differ. `--play n` for another.
const playBase = Number(arg("play", "1"));
const site = arg("site", null);
/** How bright a room with its lamp on may look on screen, the average after the lens: below, black; above, burnt out. */
const BRIGHTNESS = [0.04, 0.6];
// Seen on 2026-12-05 across all four houses: 0.09 (the passage) to 0.33 (the utility room). `--shown` prints them.
const VISITS = [
  { haunting: "grieving", weather: "clear", rooms: 9 },
  { haunting: "unaware", weather: "fog", rooms: 10 },
  { haunting: "unfinished", weather: "rain", rooms: 11 },
  { haunting: "spiteful", weather: "storm", rooms: 12 },
// The motel has its room with no number as well: ten to thirteen.
].map((visit) => ({ ...visit, rooms: visit.rooms + (site === "motel" ? 1 : 0), site: site ?? "house" }));
// A third of the cases are the motel and a third the garage (`site.ts`): two of the motel's own, the fewest and most rooms,
// and one of the garage's, all its rooms, unless one place was asked for.
if (!site) VISITS.push({ haunting: "unaware", weather: "fog", rooms: 10, site: "motel" }, { haunting: "spiteful", weather: "storm", rooms: 13, site: "motel" }, { haunting: "grieving", weather: "rain", rooms: 12, site: "station" });

try {
  await fetch(`http://localhost:${port}/`);
} catch {
  console.error(`Nothing at localhost:${port}. Start it with npm run dev.`);
  process.exit(1);
}

const runner = await launch({ desktop: has("desktop"), headless: has("headless") });

let failed = 0;
// Four at once, each its own window (`--jobs` to hold back): one after the other it was a minute and a half. Loading is
// staggered so the graphics card isn't asked for four houses in the same second.
// The app has one window, so there it is one visit at a time.
const jobs = has("desktop") ? 1 : Number(arg("jobs", "4"));
// `--quick`: one of each place, which is most of what breaks: the last house (spiteful, storm, every room), the first motel
// and the garage, as the same cases they are in the whole run.
const queue = [...VISITS.entries()].filter(([i]) => !has("quick") || i === 3 || (!site && (i === 4 || i === 6)));
const visits = queue.length;
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async (_, lane) => {
  await new Promise((ok) => setTimeout(ok, lane * 1500));
  for (let next = queue.shift(); next; next = queue.shift()) {
  const [i, visit] = next;
  const query = `case=${firstCase + i}&haunting=${visit.haunting}&weather=${visit.weather}&rooms=${visit.rooms}&play=${playBase + i}&site=${visit.site}`;
  const page = await runner.open({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e.stack ?? e)));
  // A window that isn't in front is refused the mouse, so capture is faked. Bugs in capture itself won't show here.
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

  const problems = [];
  const startedAt = Date.now();
  const took = {};
  const lap = (name, from) => (took[name] = ((Date.now() - from) / 1000).toFixed(0));
  try {
    // To the first byte only, as `drive.mjs`: loading is timed and judged by the menu being ready.
    await page.goto(`http://localhost:${port}/?${query}`, { waitUntil: "commit" });
    await page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 180000 });
    await page.mouse.click(640, 360);
    await page.waitForTimeout(2500);
    await page.click("#go");
    await page.waitForFunction(() => document.getElementById("menu").hidden);
    await page.waitForTimeout(500);
    lap("load", startedAt);
    await guard(page);

    // Every room, drawn for real: what's seen, lit and shadowed changes with each. With its lamp on, the picture can't be black or
    // burnt out: a shader that failed, a light that went to NaN, a pass in the wrong order.
    const roomsFrom = Date.now();
    const rooms = await page.evaluate(() => window.world.rooms.map((r) => r.name));
    // Looked at from its middle, which may be inside a table, and put back where they stood after: left in the last room's
    // table, a fright later in the night had them climb out onto it ("player lifted", one visit in ten, 2026-12-08).
    const stood = await page.evaluate(() => window.world.player.camera.position.asArray());
    const shown = [];
    for (const name of rooms) {
      const wasLit = await page.evaluate((name) => {
        const room = window.world.rooms.find((r) => r.name === name);
        const { camera } = window.world.player;
        // Off whatever's in the middle, if anything is: the garage's workshop has its pit there, and its car.
        const middle = [(room.minX + room.maxX) / 2, (room.minZ + room.maxZ) / 2];
        const clear = [[0, 0], [-1.2, 0], [1.2, 0], [0, -1.2], [0, 1.2]].map(([dx, dz]) => [middle[0] + dx, middle[1] + dz]).find(([x, z]) => room.isClear({ x, y: 0, z }, 0.3)) ?? middle;
        // The view is set from where it's standing now, which a step or the pit it was last over has moved (`followGround`).
        camera.position.set(clear[0], 1.6 + (window.world.player.standing ?? 0), clear[1]);
        camera.setTarget(camera.position.clone().set(room.maxX, 1, room.maxZ));
        const was = room.lit;
        room.setLit(true);
        return was;
      }, name);
      await page.waitForTimeout(400);
      const level = await page.evaluate(brightness);
      shown.push(`${name} ${level.toFixed(3)}`);
      if (!(level > BRIGHTNESS[0] && level < BRIGHTNESS[1])) problems.push(`${name} with its lamp on shows ${level.toFixed(3)} (between ${BRIGHTNESS.join(" and ")} expected)`);
      await page.evaluate(([name, was]) => window.world.rooms.find((r) => r.name === name).setLit(was), [name, wasLit]);
    }
    await page.evaluate((stood) => window.world.player.camera.position.fromArray(stood), stood);
    if (has("shown")) console.log(`      ${shown.join(", ")}`);
    lap("rooms", roomsFrom);

    problems.push(...(await page.evaluate(checks, visit)));

    // Whatever it shows of itself has to be somewhere it could have got to since it was last heard or seen (`couldBeAt`): a door
    // heard opening on one room and it peeking out of another a second later read as two of it. Peeks stand a little off the
    // doorway they're planned from, hence the leeway.
    await page.evaluate(() => {
      const g = window.ghost;
      window.outOfReach = [];
      const watch = (name) => {
        const shown = g[name].bind(g);
        g[name] = (...args) => {
          const known = g.perceived;
          const kind = args[0]?.kind ?? name;
          const result = shown(...args);
          if (known && kind !== "caught" && kind !== "audience" && kind !== "flashed" && !args[0]?.isMistaken) {
            const pace = g.haunting.speed * (1 + g.agitation * 0.5);
            const over = Math.hypot(g.position.x - known.at.x, g.position.z - known.at.z) - (2.5 + 1.5 + pace * (window.world.clock.time - known.time));
            if (over > 0) window.outOfReach.push(`${kind} ${over.toFixed(1)} m too far`);
          }
          return result;
        };
      };
      watch("startGlimpse");
      watch("manifest");
    });

    // The night, fast. In pieces, or the call times out.
    const nightFrom = Date.now();
    for (let done = 0; done < minutes * 60; done += 60) {
      const stuck = await page.evaluate(() => {
        for (let i = 0; i < 600; i++) window.simulate(0.1);
        const { x, y, z } = window.ghost.position;
        return [x, y, z].every(Number.isFinite) ? null : "the ghost's position isn't a number";
      });
      if (stuck) problems.push(stuck);
      // A real frame or two between, so that what only happens as it's drawn does.
      await page.waitForTimeout(200);
    }
    lap("night", nightFrom);
    problems.push(...(await broken(page)).map((b) => `invariant: ${b}`));
    const tooFar = await page.evaluate(() => window.outOfReach);
    if (tooFar.length) problems.push(`shown where it couldn't have got to: ${tooFar.slice(0, 3).join(", ")}`);
  } catch (error) {
    problems.push(String(error).split("\n")[0]);
  }
  problems.push(...[...new Set(errors)].slice(0, 5).map((e) => `console: ${e.split("\n").slice(0, 4).join("\n    ")}`));
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(0);
  console.log(`${problems.length ? "FAIL" : "ok  "}  ${query}  (${seconds} s: ${Object.entries(took).map(([k, v]) => `${k} ${v}`).join(", ")})`);
  for (const p of problems) console.log(`      ${p}`);
  if (problems.length) failed++;
  await runner.release(page);
  }
}));
await runner.close();
console.log(failed ? `\n${failed} of ${visits} visits had problems.` : `\nAll ${visits} visits ran clean.`);
process.exit(failed ? 1 : 0);

/** Run in the page: the average brightness of the next frame on screen, 0..1, as `sample` in drive.mjs reads it. */
function brightness() {
  return new Promise((done) => {
    const engine = window.scene.getEngine();
    engine.onEndFrameObservable.addOnce(() => {
      const gl = engine._gl;
      const [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
      const px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let sum = 0;
      let n = 0;
      for (let i = 0; i < px.length; i += 4 * 37) {
        sum += (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
        n++;
      }
      done(sum / n);
    });
  });
}

/** Run in the page. Each returns what's wrong, if anything. Keep them quick, and about what the player would notice. */
function checks(visit) {
  const { world, walkie, scene, simulate } = window;
  const problems = [];
  const check = (name, test) => {
    // For an invariant broken meanwhile to say during which.
    window.__doing = `smoke's "${name}"`;
    try {
      const wrong = test();
      if (wrong) problems.push(`${name}: ${wrong}`);
    } catch (error) {
      problems.push(`${name}: threw ${error}`);
    }
  };

  check("rooms", () => (world.rooms.length === visit.rooms ? null : `${world.rooms.length} rooms, asked for ${visit.rooms}`));
  // The motel's own: the room with no number locked, its set left on, a peephole and a card on every unit's door.
  check("motel", () => {
    if (!world.motel) return null;
    const end = world.house.rooms["end room"];
    const units = world.rooms.filter((r) => r.name.startsWith("room ")).length;
    if (!end || !world.doors.some((d) => d.isLocked)) return "the end room isn't there, or isn't locked";
    if (!world.motel.setIn(end)?.isOn) return "the end room's television isn't on";
    if (world.motel.sets.length !== units + 2) return `${world.motel.sets.length} televisions for ${units} units, the lounge and the end room`;
    return world.unitDoors.length === units ? null : `${world.unitDoors.length} unit doors for ${units} units`;
  });

  // Everything loose can be picked up: the clutter once only got knocked about, never taken.
  check("items can be taken", () => {
    const not = world.items.filter((i) => !world.player.byMesh.has(i.mesh)).map((i) => i.mesh.name);
    return not.length ? `${not.join(", ")} can't be aimed at` : null;
  });

  // Playing alone, the other officers are made but never shown: one once stood in the front door all visit.
  check("no other officer", () => {
    const shown = scene.meshes.filter((m) => m.name.startsWith("officer") && m.isEnabled() && m.isVisible && m.visibility > 0);
    return window.together.hasCompany || shown.length === 0 ? null : `${shown.map((m) => m.name).join(", ")} shown`;
  });

  // Everything lying about lies on something drawn: a keepsake once rested on a sheeted chair's solid, 35 cm over its seat.
  check("nothing floats", () => {
    const itemMeshes = new Set(world.items.map((i) => i.mesh));
    const Ray = world.player.camera.getForwardRay(1).constructor;
    const V = world.player.camera.position.constructor;
    const floating = [];
    for (const item of world.items) {
      if (!item.isResting) continue;
      const { minimumWorld: min, maximumWorld: max } = item.mesh.getBoundingInfo().boundingBox;
      // Its middle and its corners, pulled in a little: one of them has to be over something. Down from its top, measured to
      // its bottom: a box round something tall lying tilted on its side reaches under the floor, and a ray from there met the
      // ground under the house.
      const tall = max.y - min.y;
      const gaps = [[0.5, 0.5], [0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].map(([u, v]) => {
        const from = new V(min.x + (max.x - min.x) * u, max.y, min.z + (max.z - min.z) * v);
        const hit = scene.pickWithRay(new Ray(from, new V(0, -1, 0), 2 + tall), (m) => m.isVisible && m.isEnabled() && !itemMeshes.has(m) && m.visibility > 0);
        return hit?.hit ? hit.distance - tall : Infinity;
      });
      const gap = Math.min(...gaps);
      if (gap > 0.04) floating.push(`${item.mesh.name} ${gap === Infinity ? "over nothing" : `${(gap * 100).toFixed(0)} cm up`} at ${min.x.toFixed(1)}, ${min.y.toFixed(2)}, ${min.z.toFixed(1)}`);
    }
    return floating.length ? floating.join("; ") : null;
  });
  check("haunting", () => (window.ghost.haunting.name === visit.haunting ? null : `it's ${window.ghost.haunting.name}`));
  // Who could get in, both years, unless nobody did anything; and one that stays out of spite has forged a page (`papers.ts`).
  check("papers", () => {
    const { finds, past } = world;
    const names = finds.all.map((f) => f.paper.name);
    const keys = finds.all.filter((f) => f.paper.name === "key book").length;
    if (keys !== (past.happening === "left" ? 0 : 1)) return `${keys} key books, for ${past.happening}`;
    const forged = finds.all.filter((f) => f.paper.hand === "notebook" && f.paper.of && !Object.keys(f.paper.of).length).length;
    if (forged !== (visit.haunting === "spiteful" ? 1 : 0)) return `${forged} forged pages, ${visit.haunting}`;
    return names.length ? null : "no papers";
  });

  // Nothing of its own for the first 25 s inside, at least (`OPENING` in rhythm.ts): a door eased open 12 s in meant nothing.
  check("quiet opening", () => {
    const entered = world.player.enteredAt;
    if (entered === null) return "never went in";
    while (world.clock.time < entered + 24) simulate(0.1);
    // History times are whole seconds: one rounded up from just before they went in isn't inside.
    const early = window.ghost.history.filter((h) => parseFloat(h) >= Math.floor(entered) + 1 && parseFloat(h) < entered + 24);
    return early.length ? `it did ${early.join(", ")} in the first 25 s` : null;
  });

  // Water on the glass only on nights that can rain.
  check("wet glass", () => {
    const films = scene.meshes.filter((m) => m.name === "wet-glass").length;
    const wet = visit.weather === "rain" || visit.weather === "storm";
    return wet === films > 0 ? null : `${films} wet panes on a ${visit.weather} night`;
  });

  // Every way of ending it reaches the radio, the fourth too: once it was cut off, and an unfinished ghost couldn't be let go.
  check("radio offers every act", () => {
    const { reading } = world;
    const acts = ["read", "truth", "charge", "return"];
    Object.defineProperty(reading, "isOffered", { get: () => true, configurable: true });
    Object.defineProperty(reading, "acts", { get: () => acts, configurable: true });
    try {
      const offered = walkie.available().length;
      return offered >= acts.length ? null : `${offered} choices for ${acts.length} acts`;
    } finally {
      delete reading.isOffered;
      delete reading.acts;
    }
  });

  // Something left on the sheeted chair in the study can be taken: the sheet's aim box took everything on it, and a keepsake
  // there couldn't be picked up, so the visit couldn't be finished.
  check("take from the sheet", () => {
    const item = world.keepsakes.all[0];
    const V = world.player.position.constructor;
    const camera = world.player.camera;
    const [was, turned, lay] = [camera.position.clone(), camera.rotation.clone(), item.mesh.position.clone()];
    item.moveTo(new V(-1.8, 0.7, 4.55), 0);
    for (let i = 0; i < 60; i++) simulate(0.05);
    camera.position.set(-1.8, 1.65, 3.55);
    camera.setTarget(item.mesh.position.add(new V(0.05, 0, 0)));
    simulate(0.05);
    const prompt = document.getElementById("prompt").textContent;
    const bottom = item.mesh.getBoundingInfo().boundingBox.minimumWorld.y;
    // Put back as it was, for the checks after.
    camera.position.copyFrom(was);
    camera.rotation.copyFrom(turned);
    item.moveTo(lay, 0);
    for (let i = 0; i < 60; i++) simulate(0.05);
    if (bottom > 0.5) return `it rests ${bottom.toFixed(2)} m up, over the seat`;
    return prompt.includes(item.mesh.name) ? null : `aiming at it says "${prompt}"`;
  });

  // Knocked over out of sight, a thing's box goes with it, or others land on where it was.
  check("item box follows it", () => {
    const item = world.items.find((i) => i.isResting && !i.held);
    if (!item) return "no item lying anywhere";
    item.mesh.position.y += 0.4;
    item.wake(false);
    for (let i = 0; i < 200 && !item.isResting; i++) simulate(0.05);
    if (!item.isResting) return "never came to rest";
    const c = item.mesh.getBoundingInfo().boundingBox.centerWorld;
    const off = Math.hypot(c.x - item.mesh.position.x, c.z - item.mesh.position.z);
    return off < 0.05 ? null : `box ${off.toFixed(2)} m from where it lies`;
  });

  // The radio isn't a meter of how near it is (2026-12-05, `Walkie.interference`): before it has their voice it breaks up only
  // in use, and after, only with what it does, wherever it is. Takes their voice, so it comes after everything that minds.
  check("radio no meter", () => {
    const { ghost } = window;
    const { taken, player, clock } = world;
    if (ghost.isAtRest || ghost.manifested || ghost.isListening || world.reading.isOn) return null;
    const was = ghost.position.clone();
    ghost.position.x = player.position.x + 1;
    ghost.position.z = player.position.z;
    try {
      const wrong = [];
      if (!taken.has("voice")) {
        if (walkie.jamming(false) > 0) wrong.push(`idle at 1 m, ${walkie.jamming(false).toFixed(2)}`);
        if (walkie.jamming(true) === 0) wrong.push("in use at 1 m, clean");
        taken.take("voice");
      }
      ghost.stirredAt = -Infinity;
      if (walkie.jamming(true) > 0) wrong.push(`with their voice, in use at 1 m and doing nothing, ${walkie.jamming(true).toFixed(2)}`);
      ghost.stirredAt = clock.time;
      if (walkie.jamming(false) === 0) wrong.push("with their voice, clean just as it did something");
      return wrong.length ? wrong.join("; ") : null;
    } finally {
      ghost.position.copyFrom(was);
    }
  });

  // In each place a person would hide (`den.ts`), with nobody coming, it gets out again by itself and is left standing somewhere
  // it can walk from: got in, its place is inside the furniture.
  check("den", () => {
    const { ghost } = window;
    if (!world.isIndoors(world.player.position)) return null;
    const wrong = [];
    for (const spot of world.hides.filter((h) => h.kind !== "coats" && h.room !== world.player.room)) {
      ghost.halt();
      ghost.denPlan = { spot, worth: 1 };
      if (!ghost.den()) return "it wouldn't get in";
      for (let t = 0; t < 120 && ghost.glimpse?.kind === "den"; t += 0.1) simulate(0.1);
      const where = `${spot.place.where} in the ${spot.room.name}`;
      if (ghost.glimpse?.kind === "den") {
        wrong.push(`still ${where} after two minutes`);
        ghost.glimpse.stop();
        ghost.glimpse = null;
      } else if (!world.roomAt(ghost.position).isClear(ghost.position, 0.1)) wrong.push(`out from ${where}, it's left in something`);
    }
    return wrong.length ? wrong.join("; ") : null;
  });

  // A search comes to an end, however it goes: by why it's here, as them in their boots, and a spiteful one pretending it's over
  // and coming back (`search.ts`). Last, since it moves the visit on.
  check("search ends", () => {
    const { ghost } = window;
    const { hold, taken } = world;
    if (!world.isIndoors(world.player.position)) return null;
    world.noAttacks = true;
    hold.keepAt(2);
    taken.take("ways");
    ghost.rhythm.demandSearch();
    let began = null;
    let asThem = false;
    for (let t = 0; t < 420; t += 0.1) {
      simulate(0.1);
      if (ghost.search && began === null) {
        began = world.clock.time;
        asThem = ghost.search.isAsThem;
      }
      if (began !== null && !ghost.search) break;
    }
    world.noAttacks = false;
    if (began === null) return "asked for, it never started";
    if (ghost.search) return `still looking ${(world.clock.time - began).toFixed(0)} s in`;
    return asThem ? null : "with their ways at the third stage, it didn't look as them";
  });

  // The house's outside is always in the moon's shadows, wherever they stand: left out from inside a shut room, the moon
  // came through the roof and lit the room in slanting bands (2026-12-05).
  check("roof stops the moon", () => {
    const map = scene.getLightByName("moon").getShadowGenerator().getShadowMap();
    const drawn = new Set(map.getCustomRenderList(0, map.renderList, map.renderList.length));
    const missing = world.house.yard.filter((m) => map.renderList.includes(m) && !drawn.has(m));
    return missing.length ? `${missing.length} of the house's outside left out, ${missing[0].name} first` : null;
  });

  // Last: a minute of play goes by in it. Breathing slow brings a fright down sooner than waiting it out (`Heart`, the breath key held). Measured on 2026-12-08:
  // 91 to 60 beats in 18 s against 91 to 71.
  check("breathing slow", () => {
    const { heart, player, clock } = world;
    // The ghost kept from choosing anything meanwhile: whatever it did in one of the two minutes frightened them again, and the
    // garage's visit failed now and then with nothing wrong with the breathing.
    const g = window.ghost ?? world.ghost;
    if (g) g.nextDecision = g.nextChance = g.nextMistake = g.nextMishear = clock.time + 1e6;
    const press = (down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code: "Space", key: " " }));
    const after = (breathe) => {
      heart.frighten(1);
      if (breathe) press(true);
      for (let i = 0; i < 200; i++) simulate(0.1);
      const steady = player.isSteadying;
      if (breathe) press(false);
      const bpm = heart.bpm;
      for (let i = 0; i < 400; i++) simulate(0.1);
      return { bpm, steady };
    };
    const waited = after(false);
    const breathed = after(true);
    if (!breathed.steady) return "the breath key didn't steady them";
    return breathed.bpm < waited.bpm - 5 ? null : `${Math.round(breathed.bpm)} bpm breathed, ${Math.round(waited.bpm)} waited`;
  });
  return problems;
}
