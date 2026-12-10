// How loud things really are at the output, measured in a live visit. Needs the dev server (`npm run dev`).
//   node scripts/levels.mjs                 everything: the radio, then every placed sound
//   node scripts/levels.mjs radio           only the radio (voices against their static, and the house's own sound)
//   node scripts/levels.mjs placed          only sounds at places
//   node scripts/levels.mjs placed --only slam,knock,whisper
// Everything is read after the limiter, where the player's ears are, in dB below full scale, A-weighted (as loud as it's
// heard, not as it measures: the house's rumble counts for little, a voice's middle for most). The house's own sound (hum,
// crickets, music) is taken off while a sound is measured and measured by itself, so each is set against it.
// Placed sounds are made 2 m off in the open, behind a shut door and behind a wall, and at the range `World.canHear` notes
// them from in silence (`tracePath` is told what to say), a few times each since no two are the same, and the middle one
// kept. What's audible is judged by octave band, not by the A-weighted level: a sound is heard if in any octave it's louder,
// for its loudest 64 ms, than the house's own sound there on average. A thud under the hum and a tick over the crickets were
// both misjudged by one number. `margin` is by how much, in that octave: 0 is about where it can just be picked out.
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args[at + 1];
};
const parts = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const wants = (part) => parts.length === 0 || parts.includes(part);
const only = arg("only", "")?.split(",").filter(Boolean) ?? [];

const SAID = "Dispatch, there's a door open at the end of the hallway.";
/** Sounds at places, with what each is given after where. */
const PLACED = {
  slam: [], doorShut: [], doorClose: [], doorOpen: [], doorCrack: [], doorThud: [1], rattle: [], knock: [], tap: [], bolt: [],
  ghostStep: [], searcherStep: [], smallStep: [], scurry: [], overhead: [], bodyFall: [],
  breath: [true], sigh: [], whisper: [], scratch: [], mutter: [3, SAID], rehearsal: [3, SAID, 0.5], smallVoice: [2, "I'm over here", false], sniff: [], whimper: [],
  rock: [1], groan: [], timber: [], paneRattle: [], pipes: [], drip: [], flush: [],
  piano: [0.5, 1], telephone: [], servantBell: [], hookKeys: [], tick: [], houseBeat: [1], radioTalk: ["and now the names again", 2],
  click: [], deadClick: [], drawer: [], cupboard: [], cupboardShut: [], slide: [], sashShut: [], sashSlam: [],
  shatter: [], impact: [0.7, "wood", 0.5], struck: [], swish: [], rustle: [], paper: [],
};
/** How loud `World.canHear` is told each is (`sound` on an omen, or what's asked of it elsewhere), where it's asked at all. */
const NOTED_AS = {
  slam: 1.8, doorShut: 1, doorClose: 1, doorOpen: 1, rattle: 1.4, knock: 1.1, tap: 1.1, ghostStep: 0.7, searcherStep: 1.5,
  smallStep: 0.7, scurry: 1.1, breath: 0.8, sigh: 1, whisper: 0.8, scratch: 0.85, mutter: 1.3, rehearsal: 1, smallVoice: 0.8, sniff: 0.7, whimper: 0.7,
  rock: 0.8, drip: 1, flush: 0.9, piano: 1.2, telephone: 1.8, servantBell: 1.1, radioTalk: 1.5, click: 1.8, drawer: 0.5, cupboard: 0.5, sashSlam: 1.4, slide: 1.4, shatter: 1.4, impact: 1.2, bodyFall: 1.4,
};
/** Noted as high and thin (`thin` on an omen): a wall or a door takes more off them (`World.carries`). */
const THIN = new Set(["tap", "whisper", "scratch", "drip", "telephone", "servantBell", "rustle"]);
/** A wall and a shut door, as `acoustics.ts` has them: how much is in the way, and how much of the top it takes. */
const WALL = { loss: 1.3, dull: 1.3 };
const DOOR = { loss: 1, dull: 0.65 };
/** What `World.carries` takes off for one, in dB: keep it with `DULL_LOSS`, `THIN_LOSS` and `THIN_FROM` there. */
const modelled = ({ loss, dull }, thin) => (20 / Math.LN10) * -(0.45 * loss + (thin ? 2.5 * Math.max(0, dull - 0.65) : 0));
/**
 * The quietest that can be picked out in any octave, in dB of full scale: what ordinary speakers in an ordinary room leave, with
 * the house's own sound as loud as a quiet house at night. Under it the game's own quiet doesn't matter, the room's does.
 */
