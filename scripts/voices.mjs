// Every voice `speech.ts` makes, rendered straight from it (no browser, no radio), to listen to and to measure:
//
//   npm run voices                         every throat, a set of lines each, into out/voices/
//   npm run voices -- --who dispatch,officer --lines 6
//   npm run voices -- --hear               also has Windows' recognizer pick each dispatch line out of the set
//   npm run voices -- --pictures           a spectrogram of each beside its .wav
//
// Prints, per voice: how wide its tune is (semitones, 5th to 95th percentile of its pitch), how much of the talking is voiced,
// syllables a second, how steady the pitch is beat to beat (jitter), how much of the voice is breath (harmonics over noise),
// and how bright it is (dB from below 1 kHz to 1 to 4 kHz). A person talking: a tune of 7 to 10 semitones, about 4 syllables a
// second, a jitter under 1.5%, and 10 to 20 dB of harmonics over noise in a clear voice. The recognizer was the check of
// whether it's made out at all (2026-11-29: 5 to 8 of 14 dispatch lines).
import { createServer } from "vite";
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { deflateSync } from "node:zlib";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const OUT = arg("out", "out/voices");

/** The game's own throats, as `audio.ts` has them (kept by hand: that module needs Babylon). */
const THROATS = {
  dispatch: { size: 0.97, pitch: 122, voiced: 0.82, uneven: 0.4, rough: 0.1, fillers: 0.3, tired: 0.6 },
  uneasy: { size: 0.97, pitch: 122, voiced: 0.82, uneven: 0.8, rough: 0.1, fillers: 0.3, tired: 0.6 },
  impostor: { size: 0.97, pitch: 122, voiced: 0.82, uneven: 0, rough: 0.1, fillers: 0.3, tired: 0.6 },
  officer: { size: 1, pitch: 100, voiced: 0.66, uneven: 0.5, rough: 0.18, fillers: 0.12 },
  partner: { size: 1.05, pitch: 91, voiced: 0.7, uneven: 0.45, rough: 0.26, fillers: 0.18 },
  unit1: { size: 0.95, pitch: 126, voiced: 0.7, uneven: 0.5, rough: 0.1, fillers: 0.2, tired: 0.15 },
  whisper: { size: 1, pitch: 90, voiced: 0, uneven: 0.12, slow: 1.45 },
  line: { size: 0.97, pitch: 92, voiced: 0.55, uneven: 0, rough: 0.5 },
  child: { size: 1.24, pitch: 258, voiced: 0.2, uneven: 0.85 },
  asChild: { size: 1.24, pitch: 258, voiced: 0.2, uneven: 0 },
};

/** Dispatch's lines, and some of the cars': what most of the talking is. */
const LINES = [
  "Copy, seven. I'll call for a tow.",
  "Give me a second. Here it is, as it came in.",
  "Twelve, what's your status?",
  "Didn't catch that. One more time.",
  "Dispatch, seven. Car off the road by the bridge. Nobody in it.",
  "Nine. Is twelve still at that house?",
  "Fourteen. Going for coffee. Anybody want one?",
  "Copy, fourteen. Go and have a look.",
  "Twenty two, ten minutes out.",
  "Come back. Dispatch, come back.",
  "On the roof? Copy, seven.",
  "Fourteen. That alarm on Mill Road was the wind again.",
  "Is there someone in here with me?",
  "Holding the mic open. Tell me what you pick up.",
];

const who = arg("who", Object.keys(THROATS).join(",")).split(",");
const count = Number(arg("lines", LINES.length));
const seed = Number(arg("seed", 7));

const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const speech = await vite.ssrLoadModule("/src/speech.ts");
const RATE = speech.SPOKEN_RATE;

