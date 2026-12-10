// What shows of it with no figure, and its way of leaving, staged to be looked at. Needs the dev server.
//
//   node scripts/weight.mjs                       it sits on the bed (`sit`): before, down, and coming back as it gets up
//   node scripts/weight.mjs --kind sofa           on the sofa
//   node scripts/weight.mjs --what sill           its feet in the light under a shut door (`sill`), from the dark side
//   node scripts/weight.mjs --what off            seen standing through a doorway, it walks out of sight (`walkOff`)
//   --room "living room"   --site motel   --case 12345   --from 3 (metres off)
//
// Writes out/weight/<what>-<n>.png, and prints what it measured.
import { mkdirSync } from "node:fs";
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const what = arg("what", "sit");
const kind = arg("kind", "bed");
const from = Number(arg("from", 2.6));
const side = Number(arg("side", 0.8));
const out = "out/weight";
mkdirSync(out, { recursive: true });

const site = arg("site", "house");
const game = await open({ port: Number(arg("port", 5173)), caseNumber: Number(arg("case", 12345)), query: `rooms=12&weather=clear&site=${site}` });
const { page } = game;
await page.evaluate(() => window.walkie.skipIntro?.());
const shot = (n) => page.screenshot({ path: `${out}/${what}${what === "sit" ? `-${kind}` : ""}-${n}.png` });

// What's to be looked at, and from where.
const staged = await page.evaluate(
  async ({ what, kind, from, side, roomName }) => {
    const { Vector3 } = await import("/src/babylon.ts");
    const { world, ghost: g } = window;
    g.halt();
    g.nextDecision = g.nextChance = g.nextMistake = g.nextMishear = world.clock.time + 1e6;
    world.noAttacks = true;
    const light = (on) => {
      for (const r of world.rooms) if (r.lit !== on.includes(r)) r.setLit(on.includes(r));
    };
    const toward = (a, b, far) => a.add(b.subtract(a).normalize().scale(far));
    if (what === "sit") {
      const seat = g.weight.seats.find((s) => s.kind === kind && (!roomName || s.room.name === roomName));
      if (!seat) return { error: `no ${kind} to sit on (${g.weight.seats.map((s) => `${s.kind} in ${s.room.name}`).join(", ")})` };
      light([seat.room]);
      const flat = new Vector3(seat.at.x, 0, seat.at.z);
      const eye = toward(flat, seat.front, from);
      // Not into the wall, in a small room.
      const r = seat.room;
      eye.set(Math.min(r.maxX - 0.5, Math.max(r.minX + 0.5, eye.x + side)), 0, Math.min(r.maxZ - 0.5, Math.max(r.minZ + 0.5, eye.z + side)));
      window.staged = { seat };
      return { x: eye.x, z: eye.z, yaw: Math.atan2(seat.at.x - eye.x, seat.at.z - eye.z), pitch: 0.42, within: seat.room.name };
    }
    const door = world.doors.find((d) => !d.isWide && d.rooms[0] !== d.rooms[1] && (!roomName || d.rooms.some((r) => r.name === roomName)));
    // Seen from the passage into the room, if one of the two is a passage: it needs room to either side to walk off.
    const narrow = (r) => Math.min(r.maxX - r.minX, r.maxZ - r.minZ) < 3;
    const here = what === "off" ? (door.rooms.find(narrow) ?? door.rooms[0]) : (door.rooms.find((r) => r.name === roomName) ?? door.rooms[0]);
    const there = door.rooms.find((r) => r !== here);
    // Straight through the doorway, from this side of it.
    const { shutAngle, point } = door.spec;
    const across = new Vector3(Math.cos(shutAngle), 0, -Math.sin(shutAngle));
    if (((there.minX + there.maxX) / 2 - point.x) * across.x + ((there.minZ + there.maxZ) / 2 - point.z) * across.z < 0) across.scaleInPlace(-1);
    // As far back as asked, but still in this room: a narrow one would otherwise put them in the room beyond it.
    let back = from;
    while (back > 0.8 && !here.contains(new Vector3(point.x, 0, point.z).subtract(across.scale(back + 0.3)))) back -= 0.1;
    const eye = new Vector3(point.x, 0, point.z).subtract(across.scale(back));
    window.staged = { door, here, there, stands: new Vector3(point.x, 0, point.z).add(across.scale(1.6)) };
    if (what === "sill") {
      light([there]);
      door.standAs(false);
      return { x: eye.x, z: eye.z, yaw: Math.atan2(door.center.x - eye.x, door.center.z - eye.z), pitch: 0.3, within: here.name, beyond: there.name };
    }
    light([there]);
    door.standAs(true);
    return { x: eye.x, z: eye.z, yaw: Math.atan2(door.center.x - eye.x, door.center.z - eye.z), pitch: 0.05, within: here.name, beyond: there.name };
  },
  { what, kind, from, side, roomName: arg("room", "") },
);
if (staged.error) {
  console.log(staged.error);
  await game.close();
  process.exit(1);
}
await page.evaluate(() => {
  for (let i = 0; i < 40; i++) window.simulate(0.05);
  window.world.player.flashlight.intensity = 0;
});
await game.place(staged);
await page.waitForTimeout(1500);
await shot(0);

