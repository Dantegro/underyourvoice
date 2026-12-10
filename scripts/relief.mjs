// County taking the channel from Marsh (`relief.ts`, `updateRelief` in walkie.ts): put on at once, then watched. Fails if
// Marsh doesn't hand over in Marsh's voice, if the county desk doesn't come on in its own, if the car lights up while county
// talks, if the ghost as dispatch then isn't Marsh saying they stayed on, if county asked about it doesn't say Marsh is off the
// air, or if Marsh isn't back, in Marsh's voice, when county's time is up.
//
//   node scripts/relief.mjs [--case 12345]
import { open } from "./drive.mjs";

const arg = (name, otherwise) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? otherwise : process.argv[i + 1];
};
const game = await open({ query: "weather=clear", caseNumber: Number(arg("case", 12345)), lights: "keep" });
const failed = [];
const expect = (ok, what) => ok || failed.push(what);
const said = () => game.run(() => window.said);
/** Seconds of game time, waiting till something's been said that matches. */
const waitFor = async (match, seconds = 40) => {
  for (let t = 0; t < seconds * 4; t++) {
    const found = (await said()).find((s) => new RegExp(match).test(s.line));
    if (found) return found;
    await game.page.waitForTimeout(250);
  }
  return null;
};

await game.run(() => {
  const { world, walkie } = window;
  window.said = [];
  const f = world.audio.dispatchVoice.bind(world.audio);
  world.audio.dispatchVoice = (line, duration, uneven, interference, desk) => {
    window.said.push({ line, impostor: uneven === 0, desk: desk ?? "marsh", carLit: false, at: world.clock.time, takes: duration });
    setTimeout(() => (window.said.at(-1).carLit = walkie.isMarshTalking), 300);
    return f(line, duration, uneven, interference, desk);
  };
  walkie.relief.after = 0;
  world.player.enteredAt ??= world.clock.time;
});

const handing = await waitFor("County wants|putting you through");
expect(handing, "Marsh never handed over");
expect(handing?.desk === "marsh" && !handing?.impostor, `Marsh handed over in the wrong voice: ${JSON.stringify(handing)}`);
const taking = await waitFor("County desk|County to the car");
expect(taking, "county never came on");
expect(taking?.desk === "county", `county came on in the wrong voice: ${JSON.stringify(taking)}`);
// Marsh is let finish before county keys up.
expect(!handing || !taking || taking.at >= handing.at + handing.takes, `county cut Marsh off: ${handing?.at} + ${handing?.takes} > ${taking?.at}`);
await game.page.waitForTimeout(800);
expect((await said()).find((s) => s === taking || s.line === taking?.line)?.carLit === false, "the car lit up while county talked");
console.log("handed over:", handing?.line, "/", taking?.line);

// The ghost, as dispatch, while county has them: Marsh, saying they stayed.
await game.run(() => {
  const { walkie } = window;
  walkie.heardByGhost.push("Nothing in the kitchen.");
  walkie.impersonate("Put your light out for me.");
});
const stayed = await waitFor("Marsh\\. I stayed on|It's me\\. Marsh");
expect(stayed?.impostor, `the ghost didn't come on as Marsh: ${JSON.stringify(stayed)}`);
await game.page.waitForTimeout(6000);
const denied = await game.run(() => {
  const { walkie } = window;
  walkie["askIfReal"]();
  return walkie.relief.asMarsh;
});
expect(denied, "it wasn't taken as Marsh's voice");
const notMarsh = await waitFor("Marsh is off the air");
expect(notMarsh?.desk === "county", `county didn't say Marsh is off the air: ${JSON.stringify(notMarsh)}`);

// County's time up: Marsh is back.
await game.page.waitForTimeout(8000);
await game.run(() => (window.walkie.relief.backAt = 0));
const back = await waitFor("I'm back on|handed you back");
expect(back?.desk === "marsh" && !back?.impostor, `Marsh wasn't back in their own voice: ${JSON.stringify(back)}`);
expect((await game.run(() => window.walkie.relief.stage)) === "back", "the relief didn't end");

failed.push(...(await game.problems()));
await game.close();
console.log(failed.length ? `FAIL\n  ${failed.join("\n  ")}` : "ok");
process.exit(failed.length ? 1 : 0);
