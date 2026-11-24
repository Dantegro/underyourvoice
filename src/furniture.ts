import type { Finish, Kit, OpenableSpec, Vec } from "./kit";
import { ART, MARK, shade } from "./textures";

// Furniture is drawn with its back on local z = 0, its front toward +z, and x = 0 in the middle. Chairs and tables are
// centred on the origin instead.

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

const BRASS = "#6f5c33";
const BOOKS = ["#4a2620", "#24342a", "#2a2c40", "#4d3b22", "#3a2a35", "#5c5340", "#1f1d1a"];

/** How far out from its front something that opens can be taken hold of, past whatever is solid there. */
const HANDHOLD = 0.05;

type Draw = (own: Kit) => void;

/** A drawer whose front has its lower left corner at `x`, `y` and its face at `z`. `handle` is drawn around the middle of its face. */
export function drawer(k: Kit, [x, y, z]: Vec, width: number, height: number, depth: number, color: string, handle: Draw, { finish = "wood" as Finish, ajar = 0, thick = 0.03 } = {}) {
  const slide = depth * 0.72;
  k.place([x + width / 2, y, z], 0, () =>
    k.opens({ kind: "drawer", name: "drawer", by: slide, ajar: ajar / slide, from: [-width / 2, 0, -0.03], to: [width / 2, height, HANDHOLD] }, (own) => {
      const w = width / 2;
      own.box(finish, [-w, 0, -thick], [w, height, 0], color);
      const inner = finish === "shiny" ? "#3c3f3a" : "#4a3a29";
      own.box("wood", [-w + 0.02, 0.012, -depth], [w - 0.02, 0.022, -thick], inner);
      for (const side of [-w + 0.02, w - 0.032]) own.box("wood", [side, 0.012, -depth], [side + 0.012, height * 0.72, -thick], inner);
      own.box("wood", [-w + 0.02, 0.012, -depth], [w - 0.02, height * 0.72, -depth + 0.012], inner);
      // What's been left in it.
      if (Math.random() < 0.6) for (let i = 0; i < 1 + Math.random() * 3; i++) own.flat("art", pick([...ART.papers, ART.typed]), [rand(-w * 0.4, w * 0.4), 0.024 + i * 0.001, -depth * rand(0.35, 0.65)], Math.min(0.16, width * 0.4), Math.min(0.22, depth * 0.5), rand(0, 6), "#a89f88");
      if (Math.random() < 0.4) own.box("cloth", [-w * 0.6, 0.022, -depth * 0.8], [w * rand(0, 0.5), 0.022 + height * 0.3, -depth * 0.4], pick(["#6b6350", "#57493a", "#7a7562"]));
      own.place([0, height / 2, 0], 0, () => handle(own));
    }),
  );
}

/** A small door, hinged at its low or its high x, with its lower left corner at `x`, `y` and its face at `z`. `draw` has its own lower left corner as its origin, and its face at z = 0. */
export function leaf(k: Kit, [x, y, z]: Vec, width: number, height: number, hinge: "low" | "high", name: string, draw: Draw, more: Partial<OpenableSpec> = {}) {
  const left = hinge === "low";
  k.place([left ? x : x + width, y, z], 0, () =>
    k.opens({ kind: "door", name, by: left ? -1.75 : 1.75, from: [left ? 0 : -width, 0, -0.03], to: [left ? width : 0, height, HANDHOLD], ...more }, (own) =>
      own.place([left ? 0 : -width, 0, 0], 0, () => draw(own)),
    ),
  );
}

/** A box with nothing in front, and whatever shelves it has. */
export function carcass(k: Kit, finish: Finish, [x1, y1, z1]: Vec, [x2, y2, z2]: Vec, color: string, shelves: number[] = [], inside = shade(color, 0.5)) {
  const t = 0.02;
  k.box(finish, [x1, y1, z1], [x1 + t, y2, z2], color);
  k.box(finish, [x2 - t, y1, z1], [x2, y2, z2], color);
  k.box(finish, [x1 + t, y1, z1], [x2 - t, y1 + t, z2], color);
  k.box(finish, [x1 + t, y2 - t, z1], [x2 - t, y2, z2], color);
  k.box(finish, [x1 + t, y1 + t, z1], [x2 - t, y2 - t, z1 + t], inside);
  for (const y of shelves) k.box(finish, [x1 + t, y, z1 + t], [x2 - t, y + 0.016, z2 - 0.04], inside);
}

