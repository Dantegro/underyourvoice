// The lodger's wireless and the patient's hand bell (`overhear`, `toll` in ghostActions.ts): each household's own thing
// answering what they did with it. The household is set to the one whose it is, the stage to the one asked, the ghost put in
// the room with the thing and the player next door, and the answer done. Fails if it won't, if the wrong words come out of
// the wireless, if the bell isn't rung twice, or, in the last stage with the bell in their hand and the ghost beside them, if
// it doesn't ring there. Also that neither answers for another household.
//
//   node scripts/owned.mjs [--case 12345]
import { open } from "./drive.mjs";

const arg = (name, otherwise) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? otherwise : process.argv[i + 1];
};
const game = await open({ query: "weather=clear&rooms=12", caseNumber: Number(arg("case", 12345)), lights: "keep" });
const failed = [];
const expect = (ok, what) => ok || failed.push(what);

/** The ghost with the thing, the player in the nearest other room, the stage and household as asked. */
const setUp = (thing, household, stage) =>
  game.run(([thing, household, stage]) => {
    const { world, ghost } = window;
    world.past.household = household;
    world.hold.stage = stage;
    const at = thing === "radio" ? world.radio.mesh.position : world.items.find((i) => i.mesh.name === "bell").mesh.position;
    const place = world.roomAt(at);
    const other = world.rooms.filter((r) => r !== place).sort((a, b) => a.light.position.subtract(place.light.position).length() - b.light.position.subtract(place.light.position).length())[0];
    const cam = world.player.camera;
    cam.position.set(other.light.position.x, cam.position.y, other.light.position.z);
    world.player.position.copyFrom(cam.position);
    ghost.position.set(place.light.position.x, 0, place.light.position.z);
    ghost.halt();
    window.heard = [];
    if (!window.spied) {
      window.spied = true;
      for (const name of ["overheard", "servantBell"]) {
        const f = world.audio[name].bind(world.audio);
        world.audio[name] = (...a) => (window.heard.push({ name, line: a[2] }), f(...a));
      }
    }
    return { place: place.name, other: other.name };
  }, [thing, household, stage]);
const perform = (name) =>
  game.run((name) => {
    const { ghost } = window;
    const action = ghost.actions.find((a) => a.name === name);
    const score = action.score(ghost);
    if (score > 0) ghost.perform(action);
    return score;
  }, name);

// The wireless, for the lodger's household.
const SAID = "Nothing in the kitchen, dispatch.";
console.log("wireless:", await setUp("radio", "lodger", 1));
await game.run((said) => (window.walkie.lastSent = { text: said, time: window.world.clock.time - 20, answered: false }), SAID);
expect((await perform("overhear")) > 0, "the wireless wouldn't play it back");
await game.page.waitForTimeout(5000);
const overheard = await game.run(() => ({ heard: window.heard, on: window.world.radio.on }));
console.log("  ", overheard);
expect(overheard.heard.some((h) => h.name === "overheard" && h.line === SAID), "their words didn't come out of the wireless");
// Not for another household.
await setUp("radio", "family", 1);
await game.run((said) => (window.walkie.lastSent = { text: said, time: window.world.clock.time - 20, answered: false }), SAID);
expect((await perform("overhear")) === 0, "the wireless answered for the family");

// The bell, for the nurse's household: rung, put back down, answered from where it lies.
console.log("bell:", await setUp("bell", "nurse", 1));
await game.run(() => {
  const { world } = window;
  const bell = world.items.find((i) => i.mesh.name === "bell");
  bell.use();
  world.habits.rungBell.time -= 15;
  window.heard = [];
});
expect((await perform("toll")) > 0, "the bell wasn't rung back");
await game.page.waitForTimeout(1500);
const tolled = await game.run(() => window.heard.filter((h) => h.name === "servantBell").length);
expect(tolled === 2, `the bell rang ${tolled} times, not twice`);
// Held, in the last stage, with it right beside them.
await game.run(() => {
  const { world, ghost } = window;
  world.hold.stage = 3;
  const bell = world.items.find((i) => i.mesh.name === "bell");
  world.player.take(bell);
  bell.use();
  world.habits.rungBell.time -= 15;
  ghost.position.set(world.player.position.x + 0.8, 0, world.player.position.z);
  ghost.halt();
  window.heard = [];
});
expect((await perform("toll")) > 0, "the bell in their hand wasn't rung");
await game.page.waitForTimeout(800);
expect((await game.run(() => window.heard.filter((h) => h.name === "servantBell").length)) === 1, "the bell in their hand didn't ring once");

failed.push(...(await game.problems()));
await game.close();
console.log(failed.length ? `FAIL\n  ${failed.join("\n  ")}` : "ok");
process.exit(failed.length ? 1 : 0);
