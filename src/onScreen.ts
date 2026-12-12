import { Matrix, Vector3 } from "./babylon";
import type { World } from "./world";

/** What's being looked for: the ghost's head, or a thing something's happening to (a door, a lamp, a curtain). */
export type Shape = "figure" | "thing";

interface Target {
  at: Vector3;
  shape: Shape;
  /** What it's a read of (a glimpse, the ghost), so that one that's moving is still matched; else it's matched by place. */
  of?: object;
}

/** Where a point of the flat picture is shown, -1..1 from the middle across and up, and how much it's enlarged there. */
export type Bend = (x: number, y: number) => { x: number; y: number; scale: number };

/**
 * How plain something is in the picture on screen, read back from the frame itself (2026-12-07) rather than from whether its
 * room's lamp is on: a dim corner of a lit room, the light of the next room through a doorway, the moon at a window, all as the
 * player's eyes have got used to them. A few rows across it are read, the middle of each against what's either side of it.
 * Either it's lit itself, or it's a shape cut out of something lit behind it.
 *
 * The read comes back a frame or two later, so what's asked now is answered from the last one taken of about the same place.
 * Where nothing's being drawn (pacing's frozen runs), or the ghost is after another officer whose view this isn't, or the
 * browser can't read back without stalling, it answers from the lamp and the flashlight as before.
 */
export class OnScreen {
  private asked: Target[] = [];
  private pending: { sync: WebGLSync; buffer: WebGLBuffer; length: number; reads: Planned[] } | null = null;
  /** Stamped with when the frame read was drawn, by the clock and by count. */
  private results: (Target & { plainness: number; time: number; frame: number })[] = [];
  private drawnAt = -Infinity;
  private frame = 0;
  /** Where the rows are, worked out as the frame was drawn, before ViewMotion takes back its sway. */
  private planned: Planned[] = [];
  /** What the bent lens does to the picture after it's drawn (`Lens.shownAt`); flat until main.ts says. */
  bend: Bend = (x, y) => ({ x, y, scale: 1 });
  private readonly gl: WebGL2RenderingContext | null;

  constructor(private world: World) {
    const { scene } = world;
    const engine = scene.getEngine();
    const gl = (engine as unknown as { _gl?: WebGLRenderingContext | WebGL2RenderingContext })._gl;
    this.gl = gl && typeof (gl as WebGL2RenderingContext).fenceSync === "function" ? (gl as WebGL2RenderingContext) : null;
    if (!this.gl) return;
    scene.onAfterRenderObservable.add(() => {
      // A read that's finished frees the way for this frame's.
      this.collect();
      this.drawnAt = world.clock.time;
      this.frame++;
      this.planned = this.pending ? [] : this.asked.map((t) => this.plan(t));
      this.asked = [];
    });
    engine.onEndFrameObservable.add(() => {
      this.collect();
      if (this.planned.length > 0) this.read(this.planned);
      this.planned = [];
    });
  }

  /**
   * 0..1, how plain it is there in the picture; "unread" if the screen can tell but hasn't been read there yet; null if the screen
   * can't tell. Asks for it to be read again.
   */
  plainness(at: Vector3, shape: Shape = "figure", of?: object): number | "unread" | null {
    const { world } = this;
    if (!this.gl || world.player.camera !== world.scene.activeCamera) return null;
    const now = world.clock.time;
    if (now - this.drawnAt > STALE) return null;
    const same = (t: Target) => t.shape === shape && (of ? t.of === of : !t.of && Vector3.Distance(t.at, at) <= SAME_PLACE);
    const asked = this.asked.find(same);
    if (asked) asked.at.copyFrom(at);
    else this.asked.push({ at: at.clone(), shape, of });
    // However slow the frames, a read is good for the few it takes to come back.
    this.results = this.results.filter((r) => now - r.time <= STALE || this.frame - r.frame <= STALE_FRAMES);
    // The latest read of it, or of about the same place.
    let found = null;
    for (const r of this.results) if (same(r)) found = r;
    return found ? found.plainness : "unread";
  }

  /**
   * Lit well enough in the picture to be made out; from the lamp and the flashlight where the picture can't say. Until it's been
   * read there, the figure isn't (or the sting would come before the look), and a thing is as the lamp says, since what happens to
   * it may be over before a read is back.
   */
  shows(at: Vector3, shape: Shape = "figure", of?: object, room = this.world.roomAt(at)) {
    const plain = this.plainness(at, shape, of);
    if (typeof plain === "number") return plain >= PLAIN;
    if (plain === "unread" && shape === "figure") return false;
    const { world } = this;
    const { player } = world;
    if (shape === "figure") return room.lit || player.isLighting(at);
    // Outside there's the moon, if it's out, or lightning.
    const lit = world.isIndoors(at) ? world.roomAt(at).lit : world.weather.kind === "clear" || world.weather.flash > 0.3;
    return lit || player.isLighting(at);
  }

