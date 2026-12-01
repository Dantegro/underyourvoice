// The answers it gives once a visit at most (answers.ts, 2026-12-01), each put on in turn with its odds skipped: a held door
// tried (the handle tried back, knocks, letting go behind them), what they did said back (did, claim, noted, whisper), what
// they broke swept up, and what they studied moved. Prints what came of each: the notes, what was said, what moved.
// Needs the dev server.
//
//   node scripts/answers.mjs                       spiteful
//   node scripts/answers.mjs --haunting grieving
//   node scripts/answers.mjs --only door           or say, broken, studied
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const haunting = arg("haunting", "spiteful");
const only = arg("only", null);
const PARTS = ["door", "say", "broken", "studied"];
if (only && !PARTS.includes(only)) {
  console.log(`--only is one of ${PARTS.join(", ")}, not ${only}`);
  process.exit(1);
}
const runs = (part) => !only || only === part;

const game = await open({ query: `haunting=${haunting}&weather=clear&rooms=10`, lights: "keep" });
const { page } = game;
const wait = (ms) => page.waitForTimeout(ms);
page.on("framenavigated", (f) => f === page.mainFrame() && console.log(`page went to ${f.url()}`));
const logged = [];
page.on("console", (m) => logged.push(m.text()) > 20 && logged.shift());
process.on("exit", () => logged.length && console.log(`last console lines:\n${logged.join("\n")}`));
const results = [];
const report = (name, ok, detail) => {
  results.push(ok);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${detail}`);
};

await page.evaluate(() => {
  const { world, ghost: g } = window;
  world.hold.keepAt(2);
  g.rhythm.openingEnds = world.clock.time;
  // Its odds are what's being skipped: whether, not how.
  g.answers.willOnce = () => true;
  // Whether it got to do each, and if not, why not as far as can be told.
  window.acted = [];
  const act = g.answers.act.bind(g.answers);
  g.answers.act = (step) => {
    const done = act(step);
    window.acted.push(`${step.kind}${step.how ? ` ${step.how}` : ""}: ${done ? "done" : `refused (free ${g.isFree}, quiet ${!!g.quiet}, hushed ${g.rhythm.isHushed}, ready ${g.isReady(g.actions.find((x) => x.name === "answer"))})`}`);
    return done;
  };
  window.heardNotes = [];
  const add = world.notebook.addOnceOver.bind(world.notebook);
  world.notebook.addOnceOver = (e, end) => {
    window.heardNotes.push(e.text);
    return add(e, end);
  };
  window.said = [];
  const echo = world.walkie.echo.bind(world.walkie);
  world.walkie.echo = (line) => {
    window.said.push(line);
    return echo(line);
  };
  // Where things are put: the study, its door, and the hall outside.
  window.setUp = () => {
    const study = world.rooms.find((r) => r.name === "study");
    const door = world.doors.find((d) => d.spec.name === "study door");
    return { study, door, hall: world.rooms.find((r) => r.name === "hallway") };
  };
  // The ghost just outside the study door, kept there.
  window.ghostOutside = () => {
    const { door, study } = window.setUp();
    const out = Math.sign(door.center.x - (study.minX + study.maxX) / 2) || 1;
    g.position.set(door.center.x + out * 2.2, 0, door.center.z);
    g.holdStill(8);
  };
});

const notesSince = async (from) => page.evaluate((from) => window.heardNotes.slice(from), from);
const noteCount = () => page.evaluate(() => window.heardNotes.length);

// The player put a step and a half from something, looking at it, and what they write down meanwhile. `toward` is a way known
// to be open (where they last stood looking); otherwise toward the middle of its room.
async function goLook(at, toward = null) {
  const from = await noteCount();
  const spot = await page.evaluate(
    ({ at: { x, y, z }, toward }) => {
      const { world } = window;
      const room = world.roomAt({ x, y, z });
      // Lit, or nothing's seen there to be noted.
      if (!room.lit) room.setLit(true);
      const [cx, cz] = toward ? [toward.x, toward.z] : [(room.minX + room.maxX) / 2, (room.minZ + room.maxZ) / 2];
      const d = Math.hypot(cx - x, cz - z) || 1;
      const far = toward ? Math.min(1.2, d) : 1.5;
      const [mx, mz] = d < 0.5 ? [x + far, z] : [x + ((cx - x) / d) * far, z + ((cz - z) / d) * far];
      return { x: mx, z: mz, yaw: Math.atan2(x - mx, z - mz), pitch: Math.atan2(world.player.camera.position.y - y, far) };
    },
    { at, toward },
  );
  await game.place(spot);
  await wait(3000);
  const notes = await notesSince(from);
  if (!notes.length)
    console.log(
      `     waiting to be noticed: ${await page.evaluate(() => {
        const { world, ghost } = window;
        const { player } = world;
        return JSON.stringify(ghost.unnoticed.map((h) => ({ kind: h.kind, lit: world.roomAt(h.omen.at).lit, lighting: player.isLighting(h.omen.at), inSight: player.canSee(h.omen.at), lineOfSight: player.hasLineOfSight(h.omen.at), inView: player.canSee(h.omen.at, { x: 1, y: 1 }), cam: [player.camera.position.x, player.camera.position.y, player.camera.position.z, player.camera.rotation.x].map((v) => +v.toFixed(2)), at: [h.omen.at.x, h.omen.at.y, h.omen.at.z].map((v) => +v.toFixed(2)), facing: player.isFacing(h.omen.at, 0.9), metres: +h.omen.at.subtract(player.position).length().toFixed(2) })));
      })}`,
    );
  return notes;
}

// The player inside the study, a step from its door, facing it.
async function inStudyAtDoor() {
  const at = await page.evaluate(() => {
    const { door, study } = window.setUp();
    const inward = Math.sign((study.minX + study.maxX) / 2 - door.center.x) || -1;
    return { x: door.center.x + inward * 1.2, z: door.center.z, yaw: Math.atan2(door.center.x - (door.center.x + inward * 1.2), 0) };
  });
  await game.place({ x: at.x, z: at.z, yaw: at.yaw });
}

// A held door, each way.
for (const how of runs("door") ? ["try", "knock", "give"] : []) {
  await inStudyAtDoor();
  const from = await noteCount();
  await page.evaluate((how) => {
    const { door } = window.setUp();
    const a = window.ghost.answers;
    if (door.isOpen) door.swapSilently();
    window.ghostOutside();
    a.once = new Set(["held try", "held knock", "held give"].filter((w) => w !== `held ${how}`));
    door.holdShut(20);
  }, how);
  await wait(1200);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => window.setUp().door.interact());
    await wait(350);
  }
  await wait(1800);
  if (how === "give") {
    const held = await page.evaluate(() => window.setUp().door.isHeld);
    // Walk away from it: two metres further in, their back to it.
    await page.evaluate(() => {
      const { door, study } = window.setUp();
      const cam = window.world.player.camera;
      const inward = Math.sign((study.minX + study.maxX) / 2 - door.center.x) || -1;
      cam.position.x = door.center.x + inward * 3.6;
      cam.rotation.y = Math.atan2(inward, 0);
    });
    await wait(2500);
    const after = await page.evaluate(() => window.setUp().door.isOpen);
    report("held door, lets go", held && after, `held while they tried it: ${held}; open once they walked away: ${after}; notes ${JSON.stringify(await notesSince(from))}`);
  } else {
    await wait(how === "knock" ? 4500 : 1500);
    const tried = await page.evaluate(() => window.setUp().door.isTried);
    const notes = await notesSince(from);
    const acted = await page.evaluate(() => window.acted.slice(-1)[0] ?? "never asked");
    report(`held door, ${how}`, notes.length > 0, `${how === "try" ? `handle tried back: ${tried}; ` : ""}notes ${JSON.stringify(notes)}; ${acted}`);
  }
  await page.evaluate(() => window.setUp().door.holdShut(0));
  await wait(6000);
}

// Said back, each way, from the hall with them in the study and its door open.
for (const how of runs("say") ? ["did", "claim", "noted", "whisper"] : []) {
  await inStudyAtDoor();
  const from = await noteCount();
  const madeSo = await page.evaluate((how) => {
    const { world, ghost: g } = window;
    const { door, study } = window.setUp();
    if (!door.isOpen) door.swapSilently();
    window.ghostOutside();
    const a = g.answers;
    const now = world.clock.time;
    const done = { what: "door", name: "study door", on: true, room: study, time: now };
    world.habits.lastDone = done;
    a.heardDone = done;
    a.said = 0;
    a.saidAt = -Infinity;
    if (how === "noted") world.notebook.entries.push({ text: "I shut a door, and somewhere else a door shut", kind: "contrary", room: "hallway", weight: 1, time: now - 100, from: "hallway", pulse: { bpm: 80, strength: 0.5 } });
    window.claimed = null;
    if (how === "claim") {
      const claimable = a.claimable.bind(a);
      a.claimable = () => {
        const c = claimable();
        if (!c) return c;
        return { ...c, make: () => ((window.claimed = c.what), c.make()) };
      };
    }
    a.saying = { how, done, at: now, until: now + 25, sentFor: false };
    return true;
  }, how);
  await wait(7000);
  const out = await page.evaluate(() => ({ said: window.said.slice(-1)[0] ?? null, claimed: window.claimed, waiting: !!window.ghost.answers.saying }));
  const notes = await notesSince(from);
  const spoke = how === "whisper" ? notes.length > 0 : out.said !== null;
  report(`said back, ${how}`, madeSo && spoke && (how !== "claim" || out.claimed !== null), `said ${JSON.stringify(how === "whisper" ? "(whisper)" : out.said)}${how === "claim" ? `; made so: ${out.claimed}` : ""}${out.waiting ? "; still waiting to say it" : ""}; notes ${JSON.stringify(notes)}`);
  await page.evaluate(() => (window.said.length = 0));
  await wait(3000);
}

// What they broke: a bottle thrown down in the study, then swept up while they're in the hall with the door shut.
if (runs("broken")) {
  const broke = await page.evaluate(() => {
    const { world } = window;
    const { study, door } = window.setUp();
    const bottle = world.items.find((i) => i.mesh.name === "bottle" || i.mesh.name === "jar" || i.mesh.name === "mug");
    if (!bottle) return null;
    const Vector3 = bottle.mesh.position.constructor;
    bottle.moveTo(new Vector3((study.minX + study.maxX) / 2, 1.4, (study.minZ + study.maxZ) / 2), 0);
    bottle.launch(new Vector3(0, -9, 0), true);
    window.broken = bottle;
    if (door.isOpen) door.swapSilently();
    return bottle.mesh.name;
  });
  await wait(4000);
  const spread = () =>
    page.evaluate(() => {
      const s = window.broken.shards.filter((s) => s.isShown);
      const mx = s.reduce((a, p) => a + p.position.x, 0) / s.length;
      const mz = s.reduce((a, p) => a + p.position.z, 0) / s.length;
      return { count: s.length, spread: Math.max(...s.map((p) => Math.hypot(p.position.x - mx, p.position.z - mz))) };
    });
  const before = broke ? await spread() : null;
  await page.evaluate(() => {
    const { world, ghost: g } = window;
    const { hall, study } = window.setUp();
    const cam = world.player.camera;
    cam.position.x = (hall.minX + hall.maxX) / 2;
    cam.position.z = (hall.minZ + hall.maxZ) / 2;
    if (g.answers.broken) g.answers.broken.time -= 40;
    g.position.set((study.minX + study.maxX) / 2 + 0.6, 0, (study.minZ + study.maxZ) / 2 + 0.6);
    g.holdStill(5);
  });
  await wait(3000);
  const after = broke ? await spread() : null;
  const why = await page.evaluate(() => {
    const { world, ghost: g } = window;
    const b = g.answers.broken;
    const at = window.broken.piecesAt;
    return `pending ${!!b}, ghost in ${g.room.name}, free ${g.isFree}, they're in ${world.player.room.name}, pieces settled ${!!at}, in sight ${at ? world.player.canSee(at) : "-"}`;
  });
  console.log(`     ${why}`);
  const heap = broke ? await page.evaluate(() => window.broken.piecesAt && { x: window.broken.piecesAt.x, y: window.broken.piecesAt.y, z: window.broken.piecesAt.z }) : null;
  const notes = heap ? await goLook(heap) : [];
  report("broken, swept up", !!broke && after.spread < before.spread * 0.5 && notes.length > 0, `${broke}: ${before?.count} pieces, spread ${before?.spread.toFixed(2)} m, then ${after?.spread.toFixed(2)} m; notes on coming back ${JSON.stringify(notes)}`);
}

