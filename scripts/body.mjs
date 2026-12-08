// The officer's own body (`ownBody.ts`) and their legs going (`collapse.ts`), looked at as a player would: looking down at it
// standing, walking, crouched, gone to their knees, on their back, and pushing along the floor on it, then getting up,
// sitting down a wall, and caught by it. Standing, nothing of it shows: it's only there once the legs go. Writes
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

// Backed into a wall: sliding down it to sitting, and up again.
await game.place({ room: "living room", at: [0.5, 0.93], face: [0.5, 0.2], pitch: 0.3 });
await page.waitForTimeout(400);
await page.evaluate(() => {
  const c = window.world.player.collapse;
  c.fall("wall");
  c.heading = window.world.player.camera.rotation.y;
});
await page.waitForTimeout(350);
await shot("wall-sliding");
await page.waitForTimeout(900);
await shot("wall-sat");
// Down at least `DOWN_AT_LEAST` (1.4 s) before getting up is taken.
await page.waitForTimeout(1800);
await game.press("c");
await page.waitForTimeout(1700);
await shot("wall-up");

// Caught: held, the head drawn to its face, shoved back; crouching under it, it bows after them.
await game.place({ room: "living room", at: [0.5, 0.45], face: [0.5, 1], pitch: 0 });
await page.waitForTimeout(500);
await page.evaluate(() => {
  const { world } = window;
  const c = world.player.collapse;
  window.__held = { most: 0, turned: 0, yaw: world.player.camera.rotation.y, light: 0, slow: 1, took: null };
  world.scene.onBeforeRenderObservable.add(() => {
    const h = window.__held;
    h.most = Math.max(h.most, c.held);
    h.turned = Math.max(h.turned, Math.abs(world.player.camera.rotation.y - h.yaw));
    h.light = Math.max(h.light, Math.abs(c.lightAside) + Math.abs(c.lightDown));
    h.slow = Math.min(h.slow, c.walking);
  });
  const ghost = window.ghost;
  ghost.halt();
  window.__held.took = ghost.catchInFront();
});
await page.waitForTimeout(250);
await shot("caught");
await game.press("c");
await page.waitForTimeout(350);
await shot("caught-crouched");
await page.waitForTimeout(1500);
await shot("let-go");
console.log("caught".padEnd(22), JSON.stringify(await page.evaluate(() => window.__held)));
await game.close();
