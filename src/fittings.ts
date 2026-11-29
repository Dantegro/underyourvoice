import { carcass, clutter, leaf, table, turned } from "./furniture";
import type { Kit } from "./kit";
import { ART, MARK, shade } from "./textures";

// More furniture, drawn as in `furniture.ts`: the pieces there's only ever one of.

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

const BRASS = "#6f5c33";
const METAL = "#6d7073";
const DARK = "#2a1d14";

/** China, with a band around it and a chip or two. */
export function plate(k: Kit, at: [number, number, number], size: number, color: string) {
  k.lathe("shiny", at, [[0, size * 0.55], [0.003, size * 0.6], [0.006, size * 0.68], [0.013, size * 0.98], [0.016, size], [0.015, size * 0.96], [0.009, size * 0.7], [0.007, size * 0.62], [0.006, 0.002]], color, 26);
  k.lathe("shiny", [at[0], at[1] + 0.0008, at[2]], [[0.0148, size * 0.955], [0.0138, size * 0.91], [0.0122, size * 0.86]], "#3a3f4c", 26);
}

/** On a saucer. */
export function cup(k: Kit, [x, y, z]: [number, number, number], color: string) {
  k.lathe("shiny", [x, y, z], [[0, 0.05], [0.004, 0.09], [0.01, 0.11], [0.011, 0.1], [0.006, 0.05]], color, 16);
  k.lathe("shiny", [x, y + 0.006, z], [[0, 0.03], [0.008, 0.034], [0.014, 0.05], [0.04, 0.072], [0.058, 0.078], [0.058, 0.07], [0.02, 0.05], [0.015, 0.002]], color, 16);
  k.lathe("matte", [x, y + 0.03, z], [[0, 0.056], [0.001, 0.002]], "#17100b", 12);
  for (const [a, b] of [[[0.037, 0.052], [0.056, 0.046]], [[0.056, 0.046], [0.054, 0.03]], [[0.054, 0.03], [0.03, 0.024]]]) k.rod("shiny", [x + a[0], y + a[1], z], [x + b[0], y + b[1], z], 0.007, color, 0.007, 5);
}

/** Stood on its foot, or on its rim. */
export function glass(k: Kit, [x, y, z]: [number, number, number], isOver: boolean, color = "#6d7470") {
  const profile: [number, number][] = [[0, 0.002], [0.0005, 0.06], [0.004, 0.058], [0.008, 0.016], [0.05, 0.01], [0.062, 0.02], [0.075, 0.05], [0.1, 0.066], [0.13, 0.064], [0.13, 0.058], [0.1, 0.06], [0.075, 0.042], [0.066, 0.002]];
  k.place([x, y, z], 0, () => k.lathe("shiny", [0, 0, 0], profile, color, 14), isOver ? Math.PI : 0);
}

/** Stuffed, on a stand, and looking down at whoever's there. */
export function crow(k: Kit) {
  const black = "#0d0d10";
  k.lathe("wood", [0, 0, 0], [[0, 0.16], [0.012, 0.17], [0.02, 0.12], [0.03, 0.06]], "#2a1d14", 18);
  k.rod("wood", [0.05, 0.02, 0], [-0.02, 0.1, 0.02], 0.03, "#33261a", 0.024, 7);
  k.place([0, 0.2, 0], 0.3, () => {
    // Hunched, its neck out, and a beak as long as its head.
    k.ball("cloth", [0, 0, -0.01], [0.125, 0.15, 0.2], black);
    k.rod("cloth", [0, 0.04, 0.03], [0, 0.135, 0.085], 0.11, black, 0.075, 12);
    k.ball("cloth", [0, 0.145, 0.1], [0.078, 0.074, 0.11], black);
    k.rod("shiny", [0, 0.142, 0.14], [0, 0.126, 0.24], 0.04, "#141416", 0.004, 8);
    k.rod("shiny", [0, 0.128, 0.14], [0, 0.108, 0.215], 0.028, "#141416", 0.004, 8);
    for (const side of [-1, 1]) {
      k.ball("shiny", [side * 0.034, 0.155, 0.124], 0.013, "#8d7a44");
      k.ball("shiny", [side * 0.037, 0.155, 0.126], 0.009, "#020202");
      // Wings, let down a little.
      k.place([side * 0.062, 0.02, -0.02], side * 0.1, () => {
        k.ball("cloth", [0, 0.01, 0.02], [0.036, 0.12, 0.17], "#111116");
        for (let i = 0; i < 5; i++) k.rod("cloth", [0, 0.02 - i * 0.012, 0], [side * 0.004, -0.06 - i * 0.012, -0.2 + i * 0.022], 0.034, i % 2 ? "#0c0c0f" : "#131318", 0.01, 5);
      });
      k.rod("matte", [side * 0.026, -0.05, 0.02], [side * 0.03, -0.11, 0.03], 0.012, "#1c1a18", 0.01, 5);
      for (const d of [-0.02, 0, 0.02]) k.rod("matte", [side * 0.03, -0.11, 0.03], [side * 0.03 + d, -0.118, 0.066], 0.009, "#1c1a18", 0.004, 4);
    }
    for (let i = -2; i <= 2; i++) k.rod("cloth", [i * 0.014, 0, -0.08], [i * 0.022, -0.1, -0.26], 0.04, black, 0.014, 5);
    for (let i = 0; i < 26; i++) {
      const [x, y] = [rand(-0.045, 0.045), rand(0.0, 0.1)];
      k.rod("cloth", [x, y + 0.02, 0.085], [x * 1.2, y - 0.02, 0.1], 0.012, "#16161b", 0.003, 4);
    }
  }, 0.32);
}

