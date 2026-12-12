import { Color3, Matrix, Mesh, Quaternion, Scene, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData } from "./babylon";
import { embossLightly, paintArt, paintTexture } from "./drawn";
import type { Room } from "./house";
import { modelParts, type ModelName } from "./models";
import { RUG_SHEET } from "./rugs";
import { MATT, sharpness } from "./surface";
import { ART_GRID, MARK, MARK_GRID } from "./textures";

export type Vec = [number, number, number];
export type Finish = "wood" | "matte" | "cloth" | "shiny" | "art" | "mirror" | "mark" | "rug" | "brick" | "shingle" | "wall" | "siding";
export type Finishes = Record<Exclude<Finish, "wall" | "siding">, StandardMaterial>;

/** How far in an edge is cut: sharp ones catch no light, which is what makes a box look like a box. Cushions are softer. */
const BEVEL = 0.006;
const SOFT_BEVEL = 0.045;

/**
 * A box with its edges taken off. It has no more corners than a plain one: each face is drawn a little small, and what's in
 * between takes its shading from both sides, so it looks rounded.
 */
export function bevelled(width: number, height: number, depth: number, bevel: number) {
  const data = VertexData.CreateBox({ width, height, depth });
  const positions = data.positions as number[];
  const normals = data.normals as number[];
  const indices = data.indices as number[];
  const cut = Math.min(bevel, 0.3 * Math.min(width, height, depth));
  if (cut < 0.0024) return data; // too fine to see
  for (let i = 0; i < positions.length; i++) if (Math.abs(normals[i]) < 0.5) positions[i] -= Math.sign(positions[i]) * cut;
  edges ??= joinFaces(positions, normals, indices);
  data.indices = [...indices, ...edges];
  return data;
}

/** What's between the faces of a box, which is the same for every box. */
let edges: number[] | undefined;
function joinFaces(positions: number[], normals: number[], indices: number[]) {
  const joined: number[] = [];
  const at = (v: number) => Vector3.FromArray(positions, v * 3);
  const normal = (v: number) => Vector3.FromArray(normals, v * 3);
  const corner = (v: number) => [0, 1, 2].map((axis) => Math.sign(positions[v * 3 + axis]));
  const sides = Array.from({ length: 24 }, (_, v) => corner(v));
  const isFront = (a: number, b: number, c: number, out: Vector3) => Vector3.Dot(Vector3.Cross(at(b).subtract(at(a)), at(c).subtract(at(a))), out) * front > 0;
  let front = 1;
  front = isFront(indices[0], indices[1], indices[2], normal(indices[0])) ? 1 : -1;
  const face = (a: number, b: number, c: number) => {
    const out = normal(a).add(normal(b)).addInPlace(normal(c));
    joined.push(...(isFront(a, b, c, out) ? [a, b, c] : [a, c, b]));
  };
  const same = (a: number, b: number) => sides[a].every((s, axis) => s === sides[b][axis]);
  for (let v = 0; v < 24; v++) {
    const [, b, c] = sides.map((_, i) => i).filter((i) => same(i, v));
    if (v < b && v < c) face(v, b, c);
  }
  // Between each two faces that meet: two corners of one, and the same two of the other.
  for (let f = 0; f < 6; f++) {
    for (let g = f + 1; g < 6; g++) {
      if (Math.abs(Vector3.Dot(normal(f * 4), normal(g * 4))) > 0.5) continue;
      const pairs = [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j) => [f * 4 + i, g * 4 + j])).filter(([i, j]) => same(i, j));
      const [[a, c], [b, d]] = pairs;
      face(a, b, c);
      face(b, d, c);
    }
  }
  return joined;
}

/**
 * A flat shape cut into triangles. Fanned out from one corner, a shape that goes in somewhere had triangles over what isn't
 * it, facing backwards: the sewing room's paper patterns showed their back, black, beside them. Those are cut off ear by
 * ear instead, anticlockwise.
 */
function earsOf(points: [number, number][]) {
  const area = points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + x * ny - nx * y;
  }, 0);
  const left = points.map((_, i) => i);
  if (area < 0) left.reverse();
  const cross = (a: number, b: number, c: number) => {
    const [[ax, ay], [bx, by], [cx, cy]] = [points[a], points[b], points[c]];
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  };
  // A fan from the first corner, as it always was, wherever that covers the shape: it does for any that bulges everywhere,
  // and for the halves `mirrored` makes, fanned from their middle.
  const fan = points.slice(2).map((_, i): [number, number, number] => [0, i + 1, i + 2]);
  if (fan.every(([a, b, c]) => cross(a, b, c) * area >= 0)) return fan;
  const triangles: [number, number, number][] = [];
  while (left.length > 3) {
    const n = left.length;
    const ear = left.findIndex((b, i) => {
      const [a, c] = [left[(i + n - 1) % n], left[(i + 1) % n]];
      if (cross(a, b, c) <= 0) return false;
      // No other corner inside it.
      return left.every((p) => p === a || p === b || p === c || cross(a, b, p) < 0 || cross(b, c, p) < 0 || cross(c, a, p) < 0);
    });
    // Not a simple shape: fan out what's left rather than loop.
    if (ear < 0) break;
    triangles.push([left[(ear + n - 1) % n], left[ear], left[(ear + 1) % n]]);
    left.splice(ear, 1);
  }
  for (let i = 1; i + 1 < left.length; i++) triangles.push([left[0], left[i], left[i + 1]]);
  return triangles;
}