/** What's on a shelf nobody has cleared. */
export function clutter(k: Kit, from: number, to: number, y: number, z: number, room: number, odds = 0.6) {
  for (let x = from + 0.07; x < to - 0.05; x += rand(0.11, 0.2)) {
    if (Math.random() > odds) continue;
    const high = Math.min(room - 0.03, rand(0.08, 0.2));
    const kind = Math.random();
    if (high < 0.04) continue;
    if (kind < 0.45) k.cylinder("shiny", [x, y, z + rand(-0.04, 0.04)], high, rand(0.06, 0.09), pick(["#6f7a6a", "#7d6f52", "#8d897a", "#4d3a33"]));
    else if (kind < 0.75) k.box("matte", [x - 0.05, y, z - 0.06], [x + 0.05, y + high, z + 0.05], pick(["#6b5840", "#57493a", "#4c5149"]));
    else k.box("cloth", [x - 0.06, y, z - 0.09], [x + 0.06, y + high * 0.5, z + 0.08], pick(["#8a8370", "#7a7562", "#6b6350"]));
  }
}

/** Cabinet or chest of drawers: a grid of doors or drawers with a knob each. */
export function chest(k: Kit, name: string, width: number, depth: number, height: number, color: string, columns: number, rows: number, finish: Finish = "wood") {
  k.solid(name, [-width / 2, 0, 0], [width / 2, height, depth]);
  const w = width / 2;
  const cellW = (width - 0.04) / columns;
  const cellH = (height - 0.03 - 0.11) / rows;
  if (rows > 1) k.box(finish, [-w, 0.07, 0], [w, height - 0.03, depth - 0.02], color);
  else {
    const levels = height > 1.5 ? [0.45, 0.85, 1.25, 1.6] : [height * 0.48];
    carcass(k, finish, [-w, 0.07, 0], [w, height - 0.03, depth - 0.02], color, levels);
    for (let col = 1; col < columns; col++) k.box(finish, [-w + 0.02 + col * cellW - 0.012, 0.09, 0.02], [-w + 0.02 + col * cellW + 0.012, height - 0.05, depth - 0.021], shade(color, 0.7));
    for (let col = 0; col < columns; col++) for (const y of [0.09, ...levels.map((l) => l + 0.016)]) clutter(k, -w + 0.04 + col * cellW, -w + col * cellW + cellW, y, depth * 0.45, 0.3, 0.45);
  }
  k.box(finish, [-w + 0.03, 0, 0], [w - 0.03, 0.07, depth - 0.05], shade(color, 0.6));
  k.box(finish, [-w - 0.015, height - 0.03, 0], [w + 0.015, height, depth + 0.01], shade(color, 1.15));
  for (let col = 0; col < columns; col++) {
    for (let row = 0; row < rows; row++) {
      const x = -w + 0.02 + col * cellW;
      const y = 0.09 + row * cellH;
      // Not everything was pushed all the way in.
      const ajar = rows > 1 && Math.random() < 0.15 ? rand(0.02, 0.06) : 0;
      const [wide, high] = [cellW - 0.024, cellH - 0.024];
      const inset = Math.min(cellW, cellH) * 0.18;
      const knob = (own: Kit, at: number, up: number) => {
        own.rod("shiny", [at, up, 0], [at, up, 0.02], 0.014, shade(BRASS, 0.8));
        own.ball("shiny", [at, up, 0.026], 0.032, BRASS);
      };
      if (rows > 1) {
        drawer(k, [x + 0.012, y + 0.012, depth], wide, high, depth - 0.05, shade(color, 1.08), (own) => {
          own.box(finish, [-wide / 2 + inset, -high / 2 + inset, -0.01], [wide / 2 - inset, high / 2 - inset, 0.008], shade(color, 0.9));
          for (const at of cellW > 0.5 ? [-0.25, 0.25] : [0]) knob(own, cellW * at, 0.02);
        }, { finish, ajar });
      } else {
        leaf(k, [x + 0.012, y + 0.012, depth], wide, high, col % 2 ? "high" : "low", "cupboard", (own) => {
          own.box(finish, [0, 0, -0.028], [wide, high, 0], shade(color, 1.08));
          own.box(finish, [inset, inset, -0.01], [wide - inset, high - inset, 0.008], shade(color, 0.9));
          knob(own, cellW * (col % 2 ? 0.1 : 0.9) - 0.012, high * 0.55);
        });
      }
    }
  }
}