/** Hanging on a chain from `drop` above it. What was in it still is. */
export function birdcage(k: Kit, drop: number) {
  const wire = "#4a3f2a";
  k.rod("shiny", [0, 0.5, 0], [0, 0.5 + drop, 0], 0.007, wire, 0.007, 5);
  k.lathe("shiny", [0, 0, 0], [[0, 0.3], [0.012, 0.31], [0.03, 0.31], [0.034, 0.29]], "#5a4a2c", 22);
  k.lathe("shiny", [0, 0.46, 0], [[0, 0.04], [0.02, 0.05], [0.036, 0.02], [0.046, 0.03], [0.06, 0.004]], "#5a4a2c", 12);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    // Two have been bent apart, from inside.
    const bent = i === 4 ? 0.35 : i === 5 ? -0.35 : 0;
    const [s2, c2] = [Math.sin(a - bent * 0.5), Math.cos(a - bent * 0.5)];
    const points: [number, number, number][] = [[s * 0.145, 0.03, c * 0.145], [s2 * 0.15, 0.17, c2 * 0.15], [s * 0.145, 0.3, c * 0.145], [s * 0.11, 0.4, c * 0.11], [s * 0.015, 0.47, c * 0.015]];
    for (let j = 0; j < 4; j++) k.rod("shiny", points[j], points[j + 1], 0.005, wire, 0.005, 4);
  }
  k.rod("wood", [-0.12, 0.17, 0], [0.12, 0.17, 0], 0.012, "#33261a", 0.012, 6);
  for (let i = 0; i < 9; i++) {
    const [x, z, a] = [rand(-0.08, 0.08), rand(-0.08, 0.08), rand(0, 6)];
    k.rod("matte", [x, 0.04, z], [x + Math.sin(a) * 0.04, 0.043, z + Math.cos(a) * 0.04], 0.005, "#8d8672", 0.003, 4);
  }
  k.ball("matte", [0.03, 0.05, 0.04], [0.03, 0.026, 0.034], "#968f7a");
  k.rod("matte", [0.03, 0.05, 0.055], [0.034, 0.042, 0.085], 0.012, "#8d8672", 0.002, 5);
}