const FLOOR = -60;
/** By how much it has to be over what's there to be noticed, not only just there to be found. */
const NOTICED_BY = 3;
const BANDS = [125, 250, 500, 1000, 2000, 4000, 8000];

const game = await open({ query: "weather=clear&rooms=10", port: Number(arg("port", "5173")) });
await game.place({ room: "living room", at: [0.5, 0.5], face: [0.5, 1] });

await game.run(() => {
  const { audio } = window.world;
  const { ctx } = audio;
  // A-weighting, as first-order sections: the two poles at 20.6 Hz, one each at 107.7 and 737.9, and two at 12194.
  const k = (hz) => Math.tan((Math.PI * hz) / ctx.sampleRate);
  const high = (hz) => new IIRFilterNode(ctx, { feedforward: [1 / (1 + k(hz)), -1 / (1 + k(hz))], feedback: [1, (k(hz) - 1) / (k(hz) + 1)] });
  const low = (hz) => new IIRFilterNode(ctx, { feedforward: [k(hz) / (1 + k(hz)), k(hz) / (1 + k(hz))], feedback: [1, (k(hz) - 1) / (k(hz) + 1)] });
  const chain = [high(20.6), high(20.6), high(107.7), high(737.9), low(12194), low(12194)];
  let at1k = 1;
  for (const f of chain) {
    const [mag, phase] = [new Float32Array(1), new Float32Array(1)];
    f.getFrequencyResponse(Float32Array.of(1000), mag, phase);
    at1k *= mag[0];
  }
  const weighted = new GainNode(ctx, { gain: 1 / at1k });
  chain.reduce((from, to) => from.connect(to), audio.output).connect(weighted);
  const silent = new GainNode(ctx, { gain: 0 });
  silent.connect(ctx.destination);
  const tap = (from) => {
    const blocks = [];
    const node = ctx.createScriptProcessor(1024, 2, 1);
    node.onaudioprocess = (e) => {
      let sum = 0;
      for (let c = 0; c < 2; c++) {
        const data = e.inputBuffer.getChannelData(c);
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
      }
      blocks.push([e.playbackTime, sum / (2 * 1024)]);
      if (blocks.length > 4000) blocks.splice(0, 2000);
    };
    from.connect(node).connect(silent);
    return blocks;
  };
  const taps = { a: tap(weighted), raw: tap(audio.output) };
  const bands = [125, 250, 500, 1000, 2000, 4000, 8000].map((hz) => tap(audio.output.connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency: hz, Q: 1.41 }))));
  const db = (power) => (power < 1e-12 ? -120 : 10 * Math.log10(power));
  const read = (blocks, from, to) => {
    const powers = blocks.filter(([t]) => t >= from && t < to).map(([, p]) => p);
    if (powers.length < 4) return null;
    // The loudest 64 ms of it, what's as loud as that or within 10 dB (a voice's words without its gaps), and the quietest tenth.
    const smooth = powers.map((_, i) => (powers[i] + (powers[i + 1] ?? powers[i]) + (powers[i + 2] ?? powers[i])) / 3);
    const peak = Math.max(...smooth);
    const loud = powers.filter((p) => p > peak / 10);
    const sorted = [...powers].sort((x, y) => x - y);
    return { peak: db(peak), active: db(loud.reduce((s, p) => s + p, 0) / loud.length), floor: db(sorted[Math.floor(sorted.length / 10)]), mean: db(powers.reduce((s, p) => s + p, 0) / powers.length) };
  };
  // The house's own sound goes round the limiter by this one way: taken off, and put back to be measured by itself.
  const bedOut = audio.bedCover.out;
  const madeUp = new GainNode(ctx, { gain: 1.217 });
  madeUp.connect(audio.output);
  bedOut.disconnect();
  const tracePath = audio.tracePath;
  window.levels = {
    bed: (on) => (on ? bedOut.connect(madeUp) : bedOut.disconnect()),
    /** Everything at a place is this far off, a little to one side, with this much in the way. Null puts it back. */
    put: (way) => {
      audio.tracePath = !way
        ? tracePath
        : () => {
            const toward = audio.ahead.scale(Math.cos(0.5)).add(audio.right.scale(Math.sin(0.5)));
            return { from: audio.ear.add(toward.scale(way.distance)), distance: way.distance, loss: way.loss, dull: way.dull };
          };
    },
    measure: (make, seconds) =>
      new Promise((done) => {
        // Nothing of the house's own meanwhile.
        const ghost = window.ghost ?? window.world.ghost;
        if (ghost) ghost.nextDecision = Infinity;
        const from = ctx.currentTime + 0.05;
        const stop = make();
        setTimeout(() => {
          const to = ctx.currentTime - 0.05;
          if (typeof stop === "function") stop();
          done({ a: read(taps.a, from, to), raw: read(taps.raw, from, to), bands: bands.map((b) => read(b, from, to)) });
        }, seconds * 1000);
      }),
  };
});

