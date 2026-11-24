import { Color3, MeshBuilder, PointLight, Scene, StandardMaterial, Vector3, type AbstractMesh, type Mesh } from "@babylonjs/core";
import { Flicker, type Clock } from "./clock";

const HEIGHT = 2.7;
const DOOR_HEIGHT = 2.1;
const THICK = 0.2;
const SILL = 0.95;
const LAMP_INTENSITY = 0.55;

export type RoomName =
  | "hallway"
  | "back hall"
  | "study"
  | "living room"
  | "kitchen"
  | "utility room"
  | "bathroom"
  | "bedroom";

export class Room {
  lit = false;
  readonly light: PointLight;
  readonly flicker: Flicker;
  /** Furniture footprints, so things don't appear inside them. */
  readonly obstacles: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];

  constructor(
    scene: Scene,
    clock: Clock,
    readonly name: RoomName,
    readonly minX: number,
    readonly maxX: number,
    readonly minZ: number,
    readonly maxZ: number,
  ) {
    this.light = new PointLight(`${name}-light`, new Vector3((minX + maxX) / 2, HEIGHT - 0.3, (minZ + maxZ) / 2), scene);
    this.light.diffuse = new Color3(1, 0.82, 0.6);
    this.light.range = 8;
    this.flicker = new Flicker(clock, () => this.applyLight());
    this.applyLight();
  }

  setLit(lit: boolean) {
    this.lit = lit;
    this.applyLight();
  }

  /** By default room edges meet in the middle of their shared wall, so doorways belong to one side or the other. */
  contains(p: Vector3, m = THICK / 2) {
    return p.x >= this.minX - m && p.x < this.maxX + m && p.z >= this.minZ - m && p.z < this.maxZ + m;
  }

  isClear(p: Vector3, margin = 0.4) {
    const inside =
      p.x > this.minX + margin && p.x < this.maxX - margin && p.z > this.minZ + margin && p.z < this.maxZ - margin;
    const blocked = this.obstacles.some(
      (o) => p.x > o.minX - margin && p.x < o.maxX + margin && p.z > o.minZ - margin && p.z < o.maxZ + margin,
    );
    return inside && !blocked;
  }

  randomPoint() {
    const p = new Vector3();
    for (let i = 0; i < 50; i++) {
      p.x = this.minX + Math.random() * (this.maxX - this.minX);
      p.z = this.minZ + Math.random() * (this.maxZ - this.minZ);
      if (this.isClear(p)) break;
    }
    return p;
  }

  private applyLight() {
    // Zero intensity rather than setEnabled, which would recompile shaders on every flicker.
    this.light.intensity = this.lit ? LAMP_INTENSITY * this.flicker.level : 0;
  }
}

/** Two rooms joined at a point: a door, or an open archway. */
export interface Link {
  rooms: [Room, Room];
  point: Vector3;
}

export interface DoorSpec extends Link {
  /** For notes and orders, such as "kitchen door". */
  name: string;
  /** Hinge position, at the low end of the 1 m doorway. */
  x: number;
  z: number;
  /** Angle about y when shut. */
  shutAngle: number;
  /** Which way it opens: 1 turns clockwise seen from above. */
  turn: 1 | -1;
}

export interface WindowSpec {
  room: Room;
  /** Middle of the opening, in the middle of the wall. */
  x: number;
  z: number;
  width: number;
  sill: number;
  top: number;
  /** Unit vector into the room. */
  inward: Vector3;
}

export interface House {
  rooms: Record<RoomName, Room>;
  links: Link[];
  doors: DoorSpec[];
  /** Kept out of `doors` and `links`: it doesn't join two rooms, and the ghost doesn't use it. */
  frontDoor: DoorSpec;
  windows: WindowSpec[];
  meshes: Mesh[];
}

/**
 * Units are metres. Seen from above, with +z up and +x right; "d" is a door:
 *
 *     +---------+----------+---------+----------+
 *     |         | bathroom | utility |          |
 *     |         d          |         d          |
 *     | bedroom +-------d--+---------+ kitchen  |
 *     |         d back hall          d          |
 *     +---------+----------+         +---    ---+
 *               |          |         |          |
 *               |  study   | hallway d  living  |
 *               |          d         |   room   |
 *               +----------+--front--+----------+
 */
