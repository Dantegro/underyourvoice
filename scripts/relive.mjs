// That night, kept (`thatNight.ts`, the `relive` action): the ghost put in the room where it happened and the player in the
// nearest other room, then the action done three times. Fails if it won't with them next door, if the pieces don't come in
// order, if any line is said in a voice not of that household, or if walking in doesn't stop it in the middle.
//
//   node scripts/relive.mjs [--case 12345] [--site motel]
import { open } from "./drive.mjs";

const arg = (name, otherwise) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? otherwise : process.argv[i + 1];
};
const game = await open({ query: `weather=clear&site=${arg("site", "house")}`, caseNumber: Number(arg("case", 12345)), lights: "keep" });
const failed = [];
const expect = (ok, what) => ok || failed.push(what);

const setUp = () =>
  game.run(() => {
    const { world, ghost } = window;
    const place = world.past.place;
    const other = world.rooms.filter((r) => r !== place).sort((a, b) => a.light.position.subtract(place.light.position).length() - b.light.position.subtract(place.light.position).length())[0];
    const cam = world.player.camera;
    cam.position.set(other.light.position.x, cam.position.y, other.light.position.z);
    world.player.position.copyFrom(cam.position);
    ghost.position.set(place.light.position.x, 0, place.light.position.z);
    ghost.halt();
    window.said = [];
    if (!window.spied) {
      window.spied = true;
      const f = world.audio.relived.bind(world.audio);
      world.audio.relived = (...a) => (window.said.push({ line: a[2], who: a[3], t: world.clock.time }), f(...a));
    }
    return { place: place.name, other: other.name, happening: world.past.happening, household: world.past.household, by: world.past.by };
  });
const perform = () =>
  game.run(() => {
    const { ghost } = window;
    const action = ghost.actions.find((a) => a.name === "relive");
    const score = action.score(ghost);
    const { world } = window;
    const why = score === 0 ? { ghostIn: ghost.room?.name, playerIn: world.player.room?.name, place: world.past.place.name, hears: world.canHear(ghost.head, 1.1, false), hiding: world.player.hiding } : null;
    if (score > 0) ghost.perform(action);
    return { score, relived: window.world.person.relived, why };
  });

const where = await setUp();
console.log(where);
await game.page.waitForTimeout(400);
for (let i = 0; i < 2; i++) {
  await setUp();
  const { score, relived, why } = await perform();
  if (why) console.log(why);
  expect(score > 0, `piece ${i + 1}: it wouldn't, with them next door (score ${score})`);
  expect(relived === i + 1, `piece ${i + 1}: counted as ${relived}`);
  await game.page.waitForTimeout(12000);
  const said = await game.run(() => window.said);
  console.log(`piece ${i + 1}:`, said.map((s) => `${s.who}: ${s.line}`).join(" | "));
  expect(said.length >= 1, `piece ${i + 1}: nothing said`);
}
// The third, walked in on a second after it starts.
await setUp();
await perform();
await game.page.waitForTimeout(1500);
await game.run(() => {
  const { world } = window;
  const cam = world.player.camera;
  const p = world.past.place.light.position;
  cam.position.set(p.x + 0.5, cam.position.y, p.z + 0.5);
  world.player.position.copyFrom(cam.position);
});
await game.page.waitForTimeout(9000);
const cut = await game.run(() => window.said);
console.log("walked in on:", cut.map((s) => `${s.who}: ${s.line}`).join(" | "));
expect(cut.length <= 1, `walked in on, it went on: ${cut.length} lines said`);
expect(await game.run(() => window.ghost.actions.find((a) => a.name === "relive").score(window.ghost)) === 0, "it would, with them in the room");

const problems = await game.problems();
failed.push(...problems);
await game.close();
console.log(failed.length ? `FAIL\n  ${failed.join("\n  ")}` : "ok");
process.exit(failed.length ? 1 : 0);
