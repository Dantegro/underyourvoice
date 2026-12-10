// Running a name in the house (`records.ts`): both notices read, then each name given to dispatch to run on the car's terminal.
// Fails if there's nothing to run, if dispatch doesn't go off the air to the screen with them still in the car and the
// terminal working, if what comes back isn't about that name, if both records open (that would say which thing was whose),
// if the call on file doesn't fit what happened to them, or if the ghost's answer for dispatch isn't a lie.
//
//   node scripts/records.mjs [--case 12345]
import { open } from "./drive.mjs";

const arg = (name, otherwise) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? otherwise : process.argv[i + 1];
};
const game = await open({ query: "weather=clear", caseNumber: Number(arg("case", 12345)), lights: "keep" });
const failed = [];
const expect = (ok, what) => ok || failed.push(what);
/** Which happenings each call on file fits, as `records.ts` has them. */
const FITS = {
  "smell nobody could place": ["fire", "drowned", "killed"],
  "light on in one room": ["shut away", "vanished", "drowned"],
  "shouting, then nothing": ["killed", "left", "shut away"],
  "nobody coming to the door": ["vanished", "shut away", "left"],
  "water running": ["drowned", "vanished"],
  "window broken from the inside": ["fire", "killed", "left"],
};

const notices = await game.run(() => {
  const { world } = window;
  world.player.enteredAt ??= world.clock.time;
  window.said = [];
  const f = world.audio.dispatchVoice.bind(world.audio);
  world.audio.dispatchVoice = (line, ...rest) => {
    window.said.push(line);
    return f(line, ...rest);
  };
  for (const find of world.finds.all) if (find.paper.name === "notice") world.finds.read(find);
  world.finds.putDown();
  return world.records.toRun.map((n) => ({ ...n }));
});
console.log("to run:", notices);
expect(notices.length === 2, `${notices.length} names to run, not 2`);

const answers = [];
for (const named of notices) {
  const asked = await game.run(() => {
    const { walkie } = window;
    const choice = walkie.runName();
    if (!choice) return null;
    choice.send();
    return choice.label;
  });
  expect(asked?.includes(named.surname), `the radio didn't offer to run ${named.surname}: ${asked}`);
  // The stand-by line, then dispatch off at the screen.
  let away = null;
  for (let t = 0; t < 40 && !away; t++) {
    await game.page.waitForTimeout(250);
    away = await game.run(() => (window.walkie.isAway && window.world.records.running ? { inCar: window.world.car.driver.isEnabled(false), screen: window.world.car.screen } : null));
  }
  expect(away, `dispatch never went off to run ${named.surname}`);
  await game.page.waitForTimeout(1500);
  const screen = await game.run(() => window.world.car.screen);
  expect(away?.inCar, "dispatch left the car to run a name, not sat at the terminal");
  expect(screen > 0.5, `the terminal isn't working while the name's run (${screen})`);
  const lie = await game.run(() => window.world.records.falseAnswer(window.world.records.running.stay));
  // Back now, with it.
  await game.run(() => (window.walkie.awayUntil = window.walkie.now));
  let answer = null;
  for (let t = 0; t < 40 && !answer; t++) {
    await game.page.waitForTimeout(250);
    answer = await game.run(() => window.world.records.runs.at(-1)?.answer ?? null);
  }
  console.log(named.surname, named.happening, "->", answer, "| lie:", lie);
  expect(answer?.includes(named.surname), `what came back isn't about ${named.surname}: ${answer}`);
  answers.push({ named, answer, lie });
}

const opened = answers.filter((a) => a.answer && !/flagged|restricted/.test(a.answer));
expect(opened.length === 1, `${opened.length} records opened, not 1`);
for (const { named, answer, lie } of opened) {
  const call = Object.keys(FITS).find((c) => answer.includes(c));
  expect(call && FITS[call].includes(named.happening), `the call on file for ${named.surname} (${call}) doesn't fit ${named.happening}`);
  const told = Object.keys(FITS).find((c) => lie.includes(c));
  expect(!told || !FITS[told].includes(named.happening), `the ghost's answer told the truth: ${lie}`);
}
await game.close();
if (failed.length) {
  console.log("FAIL");
  for (const f of failed) console.log("  " + f);
  process.exit(1);
}
console.log("ok");
