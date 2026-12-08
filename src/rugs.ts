import type { Kit } from "./kit";
import { shade } from "./textures";

// Rugs, worked out a knot at a time, as they're made.

type Ctx = CanvasRenderingContext2D;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

/** They're side by side on one sheet. Runners go on for as long as they need to. */
export const RUG_SHEET = { width: 2048, height: 1024 };
const RUG = { red: 0, dark: 1, worn: 2, runner: 3 };
type RugStyle = keyof typeof RUG;
const EACH = RUG_SHEET.width / 4;
/** Knots across one, and down it. */
const ACROSS = 118;
const DOWN = 168;
/** A runner's pattern repeats in this many metres. */
const REPEATS = 1.7;
/** The colour of the threads it's knotted on. */
const THREAD = [112, 98, 74];

type Palette = { field: string; ground: string; accent: string; line: string; pale: string; blue: string };
const PALETTES: Record<RugStyle, Palette> = {
  red: { field: "#542420", ground: "#2e2525", accent: "#664630", line: "#1f1918", pale: "#766650", blue: "#33383f" },
  dark: { field: "#2b2c32", ground: "#3f2827", accent: "#564834", line: "#1a181a", pale: "#69604c", blue: "#394143" },
  worn: { field: "#51433a", ground: "#39342f", accent: "#645440", line: "#25201c", pale: "#746a56", blue: "#3e4443" },
  runner: { field: "#4a2221", ground: "#2a2323", accent: "#5e462e", line: "#1b1616", pale: "#6c5e48", blue: "#2f343a" },
};

/** Which colour a knot is. `u` and `v` are from the middle, -1 to 1. */
function knot(style: RugStyle, i: number, j: number, across: number, down: number): keyof Palette {
  const [edgeX, edgeY] = [Math.min(i, across - 1 - i), style === "runner" ? 99 : Math.min(j, down - 1 - j)];
  const edge = Math.min(edgeX, edgeY);
  const along = edgeX < edgeY ? j : i;
  if (edge < 2) return "line";
  if (edge < 4) return "accent";
  if (edge < 8) return (along + edge) % 6 < 3 ? "field" : "pale";
  if (edge === 8) return "line";
  if (edge < 22) {
    // The main border: a vine, with something like an eye in each turn of it.
    const [t, d] = [along % 24, edge - 15];
    const vine = Math.round(Math.sin((along / 24) * Math.PI * 2) * 4.4);
    if (Math.abs(d - vine) < 1) return "accent";
    const [cx, cy] = [t - 6, d + 2.6];
    const [ox, oy] = [t - 18, d - 2.6];
    const bloom = Math.min(Math.abs(cx) + Math.abs(cy) * 1.3, Math.abs(ox) + Math.abs(oy) * 1.3);
    if (bloom < 1.2) return "line";
    if (bloom < 2.8) return "pale";
    if (bloom < 4.4) return "field";
    return "ground";
  }
  if (edge === 22) return "line";
  if (edge < 26) return (along + edge * 2) % 8 < 4 ? "blue" : "accent";
  if (edge === 26) return "line";

  // The field, the same in every quarter.
  const [w, h] = [across / 2 - 27, style === "runner" ? down / 2 : down / 2 - 27];
  const [x, y] = [Math.abs(i - (across - 1) / 2), Math.abs(j - (down - 1) / 2)];
  const [u, v] = [x / w, y / h];
  const diamond = u + v * 1.05;
  const steps = Math.round(diamond * 14) / 14;
  if (style !== "runner" && u > 0.5 && v > 0.62 && u + v > 1.46 + 0.06 * Math.sin(x * 0.9)) {
    const corner = u + v;
    if (corner < 1.54) return "line";
    return (Math.floor(x / 2) + Math.floor(y / 2)) % 5 === 0 ? "pale" : (x + y) % 9 < 2 ? "accent" : "blue";
  }
  if (steps < 0.12) return "line";
  if (steps < 0.2) return "pale";
  if (steps < 0.3) return x % 4 < 2 ? "ground" : "blue";
  if (steps < 0.36) return "line";
  if (steps < 0.56) return Math.abs(((x * 0.7 + y) % 11) - 5) < 1.2 ? "accent" : (Math.floor(x) + Math.floor(y) * 2) % 13 === 0 ? "pale" : "ground";
  if (steps < 0.62) return (Math.floor(x) + Math.floor(y)) % 4 < 2 ? "pale" : "line";
  // Scattered, with stems between.
  const [gx, gy] = [((x + 7) % 14) - 7, ((y + (Math.floor((x + 7) / 14) % 2) * 9 + 9) % 18) - 9];
  const flower = Math.abs(gx) + Math.abs(gy) * 0.8;
  if (flower < 1) return "line";
  if (flower < 2.6) return "pale";
  if (flower < 3.8) return "blue";
  if (Math.abs(gx) < 0.8 && Math.abs(gy) < 9 && Math.abs(gy) > 4) return "accent";
  if (Math.abs(Math.abs(gx) - Math.abs(gy) * 0.5) < 0.7 && Math.abs(gy) > 3) return "accent";
  return "field";
}

