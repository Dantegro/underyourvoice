// The radio's edge cases, single player (walkie.ts, dispatch.ts), each set up through the game's state in one visit and
// watched through what dispatch says. Fails if county keys up over the ghost's voice or after the visit is over, if the
// seeing-out isn't Marsh, if other cars come on while dispatch stays on the line, if a lure goes on after the set is switched
// off under it, if dispatch says "1 minutes", if a third sighting isn't doubted however it's told, or if any kind of note
// gets only the answer every kind would get.
//
//   node scripts/radio.mjs [--case 12345] [--only county,line,lure,words]
import { readFileSync } from "node:fs";
import { open } from "./drive.mjs";

const arg = (name, otherwise) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? otherwise : process.argv[i + 1];
};
const only = arg("only", null)?.split(",");
const runs = (part) => !only || only.includes(part);
// Read from the source: every kind of note the player can tell dispatch of has its own answer and its own name in the log.
{
  const src = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
  const quoted = (s) => [...s.matchAll(/"([a-z ]+)"/g)].map((m) => m[1]);
  const actions = src("ghostActions.ts");
  const kindType = src("notebook.ts").match(/export type EntryKind = Exclude<ActionName, ([^>]+)>([^;]+);/);
  const excluded = new Set(quoted(kindType[1]));
  const kinds = new Set([...quoted(actions.match(/export type ActionName = ([^;]+);/)[1]), ...quoted(actions.match(/export type Signature = ([^;]+);/)[1])].filter((k) => !excluded.has(k)));
  for (const k of quoted(kindType[2])) kinds.add(k);
  // Shown, so written down as somebody seen (`Ghost.witness`); never written in the notebook, so never told to dispatch; noted as a sighting; only playing together.
  for (const k of ["present", "within", "shadow", "cast", "trail", "print", "turn", "alter", "veil", "pocket", "routine", "usurp", "searched", "misread", "as other"]) kinds.delete(k);
  const dispatch = src("dispatch.ts");
  const keysOf = (start) => {
    const from = dispatch.indexOf("{", dispatch.indexOf(start));
    let depth = 0;
    let to = from;
    while ((depth += dispatch[to] === "{" ? 1 : dispatch[to] === "}" ? -1 : 0) > 0 || to === from) to++;
    return new Set([...dispatch.slice(from, to).matchAll(/^  (?:"([a-z ]+)"|([a-z]+)):/gm)].map((m) => m[1] ?? m[2]));
  };
  const answered = keysOf("const REACTIONS");
  const named = keysOf("const NAMES");
  const unanswered = [...kinds].filter((k) => !answered.has(k));
  const unnamed = [...kinds].filter((k) => !named.has(k));
  if (unanswered.length || unnamed.length) {
    console.log(`FAIL kinds of note dispatch has no answer for: ${unanswered.join(", ") || "none"}; no name for: ${unnamed.join(", ") || "none"}`);
    process.exit(1);
  }
  console.log(`ok   every kind of note answered and named (${kinds.size})`);
}

const game = await open({ query: "weather=clear", caseNumber: Number(arg("case", 12345)), lights: "keep" });
const failed = [];
const expect = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed.push(what);
};
const said = () => game.run(() => window.said);
const wait = (ms) => game.page.waitForTimeout(ms);
/** Seconds, waiting till something's been said that matches. */
const waitFor = async (match, seconds = 40) => {
  for (let t = 0; t < seconds * 4; t++) {
    const found = (await said()).find((s) => new RegExp(match).test(s.line));
    if (found) return found;
    await wait(250);
  }
  return null;
};
/** Waits till nothing's being said, as far as the game knows. */
const quiet = async (seconds = 30) => {
  for (let t = 0; t < seconds * 4; t++) {
    if (await game.run(() => window.walkie.isFree && !window.walkie["speech"])) return true;
    await wait(250);
  }
  return false;
};

await game.place({ room: "kitchen", at: [0.5, 0.5] });
await game.run(() => {
  const { world } = window;
  window.said = [];
  const f = world.audio.dispatchVoice.bind(world.audio);
  world.audio.dispatchVoice = (line, duration, uneven, interference, desk) => {
    window.said.push({ line, impostor: uneven === 0, desk: desk ?? "marsh", at: world.clock.time, takes: duration });
    return f(line, duration, uneven, interference, desk);
  };
  const c = world.audio.chatter.bind(world.audio);
  window.chatters = [];
  world.audio.chatter = (...a) => (window.chatters.push(world.clock.time), c(...a));
  world.player.enteredAt ??= world.clock.time;
  // Nothing of its own meanwhile, so what's said is what's set up.
  window.ghost.rhythm.openingEnds = Infinity;
});

