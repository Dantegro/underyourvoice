// Being touched (the `touch` action, `touch.ts`): the stage set to working against them, the room dark, the player kept still
// and the ghost put a little behind them, and the action done. Fails if it won't, if it doesn't creep up and touch them (the
// view or light moved, and a note), if it touches them through a lit room or with them walking, or, hidden, if it doesn't lean
// on where they are. Each kind it can be is shown with what was written down.
//
//   node scripts/touch.mjs [--case 12345]
import { open } from "./drive.mjs";

const arg = (name, otherwise) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? otherwise : process.argv[i + 1];
};
const game = await open({ query: "weather=clear&rooms=12", caseNumber: Number(arg("case", 12345)), lights: "keep" });
const failed = [];
const expect = (ok, what) => ok || failed.push(what);

/** The player in the middle of a room, facing along it, the ghost this far behind them, the room lit or not. */
const setUp = (behind, lit, flashlight) =>
  game.run(
    ([behind, lit, flashlight]) => {
      const { world, ghost } = window;
      world.hold.stage = 2;
      const room = world.rooms.find((r) => r.name === "living room") ?? world.rooms[0];
      for (const r of world.rooms) if (r.lit !== (lit && r === room)) r.setLit(lit && r === room);
      if (world.player.flashlightOn !== flashlight) world.player.toggleFlashlight();
      const cam = world.player.camera;
      const [x, z] = [(room.minX + room.maxX) / 2, (room.minZ + room.maxZ) / 2];
      cam.position.set(x, cam.position.y, z);
      cam.rotation.set(0, 0, 0);
      world.player.position.copyFrom(cam.position);
      world.heart.stoppedAt = -Infinity;
      ghost.position.set(x, 0, z - behind);
      ghost.halt();
      world.player.touch.kind = null;
      return room.name;
    },
    [behind, lit, flashlight],
  );
const perform = () =>
  game.run(() => {
    const { ghost } = window;
    const action = ghost.actions.find((a) => a.name === "touch");
    const score = action.score(ghost);
    if (score > 0) ghost.perform(action);
    return score;
  });
const outcome = () =>
  game.run(() => {
    const { world } = window;
    const last = world.notebook.entries.at(-1);
    return { kind: world.player.touch.kind, side: world.player.touch.side, note: last?.kind === "touch" ? last.text : null, ghostAt: [window.ghost.position.x, window.ghost.position.z].map((v) => v.toFixed(2)) };
  });
/** Waits until the touch has come, or the time's gone. */
const touched = async () => {
  for (let i = 0; i < 48; i++) {
    const now = await outcome();
    if (now.kind) return now;
    await game.page.waitForTimeout(250);
  }
  return outcome();
};

// Dark, flashlight off: breathed on.
console.log("dark:", await setUp(2.2, false, false));
expect((await perform()) > 0, "it wouldn't touch them, still in the dark");
const dark = await touched();
console.log("  ", dark);
expect(dark.kind === "breath" || dark.kind === "shoulder", `wrong touch in the dark: ${dark.kind}`);
await game.page.waitForTimeout(2500);
expect((await outcome()).note, "nothing was noted of being touched");

// Flashlight on, room dark: the light pulled down.
console.log("light:", await setUp(2.2, false, true));
const lightScore = await perform();
expect(lightScore > 0, "it wouldn't touch them with only their flashlight");
const light = await touched();
console.log("  ", light);
expect(light.kind === "light", `the light wasn't pulled down: ${light.kind}`);
const pulled = await game.run(() => window.world.player.touch.lightDown);
console.log("   pulled down by", pulled.toFixed(3), "rad");

await game.page.waitForTimeout(4500);
expect(/flashlight|light/.test((await outcome()).note ?? ""), "nothing was noted of the light pulled down");

// Hidden: it leans in on where they are.
const hidden = await game.run(() => {
  const { world, ghost } = window;
  world.player.touch.kind = null;
  if (world.player.flashlightOn) world.player.toggleFlashlight();
  const spot = world.hides.find((h) => h.kind === "wardrobe") ?? world.hides[0];
  world.player.hide(spot);
  ghost.position.set(spot.front.x + 1.8, 0, spot.front.z);
  ghost.halt();
  ghost.felt = 0;
  return spot.place.where;
});
console.log("hidden:", hidden);
const leanScore = await perform();
if (leanScore === 0) console.log("  why not:", await game.run(() => { const { world, ghost } = window; const p = world.player; return { hiding: !!p.hiding, felt: ghost.felt, stage: world.hold.stage, showing: ghost.isShowing, lure: !!ghost.lure, peeping: p.peeping, down: p.collapse.isActive, touch: p.touch.kind, far: p.hiding && Math.hypot(ghost.position.x - p.hiding.spot.front.x, ghost.position.z - p.hiding.spot.front.z) }; }));
expect(leanScore > 0, "it wouldn't lean on where they hid");
const lean = await touched();
console.log("  ", lean);
expect(lean.kind === "lean", `it didn't lean on them: ${lean.kind}`);
await game.run(() => window.world.player.hiding?.letGo?.());

// Lit room: never.
await setUp(2.2, true, false);
expect((await game.run(() => window.ghost.actions.find((a) => a.name === "touch").score(window.ghost))) === 0, "it would touch them in a lit room");

failed.push(...(await game.problems()));
await game.close();
console.log(failed.length ? `FAIL\n  ${failed.join("\n  ")}` : "ok");
process.exit(failed.length ? 1 : 0);