/** Upright piano, against z = 0, its lid up. Some of the keys have gone. */
export function piano(k: Kit, color: string) {
  // The case, and the keys in front of it lower: one box to the top hung a shelf in the air over the keys.
  k.solid("piano", [-0.72, 0, 0], [0.72, 1.21, 0.36]);
  k.solid("piano", [-0.72, 0, 0.36], [0.72, 0.68, 0.62]);
  k.box("wood", [-0.72, 0, 0], [0.72, 1.18, 0.32], color);
  k.box("wood", [-0.75, 1.17, 0], [0.75, 1.21, 0.36], shade(color, 1.2));
  k.box("wood", [-0.715, 0.58, 0.3], [0.715, 0.655, 0.615], color);
  k.box("wood", [-0.62, 0.05, 0.315], [0.62, 0.56, 0.325], shade(color, 0.75));
  // The cheeks stand a little proud of the case and the key bed, so their faces aren't drawn where those are.
  for (const x of [-0.722, 0.662]) {
    turned(k, [x + 0.03, 0, 0.54], 0.6, 0.085, shade(color, 1.1));
    k.box("wood", [x, 0.577, 0.3], [x + 0.06, 0.76, 0.62], color);
  }
  // Fretwork, with what's left of the silk behind it.
  for (const x of [-0.6, 0.06]) {
    k.box("cloth", [x, 0.78, 0.321], [x + 0.54, 1.1, 0.323], "#3a1f1c");
    for (const [a, b] of [[[0, 0.78], [0.54, 0.78]], [[0, 1.1], [0.54, 1.1]], [[0, 0.78], [0, 1.1]], [[0.54, 0.78], [0.54, 1.1]]]) k.rod("wood", [x + a[0], a[1], 0.328], [x + b[0], b[1], 0.328], 0.02, shade(color, 1.35), 0.02, 8);
    // A fan of it, around a sunk middle.
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI;
      const reach = Math.min(0.26 / Math.max(0.01, Math.abs(Math.cos(a))), 0.3 / Math.max(0.01, Math.sin(a)));
      k.rod("wood", [x + 0.27 + Math.cos(a) * 0.05, 0.79 + Math.sin(a) * 0.05, 0.328], [x + 0.27 + Math.cos(a) * reach, 0.79 + Math.sin(a) * reach, 0.328], 0.011, color, 0.011, 5);
    }
    for (const r of [0.05, 0.16]) for (let i = 0; i < 10; i++) {
      const [a, b] = [(i / 10) * Math.PI, ((i + 1) / 10) * Math.PI];
      k.rod("wood", [x + 0.27 + Math.cos(a) * r, 0.79 + Math.sin(a) * r, 0.329], [x + 0.27 + Math.cos(b) * r, 0.79 + Math.sin(b) * r, 0.329], 0.011, shade(color, 1.2), 0.011, 5);
    }
  }
  k.box("matte", [-0.65, 0.654, 0.33], [0.65, 0.662, 0.58], "#0c0a08");
  for (let i = 0; i < 40; i++) {
    if (Math.random() < 0.08) continue;
    const x = -0.64 + i * 0.032;
    const sunk = Math.random() < 0.12 ? 0.012 : 0;
    k.box("shiny", [x, 0.66, 0.36], [x + 0.029, 0.678 - sunk, 0.58], shade("#8d866f", rand(0.75, 1)));
    if ([0, 1, 3, 4, 5].includes(i % 7)) k.box("shiny", [x + 0.021, 0.67, 0.36], [x + 0.038, 0.693 - sunk, 0.49], "#0d0c0b");
  }
  for (const x of [-0.13, 0, 0.13]) k.box("shiny", [x - 0.025, 0.06, 0.32], [x + 0.025, 0.075, 0.45], BRASS);
  // Music on the stand.
  k.place([-0.12, 0.86, 0.37], 0, () => k.picture("art", ART.typed, [0, 0, 0], 0.22, 0.28, rand(-0.06, 0.06)), -0.16);
  for (const x of [-0.6, 0.6]) {
    k.rod("shiny", [x, 1, 0.33], [x, 1.02, 0.45], 0.014, BRASS);
    k.rod("shiny", [x, 1, 0.322], [x, 1, 0.332], 0.07, BRASS, 0.07, 16);
    k.lathe("shiny", [x, 1.005, 0.45], [[0, 0.012], [0.006, 0.05], [0.014, 0.056], [0.016, 0.03], [0.03, 0.032]], BRASS, 12);
    k.cylinder("matte", [x, 1.02, 0.45], rand(0.05, 0.12), 0.026, "#948b70", 0.022);
  }
}

/** Centred, with a cloth over it. */
export function laidTable(k: Kit, width: number, depth: number, height: number, cloth: string) {
  const [w, d] = [width / 2, depth / 2];
  table(k, "table", width, depth, height, "#2f2018", 0.08);
  const steps = 14;
  const across = [-1, ...Array.from({ length: steps + 1 }, (_, i) => i / steps), 2];
  /** A little past the edge on either side, where it hangs. */
  const spread = (t: number, half: number, wave: number) => (t < 0 ? -half - 0.015 - wave : t > 1 ? half + 0.015 + wave : -half + t * half * 2);
  const rows = across.map((r) =>
    across.map((c): [number, number, number] => {
      const hangs = c < 0 || c > 1 || r < 0 || r > 1;
      const wave = hangs ? 0.018 * (1 + Math.sin((c + r) * 31)) : 0;
      return [spread(c, w, wave), hangs ? height - rand(0.21, 0.26) : height + 0.006, spread(r, d, wave)];
    }),
  );
  k.surface("cloth", rows.map((row) => row.reverse()), cloth);
}

