// Every way a visit can end (`endings.ts`), each in a visit of its own: what decides it is put in place through the game's own
// objects, then the visit is ended the way play ends it (out of the front door, or taken), and run fast until the page at the
// end is up. Fails if the page doesn't come, says another ending, has no stamp, or anything logs an error or breaks an
// invariant on the way. It's the end that's checked, not how a player gets there: the reading itself is `climax.mjs`.
// Needs the dev server. About two minutes, four at a time.
//
//   npm run endings                    all ten
//   npm run endings -- rest taken      only these
import { open } from "./drive.mjs";

const ALL = ["rest", "brought", "sent", "closed", "open", "wrong", "signed", "left", "followed", "taken"];
const asked = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const endings = asked.length ? asked : ALL;
for (const e of endings) if (!ALL.includes(e)) {
  console.error(`No ending called ${e}: ${ALL.join(", ")}`);
  process.exit(1);
}
/** Those that need somebody alive in the house, which only some cases have. */
const WITH_CHILD = new Set(["brought", "sent", "left"]);

// The case numbers with and without a child, worked out as `caseNumber.ts` and `occupants.ts` do.
const rollOf = (seed) => {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const hasChild = (n) => rollOf((n * 7919 + 8 * 104729) >>> 0)() * 100 < 38;
const caseWith = (child) => {
  for (let n = 12345; ; n++) if (hasChild(n) === child) return n;
};

const jobs = Number(process.argv.includes("--jobs") ? process.argv[process.argv.indexOf("--jobs") + 1] : 4);
const queue = [...endings];
let failed = 0;
const began = Date.now();
await Promise.all(
  Array.from({ length: Math.min(jobs, queue.length) }, async (_, lane) => {
    await new Promise((ok) => setTimeout(ok, lane * 2500));
    for (let ending = queue.shift(); ending; ending = queue.shift()) {
      const problems = await visit(ending);
      if (problems.length) failed++;
      console.log(`${problems.length ? "FAIL" : "ok  "}  ${ending}${problems.length ? `\n      ${problems.join("\n      ")}` : ""}`);
    }
  }),
);
console.log(`\n${failed ? `${failed} of ${endings.length} endings failed` : `all ${endings.length} endings reached`} in ${((Date.now() - began) / 1000).toFixed(0)} s`);
process.exit(failed ? 1 : 0);

async function visit(ending) {
  const caseNumber = caseWith(WITH_CHILD.has(ending));
  const game = await open({ caseNumber, query: "weather=clear", lights: "keep", play: 1 });
  const problems = [];
  try {
    const setUp = await game.run(setUpFor, ending);
    if (setUp) return [`couldn't set it up: ${setUp}`];
    // Ended as play ends it, then let run until the page at the end is up. Some of what's said on the way is timed by the sound
    // itself, so real time goes by too.
    await game.run((ending) => (ending === "taken" ? window.world.claim.onTaken() : window.world.frontDoor.onLeft()), ending);
    let shown = null;
    let answered = false;
    for (let i = 0; i < 120 && !shown; i++) {
      shown = await game.run(() => {
        for (let k = 0; k < 20 && !window.walkie.asking; k++) window.simulate(0.1);
        const report = document.getElementById("report");
        return report.dataset.ending ? { ending: report.dataset.ending, stamp: report.querySelector(".stamp")?.textContent ?? "", words: report.textContent.length } : null;
      });
      // With somebody in the house, dispatch asks whether anybody alive is still in there: answered with the number key, yes
      // (the first) to have somebody sent, no to leave them.
      if (!answered && (await game.run(() => Boolean(window.walkie.asking)))) {
        answered = true;
        await game.page.keyboard.press(ending === "sent" ? "Digit1" : "Digit2");
      }
      if (!shown) await game.page.waitForTimeout(250);
    }
    if (WITH_CHILD.has(ending) && ending !== "brought" && !answered) problems.push("dispatch never asked who was still inside");
    if (!shown) problems.push("the page at the end never came");
    else {
      if (shown.ending !== ending) problems.push(`the page says ${shown.ending}`);
      if (!shown.stamp) problems.push("no stamp on the page");
      if (shown.words < 120) problems.push(`only ${shown.words} characters on the page`);
    }
  } catch (error) {
    problems.push(String(error).split("\n")[0]);
  }
  problems.push(...[...new Set(await game.problems())].slice(0, 5));
  await game.close();
  return problems;
}

/** Run in the page: what decides the ending, as play would leave it, and them outside the front door. Says what's wrong, if anything. */
function setUpFor(ending) {
  const { world, ghost } = window;
  const { log, child, reading, leading, testimony } = world;
  const needsChild = ["brought", "sent", "left"].includes(ending);
  if (needsChild !== Boolean(child)) return needsChild ? "no child in this case" : "a child in this case";
  if (ending === "rest") reading.isDone = true;
  if (ending === "brought") child.isOut = true;
  // On a first visit with nobody in the house, nobody asks: what they'd have said is put on file.
  if (ending === "wrong") log.verdict = "living";
  if (ending === "closed") for (const piece of log.missing) log.witnessed.add(piece);
  if (ending === "signed") testimony.call(ghost);
  if (ending === "followed") leading.hasFollowed = true;
  // Out on the step: the way out of the hallway through the front door, a metre and a half on.
  if (ending !== "taken") {
    const hall = world.house.rooms.hallway;
    const door = world.frontDoor.center;
    const [mx, mz] = [(hall.minX + hall.maxX) / 2, (hall.minZ + hall.maxZ) / 2];
    const out = Math.abs(door.x - mx) / (hall.maxX - hall.minX) > Math.abs(door.z - mz) / (hall.maxZ - hall.minZ) ? [Math.sign(door.x - mx), 0] : [0, Math.sign(door.z - mz)];
    const cam = world.player.camera;
    cam.position.set(door.x + out[0] * 1.5, cam.position.y, door.z + out[1] * 1.5);
    if (world.isIndoors(cam.position)) return "couldn't stand them outside the front door";
  }
  return null;
}