export function buildHouse(scene: Scene, clock: Clock): House {
  const material = (name: string, color: string) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.specularColor = Color3.Black();
    return m;
  };
  const wallMat = material("wall", "#8d8a80");
  wallMat.maxSimultaneousLights = 5; // a lamp on each side, the flashlight, the moon and ambient
  const floorMat = material("floor", "#5a4a3c");
  const furnitureMat = material("furniture", "#6b5a4a");
  const porchMat = material("porch", "#6e6a62");

  const hall = new Room(scene, clock, "hallway", -1, 1, 0, 7);
  const back = new Room(scene, clock, "back hall", -5, -1.2, 5.2, 7);
  const study = new Room(scene, clock, "study", -5, -1.2, 0, 5);
  const living = new Room(scene, clock, "living room", 1.2, 6.5, 0, 5);
  const kitchen = new Room(scene, clock, "kitchen", 1.2, 6.5, 5.2, 10.2);
  const utility = new Room(scene, clock, "utility room", -1, 1, 7.2, 10.2);
  const bath = new Room(scene, clock, "bathroom", -5, -1.2, 7.2, 10.2);
  const bed = new Room(scene, clock, "bedroom", -9.4, -5.2, 4.6, 10.2);
  const rooms = {
    hallway: hall,
    "back hall": back,
    study,
    "living room": living,
    kitchen,
    "utility room": utility,
    bathroom: bath,
    bedroom: bed,
  };

  const meshes: Mesh[] = [];

  type Corner = [number, number, number];
  /** Solid box spanning two opposite corners, lit by the lamps of the given rooms. */
  const box = (name: string, [x1, y1, z1]: Corner, [x2, y2, z2]: Corner, mat: StandardMaterial, litBy: Room[]) => {
    const mesh = MeshBuilder.CreateBox(name, { width: x2 - x1, height: y2 - y1, depth: z2 - z1 }, scene);
    mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    mesh.material = mat;
    mesh.checkCollisions = true;
    mesh.receiveShadows = true;
    mesh.computeWorldMatrix(true); // item physics reads these bounds, possibly before the first render
    for (const room of litBy) room.light.includedOnlyMeshes.push(mesh);
    meshes.push(mesh);
  };
  // Lamps cast no shadows, so walls are split at room borders to stop light leaking between rooms.
  const wall = (x1: number, z1: number, x2: number, z2: number, litBy: Room[], y1 = 0, y2 = HEIGHT) =>
    box("wall", [x1, y1, z1], [x2, y2, z2], wallMat, litBy);
  const furniture = (room: Room, name: string, from: Corner, to: Corner) => {
    box(name, from, to, furnitureMat, [room]);
    room.obstacles.push({ minX: from[0], maxX: to[0], minZ: from[2], maxZ: to[2] });
  };

  for (const r of Object.values(rooms)) {
    const m = THICK / 2;
    box("floor", [r.minX - m, -THICK, r.minZ - m], [r.maxX + m, 0, r.maxZ + m], floorMat, [r]);
    box("ceiling", [r.minX - m, HEIGHT, r.minZ - m], [r.maxX + m, HEIGHT + THICK, r.maxZ + m], wallMat, [r]);
  }

  const links: Link[] = [];
  const doors: DoorSpec[] = [];
  type Opening = { from: number; to: number; door?: { name: string; turn: 1 | -1 } };
  /** Wall between two rooms, running along an axis. `at` is its low face on the other axis. */
  const divider = (along: "x" | "z", at: number, from: number, to: number, between: [Room, Room], opening?: Opening) => {
    const piece = (a: number, b: number, y1 = 0) =>
      along === "z" ? wall(at, a, at + THICK, b, between, y1) : wall(a, at, b, at + THICK, between, y1);
    if (!opening) return piece(from, to);
    piece(from, opening.from);
    piece(opening.to, to);
    piece(opening.from, opening.to, DOOR_HEIGHT);

    const middle = at + THICK / 2;
    const place = (p: number) => (along === "z" ? new Vector3(middle, 0, p) : new Vector3(p, 0, middle));
    const link: Link = { rooms: between, point: place((opening.from + opening.to) / 2) };
    if (!opening.door) {
      links.push(link);
      return;
    }
    const { x, z } = place(opening.from);
    const door: DoorSpec = { ...link, ...opening.door, x, z, shutAngle: along === "z" ? 0 : Math.PI / 2 };
    links.push(door);
    doors.push(door);
  };

  divider("z", -1.2, 0, 5.1, [hall, study], { from: 1.5, to: 2.5, door: { name: "study door", turn: -1 } });
  divider("z", -1.2, 5.1, 7.1, [hall, back], { from: 5.4, to: 6.8 });
  divider("z", -1.2, 7.1, 10.2, [bath, utility]);
  divider("z", 1, 0, 5.1, [hall, living], { from: 2, to: 3, door: { name: "living room door", turn: 1 } });
  divider("z", 1, 5.1, 7.1, [hall, kitchen], { from: 5.6, to: 6.6, door: { name: "kitchen door", turn: 1 } });
  divider("z", 1, 7.1, 10.2, [kitchen, utility], { from: 8, to: 9, door: { name: "utility room door", turn: 1 } });
  divider("z", -5.2, 4.4, 5.1, [study, bed]);
  divider("z", -5.2, 5.1, 7.1, [back, bed], { from: 5.6, to: 6.6, door: { name: "bedroom door", turn: -1 } });
  divider("z", -5.2, 7.1, 10.2, [bath, bed], {
    from: 8,
    to: 9,
    door: { name: "door between the bedroom and bathroom", turn: -1 },
  });
  divider("x", 5, -5, -1.2, [study, back]);
  divider("x", 5, 1.2, 6.5, [living, kitchen], { from: 3.3, to: 4.5 });
  divider("x", 7, -5, -1.2, [back, bath], { from: -2.6, to: -1.6, door: { name: "bathroom door", turn: -1 } });
  divider("x", 7, -1, 1, [hall, utility]);

  const windows: WindowSpec[] = [];
  /** Outside wall of one room, with at most one window. `at` is its low face, as for dividers. */
  const outer = (along: "x" | "z", at: number, from: number, to: number, room: Room, gap?: { from: number; to: number; sill?: number }) => {
    const piece = (a: number, b: number, y1 = 0, y2 = HEIGHT) =>
      along === "z" ? wall(at, a, at + THICK, b, [room], y1, y2) : wall(a, at, b, at + THICK, [room], y1, y2);
    if (!gap) return piece(from, to);
    const { sill = SILL } = gap;
    piece(from, gap.from);
    piece(gap.to, to);
    piece(gap.from, gap.to, 0, sill);
    piece(gap.from, gap.to, DOOR_HEIGHT);

    const across = at + THICK / 2;
    const middle = (gap.from + gap.to) / 2;
    const [x, z] = along === "z" ? [across, middle] : [middle, across];
    const inward = along === "z" ? new Vector3(Math.sign(room.minX - x), 0, 0) : new Vector3(0, 0, Math.sign(room.minZ - z));
    windows.push({ room, x, z, width: gap.to - gap.from, sill, top: DOOR_HEIGHT, inward });
  };

  outer("x", -THICK, -5.2, -1.1, study, { from: -3.2, to: -1.9 });
  wall(-1.1, -THICK, -0.5, 0, [hall]);
  wall(0.5, -THICK, 1.1, 0, [hall]);
  wall(-0.5, -THICK, 0.5, 0, [hall], DOOR_HEIGHT);
  outer("x", -THICK, 1.1, 6.7, living, { from: 4, to: 5.4 });
  outer("z", 6.5, 0, 5.1, living, { from: 3.6, to: 4.7 });
  outer("z", 6.5, 5.1, 10.4, kitchen, { from: 6.4, to: 7.8 });
  outer("x", 10.2, 1.1, 6.5, kitchen, { from: 3, to: 4.2 });
  outer("x", 10.2, -1.1, 1.1, utility);
  outer("x", 10.2, -5.1, -1.1, bath, { from: -2.3, to: -1.6, sill: 1.4 });
  outer("x", 10.2, -9.6, -5.1, bed);
  outer("z", -9.6, 4.4, 10.2, bed, { from: 4.95, to: 6.15 });
  outer("x", 4.4, -9.4, -5.2, bed, { from: -6.7, to: -5.7 });
  outer("z", -5.2, 0, 4.4, study, { from: 1.1, to: 2.3 });

  // Opens inward. Outdoors counts as the hallway, so that's on both sides of it.
  const doorway = new Vector3(0, 0, -THICK / 2);
  const frontDoor: DoorSpec = { name: "front door", rooms: [hall, hall], point: doorway, x: -0.5, z: doorway.z, shutAngle: Math.PI / 2, turn: -1 };
  box("porch", [-1.3, -THICK, -1.7], [1.3, 0, -THICK / 2], porchMat, []);
  box("porch", [-0.8, -THICK, -2], [0.8, -0.075, -1.7], porchMat, []); // a step up from the yard

  // The tall pieces that stick out into rooms are there to break up sightlines.
  furniture(hall, "cabinet", [0.6, 0, 3.6], [1, 0.9, 4.8]);
  furniture(back, "linen-cupboard", [-4.6, 0, 6.5], [-3.7, 2, 7]);
  furniture(study, "bookshelf", [-3.5, 0, 3.4], [-3.15, 2, 5]);
  furniture(study, "desk", [-5, 0, 0.9], [-4.3, 0.75, 2.5]);
  furniture(study, "armchair", [-2.2, 0, 4.2], [-1.4, 0.8, 5]);
  furniture(living, "bookcase", [2.9, 0, 0], [3.2, 2, 1.3]);
  furniture(living, "sofa", [5.6, 0, 1.2], [6.5, 0.8, 3.4]);
  furniture(living, "coffee-table", [3.8, 0, 1.9], [4.9, 0.45, 2.7]);
  furniture(living, "radio-table", [1.9, 0, 4.5], [2.9, 0.8, 5]);
  furniture(kitchen, "counter", [5.9, 0, 5.4], [6.5, 0.9, 9]);
  furniture(kitchen, "fridge", [5.8, 0, 9.1], [6.5, 1.8, 9.8]);
  furniture(kitchen, "table", [3.2, 0, 6.9], [4.6, 0.75, 8.1]);
  furniture(utility, "washer", [-1, 0, 9.5], [-0.35, 0.85, 10.2]);
  furniture(utility, "dryer", [-0.3, 0, 9.5], [0.35, 0.85, 10.2]);
  furniture(utility, "shelf", [-1, 0, 7.2], [-0.6, 2, 8.4]);
  furniture(bath, "tub", [-4.6, 0, 9.4], [-2.9, 0.6, 10.2]);
  furniture(bath, "screen", [-2.85, 0, 9.1], [-2.75, 1.9, 10.2]);
  furniture(bath, "sink", [-1.65, 0, 8.6], [-1.2, 0.85, 9.3]);
  furniture(bed, "bed", [-9.4, 0, 6.5], [-7.4, 0.5, 8.3]);
  furniture(bed, "nightstand", [-9.4, 0, 8.4], [-8.9, 0.55, 8.9]);
  furniture(bed, "wardrobe", [-7.6, 0, 4.6], [-7, 2, 5.9]);
  furniture(bed, "dresser", [-7.8, 0, 9.7], [-6.5, 0.9, 10.2]);

  return { rooms, links, doors, frontDoor, windows, meshes };
}

/**
 * Lights something movable with the lamp of the room it's in, or none outdoors. Call again whenever it may have
 * changed rooms.
 * Lighting it with every lamp instead stops working at nine rooms: graphics cards only promise 12 uniform blocks.
 */
export function lightIn(current: Room | null, rooms: Room[], mesh: AbstractMesh) {
  for (const room of rooms) {
    const { light } = room;
    const index = light.includedOnlyMeshes.indexOf(mesh);
    if (room === current && index < 0) light.includedOnlyMeshes.push(mesh);
    if (room !== current && index >= 0) light.includedOnlyMeshes.splice(index, 1);
  }
}