/** Branching, with the candles burnt down. */
export function candelabra(k: Kit, x: number, y: number, z: number) {
  k.lathe("shiny", [x, y, z], [[0, 0.13], [0.008, 0.135], [0.014, 0.1], [0.024, 0.06], [0.034, 0.03], [0.06, 0.024], [0.075, 0.046], [0.09, 0.026], [0.14, 0.022], [0.16, 0.042], [0.175, 0.05], [0.19, 0.03], [0.24, 0.02], [0.28, 0.034], [0.3, 0.02]], BRASS, 16);
  for (const side of [-1, 0, 1]) {
    const top = y + (side ? 0.27 : 0.32);
    const at = x + side * 0.12;
    if (side) {
      // Curling down, out, and up.
      const points = [[0.01, 0.175], [0.04, 0.15], [0.075, 0.155], [0.105, 0.19], [0.118, 0.23], [0.12, 0.27]].map(([out, up]): [number, number, number] => [x + side * out, y + up, z]);
      for (let i = 0; i < 5; i++) k.rod("shiny", points[i], points[i + 1], 0.013, BRASS, 0.012, 7);
    }
    k.lathe("shiny", [at, top - 0.012, z], [[0, 0.012], [0.006, 0.03], [0.014, 0.056], [0.018, 0.05], [0.018, 0.03], [0.03, 0.032]], BRASS, 12);
    k.cylinder("matte", [at, top + 0.01, z], rand(0.02, 0.12), 0.024, "#948b70", 0.02);
    for (let i = 0; i < 2; i++) k.rod("matte", [at + 0.01, top, z + 0.008], [at + rand(0.008, 0.02), top - rand(0.03, 0.09), z + 0.012], 0.011, "#948b70", 0.004, 5);
  }
}

/** A dressmaker's form on a pole, wearing something unfinished, or nothing. No head. */
export function dressForm(k: Kit, dress: string | null) {
  // Stepped in to the shoulders and the neck: one box to 1.55 left a shelf in the air over the shoulders, wider still turned.
  k.solid("form", [-0.2, 0, -0.17], [0.2, 0.9, 0.17]);
  k.solid("form", [-0.13, 0.9, -0.1], [0.13, 1.44, 0.1]);
  k.solid("form", [-0.05, 1.44, -0.05], [0.05, 1.62, 0.05]);
  k.likeness("form", 1.6, (k) => {
    for (const a of [0, 2.1, 4.2]) k.rod("wood", [0, 0.16, 0], [Math.sin(a) * 0.22, 0.01, Math.cos(a) * 0.22], 0.03, DARK, 0.02);
    k.rod("wood", [0, 0.1, 0], [0, 0.95, 0], 0.035, DARK);
    k.drape([[1.6, 0.01, 0.01, 0], [1.59, 0.045, 0.045, 0], [1.5, 0.052, 0.05, 0], [1.47, 0.12, 0.07, 0], [1.42, 0.185, 0.09, 0], [1.3, 0.175, 0.115, 0], [1.2, 0.15, 0.12, 0], [1.07, 0.115, 0.085, 0], [0.92, 0.17, 0.12, 0], [0.82, 0.16, 0.11, 0], [0.815, 0.01, 0.01, 0]], "#8a7f6a", 3);
    k.ball("wood", [0, 1.6, 0], [0.1, 0.05, 0.1], DARK);
    if (!dress) return;
    k.drape([[1.06, 0.122, 0.092, 0.002], [0.9, 0.19, 0.14, 0.008], [0.55, 0.26, 0.22, 0.02], [0.12, 0.33, 0.29, 0.034]], dress, 12);
    k.drape([[1.48, 0.125, 0.075, 0], [1.43, 0.192, 0.097, 0], [1.3, 0.185, 0.125, 0.001], [1.2, 0.161, 0.13, 0.001], [1.05, 0.128, 0.098, 0.001]], shade(dress, 0.92), 5);
    // One sleeve, so far.
    k.rod("cloth", [0.17, 1.4, 0], [0.24, 1.02, 0.03], 0.11, dress, 0.085, 12);
    k.rod("cloth", [0.24, 1.03, 0.03], [0.25, 0.72, 0.06], 0.084, dress, 0.075, 12);
    for (let i = 0; i < 9; i++) k.ball("shiny", [rand(-0.1, 0.1), rand(1.1, 1.36), 0.122], 0.009, "#8c8d8c");
  });
}

