// The figure's builds side by side: each of the case builds (`FRAMES` in figure.ts) and somebody small (`SMALL`), standing in a
// lit room 3 m off, from the front and from the side, and walking across. For judging whether each reads as somebody, and as
// somebody else than the rest. Needs the dev server.
//
//   npm run figures                     every build, and small
//   npm run figures -- gaunt small      only these
//   npm run figures -- --dark           lamps off, flashlight on
//
// Writes out/figures/<build>.jpg: front, side, walking, with the room as it is.
import { mkdirSync } from "node:fs";
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const asked = args.filter((a) => !a.startsWith("--"));
const out = "out/figures";
mkdirSync(out, { recursive: true });

const game = await open({ caseNumber: 12345, query: "rooms=12&weather=clear", lights: "keep" });
const { page } = game;
await page.evaluate(() => window.walkie.skipIntro?.());
const names = asked.length ? asked : [...(await page.evaluate(async () => Object.keys((await import("/src/figure.ts")).FRAMES))), "small"];

// Quiet, and the living room lit (or not), with them in its middle looking along it.
await page.evaluate(async (dark) => {
  const { world, ghost: g } = window;
  g.halt();
  g.glimpse = null;
  g.nextDecision = g.nextChance = g.nextMistake = g.nextMishear = world.clock.time + 1e6;
  world.noAttacks = true;
  for (const r of world.rooms) if (r.lit === dark) r.setLit(!dark);
  world.player.flashlightOn = dark;
}, flag("dark"));
await game.place({ room: "living room", at: [0.5, 0.25], face: [0.5, 1], pitch: 0.02 });

for (const name of names) {
  for (const view of ["front", "side", "walking"]) {
    await page.evaluate(async ({ name, view }) => {
      const { figure, world } = window;
      const { FRAMES } = await import("/src/figure.ts");
      const { Vector3 } = await import("/src/babylon.ts");
      figure.hide();
      if (FRAMES[name]) figure.setFrame(FRAMES[name]);
      const cam = world.player.camera;
      const ahead = cam.getDirection(Vector3.Forward());
      ahead.y = 0;
      ahead.normalize();
      const at = new Vector3(cam.position.x, 0, cam.position.z).addInPlace(ahead.scale(3.2));
      figure.root.position.copyFrom(at);
      const toThem = cam.position.subtract(at);
      toThem.y = 0;
      const across = new Vector3(toThem.z, 0, -toThem.x);
      figure.face(view === "front" ? toThem : across);
      figure.stature = 1;
      figure.pose();
      figure.show({ firm: 0.6, small: name === "small" });
      figure.fade(1);
      figure.lit = 0.6;
      window.__walk = null;
      if (view === "walking") {
        const from = at.subtract(across.normalize().scale(1.2));
        let t = 0;
        window.__walk = world.scene.onBeforeRenderObservable.add(() => {
          t += world.scene.getEngine().getDeltaTime() / 1000;
          figure.root.position.copyFrom(from.add(across.normalize().scale(Math.min(2.4, t * 1.2))));
        });
      }
    }, { name, view });
    await page.waitForTimeout(view === "walking" ? 1000 : 500);
    await game.shot(`${out}/${name}-${view}.jpg`);
    await page.evaluate(() => {
      if (window.__walk) window.world.scene.onBeforeRenderObservable.remove(window.__walk);
      window.figure.hide();
    });
  }
  console.log(`${name}: ${out}/${name}-*.jpg`);
}
await game.close();
