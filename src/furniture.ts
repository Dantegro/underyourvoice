import type { Finish, Kit, OpenableSpec, Vec } from "./kit";
import { floorAt } from "./rugs";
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

/** Turned, square where it meets what it holds up. */
export function turned(k: Kit, [x, y, z]: Vec, height: number, width: number, color: string, finish: Finish = "wood") {
  const block = Math.min(0.14, height * 0.2);
  const w = width / 2;
  k.box(finish, [x - w, y + height - block, z - w], [x + w, y + height, z + w], color);
  const part = height - block;
  const profile: [number, number][] = [[0, 0.5], [0.02, 0.66], [0.05, 0.7], [0.08, 0.5], [0.12, 0.44], [0.3, 0.66], [0.52, 0.94], [0.66, 0.84], [0.76, 0.5], [0.8, 0.48], [0.82, 0.9], [0.86, 0.96], [0.89, 0.66], [0.93, 0.6], [0.95, 0.86], [1, 0.9]];
  k.lathe(finish, [x, y, z], profile.map(([up, d]) => [up * part, d * width]), color, width > 0.06 ? 14 : 10);
}

/** An outline that's the same on both sides of x = 0, around a point inside it. */
function mirrored(middle: [number, number], half: [number, number][]): [number, number][] {
  const other = half.map(([x, y]): [number, number] => [-x, y]).reverse();
  return [middle, ...half, ...other, half[0]];
}

/** A plate to pull, and what it's pulled by. */
function bail(own: Kit, at: number, up: number) {
  own.box("shiny", [at - 0.045, up - 0.012, 0], [at + 0.045, up + 0.016, 0.003], shade(BRASS, 0.75));
  for (const side of [-1, 1]) own.ball("shiny", [at + side * 0.034, up, 0.008], 0.014, BRASS);
  const points = [-0.034, -0.026, 0, 0.026, 0.034].map((x): Vec => [at + x, up - 0.026 * Math.sqrt(Math.max(0, 1 - (x / 0.034) ** 2)), 0.011]);
  for (let i = 0; i < 4; i++) own.rod("shiny", points[i], points[i + 1], 0.007, BRASS, 0.007, 5);
}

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
  // A hair deeper than the skirting it's pushed up against, or their faces would be drawn in the same place.
  k.box(finish, [x1 + t, y1 + t, z1], [x2 - t, y2 - t, z1 + t + 0.001], inside);
  for (const y of shelves) k.box(finish, [x1 + t, y, z1 + t], [x2 - t, y + 0.016, z2 - 0.04], inside);
}