  /** Rows across it on screen, in render pixels, top of the picture first. */
  private rowsFor({ at, shape }: Target): Row[] {
    const { camera } = this.world.player;
    const engine = this.world.scene.getEngine();
    const [w, h] = [engine.getRenderWidth(), engine.getRenderHeight()];
    const viewport = camera.viewport.toGlobal(w, h);
    const transform = camera.getTransformationMatrix();
    const flat = Vector3.Project(at, Matrix.IdentityReadOnly, transform, viewport);
    if (flat.z <= 0 || flat.z >= 1) return [];
    const right = camera.getDirection(Vector3.Right());
    const aside = Vector3.Project(at.add(right), Matrix.IdentityReadOnly, transform, viewport);
    // Where the bent lens puts it, and how much larger it shows there.
    const [mx, my] = [viewport.x + viewport.width / 2, viewport.y + viewport.height / 2];
    const shown = this.bend(((flat.x - mx) * 2) / viewport.width, ((flat.y - my) * 2) / viewport.height);
    const centre = { x: mx + (shown.x * viewport.width) / 2, y: my + (shown.y * viewport.height) / 2 };
    const perMetre = Math.abs(aside.x - flat.x) * shown.scale;
    if (perMetre < 1) return [];
    const { drops, core, ring, sides } = SHAPES[shape];
    const rows: Row[] = [];
    for (const drop of drops) {
      const y = Math.round(centre.y + drop * perMetre);
      if (y < 0 || y >= h) continue;
      const x0 = Math.max(0, Math.round(centre.x - sides * perMetre));
      const x1 = Math.min(w - 1, Math.round(centre.x + sides * perMetre));
      if (x1 - x0 < 3) continue;
      rows.push({ y, x0, x1, centre: centre.x, core: core * perMetre, ring: ring * perMetre, w, h });
    }
    return rows;
  }

  private plan(t: Target) {
    return { ...t, rows: this.rowsFor(t), time: this.world.clock.time, frame: this.frame };
  }

  private read(targets: Planned[]) {
    const gl = this.gl!;
    // The drawing buffer may be smaller than what's rendered, when Pace lowers the sharpness.
    const reads = targets.map((t) => ({
      ...t,
      rows: t.rows.map((r) => {
        const [sx, sy] = [gl.drawingBufferWidth / r.w, gl.drawingBufferHeight / r.h];
        return { ...r, y: Math.min(gl.drawingBufferHeight - 1, Math.floor(r.y * sy)), x0: Math.floor(r.x0 * sx), x1: Math.min(gl.drawingBufferWidth - 1, Math.floor(r.x1 * sx)), centre: r.centre * sx, core: r.core * sx, ring: r.ring * sx };
      }),
    }));
    const length = reads.reduce((n, t) => n + t.rows.reduce((m, r) => m + (r.x1 - r.x0 + 1) * 4, 0), 0);
    if (length === 0) {
      // Off the screen altogether: nothing of it there to see.
      for (const t of reads) this.results.push({ at: t.at, shape: t.shape, of: t.of, plainness: 0, time: t.time, frame: t.frame });
      return;
    }
    const buffer = gl.createBuffer();
    if (!buffer) return;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, length, gl.STREAM_READ);
    let offset = 0;
    for (const t of reads)
      for (const r of t.rows) {
        // Rows are counted from the bottom there.
        gl.readPixels(r.x0, gl.drawingBufferHeight - 1 - r.y, r.x1 - r.x0 + 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, offset);
        offset += (r.x1 - r.x0 + 1) * 4;
      }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) return gl.deleteBuffer(buffer);
    gl.flush();
    this.pending = { sync, buffer, length, reads };
  }

  /** Takes the last read, if the graphics card has got to it. */
  private collect() {
    const gl = this.gl!;
    const { pending } = this;
    if (!pending) return;
    const status = gl.clientWaitSync(pending.sync, 0, 0);
    if (status === gl.TIMEOUT_EXPIRED) return;
    gl.deleteSync(pending.sync);
    this.pending = null;
    if (status === gl.WAIT_FAILED) return gl.deleteBuffer(pending.buffer);
    const px = new Uint8Array(pending.length);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pending.buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteBuffer(pending.buffer);
    let offset = 0;
    for (const t of pending.reads) {
      const size = t.rows.reduce((m, r) => m + (r.x1 - r.x0 + 1) * 4, 0);
      this.results.push({ at: t.at, shape: t.shape, of: t.of, plainness: measure(px.subarray(offset, offset + size), t.rows), time: t.time, frame: t.frame });
      offset += size;
    }
  }
}