// What they studied: something small looked at close for three seconds, then found where they stood.
if (runs("studied")) {
  const target = await page.evaluate(() => {
    const { world } = window;
    const item = world.items.find((i) => i.isResting && world.isIndoors(i.mesh.position) && !["latchkey", "flashlight", "camera"].includes(i.mesh.name) && !world.keepsakes.all.some((k) => k === i));
    window.studiedItem = item;
    const p = item.mesh.position;
    const room = world.roomAt(p);
    // A step and a half off, toward the middle of its room.
    const mid = { x: (room.minX + room.maxX) / 2, z: (room.minZ + room.maxZ) / 2 };
    const d = Math.hypot(mid.x - p.x, mid.z - p.z) || 1;
    const x = p.x + ((mid.x - p.x) / d) * 1.4;
    const z = p.z + ((mid.z - p.z) / d) * 1.4;
    return { name: item.mesh.name, room: room.name, ix: p.x, iz: p.z, x, z, yaw: Math.atan2(p.x - x, p.z - z), pitch: Math.atan2(world.player.camera.position.y - p.y, 1.4) };
  });
  await game.place({ x: target.x, z: target.z, yaw: target.yaw, pitch: target.pitch });
  await wait(3500);
  const noticed = await page.evaluate(() => !!window.ghost.answers.studied);
  await page.evaluate(() => {
    const { world, ghost: g } = window;
    const a = g.answers;
    if (!a.studied) return;
    a.studied.time -= 30;
    const lies = world.roomAt(window.studiedItem.mesh.position);
    const other = world.house.links.find((l) => l.rooms.includes(lies))?.rooms.find((r) => r !== lies);
    const cam = world.player.camera;
    cam.position.x = (other.minX + other.maxX) / 2;
    cam.position.z = (other.minZ + other.maxZ) / 2;
    cam.rotation.y += Math.PI;
    for (const d of world.doors) if (d.rooms.includes(lies) && d.isOpen) d.swapSilently();
    g.position.set((lies.minX + lies.maxX) / 2, 0, (lies.minZ + lies.maxZ) / 2);
    g.holdStill(5);
  });
  await wait(3000);
  console.log(
    `     ${await page.evaluate(() => {
      const { world, ghost: g } = window;
      const st = g.answers.studied;
      const p = window.studiedItem.mesh.position;
      return `pending ${!!st}, ghost in ${g.room.name}, free ${g.isFree}, they're in ${world.player.room.name}, it's in ${world.roomAt(p).name}, in sight ${world.player.canSee(p)}`;
    })}`,
  );
  const moved = await page.evaluate(({ x, z }) => {
    const p = window.studiedItem.mesh.position;
    return Math.hypot(p.x - x, p.z - z);
  }, target);
  const now = await page.evaluate(() => {
    const p = window.studiedItem.mesh.position;
    return { x: p.x, y: p.y, z: p.z };
  });
  const notes = await goLook(now, { x: target.ix, z: target.iz });
  report(`studied ${target.name} in the ${target.room}`, noticed && (target.name === "doll" || moved < 0.4) && notes.length > 0, `noticed: ${noticed}; ${target.name === "doll" ? "turned" : `now ${moved.toFixed(2)} m from where they stood`}; notes on coming back ${JSON.stringify(notes)}`);
}

console.log(`acted: ${JSON.stringify(await page.evaluate(() => window.acted))}`);
if (game.errors.length) console.log(`errors:\n${game.errors.join("\n")}`);
await game.close();
process.exit(results.every(Boolean) && !game.errors.length ? 0 : 1);
