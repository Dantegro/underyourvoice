import { ART_GRID, drawArt, drawBricks, drawConcrete, drawFloorTiles, drawGrain, drawGrass, drawMarks, drawPlanks, drawShingles, drawSiding, drawWear, MARK_GRID, type Draw } from "./textures";
import { drawRugs } from "./rugs";
import { drawBrocade, drawCeiling, drawWall } from "./wallpaper";
import { rollOf } from "./caseNumber";

/** What takes long enough to draw that it's done apart from the game, where nothing but a name can be sent. */
const RECIPES = {
  art: (part: number, of: number, stopped: number): Draw => (c, w, h) => drawArt(c, w, h, part, of, stopped),
  bricks: (): Draw => drawBricks,
  brocade: (): Draw => drawBrocade,
  ceiling: drawCeiling,
  concrete: drawConcrete,
  grain: (): Draw => drawGrain,
  grass: drawGrass,
  marks: (): Draw => drawMarks,
  planks: drawPlanks,
  rugs: (): Draw => drawRugs,
  shingles: (): Draw => drawShingles,
  siding: drawSiding,
  tiles: drawFloorTiles,
  wall: drawWall,
  wear: (): Draw => drawWear,
};
type Recipes = typeof RECIPES;
export type Recipe = { [K in keyof Recipes]: [K, ...Parameters<Recipes[K]>] }[keyof Recipes];

/** To be drawn, or the relief of one that was. */
export type Order = { id: number; seed: number; recipe: Recipe; width: number; height: number } | { id: number; of: number; strength: number; size: number };
export interface Drawn {
  id: number;
  width: number;
  height: number;
  pixels: Uint8ClampedArray<ArrayBuffer>;
  /** For a part of the pictures on the walls: where the cells it drew begin, x then y, one after another in `pixels`. */
  cells?: number[];
}

/** Those it has drawn, for their relief, no bigger than one is ever made: kept until the painters are let go. */
const canvases = new Map<number, OffscreenCanvas>();
const RELIEF_MOST = 512;

export function cook(order: Order): Drawn {
  if ("of" in order) return { id: order.id, width: order.size, height: order.size, pixels: relief(canvases.get(order.of)!, order.strength, order.size) };
  const { id, recipe, seed, width, height } = order;
  const canvas = new OffscreenCanvas(width, height);
  const c = canvas.getContext("2d", { willReadFrequently: true }) as unknown as CanvasRenderingContext2D;
  const usual = Math.random;
  Math.random = rollOf(seed);
  const [name, ...parameters] = recipe;
  try {
    (RECIPES[name] as (...p: unknown[]) => Draw)(...parameters)(c, width, height);
  } finally {
    Math.random = usual;
  }
  // Each part of those is a whole sheet with only a few of its cells drawn. The rest isn't sent, and nothing's kept for a relief.
  if (name === "art") {
    const drawn = { id, width, height, ...ownCells(c, width, height) };
    canvas.width = canvas.height = 1;
    return drawn;
  }
  canvases.set(id, width * height > RELIEF_MOST * RELIEF_MOST ? shrunk(canvas) : canvas);
  const pixels = c.getImageData(0, 0, width, height).data;
  if (name === "marks") fillClear(pixels, width, width / MARK_GRID.columns);
  return { id, width, height, pixels };
}

/** Drawn as a relief of the biggest size will draw it, so that one's the same as from the whole. */
function shrunk(canvas: OffscreenCanvas) {
  const small = new OffscreenCanvas(RELIEF_MOST, RELIEF_MOST);
  small.getContext("2d")!.drawImage(canvas, 0, 0, RELIEF_MOST, RELIEF_MOST);
  return small;
}

/** The cells of the pictures that have anything in them, and where each was. */
function ownCells(c: CanvasRenderingContext2D, width: number, height: number) {
  const [w, h] = [width / ART_GRID.columns, height / ART_GRID.rows];
  const cells: number[] = [];
  const found: Uint8ClampedArray[] = [];
  for (let y = 0; y < height; y += h) {
    for (let x = 0; x < width; x += w) {
      const { data } = c.getImageData(x, y, w, h);
      const words = new Uint32Array(data.buffer);
      let i = 0;
      while (i < words.length && words[i] === 0) i++;
      if (i === words.length) continue;
      cells.push(x, y);
      found.push(data);
    }
  }
  const pixels = new Uint8ClampedArray(found.length * w * h * 4);
  found.forEach((data, i) => pixels.set(data, i * w * h * 4));
  return { cells, pixels };
}

/** Gives what's see-through the colour of what's drawn in its cell, or pale marks would darken from afar, mixed with black. */
function fillClear(pixels: Uint8ClampedArray, width: number, cell: number) {
  const height = pixels.length / 4 / width;
  for (let top = 0; top < height; top += cell) {
    for (let left = 0; left < width; left += cell) {
      const sum = [0, 0, 0, 0];
      const each = (visit: (i: number) => void) => {
        for (let y = top; y < top + cell; y++) for (let x = left; x < left + cell; x++) visit((y * width + x) * 4);
      };
      each((i) => {
        const alpha = pixels[i + 3];
        for (let k = 0; k < 3; k++) sum[k] += pixels[i + k] * alpha;
        sum[3] += alpha;
      });
      if (sum[3] === 0) continue;
      each((i) => {
        if (pixels[i + 3] === 0) for (let k = 0; k < 3; k++) pixels[i + k] = sum[k] / sum[3];
      });
    }
  }
}

/** The slopes its picture suggests, as a normal map: dark is low. */
function relief(source: OffscreenCanvas, strength: number, n: number) {
  const scratch = new OffscreenCanvas(n, n).getContext("2d", { willReadFrequently: true })!;
  scratch.drawImage(source, 0, 0, n, n);
  const { data } = scratch.getImageData(0, 0, n, n);
  const heights = new Float32Array(n * n);
  for (let i = 0; i < heights.length; i++) heights[i] = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.6 + data[i * 4 + 2] * 0.1) / 255;
  for (let y = 0; y < n; y++) {
    const [row, above, below] = [y * n, ((y + n - 1) % n) * n, ((y + 1) % n) * n];
    for (let x = 0; x < n; x++) {
      const dx = (heights[row + ((x + 1) % n)] - heights[row + ((x + n - 1) % n)]) * strength;
      const dy = (heights[below + x] - heights[above + x]) * strength;
      const size = Math.sqrt(dx * dx + dy * dy + 1);
      const i = (row + x) * 4;
      // Babylon's scene is left-handed, and takes both the other way around.
      data[i] = 127.5 + (dx / size) * 127.5;
      data[i + 1] = 127.5 - (dy / size) * 127.5;
      data[i + 2] = 127.5 + 127.5 / size;
      data[i + 3] = 255;
    }
  }
  return data;
}

export const hasDrawn = (id: number) => canvases.has(id);

/** It won't be asked for any more of them. */
export const forgetDrawn = () => canvases.clear();