/** Treadle machine in its table, against z = 0. */
export function sewingMachine(k: Kit) {
  const [iron, black] = ["#141415", "#101112"];
  k.solid("sewing-table", [-0.45, 0, 0], [0.45, 0.76, 0.5]);
  k.box("wood", [-0.45, 0.72, 0.02], [0.45, 0.76, 0.5], "#3a281c");
  for (const x of [-0.43, 0.2]) k.box("wood", [x, 0.58, 0.03], [x + 0.23, 0.72, 0.48], "#33231a");
  for (const x of [-0.34, 0.34]) {
    for (const [z1, z2] of [[0.08, 0.42], [0.42, 0.08]]) k.rod("shiny", [x, 0.58, z1], [x, 0.03, z2], 0.022, iron);
    k.rod("shiny", [x, 0.03, 0.03], [x, 0.03, 0.47], 0.03, iron);
  }
  k.box("shiny", [-0.16, 0.09, 0.13], [0.16, 0.11, 0.4], "#1a1a1b");
  for (let i = 0; i < 18; i++) {
    const [a, b] = [(i / 18) * 6.283, ((i + 1) / 18) * 6.283];
    k.rod("shiny", [0.3, 0.33 + Math.sin(a) * 0.19, 0.25 + Math.cos(a) * 0.19], [0.3, 0.33 + Math.sin(b) * 0.19, 0.25 + Math.cos(b) * 0.19], 0.018, iron, 0.018, 5);
  }
  k.box("shiny", [-0.2, 0.76, 0.18], [0.22, 0.79, 0.36], black);
  k.box("shiny", [0.12, 0.79, 0.22], [0.2, 1, 0.32], black);
  k.rod("shiny", [0.17, 0.98, 0.27], [-0.17, 0.98, 0.27], 0.09, black, 0.07, 12);
  k.box("shiny", [-0.21, 0.88, 0.24], [-0.14, 1.02, 0.3], black);
  k.rod("shiny", [-0.175, 0.89, 0.27], [-0.175, 0.79, 0.27], 0.012, "#8c8d8c");
  k.rod("shiny", [0.2, 0.95, 0.27], [0.235, 0.95, 0.27], 0.15, black, 0.15, 18);
  k.rod("shiny", [0.05, 0.986, 0.316], [-0.1, 0.986, 0.316], 0.012, BRASS);
  // What was under the needle is still there.
  k.ball("cloth", [-0.16, 0.795, 0.36], [0.34, 0.03, 0.26], "#57242a");
  k.place([-0.2, 0, 0.5], 0, () => k.pleats(-0.16, 0.16, 0.78, 0.22, "#57242a", 0.02));
}

/** Iron bedstead, its mattress rolled up at the head, against z = 0. */
export function ironBed(k: Kit, width: number, length: number) {
  const iron = "#23211f";
  const w = width / 2;
  k.solid("bedstead", [-w, 0.2, 0], [w, 0.37, length]);
  k.solid("bedstead", [-w, 0.37, 0], [w, 1.15, 0.06]);
  // The rolled mattress.
  k.solid("bedstead", [-w + 0.06, 0.37, 0.2], [w - 0.06, 0.66, 0.4]);
  for (const [z, top] of [[0.03, 1.1], [length - 0.03, 0.8]]) {
    for (const x of [-w, w]) {
      k.rod("shiny", [x, 0, z], [x, top, z], 0.032, iron);
      k.ball("shiny", [x, top + 0.02, z], 0.055, BRASS);
    }
    for (const y of [top - 0.05, 0.42]) k.rod("shiny", [-w, y, z], [w, y, z], 0.026, iron);
    for (let x = -w + 0.12; x < w - 0.05; x += 0.13) k.rod("shiny", [x, 0.42, z], [x + rand(-0.006, 0.006), top - 0.05, z], 0.013, iron);
  }
  for (const x of [-w, w]) k.rod("shiny", [x, 0.36, 0.03], [x, 0.36, length - 0.03], 0.034, iron);
  for (let z = 0.12; z < length - 0.1; z += 0.09) k.rod("shiny", [-w, 0.36, z], [w, 0.345 + rand(-0.02, 0.005), z], 0.009, "#3d3833", 0.009, 4);
  // Straps, still buckled to the frame.
  for (const z of [length * 0.45, length * 0.7]) {
    for (const side of [-1, 1]) {
      k.box("cloth", [side * w - 0.02, 0.12, z - 0.025], [side * w + 0.02, 0.38, z + 0.025], "#3a2a1c");
      k.box("shiny", [side * w - 0.026, 0.11, z - 0.032], [side * w + 0.026, 0.16, z + 0.032], METAL);
    }
  }
  k.rod("cloth", [-w + 0.06, 0.52, 0.3], [w - 0.06, 0.52, 0.3], 0.32, "#8a8370", 0.32, 16);
  for (const x of [-0.2, 0.2]) k.rod("cloth", [x - 0.02, 0.52, 0.3], [x + 0.02, 0.52, 0.3], 0.335, "#4d4636", 0.335, 16);
  // Only as high as the roll is near enough flat, or its edges would stand off it.
  k.picture("mark", MARK.stain, [0.05, 0.52, 0.465], 0.4, 0.1);
}

