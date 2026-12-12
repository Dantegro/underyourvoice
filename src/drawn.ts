import { DynamicTexture, Scene, Texture, type StandardMaterial } from "./babylon";
import { rollFreely, rollFromCase, seedOf } from "./caseNumber";
import { CELL } from "./paintings";
import { cook, forgetDrawn, hasDrawn, type Drawn, type Order, type Recipe } from "./recipes";
import { stoppedAt } from "./statement";
import { ART_GRID, type Draw } from "./textures";

type Ctx = CanvasRenderingContext2D;

const BUMP_SIZE = 512;
const SMALL_BUMP = 256;
/** In how many pieces the pictures on the walls are drawn, being most of the work. */
const ART_PARTS = 6;
const MOST_PAINTERS = 6;

/** One texture's worth of drawing, done while the house is built and its shaders are worked out. */
interface Job {
  texture: Texture;
  isDone: boolean;
  /** Puts it on the graphics card, or draws it, if it's drawn here. False when it hasn't come back yet. */
  finish(): boolean;
  /** Starts over, for a graphics card that has lost it. */
  again(): void;
}
const jobs: Job[] = [];
let isWaiting = true;
/** How many jobs there are of each name, so that each is the same whatever was drawn before it. */
const named = new Map<string, number>();
function partOf(name: string) {
  const before = named.get(name) ?? 0;
  named.set(name, before + 1);
  return 1000 + 7 * before + [...name].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 99991, 0);
}

// ---- Those that do the drawing ----

let painters: Worker[] | null = null;
let lastId = 0;
/** What they've been asked for, until it's back. */
const orders = new Map<number, Order>();
const back = new Map<number, Drawn>();
const madeBy = new Map<number, number>();

function hire() {
  if (painters) return;
  painters = [];
  try {
    const count = Math.max(1, Math.min(MOST_PAINTERS, (navigator.hardwareConcurrency || 4) - 2));
    for (let i = 0; i < count; i++) {
      const painter = new Worker(new URL("./painter.ts", import.meta.url), { type: "module" });
      painter.onmessage = ({ data }: MessageEvent<Drawn>) => void back.set(data.id, data);
      painter.onerror = fire;
      painters.push(painter);
    }
  } catch {
    fire();
  }
}

/** They can't be had here. It's all drawn on this thread, then. */
function fire() {
  for (const painter of painters ?? []) painter.terminate();
  painters = [];
}

function send(order: Order) {
  hire();
  orders.set(order.id, order);
  // Whoever drew something has it still, for its relief.
  const by = "of" in order ? madeBy.get(order.of)! : order.id % Math.max(1, painters!.length);
  madeBy.set(order.id, by);
  painters![by]?.postMessage(order);
}

function collect(id: number) {
  let drawn = back.get(id);
  if (!drawn && painters!.length === 0) {
    const order = orders.get(id)!;
    // Its relief may be wanted of something that was lost with them.
    if ("of" in order && !hasDrawn(order.of)) cook(orders.get(order.of)!);
    drawn = cook(order);
  }
  if (!drawn) return null;
  back.delete(id);
  return drawn;
}

// ---- Textures ----

/** Nothing on it yet, though it counts as ready, or whatever it's on wouldn't get its shader until it was. */
function blank(scene: Scene, name: string, width: number, height: number) {
  const texture = new Texture(null, scene);
  texture.name = name;
  texture._texture = scene.getEngine().createDynamicTexture(width, height, true, Texture.TRILINEAR_SAMPLINGMODE);
  texture._texture.isReady = true;
  return texture;
}

/** The average colour of what's painted, 0..1, from every 61st pixel that shows. Not of pictures in pieces, or reliefs. */
const averages = new Map<Texture, [number, number, number]>();
export const averageOf = (texture: unknown) => averages.get(texture as Texture);

function upload(texture: Texture, image: ImageData, isAveraged = false) {
  const internal = texture.getInternalTexture();
  if (!internal) return;
  const { data } = image;
  const sum = [0, 0, 0];
  let count = 0;
  if (isAveraged)
    for (let i = 0; i < data.length; i += 61 * 4) {
      // What's cut out isn't seen, whatever colour it was left.
      if (data[i + 3] === 0) continue;
      for (let c = 0; c < 3; c++) sum[c] += data[i + c];
      count++;
    }
  if (count > 0) averages.set(texture, [sum[0] / count / 255, sum[1] / count / 255, sum[2] / count / 255]);
  texture.getScene()!.getEngine().updateDynamicTexture(internal, image, true);
  // It would be kept for a graphics card that loses it. It can be drawn again.
  internal._dynamicTextureSource = null;
}

/** How a texture repeats, and is seen from the side. */
function settle(texture: Texture, alpha: boolean) {
  texture.hasAlpha = alpha;
  texture.wrapU = texture.wrapV = alpha ? Texture.CLAMP_ADDRESSMODE : Texture.WRAP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 8;
}

/** Drawn by somebody else, meanwhile. */
export function paintTexture(scene: Scene, name: string, width: number, height: number, recipe: Recipe, alpha = false) {
  const texture = blank(scene, name, width, height);
  settle(texture, alpha);
  const id = ++lastId;
  const order: Order = { id, seed: seedOf(partOf(name)), recipe, width, height };
  idOf.set(texture, id);
  jobs.push({
    texture,
    isDone: false,
    finish: () => {
      const drawn = collect(id);
      if (drawn) upload(texture, new ImageData(drawn.pixels, drawn.width, drawn.height), true);
      return drawn !== null;
    },
    again: () => send(order),
  });
  send(order);
  return texture;
}
const idOf = new Map<Texture, number>();

