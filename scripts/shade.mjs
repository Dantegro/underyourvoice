// Its shadow with nothing seen to throw it (`shade.ts`), put on at an exact place to be looked at: the lamp on, the player stood
// in one part of a room and it in another, with pictures before, of it standing, and as it goes. Needs the dev server.
//
//   node scripts/shade.mjs                                  the living room, from one corner, it halfway out from the lamp
//   node scripts/shade.mjs --room kitchen --at 0.3,0.3      where it stands, as shares of the room's width and depth
//   node scripts/shade.mjs --to 0.7,0.3 --form darts        going from --at to --to, slowly ("drifts") or gone past ("darts")
//   node scripts/shade.mjs --form searches --to 0.7,0.3    as it is while it looks for them: walked from --at to --to, then stood
//   node scripts/shade.mjs --eye 0.9,0.9 --face 0.2,0.2     where they stand and look, the same way; --torch for the flashlight on
//
// Writes out/shade/<room>-0-before.png, -1-there.png, and -2.. as it goes; prints how much darker the picture is with it.
import { mkdirSync } from "node:fs";
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const pair = (name, fallback) => arg(name, fallback).split(",").map(Number);
const room = arg("room", "living room");
const form = arg("form", "stands");
const at = pair("at", "0.3,0.35");
const to = pair("to", form === "stands" ? at.join(",") : "0.3,0.75");
const eye = pair("eye", "0.88,0.88");
const face = pair("face", "0.2,0.3");
const out = arg("out", "out/shade");
mkdirSync(out, { recursive: true });

const game = await open({ port: Number(arg("port", 5173)), caseNumber: Number(arg("case", 12345)), query: arg("query", "rooms=12&weather=clear") });
const { page } = game;
await page.evaluate(() => window.walkie.skipIntro?.());
await page.evaluate(
  ({ room, torch }) => {
    const { world, ghost: g } = window;
    g.halt();
    g.nextDecision = g.nextChance = g.nextMistake = g.nextMishear = world.clock.time + 1e6;
    world.noAttacks = true;
    for (const r of world.rooms) if (r.lit !== (r.name === room)) r.setLit(r.name === room);
    world.player.flashlightOn = torch;
    for (let i = 0; i < 30; i++) window.simulate(0.05);
    if (!torch) world.player.flashlight.intensity = 0;
  },
  { room, torch: args.includes("--torch") },
);
await game.place({ room, at: eye, face, pitch: Number(arg("pitch", 0.18)) });
await page.waitForTimeout(1500);
const name = room.replace(/ /g, "-");
const shot = (label) => page.screenshot({ path: `${out}/${name}-${label}.png` });
const light = async () => (await game.sample()).brightness;
await shot("0-before");
const before = await light();
await page.evaluate(
  async ({ room, form, at, to }) => {
    const { Vector3 } = await import("/src/babylon.ts");
    const { world, ghost: g } = window;
    const r = world.rooms.find((r) => r.name === room);
    const point = ([x, z]) => new Vector3(r.minX + (r.maxX - r.minX) * x, 0, r.minZ + (r.maxZ - r.minZ) * z);
    if (form === "searches") {
      // Walked there at its pace, by the same call the ghost makes each frame of a search.
      const [from, end] = [point(at), point(to)];
      let t = 0;
      window.scene.onBeforeRenderObservable.add(() => {
        const dt = window.scene.getEngine().getDeltaTime() / 1000;
        t = Math.min(1, t + (dt * 0.9) / Vector3.Distance(from, end));
        g.shade.follow(Vector3.Lerp(from, end, t), r, dt);
      });
      return;
    }
    g.shadeNow({ room: r, form, from: point(at), to: point(to), middle: point(at), inCorner: false });
    // Stood for as long as it takes to look.
    if (form === "stands") [g.shade.stays, g.shade.staredAway] = [6, 99];
  },
  { room, form, at, to },
);
await page.waitForTimeout(form === "darts" ? 120 : 1100);
await shot("1-there");
console.log(`${room}, ${form}: the picture ${(before).toFixed(4)} before, ${(await light()).toFixed(4)} with it`);
for (let i = 2; i < (form === "stands" ? 3 : 7); i++) {
  await page.waitForTimeout(form === "darts" ? 150 : 600);
  await shot(`${i}`);
}
console.log((await game.problems()).join("\n") || "no errors");
await game.close();