/** Row of books along x, between two ends. */
export function books(k: Kit, from: number, to: number, y: number, depth: number, room: number) {
  let x = from;
  while (x < to - 0.06) {
    if (Math.random() < 0.08) {
      x += rand(0.04, 0.2);
      continue;
    }
    const thick = rand(0.02, 0.05);
    const height = Math.min(room - 0.03, rand(0.17, 0.29));
    const lean = Math.random() < 0.07 ? rand(0.1, 0.22) : 0;
    const color = shade(pick(BOOKS), rand(0.7, 1.2));
    k.place([x, y, depth], 0, () => k.box("matte", [0, 0, rand(-0.165, -0.155)], [thick, height, rand(-0.02, 0)], color), 0, lean);
    x += thick + 0.003 + lean * height;
  }
}

/** Open shelves. `stock` fills each one. Set `through` to leave out the back. */
export function shelves(
  k: Kit,
  name: string,
  width: number,
  depth: number,
  height: number,
  color: string,
  count: number,
  stock: (y: number, room: number) => void,
  through = false,
) {
  k.solid(name, [-width / 2, 0, 0], [width / 2, height, depth]);
  const w = width / 2;
  for (const x of [-w, w - 0.03]) k.box("wood", [x, 0, 0], [x + 0.03, height, depth], color);
  if (!through) k.box("wood", [-w + 0.002, 0, 0], [w - 0.002, height - 0.002, 0.015], shade(color, 0.6));
  k.box("wood", [-w - 0.02, height - 0.04, -0.005], [w + 0.02, height, depth + 0.02], shade(color, 1.1));
  const gap = (height - 0.1) / count;
  for (let i = 0; i < count; i++) {
    const y = 0.06 + i * gap;
    k.box("wood", [-w + 0.02, y, 0], [w - 0.02, y + 0.025, depth - 0.01], color);
    stock(y + 0.025, gap - 0.025);
  }
}

/** Solid where it looks solid, so things can roll underneath. */
export function table(k: Kit, name: string, width: number, depth: number, height: number, color: string, leg = 0.06, finish: Finish = "wood") {
  const w = width / 2;
  const d = depth / 2;
  k.block(finish, name, [-w, height - 0.05, -d], [w, height, d], color);
  k.box(finish, [-w + 0.05, height - 0.13, -d + 0.05], [w - 0.05, height - 0.05, d - 0.05], shade(color, 0.75));
  for (const x of [-w + 0.02, w - 0.02 - leg]) {
    for (const z of [-d + 0.02, d - 0.02 - leg]) k.block(finish, name, [x, 0, z], [x + leg, height - 0.05, z + leg], shade(color, 0.85));
  }
}

/** Faces +z. Solid unless it's drawn lying down, when the caller has to see to that. */
export function chair(k: Kit, color: string, solid = true) {
  if (solid) {
    k.solid("chair", [-0.21, 0, -0.21], [0.21, 0.47, 0.21]);
    k.solid("chair", [-0.21, 0.47, -0.21], [0.21, 0.95, -0.17]);
  }
  k.box("wood", [-0.21, 0.43, -0.21], [0.21, 0.47, 0.21], color);
  for (const x of [-0.2, 0.16]) {
    k.box("wood", [x, 0, 0.16], [x + 0.04, 0.43, 0.2], shade(color, 0.85));
    k.box("wood", [x, 0, -0.21], [x + 0.04, 0.95, -0.17], shade(color, 0.85));
    k.box("wood", [x + 0.01, 0.18, -0.17], [x + 0.03, 0.21, 0.16], shade(color, 0.75));
  }
  k.box("wood", [-0.2, 0.86, -0.205], [0.2, 0.95, -0.175], color);
  for (const x of [-0.11, -0.015, 0.08]) k.box("wood", [x, 0.47, -0.2], [x + 0.03, 0.87, -0.18], shade(color, 0.9));
}

