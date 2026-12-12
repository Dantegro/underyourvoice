import { Color3, MeshBuilder, Quaternion, StandardMaterial, Vector3, type Mesh, type Texture } from "./babylon";
import { drawTexture } from "./drawn";
import type { Room, RoomName } from "./house";
import { wrap } from "./papers";
import { Scene } from "./signs";
import { MOST_LIGHTS } from "./spill";
import type { World } from "./world";

/** Playing together, in the host's game: told of each, with what's written, to be written the same in a guest's (`mirror.ts`). */
export const scrawled: { told: ((mesh: Mesh, room: Room, lines: string[], width: number, seed: number) => void) | null } = { told: null };

/** What's on the walls this visit, kept with a visit left in the middle (`kept.ts`) and written again where it was. */
export interface Written {
  room: RoomName;
  lines: string[];
  width: number;
  seed: number;
  at: [number, number, number];
  turn: [number, number, number, number];
}
export const written: Written[] = [];

/** How wide it is where there's room, and where there isn't so much. */
const WIDTHS = [1.5, 0.95, 0.65];
const SHAPE = 0.6;
const PIXELS = 512;
const MOST_LINES = 5;

/** Writes on a bare wall where nobody can see, as if with something wet. Where it is, or null if there's nowhere. */
export function scrawl(world: World, room: Room, text: string): Vector3 | null {
  const lines = wrap(text.toLowerCase(), 20).slice(0, MOST_LINES);
  for (const width of WIDTHS) {
    const at = write(world, room, lines, width);
    if (at) return at;
  }
  return null;
}

function write(world: World, room: Room, lines: string[], width: number) {
  const height = width * SHAPE;
  let at: Vector3 | null = null;
  new Scene(world).onWall(
    room,
    width,
    height,
    1.5,
    (k) =>
      k.place([0, 1.5, 0], 0, () => {
        // Its hand rolled once, and sent: a guest's game writes it with the same wobble and runs.
        const seed = Math.floor(Math.random() * 2 ** 31);
        const mesh = writing(room, lines, width, seed);
        k.place([0, 0, 0.006], Math.PI, () => k.pose(mesh));
        mesh.computeWorldMatrix(true);
        // Starts on its shader, or it would only appear a moment after it's first in view.
        mesh.isReady(true);
        // Or something else could be put on top of it.
        const { minimumWorld: min, maximumWorld: max } = mesh.getBoundingInfo().boundingBox;
        k.shapes.push({ min: [min.x, min.y, min.z], max: [max.x, max.y, max.z] });
        at = mesh.position.clone();
        const { x, y, z, w } = mesh.rotationQuaternion!;
        written.push({ room: room.name, lines, width, seed, at: [at.x, at.y, at.z], turn: [x, y, z, w] });
        scrawled.told?.(mesh, room, lines, width, seed);
      }),
    { unless: (p) => world.player.canSee(p) },
  );
  return at;
}

function plane({ light }: Room, width: number, height: number, texture: Texture) {
  const scene = light.getScene();
  const mat = new StandardMaterial("scrawl", scene);
  mat.diffuseTexture = texture;
  mat.useAlphaFromDiffuseTexture = true;
  mat.specularColor = new Color3(0.04, 0.035, 0.035);
  mat.zOffset = -2;
  // As many as `allowEveryLight` gives it next frame, or the shader worked out at once below is the wrong one.
  mat.maxSimultaneousLights = MOST_LIGHTS;
  const mesh = MeshBuilder.CreatePlane("scrawl", { width, height }, scene);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.receiveShadows = true;
  light.includedOnlyMeshes.push(mesh);
  return mesh;
}

/** These lines, written on a piece of wall this wide, not yet put anywhere. */
export function writing(room: Room, lines: string[], width: number, seed: number) {
  const scene = room.light.getScene();
  return plane(room, width, width * SHAPE, drawTexture(scene, "scrawl", PIXELS, Math.round(PIXELS * SHAPE), (c, w, h) => draw(c as CanvasRenderingContext2D, lines, w, h, seed), true));
}

/** What was on the walls of a visit taken up again, written again where it was, in the same hand. */
export function rewrite(world: World, kept: readonly Written[]) {
  for (const w of kept) {
    const room = world.roomNamed(w.room);
    if (!room || !Array.isArray(w.lines) || w.at?.length !== 3 || w.turn?.length !== 4) continue;
    const mesh = writing(room, w.lines, w.width, w.seed);
    mesh.position = new Vector3(...w.at);
    mesh.rotationQuaternion = new Quaternion(...w.turn);
    mesh.computeWorldMatrix(true);
    mesh.isReady(true);
    written.push(w);
    scrawled.told?.(mesh, room, w.lines, w.width, w.seed);
  }
}

/** One with nothing on it, for its shaders. */
export const blankScrawl = (room: Room) => plane(room, 0.02, 0.02, drawTexture(room.light.getScene(), "blank", 4, 4, () => {}, true));

/** The same numbers from the same seed (mulberry32). */
function rollOf(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function draw(c: CanvasRenderingContext2D, lines: string[], width: number, height: number, seed: number) {
  c.clearRect(0, 0, width, height);
  const size = Math.min(84, (height * 0.8) / lines.length);
  const roll = rollOf(seed);
  const rand = (min: number, max: number) => min + roll() * (max - min);
  c.textAlign = "center";
  c.textBaseline = "middle";
  lines.forEach((line, i) => {
    const y = height / 2 + (i - (lines.length - 1) / 2) * size * 1.02;
    const letters = [...line];
    c.font = `bold ${size}px 'Segoe Print', 'Bradley Hand', cursive`;
    const wide = Math.min(1, (width * 0.94) / c.measureText(line).width);
    let x = width / 2 - (c.measureText(line).width * wide) / 2;
    for (const letter of letters) {
      const across = c.measureText(letter).width * wide;
      c.save();
      c.translate(x + across / 2, y + rand(-4, 4));
      c.rotate(rand(-0.1, 0.1));
      c.scale(wide, rand(0.95, 1.15));
      c.fillStyle = `rgba(${Math.round(rand(52, 70))},${Math.round(rand(8, 14))},8,${rand(0.75, 0.95)})`;
      c.fillText(letter, 0, 0);
      c.restore();
      // It ran.
      if (letter !== " " && roll() < 0.3) {
        const run = rand(12, 70);
        const g = c.createLinearGradient(0, y, 0, y + size * 0.3 + run);
        g.addColorStop(0, "rgba(58,10,8,0.85)");
        g.addColorStop(1, "rgba(58,10,8,0.1)");
        c.fillStyle = g;
        c.fillRect(x + across * rand(0.3, 0.7), y + size * 0.1, rand(2, 4), size * 0.2 + run);
      }
      x += across;
    }
  });
}
