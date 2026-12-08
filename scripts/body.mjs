// The officer's own body (`ownBody.ts`) and their legs going (`collapse.ts`), looked at as a player would: looking down at it
// standing, walking, crouched, gone to their knees, on their back, and pushing along the floor on it, then getting up, and
// running into a wall. Writes
// out/body/<n>-<what>.jpg and prints how the eyes and the floor stood at each. Needs the dev server.
//
//   npm run body             all of it, in the living room with the lamp on
//   npm run body -- --dark   lamps off, flashlight on
import { mkdirSync } from "node:fs";
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const dark = args.includes("--dark");
const out = "out/body";
mkdirSync(out, { recursive: true });

const game = await open({ caseNumber: 12345, query: "rooms=12&weather=clear", lights: "keep" });
const { page } = game;
await page.evaluate(() => window.walkie.skipIntro?.());
await page.evaluate((dark) => {
  const { world, ghost: g } = window;
  g.halt();
  g.nextDecision = g.nextChance = g.nextMistake = g.nextMishear = world.clock.time + 1e6;
  world.noAttacks = true;
  for (const r of world.rooms) if (r.lit === dark) r.setLit(!dark);
  world.player.flashlightOn = true;
}, dark);
await game.place({ room: "living room", at: [0.5, 0.3], face: [0.5, 1], pitch: 0.02 });
await page.waitForTimeout(600);

let n = 0;
const state = () => page.evaluate(() => {
  const { player } = window.world;
  const c = player.collapse;
  return { eyes: +player.camera.position.y.toFixed(2), floor: +player.floor.toFixed(2), phase: c.phase, kind: c.kind, share: +c.share.toFixed(2) };
});
const shot = async (what) => {
  await game.shot(`${out}/${String(++n).padStart(2, "0")}-${what}.jpg`);
  console.log(what.padEnd(22), JSON.stringify(await state()));
};
const pitch = (p) => page.evaluate((p) => (window.world.player.camera.rotation.x = p), p);

await pitch(0.9);
await page.waitForTimeout(300);
await shot("standing-down");
await pitch(0.55);
await page.waitForTimeout(300);
await shot("standing-half");
await pitch(1.2);
await game.hold("w", 900);
await shot("walking-down");
await pitch(0.9);
await game.press("c");
await page.waitForTimeout(700);
await shot("crouched");
await game.press("c");
await page.waitForTimeout(700);

// To the knees.
await pitch(0.3);
await page.evaluate(() => window.world.player.collapse.fall("knees"));
await page.waitForTimeout(250);
await shot("knees-going");
await page.waitForTimeout(900);
await pitch(0.8);
await page.waitForTimeout(200);
await shot("knees-down");
await page.waitForTimeout(800);
await game.press("c");
await page.waitForTimeout(500);
await shot("knees-rising");
await page.waitForTimeout(1200);

// Onto the back.
await pitch(0.1);
await page.evaluate(() => window.world.player.collapse.fall("back"));
await page.waitForTimeout(300);
await shot("back-staggering");
await page.waitForTimeout(350);
await shot("back-falling");
await page.waitForTimeout(800);
await shot("back-down");
await pitch(0.15);
await page.waitForTimeout(200);
await shot("back-looking-ahead");
await page.waitForTimeout(800);
await page.keyboard.down("s");
await page.waitForTimeout(500);
await shot("back-pushing-away");
await page.waitForTimeout(900);
await page.keyboard.up("s");
await page.keyboard.down("w");
await page.waitForTimeout(700);
await shot("back-toward-feet");
await page.keyboard.up("w");
await game.press("c");
await page.waitForTimeout(700);
await shot("back-rising");
await page.waitForTimeout(1600);
await shot("up-again");

// Running into the far wall: the head snaps back and the run's broken.
await game.place({ room: "living room", at: [0.5, 0.55], face: [0.5, 1], pitch: 0.05 });
await page.waitForTimeout(400);
await page.evaluate(() => {
  const c = window.world.player.collapse;
  window.__jolt = { most: 0, stride: 1 };
  const watch = () => {
    window.__jolt.most = Math.min(window.__jolt.most, c.kickPitch);
    window.__jolt.stride = Math.min(window.__jolt.stride, c.stride);
  };
  window.world.scene.onBeforeRenderObservable.add(watch);
});
await page.keyboard.down("Shift");
await page.keyboard.down("w");
await page.waitForTimeout(2200);
await shot("into-wall");
await page.keyboard.up("w");
await page.keyboard.up("Shift");
console.log("wall".padEnd(22), JSON.stringify(await page.evaluate(() => window.__jolt)));
await game.close();