/** What hangs on the walls, in pieces, put together here. */
export function paintArt(scene: Scene) {
  const [width, height] = [ART_GRID.columns * CELL, ART_GRID.rows * CELL];
  const texture = blank(scene, "art", width, height);
  settle(texture, false);
  const seed = seedOf(partOf("art"));
  const stopped = stoppedAt();
  const parts: Order[] = Array.from({ length: ART_PARTS }, (_, i) => ({ id: ++lastId, seed: seed + i, recipe: ["art", i, ART_PARTS, stopped], width, height }));
  // Each part sends back only the cells it drew, and they're put in place as they come, a row at a time.
  const [cellWidth, cellHeight] = [width / ART_GRID.columns, height / ART_GRID.rows];
  let whole: Uint8ClampedArray<ArrayBuffer> | null = null;
  let placed = 0;
  jobs.push({
    texture,
    isDone: false,
    finish: () => {
      whole ??= new Uint8ClampedArray(width * height * 4);
      for (; placed < parts.length; placed++) {
        const drawn = collect(parts[placed].id);
        if (!drawn) return false;
        const { cells = [], pixels } = drawn;
        const row = cellWidth * 4;
        for (let n = 0; n < cells.length / 2; n++) {
          const [x, y, from] = [cells[n * 2], cells[n * 2 + 1], n * row * cellHeight];
          for (let r = 0; r < cellHeight; r++) whole.set(pixels.subarray(from + r * row, from + (r + 1) * row), ((y + r) * width + x) * 4);
        }
      }
      upload(texture, new ImageData(whole, width, height));
      whole = null;
      placed = 0;
      return true;
    },
    again: () => {
      whole = null;
      placed = 0;
      parts.forEach(send);
    },
  });
  parts.forEach(send);
  return texture;
}

/** Gives a material's surface the relief its picture suggests: dark is low. */
export function emboss(material: StandardMaterial, strength: number, size = BUMP_SIZE) {
  const flat = material.diffuseTexture as Texture;
  const texture = blank(material.getScene(), `${material.name}-bump`, size, size);
  settle(texture, false);
  texture.uScale = flat.uScale;
  texture.vScale = flat.vScale;
  material.bumpTexture = texture;
  const id = ++lastId;
  const order: Order = { id, of: idOf.get(flat)!, strength, size };
  jobs.push({
    texture,
    isDone: false,
    finish: () => {
      const drawn = collect(id);
      if (drawn) upload(texture, new ImageData(drawn.pixels, size, size));
      return drawn !== null;
    },
    again: () => send(order),
  });
  send(order);
}

/** The same for what's only seen small, or has little to it. */
export const embossLightly = (material: StandardMaterial, strength: number) => emboss(material, strength, SMALL_BUMP);

/**
 * Drawn on this thread: at once in play, and after everything's been built while it's loading. `isKept` is for what's drawn on
 * again later. The rest leave nothing behind but what's on the graphics card.
 */
export function drawTexture(scene: Scene, name: string, width: number, height: number, draw: Draw, alpha = false, isKept = false) {
  const texture = new DynamicTexture(name, { width, height }, scene, true);
  settle(texture, alpha);
  const c = texture.getContext() as Ctx;
  const part = partOf(name);
  const run = () => {
    draw(c, width, height);
    texture.update();
  };
  if (!isWaiting) {
    run();
    return texture;
  }
  texture.getInternalTexture()!.isReady = true;
  jobs.push({
    texture,
    isDone: false,
    finish: () => {
      if (isKept && !isWaiting) {
        texture.update();
        return true;
      }
      [c.canvas.width, c.canvas.height] = [width, height];
      rollFromCase(part);
      run();
      rollFreely();
      if (!isKept) c.canvas.width = c.canvas.height = 1;
      return true;
    },
    again: () => {},
  });
  return texture;
}

/** Gets on with it for this many milliseconds. Whether there's nothing left to do. */
export function drawSome(milliseconds: number) {
  if (left === null) left = [...jobs];
  if (left.length === 0) return true;
  const until = performance.now() + milliseconds;
  for (const job of left) {
    job.isDone ||= job.finish();
    if (performance.now() > until) break;
  }
  left = left.filter((job) => !job.isDone);
  if (left.length > 0) return false;
  isWaiting = false;
  fire();
  painters = null;
  forgetDrawn();
  return true;
}
let left: Job[] | null = null;

/** How much of what there is to draw is drawn, 0 to 1: how far that part of loading has got. */
export function drawnShare() {
  return jobs.length === 0 ? 1 : jobs.filter((job) => job.isDone).length / jobs.length;
}

/** Before any shader is worked out, for what's drawn on one decides which shaders there are. */
export function drawNow(texture: Texture) {
  const job = jobs.find((j) => j.texture === texture);
  if (job) job.isDone = job.finish();
}

/** All of them once more, for a graphics card that has lost them. */
export function drawAgain() {
  for (const job of jobs) {
    job.isDone = false;
    job.again();
  }
  left = null;
}