export function sofa(k: Kit, name: string, width: number, depth: number, color: string, seats: number) {
  const w = width / 2;
  const arm = 0.16;
  k.solid(name, [-w, 0, 0], [w, 0.42, depth]);
  k.solid(name, [-w, 0.42, 0], [w, 0.8, 0.22]);
  for (const x of [-w, w - arm]) k.solid(name, [x, 0.42, 0.22], [x + arm, 0.6, depth]);
  // Inset from the arms and each other, so no two faces share a plane and flicker.
  k.box("cloth", [-w + 0.02, 0.12, 0.02], [w - 0.02, 0.3, depth - 0.02], shade(color, 0.75));
  k.box("cloth", [-w + 0.01, 0.11, 0], [w - 0.01, 0.8, 0.18], shade(color, 0.85));
  k.rod("cloth", [-w, 0.76, 0.1], [w, 0.76, 0.1], 0.2, color);
  for (const x of [-w, w - arm]) {
    k.box("cloth", [x, 0.1, 0.1], [x + arm, 0.56, depth], color);
    k.rod("cloth", [x + arm / 2, 0.55, 0.1], [x + arm / 2, 0.55, depth + 0.004], arm + 0.03, color);
    k.box("wood", [x + 0.03, 0, depth - 0.1], [x + 0.09, 0.1, depth - 0.04], "#1d1510");
  }
  const seat = (width - 2 * arm) / seats;
  for (let i = 0; i < seats; i++) {
    const x = -w + arm + i * seat;
    k.box("cloth", [x + 0.008, 0.28, 0.19], [x + seat - 0.008, 0.42 - rand(0, 0.03), depth + 0.01], shade(color, 1.05));
    k.box("cloth", [x + 0.01, 0.4, 0.14], [x + seat - 0.01, 0.76, 0.27], color);
  }
}

/** Head against z = 0. */
export function bed(k: Kit, width: number, length: number, height: number, blanket: string) {
  const w = width / 2;
  // Solid only down to a gap, so there's an underneath.
  k.solid("bed", [-w, 0.24, 0], [w, height, length]);
  k.solid("bed", [-w, height, 0], [w, 1.15, 0.06]);
  for (const z of [0, length - 0.07]) {
    for (const x of [-w, w - 0.07]) k.block("wood", "bed", [x, 0, z], [x + 0.07, z ? 0.75 : 1.2, z + 0.07], "#33231a");
  }
  k.box("wood", [-w + 0.002, 0.5, 0.015], [w - 0.002, 1.1, 0.05], "#3d2a1e");
  k.box("wood", [-w, 1.08, 0], [w, 1.15, 0.065], "#4a3425");
  k.box("wood", [-w + 0.002, 0.3, length - 0.05], [w - 0.002, 0.68, length - 0.02], "#3d2a1e");
  for (const x of [-w, w - 0.03]) k.box("wood", [x, 0.24, 0.05], [x + 0.03, 0.36, length - 0.05], "#3d2a1e");
  k.box("cloth", [-w + 0.03, 0.28, 0.06], [w - 0.03, height, length - 0.06], "#8f8873");
  // Covers thrown back, showing the sheet and what's on it.
  k.flat("mark", MARK.stain, [0.1, height + 0.004, length * 0.3], 0.7, 0.5);
  const rows = Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 13 }, (_, i): [number, number, number] => {
      const across = i / 12;
      const side = across < 0.1 || across > 0.9;
      const z = length * 0.42 + (r / 8) * (length * 0.55);
      return [-w - 0.02 + across * (width + 0.04), side ? 0.3 + rand(0, 0.04) : height + 0.02 + rand(0, 0.05) + (r === 0 ? 0.06 : 0), z + rand(-0.02, 0.02)];
    }),
  );
  k.surface("cloth", rows.map((row) => row.reverse()), blanket);
  for (const x of [-w / 2, w / 2]) k.ball("cloth", [x, height + 0.05, 0.28], [width * 0.4, 0.15, 0.36], "#9c9580");
}

