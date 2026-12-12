// Two officers in one house: a host and a guest, each in its own window, joined through the dev server's relay the way
// players join (Together on the title, a code). Needs the dev server (`npm run dev`), restarted since vite.config.mjs.
//   npm run together                  checks that the guest's house follows the host's, and the host hears the guest
//   npm run together -- --port 5174   another server
//   npm run together -- --keep        leaves both windows open at the end, to look round in
//   npm run together -- --only night,radio   joining, then only these parts (SECTIONS), each about a minute or two
//   npm run together -- --failed      only the parts that failed last time (out/together/failed.json), after a fix
//   npm run together -- --site motel --only motel   the motel's own things, as a guest sees them (skipped in the house)
//   npm run together -- --site station --only garage   the garage's: the cold room's latch and a pump's dial (skipped elsewhere;
//                                     the garage is built with all 12 rooms unless --rooms, since only some have the cold room)
//   npm run together -- --lag 200 --jitter 60 --stall 40,4   the guest far away: each message to or from the relay held
//                                     200 ms plus up to 60, in order, and the line frozen 4 s about every 40 s
// It fails on console errors in either window and on each check below. Screenshots of both views go in out/together/.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args[at + 1];
};
const port = arg("port", "5173");
const caseNumber = arg("case", "12345");
const base = `http://localhost:${port}/`;
const out = "out/together";
mkdirSync(out, { recursive: true });
// The parts after joining, in order. Each sets up what it needs, so any of them can run alone.
const SECTIONS = ["sync", "night", "pursuit", "radio", "uniform", "drop", "motel", "garage", "taken"];
const site = arg("site", "house");
// The garage has its cold room only in some layouts: with every extra room, so the garage part has it to check.
const roomCount = arg("rooms", site === "station" ? "12" : null);
const lastFailed = existsSync(`${out}/failed.json`) ? JSON.parse(readFileSync(`${out}/failed.json`, "utf8")) : SECTIONS;
const wanted = args.includes("--failed") ? lastFailed : (arg("only", null)?.split(",") ?? SECTIONS);
for (const w of wanted) if (w !== "join" && !SECTIONS.includes(w)) {
  console.error(`No part called ${w}: ${SECTIONS.join(", ")}`);
  process.exit(1);
}
const runs = (name) => wanted.includes(name);
let section = "join";
const failedIn = new Set();

// Both windows keep drawing and running while the other is in front. One browser, not a kept profile each (`browse` in
// launch.mjs): two browsers of their own were no faster, since this waits on real time, and the guest's window, out of sight,
// then went without frames (2026-12-09).
const browser = await chromium.launch({
  headless: false,
  args: ["--mute-audio", "--force_high_performance_gpu", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"],
});
const problems = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) problems.push(what), failedIn.add(section);
};
const begin = (name) => {
  section = name;
  console.log(`--- ${name}`);
};

async function officer(name) {
  // Separate contexts, so each has its own storage, as two players' browsers would.
  const context = await browser.newContext({ viewport: { width: 900, height: 560 } });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(`${m.text()} @ ${m.location().url}:${m.location().lineNumber}`));
  page.on("pageerror", (e) => errors.push(String(e.stack ?? e).slice(0, 600)));
  if (name === "guest") await farAway(context);
  // On a long line, a set wait for something to have come across waits the way there and back too, and a freeze on it.
  if (roundTrip) {
    const wait = page.waitForTimeout.bind(page);
    page.waitForTimeout = (ms) => wait(ms + roundTrip);
    const until = page.waitForFunction.bind(page);
    page.waitForFunction = (f, a, options) => until(f, a, options?.timeout ? { ...options, timeout: options.timeout + roundTrip } : options);
  }
  // What goes over the line, for what playing together costs in bandwidth.
  const wire = { sent: 0, got: 0, sends: 0, gets: 0, largest: 0 };
  page.on("websocket", (ws) => {
    ws.on("framesent", (f) => {
      wire.sent += f.payload.length;
      wire.sends++;
      wire.largest = Math.max(wire.largest, f.payload.length);
    });
    ws.on("framereceived", (f) => {
      wire.got += f.payload.length;
      wire.gets++;
    });
  });
  // A window that isn't in front is refused the mouse, so capture is faked, as in smoke.
  await page.addInitScript(() => {
    let locked = null;
    const changed = () => setTimeout(() => document.dispatchEvent(new Event("pointerlockchange")));
    Object.defineProperty(Document.prototype, "pointerLockElement", { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () {
      locked = this;
      changed();
      return Promise.resolve();
    };
    Document.prototype.exitPointerLock = () => {
      locked = null;
      changed();
    };
  });
  return { name, page, errors, wire };
}

// The guest on a line of its own: `--lag` ms each way, plus up to `--jitter`, and with `--stall every,seconds` nothing at all
// for a few seconds now and then, the way wifi goes. Messages stay in order, as they do over a real WebSocket: a late one
// holds up the rest, which then come in a bunch. Done between the page and the relay, so neither knows.
const lag = Number(arg("lag", 0));
const jitter = Number(arg("jitter", 0));
const [every, length] = (arg("stall", "") || "0,0").split(",").map(Number);
/** How much later the guest can hear of something than the host does: waits on what reaches the guest add it. */
const late = lag + jitter;
/** The most a wait for an answer from the guest's game can take: there and back, and a freeze on the way. */
const roundTrip = 2 * late + length * 1000;
/** No freezes while it's set, for a check of how smooth something is over a second or two. */
let calm = false;
async function farAway(context) {
  if (!lag && !jitter && !every) return;
  let stalledUntil = 0;
  if (every) {
    const next = () =>
      setTimeout(() => {
        if (calm) return next();
        stalledUntil = Date.now() + length * 1000;
        console.log(`(the guest's line freezes for ${length} s)`);
        next();
      }, every * 1000 * (0.6 + Math.random() * 0.8)).unref();
    next();
  }
  await context.routeWebSocket(/\/relay/, (ws) => {
    const server = ws.connectToServer();
    // One queue each way, let out in order: a timer per message isn't, since Node fires timers of different lengths that
    // come due in the same millisecond in no set order, which once had the welcome reach the guest before the joining.
    const held = (send) => {
      const queue = [];
      let last = 0;
      let timer = null;
      const drain = () => {
        timer = null;
        while (queue.length && queue[0].at <= Date.now()) {
          try {
            send(queue.shift().message);
          } catch {
            // The line closed with this still on it.
          }
        }
        if (queue.length) timer = setTimeout(drain, Math.max(0, queue[0].at - Date.now()));
      };
      return (message) => {
        const now = Date.now();
        last = Math.max(now + lag + Math.random() * jitter, last, stalledUntil > now ? stalledUntil + lag : 0);
        queue.push({ at: last, message });
        if (!timer) timer = setTimeout(drain, Math.max(0, last - now));
      };
    };
    ws.onMessage(held((m) => server.send(m)));
    server.onMessage(held((m) => ws.send(m)));
  });
}

const ready = (page) => page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 180000 });
const status = (page) => page.evaluate(() => document.getElementById("together-status").textContent);