/** What's on a shelf nobody has cleared. */
export function clutter(k: Kit, from: number, to: number, y: number, z: number, room: number, odds = 0.6) {
  for (let x = from + 0.07; x < to - 0.05; x += rand(0.11, 0.2)) {
    if (Math.random() > odds) continue;
    const high = Math.min(room - 0.03, rand(0.08, 0.2));
    const kind = Math.random();
    if (high < 0.04) continue;
    if (kind < 0.45) {
      const [d, color] = [rand(0.06, 0.09), pick(["#6f7a6a", "#7d6f52", "#8d897a", "#4d3a33"])];
      const at: Vec = [x, y, z + rand(-0.04, 0.04)];
      k.lathe("shiny", at, [[0, d * 0.86], [0.008, d], [high * 0.62, d], [high * 0.74, d * 0.72], [high * 0.8, d * 0.66], [high * 0.81, d * 0.8], [high * 0.97, d * 0.8], [high, d * 0.7], [high, 0.002]], color, 12);
      // Whatever it said on it.
      if (Math.random() < 0.5) k.box("matte", [x - d * 0.3, y + high * 0.2, at[2] + d * 0.46], [x + d * 0.3, y + high * 0.5, at[2] + d * 0.51], "#8f8468");
    }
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
  k.box(finish, [-w + 0.03, 0.03, 0], [w - 0.03, 0.07, depth - 0.05], shade(color, 0.6));
  if (finish === "wood") {
    for (const x of [-w + 0.05, w - 0.05]) for (const z of [0.05, depth - 0.06]) k.lathe("wood", [x, 0, z], [[0, 0.05], [0.012, 0.075], [0.035, 0.085], [0.055, 0.07], [0.07, 0.05]], shade(color, 0.8), 12);
    k.box(finish, [-w - 0.005, 0.07, 0], [w + 0.005, 0.088, depth - 0.008], shade(color, 0.85));
    k.box(finish, [-w - 0.006, height - 0.045, 0], [w + 0.006, height - 0.03, depth], shade(color, 0.8));
    for (const x of [-w, w]) k.rod("wood", [x * 0.985, 0.09, depth - 0.014], [x * 0.985, height - 0.045, depth - 0.014], 0.026, shade(color, 0.92), 0.026, 10);
  }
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
          for (const at of cellW > 0.5 ? [-0.25, 0.25] : [0]) if (finish === "wood" && width > 0.6) bail(own, cellW * at, 0.02); else knob(own, cellW * at, 0.02);
          if (finish === "shiny") own.box("matte", [-0.05, high * 0.16, 0.008], [0.05, high * 0.32, 0.011], "#8d846a");
        }, { finish, ajar });
      } else {
        leaf(k, [x + 0.012, y + 0.012, depth], wide, high, col % 2 ? "high" : "low", "cupboard", (own) => {
          own.box(finish, [0, 0, -0.028], [wide, high, 0], shade(color, 1.08));
          own.box(finish, [inset, inset, -0.01], [wide - inset, high - inset, 0.008], shade(color, 0.9));
          // A panel, raised in the middle, and its moulding.
          own.box(finish, [inset * 1.5, inset * 1.5, 0], [wide - inset * 1.5, high - inset * 1.5, 0.014], shade(color, 1.02));
          for (const [a, b] of [[[inset, inset], [wide - inset, inset]], [[inset, high - inset], [wide - inset, high - inset]], [[inset, inset], [inset, high - inset]], [[wide - inset, inset], [wide - inset, high - inset]]]) own.rod(finish, [a[0], a[1], 0.006], [b[0], b[1], 0.006], 0.011, shade(color, 1.12), 0.011, 6);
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
    // Against what's before it, its foot further along. At the end there's no room to.
    const lean = Math.random() < 0.07 && x + 0.12 < to ? rand(0.1, 0.22) : 0;
    const color = shade(pick(BOOKS), rand(0.7, 1.2));
    const front = rand(-0.02, 0);
    const bands = Math.random() < 0.45 ? pick([[0.14, 0.8], [0.1, 0.16, 0.84], [0.2, 0.5, 0.8]]) : [];
    k.place([x + Math.sin(lean) * height, y, depth], 0, () => {
      const back = rand(-0.165, -0.155);
      k.box("matte", [0, 0, back], [thick, height, front], color);
      // The pages show between the boards at the top, paler and browned: what makes a row of them read as books.
      k.box("matte", [0.003, height - 0.003, back + 0.004], [thick - 0.003, height + 0.0015, front - 0.006], shade("#9c8f72", rand(0.8, 1.05)));
      for (const at of bands) k.box("shiny", [0.001, height * at, front - 0.004], [thick - 0.001, height * at + 0.005, front + 0.001], "#7d6531");
      // A paper label on some, gone the colour of tea.
      if (bands.length === 0 && thick > 0.028 && Math.random() < 0.35) k.box("matte", [0.003, height * 0.7, front - 0.003], [thick - 0.003, height * 0.8, front + 0.0012], shade("#a8997a", rand(0.75, 1)));
    }, 0, lean);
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
  // Short of the top, which is laid over them.
  for (const x of [-w, w - 0.03]) k.box("wood", [x, 0, 0], [x + 0.03, height - 0.003, depth], color);
  // Deeper than anything on the wall behind it, the dado rail too (0.028), or it shows through.
  if (!through) k.box("wood", [-w + 0.002, 0, 0], [w - 0.002, height - 0.002, 0.03], shade(color, 0.6));
  k.box("wood", [-w - 0.03, height - 0.02, -0.005], [w + 0.03, height, depth + 0.03], shade(color, 1.1));
  k.box("wood", [-w - 0.018, height - 0.04, -0.004], [w + 0.018, height - 0.02, depth + 0.018], shade(color, 0.95));
  k.box("wood", [-w - 0.006, height - 0.075, -0.003], [w + 0.006, height - 0.04, depth + 0.006], shade(color, 0.85));
  for (const x of [-w + 0.015, w - 0.015]) k.rod("wood", [x, 0.06, depth - 0.004], [x, height - 0.08, depth - 0.004], 0.026, shade(color, 1.08), 0.026, 8);
  k.box("wood", [-w - 0.008, 0, -0.002], [w + 0.008, 0.05, depth + 0.008], shade(color, 0.8));
  const gap = (height - 0.1) / count;
  for (let i = 0; i < count; i++) {
    const y = 0.06 + i * gap;
    k.box("wood", [-w + 0.03, y, 0], [w - 0.03, y + 0.025, depth - 0.01], color);
    stock(y + 0.025, gap - 0.025);
  }
}

/** Solid where it looks solid, so things can roll underneath. */
export function table(k: Kit, name: string, width: number, depth: number, height: number, color: string, leg = 0.06, finish: Finish = "wood") {
  const w = width / 2;
  const d = depth / 2;
  k.solid(name, [-w, height - 0.05, -d], [w, height, d]);
  k.box(finish, [-w, height - 0.028, -d], [w, height, d], color);
  k.box(finish, [-w + 0.012, height - 0.042, -d + 0.012], [w - 0.012, height - 0.026, d - 0.012], shade(color, 0.8));
  k.box(finish, [-w + 0.05, height - 0.13, -d + 0.05], [w - 0.05, height - 0.04, d - 0.05], shade(color, 0.75));
  // A bead along the bottom of it.
  for (const side of [-1, 1]) {
    k.rod(finish, [-w + 0.05, height - 0.128, side * (d - 0.05)], [w - 0.05, height - 0.128, side * (d - 0.05)], 0.014, shade(color, 0.9), 0.014, 6);
    k.rod(finish, [side * (w - 0.05), height - 0.128, -d + 0.05], [side * (w - 0.05), height - 0.128, d - 0.05], 0.014, shade(color, 0.9), 0.014, 6);
  }
  for (const x of [-w + 0.02, w - 0.02 - leg]) {
    for (const z of [-d + 0.02, d - 0.02 - leg]) {
      k.solid(name, [x, 0, z], [x + leg, height - 0.05, z + leg]);
      turned(k, [x + leg / 2, 0, z + leg / 2], height - 0.04, leg * 1.15, shade(color, 0.85), finish);
    }
  }
}

/** Faces +z. Solid unless it's drawn lying down, when the caller has to see to that. */
export function chair(k: Kit, color: string, solid = true) {
  if (solid) {
    k.solid("chair", [-0.21, 0, -0.21], [0.21, 0.482, 0.21]);
    // In pieces, since solids are square to the house: the box around all of a turned one would take up the seat.
    for (let i = 0; i < 4; i++) k.solid("chair", [-0.21 + i * 0.105, 0.482, -0.21], [-0.105 + i * 0.105, 0.95, -0.17]);
  }
  k.box("wood", [-0.21, 0.43, -0.21], [0.21, 0.45, 0.21], color);
  k.box("wood", [-0.185, 0.395, -0.185], [0.185, 0.435, 0.185], shade(color, 0.8));
  k.model("seat pad", { cloth: "#3a2422" });
  for (const x of [-0.18, 0.18]) {
    turned(k, [x, 0, 0.18], 0.43, 0.048, shade(color, 0.88));
    k.box("wood", [x - 0.019, 0, -0.207], [x + 0.019, 0.5, -0.171], shade(color, 0.85));
    // Posts, and a knob on top of each.
    k.lathe("wood", [x, 0.5, -0.189], [[0, 0.034], [0.015, 0.042], [0.03, 0.03], [0.12, 0.034], [0.2, 0.038], [0.28, 0.03], [0.34, 0.036], [0.4, 0.034], [0.42, 0.024], [0.43, 0.026], [0.445, 0.04], [0.462, 0.034], [0.475, 0.012], [0.485, 0.002]], color, 10);
    k.rod("wood", [x, 0.2, -0.17], [x, 0.17, 0.17], 0.026, shade(color, 0.75), 0.026, 8);
    k.rod("wood", [x * 0.5, 0.48, -0.189], [x * 0.5, 0.86, -0.189], 0.014, shade(color, 0.9), 0.014, 8);
  }
  k.rod("wood", [-0.17, 0.185, 0], [0.17, 0.185, 0], 0.024, shade(color, 0.75), 0.024, 8);
  k.ball("wood", [0, 0.185, 0], [0.07, 0.04, 0.04], shade(color, 0.8));
  k.rod("wood", [-0.16, 0.29, 0.18], [0.16, 0.29, 0.18], 0.022, shade(color, 0.8), 0.022, 8);
  k.ball("wood", [0, 0.29, 0.18], [0.1, 0.036, 0.036], shade(color, 0.9));
  // The crest rail with its shell, and the vase-shaped splat under it: made ahead (`src/models/carving.ts`).
  k.model("chair back", { wood: color });
}

/** The stuffing is a model (`src/models/upholstery.ts`), made at the sizes these are called with: change both together. */
export function sofa(k: Kit, name: "sofa" | "armchair", width: number, depth: number, color: string, seats: number) {
  const w = width / 2;
  const arm = 0.16;
  k.solid(name, [-w, 0, 0], [w, 0.42, depth]);
  // The back in slices, so that turned at an angle its box doesn't reach out over the seat.
  const slices = Math.ceil(width / 0.2);
  for (let i = 0; i < slices; i++) k.solid(name, [-w + (width * i) / slices, 0.42, 0], [-w + (width * (i + 1)) / slices, 0.8, 0.22]);
  // Up to the top of the roll along each arm, or what's put on one sinks into it.
  for (const x of [-w, w - arm]) k.solid(name, [x, 0.42, 0.22], [x + arm, 0.64, depth]);
  k.model(name, { cloth: color });
  for (const x of [-w, w - arm]) {
    k.lathe("wood", [x + arm / 2, 0, depth - 0.07], [[0, 0.035], [0.02, 0.05], [0.05, 0.085], [0.08, 0.06], [0.1, 0.07]], "#1d1510", 12);
    // Carved, where a hand would lie.
    k.rod("wood", [x + arm / 2, 0.55, depth + 0.002], [x + arm / 2, 0.55, depth + 0.016], arm - 0.02, "#2c1d14", arm - 0.05, 18);
    k.ball("wood", [x + arm / 2, 0.55, depth + 0.016], [0.06, 0.06, 0.02], "#3a281b");
    k.box("wood", [x + arm / 2 - 0.02, 0.12, depth - 0.002], [x + arm / 2 + 0.02, 0.5, depth + 0.01], "#2c1d14");
  }
  // A rail along the front, and one along the top, higher in the middle.
  k.box("wood", [-w + arm * 0.6, 0.1, depth - 0.03], [w - arm * 0.6, 0.15, depth - 0.008], "#2c1d14");
  const rise = (t: number) => 0.845 + (width > 1 ? 0.07 : 0.03) * Math.sin(t * Math.PI) ** 2;
  for (let i = 0; i < 12; i++) k.rod("wood", [-w + (width * i) / 12, rise(i / 12), 0.1], [-w + (width * (i + 1)) / 12, rise((i + 1) / 12), 0.1], 0.04, "#2c1d14", 0.04, 8);
  k.place([0, rise(0.5) + 0.01, 0.1], 0, () => {
    k.ball("wood", [0, 0.012, 0.012], [0.09, 0.07, 0.04], "#3a281b");
    for (const side of [-1, 1]) for (const [x, y] of [[0.06, 0], [0.1, -0.012]]) k.ball("wood", [side * x, y, 0.01], [0.07, 0.034, 0.03], "#33231a");
  });
}

/**
 * Head against z = 0. What's on it is a model (`src/models/bedding.ts`), made at the size this is called with: change both
 * together. Not `isMade`, it's without them, for whatever the caller puts on it (the end room's, stripped).
 */
export function bed(k: Kit, width: number, length: number, height: number, isMade = true) {
  const w = width / 2;
  // Solid only down to a gap, so there's an underneath.
  k.solid("bed", [-w, 0.24, 0], [w, height, length]);
  k.solid("bed", [-w, height, 0], [w, 1.15, 0.06]);
  // The blanket and the pillows, or what lands on them sinks in.
  // In from the sides, where the covers hang down, and each pillow inside its pinched edges, lower than its middle.
  k.solid("bed", [-w + 0.12, height, length * 0.42], [w - 0.12, height + 0.04, length - 0.06]);
  for (const side of [-1, 1]) k.solid("bed", [(side * w) / 2 - width * 0.12, height, 0.17], [(side * w) / 2 + width * 0.12, height + 0.08, 0.39]);
  for (const z of [0, length - 0.07]) {
    for (const x of [-w, w - 0.07]) {
      const top = z ? 0.75 : 1.2;
      k.solid("bed", [x, 0, z], [x + 0.07, top, z + 0.07]);
      k.box("wood", [x, 0.22, z], [x + 0.07, 0.4, z + 0.07], "#33231a");
      k.lathe("wood", [x + 0.035, 0, z + 0.035], [[0, 0.05], [0.03, 0.07], [0.1, 0.05], [0.22, 0.066]], "#2c1d14", 12);
      const up = top - 0.4;
      k.lathe("wood", [x + 0.035, 0.4, z + 0.035], [[0, 0.06], [0.03, 0.078], [0.05, 0.05], [up * 0.4, 0.07], [up * 0.66, 0.046], [up * 0.72, 0.074], [up * 0.78, 0.05], [up, 0.066], [up + 0.015, 0.084], [up + 0.03, 0.04], [up + 0.06, 0.07], [up + 0.095, 0.064], [up + 0.12, 0.02], [up + 0.14, 0.002]], "#33231a", 14);
    }
  }
  // Carved, over where they'd lie.
  k.place([0, 0, 0.03], 0, () => k.polygon("wood", mirrored([0, 1.16], [[w - 0.05, 1.14], [w * 0.72, 1.17], [w * 0.5, 1.2], [w * 0.36, 1.28], [w * 0.16, 1.31], [0.04, 1.36]]), "#3d2a1e"));
  k.ball("wood", [0, 1.25, 0.04], [0.2, 0.1, 0.04], "#4a3425");
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) k.ball("wood", [side * (0.13 + i * 0.075), 1.24 - i * 0.016, 0.04], [0.1, 0.05 - i * 0.006, 0.03], "#453022");
  for (const x of [-0.5, 0, 0.5]) k.box("wood", [x * w - w * 0.2, 0.6, 0.045], [x * w + w * 0.2, 1.0, 0.06], "#4a3425");
  k.box("wood", [-w + 0.002, 0.5, 0.015], [w - 0.002, 1.1, 0.05], "#3d2a1e");
  k.box("wood", [-w, 1.08, 0], [w, 1.15, 0.065], "#4a3425");
  k.box("wood", [-w + 0.002, 0.3, length - 0.05], [w - 0.002, 0.68, length - 0.02], "#3d2a1e");
  for (const x of [-w + 0.003, w - 0.033]) k.box("wood", [x, 0.24, 0.05], [x + 0.03, 0.36, length - 0.054], "#3d2a1e");
  // Drawn for whether it's made or not, so what's built after comes out the same either way.
  const isMirrored = Math.random() < 0.5;
  if (!isMade) return;
  k.flat("mark", MARK.stain, [0.1, height + 0.004, length * 0.27], 0.7, 0.5);
  // Covers thrown back, showing the sheet and what's on it, and a pillow that still has the hollow of a head in it.
  k.model("bedding", { cloth: "#ffffff" }, isMirrored);
}

/** Sheet over an armchair. Nothing says what's under it. */
export function coveredChair(k: Kit, width: number, depth: number, sheet: string) {
  const [w, d] = [width / 2, depth / 2];
  // Solid as the sheet lies: one box to the top of the back left a seat in the air, and what was put on it floated there.
  k.solid("armchair", [-w, 0, -d], [w, 0.45, d]);
  k.solid("armchair", [-w, 0.45, -d], [w, 0.8, -d + 0.24]);
  for (const x of [-w, w - 0.15]) k.solid("armchair", [x, 0.45, -d + 0.24], [x + 0.15, 0.58, d]);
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

/**
 * Something tall under a sheet: a standing mirror, presumably, its frame squaring the top. Narrowed over the top to a head and
 * shoulders, it was the cartoon ghost in a sheet, in every place, more often than the real one was seen.
 */
export function coveredTall(k: Kit, height: number, sheet: string) {
  k.solid("covered", [-0.27, 0, -0.2], [0.27, height - 0.02, 0.2]);
  k.likeness("covered", height, (k) => k.drape([[height, 0.2, 0.05, 0], [height - 0.03, 0.25, 0.08, 0], [height - 0.12, 0.26, 0.1, 0.004], [height * 0.6, 0.25, 0.12, 0.01], [height * 0.3, 0.26, 0.16, 0.02], [0.02, 0.28, 0.21, 0.04]], sheet, 9));
}

export function radiator(k: Kit, width: number) {
  k.solid("radiator", [-width / 2, 0, 0], [width / 2, 0.62, 0.14]);
  for (let x = -width / 2; x < width / 2 - 0.04; x += 0.075) k.box("shiny", [x, 0.08, 0.03], [x + 0.05, 0.62, 0.13], "#77746a");
  k.rod("shiny", [-width / 2, 0.14, 0.08], [width / 2, 0.14, 0.08], 0.05, "#6b685f");
  k.rod("shiny", [width / 2 - 0.02, 0, 0.08], [width / 2 - 0.02, 0.14, 0.08], 0.03, "#5c4a30");
}

/** How wide a frame is, and how far it stands out. */
const FRAME = 0.06;
const FRAME_DEPTH = 0.042;

/** Hung at `y`, in a frame, sometimes crooked. Pictures can be moved, mirrors can't. */
export function framed(k: Kit, cell: number, x: number, y: number, width: number, height: number, finish: "art" | "mirror" = "art", frame = "#3b2a18") {
  k.place([x, y, 0.005], 0, () => {
    const [w, h, b] = [width / 2, height / 2, Math.min(FRAME, 0.14 * Math.min(width, height) + 0.016)];
    const isGilt = frame === "#4a3a1d";
    const [body, bead, slip] = isGilt ? ["#5d4a24", "#86692f", "#927436"] : [frame, shade(frame, 1.25), "#6a5429"];
    const draw = (k: Kit) => {
      // A moulding: the back of it, a hollow, a bead that catches the light, and a slip of gilt against the picture.
      // Each starts a little further off the wall than the last: where they overlap, backs drawn in the same place flicker.
      const around = (from: number, to: number, back: number, depth: number, finish: Finish, color: string) => {
        k.box(finish, [-w - to, -h - to, back], [w + to, -h - from, depth], color);
        k.box(finish, [-w - to, h + from, back], [w + to, h + to, depth], color);
        k.box(finish, [-w - to, -h - from, back], [-w - from, h + from, depth], color);
        k.box(finish, [w + from, -h - from, back], [w + to, h + from, depth], color);
      };
      around(b * 0.72, b, 0, 0.03, isGilt ? "shiny" : "wood", body);
      around(b * 0.2, b * 0.74, 0.001, 0.017, "wood", shade(body, 0.78));
      around(-0.006, b * 0.24, 0.002, 0.024, "shiny", slip);
      const at = b * 0.86;
      for (const side of [-1, 1]) {
        k.rod(isGilt ? "shiny" : "wood", [-w - at, side * (h + at), 0.03], [w + at, side * (h + at), 0.03], b * 0.36, bead, b * 0.36, 8);
        k.rod(isGilt ? "shiny" : "wood", [side * (w + at), -h - at, 0.03], [side * (w + at), h + at, 0.03], b * 0.36, bead, b * 0.36, 8);
      }
      // Carved at the corners, where it's gilded, and at the middle of each side.
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const [cx, cy] = [sx * (w + b * 0.5), sy * (h + b * 0.5)];
          k.ball(isGilt ? "shiny" : "wood", [cx, cy, 0.03], [b * 0.8, b * 0.8, 0.022], bead);
          if (!isGilt) continue;
          for (const [dx, dy, rx, ry] of [[0.7, 0, 1.3, 0.6], [0, 0.7, 0.6, 1.3], [1.5, 0, 0.9, 0.42], [0, 1.5, 0.42, 0.9]]) k.ball("shiny", [cx - sx * dx * b, cy - sy * dy * b, 0.028], [b * rx, b * ry, 0.022], slip);
        }
      }
      k.box("matte", [-w, -h, 0.003], [w, h, 0.008], "#0c0a08");
      k.picture(finish, cell, [0, 0, 0.012], width, height);
      if (finish !== "mirror" || !isGilt) return;
      // A crest, as they had on the good ones.
      k.place([0, h + b, 0.014], 0, () => {
        k.polygon("wood", mirrored([0, 0.03], [[w * 0.7, -0.01], [w * 0.6, 0.03], [w * 0.36, 0.035], [w * 0.28, 0.075], [w * 0.1, 0.09], [0.02, 0.13]]), body);
        k.ball("shiny", [0, 0.06, 0.012], [0.1, 0.1, 0.03], bead);
        for (let i = -3; i <= 3; i++) k.ball("shiny", [Math.sin(i * 0.42) * 0.055, 0.06 + Math.cos(i * 0.42) * 0.055, 0.02], [0.024, 0.05, 0.02], slip);
        for (const side of [-1, 1]) for (let i = 0; i < 4; i++) k.ball("shiny", [side * (0.1 + i * w * 0.13), 0.034 - i * 0.004, 0.012], [0.08, 0.04 - i * 0.005, 0.024], bead);
      });
    };
    if (finish === "art") return k.hang(finish, cell, width, height, draw);
    draw(k);
    k.notePicture(finish, cell, width, height, finish === "mirror" && isGilt ? b + 0.14 : undefined);
  }, 0, Math.random() < 0.3 ? rand(-0.09, 0.09) : rand(-0.015, 0.015));
}

