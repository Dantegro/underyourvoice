// Sightings walking against running: the same house gone round from room to room, simulated fast, once at a walk and once at a
// run, counting each way the ghost showed itself, how many came into view and how many were written down. For checking that
// running about doesn't see much less than walking (nor much more). Needs the dev server.
//
//   npm run running                    5 minutes each way, stage 2, lamps off, flashlight on
//   npm run running -- --minutes 10 --stage 3 --case 777
//   npm run running -- --without           with nothing standing in wait for them (`watchForWaiting`), to compare
//
// The camera is moved along straight lines from doorway to room middle to doorway, with no collisions, looking the way it goes
// and sweeping 40 degrees either side, as somebody looking about. Fast simulation, so nothing here is about how it looks.
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const minutes = Number(arg("minutes", 5));
const stage = Number(arg("stage", 2));
const caseNumber = Number(arg("case", 12345));
const without = args.includes("--without");

const results = {};
// A fresh visit each way: after a long while one visit winds down, and the second way would get none of it.
for (const way of ["walk", "run"]) {
  const game = await open({ caseNumber, query: "rooms=12&weather=clear", headless: false });
  const { page } = game;
  await page.evaluate(() => window.walkie.skipIntro?.());
  if (without) await page.evaluate(() => (window.ghost.watchForWaiting = () => false));
  await page.evaluate(({ stage, way }) => {
    const { world, ghost: g } = window;
    world.hold.keepAt(stage);
    world.player.flashlightOn = true;
    const tally = (window.tally = { started: {}, inView: {}, written: 0 });
    let current = null;
    if (!window.tallied) {
      window.tallied = true;
      const start = g.startGlimpse.bind(g);
      g.startGlimpse = (glimpse) => {
        window.tally.started[glimpse.kind] = (window.tally.started[glimpse.kind] ?? 0) + 1;
        return start(glimpse);
      };
      const manifest = g.manifest.bind(g);
      g.manifest = (...a) => {
        window.tally.started.manifest = (window.tally.started.manifest ?? 0) + 1;
        return manifest(...a);
      };
      const note = g.noteSight.bind(g);
      g.noteSight = (...a) => {
        window.tally.written++;
        return note(...a);
      };
    }
    // Room to room through the house, by way of doorways and the middle of each room.
    const rooms = world.rooms.filter((r) => r.name !== "outside");
    const links = world.house.links.filter((l) => l.rooms.every((r) => rooms.includes(r)));
    const middle = (r) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 });
    let room = world.player.room;
    const legs = [];
    const plan = () => {
      const out = links.filter((l) => l.rooms.includes(room));
      const link = out[Math.floor(Math.random() * out.length)];
      const next = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
      legs.push({ x: link.point.x, z: link.point.z }, middle(next));
      room = next;
    };
    const cam = world.player.camera;
    window.goRound = (seconds) => {
      const speed = way === "run" ? 3.0 : 1.6;
      const dt = 0.05;
      for (let t = 0; t < seconds; t += dt) {
        if (!legs.length) plan();
        const to = legs[0];
        const dx = to.x - cam.position.x;
        const dz = to.z - cam.position.z;
        const d = Math.hypot(dx, dz);
        if (d < speed * dt) legs.shift();
        else {
          cam.position.x += (dx / d) * speed * dt;
          cam.position.z += (dz / d) * speed * dt;
          cam.position.y = 1.6;
          cam.rotation.y = Math.atan2(dx, dz) + 0.7 * Math.sin((world.clock.time * Math.PI * 2) / 3);
        }
        world.player.sprinting = way === "run";
        window.simulate(dt);
        const glimpse = g.glimpse;
        if (glimpse && glimpse !== current && world.player.canSee(glimpse.head)) {
          current = glimpse;
          tally.inView[glimpse.kind] = (tally.inView[glimpse.kind] ?? 0) + 1;
        }
      }
    };
  }, { stage, way });
  for (let done = 0; done < minutes * 60; done += 30) {
    await page.evaluate(() => window.goRound(30));
    await page.waitForTimeout(100);
  }
  results[way] = await page.evaluate(() => window.tally);
  const r = results[way];
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  console.log(`${way.padEnd(5)} ${minutes} min: shown ${sum(r.started)}, in view ${sum(r.inView)}, written ${r.written}`);
  console.log(`      shown   ${JSON.stringify(r.started)}`);
  console.log(`      in view ${JSON.stringify(r.inView)}`);
  const state = await page.evaluate(() => ({ settled: window.ghost.settled, quiet: window.ghost.quiet, atRest: window.ghost.isAtRest, reading: window.world.reading.isOn || window.world.reading.isDone }));
  console.log(`      at the end ${JSON.stringify(state)}`);
  if (game.errors.length) console.log(`console: ${game.errors.slice(0, 3).join("\n")}`);
  await game.close();
}