// The same takes every run, so that a change is heard against the one before.
let state = seed;
Math.random = () => ((state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296);

mkdirSync(OUT, { recursive: true });
const rows = [];
for (const name of who) {
  const throat = THROATS[name];
  if (!throat) throw new Error(`no throat ${name}`);
  mkdirSync(`${OUT}/${name}`, { recursive: true });
  const all = [];
  LINES.slice(0, count).forEach((line, i) => {
    const sample = speech.speak(speech.utter(line, throat));
    const file = `${OUT}/${name}/${String(i).padStart(2, "0")}.wav`;
    writeFileSync(file, wav(sample));
    if (args.includes("--pictures")) writeFileSync(file.replace(".wav", ".png"), spectrogram(sample));
    all.push({ line, file, sample });
  });
  const m = measure(all.map((a) => a.sample), all.map((a) => a.line), throat);
  let heard = null;
  if (args.includes("--hear") && throat.voiced > 0.3) heard = hear(all);
  rows.push({ name, ...m, heard });
  console.log(
    `${name.padEnd(9)} tune ${m.span.toFixed(1)} st, voiced ${Math.round(m.voicedShare * 100)}%, ${m.rate.toFixed(1)} syl/s, jitter ${m.jitter.toFixed(2)}%, HNR ${m.hnr.toFixed(1)} dB, bright ${m.bright.toFixed(1)} dB${heard ? `, heard ${heard.right} of ${heard.of}` : ""}`,
  );
}
writeFileSync(`${OUT}/last.json`, JSON.stringify({ at: new Date().toISOString(), rows }, null, 1));
await vite.close();

function wav(sample) {
  const peak = sample.reduce((m, x) => Math.max(m, Math.abs(x)), 1e-9);
  const data = Buffer.alloc(44 + sample.length * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + sample.length * 2, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(sample.length * 2, 40);
  for (let i = 0; i < sample.length; i++) data.writeInt16LE(Math.round((sample[i] / peak) * 0.89 * 32767), 44 + i * 2);
  return data;
}

/** Pitch by autocorrelation, every 10 ms, where it's loud enough and periodic enough to have one. */
function pitchTrack(x) {
  const frame = Math.round(0.04 * RATE);
  const hop = Math.round(0.01 * RATE);
  const [lo, hi] = [Math.floor(RATE / 400), Math.ceil(RATE / 60)];
  const energy = [];
  for (let s = 0; s + frame + hi < x.length; s += hop) {
    let e = 0;
    for (let i = 0; i < frame; i++) e += x[s + i] ** 2;
    energy.push(e);
  }
  const loudest = Math.max(...energy, 1e-12);
  const out = [];
  let k = 0;
  for (let s = 0; s + frame + hi < x.length; s += hop, k++) {
    if (energy[k] < loudest * 0.01) {
      out.push({ f0: 0, energy: energy[k], periodic: 0 });
      continue;
    }
    let e0 = 0;
    for (let i = 0; i < frame; i++) e0 += x[s + i] ** 2;
    const rs = new Float32Array(hi + 2);
    for (let lag = lo; lag <= hi; lag++) {
      let [c, e1] = [0, 0];
      for (let i = 0; i < frame; i++) {
        c += x[s + i] * x[s + i + lag];
        e1 += x[s + i + lag] ** 2;
      }
      rs[lag] = c / Math.sqrt(e0 * e1 + 1e-12);
    }
    const best = Math.max(...rs);
    // The shortest period that's nearly as good: two periods match as well as one, which reads as an octave down.
    let at = lo;
    for (let lag = lo + 1; lag < hi; lag++) if (rs[lag] >= 0.9 * best && rs[lag] >= rs[lag - 1] && rs[lag] >= rs[lag + 1]) { at = lag; break; }
    out.push({ f0: best > 0.5 ? RATE / at : 0, energy: energy[k], periodic: best });
  }
  return out;
}

function measure(samples, lines, throat) {
  const pitches = [];
  const jitters = [];
  const hnrs = [];
  let [voicedFrames, loudFrames, low, mid, seconds, syllables] = [0, 0, 0, 0, 0, 0];
  samples.forEach((x, n) => {
    const track = pitchTrack(x);
    const loudest = Math.max(...track.map((t) => t.energy));
    for (let i = 0; i < track.length; i++) {
      const t = track[i];
      if (t.energy > loudest * 0.01) loudFrames++;
      if (!t.f0) continue;
      voicedFrames++;
      pitches.push(12 * Math.log2(t.f0 / throat.pitch));
      const r = Math.min(0.999, t.periodic);
      hnrs.push(10 * Math.log10(r / (1 - r)));
      const prev = track[i - 1];
      if (prev?.f0) jitters.push(Math.abs(t.f0 - prev.f0) / t.f0);
    }
    const spectrum = bands(x);
    low += spectrum.low;
    mid += spectrum.mid;
    seconds += x.length / RATE;
    syllables += (lines[n].toLowerCase().match(/[aeiouy]+/g) ?? []).length;
  });
  pitches.sort((a, b) => a - b);
  const pct = (p) => pitches[Math.floor(p * (pitches.length - 1))] ?? 0;
  const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
  return {
    span: pct(0.95) - pct(0.05),
    voicedShare: voicedFrames / Math.max(1, loudFrames),
    rate: syllables / seconds,
    jitter: 100 * median(jitters.filter((j) => j < 0.2)),
    hnr: median(hnrs),
    bright: 10 * Math.log10(mid / Math.max(1e-12, low)),
  };
}

/** Energy below 1 kHz and from 1 to 4 kHz, by a short DFT every 20 ms. */
function bands(x) {
  const n = 512;
  let [low, mid] = [0, 0];
  for (let s = 0; s + n < x.length; s += Math.round(0.02 * RATE)) {
    for (let k = 1; k < n / 2; k++) {
      const f = (k * RATE) / n;
      if (f > 4000) break;
      let [re, im] = [0, 0];
      for (let i = 0; i < n; i += 2) {
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
        re += x[s + i] * w * Math.cos((2 * Math.PI * k * i) / n);
        im -= x[s + i] * w * Math.sin((2 * Math.PI * k * i) / n);
      }
      if (f < 1000) low += re * re + im * im;
      else mid += re * re + im * im;
    }
  }
  return { low, mid };
}

/** Windows' own recognizer, told the lines and asked which each file is. */
function hear(all) {
  if (process.platform !== "win32") return null;
  const lines = [...new Set(all.map((a) => a.line))];
  const ps = `
Add-Type -AssemblyName System.Speech
$lines = @(${lines.map((l) => `'${l.replace(/'/g, "''").replace(/[.,?]/g, "")}'`).join(",")})
$files = @(${all.map((a) => `'${process.cwd().replace(/\\/g, "/")}/${a.file}'`).join(",")})
foreach ($f in $files) {
  $r = New-Object System.Speech.Recognition.SpeechRecognitionEngine
  $c = New-Object System.Speech.Recognition.Choices
  foreach ($l in $lines) { [void]$c.Add($l) }
  $g = New-Object System.Speech.Recognition.GrammarBuilder
  $g.Append($c)
  $r.LoadGrammar((New-Object System.Speech.Recognition.Grammar($g)))
  $r.SetInputToWaveFile($f)
  $res = $r.Recognize()
  if ($res) { Write-Output $res.Text } else { Write-Output "-" }
  $r.Dispose()
}`;
  const said = execFileSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf-8" }).trim().split(/\r?\n/);
  const right = all.filter((a, i) => said[i]?.trim().toLowerCase() === a.line.replace(/[.,?]/g, "").toLowerCase()).length;
  return { right, of: all.length, said };
}

/** A spectrogram up to 6 kHz, as a greyscale PNG: time across, frequency up. */
function spectrogram(x) {
  // A window of 12 ms, so the formants show as bands and the beats of the voice as stripes; bins every 15 Hz.
  const [n, size] = [Math.round(0.012 * RATE), 1600];
  const hop = Math.round(0.004 * RATE);
  const top = Math.floor((6000 * size) / RATE);
  const columns = [];
  for (let s = 0; s + n < x.length; s += hop) {
    const col = new Float32Array(top);
    for (let k = 0; k < top; k++) {
      let [re, im] = [0, 0];
      for (let i = 0; i < n; i++) {
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
        re += x[s + i] * w * Math.cos((2 * Math.PI * k * i) / size);
        im -= x[s + i] * w * Math.sin((2 * Math.PI * k * i) / size);
      }
      col[k] = 10 * Math.log10(re * re + im * im + 1e-12);
    }
    columns.push(col);
  }
  const most = Math.max(...columns.map((c) => Math.max(...c)));
  const [w, h] = [columns.length, top];
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w + 1)] = 0;
    for (let c = 0; c < w; c++) {
      const v = Math.max(0, Math.min(1, (columns[c][h - 1 - y] - (most - 70)) / 70));
      raw[y * (w + 1) + 1 + c] = 255 - Math.round(v * 255);
    }
  }
  return png(w, h, raw);
}

function png(w, h, raw) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4);
    data.copy(out, 8);
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w, 0);
  header.writeUInt32BE(h, 4);
  header[8] = 8;
  header[9] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
