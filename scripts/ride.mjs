// The drive there (src/ride.ts): driven through dispatch's opening and the mic check, parked at the gate, and out at the door.
// Fails if they're not in the car while the opening's said, if the terminal can't be read (its face has to be the brightest
// thing looked at), if the keys for walking about do anything in the car, if pulling up doesn't put them at the gate with the
// door theirs, if getting out doesn't put them at the door with their light on, or if they can't then walk in. Frames of each part go in out/ride/, to be looked at.
//
//   node scripts/ride.mjs [--site motel|station] [--weather rain] [--case 12345] [--look]
import { mkdirSync } from "node:fs";
import { open } from "./drive.mjs";

const arg = (name, otherwise) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? otherwise : process.argv[i + 1];
};
const site = arg("site", "house");
const weather = arg("weather", "rain");
const out = "out/ride";
mkdirSync(out, { recursive: true });
const name = (part) => `${out}/${site}-${weather}-${part}.jpg`;

const game = await open({ query: `drive&site=${site}&weather=${weather}`, caseNumber: Number(arg("case", 12345)), intro: true, lights: "keep" });
const failed = [];
const expect = (ok, what) => ok || failed.push(what);
const state = () => game.run(() => ({ state: window.ride.state, on: window.ride.isOn, unlocked: window.world.frontDoor.unlocked, seated: window.world.player.isSeated, light: window.world.player.flashlightOn, opening: window.walkie.isOpening }));

await game.page.waitForTimeout(3000);
// `--look`: only dispatch, as they're seen from the seat and then lit up to judge the model by, and no more of the drive.
if (process.argv.includes("--look")) {
  await game.turn(-1.1);
  await game.shot(name("look-1"));
  await game.run(() => (window.ride.cabin.emissiveColor.setAll(1), (window.ride.update = () => window.ride.sit())));
  for (const [i, by] of [0, -0.35, 0.75].entries()) {
    await game.turn(by);
    await game.page.waitForTimeout(300);
    await game.shot(name(`look-${i + 2}`));
  }
  await game.close();
  process.exit(0);
}
let s = await state();
expect(s.on && s.seated && s.state === "driving", `in the car and driving as it starts: ${JSON.stringify(s)}`);
const ahead = await game.sample();
await game.shot(name("1-ahead"));
// Sat there, the keys for walking about do nothing: no radio to key or switch off, no light, no calling out, no walking.
const fov = await game.run(() => window.world.player.camera.fov);
for (const key of ["t", "r", "f", "v"]) await game.press(key);
await game.hold("w", 400);
const sat = await game.run(() => ({ radio: window.walkie.open, on: window.walkie.isOn, light: window.world.player.flashlightOn, calling: window.world.calling?.isOpen ?? false, state: window.ride.state }));
expect(!sat.radio && sat.on !== false && !sat.light && !sat.calling && sat.state === "driving", `the keys do nothing in the car: ${JSON.stringify(sat)}`);
// Across at dispatch, driving: on their left, a left-hand drive.
await game.turn(-1.1);
await game.shot(name("2-dispatch"));
// Down at the terminal, which comes up to be read.
await game.turn(0.62, { up: -0.42 });
await game.page.waitForTimeout(1200);
const reading = await game.sample();
await game.shot(name("3-terminal"));
expect(reading.middle > 0.04 && ahead.brightness > 0.02, `the road ahead shows, and the terminal is lit enough to read: ${ahead.brightness}, ${reading.middle}`);
const rows = await game.run(() => window.ride.rows);
expect(rows.length >= 7 && rows.every((r) => r.length <= 30), `the terminal's rows fit: ${JSON.stringify(rows)}`);
console.log(rows.join("\n"));
// Behind, at the bars and the back seat, and back to the road.
// Over the left shoulder, past dispatch's seat: from the right, the cage is behind their own headrest.
await game.turn(-2.0, { up: 0.42 });
await game.shot(name("4-behind"));
await game.turn(2.45);