/** Domed lid, iron bands, and a padlock. */
export function trunk(k: Kit, width: number) {
  const w = width / 2;
  // Stepped under the round of the lid.
  k.solid("trunk", [-w, 0, 0], [w, 0.45, 0.5]);
  k.solid("trunk", [-w, 0.45, 0.04], [w, 0.55, 0.46]);
  k.solid("trunk", [-w, 0.55, 0.1], [w, 0.6, 0.4]);
  k.box("wood", [-w, 0, 0], [w, 0.38, 0.5], "#33241a");
  k.rod("wood", [-w, 0.36, 0.25], [w, 0.36, 0.25], 0.49, "#3a2a1d", 0.49, 16);
  for (const x of [-w + 0.02, -0.03, w - 0.08]) {
    // Proud of the box all round, so none of their faces is drawn where its are.
    k.box("shiny", [x, 0, -0.006], [x + 0.06, 0.381, 0.506], "#1a1918");
    k.rod("shiny", [x, 0.36, 0.25], [x + 0.06, 0.36, 0.25], 0.5, "#1a1918", 0.5, 16);
  }
  k.box("shiny", [-0.05, 0.28, 0.5], [0.05, 0.4, 0.52], BRASS);
  k.box("shiny", [-0.03, 0.22, 0.52], [0.03, 0.29, 0.545], "#4a4a48");
}

/** Cast iron, and long cold, its pipe going up into the ceiling. Against z = 0. */
export function range(k: Kit) {
  const iron = "#1d1d20";
  k.solid("range", [-0.6, 0, 0], [0.6, 0.9, 0.62]);
  k.box("shiny", [-0.58, 0.12, 0.02], [0.58, 0.86, 0.58], iron);
  k.box("shiny", [-0.6, 0.86, 0], [0.6, 0.9, 0.62], shade(iron, 1.3));
  for (const x of [-0.55, 0.47]) for (const z of [0.06, 0.48]) k.box("shiny", [x, 0, z], [x + 0.08, 0.12, z + 0.08], iron);
  // The oven door's down, and as solid as the rest.
  k.solid("range", [-0.51, 0.2, 0.6], [0.07, 0.27, 0.98]);
  k.box("matte", [-0.5, 0.26, 0.575], [0.06, 0.72, 0.584], "#050404");
  k.place([-0.22, 0.26, 0.58], 0, () => {
    k.box("shiny", [-0.29, 0, 0], [0.29, 0.03, 0.4], iron);
    k.rod("shiny", [-0.22, 0.05, 0.36], [0.22, 0.05, 0.36], 0.018, METAL);
  }, 0.12);
  for (const [y1, y2] of [[0.5, 0.78], [0.2, 0.42]]) {
    k.box("shiny", [0.14, y1, 0.58], [0.52, y2, 0.6], shade(iron, 1.25));
    k.ball("shiny", [0.2, (y1 + y2) / 2, 0.62], 0.035, METAL);
  }
  for (const [x, z] of [[-0.35, 0.2], [0.35, 0.2], [-0.35, 0.45], [0.02, 0.45], [0.35, 0.45]]) k.cylinder("shiny", [x, 0.9, z], 0.008, 0.2, "#2a2a2d", 0.2, 16);
  k.rod("shiny", [0, 0.9, 0.14], [0, 2.7, 0.14], 0.15, "#232326", 0.15, 14);
  k.picture("mark", MARK.soot, [0, 1.65, 0.004], 1.1, 1.2);
  k.box("shiny", [-0.6, 1.3, 0.005], [0.6, 1.33, 0.2], iron);
}

/**
 * Stairs up to a hatch in the ceiling, which is nailed shut. Local x runs up them from the foot, and they're `width` across,
 * with the wall they're against on the far side in z.
 */