/** Over a picture: its back, with the wire it hangs by. */
export function turnedToWall(k: Kit, { width, height }: { width: number; height: number }) {
  const [w, h] = [width / 2 + FRAME, height / 2 + FRAME];
  const back = FRAME_DEPTH;
  k.box("wood", [-w, -h, 0.03], [w, h, back + 0.002], "#51402c");
  k.box("matte", [-w + 0.04, -h + 0.04, back + 0.002], [w - 0.04, h - 0.04, back + 0.004], "#6b5a40");
  k.rod("matte", [-w * 0.7, h * 0.4, back + 0.008], [0, h * 0.62, back + 0.01], 0.005, "#26221c");
  k.rod("matte", [0, h * 0.62, back + 0.01], [w * 0.7, h * 0.4, back + 0.008], 0.005, "#26221c");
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
    k.place([0, top - 0.03, 0.045], 0, () => k.polygon("cloth", [[-0.115, -0.05], [-0.02, -0.2], [0.02, -0.2], [0.115, -0.05], [0.07, 0.07], [-0.07, 0.07]], shade(color, 1.25)), 0.22);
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
    // On the rug where there is one, and on the boards off it, not hovering at the rug's height.
    const [px, pz] = [x + rand(-spread, spread), z + rand(-spread, spread)];
    k.flat("art", pick(cells), [px, floorAt(px, pz) + 0.0015 + i * 0.0012, pz], 0.2, 0.28, rand(0, 6), "#c9c4b8");
  }
}