/** How many sides something round needs, not to show them. */
const roundness = (diameter: number) => (diameter > 0.3 ? 30 : diameter > 0.12 ? 22 : diameter > 0.05 ? 16 : diameter > 0.02 ? 10 : 7);

/** Materials shared by every room. Shapes bring their own colours. */
export function buildFinishes(scene: Scene): Finishes {
  // `shine` is how much comes back straight on, `rough` how wide (`surface.ts`).
  const make = (name: string, texture: Texture, shine = 0, relief = 0, rough = MATT) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseTexture = texture;
    m.specularColor = new Color3(shine, shine, shine);
    m.specularPower = sharpness(rough);
    m.maxSimultaneousLights = 5; // doors are lit by the rooms on both sides
    if (relief) embossLightly(m, relief);
    return m;
  };
  const wear = paintTexture(scene, "wear", 512, 512, ["wear"]);
  const art = paintArt(scene);
  const cloth = make("cloth", wear, 0, 0.6);
  cloth.backFaceCulling = false;
  cloth.twoSidedLighting = true;
  const mark = make("mark", paintTexture(scene, "marks", 1536, 2304, ["marks"], true));
  mark.useAlphaFromDiffuseTexture = true;
  mark.backFaceCulling = false;
  mark.twoSidedLighting = true;
  mark.zOffset = -2;
  // Marks overlap. Writing depth, even where they're clear, would cut one out of another or make them flicker.
  mark.disableDepthWrite = true;
  return {
    wood: make("wood", paintTexture(scene, "grain", 1024, 1024, ["grain"]), 0.03, 1.5, 0.6),
    matte: make("matte", wear, 0, 0.9),
    cloth,
    // Glazed china and glass. Not sharper: with the flashlight where the eye is, they glared.
    shiny: make("shiny", wear, 0.04, 0, 0.42),
    art: make("art", art),
    // Old and dusty.
    mirror: make("mirror", art, 0.2, 0, 0.6),
    mark,
    rug: make("rug", paintTexture(scene, "rugs", RUG_SHEET.width, RUG_SHEET.height, ["rugs"])),
    brick: make("brick", paintTexture(scene, "bricks", 512, 512, ["bricks"]), 0, 2.6),
    shingle: make("shingle", paintTexture(scene, "shingles", 512, 512, ["shingles"]), 0.02, 2.4, 0.8),
  };
}

export interface Batch {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

/** A framed picture or mirror, and where its middle is. */
export interface Picture {
  at: Matrix;
  finish: "art" | "mirror";
  cell: number;
  width: number;
  height: number;
  /** Its shapes, around its own middle, if it can be moved. They're built by `Pictures`. */
  own: Kit | null;
  /** How far what's carved on top of its frame stands over the picture. */
  crest?: number;
  /** The ghost had already done something to it, or hung it the wrong way up. */
  isSign?: boolean;
  upsideDown?: boolean;
}

/** Something that slides out or swings open, around its own origin: a drawer toward +z, a door about y, a flap about x. */
export interface OpenableSpec {
  kind: "drawer" | "door" | "flap";
  /** As in "Open drawer". */
  name: string;
  /** How far, in metres or radians. */
  by: number;
  /** How far open it starts, 0..1. */
  ajar?: number;
  /** What to aim at. It has to reach out past anything solid it's set in. */
  from: Vec;
  to: Vec;
  /** There's a light in it: how wide and high, and where. */
  lit?: [number, number, number, number, number];
  at: Matrix;
  /** Its shapes. They're built by `Openable`. */
  own: Kit;
}

/** Something shaped enough like a person for the ghost to take its place. It stands or hangs over its origin, facing local +z. */
export interface Likeness {
  kind: "coat" | "gown" | "covered" | "chair" | "form";
  /** How high it is. */
  top: number;
  at: Matrix;
  /** Its shapes. They're built by `Guises`. */
  own: Kit;
}

/** Adds a solid box: what players bump into, items land on and sight stops at. */
export type AddSolid = (name: string, from: Vec, to: Vec) => void;

/**
 * Collects the small shapes of one room, and makes one mesh per material out of them. They're only for show: use `solid`
 * for anything that should be in the way.
 */
/** Every mark drawn, where and which way it faces and at what step off its surface, for those drawn over it later. */
const marks: { min: Vector3; max: Vector3; facing: Vector3; step: number }[] = [];

export class Kit {
  /** Playing together, in the host's game: told of what's built once play has begun, with what it's made of (`mirror.ts`). */
  static onBuilt: ((built: { mesh: Mesh; finish: Finish; batch: Batch; rooms: Room[] }[]) => void) | null = null;