// Pulled up once the mic check's done.
const began = Date.now();
while ((s = await state()).state !== "parked" && Date.now() - began < 120_000) await game.page.waitForTimeout(500);
expect(s.state === "parked" && s.unlocked && s.seated, `parked with the door theirs once the mic check's done: ${JSON.stringify(s)}`);
console.log(`drove for ${((Date.now() - began) / 1000 + 12).toFixed(0)} s, at ${ahead.fps} frames a second`);
await game.page.waitForTimeout(2500);
// What the place does as they pull up, from where the ghost is and what it is: often nothing.
console.log(`at the gate: ${await game.run(() => window.ride.atGate?.what ?? "nothing")}`);
const parked = await game.sample();
expect(Math.abs(parked.x - 4.6) < 1.5, `parked where dispatch's car is: x ${parked.x}, z ${parked.z}`);
await game.shot(name("5-parked"));
// The place, out of their own window: pulled in on the right.
await game.turn(1.25);
await game.page.waitForTimeout(400);
await game.shot(name("6-the-place"));
// Again once the place has done whatever it does as they pull up, if anything.
if (await game.run(() => window.ride.atGate !== null)) {
  // Turned to the window it's in.
  const by = await game.run(() => {
    const { camera } = window.world.player;
    const { x, z } = window.ride.atGate.window;
    const want = Math.atan2(x - camera.position.x, z - camera.position.z);
    const turn = want - camera.rotation.y;
    return Math.atan2(Math.sin(turn), Math.cos(turn));
  });
  await game.turn(by);
  await game.page.waitForFunction(() => window.ride.atGate.done, null, { timeout: 12000 }).catch(() => {});
  await game.page.waitForTimeout(900);
  await game.shot(name("6-the-place-after"));
  await game.turn(-by);
}
// And dispatch, sat back now, hands off the wheel, looking past them at it.
await game.turn(-2.35);
await game.page.waitForTimeout(400);
await game.shot(name("6-marsh"));
await game.turn(1.1);
// Offered once dispatch has said what they're there for.
await game.page.waitForFunction(() => /Get out/.test(document.getElementById("prompt").textContent) && !document.getElementById("prompt").hidden, null, { timeout: 40000 }).catch(() => {});
const prompt = await game.run(() => document.getElementById("prompt").textContent);
expect(/Get out/.test(prompt), `asked whether to get out: "${prompt}"`);

await game.run(() => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", key: "e", bubbles: true })));
await game.run(() => window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE", key: "e", bubbles: true })));
await game.page.waitForTimeout(4000);
s = await state();
const stood = await game.sample();
await game.shot(name("7-out"));
expect(!s.on && !s.seated && s.light, `out of the car with their light on: ${JSON.stringify(s)}`);
expect(stood.room === "outside" && Math.abs(stood.z) < 9, `standing at the door: ${JSON.stringify(stood)}`);
expect(await game.run(() => window.world.car.meshes.some((m) => m.isEnabled())), "dispatch's car is back at the gate");
const after = await game.run(() => window.world.player.camera.fov);
expect(Math.abs(after - fov) < 1e-6, `their view is as wide as it was before the terminal: ${fov} then ${after}`);
// The car they got out of, from the door: the same inside, behind dark glass.
await game.turn(Math.PI);
await game.page.waitForTimeout(600);
await game.shot(name("8-the-car"));
await game.turn(Math.PI);
// And in at the front door, on their own feet.
// Until the door's offered, not for a fixed time: how far a second's walking takes them changes with the walk.
// The door's own "Open", not a window's beside it.
// Turned to face it, as a player would: the garage's isn't straight ahead of the car as the house's and the motel's are.
const toDoor = await game.run(() => {
  const { player, frontDoor } = window.world;
  const { x, z } = frontDoor.mesh.getAbsolutePosition();
  const want = Math.atan2(x - player.position.x, z - player.position.z);
  const turn = want - player.camera.rotation.y;
  return Math.atan2(Math.sin(turn), Math.cos(turn));
});
if (Math.abs(toDoor) > 0.05) await game.turn(toDoor);
const offered = () => game.run(() => !document.getElementById("prompt").hidden && /\] Open$/.test(document.getElementById("prompt").textContent.trim()));
for (let i = 0; i < 20 && !(await offered()); i++) await game.hold("w", 400);
// Pressed once it's offered, and walked through once it's open: at a slow frame rate either can come a frame or two late, and
// a press before it or a walk into the door as it swings failed the check with nothing wrong (2026-12-10).
await game.page.waitForFunction(() => !document.getElementById("prompt").hidden && /Open/.test(document.getElementById("prompt").textContent), null, { timeout: 5000 }).catch(() => {});
const atDoor = await game.run(() => {
  const { player, frontDoor } = window.world;
  return { x: +player.position.x.toFixed(2), z: +player.position.z.toFixed(2), prompt: document.getElementById("prompt").hidden ? null : document.getElementById("prompt").textContent, open: frontDoor.isOpen, locked: frontDoor.isLocked };
});
await game.press("e");
await game.page.waitForFunction(() => window.world.frontDoor.isOpen, null, { timeout: 5000 }).catch(() => {});
await game.page.waitForTimeout(900);
for (let i = 0; i < 20 && !(await game.run(() => window.world.player.enteredAt !== null)); i++) await game.hold("w", 400);
const inside = await game.run(() => ({ entered: window.world.player.enteredAt !== null, room: window.world.roomAt(window.world.player.position)?.name, x: +window.world.player.position.x.toFixed(2), z: +window.world.player.position.z.toFixed(2), indoors: window.world.isIndoors(window.world.player.position), open: window.world.frontDoor.isOpen }));
await game.shot(name("9-inside"));
expect(inside.entered, `walked in at the front door: ${JSON.stringify(inside)}, at the door ${JSON.stringify(atDoor)}`);

for (const problem of await game.problems()) failed.push(problem);
await game.close();
if (failed.length) {
  console.error(`ride FAILED (${site}, ${weather}):\n  ${failed.join("\n  ")}`);
  process.exit(1);
}
console.log(`ride ok (${site}, ${weather}): frames in ${out}/`);