const host = await officer("host");
const guest = await officer("guest");
try {
  // `--drive`: both are driven there through dispatch's opening (src/ride.ts), where otherwise they start at the door.
  const driven = process.argv.includes("--drive");
  await Promise.all([host.page.goto(`${base}?case=${caseNumber}&weather=clear&site=${site}${roomCount ? `&rooms=${roomCount}` : ""}${driven ? "&drive" : ""}`), guest.page.goto(`${base}${driven ? "?drive" : ""}`)]);
  await Promise.all([ready(host.page), ready(guest.page)]);
  for (const { page } of [host, guest]) {
    await page.mouse.click(450, 280);
    await page.waitForTimeout(1500);
    await page.click("#together-open");
  }
  await host.page.click("#host");
  await host.page.waitForFunction(() => /code: \w{5}/.test(document.getElementById("together-status").textContent), null, { timeout: 10000 });
  const code = /code: (\w{5})/.exec(await status(host.page))[1];
  console.log(`visit ${code}`);
  await guest.page.fill("#join-code", code);
  await guest.page.click("#join");
  await guest.page.waitForURL(/join=/, { timeout: 15000 + roundTrip });
  check(guest.page.url().includes(`case=${caseNumber}`), "the guest loads the host's case");
  await ready(guest.page);
  await host.page.waitForFunction(() => /at the car/.test(document.getElementById("together-status").textContent), null, { timeout: 30000 });
  check(true, "the host hears that the guest is at the car");

  // The same house: the same rooms, and the same things in the same places.
  const layout = (page) => page.evaluate(() => JSON.stringify({ rooms: window.world.rooms.map((r) => [r.name, r.minX, r.maxZ]), items: window.world.items.map((i) => [i.mesh.name, i.mesh.position.x.toFixed(2), i.mesh.position.z.toFixed(2)]) }));
  check((await layout(host.page)) === (await layout(guest.page)), "both built the same house");

  for (const { page } of [host, guest]) {
    if (await page.isVisible("#panel-together")) await page.click("#panel-together .back");
    await page.click("#go");
  }
  await host.page.waitForTimeout(1000);
  if (driven) {
    const riding = (page) => page.evaluate(() => ({ state: window.ride.state, seated: window.world.player.isSeated, riders: window.ride.riders.map((r) => r.isEnabled()), shown: window.mirror.officers[0].meshes.some((m) => m.isEnabled() && m.isVisible) }));
    await host.page.waitForTimeout(3000);
    const [h, g] = [await riding(host.page), await riding(guest.page)];
    check(h.state === "driving" && h.seated && !h.riders[0] && h.riders[1], `the host is driven there beside dispatch, the guest a shape behind (${JSON.stringify(h)})`);
    check(g.state === "driving" && g.seated && g.riders[0] && !g.riders[1], `the guest is driven there in the back, the host a shape in front (${JSON.stringify(g)})`);
    check(!g.shown && !h.shown, "neither's officer stands in the car in the other's game");
    for (const { page } of [host, guest]) await page.waitForFunction(() => window.ride.state === "parked", null, { timeout: 120000 });
    check(true, "both pull up once the host's mic check is done");
    await host.page.waitForTimeout(1500);
    for (const { page } of [host, guest]) await page.keyboard.press("e");
    await host.page.waitForTimeout(3500);
    const out = (page) => page.evaluate(() => !window.ride.isOn && !window.world.player.isSeated && Math.abs(window.world.player.camera.position.z) < 9);
    check((await out(host.page)) && (await out(guest.page)), "both get out at the door");
  }
  // Dispatch's opening is the host's: skipping it unlocks the door in both.
  else await host.page.evaluate(() => window.walkie.skipIntro());
  await guest.page.waitForFunction(() => window.world.frontDoor.unlocked, null, { timeout: 5000 }).then(
    () => check(true, "the front door unlocks for the guest when the host's dispatch says so"),
    async () => {
      const state = (page) => page.evaluate(() => `door ${window.world.frontDoor.unlocked ? "unlocked" : "locked"}, menu ${document.getElementById("menu").hidden ? "gone" : "up"}, in ${Boolean(window.world.player.isActive)}`);
      check(false, `the front door unlocks for the guest when the host's dispatch says so (host: ${await state(host.page)}; guest: ${await state(guest.page)})`);
      await guest.page.waitForTimeout(10000);
      console.log(`      10 s later, guest: ${await state(guest.page)}`);
    },
  );

  // The guest asks the front door open from outside, and the host's house opens it.
  await guest.page.evaluate(() => window.world.frontDoor.interact());
  await host.page.waitForTimeout(1500);
  check(await host.page.evaluate(() => window.world.frontDoor.isOpen), "the guest's knock opens the host's front door");

  // Both inside, in the hallway, facing each other.
  const place = (page, x, z, yaw) => page.evaluate(([x, z, yaw]) => {
    const { camera } = window.world.player;
    camera.position.set(x, 1.7, z);
    camera.rotation.set(0.05, yaw, 0);
  }, [x, z, yaw]);
  const hall = await host.page.evaluate(() => {
    const r = window.world.house.rooms.hallway;
    return { x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 };
  });
  await place(host.page, hall.x, hall.z - 1, 0);
  await place(guest.page, hall.x, hall.z + 1.5, Math.PI);
  await host.page.waitForTimeout(1500);
  const seen = await guest.page.evaluate(() => [...window.mirror.officers[0].eyes.asArray()].map((n) => +n.toFixed(2)));
  check(Math.abs(seen[0] - hall.x) < 0.3 && Math.abs(seen[2] - (hall.z - 1)) < 0.3, `the guest sees the host where they are (${seen})`);
  const seenBack = await host.page.evaluate(() => [...window.mirror.officers[0].eyes.asArray()].map((n) => +n.toFixed(2)));
  check(Math.abs(seenBack[2] - (hall.z + 1.5)) < 0.3, `the host sees the guest where they are (${seenBack})`);
  await host.page.screenshot({ path: `${out}/host-sees-guest.png` });
  await guest.page.screenshot({ path: `${out}/guest-sees-host.png` });

  const rooms = await host.page.evaluate(() => window.world.rooms.map((r) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 })));
  const seconds = Number(arg("seconds", "90"));
  // The ghost about and busy, for the parts that need it.
  let awake = false;
  const wake = async () => {
    if (awake) return;
    awake = true;
    await host.page.evaluate(() => {
      window.world.hold.keepAt(2);
      window.world.visibility = 6;
    });
  };

  if (runs("sync")) {
  begin("sync");
  // A door and a lamp in the host's house, then in the guest's.
  const door = await host.page.evaluate(() => {
    const index = window.world.doors.findIndex((d) => !d.isOpen);
    window.world.doors[index].open();
    return index;
  });
  const room = await host.page.evaluate(() => {
    const room = window.world.rooms.find((r) => !r.lit);
    room.setLit(true);
    return room.name;
  });
  // Watched in the guest's game as it swings: it only ever goes one way. Swung there as well as followed, it went back on itself.
  const swing = await guest.page.evaluate(
    (i) =>
      new Promise((done) => {
        const angles = [];
        const sample = () => {
          angles.push(window.world.doors[i].angle);
          if (angles.length < 90) requestAnimationFrame(sample);
          else done(angles);
        };
        sample();
      }),
    door,
  );
  const steps = swing.slice(1).map((a, i) => a - swing[i]).filter((d) => Math.abs(d) > 1e-4);
  check(steps.length > 3 && (steps.every((d) => d > 0) || steps.every((d) => d < 0)), `a door swinging in the host's house swings one way in the guest's (${steps.length} steps)`);
  await host.page.waitForTimeout(1000);
  const [hostDoor, guestDoor] = await Promise.all([host.page, guest.page].map((p) => p.evaluate((i) => window.world.doors[i].angle, door)));
  check(Math.abs(hostDoor - guestDoor) < 0.02, `a door the host's house opens opens in the guest's (${hostDoor.toFixed(2)} / ${guestDoor.toFixed(2)})`);
  check(await guest.page.evaluate((name) => window.world.rooms.find((r) => r.name === name).lit, room), `a lamp lit in the host's house is lit in the guest's (${room})`);
  // On, and giving light: its filament has to have warmed in the guest's game too, or it's a lit lamp in a dark room.
  const [hostLamp, guestLamp] = await Promise.all([host.page, guest.page].map((p) => p.evaluate((name) => window.world.rooms.find((r) => r.name === name).light.intensity, room)));
  check(hostLamp > 0 && guestLamp > 0.9 * hostLamp, `and gives as much light there (${hostLamp.toFixed(2)} / ${guestLamp.toFixed(2)})`);
  // The host's flashlight is a light in the guest's game, on what's in the rooms it reaches.
  const lamp = await guest.page.evaluate(() => {
    const { lamp } = window.mirror.officers[0];
    return { on: lamp.isEnabled(), level: lamp.intensity, reaches: lamp.includedOnlyMeshes.length };
  });
  check(lamp.on && lamp.level > 1 && lamp.reaches > 10, `the host's flashlight lights the guest's house (${JSON.stringify(lamp)})`);

  // The guest shuts that door: it's done in the host's house, and comes back to theirs.
  await guest.page.evaluate((i) => window.world.doors[i].interact(), door);
  await host.page.waitForTimeout(2500);
  check(!(await host.page.evaluate((i) => window.world.doors[i].isOpen, door)), "a door the guest uses is used in the host's house");

  // The figure, shown in the host's game. Put on for the host alone, the guest sees nothing there; crossing the hall, both do.
  await host.page.evaluate(([x, z]) => {
    const { figure } = window;
    figure.show();
    figure.root.position.set(x, 0, z);
  }, [hall.x + 0.6, hall.z + 0.2]);
  await host.page.waitForTimeout(800);
  check(!(await guest.page.evaluate(() => window.figure.root.isEnabled(false))), "a sighting put on for the host isn't shown to the guest");
  await host.page.evaluate(() => void Object.defineProperty(window.ghost, "sighting", { get: () => "cross", configurable: true }));
  await host.page.waitForTimeout(800);
  const figure = await guest.page.evaluate(() => ({ on: window.figure.root.isEnabled(false), x: window.figure.root.position.x }));
  check(figure.on && Math.abs(figure.x - (hall.x + 0.6)) < 0.05, "a crossing is shown to both, where it is");
  await guest.page.screenshot({ path: `${out}/guest-sees-figure.png` });
  // Walking, it walks in the guest's game too: led there smoothly, not put there fifteen times a second, which its walk read as
  // steps taken unseen with standing still between. Not through a freeze, which would stop it for anyone: any under way is let end.
  calm = true;
  if (every) await new Promise((done) => setTimeout(done, length * 1000 + late));
  await host.page.evaluate(
    ([x, z]) =>
      void new Promise((done) => {
        const began = performance.now();
        const go = () => {
          const t = (performance.now() - began) / 1000;
          window.figure.root.position.set(x + 0.6 - 1.2 * t, 0, z + 0.2);
          if (t < 2.5) requestAnimationFrame(go);
          else done();
        };
        go();
      }),
    [hall.x, hall.z],
  );
  // Not until it's had time to come down the guest's line, and the guest's game plays it a moment behind (`FIGURE_BEHIND`).
  await new Promise((done) => setTimeout(done, late + 200));
  const walk = await guest.page.evaluate(
    () =>
      new Promise((done) => {
        const xs = [];
        const strides = [];
        const began = performance.now();
        const sample = () => {
          xs.push(window.figure.root.position.x);
          strides.push(window.figure.stride);
          // Well inside the host's 2.5 s walk, so none of it is after it stopped.
          if (performance.now() - began < 1500) requestAnimationFrame(sample);
          else done({ xs, strides });
        };
        sample();
      }),
  );
  calm = false;
  const moves = walk.xs.slice(1).map((x, i) => Math.abs(x - walk.xs[i]));
  const still = moves.filter((d) => d < 1e-5).length / moves.length;
  const stride = walk.strides.slice(walk.strides.length / 3).reduce((a, b) => a + b, 0) / (walk.strides.length - Math.floor(walk.strides.length / 3));
  check(still < 0.2 && stride > 0.3, `a figure walking in the host's house walks in the guest's (still in ${(100 * still).toFixed(0)}% of frames, stride ${stride.toFixed(2)})`);
  await host.page.evaluate(() => window.figure.hide());
  await host.page.waitForTimeout(500);
  check(!(await guest.page.evaluate(() => window.figure.root.isEnabled(false))), "and hidden when it hides");

  // A sound at a place, made again in the guest's game.
  await guest.page.evaluate(() => {
    window.heardFromHost = [];
    const replay = window.audio.replay.bind(window.audio);
    window.audio.replay = (name, args) => {
      window.heardFromHost.push(name);
      replay(name, args);
    };
  });
  await host.page.evaluate(([x, z]) => window.audio.knock(new window.world.player.camera.position.constructor(x, 1.2, z)), [hall.x, hall.z]);
  await host.page.waitForTimeout(800);
  check((await guest.page.evaluate(() => window.heardFromHost)).includes("knock"), "a knock in the host's house is heard in the guest's");

  // What the house gets in play is built in the guest's too, where it is, and goes when it goes.
  const built = await host.page.evaluate(() => {
    const room = window.world.house.rooms.hallway;
    const kit = window.world.house.kits.get(room);
    kit.box("matte", [room.minX + 0.3, 1, room.minZ + 0.3], [room.minX + 0.4, 1.1, room.minZ + 0.4], "#7a1010");
    const [mesh] = kit.build([room]);
    window.builtInPlay = mesh;
    return mesh.getBoundingInfo().boundingBox.centerWorld.asArray();
  });
  await host.page.waitForTimeout(600);
  const copy = await guest.page.evaluate((at) => window.scene.meshes.some((m) => m.name === "detail-matte" && m.getBoundingInfo().boundingBox.centerWorld.subtract(new m.position.constructor(...at)).length() < 0.01), built);
  check(copy, "something built in play in the host's house is built in the guest's, where it is");
  await host.page.evaluate(() => window.builtInPlay.dispose());
  await host.page.waitForTimeout(600);
  const gone = await guest.page.evaluate((at) => !window.scene.meshes.some((m) => m.name === "detail-matte" && m.getBoundingInfo().boundingBox.centerWorld.subtract(new m.position.constructor(...at)).length() < 0.01), built);
  check(gone, "and is gone from it when it goes");

  // Lightning is the host's, and strikes in both skies at once.
  await guest.page.evaluate(() => {
    window.bolts = 0;
    window.together.on("bolt", () => window.bolts++);
  });
  await host.page.evaluate(() => window.weather.strike(0.9));
  await host.page.waitForTimeout(600);
  check((await guest.page.evaluate(() => [window.bolts, window.weather.rollsLightning])).join() === "1,false", "a bolt in the host's sky strikes in the guest's, which rolls none of its own");

  // What the guest does is heard by the ghost, which is the host's.
  await host.page.evaluate(() => {
    window.noises = [];
    window.noisesBy = [];
    window.world.onNoise.add((n) => {
      window.noises.push(n.loudness);
      window.noisesBy.push(n.by === window.pursuit.standInFor(1) ? "guest" : n.by === window.world.player ? "host" : "nobody");
    });
  });
  await guest.page.evaluate(() => window.world.makeNoise(window.world.player.position, 0.7));
  await host.page.waitForTimeout(800);
  check((await host.page.evaluate(() => window.noises)).includes(0.7), "a noise the guest makes is heard in the host's house");
  // Theirs, not the host's: a search only counts the steps of the one it's looking for.
  const whose = await host.page.evaluate(() => ({ company: window.world.company, byGuest: window.noisesBy.at(-1) === "guest" }));
  check(whose.company === 2 && whose.byGuest, `the host's house knows there are two, and whose noise it was (${JSON.stringify(whose)})`);

  // How another officer's light looks in the dark: from the side, and pointed at you.
  await host.page.evaluate(() => window.world.rooms.forEach((r) => r.setLit(false)));
  await place(host.page, hall.x + 0.5, hall.z - 1.5, -0.5);
  await place(guest.page, hall.x + 0.6, hall.z + 1.8, Math.PI + 0.2);
  await host.page.waitForTimeout(1500);
  await guest.page.screenshot({ path: `${out}/guest-sees-light-from-side.png` });
  await place(host.page, hall.x, hall.z - 1.5, 0);
  await place(guest.page, hall.x, hall.z + 1.5, Math.PI);
  await host.page.waitForTimeout(1500);
  await guest.page.screenshot({ path: `${out}/guest-in-host-light.png` });

  // The radio on the side, switched on in the host's house: on in the guest's, and offered to be switched off there.
  await host.page.evaluate(() => window.world.radio.setOn(true));
  await host.page.waitForTimeout(800);
  const radio = await guest.page.evaluate(() => ({ on: window.world.radio.on, label: window.world.radio.label() }));
  check(radio.on && radio.label === "Radio off", `a radio switched on in the host's house is on in the guest's (${JSON.stringify(radio)})`);
  await host.page.evaluate(() => window.world.radio.setOn(false));

  // A tap left running and a window open in the host's house: the water seen and heard in the guest's, and the draft heard
  // there, since neither the water's sound nor the draft's is sent (`Mirror.follow`, `HouseWindow.update`).
  await host.page.evaluate(() => {
    window.world.taps[0].setRunning(true);
    window.world.windows.find((w) => !w.isOpen)?.open();
  });
  await host.page.waitForTimeout(2500);
  const wet = await guest.page.evaluate(() => {
    const tap = window.world.taps[0];
    const open = window.world.windows.filter((w) => w.lift > 0.02);
    return { running: tap.isRunning, seen: tap.stream.isVisible, label: tap.label(), open: open.length, drafty: open.some((w) => w.isDrafty) };
  });
  check(wet.running && wet.seen && wet.label === "Turn off tap", `a tap left running in the host's house runs in the guest's (${JSON.stringify(wet)})`);
  check(wet.open > 0 && wet.drafty, `a window opened in the host's house is open in the guest's, with its draft (${JSON.stringify(wet)})`);
  await host.page.evaluate(() => {
    window.world.taps[0].setRunning(false);
    for (const w of window.world.windows) if (w.isOpen) w.close();
  });

  // A lamp the guest switches is shown switched at once, and the host's house agrees.
  const switched = await guest.page.evaluate(() => {
    const lamp = window.world.switches.find((s) => !s.room.dead);
    const was = lamp.room.lit;
    lamp.interact();
    return { name: lamp.room.name, was, now: lamp.room.lit };
  });
  await host.page.waitForTimeout(1500);
  const agreed = await Promise.all([host.page, guest.page].map((p) => p.evaluate((name) => window.world.rooms.find((r) => r.name === name).lit, switched.name)));
  check(switched.now !== switched.was && agreed[0] === switched.now && agreed[1] === switched.now, `a lamp the guest switches is switched at once, and stays so (${JSON.stringify({ ...switched, host: agreed[0], guest: agreed[1] })})`);

  // What the guest reads counts in the visit, which is the host's.
  const paper = await guest.page.evaluate(() => {
    const { finds } = window.world;
    const i = finds.all.findIndex((f) => !f.added);
    finds.read(finds.all[i]);
    finds.putDown();
    return i;
  });
  await host.page.waitForTimeout(800);
  check(await host.page.evaluate((i) => window.world.finds.found.includes(window.world.finds.all[i]), paper), "something the guest reads is read in the host's visit");

  // The house sent afresh with more made in it than the relay takes at once (256 KB): in pieces, and the line stays up.
  await host.page.evaluate(() => {
    const room = window.world.house.rooms.hallway;
    const kit = window.world.house.kits.get(room);
    window.builtMany = [];
    for (let i = 0; i < 160; i++) {
      const x = room.minX + 0.2 + (i % 16) * 0.05;
      const y = 0.3 + Math.floor(i / 16) * 0.05;
      kit.box("matte", [x, y, room.minZ + 0.2], [x + 0.03, y + 0.03, room.minZ + 0.23], "#2a2a2a");
      window.builtMany.push(...kit.build([room]));
    }
  });
  await host.page.waitForTimeout(1000);
  host.wire.largest = 0;
  await host.page.evaluate(() => (window.mirror.fresh = true));
  await host.page.waitForTimeout(2000);
  const afresh = await host.page.evaluate(() => ({ role: window.together.role, guests: window.together.guests.size, up: window.together.socket?.readyState === 1 }));
  const copies = await guest.page.evaluate(() => [...window.mirror.made.here.values()].filter((m) => !m.isDisposed()).length);
  check(host.wire.largest < 256 * 1024 && afresh.up && afresh.guests === 1 && copies >= 160, `the house sent afresh with a lot made in it goes in pieces under the relay's limit (largest ${(host.wire.largest / 1024).toFixed(0)} KB, ${copies} made in the guest's, ${JSON.stringify(afresh)})`);
  await host.page.evaluate(() => window.builtMany.forEach((m) => m.dispose()));

  // A guest gone from the visit while hidden leaves their hiding place free for the host.
  const freed = await host.page.evaluate(() => {
    const spot = window.world.hides[0];
    const standIn = window.pursuit.standInFor(1);
    const officer = window.mirror.officers[0];
    const pose = officer.pose;
    standIn.hiding = { spot };
    const taken = spot.isTakenElsewhere();
    officer.pose = null;
    const after = spot.isTakenElsewhere();
    standIn.hiding = null;
    officer.pose = pose;
    return { taken, after };
  });
  check(freed.taken && !freed.after, `a guest's hiding place is free once they've gone from the visit (${JSON.stringify(freed)})`);

  }

  if (runs("night")) {
  begin("night");
  // A stretch of night with the ghost about and both walking the house: nothing may go wrong in either game.
  host.wire.largest = guest.wire.largest = 0;
  const wireFrom = { host: { ...host.wire }, guest: { ...guest.wire }, at: Date.now() };
  await wake();
  await guest.page.evaluate(() => {
    window.heard = { sounds: 0, figure: 0 };
    window.together.on("a", () => window.heard.sounds++);
    window.together.on("s", (m) => (window.heard.figure += m.fc.length));
  });
  for (let t = 0; t < seconds; t += 6) {
    const [a, b] = [rooms[(t / 6) % rooms.length], rooms[(t / 6 + 3) % rooms.length]];
    await place(host.page, a.x, a.z, (t * 0.7) % 6.28);
    await place(guest.page, b.x, b.z, (t * 1.3) % 6.28);
    await host.page.waitForTimeout(6000);
  }
  const heard = await guest.page.evaluate(() => window.heard);
  const took = (Date.now() - wireFrom.at) / 1000;
  for (const who of [host, guest]) {
    const was = wireFrom[who.name];
    const { wire } = who;
    console.log(`${who.name} sent ${((wire.sent - was.sent) / took / 1024).toFixed(1)} KB/s in ${((wire.sends - was.sends) / took).toFixed(1)} messages/s (largest ${(wire.largest / 1024).toFixed(1)} KB), got ${((wire.got - was.got) / took / 1024).toFixed(1)} KB/s`);
  }
  console.log(`in ${seconds} s the guest heard ${heard.sounds} of the host's sounds and the figure was told ${heard.figure} things`);
  check(heard.sounds > 0, "the guest hears the house as the night goes on");

  }

  if (runs("pursuit")) {
  begin("pursuit");
  await wake();
  // The ghost after the guest alone: what it puts on is drawn for them and not for the host, and what it does to them reaches them.
  await guest.page.evaluate(() => {
    window.forGuest = { shown: 0, me: 0, notes: 0 };
    window.together.on("me", (m) => {
      window.forGuest.me++;
      if (m.note) window.forGuest.notes++;
    });
    window.together.on("s", (m) => m.f[8] === window.together.seat && m.f[0] === 1 && window.forGuest.shown++);
  });
  await host.page.evaluate(() => {
    window.pursuit.seat = 1;
    window.pursuit.until = Infinity;
    window.hostSawGuests = 0;
  });
  const hostRooms = rooms.slice(0, 2);
  for (let t = 0; t < seconds; t += 6) {
    const b = rooms[(t / 6 + 4) % rooms.length];
    await place(host.page, hostRooms[0].x, hostRooms[0].z, 0);
    await place(guest.page, b.x, b.z, (t * 1.1) % 6.28);
    await host.page.waitForTimeout(6000);
    // Never drawn for the host while it's for the guest.
    await host.page.evaluate(() => (window.hostSawGuests += window.figure.meshes.some((m) => m.isEnabled() && m.layerMask !== 0) && window.ghost.sighting && !["cross", "pass", "end"].includes(window.ghost.sighting) ? 1 : 0));
  }
  const forGuest = await guest.page.evaluate(() => window.forGuest);
  // The host's window minimised: the browser gives a page out of sight no frames, and its house has to go on all the same.
  const cdp = await host.page.context().newCDPSession(host.page);
  const { windowId } = await cdp.send("Browser.getWindowForTarget");
  await cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "minimized" } });
  await guest.page.evaluate(() => {
    window.sendings = 0;
    window.together.on("s", () => window.sendings++);
  });
  await guest.page.waitForTimeout(3000);
  const sendings = await guest.page.evaluate(() => window.sendings);
  // Muted, as this browser is, a page out of sight has its timers slowed too (about five a second): a player's makes sound.
  check(sendings > 8, `the host's house goes on with their window minimised (${sendings} sendings in 3 s)`);
  await cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal" } });
  console.log(`with the ghost after the guest: shown to them in ${forGuest.shown} sendings, ${forGuest.me} things done to them, ${forGuest.notes} notes`);
  check(forGuest.shown > 0 || forGuest.me > 0, "the ghost after the guest reaches them");
  check((await host.page.evaluate(() => window.hostSawGuests)) === 0, "what's put on for the guest isn't drawn for the host");
  // What the ghost puts off for later, while it's after the guest, is still about the guest when it comes.
  const later = await host.page.evaluate(
    () =>
      new Promise((done) => {
        const host = window.world.player;
        // Still after the guest: the 90 s it was put after them for may have run out, and it chose the host.
        window.pursuit.seat = 1;
        window.pursuit.until = Infinity;
        window.pursuit.asTarget(() => window.world.clock.after(0.3, () => done(window.world.player === host ? "host" : "guest")), 0);
      }),
  );
  check(later === "guest", `what's put off for later while it's after the guest is about them (${later})`);
  // Found while it's after them, the guest loses time in their own game, and the host's goes on.
  await guest.page.evaluate(() => {
    window.wentUnder = null;
    const was = window.world.player.room.name;
    const watch = () => {
      const { player } = window.world;
      if (player.isOut && !window.wentUnder) window.wentUnder = { was, at: performance.now() };
      if (window.wentUnder && !player.isOut && !window.world.lost.isOn) window.wentUnder.woke = player.room.name;
      else requestAnimationFrame(watch);
    };
    watch();
  });
  await host.page.evaluate(() => window.pursuit.asTarget(() => (window.world.lost.begin(), window.ghost.catchInFront()), 0));
  const hostWentUnder = await host.page.evaluate(() => window.world.lost.isOn);
  await guest.page.waitForFunction(() => window.wentUnder?.woke, null, { timeout: 30000 }).catch(() => {});
  const under = await guest.page.evaluate(() => window.wentUnder);
  check(!!under?.woke && under.woke !== under.was && !hostWentUnder, `found while it's after the guest, they lose time and the host doesn't (${under ? `${under.was} to ${under.woke ?? "never woke"}` : "never went under"})`);

  // Hidden, a guest is still the one it's after, and it goes by their breath (2026-12-01: hiding was a way out of being chosen).
  const coats = await host.page.evaluate(() => window.world.hides.findIndex((s) => s.kind === "coats"));
  await guest.page.waitForFunction(() => !window.world.player.isOut && !window.world.lost.isOn, null, { timeout: 30000 });
  // Close to it, and back for the host too: it gives up waiting for someone over 10 m off (`WAITS_WITHIN`), or who's gone,
  // and if it looks before their hiding has reached the host's game, it has.
  const front = await host.page.evaluate((i) => window.world.hides[i].front.asArray(), coats);
  await place(guest.page, front[0], front[2], 0);
  await host.page.waitForFunction(([x, z]) => {
    const pose = window.mirror.poseOf(1);
    return pose && !pose.gone && window.pursuit.standIns.get(1) && Math.hypot(window.pursuit.standIns.get(1).player.position.x - x, window.pursuit.standIns.get(1).player.position.z - z) < 3;
  }, [front[0], front[2]], { timeout: 30000 });
  // Where it's waiting, they're found going in, and put out of it in their game. It has to be after them: woken, it may have
  // turned to the host, waited for them at the coats instead, and found them later, which lost the host 14 minutes.
  await host.page.evaluate((i) => {
    window.pursuit.seat = 1;
    window.pursuit.until = Infinity;
    // Nothing left over from before (a search from the night, still going, walks it off the next frame): its own lying in
    // wait only ever comes when it's doing nothing else.
    window.ghost.leaveOff();
    window.ghost.lieInWait(window.world.hides[i]);
  }, coats);
  await guest.page.evaluate((i) => window.world.player.hide(window.world.hides[i]), coats);
  await guest.page.waitForFunction(() => window.world.player.hiding === null, null, { timeout: 3000 + roundTrip }).catch(() => {});
  const putOut = await guest.page.evaluate(() => window.world.player.hiding === null);
  // What each side made of it, when it wasn't.
  const why = putOut
    ? ""
    : ` (host: ${await host.page.evaluate(() => {
        const g = window.ghost;
        const s = window.pursuit.standIns.get(1)?.player;
        return JSON.stringify({ waiting: g.waiting?.spot.kind ?? null, search: !!g.search, glimpse: g.glimpse?.constructor.name ?? null, seat: window.pursuit.seat, standInHiding: s?.hiding ? { isIn: s.hiding.isIn, age: s.hiding.age } : null, putOut: [...window.pursuit.putOut.keys()] });
      })}; guest: ${await guest.page.evaluate(() => JSON.stringify({ isIn: window.world.player.hiding?.isIn, age: window.world.player.hiding?.age }))})`;
  check(putOut, `a guest who hides where it's waiting is found there, and put out of it${why}`);
  await host.page.evaluate(() => window.ghost.halt());
  // A moment out first, as a player has: the host knows a hiding from the one it put them out of by a word of them out between.
  await guest.page.waitForTimeout(1000);
  await guest.page.evaluate((i) => window.world.player.hide(window.world.hides[i]), coats);
  await guest.page.waitForTimeout(6000);
  const hidden = await host.page.evaluate((i) => {
    window.pursuit.seat = 1;
    window.pursuit.until = Infinity;
    window.pursuit.asTarget(() => {}, 0);
    const hiding = window.pursuit.standInFor(1).hiding;
    return { seat: window.pursuit.seat, spot: hiding && window.world.hides.indexOf(hiding.spot) === i, isIn: hiding?.isIn, breathed: hiding?.breathedAt > 0, shown: window.mirror.officers.find((o) => o.pose)?.root?.isEnabled(), putOut: [...window.pursuit.putOut.values()].map((o) => o.age), h: window.mirror.poseOf(1)?.h ?? null };
  }, coats);
  hidden.guest = await guest.page.evaluate(() => ({ hiding: window.world.player.hiding?.spot.kind ?? null, isIn: window.world.player.hiding?.isIn }));
  check(hidden.seat === 1 && hidden.spot && hidden.isIn && hidden.breathed && !hidden.shown, `a hidden guest is still the one it's after, hidden where they are, breathing, and not to be seen (${JSON.stringify(hidden)})`);
  // Hiding switched their set off and left it in hand, as the host's does: back on, and put away, before the radio checks.
  const offInHiding = await guest.page.evaluate(() => window.guestRadio.isOff);
  check(offInHiding, "a guest's radio switches off when they hide");
  await guest.page.evaluate(() => window.world.player.hiding?.leave());
  await guest.page.waitForTimeout(500);
  await guest.page.keyboard.press("KeyR");
  await guest.page.keyboard.press("KeyT");

  }

  if (runs("radio")) {
  begin("radio");
  // The host's radio as the guest hears it: not their lines, and not their key to answer (2026-12-01). Put up again and again
  // while it's looked for, since the host's own radio, still going, wrote over it once.
  await host.page.waitForFunction(() => window.walkie.isFree, null, { timeout: 20000 }).catch(() => {});
  await host.page.evaluate(() => {
    const comms = document.getElementById("comms");
    const put = () => {
      comms.hidden = false;
      comms.innerHTML = '<b>Your voice, on the tape:</b> "Here." <span style="visibility: hidden">Not yet.</span>  [T to answer]';
    };
    put();
    window.putRadio = setInterval(put, 100);
  });
  await guest.page.waitForFunction(() => /on the tape:/.test(document.getElementById("comms").textContent), null, { timeout: 3000 }).catch(() => {});
  const radio = await guest.page.evaluate(() => ({ text: document.getElementById("comms").textContent, unseen: document.querySelector("#comms span")?.style.visibility }));
  await host.page.evaluate(() => clearInterval(window.putRadio));
  check(/^Unit 12's voice, on the tape:/.test(radio.text) && !/\[/.test(radio.text) && radio.unseen === "hidden", `the host's radio is the host's on the guest's screen (${JSON.stringify(radio)})`);

  // One night: the guest's clock is the host's, even when theirs started late. The host's lost time is only theirs.
  // The host's night leaves out what the host lost, as the guest's clock does.
  const minutes = () => Promise.all([host.page.evaluate(() => window.world.clock.nightAt()), guest.page.evaluate(() => window.world.clock.minutesAt())]);
  const before = await minutes();
  await host.page.evaluate(() => window.world.clock.skip(30));
  await guest.page.waitForTimeout(800);
  const after = await minutes();
  check(Math.abs(before[0] - before[1]) <= 1 && after[1] - before[1] <= 1, `the guest's clock keeps the host's night, not the host's lost time (${before.join(" / ")}, then ${after.join(" / ")})`);

  // The guest's own radio (`guestRadio.ts`, `channel.ts`): what's said on the channel, as each of them reads it.
  for (const { page } of [host, guest]) {
    await page.evaluate(() => {
      window.onAir = [];
      const comms = document.getElementById("comms");
      new MutationObserver(() => {
        const text = comms.textContent.trim();
        const label = /^[^:]+:/.exec(text)?.[0];
        if (label && window.onAir.at(-1) !== label) window.onAir.push(label);
      }).observe(comms, { childList: true, subtree: true, characterData: true });
    });
  }
  const heardOn = (page) => page.evaluate(() => window.onAir.splice(0));
  // Somewhere quiet in the house for the guest, with a note to tell.
  await place(guest.page, rooms[1].x, rooms[1].z, 0);
  await guest.page.evaluate(() => window.world.notebook.addOnceOver({ text: "Heard footsteps upstairs", kind: "footsteps", room: window.world.player.room.name, weight: Infinity }, { after: 0 }));
  // On a free channel: with the host's set busy over 6 s, it's put through to the guest alone, as it should be.
  await host.page.waitForFunction(() => window.walkie.isFree, null, { timeout: 20000 }).catch(() => {});
  await guest.page.keyboard.press("KeyT");
  const menu = await guest.page.evaluate(() => document.getElementById("walkie").textContent);
  await guest.page.keyboard.press("Digit1");
  // Their call, then dispatch's answer once the channel's free.
  await host.page.waitForFunction(() => window.onAir.includes("Unit 14:") && window.onAir.lastIndexOf("Dispatch:") > window.onAir.indexOf("Unit 14:"), null, { timeout: 20000 }).catch(() => {});
  const [onHost, onGuest] = [await heardOn(host.page), await heardOn(guest.page)];
  check(/report what happened/.test(menu) && onHost.includes("Unit 14:") && onHost.includes("Dispatch:") && onGuest.includes("You:"), `a guest reports on their own radio: the host reads Unit 14 and dispatch's answer, the guest reads it as theirs (${JSON.stringify({ menu: menu.split("\n")[3], onHost, onGuest })})`);
  // Off, their set says nothing where they are, and the host's game knows.
  await guest.page.keyboard.press("KeyR");
  await host.page.waitForTimeout(800);
  const off = await host.page.evaluate(() => window.mirror.poseOf(1)?.off);
  await guest.page.keyboard.press("KeyR");
  check(off === true, "a guest can switch their radio off, and the host's game knows it");
  // Put through to them alone (the host's set off or busy): shown on their screen, not only heard. It was left unseen.
  await host.page.evaluate(() => window.channel.toGuestAlone(1, { line: "Copy, 14. Alone on this one." }));
  await guest.page.waitForFunction(() => /Alone on this one/.test(document.getElementById("comms").textContent), null, { timeout: 3000 }).catch(() => {});
  const alone = await guest.page.evaluate(() => {
    const comms = document.getElementById("comms");
    return { text: comms.textContent, shown: comms.classList.contains("show") && !comms.hidden };
  });
  check(/Dispatch: Copy, 14/.test(alone.text) && alone.shown, `dispatch put through to the guest alone is shown on their screen (${JSON.stringify(alone)})`);
  await guest.page.waitForTimeout(500);
  await heardOn(guest.page);
  // In the guest's voice, to the host: only the guest can say it wasn't them, and saying so calls it off.
  const faked = await host.page.evaluate(async () => {
    for (let i = 0; i < 40 && !window.channel.faked; i++) {
      window.pursuit.seat = 0;
      window.pursuit.asTarget(() => window.channel.fake(), 0);
      if (!window.channel.faked) await new Promise((done) => setTimeout(done, 500));
    }
    return { faked: !!window.channel.faked, lure: !!window.ghost.lure };
  });
  await guest.page.waitForTimeout(1500);
  const deniable = await guest.page.evaluate(() => window.world.deniableUntil > window.world.clock.time);
  await guest.page.keyboard.press("KeyT");
  const denyMenu = await guest.page.evaluate(() => document.getElementById("walkie").textContent);
  await guest.page.keyboard.press("Digit1");
  await host.page.waitForFunction(() => !window.ghost.lure, null, { timeout: 15000 }).catch(() => {});
  const called = await host.page.evaluate(() => ({ lure: !!window.ghost.lure, faked: !!window.channel.faked }));
  const heardFake = await heardOn(guest.page);
  check(faked.faked && faked.lure && deniable && /say that wasn't me/.test(denyMenu) && heardFake.includes("You:") && !called.lure && !called.faked, `the ghost calls the host in the guest's voice; the guest hears it as theirs and says it wasn't, and it's called off (${JSON.stringify({ faked, deniable, heardFake, called })})`);

  }

  if (runs("uniform")) {
  begin("uniform");
  // The ghost as the other officer in a doorway in the dark (`uniform.ts`), for one of them only, with the real one elsewhere.
  // Somewhere it can be put on: every room, way of looking and place for the ghost, with the lamps and the host's light off.
  const asOther = (seat) => host.page.evaluate(async (seat) => {
    const { world, ghost, pursuit } = window;
    // The crossing checked above is still said to be going on: what it shows is the ghost's own again.
    delete ghost.sighting;
    ghost.leaveOff();
    for (const room of world.rooms) if (room.lit) world.switches.find((s) => s.room === room)?.interact();
    if (world.player.flashlightOn) world.player.toggleFlashlight();
    pursuit.seat = seat;
    pursuit.until = Infinity;
    const { camera } = world.player;
    const middle = (r) => [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];
    for (const r of seat === 0 ? world.rooms : [null]) {
      for (const yaw of seat === 0 ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : [0]) {
        if (r) {
          camera.position.set(middle(r)[0], 1.7, middle(r)[1]);
          camera.rotation.set(0.05, yaw, 0);
          // Where the player is and what they see are worked out from the camera as a frame is drawn: no frame comes in this loop.
          camera.computeWorldMatrix(true);
          camera.getViewMatrix(true);
        }
        for (const g of world.rooms) {
          ghost.position.set(middle(g)[0], 0, middle(g)[1]);
          let plan = null;
          pursuit.asTarget(() => {
            plan = ghost.planUniform();
            if (plan) ghost.uniform();
          }, 0);
          if (plan) return { room: plan.room.name, sign: plan.sign };
        }
      }
    }
    return null;
  }, seat);
  // For the host: the guest out of the way, and the host's game shows it while the guest's doesn't.
  let forHost = null;
  for (const room of rooms.slice(0, 6)) {
    await place(guest.page, room.x, room.z, 0);
    await guest.page.waitForTimeout(700);
    if ((forHost = await asOther(0))) break;
  }
  await host.page.waitForTimeout(600);
  const shownToHost = await host.page.evaluate(() => ({ on: !!window.mirror.decoy.pose && window.mirror.decoy.meshes[0].isEnabled() && window.mirror.decoy.meshes[0].layerMask !== 0 }));
  const shownToGuest = await guest.page.evaluate(() => (window.mirror.decoy.pose ? { seat: window.together.seat, forMe: window.mirror.figureForMe } : false));
  check(forHost && forHost.sign === "14" && shownToHost.on && !shownToGuest, `the ghost stands in a doorway as the guest, for the host alone (${JSON.stringify({ forHost, shownToHost, shownToGuest })})`);
  await host.page.evaluate(() => window.ghost.leaveOff());
  // For the guest: the host out of the way, the guest looking each way in turn until there's a doorway for it.
  let asHost = null;
  for (const [i, yaw] of rooms.slice(0, 6).flatMap((r, i) => [0, Math.PI / 2, Math.PI, -Math.PI / 2].map((y) => [i, y]))) {
    const away = rooms.reduce((a, b) => (Math.hypot(b.x - rooms[i].x, b.z - rooms[i].z) > Math.hypot(a.x - rooms[i].x, a.z - rooms[i].z) ? b : a));
    await place(host.page, away.x, away.z, 0);
    await place(guest.page, rooms[i].x, rooms[i].z, yaw);
    await guest.page.evaluate(() => window.world.player.flashlightOn && window.world.player.toggleFlashlight());
    await guest.page.waitForTimeout(700);
    if ((asHost = await asOther(1))) break;
  }
  // As soon as it's come through the relay, which may take a while.
  const seenByGuest = await guest.page.waitForFunction(() => !!window.mirror.decoy.pose && window.mirror.decoy.meshes[0].isEnabled(), null, { timeout: 3000 }).then(() => true, () => false);
  const hiddenFromHost = await host.page.evaluate(() => ({ hidden: window.mirror.decoy.meshes[0].layerMask === 0 && window.mirror.decoy.quiet, sighting: window.ghost.sighting, for: window.pursuit.sightingFor, seat: window.pursuit.seat }));
  check(asHost && asHost.sign === "12" && seenByGuest && hiddenFromHost.hidden, `and as the host, for the guest alone, in their game (${JSON.stringify({ asHost, seenByGuest, hiddenFromHost })})`);
  await host.page.evaluate(() => window.ghost.leaveOff());

  // The way it's best seen: just this side of a lit room's doorway, a shape against its light. The hallway and the host's room
  // dark, every other lamp on, and only a plan that stands with a lit room behind it is taken.
  // The guest shut in the bathroom, every other door open: out in the yard they're not in the house, and anywhere else, with
  // the doors open, they'd be seen.
  const shutIn = await host.page.evaluate(() => {
    const { world } = window;
    const room = world.rooms.find((r) => r.name === "bathroom") ?? world.rooms.find((r) => world.doors.filter((d) => d.spec.rooms.includes(r)).length === 1);
    for (const door of world.doors) if (door.isOpen !== !door.spec.rooms.includes(room)) door.interact();
    return { name: room.name, x: (room.minX + room.maxX) / 2, z: (room.minZ + room.maxZ) / 2 };
  });
  await place(guest.page, shutIn.x, shutIn.z, 0);
  await guest.page.waitForTimeout(700);
  // One lamp on at a time, given time to warm (a filament), and the host in each other room in turn, looking each way, with the
  // ghost in each room, until a plan stands it against that lamp's light, which is put on.
  const names = await host.page.evaluate((shutIn) => {
    const { world, ghost, pursuit } = window;
    delete ghost.sighting;
    ghost.leaveOff();
    if (world.player.flashlightOn) world.player.toggleFlashlight();
    pursuit.seat = 0;
    pursuit.until = Infinity;
    return world.rooms.filter((r) => r.name !== "hallway" && r.name !== shutIn).map((r) => r.name);
  }, shutIn.name);
  let lit = null;
  for (const name of names) {
    await host.page.evaluate((name) => {
      const { world } = window;
      for (const room of world.rooms) if (room.lit !== (room.name === name)) world.switches.find((s) => s.room === room)?.interact();
    }, name);
    await host.page.waitForTimeout(2500);
    lit = await host.page.evaluate((name) => {
      const { world, ghost, pursuit } = window;
      const { camera } = world.player;
      const middle = (r) => [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];
      // Not only the middle of each room: it takes a dark room and two open doorways in a line, which a layout may have only
      // from a corner.
      const across = (r, [u, v]) => [r.minX + (r.maxX - r.minX) * u, r.minZ + (r.maxZ - r.minZ) * v];
      for (const mine of world.rooms.filter((r) => r.name !== name)) {
        for (const [x, z] of [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map((uv) => across(mine, uv)))
        for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          camera.position.set(x, 1.7, z);
          camera.rotation.set(0.05, yaw, 0);
          camera.computeWorldMatrix(true);
          camera.getViewMatrix(true);
          for (const g of world.rooms) {
            ghost.position.set(middle(g)[0], 0, middle(g)[1]);
            for (let i = 0; i < 4; i++) {
              let plan = null;
              pursuit.asTarget(() => (plan = ghost.planUniform()), 0);
              window.__tried = window.__tried ?? { plans: 0, doorway: 0, backdrop: 0, open: world.doors.filter((d) => d.isWide).length, doors: world.doors.length, others: world.others().length };
              if (plan) window.__tried.plans++;
              if (plan?.against) window.__tried[plan.against]++;
              if (plan?.against !== "doorway") continue;
              pursuit.asTarget(() => ghost.uniform(), 0);
              return { mine: mine.name, room: plan.room.name, lamp: name, sign: plan.sign };
            }
          }
        }
      }
      return null;
    }, name);
    if (lit) break;
  }
  const againstLight = !!lit;
  if (!lit) console.log("tried:", JSON.stringify(await host.page.evaluate(() => window.__tried)));
  // Turned to it, as they would be.
  await host.page.evaluate(() => {
    const { camera } = window.world.player;
    const pose = window.mirror.decoy.pose;
    if (pose) camera.rotation.set(0.02, Math.atan2(pose.p[0] - camera.position.x, pose.p[2] - camera.position.z), 0);
    // Held there while their eyes get used to the dark, which they'd have done coming up to it.
    const g = window.ghost.glimpse;
    if (g?.kind === "uniform") Object.assign(g, { seenAtMost: 99, stays: 99 });
  });
  await host.page.waitForTimeout(3500);
  const litShown = await host.page.evaluate(() => !!window.mirror.decoy.pose && window.mirror.decoy.meshes[0].isEnabled() && window.mirror.decoy.meshes[0].layerMask !== 0);
  // Where on the screen it stands, to look at it there.
  const onScreen = await host.page.evaluate(() => {
    const { scene, mirror } = window;
    const pose = mirror.decoy.pose;
    if (!pose) return null;
    const V = window.world.player.position.constructor;
    const camera = scene.activeCamera;
    const engine = scene.getEngine();
    const [w, h] = [engine.getRenderWidth(), engine.getRenderHeight()];
    const at = (y) => V.Project(new V(pose.p[0], y, pose.p[2]), camera.getWorldMatrix().constructor.Identity(), scene.getTransformMatrix(), camera.viewport.toGlobal(w, h));
    const [head, feet] = [at(1.75), at(0)];
    const scale = window.innerWidth / w;
    return { head: [head.x * scale, head.y * scale].map(Math.round), feet: [feet.x * scale, feet.y * scale].map(Math.round), from: [+camera.position.x.toFixed(2), +camera.position.z.toFixed(2)], yaw: +camera.rotation.y.toFixed(2), active: camera === window.world.player.camera, at: [pose.p[0], pose.p[2]].map((v) => +v.toFixed(2)) };
  });
  console.log("against the light, on screen:", JSON.stringify(onScreen), JSON.stringify(lit));
  await host.page.screenshot({ path: `${out}/host-sees-uniform-against-light.png` });
  // The same without it, to see what it is against.
  await host.page.evaluate(() => window.mirror.decoy.meshes.forEach((m) => m.setEnabled(false)));
  await host.page.waitForTimeout(150);
  await host.page.screenshot({ path: `${out}/host-sees-uniform-against-light-not-there.png` });
  await host.page.evaluate(() => window.mirror.decoy.meshes.forEach((m) => m.setEnabled(true)));
  check(againstLight && litShown, `the ghost stands as the guest against a lit doorway, for the host (${JSON.stringify({ lit, againstLight, litShown })}, ${out}/host-sees-uniform-against-light.png)`);
  await host.page.evaluate(() => window.ghost.leaveOff());

  }

  if (runs("drop")) {
  begin("drop");
  // The host's line drops by itself (wifi, the relay's machine): the visit waits for it, and their game takes it back.
  const lineText = (page) => page.evaluate(() => document.getElementById("room").textContent);
  await host.page.evaluate(() => window.together.socket.close());
  await guest.page.waitForFunction(() => /off the air/.test(document.getElementById("room").textContent), null, { timeout: 5000 }).catch(() => {});
  const guestWaited = await lineText(guest.page);
  await guest.page.waitForFunction(() => /Back on the air/.test(document.getElementById("room").textContent), null, { timeout: 15000 }).catch(() => {});
  const afterDrop = await host.page.evaluate(() => ({ role: window.together.role, guests: window.together.guests.size }));
  const dropDoor = await host.page.evaluate(() => {
    const i = window.world.doors.findIndex((d) => !d.isOpen && d.unlocked !== false);
    window.world.doors[i].interact();
    return i;
  });
  await host.page.waitForTimeout(2500);
  const followed = await guest.page.evaluate((i) => window.world.doors[i].isOpen, dropDoor);
  check(/off the air/.test(guestWaited) && /Back on the air/.test(await lineText(guest.page)) && afterDrop.role === "host" && afterDrop.guests === 1 && followed, `the host's line drops and comes back, and the visit goes on (${JSON.stringify({ guestWaited, afterDrop, followed })})`);
  // So does a guest's.
  await guest.page.evaluate(() => window.together.socket.close());
  await guest.page.waitForFunction(() => /Back on the air/.test(document.getElementById("room").textContent) && window.together.socket?.readyState === 1, null, { timeout: 15000 }).catch(() => {});
  await host.page.evaluate((i) => window.world.doors[i].interact(), dropDoor);
  await host.page.waitForTimeout(2500);
  const guestBack = await guest.page.evaluate((i) => ({ role: window.together.role, door: window.world.doors[i].isOpen }), dropDoor);
  check(guestBack.role === "guest" && guestBack.door === false, `a guest's line drops and comes back, and their house still follows the host's (${JSON.stringify(guestBack)})`);

  }

  if (runs("motel") && site === "motel") {
  begin("motel");
  // What the motel has that isn't in the nodes (`Mirror.extras`): a unit door's card, chain and plates, a room's phone ringing,
  // the police car's lights, and a car going by on the road, smoothly in the guest's game rather than in the steps it's sent.
  await host.page.evaluate(() => {
    const unit = window.world.unitDoors[0];
    unit.hang(true, "maid", false);
    unit.door.chained = true;
    unit.renumber(true);
  });
  await host.page.waitForTimeout(1500);
  const unitOf = (page) => page.evaluate(() => {
    const u = window.world.unitDoors[0];
    return [u.isOut, u.showing, u.isTheirs, u.isChained, u.isRenumbered].join();
  });
  const [hostUnit, guestUnit] = await Promise.all([unitOf(host.page), unitOf(guest.page)]);
  check(hostUnit === guestUnit, `a unit door's card, chain and plates in the host's motel are on the guest's (${hostUnit} / ${guestUnit})`);

  // Not across the radio: the guest's own welcome may still be on it, and a phone isn't answered over that.
  const quiet = await guest.page.waitForFunction(() => window.world.walkie.isFree, null, { timeout: 40000 }).then(() => true, () => false);
  check(quiet, "the guest's radio goes quiet after their welcome");
  await host.page.evaluate(() => window.world.roomPhones[0].ring(window.world.rooms[0], 8));
  await host.page.waitForTimeout(1500);
  const phone = await guest.page.evaluate(() => ({ ringing: window.world.roomPhones[0].isRinging, label: window.world.roomPhones[0].label() }));
  check(phone.ringing && phone.label === "Answer it", `a room's phone ringing in the host's motel rings in the guest's (${JSON.stringify(phone)})`);

  const lights = await Promise.all([host.page, guest.page].map((p) => p.evaluate(() => window.world.car.lighting)));
  check(lights[0].every((v, i) => Math.abs(v - lights[1][i]) < 0.05), `the police car is lit the same in both (${lights.map((l) => l.map((v) => v.toFixed(2)).join(" ")).join(" / ")})`);

  // A car on the road now, in the host's game; watched in the guest's, frame by frame, it only ever goes one way and never jumps.
  await host.page.evaluate(() => {
    const { world } = window;
    world.player.enteredAt ??= world.clock.time;
    world.motel.carAt = world.clock.time;
  });
  const road = await guest.page.evaluate(() => new Promise((done) => {
    const { scene, world } = window;
    const car = world.motel.car;
    const xs = [];
    const started = performance.now();
    const obs = scene.onAfterRenderObservable.add(() => {
      if (car.isEnabled(false) && car.position.x !== xs[xs.length - 1]) xs.push(car.position.x);
      if (performance.now() - started > 6000) {
        scene.onAfterRenderObservable.remove(obs);
        done(xs);
      }
    });
  }));
  const steps = road.slice(1).map((x, i) => x - road[i]);
  const most = Math.max(...steps.map(Math.abs));
  const mean = steps.reduce((a, s) => a + Math.abs(s), 0) / Math.max(1, steps.length);
  check(steps.length > 20 && (steps.every((d) => d > 0) || steps.every((d) => d < 0)) && most < 4 * mean, `a car going by on the host's road goes by smoothly in the guest's (${steps.length} steps, largest ${most.toFixed(2)}, mean ${mean.toFixed(2)})`);
  await guest.page.screenshot({ path: `${out}/guest-motel.png` });

  // The police car driving off (the end of a visit) pulls away smoothly in the guest's game too.
  await host.page.evaluate(() => window.world.car.driveOff());
  const away = await guest.page.evaluate(() => new Promise((done) => {
    const { scene } = window;
    const car = scene.getTransformNodeByName("car");
    const from = car.position.clone();
    const far = [];
    const started = performance.now();
    const obs = scene.onAfterRenderObservable.add(() => {
      const d = car.position.subtract(from).length();
      if (d !== far[far.length - 1]) far.push(d);
      if (performance.now() - started > 9000) {
        scene.onAfterRenderObservable.remove(obs);
        done(far);
      }
    });
  }));
  const pulls = away.slice(1).map((d, i) => d - away[i]);
  check(away.length > 20 && pulls.every((d) => d > -0.01) && Math.max(...pulls) < 1, `the police car driving off in the host's game pulls away smoothly in the guest's (${away.length} steps, to ${away.at(-1)?.toFixed(1)} m, largest step ${Math.max(...pulls).toFixed(2)}, back ${Math.min(...pulls).toFixed(2)})`);
  }

  if (runs("garage") && site === "station") {
  begin("garage");
  // The garage's own things sent as extras (`Mirror.extras`): the cold room's latch, which a guest inside has to work the
  // release of rather than open, and a pump's dial stopped, which a guest is offered turning back.
  const cold = await host.page.evaluate(() => {
    const { world } = window;
    const room = world.house.rooms["dining room"];
    const i = world.doors.findIndex((d) => d.rooms.includes(room));
    const door = world.doors[i];
    if (door.isOpen) door.slam();
    door.latch = { room, tries: 3 };
    return { i, x: (room.minX + room.maxX) / 2, z: (room.minZ + room.maxZ) / 2 };
  });
  await place(guest.page, cold.x, cold.z, 0);
  await host.page.waitForTimeout(2500);
  const shut = await guest.page.evaluate((i) => {
    const door = window.world.doors[i];
    return { latched: Boolean(door.latch), from: door.latch?.room.name, open: door.isOpen, label: door.label() };
  }, cold.i);
  check(shut.latched && !shut.open && shut.label === "Work the release", `the cold room latched in the host's garage is latched on a guest inside it (${JSON.stringify(shut)})`);
  // Worked from the guest's side, it's the host's latch that gives, one try at a time.
  const tries = await host.page.evaluate((i) => window.world.doors[i].latch?.tries, cold.i);
  await guest.page.evaluate((i) => window.world.doors[i].interact(), cold.i);
  await host.page.waitForTimeout(1500);
  const after = await host.page.evaluate((i) => window.world.doors[i].latch?.tries ?? 0, cold.i);
  check(after < tries, `a guest working the release counts on the host's latch (${tries} tries, then ${after})`);
  await host.page.evaluate((i) => {
    const door = window.world.doors[i];
    door.latch = null;
    door.open();
  }, cold.i);

  const pumps = await host.page.evaluate(() => {
    const { pumps } = window.world;
    pumps.show(pumps.pumps[0], 1958);
    return pumps.pumps.length;
  });
  await host.page.waitForTimeout(2000);
  const dial = await guest.page.evaluate(() => {
    const { pumps } = window.world;
    return { shown: pumps.pumps[0].shown, reads: pumps.dialOf(pumps.pumps[0]) };
  });
  check(pumps > 0 && dial.shown === 1958 && dial.reads === 1958, `a pump's dial stopped in the host's garage says the same in the guest's (${JSON.stringify(dial)})`);
  await guest.page.screenshot({ path: `${out}/guest-garage.png` });
  }

  // Last, since it ends the guest's visit: the host taken, the guest is told by dispatch and called out.
  if (runs("taken")) {
    begin("taken");
    await guest.page.evaluate(() => window.together.deliver({ t: "over", taken: true }));
    await guest.page.waitForTimeout(1500);
    const told = await guest.page.evaluate(() => document.getElementById("comms").textContent);
    await guest.page.waitForFunction(() => /stopped answering/.test(document.getElementById("trouble").textContent), null, { timeout: 15000 }).catch(() => {});
    const ended = await guest.page.evaluate(() => document.getElementById("trouble").textContent);
    check(/isn't answering/.test(told) && /stopped answering/.test(ended), `the host taken, the guest is told on their set and their visit ends with it (${JSON.stringify({ told, ended })})`);
  }

  section = "errors";
  // What the host sends over and over: anything in every frame is likely something that should be each game's own.
  console.log("sent most:", await host.page.evaluate(() => [...window.mirror.sentCounts].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, c]) => `${n} ${c}`).join(", ")));
  for (const { name, errors } of [host, guest]) check(errors.length === 0, `no errors in the ${name}'s window${errors.length ? `: ${errors.slice(0, 3).join(" | ")}` : ""}`);
} catch (error) {
  problems.push(String(error));
  failedIn.add(section);
  console.error(error);
  for (const { name, page, errors } of [host, guest]) {
    console.error(name, await status(page).catch(() => "?"), await page.evaluate(() => ({ role: window.together?.role, guests: [...(window.together?.guests ?? [])] })).catch(() => "?"));
    if (errors.length) console.error(errors.slice(0, 5).join(" | "));
  }
}

// For `--failed`: what to run again after a fix. Errors in a window can't be put down to a part, so they mean all of them.
const again = failedIn.has("errors") || failedIn.has("join") ? SECTIONS : SECTIONS.filter((s) => failedIn.has(s));
// Only what was run is forgotten as passed; a part not run keeps whatever it had.
writeFileSync(`${out}/failed.json`, JSON.stringify([...new Set([...lastFailed.filter((s) => !wanted.includes(s)), ...again])]));
console.log(problems.length ? `\n${problems.length} failed, in ${[...failedIn].join(", ")}: npm run together -- --failed runs those again` : "\nall passed");
if (!args.includes("--keep")) await browser.close();
process.exit(problems.length ? 1 : 0);