/** Sheet over an armchair. Nothing says what's under it. */
export function coveredChair(k: Kit, width: number, depth: number, sheet: string) {
  k.solid("armchair", [-width / 2, 0, -depth / 2], [width / 2, 0.8, depth / 2]);
  const [w, d] = [width / 2, depth / 2];
  k.likeness("chair", 0.8, (k) => {
    // Down over the back, across the seat and the arms, and to the floor in front: height, how far forward, how wide.
    const profile = [[0.03, -d - 0.02, 1.04], [0.42, -d, 1], [0.76, -d + 0.03, 0.94], [0.8, -d + 0.1, 0.9], [0.77, -d + 0.2, 0.9], [0.58, -d + 0.25, 0.92], [0.47, -d + 0.32, 0.95], [0.44, 0, 0.98], [0.45, d - 0.12, 1], [0.41, d - 0.02, 1.01], [0.24, d + 0.02, 1.03], [0.03, d + 0.05, 1.06]];
    const across = 25;
    const shift = rand(0, 7);
    const rows = profile.map(([y, z, wide]) =>
      Array.from({ length: across }, (_, i): [number, number, number] => {
        const t = (i / (across - 1)) * 2 - 1;
        const side = Math.abs(t);
        // Up over the arm, and hanging down outside it.
        const arm = y > 0.4 && y < 0.6 && side > 0.5 && side < 0.86 ? 0.13 : 0;
        const hang = side > 0.82 ? ((side - 0.82) / 0.18) * Math.max(0, y - 0.03) : 0;
        const fold = 0.012 * Math.sin(t * 21 + shift) * (y < 0.4 || side > 0.82 ? 1.6 : 0.5);
        return [Math.sign(t) * Math.min(1, side / 0.78) * w * wide + fold, Math.max(0.02, y + arm - hang), z + fold];
      }),
    );
    k.surface("cloth", rows.map((row) => row.reverse()), sheet);
  });
}

/** Something tall under a sheet: a coat stand or a mirror, presumably. */
export function coveredTall(k: Kit, height: number, sheet: string) {
  k.solid("covered", [-0.24, 0, -0.2], [0.24, height, 0.2]);
  k.likeness("covered", height, (k) => k.drape([[height, 0.01, 0.01, 0], [height - 0.02, 0.07, 0.06, 0], [height - 0.14, 0.12, 0.11, 0.004], [height - 0.28, 0.12, 0.1, 0.01], [height - 0.4, 0.21, 0.13, 0.012], [height * 0.5, 0.21, 0.15, 0.02], [0.02, 0.25, 0.21, 0.04]], sheet, 9));
}

export function radiator(k: Kit, width: number) {
  k.solid("radiator", [-width / 2, 0, 0], [width / 2, 0.62, 0.14]);
  for (let x = -width / 2; x < width / 2 - 0.04; x += 0.075) k.box("shiny", [x, 0.08, 0.03], [x + 0.05, 0.62, 0.13], "#77746a");
  k.rod("shiny", [-width / 2, 0.14, 0.08], [width / 2, 0.14, 0.08], 0.05, "#6b685f");
  k.rod("shiny", [width / 2 - 0.02, 0, 0.08], [width / 2 - 0.02, 0.14, 0.08], 0.03, "#5c4a30");
}

/** Hung at `y`, in a frame, sometimes crooked. Pictures can be moved, mirrors can't. */
export function framed(k: Kit, cell: number, x: number, y: number, width: number, height: number, finish: "art" | "mirror" = "art", frame = "#3b2a18") {
  k.place([x, y, 0.005], 0, () => {
    const [w, h, b] = [width / 2, height / 2, 0.045];
    const draw = (k: Kit) => {
      k.box("wood", [-w - b, -h - b, 0], [w + b, -h, 0.035], frame);
      k.box("wood", [-w - b, h, 0], [w + b, h + b, 0.035], frame);
      k.box("wood", [-w - b, -h, 0], [-w, h, 0.035], frame);
      k.box("wood", [w, -h, 0], [w + b, h, 0.035], frame);
      k.box("matte", [-w, -h, 0], [w, h, 0.008], "#0c0a08");
      k.picture(finish, cell, [0, 0, 0.012], width, height);
    };
    if (finish === "art") return k.hang(finish, cell, width, height, draw);
    draw(k);
    k.notePicture(finish, cell, width, height);
  }, 0, Math.random() < 0.3 ? rand(-0.09, 0.09) : rand(-0.015, 0.015));
}

