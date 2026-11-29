// The yard and what's beyond it, from the same spots in a few houses: where the graves, well, tree and scarecrow were put, the
// paint, and whether the edge of the world shows. Frames in out/yard/, named by case and spot. Needs the dev server.
//   node scripts/yard.mjs                       three houses, clear night
//   node scripts/yard.mjs --cases 5 --weather fog
import { mkdirSync } from "node:fs";
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args[at + 1];
};
const cases = Number(arg("cases", "3"));
const weather = arg("weather", "clear");
const SPOTS = [
  { name: "gate", x: 0, z: -7.8, yaw: 0, pitch: -0.05 },
  { name: "front-east", x: 13.5, z: -7.5, yaw: -0.75, pitch: -0.05 },
  { name: "front-west", x: -16.5, z: -7.5, yaw: 0.75, pitch: -0.05 },
  { name: "back-east", x: 13.5, z: 21, yaw: -2.4, pitch: -0.05 },
  { name: "back-west", x: -16.5, z: 21, yaw: 2.4, pitch: -0.05 },
  { name: "edge-east", x: 13.5, z: 8, yaw: Math.PI / 2, pitch: 0 },
  { name: "edge-north", x: -2, z: 21.5, yaw: 0, pitch: 0 },
  { name: "road-west", x: -1, z: -7.8, yaw: -Math.PI / 2, pitch: 0 },
];

mkdirSync("out/yard", { recursive: true });
for (let i = 0; i < cases; i++) {
  const caseNumber = 12345 + i;
  const game = await open({ caseNumber, query: `weather=${weather}` });
  const grounds = await game.run(() => {
    const g = window.world.house.grounds;
    return { graves: [g.graves.x, g.graves.z], well: [g.well.x, g.well.z], tree: g.tree, scarecrow: [g.scarecrow.x, g.scarecrow.z], siding: g.siding };
  });
  console.log(caseNumber, JSON.stringify(grounds));
  for (const spot of SPOTS) {
    await game.place(spot);
    await game.page.waitForTimeout(1200);
    await game.shot(`out/yard/${caseNumber}-${spot.name}.jpg`);
  }
  if (game.errors.length) console.log("  errors:", game.errors.slice(0, 3).join("\n  "));
  await game.close();
}