/** How worn it is there, 0..1: by the years, feet along the middle, and moths. */
function wear(across: number, down: number, repeats: boolean) {
  const spots = Array.from({ length: 9 }, () => [rand(0, across), rand(0, down), rand(4, 20), rand(0.3, 0.9)]);
  return (i: number, j: number) => {
    let worn = 0.12 + 0.16 * Math.exp(-(((i - across / 2) / (across * 0.2)) ** 2));
    for (const [x, y, r, strength] of spots) {
      const off = Math.abs(j - y);
      worn = Math.max(worn, strength * (1 - Math.hypot(i - x, repeats ? Math.min(off, down - off) : off) / r));
    }
    return worn;
  };
}

export function drawRugs(c: Ctx, w: number, h: number) {
  c.fillStyle = "#000";
  c.fillRect(0, 0, w, h);
  (Object.keys(RUG) as RugStyle[]).forEach((style) => {
    const colors = PALETTES[style];
    const parts = Object.fromEntries(Object.entries(colors).map(([name, hex]) => [name, [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))])) as Record<keyof Palette, number[]>;
    const worn = wear(ACROSS, DOWN, style === "runner");
    // Three pixels to a knot, with its shadow along the bottom.
    const size = 3;
    const small = new OffscreenCanvas(ACROSS * size, DOWN * size).getContext("2d") as unknown as Ctx;
    const image = small.createImageData(ACROSS * size, DOWN * size);
    for (let j = 0; j < DOWN; j++) {
      // Every dye lot came out a little different.
      const lot = 1 + 0.07 * Math.sin(Math.floor(j / 13) * 12.9);
      for (let i = 0; i < ACROSS; i++) {
        const color = parts[knot(style, i, j, ACROSS, DOWN)];
        const gone = worn(i, j) + rand(-0.1, 0.1);
        const tone = lot * rand(0.86, 1.1);
        const left = Math.max(0, Math.min(1, (gone - 0.42) * 3));
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const at = ((j * size + y) * ACROSS * size + i * size + x) * 4;
            const lit = y === size - 1 ? 0.7 : x === 0 ? 0.88 : 1;
            for (let k = 0; k < 3; k++) {
              // Down to the threads it's knotted on.
              const thread = THREAD[k] * (x === 1 ? 0.95 : 0.62);
              image.data[at + k] = (color[k] * tone * (1 - left) + thread * left) * lit * (1 - 0.2 * Math.min(1, gone));
            }
            image.data[at + 3] = 255;
          }
        }
      }
    }
    small.putImageData(image, 0, 0);
    c.save();
    c.translate(RUG[style] * EACH, 0);
    c.beginPath();
    c.rect(0, 0, EACH, h);
    c.clip();
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(small.canvas, 0, 0, EACH, h);
    for (let i = 0; i < 14; i++) {
      const [x, y, r] = [rand(0, EACH), rand(0, h), rand(20, 130)];
      const dark = `rgba(${pick(["14,8,6", "24,10,8", "10,9,7"])},${rand(0.15, 0.45)})`;
      // A runner repeats, so what goes past one end of it comes in at the other.
      for (const dy of style === "runner" ? [-h, 0, h] : [0]) {
        const g = c.createRadialGradient(x, y + dy, 0, x, y + dy, r);
        g.addColorStop(0, dark);
        g.addColorStop(1, "rgba(12,8,6,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, EACH, h);
      }
    }
    c.restore();
  });
}

/** The top of a rug, what's put down on one rests on. */
export const RUG_TOP = 0.0118;
/** Where every rug lies, in the world. Rugs are only ever laid square to the walls. */
export const RUGS: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
/** How high the floor is here: a rug's thickness over bare boards. */
export const floorAt = (x: number, z: number) => (RUGS.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ) ? RUG_TOP : 0);

/** Lies on the floor between two corners, its ends fringed. Its pattern runs along its longer side. */
export function rug(k: Kit, style: RugStyle, [x1, z1]: [number, number], [x2, z2]: [number, number]) {
  RUGS.push({ minX: x1, maxX: x2, minZ: z1, maxZ: z2 });
  const [mx, mz] = [(x1 + x2) / 2, (z1 + z2) / 2];
  const turned = x2 - x1 > z2 - z1;
  const [w, d] = turned ? [(z2 - z1) / 2, (x2 - x1) / 2] : [(x2 - x1) / 2, (z2 - z1) / 2];
  const { line, pale } = PALETTES[style];
  k.place([mx, 0, mz], turned ? Math.PI / 2 : 0, () => {
    k.box("cloth", [-w, 0, -d], [w, 0.0095, d], line);
    const u = RUG[style] / 4;
    const pieces = style === "runner" ? Math.max(1, Math.round((d * 2) / REPEATS)) : 1;
    for (let i = 0; i < pieces; i++) {
      const from = -d + (d * 2 * i) / pieces;
      k.sheet("rug", [-w, RUG_TOP, from], [w, RUG_TOP, from + (d * 2) / pieces], [u + 0.0012, 0.0012], [u + 0.2488, 0.9988]);
    }
    for (const side of [-1, 1]) {
      for (let x = -w + 0.01; x < w - 0.005; x += 0.028) {
        if (Math.random() < 0.14) continue;
        const reach = rand(0.03, 0.06);
        k.rod("cloth", [x, 0.005, side * d], [x + rand(-0.018, 0.018), 0.003, side * (d + reach)], 0.007, shade(pale, rand(0.7, 1)), 0.003, 4);
      }
    }
  });
}
