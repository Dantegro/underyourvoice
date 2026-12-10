// The fuse board (`fuses.ts`, the `fuse` action): the player in a lit room, the ghost at the board, and the action done. Fails if
// it won't pull it, if the rooms on that circuit aren't all dark with their switches dead, if the carrier isn't on the floor, if
// nothing's noted, if putting it back doesn't light what was lit, or if it would pull it with them at the board. Each site, with
// a picture of the board pulled and put back in out/fuses/.
//
//   node scripts/fuses.mjs [--case 12345] [--site house|motel]
import { mkdirSync } from "node:fs";
import { open } from "./drive.mjs";

const arg = (name, otherwise) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? otherwise : process.argv[i + 1];
};
const failed = [];
const expect = (ok, what) => ok || failed.push(what);
mkdirSync("out/fuses", { recursive: true });

for (const site of arg("site", null) ? [arg("site")] : ["house", "motel"]) {
  const game = await open({ query: `weather=clear&rooms=12&site=${site}`, caseNumber: Number(arg("case", 12345)), lights: "keep" });
  const setUp = (inBoardRoom) =>
    game.run((inBoardRoom) => {
      const { world, ghost } = window;
      const { fuses, player } = world;
      world.hold.stage = 2;
      world.player.enteredAt ??= world.clock.time;
      // In a room on a circuit, its lamp on, or at the board.
      const circuit = fuses.circuits.find((c) => c.rooms.some((r) => r !== fuses.room && world.switches.some((s) => s.room === r))) ?? fuses.circuits[0];
      const room0 = circuit.rooms.find((r) => r !== fuses.room && world.switches.some((s) => s.room === r));
      const room = inBoardRoom ? fuses.room : room0;
      for (const r of circuit.rooms) if (!r.lit) r.setLit(true);
      const cam = player.camera;
      cam.position.set((room.minX + room.maxX) / 2, cam.position.y, (room.minZ + room.maxZ) / 2);
      player.position.copyFrom(cam.position);
      ghost.position.copyFrom(fuses.at);
      ghost.halt();
      return { room: room.name, circuit: circuit.rooms.map((r) => r.name) };
    }, inBoardRoom);
  const perform = () =>
    game.run(() => {
      const { ghost } = window;
      const action = ghost.actions.find((a) => a.name === "fuse");
      const score = action.score(ghost);
      if (score > 0) ghost.perform(action);
      return score;
    });

  const atBoard = await setUp(true);
  expect((await perform()) === 0, `${site}: it pulled the fuse with them at the board`);
  const where = await setUp(false);
  console.log(site, where);
  const score = await perform();
  expect(score > 0, `${site}: it wouldn't pull the fuse`);
  await game.page.waitForTimeout(5000);
  const pulled = await game.run(() => {
    const { world } = window;
    const { fuses } = world;
    const circuit = fuses.out[0];
    if (!circuit) return null;
    // Their switch, tried.
    const room = world.player.room;
    const lamp = world.switches.find((s) => s.room === room);
    lamp?.interact();
    return {
      rooms: circuit.rooms.map((r) => ({ name: r.name, lit: r.lit, dead: r.dead })),
      onFloor: circuit.carrier.position.y,
      triedLit: room.lit,
      note: world.notebook.entries.filter((e) => e.kind === "fuse").at(-1)?.text ?? null,
      label: world.player.byMesh ? [...world.player.byMesh.values()].find((i) => i.mesh.name === "fuse-board")?.label() : null,
    };
  });
  console.log(" pulled:", pulled);
  expect(pulled, `${site}: no circuit is out`);
  expect(pulled?.rooms.every((r) => !r.lit && r.dead), `${site}: not every room on the circuit went dark and dead`);
  expect(pulled?.onFloor < 0.5, `${site}: the carrier isn't on the floor`);
  expect(pulled && !pulled.triedLit, `${site}: their switch still lit the room`);
  expect(pulled?.note, `${site}: nothing noted`);
  expect(pulled?.label === "Put the fuse back", `${site}: the board doesn't offer the fuse: ${pulled?.label}`);

  // To the board, looking at it, and the fuse back.
  await game.run(() => {
    const { world } = window;
    const { fuses, player } = world;
    const cam = player.camera;
    const face = fuses.circuits[0].home;
    // A step back from where it's used, to see it whole.
    cam.position.set(2 * fuses.at.x - face.x, cam.position.y, 2 * fuses.at.z - face.z);
    player.position.copyFrom(cam.position);
    cam.setTarget(face);
    if (!player.flashlightOn) player.toggleFlashlight();
  });
  await game.page.waitForTimeout(600);
  await game.shot(`out/fuses/${site}-pulled.jpg`);
  const back = await game.run(() => {
    const { world } = window;
    const board = [...world.player.byMesh.values()].find((i) => i.mesh.name === "fuse-board");
    const was = world.fuses.circuits.flatMap((c) => c.wasLit.map((r) => r.name));
    board.interact();
    return { was, lit: was.map((n) => world.roomNamed(n)?.lit), out: world.fuses.out.length };
  });
  await game.page.waitForTimeout(600);
  await game.shot(`out/fuses/${site}-back.jpg`);
  console.log(" back:", back);
  expect(back.out === 0, `${site}: still out after it was put back`);
  expect(back.was.length > 0 && back.lit.every(Boolean), `${site}: what was lit didn't come back on`);
  await game.close();
}
if (failed.length) {
  console.log("FAIL");
  for (const f of failed) console.log("  " + f);
  process.exit(1);
}
console.log("ok");