export function atticStairs(k: Kit, length: number, width: number, top: number, color: string) {
  const count = 13;
  const [run, rise] = [length / count, top / count];
  for (let i = 0; i < count; i++) {
    const [x, y] = [i * run, (i + 1) * rise];
    k.solid("stairs", [x, 0, 0], [x + run, Math.min(y, top - 0.02), width]);
    // From the boards that shut it in, not through them, or both would be drawn in the same place.
    k.box("wood", [x, y - rise, 0.04], [x + 0.02, y - 0.025, width], shade(color, 0.7));
    // The last is up in the hatch, so there's nothing of it to see but its riser.
    const isInHatch = i === count - 1;
    if (!isInHatch) {
      k.box("wood", [x - 0.025, y - 0.03, 0.01], [x + run, y, width], color);
      k.box("cloth", [x - 0.03, y - 0.001, width * 0.28], [x + run, y + 0.006, width * 0.78], "#3a211e");
    }
    k.box("cloth", [x - 0.032, y - rise, width * 0.28], [x - 0.024, Math.min(y + 0.005, top - 0.04), width * 0.78], "#3a211e");
    // Shut in below, with boards. Into the hatch's frame, but not flush with it, or both would be drawn in the same place.
    k.box("wood", [x, 0, 0.02], [x + run, Math.min(y - 0.02, top - 0.045), 0.04], shade(color, rand(0.55, 0.72)));
    // Two of the banisters have been broken out.
    if (i !== 4 && i !== 8 && i < count - 1) {
      const high = Math.min(top, y + 0.88) - y;
      k.lathe("wood", [x + run / 2, y, 0.05], [[0, 0.036], [0.08, 0.036], [0.09, 0.022], [0.11, 0.04], [0.13, 0.024], [0.2, 0.03], [0.34, 0.042], [0.48, 0.026], [0.53, 0.02], [0.55, 0.036], [0.57, 0.022], [0.8, 0.026], [1, 0.03]].map(([up, d]): [number, number] => [up * high, d]), shade(color, 0.85), 8);
    }
    // A rod to keep the carpet down.
    if (!isInHatch) k.rod("shiny", [x - 0.012, y - rise + 0.014, width * 0.26], [x - 0.012, y - rise + 0.014, width * 0.8], 0.013, "#6f5c33", 0.013, 6);
  }
  k.box("wood", [length - 0.04, 0, 0.042], [length, top - 0.045, width], shade(color, 0.6));
  // The newel post, at the foot, out past the first step.
  k.solid("stairs", [-0.095, 0, -0.005], [0.015, 1.32, 0.105]);
  turned(k, [-0.04, 0, 0.05], 0.36, 0.1, shade(color, 0.8));
  k.box("wood", [-0.095, 0, -0.005], [0.015, 0.2, 0.105], shade(color, 0.75));
  k.lathe("wood", [-0.04, 0.36, 0.05], [[0, 0.1], [0.02, 0.124], [0.04, 0.07], [0.1, 0.066], [0.3, 0.1], [0.42, 0.086], [0.52, 0.06], [0.55, 0.1], [0.57, 0.11], [0.59, 0.07]], shade(color, 0.85), 18);
  k.box("wood", [-0.09, 0.94, 0], [0.01, 1.1, 0.1], shade(color, 0.8));
  k.lathe("wood", [-0.04, 1.1, 0.05], [[0, 0.12], [0.015, 0.13], [0.03, 0.06], [0.05, 0.07], [0.08, 0.125], [0.12, 0.15], [0.16, 0.13], [0.185, 0.06], [0.2, 0.05], [0.22, 0.002]], color, 20);
  // The rail goes on up through the hatch.
  k.rod("wood", [-0.04, 1.02, 0.05], [((top - 0.88) / top) * length, top, 0.05], 0.055, shade(color, 1.1), 0.055, 8);
  // The hatch, in two leaves that don't quite meet, as dark between them as whatever's above.
  const from = length * 0.36;
  const middle = (from + length) / 2;
  const iron = "#2b2a28";
  k.box("matte", [from, top - 0.008, 0.005], [length, top - 0.003, width], "#020202");
  for (const x of [from - 0.03, length - 0.045]) k.box("wood", [x, top - 0.05, 0], [x + 0.05, top - 0.004, width], shade(color, 0.7));
  for (const [x1, x2] of [[from + 0.03, middle - 0.012], [middle + 0.012, length - 0.05]]) {
    for (let x = x1; x < x2 - 0.04; x += 0.15) {
      // Clear of the cornice's underside, which is at top - 0.03.
      k.box("wood", [x, top - 0.034, 0.025], [Math.min(x2, x + 0.146), top - 0.008, width - 0.07], shade("#5c4a34", rand(0.75, 1)));
    }
    for (const z of [0.16, width - 0.18]) k.box("shiny", [x1 + 0.01, top - 0.036, z - 0.02], [x2 - 0.01, top - 0.029, z + 0.02], iron);
  }
  // A ring to pull it by, and a padlock. Somebody put two boards across as well.
  for (let i = 0; i < 10; i++) {
    const [a, b] = [i, i + 1].map((n) => (n / 10) * Math.PI * 2);
    k.rod("shiny", [middle + 0.11 + Math.cos(a) * 0.04, top - 0.05 + Math.sin(a) * 0.012, width / 2 + Math.sin(a) * 0.04], [middle + 0.11 + Math.cos(b) * 0.04, top - 0.05 + Math.sin(b) * 0.012, width / 2 + Math.sin(b) * 0.04], 0.012, iron, 0.012, 5);
  }
  k.box("shiny", [middle - 0.06, top - 0.04, width / 2 - 0.02], [middle + 0.06, top - 0.03, width / 2 + 0.02], iron);
  k.box("shiny", [middle - 0.03, top - 0.11, width / 2 - 0.013], [middle + 0.03, top - 0.05, width / 2 + 0.013], "#6f5c33");
  for (const x of [middle - 0.32, middle + 0.38]) {
    k.place([x, top - 0.056, width / 2], rand(-0.12, 0.12), () => {
      k.box("wood", [-0.06, 0, -width / 2 + 0.04], [0.06, 0.022, width / 2 - 0.04], "#4f402d");
      for (const z of [-0.24, 0.24]) for (const at of [-0.03, 0.03]) k.box("shiny", [at - 0.006, -0.004, z - 0.006], [at + 0.006, 0, z + 0.006], iron);
    });
  }
}

