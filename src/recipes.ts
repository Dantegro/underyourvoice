import { drawArt, drawBricks, drawConcrete, drawFloorTiles, drawGrain, drawGrass, drawMarks, drawPlanks, drawShingles, drawSiding, drawWear, MARK_GRID, type Draw } from "./textures";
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
}

/** Those it has drawn, for their relief. */
const canvases = new Map<number, OffscreenCanvas>();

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
  canvases.set(id, canvas);
  const pixels = c.getImageData(0, 0, width, height).data;
  if (name === "marks") fillClear(pixels, width, width / MARK_GRID.columns);
  return { id, width, height, pixels };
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