  /** What another game built, built the same here: one finish's shapes, lit by these rooms' lamps. */
  static rebuild(scene: Scene, finishes: Finishes, finish: Finish, batch: Batch, rooms: Room[]) {
    const kit = new Kit(scene, finishes);
    kit.batches.set(finish, batch);
    return kit.build(rooms)[0];
  }

  private batches = new Map<Finish, Batch>();
  private base = Matrix.Identity();
  /** The box around each shape so far, other than the walls themselves. */
  readonly shapes: { min: Vec; max: Vec }[] = [];
  readonly pictures: Picture[] = [];
  readonly likenesses: Likeness[] = [];
  readonly openables: OpenableSpec[] = [];

  constructor(
    private scene: Scene,
    private finishes: Finishes,
    private addSolid: AddSolid = () => {},
  ) {}

  /** Draws with its own origin. Local +z points away from a wall once turned by `yaw`; +x is then to the left of someone facing it. */
  place(at: Vec, yaw: number, draw: () => void, pitch = 0, roll = 0) {
    const outer = this.base;
    this.base = Matrix.RotationYawPitchRoll(yaw, pitch, roll).multiply(Matrix.Translation(...at)).multiply(outer);
    draw();
    this.base = outer;
  }

  /** Moves a mesh of its own to the origin, turned to match. */
  pose(mesh: Mesh) {
    mesh.rotationQuaternion = new Quaternion();
    this.base.decompose(undefined, mesh.rotationQuaternion, mesh.position);
  }

  /** Draws where something noted earlier is. */
  onto(at: Matrix, draw: () => void) {
    const outer = this.base;
    this.base = at;
    draw();
    this.base = outer;
  }

  /** Remembers the picture at the origin, for something to be done to it. */
  notePicture(finish: Picture["finish"], cell: number, width: number, height: number, crest?: number) {
    this.pictures.push({ at: this.base, finish, cell, width, height, own: null, crest });
  }

  /** Hangs a picture at the origin that can be moved later. */
  hang(finish: Picture["finish"], cell: number, width: number, height: number, draw: (own: Kit) => void) {
    const own = new Kit(this.scene, this.finishes);
    draw(own);
    for (const { min, max } of own.shapes) this.shapes.push(this.around(min, max));
    this.pictures.push({ at: this.base, finish, cell, width, height, own });
  }

  /** Draws something at the origin that the ghost can take the place of. */
  likeness(kind: Likeness["kind"], top: number, draw: (own: Kit) => void) {
    const own = new Kit(this.scene, this.finishes);
    draw(own);
    for (const { min, max } of own.shapes) this.shapes.push(this.around(min, max));
    this.likenesses.push({ kind, top, at: this.base, own });
  }

  /** Draws something at the origin that opens from there. */
  opens(spec: Omit<OpenableSpec, "at" | "own">, draw: (own: Kit) => void) {
    const own = new Kit(this.scene, this.finishes);
    draw(own);
    for (const { min, max } of own.shapes) this.shapes.push(this.around(min, max));
    this.openables.push({ ...spec, at: this.base, own });
  }

  /** Where a point drawn here is in the world. */
  toWorld(at: Vec) {
    return Vector3.TransformCoordinates(Vector3.FromArray(at), this.base);
  }

