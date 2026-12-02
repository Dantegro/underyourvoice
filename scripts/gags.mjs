// The rare ordinary moments (`src/gags.ts`), each put on in a live visit with `?gags` and checked by what happens, not how it
// feels: dispatch's call in a search, the ghost answering the telephone, the toilet, a door that won't slam, a wrong number, the
// officer's tired notes, the ghost practising their voice, the unfinished knock, the wrong note on the piano, the sigh on the bed,
// the throw that falls short, dispatch's paperwork, another car's night, and (`cap`) no more than two in a visit without `?gags`.
// Prints a timeline for each and fails on console errors or one that never came.
//
//   node scripts/gags.mjs [stapler|phone|flush|sticks|wrong|tired|rehearse|knock|piano|sigh|flop|paperwork|saga|cap ...]
import { open } from "./drive.mjs";

const all = ["stapler", "phone", "flush", "sticks", "wrong", "tired", "rehearse", "knock", "piano", "sigh", "flop", "paperwork", "saga", "cap"];

/** Puts them in one room and the ghost in another, by name, between frames. */
const placeBoth = (page, playerRoom, ghostRoom) =>
  page.evaluate(([playerRoom, ghostRoom]) => {
    const { world, ghost } = window;
    const p = world.rooms.find((r) => r.name === playerRoom);
    const g = world.rooms.find((r) => r.name === ghostRoom);
    const cam = world.player.camera;
    cam.position.set(p.light.position.x, cam.position.y, p.light.position.z);
    world.player.position.copyFrom(cam.position);
    ghost.position.set(g.light.position.x, 0, g.light.position.z);
    ghost.halt();
  }, [playerRoom, ghostRoom]).then(() => page.waitForTimeout(300));

/** Does one of the ghost's actions by name, if it would, and says what its score was. */
const perform = (page, name) =>
  page.evaluate((name) => {
    const { ghost } = window;
    const action = ghost.actions.find((a) => a.name === name);
    const score = action.score(ghost);
    if (score > 0) ghost.perform(action);
    return score;
  }, name);

/** Logs calls to a sound, by name. */
const hear = (page, names) =>
  page.evaluate((names) => {
    const { world } = window;
    window.heardLog = [];
    for (const name of names) {
      const f = world.audio[name].bind(world.audio);
      world.audio[name] = (...a) => {
        window.heardLog.push(`${world.clock.time.toFixed(2)} ${name}${typeof a[1] === "number" ? ` ${a[1].toFixed(2)}` : ""}${typeof a[2] === "string" ? ` "${a[2]}"` : ""}`);
        return f(...a);
      };
    }
  }, names);

const notes = (page) => page.evaluate(() => window.world.notebook.entries.map((e) => e.text));
const wanted = process.argv.slice(2).length > 0 ? process.argv.slice(2) : all;
let failed = false;

/** Every line said on the radio or the telephone, and when, and the notes. */
const listen = (page) =>
  page.evaluate(() => {
    const { walkie, world } = window;
    const log = (window.gagLog = { said: [], events: [] });
    const receive = walkie.receiveNow.bind(walkie);
    walkie.receiveNow = (reply, cue) => {
      log.said.push(`${world.clock.time.toFixed(1)} ${reply.speaker ?? "dispatch"}: ${reply.line}`);
      return receive(reply, cue);
    };
  });

/** Brings a search on, with the ghost two rooms or more away and them in the bedroom (as search.mjs). */
async function searchFrom(page, hidden) {
  await page.evaluate((hidden) => {
    const { world, ghost } = window;
    const r = ghost.rhythm;
    const bedroom = world.rooms.find((x) => x.name === "bedroom");
    const cam = world.player.camera;
    const at = bedroom.randomPoint();
    cam.position.set(at.x, cam.position.y, at.z);
    world.hold.stage = 1;
    r.stage = 1;
    r.openingEnds = 0;
    r.until = 1e9;
    const far = [...world.rooms].filter((x) => x.name !== "hallway").sort((a, b) => Math.hypot(b.light.position.x - at.x, b.light.position.z - at.z) - Math.hypot(a.light.position.x - at.x, a.light.position.z - at.z))[0];
    ghost.position.set(far.light.position.x, 0, far.light.position.z);
    ghost.halt();
    world.player.flashlightOn = false;
    world.player.applyFlashlight();
    if (hidden) world.hides.find((s) => s.kind === "wardrobe").interact();
    r.demandSearch();
  }, hidden);
}