/** Cloth on rolls, stood against z = 0. */
export function rolls(k: Kit, count: number) {
  const half = (count - 1) * 0.075 + 0.12;
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * 0.15;
    // Rolled in the same order as ever, so the house a case number makes stays the same.
    const [foot, lean, tall, thick] = [rand(0.14, 0.24), rand(-0.06, 0.06), rand(0.95, 1.5), rand(0.09, 0.13)];
    k.rod("cloth", [x, 0, foot], [x + lean, tall, 0.08], thick, pick(["#4a2a2c", "#3c4238", "#6b6350", "#2c3038", "#57493a"]), 0.1, 12);
    // Each as tall as it is, and in three pieces up its lean: one box to 1.5 over all of them held up what fell on the short ones.
    for (let j = 0; j < 3; j++) {
      const [a, b] = [j / 3, (j + 1) / 3];
      const [xa, xb, za, zb] = [x + lean * a, x + lean * b, foot + (0.08 - foot) * a, foot + (0.08 - foot) * b];
      k.solid("rolls", [Math.min(xa, xb) - 0.06, tall * a, Math.min(za, zb) - 0.06], [Math.max(xa, xb) + 0.06, tall * b, Math.max(za, zb) + 0.06]);
    }
  }
}

/** Three or four legs and a round seat. Centred, like chairs. */
export function stool(k: Kit, height: number, color: string) {
  k.solid("stool", [-0.17, 0, -0.17], [0.17, height, 0.17]);
  k.cylinder("wood", [0, height - 0.035, 0], 0.035, 0.34, color, 0.34, 18);
  for (const a of [0.5, 2.1, 3.7, 5.2]) k.rod("wood", [Math.sin(a) * 0.16, 0, Math.cos(a) * 0.16], [Math.sin(a) * 0.1, height - 0.03, Math.cos(a) * 0.1], 0.035, shade(color, 0.8));
}

/** Tall and glazed, with what's left of the good china. Against z = 0. */
export function chinaCabinet(k: Kit, width: number, color: string) {
  const w = width / 2;
  k.solid("cabinet", [-w, 0, 0], [w, 2.05, 0.42]);
  carcass(k, "wood", [-w, 0, 0], [w, 0.8, 0.42], color, [0.42]);
  clutter(k, -w, w, 0.02, 0.2, 0.36, 0.5);
  for (const x of [-w + 0.03, 0.01]) {
    leaf(k, [x, 0.08, 0.435], w - 0.04, 0.66, x < 0 ? "low" : "high", "cupboard", (own) => {
      own.box("wood", [0, 0, -0.015], [w - 0.04, 0.66, 0], shade(color, 1.15));
      own.ball("shiny", [x < 0 ? w - 0.12 : 0.04, 0.37, 0.015], 0.03, BRASS);
    });
  }
  // Deeper than the skirting behind it, and the sides a hair lower than the back, so no two faces are drawn in the same place.
  k.box("wood", [-w + 0.002, 0.8, 0], [w - 0.002, 2, 0.03], shade(color, 0.55));
  for (const x of [-w, w - 0.035]) k.box("wood", [x, 0.799, 0], [x + 0.035, 2, 0.36], color);
  k.box("wood", [-w - 0.03, 2.02, 0], [w + 0.03, 2.05, 0.43], shade(color, 1.1));
  k.box("wood", [-w - 0.015, 1.98, 0], [w + 0.015, 2.02, 0.4], shade(color, 0.9));
  for (const x of [-w + 0.02, w - 0.02]) turned(k, [x, 0.8, 0.385], 1.2, 0.05, shade(color, 1.1));
  for (const y of [1.18, 1.56]) k.box("wood", [-w + 0.03, y, 0.015], [w - 0.03, y + 0.02, 0.33], color);
  for (const y of [0.8, 1.2, 1.58]) {
    for (let x = -w + 0.14; x < w - 0.1; x += 0.2) {
      if (Math.random() < 0.3) continue;
      k.place([x, y + 0.08, 0.07], 0, () => plate(k, [0, 0, 0], 0.18, "#9d998a"), Math.PI / 2 - 0.2);
      if (Math.random() < 0.4) cup(k, [x + 0.06, y, 0.24], "#8d897a");
    }
  }
  // The doors' bars. The glass has gone out of them.
  for (const x of [-w + 0.03, -0.02, w - 0.06]) k.box("wood", [x, 0.819, 0.345], [x + 0.03, 1.971, 0.365], color);
  for (const y of [0.82, 1.4, 1.94]) k.box("wood", [-w + 0.03, y, 0.347], [w - 0.03, y + 0.03, 0.363], color);
}