  /**
   * The box around the shape, so always square to the world even when placed at an angle. Turned well off square, a broad
   * one is put in as the boxes round cells of it a hand across instead: the one box round all of a turned armchair was a third
   * as wide again as the chair, and the player caught on the air beside it. Everything that looks solids up by name takes all
   * of those with the name.
   */
  solid(name: string, from: Vec, to: Vec) {
    const { min, max } = this.around(from, to);
    const [wide, deep] = [Math.abs(to[0] - from[0]), Math.abs(to[2] - from[2])];
    const over = ((max[0] - min[0]) * (max[2] - min[2])) / Math.max(1e-6, wide * deep);
    if (over < 1.35 || Math.min(wide, deep) < 0.4) {
      this.addSolid(name, min, max);
      return;
    }
    const [across, along] = [Math.ceil(wide / 0.3), Math.ceil(deep / 0.3)];
    const [x0, z0] = [Math.min(from[0], to[0]), Math.min(from[2], to[2])];
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < along; j++) {
        const cell = this.around([x0 + (wide * i) / across, from[1], z0 + (deep * j) / along], [x0 + (wide * (i + 1)) / across, to[1], z0 + (deep * (j + 1)) / along]);
        this.addSolid(name, cell.min, cell.max);
      }
    }
  }

  private around(from: Vec, to: Vec) {
    const corners = [from[0], to[0]].flatMap((x) =>
      [from[1], to[1]].flatMap((y) => [from[2], to[2]].map((z) => Vector3.TransformCoordinates(new Vector3(x, y, z), this.base))),
    );
    const edge = (pick: (...n: number[]) => number): Vec => [
      pick(...corners.map((p) => p.x)),
      pick(...corners.map((p) => p.y)),
      pick(...corners.map((p) => p.z)),
    ];
    return { min: edge(Math.min), max: edge(Math.max) };
  }

  /** Visible and solid. */
  block(finish: Finish, name: string, from: Vec, to: Vec, color: string) {
    this.box(finish, from, to, color);
    this.solid(name, from, to);
  }

  box(finish: Finish, from: Vec, to: Vec, color: string) {
    const size = to.map((v, i) => v - from[i]);
    const data = bevelled(size[0], size[1], size[2], finish === "cloth" ? SOFT_BEVEL : BEVEL);
    const positions = data.positions as number[];
    const normals = data.normals as number[];
    const uvs: number[] = [];
    const shift = [Math.random(), Math.random()];
    for (let i = 0; i < positions.length; i += 3) {
      // Metres across the face, with u along its longer side for wood grain. Bricks stay level, and shingles along the ridge.
      const [a, b] = [0, 1, 2].filter((axis) => Math.abs(normals[i + axis]) < 0.5).sort((p, q) => (finish === "brick" ? +(p === 1) - +(q === 1) : finish === "shingle" ? p - q : size[q] - size[p]));
      uvs.push(positions[i + a] + shift[0], positions[i + b] + shift[1]);
    }
    data.uvs = uvs;
    this.add(finish, data, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], color);
  }

  /** Box textured by where it is in the house, so neighbouring pieces match up. One texture is 3 m by 2.7 m. */
  wall(finish: "wall" | "siding", from: Vec, to: Vec) {
    const data = VertexData.CreateBox({ width: to[0] - from[0], height: to[1] - from[1], depth: to[2] - from[2] });
    const center: Vec = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    const positions = data.positions as number[];
    const normals = data.normals as number[];
    const uvs: number[] = [];
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, z] = [0, 1, 2].map((axis) => positions[i + axis] + center[axis]);
      const along = Math.abs(normals[i]) > 0.5 ? z : x;
      uvs.push(along / 3, (Math.abs(normals[i + 1]) > 0.5 ? z : y) / 2.7);
    }
    data.uvs = uvs;
    this.add(finish, data, center, "#ffffff", 0);
  }

  /** Upright, standing on `bottom`. */
  cylinder(finish: Finish, bottom: Vec, height: number, diameter: number, color: string, top = diameter, sides = roundness(Math.max(diameter, top))) {
    const data = VertexData.CreateCylinder({ height, diameterBottom: diameter, diameterTop: top, tessellation: sides });
    const [positions, normals, uvs] = [data.positions as number[], data.normals as number[], data.uvs as number[]];
    // Metres, with the grain along it.
    for (let i = 0; i < uvs.length / 2; i++) {
      const isEnd = Math.abs(normals[i * 3 + 1]) > 0.95;
      const [around, up] = [uvs[i * 2], uvs[i * 2 + 1]];
      [uvs[i * 2], uvs[i * 2 + 1]] = isEnd ? [positions[i * 3], positions[i * 3 + 2]] : [up * height, around * Math.PI * Math.max(diameter, top)];
    }
    this.add(finish, data, [bottom[0], bottom[1] + height / 2, bottom[2]], color);
  }

  /** Cylinder between two points. */
  rod(finish: Finish, from: Vec, to: Vec, diameter: number, color: string, end = diameter, sides = roundness(Math.max(diameter, end))) {
    const a = Vector3.FromArray(from);
    const along = Vector3.FromArray(to).subtract(a);
    const length = along.length();
    const flat = Math.hypot(along.x, along.z);
    this.place(from, Math.atan2(along.x, along.z), () => this.cylinder(finish, [0, 0, 0], length, diameter, color, end, sides), Math.atan2(flat, along.y));
  }

  /** Too thin for a rod: what it stood out against would be darkened around it, as if by something far thicker. */
  thread(from: Vec, to: Vec, width: number) {
    const along = Vector3.FromArray(to).subtract(Vector3.FromArray(from));
    const length = along.length();
    this.place(from, Math.atan2(along.x, along.z), () => {
      for (const turn of [0, Math.PI / 2]) this.place([0, 0, 0], turn, () => this.picture("mark", MARK.thread, [0, length / 2, 0], width, length));
    }, Math.atan2(Math.hypot(along.x, along.z), along.y));
  }

  ball(finish: Finish, center: Vec, size: Vec | number, color: string) {
    const [x, y, z] = typeof size === "number" ? [size, size, size] : size;
    const across = Math.max(x, y, z);
    this.add(finish, VertexData.CreateSphere({ diameterX: x, diameterY: y, diameterZ: z, segments: across > 0.25 ? 13 : across > 0.12 ? 9 : across > 0.05 ? 5 : 3 }), center, color);
  }

  /** Surface through rows of points. Use a finish that shows both sides. Its front is up if the points run toward -x and the rows toward +z; the back takes shadows badly. */
  surface(finish: Finish, rows: Vec[][], color: string) {
    const data = new VertexData();
    const across = rows[0].length;
    const indices: number[] = [];
    for (let r = 0; r < rows.length - 1; r++) {
      for (let i = 0; i < across - 1; i++) {
        const at = r * across + i;
        indices.push(at, at + across, at + 1, at + 1, at + across, at + across + 1);
      }
    }
    const positions = rows.flat(2);
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    data.positions = positions;
    data.indices = indices;
    data.normals = normals;
    data.uvs = rows.flatMap((row, r) => row.map((_, i) => [(i / across) * 2, r / rows.length]).flat());
    this.add(finish, data, [0, 0, 0], color);
  }

  /** A hollow thing's inside or outside, from rings: how high, half its width, and half its depth. `square` is how near to a box it is. */
  shell(finish: Finish, rings: [number, number, number][], color: string, square = 0.5, isInside = false) {
    const around = 40;
    const rows = rings.map(([y, rx, rz]) =>
      Array.from({ length: around + 1 }, (_, i): Vec => {
        const a = ((i % around) / around) * Math.PI * 2;
        const bow = (v: number) => Math.sign(v) * Math.abs(v) ** (1 - square);
        return [bow(Math.cos(a)) * rx, y, bow(Math.sin(a)) * rz];
      }),
    );
    this.surface(finish, isInside ? rows.map((row) => row.slice().reverse()) : rows, color);
  }

  /** Cloth hanging over something. Each ring is [height, half width, half depth, how deep its folds are]. */
  drape(rings: [number, number, number, number][], color: string, folds = 11) {
    const shift = Math.random() * 7;
    const around = 56;
    const low = Math.min(...rings.map(([y]) => y));
    const row = ([y, rx, rz, fold]: [number, number, number, number], ring: number) =>
      Array.from({ length: around + 1 }, (_, i): Vec => {
        const a = ((i % around) / around) * Math.PI * 2;
        // Between an oval and a rectangle.
        const square = (v: number) => Math.sign(v) * Math.abs(v) ** 0.7;
        // Folds that wander a little as they fall, and a hem that dips where the cloth is heavier and rides up where it caught:
        // the same at every height and level at the foot, the sheets hung like organ pipes.
        const turn = shift + ring * 0.35;
        const wave = fold * (Math.sin(a * folds + turn) + 0.5 * Math.sin(a * 5 + shift * 2));
        const hem = y === low ? 0.035 * Math.sin(a * 2 + shift * 3) + 0.015 * Math.sin(a * 7 + shift) : 0;
        return [square(Math.cos(a)) * (rx + wave), Math.max(0.004, y + hem), square(Math.sin(a)) * (rz + wave)];
      });
    this.surface("cloth", rings.map(row), color);
  }

  /** Pleated cloth hanging in the local xy plane, from the left to the right edge. */
  pleats(from: number, to: number, top: number, bottom: number, color: string, depth = 0.03) {
    const count = Math.max(2, Math.round(Math.abs(to - from) / 0.14));
    const row = (y: number, sag: number) =>
      Array.from({ length: count * 6 + 1 }, (_, i): Vec => [from + ((to - from) * i) / (count * 6), y + sag * Math.sin(i), depth * Math.sin((i / 6) * Math.PI * 2)]);
    this.surface("cloth", [row(top, 0), row((top + bottom) / 2, 0), row(bottom, 0.01)], color);
  }

  /** Flat outline in the local xy plane, shown from both sides. */
  polygon(finish: Finish, points: [number, number][], color: string) {
    const triangles = earsOf(points);
    for (const facing of [1, -1]) {
      const data = new VertexData();
      data.positions = points.flatMap(([x, y]) => [x, y, 0]);
      data.normals = points.flatMap(() => [0, 0, facing]);
      data.uvs = points.flatMap(([x, y]) => [x / 3, y / 2.7]);
      data.indices = triangles.flatMap(([a, b, c]) => (facing > 0 ? [a, c, b] : [a, b, c]));
      this.add(finish, data, [0, 0, 0], color, 0);
    }
  }

  /** One picture, upright and facing local +z. */
  picture(finish: "art" | "mirror" | "mark", cell: number, center: Vec, width: number, height: number, spin = 0, color = "#ffffff") {
    const grid = finish === "mark" ? MARK_GRID : ART_GRID;
    const u = (cell % grid.columns) / grid.columns;
    const v = 1 - (Math.floor(cell / grid.columns) + 1) / grid.rows;
    const data = new VertexData();
    const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
    // A negative width is the picture mirrored: turned over, its face was away from the light, and black.
    const mirror = Math.sign(width) || 1;
    width = Math.abs(width);
    const [c, s] = [Math.cos(spin), Math.sin(spin)];
    // Marks that cross each at its own height off what they're on, half a millimetre apart: they all have the same pull toward
    // the eye (`zOffset`), and two crossing at one depth flickered through each other.
    const lift = finish === "mark" ? this.markLift(center, width, height) : 0;
    data.positions = corners.flatMap(([x, y]) => [x * width * c - y * height * s, x * width * s + y * height * c, lift]);
    data.normals = corners.flatMap(() => [0, 0, 1]);
    // Seen from +z, +x is on the left.
    const inset = 0.004;
    data.uvs = corners.flatMap(([x, y]) => [u + (0.5 - mirror * x * (1 - inset * 2)) / grid.columns, v + (0.5 + y * (1 - inset * 2)) / grid.rows]);
    data.indices = [0, 2, 1, 0, 3, 2];
    this.add(finish, data, center, color, 0);
  }

  /** The lowest step off its surface that no mark it crosses, facing the same way, is at. */
  private markLift(center: Vec, width: number, height: number) {
    const to = Matrix.Translation(...center).multiply(this.base);
    const r = Math.hypot(width, height) / 2 + 0.01;
    const at = Vector3.TransformCoordinates(Vector3.Zero(), to);
    const facing = Vector3.TransformNormal(new Vector3(0, 0, 1), to).normalize();
    const [min, max] = [at.subtractFromFloats(r, r, r), at.addInPlaceFromFloats(r, r, r)];
    const taken = new Set(marks.filter((m) => Vector3.Dot(m.facing, facing) > 0.99 && m.min.x <= max.x && m.max.x >= min.x && m.min.y <= max.y && m.max.y >= min.y && m.min.z <= max.z && m.max.z >= min.z).map((m) => m.step));
    let step = 0;
    while (taken.has(step) && step < 12) step++;
    marks.push({ min, max, facing, step });
    return step * 0.0005;
  }

  /**
   * Letters and figures in strokes, standing on the local xy plane and facing +z, centred on x, `height` tall and standing
   * `depth` proud of it: a door's number, a sign's word. Only what `STROKES` has; anything else is a gap.
   */
  lettering(finish: Finish, text: string, x: number, y: number, height: number, depth: number, color: string, thick = height * 0.14) {
    const wide = height * 0.6;
    const pitch = wide + height * 0.32;
    // Seen from in front, +x is on the left (`place`): read from there, they run toward -x.
    const left = x + (text.length * pitch - height * 0.32) / 2;
    // Where strokes cross, every other one stops short inside the other and stands a hair less proud: level, they flickered.
    let n = 0;
    [...text.toUpperCase()].forEach((char, i) => {
      for (const line of STROKES[char] ?? []) {
        for (let j = 0; j + 1 < line.length; j++, n++) {
          const [ax, ay] = [left - i * pitch - line[j][0] * height, y + line[j][1] * height];
          const [bx, by] = [left - i * pitch - line[j + 1][0] * height, y + line[j + 1][1] * height];
          const long = Math.hypot(bx - ax, by - ay);
          const [end, proud] = n % 2 ? [thick * 0.35, depth * 0.85] : [thick / 2, depth];
          this.place([(ax + bx) / 2, (ay + by) / 2, 0], 0, () => this.box(finish, [-long / 2 - end, -thick / 2, 0], [long / 2 + end, thick / 2, proud], color), 0, Math.atan2(by - ay, bx - ax));
        }
      }
    });
  }

  /** Lies flat, face up, with some of a texture on it. */
  sheet(finish: Finish, [x1, y, z1]: Vec, [x2, , z2]: Vec, [u1, v1]: [number, number], [u2, v2]: [number, number]) {
    const data = new VertexData();
    data.positions = [x1, y, z1, x2, y, z1, x2, y, z2, x1, y, z2];
    data.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
    data.uvs = [u1, v1, u2, v1, u2, v2, u1, v2];
    data.indices = [0, 1, 2, 0, 2, 3];
    this.add(finish, data, [0, 0, 0], "#ffffff", 0);
  }

  /** Turned, as on a lathe: how far up from `bottom`, and how wide it is there, from the foot of it. */
  lathe(finish: Finish, bottom: Vec, profile: [up: number, diameter: number][], color: string, sides = roundness(Math.max(...profile.map(([, d]) => d)))) {
    const data = new VertexData();
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    profile.forEach(([up, d], r) => {
      const [before, after] = [profile[Math.max(0, r - 1)], profile[Math.min(profile.length - 1, r + 1)]];
      // Square to the slope of it.
      const [rise, out] = [after[0] - before[0], (after[1] - before[1]) / 2];
      const size = Math.hypot(rise, out) || 1;
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const [x, z] = [Math.cos(a), Math.sin(a)];
        positions.push((x * d) / 2, up, (z * d) / 2);
        normals.push((x * rise) / size, -out / size, (z * rise) / size);
        uvs.push(up, i / sides / 2);
        if (r === 0 || i === sides) continue;
        const at = r * (sides + 1) + i;
        const under = at - sides - 1;
        indices.push(under, under + 1, at, under + 1, at + 1, at);
      }
    });
    // Open at an end, as a shade, a bucket or a vase is: its inside too, or it's seen through from above, as if half drawn.
    if (profile[0][1] > 0.001 || profile[profile.length - 1][1] > 0.001) {
      const count = positions.length / 3;
      positions.push(...positions);
      normals.push(...normals.map((n) => -n));
      uvs.push(...uvs);
      const outer = indices.length;
      for (let i = 0; i < outer; i += 3) indices.push(indices[i] + count, indices[i + 2] + count, indices[i + 1] + count);
    }
    Object.assign(data, { positions, normals, uvs, indices });
    this.add(finish, data, bottom, color);
  }

  /** Picture lying flat, its top toward local +z. */
  flat(finish: "art" | "mark", cell: number, at: Vec, width: number, depth: number, spin = 0, color = "#ffffff") {
    this.place(at, Math.PI, () => this.picture(finish, cell, [0, 0, 0], width, depth, spin, color), -Math.PI / 2);
  }

  /**
   * Draws at the origin what gives off a little light of its own rather than taking the lamps': a sign that's always lit, a
   * pilot flame, a machine's front. Its colour is what it gives off, in one mesh of its own for each kit, not a light: nothing
   * else is lit by it, it costs no light block, and it's seen in the dark.
   */
  glow(draw: (glowing: Kit) => void) {
    this.glowing ??= new Kit(this.scene, this.finishes);
    this.glowing.base = this.base;
    draw(this.glowing);
  }

  private glowing?: Kit;

  /** Makes meshes of what's been drawn since last time, lit by the given rooms' lamps. */
  build(rooms: Room[], walls: Partial<Record<"wall" | "siding", StandardMaterial>> = {}) {
    const glows = this.glowing?.batches.size ? this.glowing.buildGlow(rooms) : [];
    return [...this.buildLit(rooms, walls), ...glows];
  }

  /** What `glow` drew, by its vertex colours alone: `Kit.add` gives every point its colour, which here is all there is. */
  private buildGlow(rooms: Room[]) {
    const meshes = this.buildLit(rooms, {}, false);
    let material = glowMaterials.get(this.scene);
    if (!material) {
      material = new StandardMaterial("glow", this.scene);
      material.disableLighting = true;
      material.diffuseColor = Color3.Black();
      material.specularColor = Color3.Black();
      material.emissiveColor = Color3.White();
      glowMaterials.set(this.scene, material);
    }
    for (const mesh of meshes) {
      mesh.name = "detail-glow";
      mesh.material = material;
      mesh.receiveShadows = false;
    }
    return meshes;
  }

  private buildLit(rooms: Room[], walls: Partial<Record<"wall" | "siding", StandardMaterial>>, isTold = true) {
    const batches = [...this.batches];
    this.batches.clear();
    const meshes = batches.map(([finish, batch]) => {
      const mesh = new Mesh(`detail-${finish}`, this.scene);
      const data = new VertexData();
      Object.assign(data, batch);
      data.applyToMesh(mesh);
      mesh.material = finish === "wall" || finish === "siding" ? walls[finish]! : this.finishes[finish];
      mesh.receiveShadows = true;
      mesh.isPickable = false;
      for (const room of rooms) room.light.includedOnlyMeshes.push(mesh);
      return mesh;
    });
    if (isTold) Kit.onBuilt?.(meshes.map((mesh, i) => ({ mesh, finish: batches[i][0], batch: batches[i][1], rooms })));
    return meshes;
  }

  /**
   * A model made ahead of time (`models.ts`), at the origin, each finish of it in a colour. Its own colours shade that.
   * `mirrored`, left for right.
   */
  model(name: ModelName, colors: Partial<Record<Finish, string>>, mirrored = false) {
    for (const part of modelParts(name)) {
      const finish = part.finish as Finish;
      const flip = (values: number[]) => (mirrored ? values.map((v, i) => (i % 3 === 0 ? -v : v)) : [...values]);
      const indices = mirrored ? part.indices.map((_, i, all) => all[i - (i % 3) + [0, 2, 1][i % 3]]) : [...part.indices];
      const data = Object.assign(new VertexData(), { positions: flip(part.positions), normals: flip(part.normals), uvs: [...part.uvs], indices });
      this.add(finish, data, [0, 0, 0], colors[finish] ?? "#ffffff", 0.08, part.colors);
    }
  }

  /** `vary` is how much brightness differs from shape to shape. `shades`, four to a point, darken the colour point by point. */
  private add(finish: Finish, data: VertexData, at: Vec, color: string, vary = 0.08, shades?: number[]) {
    data.transform(Matrix.Translation(...at).multiply(this.base));
    const batch = this.batches.get(finish) ?? { positions: [], normals: [], uvs: [], colors: [], indices: [] };
    this.batches.set(finish, batch);
    const offset = batch.positions.length / 3;
    const tint = Color3.FromHexString(color).scale(1 + (Math.random() - 0.5) * 2 * vary);
    const positions = data.positions as number[];
    if (finish !== "wall" && finish !== "siding") {
      const min: Vec = [Infinity, Infinity, Infinity];
      const max: Vec = [-Infinity, -Infinity, -Infinity];
      positions.forEach((p, i) => {
        min[i % 3] = Math.min(min[i % 3], p);
        max[i % 3] = Math.max(max[i % 3], p);
      });
      this.shapes.push({ min, max });
    }
    for (const i of data.indices as number[]) batch.indices.push(i + offset);
    for (const p of positions) batch.positions.push(p);
    for (const n of data.normals as number[]) batch.normals.push(n);
    for (const uv of data.uvs as number[]) batch.uvs.push(uv);
    if (shades) for (let i = 0; i < positions.length / 3; i++) batch.colors.push(tint.r * shades[i * 4], tint.g * shades[i * 4 + 1], tint.b * shades[i * 4 + 2], 1);
    else for (let i = 0; i < positions.length / 3; i++) batch.colors.push(tint.r, tint.g, tint.b, 1);
  }
}