const measure = (make, seconds, arg) => game.run(([make, seconds, arg]) => window.levels.measure(() => new Function("world", "audio", "arg", `return (${make})(world, audio, arg)`)(window.world, window.world.audio, arg), seconds), [String(make), seconds, arg]);
const pad = (v, n = 7) => (typeof v === "number" ? v.toFixed(1) : String(v)).padStart(n);
const median = (values) => [...values].sort((x, y) => x - y)[Math.floor(values.length / 2)];
await game.page.waitForTimeout(1500);

// The house at night with nothing happening.
await game.run(() => window.levels.bed(true));
await game.page.waitForTimeout(1500);
const bed = await measure(() => {}, 4);
await game.run(() => window.levels.bed(false));
await game.page.waitForTimeout(600);
const quiet = await measure(() => {}, 1.5);
console.log(`The house's own sound (hum, crickets, music): ${pad(bed.a.mean)} dBA mean, ${pad(bed.a.peak)} peak (unweighted ${pad(bed.raw.mean)}). With it off: ${pad(quiet.a.mean)}.`);

if (wants("radio")) {
  console.log("\n== The radio, in the hand (dBA; `words` is the level while something's said, `floor` the quietest tenth)");
  const held = await game.run(() => {
    window.world.walkie.isTaping = true;
    return new Promise((done) => setTimeout(() => done(window.world.audio.walkieOut.held), 1200));
  });
  console.log(`   held up: ${held}`);
  const cases = {
    "tape: static alone (open line + carrier)": [(w, a) => {
      const line = a.openLine();
      line.waver(0);
      const wavering = setInterval(() => line.waver(0), 200);
      a.dispatchNoise(5, 0, true, 0.79);
      return () => (clearInterval(wavering), line.close());
    }, 5],
    "tape: open line's static by itself": [(w, a) => {
      const line = a.openLine();
      line.waver(0);
      const wavering = setInterval(() => line.waver(0), 200);
      return () => (clearInterval(wavering), line.close());
    }, 4],
    "tape: their voice, no static": [(w, a, said) => void a.tapeVoice(said, 4, 0.5), 5],
    "tape: their voice as it's played": [(w, a, said) => {
      const line = a.openLine();
      line.waver(0);
      const wavering = setInterval(() => line.waver(0), 200);
      a.dispatchNoise(5, 0, true, 0.79);
      a.tapeVoice(said, 4, 0.5);
      return () => (clearInterval(wavering), line.close());
    }, 5],
    "tape: a heart's thump": [(w, a) => void a.tapeBeat(1), 1.5],
    "dispatch: static alone (carrier)": [(w, a) => void a.dispatchNoise(5, 0, true, 0.79), 5],
    "dispatch: voice, no static": [(w, a, said) => void a.dispatchVoice(said, 4, 0.4, 0), 5],
    "dispatch: as it's heard": [(w, a, said) => (a.dispatchNoise(5, 0, true, 0.79), void a.dispatchVoice(said, 4, 0.4, 0)), 5],
    "its voice on the line (lineVoice)": [(w, a, said) => (a.dispatchNoise(5, 0.35), void a.lineVoice(4, said)), 5],
    "key click and beeps": [(w, a) => void a.keyDown(), 1.5],
    "idle static with it near (radio's hiss, 2 dB under)": [(w, a) => void a.dispatchNoise(3, 0.5, false, 0.79), 3],
  };
  console.log(`${"".padEnd(52)}${pad("words")}${pad("peak")}${pad("floor")}`);
  for (const [name, [make, seconds]] of Object.entries(cases)) {
    await game.page.waitForTimeout(700);
    const got = await measure(make, seconds, SAID);
    console.log(`${name.padEnd(52)}${pad(got.a.active)}${pad(got.a.peak)}${pad(got.a.floor)}`);
  }
  await game.run(() => (window.world.walkie.isTaping = false));
}