if (what === "sit") {
  await page.evaluate(() => window.ghost.sitNow(window.staged.seat));
  for (const [n, wait] of [[1, 250], [2, 900]]) {
    await page.waitForTimeout(wait);
    await shot(n);
  }
  const down = await page.evaluate(() => ({ depth: window.ghost.weight.depth, points: window.ghost.weight.pressed.reduce((n, p) => n + p.index.length, 0) }));
  console.log(`${kind} in ${staged.within}: ${down.points} points of cloth under it, ${down.depth.toFixed(2)} of the way down`);
  await page.evaluate(() => {
    const g = window.ghost;
    if (!g.sitting) throw new Error(`it had got up already: at ${g.position.x.toFixed(2)}, ${g.position.z.toFixed(2)}, they ${g.playerDistance.toFixed(2)} m off`);
    g.sitting.until = 0;
  });
  for (const [n, wait] of [[3, 900], [4, 2400]]) {
    await page.waitForTimeout(wait);
    await shot(n);
  }
  console.log(`back up: ${(await page.evaluate(() => window.ghost.weight.depth)).toFixed(2)}`);
} else if (what === "sill") {
  const planned = await page.evaluate(() => {
    const g = window.ghost;
    const plan = g.planSill();
    if (plan) g.sillNow(plan);
    if (plan) return { same: plan.door === window.staged.door };
    // What ruled the faced door out.
    const { world } = window;
    const { door, there } = window.staged;
    const { player } = world;
    const foot = door.center.clone();
    foot.y = 0.02;
    return { why: { open: door.isOpen, gap: +door.gap.toFixed(3), wide: door.isWide, here: player.room.name, theirs: door.rooms.includes(player.room), lit: +there.shining.toFixed(2), dark: +player.room.shining.toFixed(2), far: +Math.hypot(player.position.x - foot.x, player.position.z - foot.z).toFixed(2), sight: player.hasLineOfSight(foot) } };
  });
  console.log(planned.why ? `no door to stand behind was found: ${JSON.stringify(planned.why)}` : `stood behind the door to ${staged.beyond}${planned.same ? "" : " (another door than the one faced)"}`);
  if (planned.why) process.exitCode = 1;
  await page.waitForTimeout(1200);
  await shot(1);
  await page.evaluate(() => window.ghost.atSill && (window.ghost.atSill.until = 0));
  await page.waitForTimeout(700);
  await shot(2);
} else {
  const went = await page.evaluate(() => {
    const { world, ghost: g } = window;
    g.position.copyFrom(window.staged.stands);
    g.manifest();
    window.stagedAt = g.position.clone();
    return world.player.canSee(g.head);
  });
  await page.waitForTimeout(500);
  await shot(1);
  const off = await page.evaluate(() => {
    const g = window.ghost;
    const random = Math.random;
    Math.random = () => 0;
    g.seenFor = 1;
    g.vanish();
    Math.random = random;
    return g.walkingOff ? { far: Math.hypot(g.walkingOff.to.x - g.position.x, g.walkingOff.to.z - g.position.z) } : null;
  });
  console.log(`seen standing: ${went}; ${off ? `walks ${off.far.toFixed(1)} m out of sight` : "nowhere out of sight to walk to: the lights went"}`);
  for (let n = 2; n < 7; n++) {
    await page.waitForTimeout(280);
    await shot(n);
  }
  console.log(`still drawn after: ${await page.evaluate(() => window.ghost.manifested)}`);
}
console.log((await game.problems()).join("\n") || "no errors");
await game.close();
