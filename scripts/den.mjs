// It, in somewhere a person would hide (`den.ts`), put there outright to be looked at or walked past. Needs the dev server.
//
//   node scripts/den.mjs                                under the bedroom's bed, looked at from 2.5 m out, lamp on
//   node scripts/den.mjs --kind curtain --from 1.6,-0.9 behind the shower curtain, from 1.6 m out and 0.9 m to one side
//   node scripts/den.mjs --kind wardrobe --past         walked past with their side to it, for it to take hold of them
//   node scripts/den.mjs --haunting unaware --past      the one that runs when it's come up to
//   node scripts/den.mjs --get-in                       they get in with it there
//   --room <name> picks one of several; --dark the lamp off; --no-torch the flashlight off; --low crouched; --stage 0..3
//
// Writes out/den/<kind>-0-before.png, -1-there.png, then -2.. as they look at it or go by; prints what was written down.
import { mkdirSync } from "node:fs";
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const flag = (name) => args.includes(`--${name}`);
const kind = arg("kind", "bed");
const [out_, aside_] = arg("from", "2.5,0.5").split(",").map(Number);
const out = arg("out", "out/den");
const haunting = arg("haunting", "grieving");
mkdirSync(out, { recursive: true });

const game = await open({ port: Number(arg("port", 5173)), caseNumber: Number(arg("case", 12345)), query: `rooms=12&weather=clear&haunting=${haunting}${arg("site", null) ? `&site=${arg("site")}` : ""}`, calm: false });
const { page } = game;
await page.evaluate(() => window.walkie.skipIntro?.());
const setUp = await page.evaluate(
  async ({ kind, room, lit, torch, stage, out, aside, low, past }) => {
    const { Vector3 } = await import("/src/babylon.ts");
    const { world, ghost: g, scene } = window;
    const { player } = world;
    const spot = world.hides.find((h) => h.kind === kind && (!room || h.room.name === room));
    if (!spot) return { ok: false, why: `nowhere of the kind "${kind}"${room ? ` in the ${room}` : ""}: ${world.hides.map((h) => `${h.kind} in the ${h.room.name}`).join(", ")}` };
    g.halt();
    g.nextDecision = g.nextChance = g.nextMistake = g.nextMishear = world.clock.time + 1e6;
    // Whatever it would do when they come is what it does: the roll is taken out, for the one this was run to see.
    if (past) Math.random = ((random) => () => random() * 0.45)(Math.random);
    world.hold.keepAt(stage);
    for (const r of world.rooms) if (r.lit !== (lit && r === spot.room)) r.setLit(lit && r === spot.room);
    for (const d of world.doors) if (!d.isWide && d.rooms.every((r) => r.name !== "outside")) d.open();
    player.flashlightOn = torch;
    for (let i = 0; i < 40; i++) window.simulate(0.05);
    if (!torch) player.flashlight.intensity = 0;
    const away = spot.front.subtract(spot.eye).multiplyByFloats(1, 0, 1).normalize();
    const across = new Vector3(away.z, 0, -away.x);
    // Going past, they start to one side of it and look along the way they'll walk.
    // As far out as asked, or as far as the room goes.
    let at = spot.front.add(away.scale(0.1));
    for (let far = out; far > 0 && !past; far -= 0.2) {
      const there = spot.front.add(away.scale(far)).addInPlace(across.scale(aside));
      if (spot.room.contains(there) && spot.room.isClear(there, 0.3)) {
        at = there;
        break;
      }
    }
    if (past) at = spot.front.add(across.scale(-2.2)).addInPlace(away.scale(0.1));
    const cam = player.camera;
    cam.position.set(at.x, cam.position.y, at.z);
    const to = past ? at.add(across) : spot.eye;
    cam.rotation.set(past ? 0.1 : Math.atan2(cam.position.y - Math.max(0.2, spot.eye.y), Math.hypot(to.x - at.x, to.z - at.z)) * (kind === "bed" ? 1 : 0), Math.atan2(to.x - at.x, to.z - at.z), 0);
    if (low) player.isCrouched = true;
    for (let i = 0; i < 20; i++) window.simulate(0.05);
    scene.render();
    window.denSpot = spot;
    return { ok: true, where: `${spot.place.where} in the ${spot.room.name} (${spot.room.minX.toFixed(1)}..${spot.room.maxX.toFixed(1)}, ${spot.room.minZ.toFixed(1)}..${spot.room.maxZ.toFixed(1)}), ${Math.hypot(at.x - spot.front.x, at.z - spot.front.z).toFixed(1)} m off`, room: player.room.name };
  },
  { kind, room: arg("room", null), lit: !flag("dark"), torch: !flag("no-torch"), stage: Number(arg("stage", 2)), out: out_, aside: aside_, low: flag("low"), past: flag("past") },
);
if (!setUp.ok) {
  console.log(setUp.why);
  await game.close();
  process.exit(1);
}
console.log(`${setUp.where}, a ${haunting} one, from the ${setUp.room}`);
await page.waitForTimeout(800);
const shot = (label) => page.screenshot({ path: `${out}/${kind}-${label}.png` });
await shot("0-before");
await page.evaluate(() => {
  const g = window.ghost;
  g.denPlan = { spot: window.denSpot, worth: 1 };
  g.den();
  // As it is before it's been looked at, for the first picture: looking makes it draw back within the second.
  const den = g.glimpse;
  const show = den.show;
  den.show = (dt) => show.call(den, dt, false);
  window.denLooks = () => (den.show = show);
});
await page.waitForTimeout(1600);
await shot("1-there");
console.log(await page.evaluate(() => {
  const { glimpse: den, figure } = window.ghost;
  const p = figure.root.position;
  return den.shows ? `  showing: its feet at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}, its head at ${den.head.x.toFixed(2)}, ${den.head.y.toFixed(2)}, ${den.head.z.toFixed(2)}` : "  nothing of it shows";
}));
await page.evaluate(() => window.denLooks());
if (flag("past")) {
  await page.keyboard.down("KeyW");
  for (let i = 2; i < 9; i++) {
    await page.waitForTimeout(450);
    await shot(`${i}`);
    console.log(await page.evaluate(() => `  ${window.world.player.position.x.toFixed(2)}, ${window.world.player.position.z.toFixed(2)}  light aside ${window.world.player.collapse.lightAside.toFixed(2)}, walking ${window.world.player.collapse.walking.toFixed(2)}, it ${window.ghost.glimpse?.kind ?? "gone"}${window.ghost.glimpse?.answer ? `, it means to ${window.ghost.glimpse.answer}` : ""}`));
  }
  await page.keyboard.up("KeyW");
} else if (flag("get-in")) {
  await page.evaluate(() => window.denSpot.interact());
  for (let i = 2; i < 8; i++) {
    await page.waitForTimeout(800);
    await shot(`${i}`);
  }
} else {
  for (let i = 2; i < 8; i++) {
    await page.waitForTimeout(350);
    await shot(`${i}`);
  }
}
await page.waitForTimeout(1200);
console.log((await page.evaluate(() => window.world.notebook.entries.slice(-4).map((e) => `  noted: ${e.text}`))).join("\n") || "  nothing noted");
console.log(await page.evaluate(() => `  it's ${window.ghost.glimpse?.kind ?? "out"}, in the ${window.ghost.room.name}; touches ${window.ghost.touches}`));
console.log((await game.problems()).join("\n") || "no errors");
await game.close();