type Planned = Target & { rows: Row[]; time: number; frame: number };

interface Row {
  y: number;
  x0: number;
  x1: number;
  centre: number;
  /** Half the width of what's taken as the figure, and how far out what's beside it starts, in pixels. */
  core: number;
  ring: number;
  w: number;
  h: number;
}

/**
 * How plain it is: the light on it, the difference between it and what's beside it, or the brightest small point in it against
 * what's either side of that point, whichever is more. The last is for its eyes, or a cigarette's end, in the dark (2026-12-11):
 * as a mean over its head they were a few pixels among hundreds and never counted, so a pair of eyes plainly there in a dark
 * corner was a sighting nobody saw.
 */
export function measure(px: Uint8Array, rows: Row[]) {
  let inside = 0;
  let nIn = 0;
  let beside = 0;
  let nBeside = 0;
  let offset = 0;
  let point = 0;
  for (const r of rows) {
    const l = new Float32Array(r.x1 - r.x0 + 1);
    for (let x = r.x0; x <= r.x1; x++, offset += 4) {
      const v = (0.2126 * px[offset] + 0.7152 * px[offset + 1] + 0.0722 * px[offset + 2]) / 255;
      l[x - r.x0] = v;
      const off = Math.abs(x - r.centre);
      if (off <= r.core) [inside, nIn] = [inside + v, nIn + 1];
      else if (off >= r.ring) [beside, nBeside] = [beside + v, nBeside + 1];
    }
    point = Math.max(point, brightestPoint(l, Math.max(0, Math.round(r.centre - r.core) - r.x0), Math.min(l.length - 1, Math.round(r.centre + r.core) - r.x0)));
  }
  if (nIn === 0) return 0;
  inside /= nIn;
  const spot = POINT * Math.max(0, point - GRAIN);
  if (nBeside === 0) return Math.max(inside * ON_IT, spot);
  beside /= nBeside;
  return Math.max(Math.abs(beside - inside), inside * ON_IT, spot);
}

/**
 * Across one row, from `a` to `b`: how much brighter a pixel is than the brighter of what's a little way either side of it. A point stands out from both sides; the edge of something lit behind it, only from one, and doesn't count.
 */
function brightestPoint(l: Float32Array, a: number, b: number) {
  const mean = (from: number, to: number) => {
    let sum = 0;
    for (let i = from; i <= to; i++) sum += l[i];
    return sum / (to - from + 1);
  };
  let best = 0;
  for (let x = Math.max(a, AROUND_POINT[1]); x <= Math.min(b, l.length - 1 - AROUND_POINT[1]); x++) {
    const left = mean(x - AROUND_POINT[1], x - AROUND_POINT[0]);
    const right = mean(x + AROUND_POINT[0], x + AROUND_POINT[1]);
    best = Math.max(best, l[x] - Math.max(left, right));
  }
  return best;
}

/** Seconds a read stays good for, and how far the figure may have moved from where it was read. */
const STALE = 0.3;
const SAME_PLACE = 0.5;
/** Frames a read stays good for whatever the clock says, since it takes two or three to come back. */
const STALE_FRAMES = 4;
/**
 * Where the rows go, in metres: down from where it is (brow, eyes, mouth, chin, neck for the figure, kept to the head since a peek
 * or one upside down at the lintel is no more than that); what's taken as it, either side of its middle; where what's beside it
 * starts, and how far out that's read.
 */
const SHAPES: Record<Shape, { drops: number[]; core: number; ring: number; sides: number }> = {
  // Rows 1.5 cm apart round its eyes (8 to 9 cm above where its head is taken to be), so that a point a few pixels across is
  // crossed whatever way its head hangs.
  figure: { drops: [-0.12, -0.105, -0.09, -0.075, -0.06, 0, 0.06, 0.12, 0.2], core: 0.08, ring: 0.3, sides: 0.9 },
  thing: { drops: [-0.25, -0.1, 0.05, 0.2], core: 0.25, ring: 0.5, sides: 1 },
};
/** How much the light on it counts against the difference it makes, both as shown on screen (0..1). */
const ON_IT = 0.5;
/**
 * How much a bright point in it counts, past what the picture's grain gives by itself: two dull eyes in the dark, a few pixels
 * each at 0.2 to 0.35 above what's round them, are plain; grain alone stays under the half-seen line. Pixels either side of a
 * point that are taken as round it.
 */
const POINT = 0.45;
const GRAIN = 0.08;
const AROUND_POINT = [3, 6];
/** Plain enough to be sure of (2026-12-07, `npm run sightings`): a figure the flashlight only grazes in a dark passage reads 0.035 and is hardly there; one by torchlight in a doorway, 0.06 to 0.1; under a lamp, 0.15 and up; in the dark, under 0.005. */
export const PLAIN = 0.05;
