// The reading's music, measured in a live visit. Needs the dev server (`npm run dev`).
//   node scripts/climax.mjs                          grieving, the wrong act first, then the right one
//   node scripts/climax.mjs --haunting spiteful      any of the four
//   node scripts/climax.mjs --port 5174              another folder's server
// Stands the player where it happened with its own thing, asks for the wrong act, then (after a fragment of what the house kept
// of it) the right one, and then the page at the end. Prints, every half second, how loud the reading's music is, the house's
// music and the radio, and how much of the reading's music is where speech is (300 Hz to 3.4 kHz), with what happened when.
import { launch } from "./launch.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args[at + 1];
};
const port = arg("port", "5173");
const haunting = arg("haunting", "grieving");
const RIGHT = { grieving: "read", unaware: "truth", unfinished: "return", spiteful: "charge" }[haunting];
const WRONG = RIGHT === "read" ? "charge" : "read";

const runner = await launch({});
const page = await runner.open({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e.stack ?? e)));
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
await page.goto(`http://localhost:${port}/?case=4242&haunting=${haunting}&weather=clear&rooms=10&site=house`);
await page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 180000 });
await page.mouse.click(640, 360);
await page.waitForTimeout(2500);
await page.click("#go");
await page.waitForFunction(() => document.getElementById("menu").hidden);
await page.waitForTimeout(1000);

await page.evaluate(() => {
  const { world } = window;
  const { audio } = world;
  const { score } = audio;
  const listen = (node) => {
    const analyser = new AnalyserNode(audio.ctx, { fftSize: 4096, smoothingTimeConstant: 0 });
    node.connect(analyser);
    return analyser;
  };
  const ears = { rite: listen(score.apart), house: listen(score.output), radio: new AnalyserNode(audio.ctx, { fftSize: 4096, smoothingTimeConstant: 0 }) };
  // The radio's way out is made again each time it's cut off.
  audio.walkieLevel.connect(ears.radio);
  const open = audio.openWalkie.bind(audio);
  audio.openWalkie = () => {
    open();
    audio.walkieLevel.connect(ears.radio);
  };
  const db = (analyser) => {
    const data = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(data);
    const rms = Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
    return rms < 1e-6 ? -120 : 20 * Math.log10(rms);
  };
  const speechShare = (analyser) => {
    const bins = new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(bins);
    const hz = audio.ctx.sampleRate / analyser.fftSize;
    let all = 0;
    let speech = 0;
    bins.forEach((v, i) => {
      const power = 10 ** (v / 10);
      all += power;
      if (i * hz >= 300 && i * hz <= 3400) speech += power;
    });
    return all > 0 ? speech / all : 0;
  };
  window.climax = { lines: [], events: [] };
  const started = performance.now();
  const now = () => ((performance.now() - started) / 1000).toFixed(1);
  for (const name of ["beginRite", "riteStep", "stallRite", "denyRite", "cutRite", "dropRite", "riteLine", "releaseRite", "dawn", "closing"]) {
    const was = score[name].bind(score);
    score[name] = (...a) => {
      window.climax.events.push(`${now()}s ${name}(${a.join(",")})${score.rite ? ` off ${score.rite.off.toFixed(2)}` : ""}`);
      return was(...a);
    };
  }
  setInterval(() => {
    window.climax.lines.push(`${now().padStart(6)}s  rite ${db(ears.rite).toFixed(0).padStart(4)} dB (${(100 * speechShare(ears.rite)).toFixed(0).padStart(3)}% speech band)  house ${db(ears.house).toFixed(0).padStart(4)}  radio ${db(ears.radio).toFixed(0).padStart(4)}  heart ${world.heart.isScared ? "scared" : "calm"}`);
  }, 500);
  // Where it happened, with its own thing in hand, and told how.
  const room = world.past.place;
  const { camera } = world.player;
  camera.position.set((room.minX + room.maxX) / 2, 1.6, (room.minZ + room.maxZ) / 2);
  camera.setTarget(camera.position.clone().set(room.maxX, 1, room.maxZ));
  world.player.take(world.keepsakes.own);
  world.walkie.hasToldEnd = true;
});

const flush = async (title) => {
  const { lines, events } = await page.evaluate(() => {
    const out = { ...window.climax };
    window.climax.lines = [];
    window.climax.events = [];
    return out;
  });
  console.log(`\n== ${title}`);
  for (const e of events) console.log("   *", e);
  for (const l of lines) console.log(l);
};
const read = async (act) => {
  await page.waitForTimeout(2000);
  await page.evaluate((act) => {
    const { world } = window;
    world.reading.ready = 0;
    world.heart.settle();
    world.reading.begin(world.past.place, act, world.past.by);
  }, act);
  const isOn = await page.evaluate(() => window.world.reading.isOn);
  if (!isOn) {
    const state = await page.evaluate(() => {
      const { world } = window;
      const own = world.keepsakes.own;
      return { standing: world.player.room.name, place: world.past.place.name, held: own.held, resting: own.isResting, itsRoom: own.room?.name, acts: world.reading.acts };
    });
    console.log(`
(${act} didn't begin: ${JSON.stringify(state)})`);
  }
};
const until = (fn, seconds) =>
  page.waitForFunction(fn, null, { timeout: seconds * 1000, polling: 250 }).catch(async () => {
    const state = await page.evaluate(() => ({ at: window.world.reading.at, waiting: window.world.reading.isWaiting, busy: window.world.walkie.isBusy, room: window.world.player.room.name }));
    console.log(`
(still going after ${seconds} s: ${JSON.stringify(state)})`);
  });

await read(WRONG);
await page.waitForTimeout(1500);
await until(() => !window.world.reading.isOn, 90);
await page.waitForTimeout(3000);
await flush(`wrong (${WRONG})`);

// What the house kept of it, as soon as they're calm enough to hear it.
await page.evaluate(() => {
  const { world } = window;
  world.heart.settle();
  world.audio.score.nextFragment = world.audio.ctx.currentTime;
});
await page.waitForTimeout(12000);
await flush("wound fragment");

// Put back means set down, not held.
await page.evaluate((isPutBack) => {
  const { world } = window;
  if (!world.player.holding) world.player.take(world.keepsakes.own);
  if (isPutBack) world.player.letGoOf();
}, RIGHT === "return");
if (RIGHT === "return") await until(() => window.world.keepsakes.own.isResting, 10);
await read(RIGHT);
await page.waitForTimeout(1500);
await until(() => window.world.reading.isDone || !window.world.reading.isOn, 240);
await page.waitForTimeout(32000);
await flush(`right (${RIGHT})`);

await page.evaluate(() => window.world.audio.closing(false));
await page.waitForTimeout(26000);
await flush("closing page");

console.log(errors.length ? `\nErrors:\n${errors.join("\n")}` : "\nNo errors.");
await runner.close();
process.exit(errors.length ? 1 : 0);
