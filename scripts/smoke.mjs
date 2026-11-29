// A quick check that the game still runs, after changes. Needs the dev server (`npm run dev`).
//   npm run smoke                      four visits, every weather, haunting and number of rooms once
//   npm run smoke -- --port 5174       another folder's server
//   npm run smoke -- --case 777        other houses (each visit adds 1 to it)
//   npm run smoke -- --minutes 10      longer in each house, simulated
//   npm run smoke -- --headless        no window, though the graphics may then be the processor's
//   npm run smoke -- --desktop         in the desktop app instead of the browser
// Each visit goes in, stands in every room for a few real frames, then lets the night run fast. It fails on any error in the
// console, and on the checks below, each for something that once went wrong. Add one when a bug is worth not seeing again.
import { launch } from "./launch.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args[at + 1];
};
const has = (name) => args.includes(`--${name}`);
const port = arg("port", "5173");
const firstCase = Number(arg("case", "12345"));
const minutes = Number(arg("minutes", "4"));
const VISITS = [
  { haunting: "grieving", weather: "clear", rooms: 9 },
  { haunting: "unaware", weather: "fog", rooms: 10 },
  { haunting: "unfinished", weather: "rain", rooms: 11 },
  { haunting: "spiteful", weather: "storm", rooms: 12 },
];

try {
  await fetch(`http://localhost:${port}/`);
} catch {
  console.error(`Nothing at localhost:${port}. Start it with npm run dev.`);
  process.exit(1);
}

const runner = await launch({ desktop: has("desktop"), headless: has("headless") });

let failed = 0;
for (const [i, visit] of VISITS.entries()) {
  const query = `case=${firstCase + i}&haunting=${visit.haunting}&weather=${visit.weather}&rooms=${visit.rooms}`;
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
  try {
    await page.goto(`http://localhost:${port}/?${query}`);
    await page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 180000 });
    await page.mouse.click(640, 360);
    await page.waitForTimeout(2500);
    await page.click("#go");
    await page.waitForFunction(() => document.getElementById("menu").hidden);
    await page.waitForTimeout(500);

    // Every room, drawn for real: what's seen, lit and shadowed changes with each.
    const rooms = await page.evaluate(() => window.world.rooms.map((r) => r.name));
    for (const name of rooms) {
      await page.evaluate((name) => {
        const room = window.world.rooms.find((r) => r.name === name);
        const { camera } = window.world.player;
        camera.position.set((room.minX + room.maxX) / 2, 1.6, (room.minZ + room.maxZ) / 2);
        camera.setTarget(camera.position.clone().set(room.maxX, 1, room.maxZ));
      }, name);
      await page.waitForTimeout(250);
    }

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
    const tooFar = await page.evaluate(() => window.outOfReach);
    if (tooFar.length) problems.push(`shown where it couldn't have got to: ${tooFar.slice(0, 3).join(", ")}`);
  } catch (error) {
    problems.push(String(error).split("\n")[0]);
  }
  problems.push(...[...new Set(errors)].slice(0, 5).map((e) => `console: ${e.split("\n").slice(0, 4).join("\n    ")}`));
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(0);
  console.log(`${problems.length ? "FAIL" : "ok  "}  ${query}  (${seconds} s)`);
  for (const p of problems) console.log(`      ${p}`);
  if (problems.length) failed++;
  await runner.release(page);
}
await runner.close();
console.log(failed ? `\n${failed} of ${VISITS.length} visits had problems.` : `\nAll ${VISITS.length} visits ran clean.`);
process.exit(failed ? 1 : 0);

/** Run in the page. Each returns what's wrong, if anything. Keep them quick, and about what the player would notice. */
function checks(visit) {
  const { world, walkie, scene, simulate } = window;
  const problems = [];
  const check = (name, test) => {
    try {
      const wrong = test();
      if (wrong) problems.push(`${name}: ${wrong}`);
    } catch (error) {
      problems.push(`${name}: threw ${error}`);
    }
  };

  check("rooms", () => (world.rooms.length === visit.rooms ? null : `${world.rooms.length} rooms, asked for ${visit.rooms}`));
  check("haunting", () => (window.ghost.haunting.name === visit.haunting ? null : `it's ${window.ghost.haunting.name}`));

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

  return problems;
}
