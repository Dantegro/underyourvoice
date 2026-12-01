// Dispatch's car from the yard and from a front window: them in it, talking, away (the seat empty, the light left on), the
// headlights flashed, and whether "flash your lights" is offered only with the car in sight. Frames in out/car/. Needs the dev
// server.
//   node scripts/car.mjs [--weather clear]
import { mkdirSync } from "node:fs";
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const at = args.indexOf("--weather");
const weather = at < 0 ? "clear" : args[at + 1];
mkdirSync("out/car", { recursive: true });

const game = await open({ query: `weather=${weather}` });
const { page } = game;
const car = await game.run(() => {
  const c = window.world.car.cabinAt;
  // The front window nearest the car, from just inside it.
  const front = [...window.world.windows].sort((a, b) => a.center.z - b.center.z)[0];
  return { x: c.x, y: c.y, z: c.z, window: front && { x: front.center.x, z: front.center.z } };
});
const facing = (x, z) => Math.atan2(car.x - x, car.z - z);
const menu = () => page.evaluate(() => window.walkie.available().map((c) => c.label));

// The fence right beside it, looking down into the cabin, where how full it looked inside shows most.
const spots = [{ name: "gate", x: 0.5, z: -7.6 }, { name: "fence", x: 4.2, z: -8.2 }, ...(car.window ? [{ name: "window", x: car.window.x, z: car.window.z + 0.6 }] : [])];
for (const spot of spots) {
  const yaw = facing(spot.x, spot.z);
  await game.place({ x: spot.x, z: spot.z, yaw, pitch: 0.06 });
  await page.waitForTimeout(1500);
  console.log(spot.name, "facing the car:", JSON.stringify(await menu()));
  await game.shot(`out/car/${spot.name}-idle.jpg`);
  await game.place({ x: spot.x, z: spot.z, yaw: yaw + Math.PI, pitch: 0.06 });
  await page.waitForTimeout(300);
  console.log(spot.name, "facing away:", JSON.stringify(await menu()));
  await game.place({ x: spot.x, z: spot.z, yaw, pitch: 0.06 });

  await page.evaluate(() => window.walkie.keepCompany());
  await page.waitForTimeout(900);
  await game.shot(`out/car/${spot.name}-talking.jpg`);

  await page.evaluate(() => {
    window.walkie.companyUntil = 0;
    window.walkie.awayUntil = window.world.clock.time + 30;
  });
  await page.waitForTimeout(1200);
  await game.shot(`out/car/${spot.name}-away.jpg`);
  await page.evaluate(() => (window.walkie.awayUntil = 0));
  await page.waitForTimeout(1200);

  await page.evaluate(() => window.world.car.flash());
  for (const ms of [950, 1250, 1450]) {
    await page.waitForTimeout(ms === 950 ? 950 : ms === 1250 ? 300 : 200);
    await game.shot(`out/car/${spot.name}-flash-${ms}.jpg`);
  }
}

// What's heard on the open line, counted rather than listened to.
await page.evaluate(() => {
  window.lifeHeard = [];
  const audio = window.world.audio;
  const was = audio.dispatchLife.bind(audio);
  audio.dispatchLife = (kind, interference) => (window.lifeHeard.push(kind), was(kind, interference));
  window.walkie.keepCompany();
});
await page.waitForTimeout(26000);
console.log("on the line:", JSON.stringify(await page.evaluate(() => window.lifeHeard)));

// Something has left as the player, and it's in the back as they go.
await game.place({ x: spots[0].x, z: spots[0].z, yaw: facing(spots[0].x, spots[0].z), pitch: 0.06 });
await page.evaluate(() => window.world.car.driveOff());
await page.waitForTimeout(1400);
await game.shot("out/car/gate-leaving.jpg");
if (game.errors.length) console.log("errors:", game.errors.slice(0, 5).join("\n  "));
await game.close();