/** Each letter as lines through points, 0.6 wide and 1 high. */
const O = [[0, 0], [0.6, 0], [0.6, 1], [0, 1], [0, 0]];
const STROKES: Record<string, number[][][]> = {
  "0": [O],
  "1": [[[0.15, 0.82], [0.32, 1], [0.32, 0]], [[0.12, 0], [0.5, 0]]],
  "2": [[[0, 1], [0.6, 1], [0.6, 0.5], [0, 0.5], [0, 0], [0.6, 0]]],
  "3": [[[0, 1], [0.6, 1], [0.6, 0], [0, 0]], [[0.15, 0.5], [0.6, 0.5]]],
  "4": [[[0, 1], [0, 0.45], [0.6, 0.45]], [[0.45, 1], [0.45, 0]]],
  "5": [[[0.6, 1], [0, 1], [0, 0.55], [0.6, 0.55], [0.6, 0], [0, 0]]],
  "6": [[[0.6, 1], [0, 1], [0, 0], [0.6, 0], [0.6, 0.5], [0, 0.5]]],
  "7": [[[0, 1], [0.6, 1], [0.25, 0]]],
  "8": [O, [[0, 0.5], [0.6, 0.5]]],
  "9": [[[0.6, 0.5], [0, 0.5], [0, 1], [0.6, 1], [0.6, 0], [0, 0]]],
  ":": [[[0.27, 0.22], [0.33, 0.22]], [[0.27, 0.72], [0.33, 0.72]]],
  A: [[[0, 0], [0.3, 1], [0.6, 0]], [[0.12, 0.38], [0.48, 0.38]]],
  C: [[[0.6, 1], [0, 1], [0, 0], [0.6, 0]]],
  D: [[[0, 0], [0, 1], [0.4, 1], [0.6, 0.75], [0.6, 0.25], [0.4, 0], [0, 0]]],
  E: [[[0.6, 1], [0, 1], [0, 0], [0.6, 0]], [[0, 0.5], [0.45, 0.5]]],
  F: [[[0.6, 1], [0, 1], [0, 0]], [[0, 0.5], [0.45, 0.5]]],
  G: [[[0.6, 1], [0, 1], [0, 0], [0.6, 0], [0.6, 0.45], [0.32, 0.45]]],
  H: [[[0, 0], [0, 1]], [[0.6, 0], [0.6, 1]], [[0, 0.5], [0.6, 0.5]]],
  I: [[[0.3, 0], [0.3, 1]]],
  K: [[[0, 0], [0, 1]], [[0.6, 1], [0, 0.45], [0.6, 0]]],
  L: [[[0, 1], [0, 0], [0.6, 0]]],
  M: [[[0, 0], [0, 1], [0.3, 0.5], [0.6, 1], [0.6, 0]]],
  N: [[[0, 0], [0, 1], [0.6, 0], [0.6, 1]]],
  O: [O],
  P: [[[0, 0], [0, 1], [0.6, 1], [0.6, 0.5], [0, 0.5]]],
  R: [[[0, 0], [0, 1], [0.6, 1], [0.6, 0.5], [0, 0.5]], [[0.25, 0.5], [0.6, 0]]],
  S: [[[0.6, 1], [0, 1], [0, 0.5], [0.6, 0.5], [0.6, 0], [0, 0]]],
  T: [[[0, 1], [0.6, 1]], [[0.3, 1], [0.3, 0]]],
  U: [[[0, 1], [0, 0], [0.6, 0], [0.6, 1]]],
  V: [[[0, 1], [0.3, 0], [0.6, 1]]],
  W: [[[0, 1], [0.15, 0], [0.3, 0.55], [0.45, 0], [0.6, 1]]],
  X: [[[0, 0], [0.6, 1]], [[0, 1], [0.6, 0]]],
  Y: [[[0, 1], [0.3, 0.5], [0.6, 1]], [[0.3, 0.5], [0.3, 0]]],
};

/** One material for everything that glows in a scene: each glows in its own vertex colours. */
const glowMaterials = new WeakMap<Scene, StandardMaterial>();

/** Stretches a box's texture over it by where it is, `metres` to the tile. For floors and ceilings. */
export function mapFlat(mesh: Mesh, metres: number) {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  const uvs: number[] = [];
  for (let i = 0; i < positions.length; i += 3) uvs.push((positions[i] + mesh.position.x) / metres, (positions[i + 2] + mesh.position.z) / metres);
  mesh.setVerticesData(VertexBuffer.UVKind, uvs);
}