for (const name of wanted) {
  console.log(`\n== ${name} ==`);
  const game = await open({ query: name === "cap" ? "" : "gags", caseNumber: 5200 + all.indexOf(name) });
  const { page } = game;
  await listen(page);
  // Some of them wait until it has noticed them.
  await page.evaluate(() => (window.world.hold.stage = 1));
  let ok = false;

  if (name === "stapler") {
    await searchFrom(page, false);
    for (let i = 0; i < 120 && !ok; i++) {
      await page.waitForTimeout(1000);
      const s = await page.evaluate(() => {
        const { ghost, gagLog } = window;
        return { searching: Boolean(ghost.search), distance: ghost.playerDistance.toFixed(1), room: ghost.room.name, said: gagLog.said.filter((l) => /stapler|coffee|evil spirit|mother/.test(l)) };
      });
      if (i % 5 === 0) console.log(i, s.searching ? "searching" : "-", s.room, s.distance);
      if (s.said.length > 0) {
        console.log(s.said.join("\n"), `\nghost ${s.distance} m off, in the ${s.room}`);
        await page.waitForTimeout(4000);
        console.log("after:", await page.evaluate(() => ({ room: window.ghost.room.name, distance: window.ghost.playerDistance.toFixed(1), notice: window.ghost.search?.notice?.toFixed(2) })));
        ok = true;
      }
    }
  }

  if (name === "phone") {
    await searchFrom(page, true);
    await page.evaluate(() => {
      const { world, ghost } = window;
      const t = world.telephone;
      for (const m of ["ring", "pickUp", "hangUp"]) {
        const f = t[m].bind(t);
        t[m] = (...a) => {
          window.gagLog.events.push(`${world.clock.time.toFixed(1)} telephone ${m}, ghost in the ${ghost.room.name}`);
          return f(...a);
        };
      }
      const mutter = world.audio.mutter.bind(world.audio);
      world.audio.mutter = (at, d, line) => {
        window.gagLog.events.push(`${world.clock.time.toFixed(1)} mutters "${line}" at ${at.x.toFixed(1)},${at.z.toFixed(1)}`);
        return mutter(at, d, line);
      };
    });
    for (let i = 0; i < 150 && !ok; i++) {
      await page.waitForTimeout(1000);
      const s = await page.evaluate(() => ({ searching: Boolean(window.ghost.search), events: window.gagLog.events, room: window.ghost.room.name, notes: window.world.notebook.entries.map((e) => e.text) }));
      if (i % 10 === 0) console.log(i, s.searching ? "searching" : "-", s.room);
      if (s.events.some((e) => e.includes("hangUp"))) {
        await page.waitForTimeout(3000);
        const after = await page.evaluate(() => ({ searching: Boolean(window.ghost.search), room: window.ghost.room.name, notes: window.world.notebook.entries.map((e) => e.text) }));
        console.log(s.events.join("\n"), "\nafter:", after);
        ok = after.searching;
      }
      if (!s.searching && i > 20) break;
    }
  }

  if (name === "flush") {
    const r = await page.evaluate(() => {
      const { world, ghost } = window;
      const bath = world.house.rooms.bathroom;
      // Another room, far enough off, and in earshot.
      const far = world.house.rooms.hallway;
      const cam = world.player.camera;
      cam.position.set(far.light.position.x, cam.position.y, far.light.position.z);
      ghost.position.set(bath.light.position.x, 0, bath.light.position.z);
      ghost.halt();
      return { far: far.name };
    });
    await page.waitForTimeout(500);
    const s = await page.evaluate(() => {
      const { ghost, world } = window;
      const action = ghost.actions.find((a) => a.name === "flush");
      const score = action.score(ghost);
      if (score > 0) ghost.perform(action);
      return { score, room: ghost.room.name, player: world.player.room.name };
    });
    console.log(r.far, s);
    await page.waitForTimeout(7000);
    const notes = await page.evaluate(() => window.world.notebook.entries.map((e) => e.text));
    console.log("notes", notes);
    // Once a visit.
    const again = await page.evaluate(() => window.ghost.actions.find((a) => a.name === "flush").score(window.ghost));
    console.log("score again", again);
    ok = notes.some((n) => /toilet|flushed/i.test(n)) && again === 0;
  }

  if (name === "sticks") {
    const s = await page.evaluate(async () => {
      const { world, ghost } = window;
      const door = world.doors.find((d) => d.rooms.some((r) => r.name === "kitchen")) ?? world.doors[0];
      const room = door.rooms[0];
      world.player.camera.position.set(door.center.x + 2, world.player.camera.position.y, door.center.z + 2);
      door.open();
      await new Promise((done) => world.clock.after(2, done));
      ghost.position.set(door.center.x, 0, door.center.z);
      ghost.room = room;
      ghost.haunting.aggression = 1;
      ghost.agitation = 1;
      ghost.halt();
      const action = ghost.actions.find((a) => a.name === "door");
      const log = [];
      const sounds = world.audio;
      for (const m of ["slam", "doorThud", "doorShut"]) {
        const f = sounds[m].bind(sounds);
        sounds[m] = (...a) => {
          log.push(`${world.clock.time.toFixed(2)} ${m}`);
          return f(...a);
        };
      }
      // It only slams when nasty enough, which is rolled: try until it has.
      for (let i = 0; i < 20 && !door.sticks; i++) {
        if (!door.isOpen) {
          door.open();
          await new Promise((done) => world.clock.after(2, done));
        }
        ghost.position.set(door.center.x, 0, door.center.z);
        ghost.perform(action);
        await new Promise((done) => world.clock.after(0.3, done));
      }
      const angles = [];
      for (let i = 0; i < 30; i++) {
        await new Promise((done) => world.clock.after(0.2, done));
        angles.push(door.gap.toFixed(2));
      }
      return { door: door.spec.name, sticks: door.sticks, isOpen: door.isOpen, angles: angles.join(" "), log };
    });
    console.log(s);
    await page.waitForTimeout(2000);
    const notes = await page.evaluate(() => window.world.notebook.entries.map((e) => e.text));
    console.log("notes", notes);
    ok = s.sticks && s.isOpen && !s.log.some((l) => l.includes(" slam"));
  }

  if (name === "wrong") {
    const s = await page.evaluate(async () => {
      const { world } = window;
      const t = world.telephone;
      const cam = world.player.camera;
      cam.position.set(t.at.x - 0.8, cam.position.y, t.at.z);
      t.ring();
      await new Promise((done) => world.clock.after(1, done));
      t.interact();
      await new Promise((done) => world.clock.after(7, done));
      return window.gagLog.said;
    });
    console.log(s.join("\n"));
    ok = s.some((l) => l.startsWith(`${l.split(" ")[0]} Somebody, on the telephone`));
  }

  if (name === "tired") {
    const s = await page.evaluate(async () => {
      const { world } = window;
      const nb = world.notebook;
      nb.nerves = () => 0.1;
      for (let i = 0; i < 40; i++) {
        nb.addOnceOver({ text: "Heard a door slam", kind: "door", room: "hallway", weight: Infinity }, {});
        for (let f = 0; f < 3; f++) await new Promise((done) => requestAnimationFrame(done));
        // Half a minute on, without waiting it out.
        world.clock.time += 30;
      }
      return nb.entries.filter((e) => e.kind === "door").map((e) => e.text);
    });
    const tired = s.filter((t) => t !== "Heard a door slam");
    console.log(`${s.length} door notes, ${tired.length} tired:`, tired);
    ok = tired.length > 0 && s.slice(0, 4).every((t) => t === "Heard a door slam");
  }

  if (name === "rehearse") {
    await hear(page, ["rehearsal"]);
    await placeBoth(page, "hallway", "back hall");
    let score = await perform(page, "rehearse");
    if (score === 0) {
      await placeBoth(page, "living room", "hallway");
      score = await perform(page, "rehearse");
    }
    await page.waitForTimeout(16000);
    const heard = await page.evaluate(() => window.heardLog);
    console.log("score", score, "\n" + heard.join("\n"), "\nnotes", await notes(page));
    ok = heard.length === 4;
  }

  if (name === "knock") {
    await hear(page, ["knock"]);
    await placeBoth(page, "living room", "kitchen");
    const score = await perform(page, "knock");
    await page.waitForTimeout(4000);
    const first = await page.evaluate(() => window.heardLog.splice(0));
    console.log("score", score, "first part:", first.join(", "));
    // Owed later: the clock is put on past when it's due, and they're hidden in the wardrobe.
    await placeBoth(page, "bedroom", "kitchen");
    await page.evaluate(() => {
      const { world } = window;
      world.clock.time += 250;
      world.hides.find((s) => s.kind === "wardrobe").interact();
    });
    await page.waitForTimeout(1500);
    console.log("hidden in", await page.evaluate(() => window.world.player.hiding?.spot.where), "ghost could be there:", await page.evaluate(() => window.ghost.couldBeAt(window.world.player.position)));
    const bits = await perform(page, "bits");
    await page.waitForTimeout(3000);
    const second = await page.evaluate(() => ({ heard: window.heardLog, ghost: [window.ghost.position.x.toFixed(1), window.ghost.position.z.toFixed(1)], spot: window.world.player.hiding?.spot.where }));
    console.log("bits", bits, second, "\nnotes", await notes(page));
    ok = first.length === 5 && second.heard.length === 2;
  }

  if (name === "piano") {
    await hear(page, ["piano"]);
    const room = await page.evaluate(() => window.world.piano.room.name);
    await placeBoth(page, "hallway", room);
    const score = await perform(page, "play");
    await page.waitForTimeout(9000);
    const sour = await page.evaluate(() => window.heardLog.splice(0));
    console.log("score", score, "sour:", sour.join(", "));
    // Later, once it has hold of them.
    let right = [];
    for (let i = 0; i < 8 && right.length < 7; i++) {
      await page.evaluate(() => (window.world.hold.stage = 2));
      await placeBoth(page, "hallway", room);
      await perform(page, "play");
      await page.waitForTimeout(5000);
      right = await page.evaluate(() => window.heardLog.splice(0));
    }
    console.log("right:", right.join(", "), "\nnotes", await notes(page));
    ok = sour.length === 8 && right.length === 7;
  }

  if (name === "sigh") {
    await hear(page, ["sigh"]);
    await searchFrom(page, false);
    for (let i = 0; i < 40 && !(await page.evaluate(() => Boolean(window.ghost.search))); i++) await page.waitForTimeout(1000);
    const s = await page.evaluate(async () => {
      const { world, ghost } = window;
      const bed = world.hides.find((s) => s.kind === "bed" && s.place.solid === "bed");
      bed.interact();
      await new Promise((done) => world.clock.after(1.5, done));
      const search = ghost.search;
      if (!search) return "no search";
      const random = Math.random;
      Math.random = () => 0.05;
      search.checking = { spot: bed, isThere: false, leaks: 0 };
      search.lookIn(search.checking);
      Math.random = random;
      await new Promise((done) => world.clock.after(4.5, done));
      return { hidden: world.player.hiding?.spot.where, heard: window.heardLog };
    });
    console.log(s, "\nnotes", await notes(page));
    ok = s.heard?.length === 1;
  }

  if (name === "flop") {
    const s = await page.evaluate(async () => {
      const { world, ghost } = window;
      const doll = world.items.find((i) => i.material === "cloth");
      const room = world.roomAt(doll.mesh.position);
      const cam = world.player.camera;
      const at = doll.mesh.position;
      // A couple of metres off, in the same room, where it can be seen.
      for (const [x, z] of [[at.x + 2.2, at.z], [at.x - 2.2, at.z], [at.x, at.z + 2.2], [at.x, at.z - 2.2]]) {
        cam.position.set(x, cam.position.y, z);
        cam.rotation.set(0.3, Math.atan2(at.x - x, at.z - z), 0);
        world.player.position.copyFrom(cam.position);
        ghost.position.set(at.x, 0, at.z);
        ghost.halt();
        await new Promise((done) => world.clock.after(0.3, done));
        if (ghost.playerInRoom && world.player.canSee(at)) break;
      }
      const from = at.clone();
      const all = world.items;
      world.items = [doll];
      const action = ghost.actions.find((a) => a.name === "throw");
      const score = action.score(ghost);
      if (score > 0) ghost.perform(action);
      world.items = all;
      await new Promise((done) => world.clock.after(3, done));
      return { item: doll.mesh.name, room: room.name, score, moved: Math.hypot(doll.mesh.position.x - from.x, doll.mesh.position.z - from.z).toFixed(2) };
    });
    await page.waitForTimeout(2000);
    console.log(s, "\nnotes", await notes(page));
    ok = s.score > 0 && Number(s.moved) < 1.6 && (await notes(page)).some((n) => /didn't get far|a foot|tried to throw/.test(n));
  }

  if (name === "paperwork") {
    const lines = await page.evaluate(() => {
      const { walkie, world } = window;
      const entry = () => ({ text: "x", kind: "figure", room: "hallway", weight: Infinity, time: world.clock.time, from: "hallway", pulse: { bpm: 90, strength: 0.5 } });
      const random = Math.random;
      Math.random = () => 0.1;
      const said = [walkie.dispatch.aboutFigure(entry()), walkie.dispatch.aboutFigure(entry()), walkie.dispatch.aboutFigure(entry())];
      Math.random = random;
      return said;
    });
    console.log(lines.join("\n"));
    ok = lines.filter((l) => /form|unknown|tall|blank/.test(l)).length === 1;
  }

  if (name === "saga") {
    const lines = await page.evaluate(() => {
      const { walkie } = window;
      const random = Math.random;
      Math.random = () => 0.1;
      const said = [];
      for (let i = 0; i < 5; i++) said.push(walkie.nextSaga());
      Math.random = random;
      return said.map((c) => (c ? `${c[1]} / ${c[2]}` : "-"));
    });
    console.log(lines.join("\n"));
    // And one on the air, as the channel has it.
    await hear(page, ["chatter"]);
    const aired = await page.evaluate(async () => {
      const { walkie, world } = window;
      walkie.saga.next = 0;
      const random = Math.random;
      Math.random = () => 0.1;
      walkie.nextChatter = 0;
      walkie.updateChatter();
      Math.random = random;
      await new Promise((done) => world.clock.after(8, done));
      return window.heardLog;
    });
    console.log("aired:", aired);
    ok = lines.slice(0, 4).every((l) => l !== "-") && lines[4] === "-";
  }

  if (name === "cap") {
    const s = await page.evaluate(async () => {
      const gags = await import("/src/gags.ts");
      gags.happened("stapler");
      gags.happened("flush");
      return ["phone call", "sticks", "wrong number", "rehearse", "knock", "piano", "sigh", "flop", "paperwork", "saga"].filter((g) => gags.may(g));
    });
    console.log("allowed after two:", s);
    ok = s.length === 0;
  }

  if (game.errors.length > 0) {
    console.log("errors", game.errors);
    ok = false;
  }
  console.log(ok ? "ok" : "FAILED");
  failed ||= !ok;
  await game.close();
}
process.exit(failed ? 1 : 0);
