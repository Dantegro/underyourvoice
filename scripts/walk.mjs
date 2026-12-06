// An example of driving the game (drive.mjs), and a check worth keeping: walks through every way between two rooms with one
// lit and the other dark, as a player would, turns round in the dark and walks back, and reports any sudden change in what's
// seen that the walking doesn't account for. Needs the dev server.
//   npm run walk                     every doorway of a 12-room house, clear night
//   npm run walk -- --torch          with the flashlight on
//   npm run walk -- --query "weather=fog" --case 777
//   npm run walk -- --only kitchen   only the ways into or out of the kitchen
//   npm run walk -- --shots out/w    a screenshot for every sample, as out/w-<run>-<n>.jpg, and the samples as out/w-<run>.json
// It fails (exit 1) on errors in the console or on jumps. Movement is glided (exact paths, no collisions); for real keys and
// the mouse, see `hold` and `turn` in drive.mjs.
import { writeFileSync } from "node:fs";
import { jumps, open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const game = await open({ port: Number(arg("port", 5173)), caseNumber: Number(arg("case", 12345)), query: arg("query", "rooms=12&weather=clear"), gpu: args.includes("--igpu") ? "low" : "high" });
// The ghost gone, since what's checked is light changing as they walk: a lamp it dipped (or a silence's lamps sinking) read
// as a jump in the full check of 2026-12-05.
// And the house still: a lamp that stuttered by itself (settling.ts) or a door in a draught read as one in that of 2026-12-06.
await game.run(() => {
  window.ghost.rest();
  window.creaks.isStill = true;
});
const torch = args.includes("--torch");
const shots = arg("shots", null);

// One way into each room, so that every room is walked into once.
const ways = await game.run(() => {
  const done = new Set();
  const list = [];
  for (const link of window.world.house.links) {
    const [a, b] = link.rooms;
    if (done.has(a.name) && done.has(b.name)) continue;
    done.add(a.name);
    done.add(b.name);
    const p = [link.point.x, link.point.z];
    const inside = (r) => {
      const c = [(r.minX + r.maxX) / 2 - p[0], (r.minZ + r.maxZ) / 2 - p[1]];
      const l = Math.hypot(...c);
      const far = Math.min(2.2, 0.8 * l);
      return [p[0] + (c[0] / l) * far, p[1] + (c[1] / l) * far];
    };
    list.push({ lit: a.name, dark: b.name, from: inside(a), door: p, to: inside(b) });
  }
  // And out of the front door into the yard, looking back at it on the way in: fog and the dark outside went thick or thin
  // with which side of the threshold they stood on until 2026-12-05.
  const { center } = window.world.frontDoor;
  const hall = window.world.rooms.find((r) => r.name === "hallway");
  const out = Math.sign(center.z - (hall.minZ + hall.maxZ) / 2) || -1;
  list.push({ lit: "hallway", dark: "outside", from: [center.x, center.z - out * 2.2], door: [center.x, center.z], to: [center.x, center.z + out * 2.2] });
  return list;
});

let failed = 0;
// --only "spare room" walks only the ways into or out of it.
const only = arg("only", null);
for (const [n, way] of ways.entries()) {
  if (only && way.lit !== only && way.dark !== only) continue;
  await game.run(({ way, torch }) => {
    const { world } = window;
    for (const room of world.rooms) room.setLit(room.name === way.lit);
    for (const door of world.doors) if (door.spec.rooms.every((r) => r.name === way.lit || r.name === way.dark)) door.open();
    // It shuts again by itself unless it's letting someone in, so it's held open for the length of the walk.
    if (way.dark === "outside") {
      world.frontDoor.unlocked = true;
      world.frontDoor.letIn();
      world.frontDoor.heldOpenUntil = Infinity;
    }
    world.player.flashlightOn = torch;
  }, { way, torch });
  const yaw = Math.atan2(way.to[0] - way.from[0], way.to[1] - way.from[1]);
  await game.place({ x: way.from[0], z: way.from[1], yaw });
  // Eyes get used to a lamp just switched on over a few seconds, which is meant: what's checked here is walking.
  await game.page.waitForTimeout(5000);
  const walking = game.glide([
    { secs: 3 },
    { to: way.door, secs: 1.8 },
    { to: way.to, secs: 1.8 },
    { secs: 2.5 },
    { yaw: yaw + Math.PI, secs: 1.2 },
    { secs: 2.5 },
    { to: way.from, secs: 3.2 },
    { secs: 1.5 },
  ]);
  const rows = await game.record(walking, { shots: shots && `${shots}-${n}` });
  if (shots) writeFileSync(`${shots}-${n}.json`, JSON.stringify(rows, null, 1));
  const exposures = rows.map((r) => r.exposure);
  const found = jumps(rows);
  console.log(`${way.lit} (lit) -> ${way.dark}: exposure ${Math.min(...exposures).toFixed(2)}..${Math.max(...exposures).toFixed(2)}, ${found.length ? `${found.length} jumps` : "smooth"}`);
  for (const { from, to, change } of found) console.log(`    x${change} at ${from.room} (${from.x}, ${from.z}), exposure ${from.exposure} -> ${to.exposure}`);
  if (found.length) failed++;
}
if (game.errors.length) console.log(game.errors.slice(0, 5).join("\n"));
await game.close();
process.exit(failed || game.errors.length ? 1 : 0);