/**
 * A door that's only drawn, on the face of a wall that has none through it: its frame, its leaf in panels, the knob. Origin at
 * the foot of the wall's face in the middle of it, facing local +z. `fast` is how it's kept shut from this side: boards
 * nailed across it, or a bolt and a chain. A real one would be a way out of the place, which there never is: the way in shuts
 * behind them. Drawn on both faces of the wall, it's the back door the place would have.
 */
export function drawnDoor(k: Kit, width: number, color: string, frame: string, fast: "boards" | "bolts" | "none" = "none", glazed = false, knob: 1 | -1 = 1) {
  const w = width / 2;
  const high = 2.05;
  for (const x of [-w - 0.07, w]) k.box("wood", [x, 0, 0], [x + 0.07, high + 0.07, 0.03], frame);
  k.box("wood", [-w, high, 0], [w, high + 0.07, 0.03], frame);
  k.box("wood", [-w, 0, 0.003], [w, high, 0.04], color);
  // Four panels sunk into it, or the top two glass, painted over from inside.
  for (const [y1, y2] of [[0.12, 0.9], [1.05, 1.92]]) {
    for (const s of [-1, 1]) {
      const [x1, x2] = s < 0 ? [-w + 0.09, -0.04] : [0.04, w - 0.09];
      if (glazed && y1 > 1) k.box("shiny", [x1, y1, 0.04], [x2, y2, 0.044], "#1b1e1d");
      else k.box("wood", [x1, y1, 0.04], [x2, y2, 0.05], shade(color, 0.86));
    }
  }
  k.picture("mark", MARK.scratches, [0, 1.0, 0.0505], width - 0.1, 1.2, rand(-0.2, 0.2));
  // `knob` is which side it's on, so that the two faces of one door agree.
  k.box("shiny", [knob * (w - 0.11), 0.95, 0.04], [knob * (w - 0.06), 1.1, 0.052], "#3a3226");
  k.ball("shiny", [knob * (w - 0.085), 1.0, 0.075], [0.06, 0.06, 0.05], BRASS);
  if (fast === "boards") {
    // Across it and the frame both, at odd angles, as whoever did it got them.
    for (const [y, tilt] of [[0.45, rand(-0.25, -0.1)], [1.15, rand(0.08, 0.22)], [1.75, rand(-0.18, 0.05)]]) {
      k.place([rand(-0.04, 0.04), y, 0.075], 0, () => {
        k.box("wood", [-w - 0.12, -0.075, 0], [w + 0.12, 0.075, 0.025], shade("#5c5040", rand(0.75, 1.1)));
        for (const x of [-w - 0.06, w + 0.04]) for (const dy of [-0.035, 0.035]) k.ball("shiny", [x, dy, 0.026], [0.012, 0.012, 0.006], "#2a2622");
      }, 0, tilt);
    }
  } else if (fast === "bolts") {
    const x = (a: number, b: number): [number, number] => (knob > 0 ? [a, b] : [-b, -a]);
    const [b1, b2] = x(w - 0.16, w - 0.02);
    const [s1, s2] = x(w + 0.005, w + 0.05);
    const [f1, f2] = x(-w + 0.05, -w + 0.09);
    k.box("shiny", [b1, 1.6, 0.05], [b2, 1.64, 0.062], "#4a4a46");
    k.box("shiny", [s1, 1.585, 0.03], [s2, 1.655, 0.06], "#4a4a46");
    k.box("shiny", [f1, 0.2, 0.05], [f2, 0.4, 0.062], "#4a4a46");
    for (let i = 0; i < 6; i++) k.ball("shiny", [knob * (w + 0.03 - i * 0.025), 1.45 - Math.sin((i / 5) * Math.PI) * 0.06, 0.07], [0.022, 0.014, 0.008], "#5a5a54");
  }
}
