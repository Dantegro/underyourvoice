// Every way a visit can end (`endings.ts`), each in a visit of its own: what decides it is put in place through the game's own
// objects, then the visit is ended the way play ends it (out of the front door, or taken), and run fast until the page at the
// end is up. Fails if the page doesn't come, says another ending, has no stamp, or anything logs an error or breaks an
// invariant on the way. It's the end that's checked, not how a player gets there: the reading itself is `climax.mjs`.
// Needs the dev server. About two minutes, four at a time. Signed also keeps its tape (out/endings/tape-signed.wav) and fails if
// it's not a WAV of at least 8 s.
//
//   npm run endings                    all ten
//   npm run endings -- rest taken      only these
//   npm run endings -- signed --drive  with the drive home (`Ride.leave`): walked to the car and got into, in real time, and
//                                      fails if they're never sat in it or it never pulls away. Frames of sitting there and of
//                                      the place behind them in out/ride/home-<ending>-*.jpg. A minute each. Also fails if,
//                                      with a call of its own on the log, no word in their voice comes on the radio after.
//   npm run endings -- rest --site motel   at the motel or the garage (`station`) instead of the house
import { mkdirSync, readFileSync } from "node:fs";
import { open } from "./drive.mjs";

const isDriven = process.argv.includes("--drive");
if (isDriven) mkdirSync("out/ride", { recursive: true });

const ALL = ["rest", "brought", "sent", "closed", "open", "wrong", "signed", "left", "followed", "taken"];
const asked = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && !["--jobs", "--site"].includes(all[i - 1]));
const site = process.argv.includes("--site") ? process.argv[process.argv.indexOf("--site") + 1] : "house";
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
  const game = await open({ caseNumber, query: `weather=clear&site=${site}${isDriven ? "&drive" : ""}`, lights: "keep", play: 1 });
  // Out of the car they were driven there in: straight away if nothing was said on the way, or by its door once it's pulled up.
  for (let i = 0; isDriven && i < 240 && (await game.run(() => window.ride.isOn)); i++) {
    if (await game.run(() => window.ride.state === "parked")) await game.press("e");
    await game.page.waitForTimeout(500);
  }
  let rode = null;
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
      // The car's waiting: put at its door, in, and the rest goes by as it does for anybody.
      if (isDriven && !rode && (await game.run(() => window.ride.isWaiting))) {
        rode = { sat: false, off: false };
        // As near as they can stand: against the yard's edge on the road side, which the car is beyond.
        await game.run(() => {
          const { camera } = window.world.player;
          // The road side is the edge furthest toward -z, wherever the place's middle is.
          const edgeZ = Math.min(...window.scene.meshes.filter((m) => m.name === "yard-edge").map((m) => m.getBoundingInfo().boundingBox.maximumWorld.z));
          camera.position.set(5.2, camera.position.y, edgeZ + camera.ellipsoid.x + 0.05);
          window.simulate(0.05);
        });
        const prompt = await game.run(() => document.getElementById("prompt").textContent);
        if (!/Get in/.test(prompt)) problems.push(`not asked whether to get in at the car's door: "${prompt}"`);
        await game.press("e");
        await game.page.waitForFunction(() => window.ride.state === "sat", null, { timeout: 8000 }).then(() => (rode.sat = true), () => {});
        await game.page.waitForTimeout(1500);
        await game.shot(`out/ride/home-${ending}-1-sat.jpg`);
        // Back over the left shoulder, past dispatch's seat, where whoever's in the back shows against the back window.
        await game.turn(-3.3, { up: 0.25 });
        await game.page.waitForTimeout(300);
        await game.shot(`out/ride/home-${ending}-2-behind.jpg`);
        await game.turn(3.3, { up: -0.25 });
        // Or already gone: where frames are slow, the looking about above can outlast the pulling away.
        await game.page.waitForFunction(() => (window.ride.state === "off" && window.ride.since > 3.6) || (window.ride.state === "over" && !window.ride.isWaiting), null, { timeout: 30000 }).then(() => (rode.off = true), () => {});
        // Their voice from the house once they're away, if a call of its own were still on the log (a first visit, so it can't
        // yet leave as them). Signed has one of its own; otherwise one is put there only for this and taken out again, as it
        // would change the ending if left.
        if (rode.off && !["rest", "brought", "followed"].includes(ending)) {
          if (ending !== "signed") await game.run((ending) => {
            const { log } = window.world;
            log.lines.push({ time: 0, text: "", from: "player", pulse: null, weight: 0, call: {}, struck: false, passed: true, heard: true, imitated: null });
            window.ride.lastWord(ending);
            log.lines.pop();
          }, ending);
          const heard = await game.page.waitForFunction(() => /Still/.test(document.getElementById("comms").textContent), null, { timeout: 6000 }).then(() => true, () => false);
          if (!heard) problems.push("no word from the house on the radio with a call of its own left standing");
        }
        await game.turn(0.75);
        await game.page.waitForTimeout(250);
        await game.shot(`out/ride/home-${ending}-3-the-place.jpg`);
        await game.page.waitForTimeout(1300);
        await game.shot(`out/ride/home-${ending}-4-going.jpg`);
        if (!rode.sat) problems.push("never sat in the car");
        if (!rode.off) problems.push("the car never pulled away");
      }
      shown = await game.run((riding) => {
        for (let k = 0; k < 20 && !window.walkie.asking && !riding; k++) window.simulate(0.1);
        const report = document.getElementById("report");
        return report.dataset.ending ? { ending: report.dataset.ending, stamp: report.querySelector(".stamp")?.textContent ?? "", words: report.textContent.length } : null;
      }, Boolean(rode));
      // With somebody in the house, dispatch asks whether anybody alive is still in there: answered with the number key, yes
      // (the first) to have somebody sent, no to leave them.
      if (!answered && (await game.run(() => Boolean(window.walkie.asking)))) {
        answered = true;
        await game.page.keyboard.press(ending === "sent" ? "Digit1" : "Digit2");
      }
      if (!shown) await game.page.waitForTimeout(250);
    }
    if (WITH_CHILD.has(ending) && ending !== "brought" && !answered) problems.push("dispatch never asked who was still inside");
    if (isDriven && ending !== "taken" && !rode) problems.push("the car never waited for them");
    if (!shown) problems.push("the page at the end never came");
    else {
      if (shown.ending !== ending) problems.push(`the page says ${shown.ending}`);
      if (!shown.stamp) problems.push("no stamp on the page");
      if (shown.words < 120) problems.push(`only ${shown.words} characters on the page`);
      // The tape to keep, on a night with a call of its own on it, so both voices are in it: a WAV that's longer than the
      // reading of the case alone. Kept in out/endings/ to be listened to.
      if (ending === "signed") {
        const button = game.page.locator("#report button", { hasText: "Keep the tape" });
        const [download] = await Promise.all([game.page.waitForEvent("download", { timeout: 30000 }), button.click()]);
        mkdirSync("out/endings", { recursive: true });
        const path = `out/endings/tape-${ending}.wav`;
        await download.saveAs(path);
        const bytes = readFileSync(path);
        const seconds = (bytes.length - 44) / 2 / bytes.readUInt32LE(24);
        if (bytes.toString("ascii", 0, 4) !== "RIFF" || seconds < 8) problems.push(`the tape kept is ${seconds.toFixed(1)} s`);
      }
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