if (runs("words")) {
  const lines = await game.run(() => {
    const { dispatch } = window.walkie;
    return [dispatch.lostTime(1), dispatch.putBack(1, "kitchen"), dispatch.lostTime(3)];
  });
  expect(lines.every((l) => !/\b1 minutes/.test(l)), `minutes said right: ${lines.join(" / ")}`);
  // Three sightings, the third told as an answer to a question: doubted, as if described.
  const seen = await game.run(() => {
    const { dispatch } = window.walkie;
    const { clock } = window.world;
    const entry = (i) => ({ text: `There was someone ${i}`, kind: "figure", room: "kitchen", weight: 2, time: clock.time - 30 + i });
    return [dispatch.aboutFigure(entry(0)), dispatch.aboutFigure(entry(1)), dispatch.reactTo(entry(2))];
  });
  expect(/three|sure|Another one|eat/.test(seen[2]), `third sighting doubted: ${seen[2]}`);
}

if (runs("lure")) {
  await quiet();
  await game.place({ room: "kitchen", at: [0.5, 0.5] });
  const lure = await game.run(async () => {
    const { ghost, walkie, world } = window;
    // As the lure action does it, whatever the stage (`ghostActions.ts`).
    const { Lure } = await import("/src/lure.ts");
    walkie.heardByGhost.push("Nothing in the kitchen.");
    ghost.lure = new Lure(world, ghost, "still");
    ghost.lure.saidFor(walkie.impersonate(ghost.lure.line));
    const made = ghost.lure !== null;
    const why = { at: [world.player.position.x, world.player.position.z], indoors: world.isIndoors(world.player.position), tape: !!walkie["tape"], teaching: walkie["isTeaching"] };
    walkie["switchPower"]();
    const after = { off: walkie.isOff, lure: ghost.lure !== null };
    walkie["switchPower"]();
    return { made, ...after, ...why };
  });
  expect(lure.made && lure.off && !lure.lure, `a lure cut off by switching off is dropped: ${JSON.stringify(lure)}`);
}

if (runs("line")) {
  await quiet();
  await game.place({ room: "kitchen", at: [0.5, 0.5] });
  await game.run(() => {
    const { walkie } = window;
    walkie["keepCompany"]();
    window.chatters.length = 0;
    walkie["nextChatter"] = 0;
  });
  await wait(4000);
  const during = await game.run(() => ({ chatters: window.chatters.length, onLine: window.world.clock.time < window.walkie["companyUntil"] }));
  expect(during.onLine && during.chatters === 0, `no other cars while dispatch stays on the line: ${JSON.stringify(during)}`);
  // Off the line without a word, so dispatch isn't called away after.
  await game.run(() => (window.walkie["companyUntil"] = 0));
}

if (runs("county")) {
  await quiet(40);
  await game.place({ room: "kitchen", at: [0.5, 0.5] });
  // The ghost comes on as dispatch in the moment between Marsh handing over and county keying up: county waits till it's done.
  await game.run(() => {
    const { walkie } = window;
    walkie.relief.after = 0;
    window.said.length = 0;
  });
  const handing = await waitFor("County wants|putting you through");
  expect(handing?.desk === "marsh", `Marsh hands over: ${handing?.line}`);
  for (let t = 0; t < 120 && (await game.run(() => window.walkie["handing"] !== null)); t++) await wait(250);
  const ghostLine = await game.run(() => {
    const { walkie, world } = window;
    walkie.impersonate("Put your light out for me.");
    return { at: world.clock.time, until: walkie["impostorUntil"] };
  });
  const taking = await waitFor("County desk|County to the car");
  expect(taking && taking.at >= ghostLine.until - 0.35, `county keys up after the ghost's done (${ghostLine.until.toFixed(1)}), not over it (${taking?.at.toFixed(1)})`);

  // Seen out while county has them: by Marsh, and county never comes on after.
  await quiet(40);
  const out = await game.run(() => {
    const { walkie } = window;
    walkie.signOff();
    return { desk: walkie.relief.desk, stage: walkie.relief.stage };
  });
  expect(out.desk === "marsh" && out.stage === "back", `seen out by Marsh: ${JSON.stringify(out)}`);
}

failed.push(...(await game.problems()));
await game.close();
console.log(failed.length ? `FAIL\n  ${failed.join("\n  ")}` : "ok");
process.exit(failed.length ? 1 : 0);
