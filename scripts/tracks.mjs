// Muddy bootprints in from the rain, and bare feet walking in them (`tracks.ts`, notes/house.md). Walks in from the porch on a
// wet night, turns round and looks back down at them, then has the ghost walk in them, then lets them dry.
//   node scripts/tracks.mjs [--weather storm]
// Shots go in out/tracks/.
import { mkdirSync } from "node:fs";
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const weather = args.includes("--weather") ? args[args.indexOf("--weather") + 1] : "rain";
const out = "out/tracks";
mkdirSync(out, { recursive: true });

const game = await open({ query: `weather=${weather}`, lights: "keep" });
const problems = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) problems.push(what);
};
try {
  // Out on the porch, the front door open, the hallway lamp on, then in, walking.
  await game.run(() => {
    const { world } = window;
    if (!world.frontDoor.isOpen) world.frontDoor.interact();
    const hall = world.house.rooms.hallway;
    if (!hall.lit) world.switches.find((s) => s.room === hall)?.interact();
  });
  // Beside the hallway's runner, where mud shows best.
  await game.place({ x: 0.45, z: -1.2, yaw: 0 });
  await game.hold("w", 1070);
  await game.run(() => new Promise((done) => setTimeout(done, 1500)));
  const before = await game.run(() => window.world.tracks.of(window.world.player).length);
  await game.hold("w", 5000);
  const prints = await game.run(() => window.world.tracks.of(window.world.player).map((p) => ({ room: p.room.name, x: +p.at.x.toFixed(2), z: +p.at.z.toFixed(2), mud: +p.mud.toFixed(2), side: p.side })));
  console.log("prints:", JSON.stringify(prints));
  check(prints.length >= 4 && before <= 1, `walking in from the rain leaves bootprints (${before} on the porch, ${prints.length} in)`);
  // A step where there was no room for a print (a door frame) is still a step.
  check(prints.every((p, i) => i === 0 || Math.hypot(p.x - prints[i - 1].x, p.z - prints[i - 1].z) > 0.9 || p.side === -prints[i - 1].side), "left and right in turn");
  check(prints.every((p, i) => i === 0 || p.mud < prints[i - 1].mud), "fainter as the mud wears off");
  // Turned round, looking down the way they came.
  const [, third] = prints;
  await game.place({ x: third.x + 0.1, z: third.z + 1.4, yaw: Math.PI, pitch: 0.55 });
  await game.run(() => new Promise((done) => setTimeout(done, 800)));
  await game.shot(`${out}/boots.png`);
  // The ghost walks in them.
  const trodden = await game.run(() => {
    const { world } = window;
    const prints = world.tracks.of(world.player);
    world.tracks.tread(prints);
    return { all: prints.length, trodden: prints.filter((p) => p.trodden && p.meshes.length > 1).length };
  });
  await game.run(() => new Promise((done) => setTimeout(done, 800)));
  await game.shot(`${out}/trodden.png`);
  // And close, looking down at one, as somebody would who'd noticed.
  await game.place({ x: third.x, z: third.z + 0.75, yaw: Math.PI, pitch: 1.15 });
  await game.run(() => new Promise((done) => setTimeout(done, 600)));
  await game.shot(`${out}/trodden-close.png`);
  check(trodden.trodden === trodden.all, `bare feet put down in every print (${JSON.stringify(trodden)})`);
  // Dried: run the clock on, and they're gone, bare feet and all.
  const left = await game.run(() => {
    const { world } = window;
    for (let i = 0; i < 400; i++) world.clock.update(1);
    return { prints: world.tracks.of(world.player).length, meshes: window.scene.meshes.filter((m) => m.name === "detail-mark" && !m.isDisposed()).length };
  });
  check(left.prints === 0, `dried away in time (${JSON.stringify(left)})`);
  check(game.errors.length === 0, `no errors${game.errors.length ? `: ${game.errors.slice(0, 3).join(" | ")}` : ""}`);
} catch (error) {
  problems.push(String(error));
  console.error(error);
}
console.log(problems.length ? `\n${problems.length} failed` : "\nall passed");
await game.close();
process.exit(problems.length ? 1 : 0);
