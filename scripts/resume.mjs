// A visit left in the middle and taken up again (`src/kept.ts`): plays a few minutes, puts things on the log, the lamps and the
// doors through the game's own objects, keeps it as shutting the window would, then opens the game again with what was kept
// and goes back in. Fails if the title doesn't offer it, anything kept isn't as it was (the night's time, the hold, what's
// taken, every line of the log and what became of it, lamps, doors, where they stood), they don't come round, or anything
// logs an error. Needs the dev server. About a minute.
//
//   npm run resume
//   npm run resume -- --site motel     at the motel or the garage (station): rooms are taken by the house's parts, as kept.ts does
import { mkdirSync, writeFileSync } from "node:fs";
import { open } from "./drive.mjs";

const caseNumber = 12345;
const at = process.argv.indexOf("--site");
const site = at < 0 ? "house" : process.argv[at + 1];
const query = `weather=clear&site=${site}`;
const problems = [];
const first = await open({ caseNumber, play: 3, frozen: true, query, lights: "keep" });
const before = await first.run(async () => {
  const { world, ghost, keeping } = window;
  const { player } = world;
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 0.05) window.simulate(0.05);
  };
  // Into the kitchen, and a while of the night going by.
  const kitchen = world.house.rooms.kitchen;
  player.camera.position.set((kitchen.minX + kitchen.maxX) / 2, player.camera.position.y, (kitchen.minZ + kitchen.maxZ) / 2);
  run(90);
  // What a visit establishes: notes, a call in their name and its being caught, the hold, something taken, lamps and doors.
  world.notebook.addOnceOver({ text: "A door shut upstairs. There is no upstairs", kind: "creep", room: kitchen.name, weight: 2 }, { after: 0 });
  run(20);
  const call = world.testimony.call(ghost);
  run(5);
  world.notebook.addOnceOver({ text: "Somebody walked past the window", kind: "figure", room: kitchen.name, weight: Infinity }, { after: 0 });
  run(1);
  world.log.lineFor(call).struck = true;
  // Played with a heart that isn't one, which is made of functions: they have to come back as the real thing.
  world.log.lineFor(call).imitated = (await import("/src/tape.ts")).imitationNamed("stalls");
  world.log.lines[0].heard = world.log.lines[0].passed = true;
  world.hold.level = 0.5;
  run(30);
  world.taken.add("voice", 1);
  kitchen.setLit(true);
  // A lamp it had killed isn't dead for good once taken up: what brings it back isn't kept.
  const hall = world.house.rooms.hallway;
  hall.setLit(false);
  hall.dead = true;
  const door = world.doors[0];
  if (door.isOpen) door.close();
  else door.open();
  // What dispatch came to believe and promised: giving the time, a tell put right, how unsure it has said it is.
  world.walkie.givesTime = true;
  world.walkie.mended.add("click");
  world.walkie.saidUnsure = 1;
  world.walkie.hasToldEnd = true;
  // What the ghost has settled on this visit: its favourite ways, knock and door, chosen in play, aren't rolled again.
  void ghost.knockPattern;
  void ghost.itsDoor;
  // The statement saved changing under the visit (a line struck on the tape): it's still the house it was built from.
  const { recall, remember } = await import("/src/storage.ts");
  const saved = recall("statement", {});
  remember("statement", { ...saved, standing: [...(saved.standing ?? []), { text: "Nothing here. I'm coming out", from: hall.name, at: "2:10" }] });
  run(10);
  keeping.keep();
  const state = () => ({
    night: world.clock.timeOfNight(),
    hold: [+world.hold.level.toFixed(3), world.hold.stage],
    taken: world.taken.summary,
    lines: world.log.lines.map((l) => `${world.clock.timeOfNight(l.time)} ${l.from} ${l.text} ${Boolean(l.call)} ${l.struck} ${l.passed} ${l.heard} ${l.imitated?.name} ${typeof l.imitated?.thumps}`),
    caught: world.log.caught.length,
    lamps: world.rooms.map((r) => `${r.name} ${r.lit}`),
    doors: world.doors.map((d) => d.isOpen),
    at: [player.position.x, player.position.z].map((v) => +v.toFixed(1)),
    room: player.room.name,
    dispatch: (({ unsureAt, ...rest }) => rest)(world.walkie.keep()),
    built: world.statement.asBuilt.map((s) => s.text),
    ways: (({ answers, ...rest }) => rest)(window.ghost.keepWays()),
  });
  return { state: state(), kept: JSON.parse(localStorage.getItem("under-your-voice.visit")), state_: String(state) };
});
problems.push(...first.errors);
await first.close();
if (!before.kept) problems.push("nothing was kept");
else {
  // For looking at it in a drawn window: `open({ kept: { visit } })` with this.
  mkdirSync("out/resume", { recursive: true });
  writeFileSync("out/resume/kept.json", JSON.stringify(before.kept));
  const again = await open({ caseNumber, play: 4, frozen: true, query, lights: "keep", kept: { visit: before.kept } });
  const after = await again.run((state_) => {
    const { world } = window;
    const title = document.getElementById("file").textContent;
    const wasUnder = world.lost.isOn;
    for (let t = 0; t < 6; t += 0.05) window.simulate(0.05);
    const dead = world.rooms.filter((r) => r.dead).map((r) => r.name);
    return { state: new Function(`const { world } = window; const { player } = world; return (${state_})()`)(), title, wasUnder, stillUnder: world.lost.isOn, another: !document.getElementById("another").hidden, dead };
  }, before.state_);
  problems.push(...again.errors);
  if (!/Still on a call/.test(after.title)) problems.push(`the title doesn't say they're still on a call: "${after.title}"`);
  if (!after.wasUnder) problems.push("they didn't come round on the floor");
  if (after.stillUnder) problems.push("they never got up");
  if (after.dead.length) problems.push(`lamps still dead: ${after.dead.join(", ")}`);
  // The night has gone on by the few seconds it took to come round.
  const [was, is] = [before.state, after.state];
  const minutes = (s) => Number(s.split(":")[0]) * 60 + Number(s.split(":")[1]);
  if (Math.abs(minutes(is.night) - minutes(was.night)) > 1) problems.push(`the night was at ${was.night}, and is at ${is.night}`);
  // The hold goes on from where it was: what it had earned and no stage lost, though the next may come with their coming round.
  if (Math.abs(is.hold[0] - was.hold[0]) > 0.05 || is.hold[1] < was.hold[1]) problems.push(`the hold was ${was.hold}, and is ${is.hold}`);
  for (const key of ["taken", "lines", "caught", "lamps", "doors", "room", "dispatch", "built", "ways"]) if (JSON.stringify(was[key]) !== JSON.stringify(is[key])) problems.push(`${key} was ${JSON.stringify(was[key])}, and is ${JSON.stringify(is[key])}`);
  if (Math.hypot(was.at[0] - is.at[0], was.at[1] - is.at[1]) > 0.5) problems.push(`they were at ${was.at}, and are at ${is.at}`);
  console.log(`kept at ${was.night} in the ${was.room}: hold ${was.hold}, ${was.lines.length} lines, ${was.caught} caught; back at ${is.night} in the ${is.room}`);
  // And ended, it's let go: nothing to go back into.
  const gone = await again.run(() => {
    window.keeping.end();
    return localStorage.getItem("under-your-voice.visit");
  });
  if (gone) problems.push("a visit that's over was still kept");
  await again.close();
}
console.log(problems.length ? `FAIL\n  ${problems.join("\n  ")}` : `ok    a visit left in the middle is taken up as it was (${site})`);
process.exit(problems.length ? 1 : 0);