/** Over a picture: its back, with the wire it hangs by. */
export function turnedToWall(k: Kit, { width, height }: { width: number; height: number }) {
  const [w, h] = [width / 2 + 0.045, height / 2 + 0.045];
  k.box("wood", [-w, -h, 0.03], [w, h, 0.042], "#51402c");
  k.box("matte", [-w + 0.04, -h + 0.04, 0.042], [w - 0.04, h - 0.04, 0.044], "#6b5a40");
  k.rod("matte", [-w * 0.7, h * 0.4, 0.048], [0, h * 0.62, 0.05], 0.005, "#26221c");
  k.rod("matte", [0, h * 0.62, 0.05], [w * 0.7, h * 0.4, 0.048], 0.005, "#26221c");
}

/** Over a picture: its face scratched out. */
export function scratchedOut(k: Kit, { width, height }: { width: number; height: number }) {
  k.picture("mark", MARK.scribble, [0, height * 0.04, 0.014], width * 0.9, height * 0.8);
}

/** Coat on a hook: shoulders, and nothing in them. */
export function coat(k: Kit, x: number, top: number, length: number, color: string) {
  k.rod("shiny", [x, top + 0.04, 0], [x, top + 0.04, 0.09], 0.025, BRASS);
  k.place([x, 0, 0.11], rand(-0.1, 0.1), () => k.likeness("coat", top, (k) => {
    const hem = top - length;
    k.drape([[top + 0.02, 0.035, 0.03, 0], [top - 0.02, 0.075, 0.05, 0.002], [top - 0.055, 0.15, 0.06, 0.002], [top - 0.1, 0.188, 0.07, 0.003], [top - 0.2, 0.192, 0.078, 0.006], [top - length * 0.5, 0.165, 0.08, 0.012], [hem + 0.1, 0.2, 0.09, 0.02], [hem, 0.205, 0.092, 0.024]], color, 7);
    // Collar, the edge it's fastened by, and buttons.
    k.place([0, top - 0.03, 0.045], 0, () => k.polygon("cloth", [[-0.07, 0.07], [0.07, 0.07], [0.115, -0.05], [0.02, -0.2], [-0.02, -0.2], [-0.115, -0.05]], shade(color, 1.25)), 0.22);
    k.box("cloth", [-0.006, hem + 0.02, 0.084], [0.006, top - 0.24, 0.098], shade(color, 0.45));
    for (let i = 0; i < 4; i++) k.ball("shiny", [0.032, top - 0.32 - i * 0.12, 0.093], [0.022, 0.022, 0.01], shade(color, 0.5));
    for (const side of [-1, 1]) {
      k.rod("cloth", [side * 0.165, top - 0.1, 0], [side * 0.222, top - 0.4, 0.025], 0.11, shade(color, 0.9), 0.1, 12);
      k.rod("cloth", [side * 0.222, top - 0.39, 0.025], [side * 0.215, top - 0.66, 0.05], 0.102, shade(color, 0.9), 0.086, 12);
      k.box("cloth", [side * 0.12 - 0.05, top - length * 0.58, 0.07], [side * 0.12 + 0.05, top - length * 0.58 + 0.02, 0.1], shade(color, 0.7));
    }
  }));
}

/** Papers strewn about on the floor, over any rug. */
export function litter(k: Kit, x: number, z: number, spread: number, count: number, cells: number[]) {
  for (let i = 0; i < count; i++) {
    k.flat("art", pick(cells), [x + rand(-spread, spread), 0.0145 + i * 0.0012, z + rand(-spread, spread)], 0.2, 0.28, rand(0, 6), "#c9c4b8");
  }
}