if (wants("placed")) {
  /** By how much it's over the house's own sound, in the octave it's most over it in, and which octave that is. */
  const margin = (got) => {
    let best = { by: -Infinity, hz: 0 };
    got.bands.forEach((band, i) => {
      const masker = 10 * Math.log10(10 ** (bed.bands[i].mean / 10) + 10 ** (FLOOR / 10));
      const by = band.peak - masker - NOTICED_BY;
      if (by > best.by) best = { by, hz: BANDS[i] };
    });
    return best;
  };
  const hz = (n) => (n >= 1000 ? `${n / 1000}k` : String(n));
  console.log(`
== Sounds at places, against the house's own sound by octave or ${FLOOR} dB, whichever's more, less ${NOTICED_BY} dB to be noticed (dB in the octave it stands out most in, the middle of three)`);
  console.log(`   house by octave: ${BANDS.map((b, i) => `${hz(b)} ${bed.bands[i].mean.toFixed(0)}`).join(", ")}`);
  console.log("   `door`, `wall`: what they really take off it, and (after /) what canHear takes off. `reach`: canHear's range in silence.");
  console.log("   `audible to`: where its margin comes to 0, from 2 m and the reach; `as`: the loudness canHear would need for that range.");
  console.log(`${"".padEnd(14)}${pad("2 m")}${pad("at", 5)}${pad("door", 12)}${pad("wall", 12)}${pad("noted", 7)}${pad("reach", 7)}${pad("margin", 8)}${pad("audible to", 12)}${pad("as", 6)}`);
  const own = { "boots (walk)": (w, a) => void a.footstep(1, false), "boots (run)": (w, a) => void a.footstep(1.5, false), "boots (creep)": (w, a) => void a.footstep(0.55, true), "heart (0.6)": (w, a) => void a.heartbeat(0.6) };
  for (const [name, make] of Object.entries(own)) {
    if (only.length && !only.includes(name)) continue;
    const got = [];
    for (let i = 0; i < 3; i++) got.push(margin(await measure(make, 1.2)));
    const mid = median(got.map((g) => g.by));
    console.log(`${name.padEnd(14)}${pad(mid)}${pad(hz(got.find((g) => g.by === mid).hz), 5)}`);
  }
  for (const [name, rest] of Object.entries(PLACED)) {
    if (only.length && !only.includes(name)) continue;
    const seconds = typeof rest[0] === "number" && rest[0] > 1.5 ? rest[0] + 1.5 : 1.5;
    const at = async (way, takes = 3) => {
      await game.run((way) => window.levels.put(way), way);
      const got = [];
      for (let i = 0; i < takes; i++) {
        got.push(margin(await measure((w, a, [name, rest]) => void a[name](a.ear.add(a.ahead.scale(0.6)), ...rest), seconds, [name, rest])));
        await game.page.waitForTimeout(250);
      }
      const by = median(got.map((g) => g.by));
      return { by, hz: got.find((g) => g.by === by).hz };
    };
    const thin = THIN.has(name);
    const near = await at({ distance: 2, loss: 0, dull: 0 });
    const door = await at({ distance: 2, ...DOOR }, 2);
    const wall = await at({ distance: 2, ...WALL }, 2);
    const noted = NOTED_AS[name];
    const reach = noted ? 10 * noted : 8;
    const far = await at({ distance: reach, loss: 0, dull: 0 });
    // Margin falls with the log of the distance, near enough: where it comes to nothing.
    const slope = (far.by - near.by) / Math.log(reach / 2);
    const audible = slope < 0 ? 2 * Math.exp(-near.by / slope) : Infinity;
    const vs = (got, way) => `${(got.by - near.by).toFixed(0)}/${modelled(way, thin).toFixed(0)}`;
    console.log(`${(name + (thin ? "*" : "")).padEnd(14)}${pad(near.by)}${pad(hz(near.hz), 5)}${pad(vs(door, DOOR), 12)}${pad(vs(wall, WALL), 12)}${pad(noted ?? "", 7)}${pad(`${reach.toFixed(0)} m`, 7)}${pad(noted ? far.by : "", 8)}${pad(`${Math.min(99, audible).toFixed(1)} m`, 12)}${pad(Math.min(9.9, audible / 10).toFixed(2), 6)}`);
  }
  console.log("   * thin");
  await game.run(() => window.levels.put(null));
}

const problems = await game.problems();
console.log(problems.length ? `\nErrors:\n${problems.join("\n")}` : "\nNo errors.");
await game.close();
process.exit(problems.length ? 1 : 0);
