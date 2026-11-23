import { Color3, MeshBuilder, PointLight, Scene, StandardMaterial, Vector3, type AbstractMesh, type Mesh } from "@babylonjs/core";
import { Flicker, type Clock } from "./clock";

const HEIGHT = 2.7;
const DOOR_HEIGHT = 2.1;
const THICK = 0.2;
const LAMP_INTENSITY = 0.55;

export type RoomName = "hallway" | "bathroom" | "bedroom" | "living room" | "kitchen";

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

/** Two rooms joined at a point. Doors sit on all of these except the living room/kitchen archway. */
export interface Link {
  rooms: [Room, Room];
  point: Vector3;
}

export interface DoorSpec extends Link {
  x: number;
  /** Near edge of the 1 m doorway, and the hinge. */
  z: number;
  /** Which way the door swings along x. */
  side: 1 | -1;
}

export interface House {
  rooms: Record<RoomName, Room>;
  links: Link[];
  doors: DoorSpec[];
  meshes: Mesh[];
}

/** Units are metres. The hallway runs along +z; bathroom and bedroom on its left, living room and kitchen on its right. */
export function buildHouse(scene: Scene, clock: Clock): House {
  const material = (name: string, color: string) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.specularColor = Color3.Black();
    return m;
  };
  const wallMat = material("wall", "#8d8a80");
  const floorMat = material("floor", "#5a4a3c");
  const furnitureMat = material("furniture", "#6b5a4a");

  const hall = new Room(scene, clock, "hallway", -1, 1, 0, 10);
  const bath = new Room(scene, clock, "bathroom", -5, -1.2, 0, 3.8);
  const bed = new Room(scene, clock, "bedroom", -5, -1.2, 4, 10);
  const living = new Room(scene, clock, "living room", 1.2, 6.5, 0, 5);
  const kitchen = new Room(scene, clock, "kitchen", 1.2, 6.5, 5.2, 10);
  const rooms = { hallway: hall, bathroom: bath, bedroom: bed, "living room": living, kitchen };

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
  const wall = (x1: number, z1: number, x2: number, z2: number, litBy: Room[], y1 = 0) =>
    box("wall", [x1, y1, z1], [x2, HEIGHT, z2], wallMat, litBy);
  const furniture = (room: Room, name: string, from: Corner, to: Corner) => {
    box(name, from, to, furnitureMat, [room]);
    room.obstacles.push({ minX: from[0], maxX: to[0], minZ: from[2], maxZ: to[2] });
  };

  for (const r of Object.values(rooms)) {
    const m = THICK / 2;
    box("floor", [r.minX - m, -THICK, r.minZ - m], [r.maxX + m, 0, r.maxZ + m], floorMat, [r]);
    box("ceiling", [r.minX - m, HEIGHT, r.minZ - m], [r.maxX + m, HEIGHT + THICK, r.maxZ + m], wallMat, [r]);
  }

  const doors: DoorSpec[] = [];
  /** Hallway side wall from z1 to z2 with a doorway starting at doorZ. */
  const sideWall = (side: 1 | -1, z1: number, z2: number, doorZ: number, room: Room) => {
    const [x1, x2] = side === 1 ? [1, 1 + THICK] : [-1 - THICK, -1];
    wall(x1, z1, x2, doorZ, [hall, room]);
    wall(x1, doorZ + 1, x2, z2, [hall, room]);
    wall(x1, doorZ, x2, doorZ + 1, [hall, room], DOOR_HEIGHT);
    const x = (x1 + x2) / 2;
    doors.push({ rooms: [hall, room], point: new Vector3(x, 0, doorZ + 0.5), x, z: doorZ, side });
  };

  wall(-1 - THICK, -THICK, 1 + THICK, 0, [hall]);
  wall(-1 - THICK, 10, 1 + THICK, 10 + THICK, [hall]);
  sideWall(-1, 0, 3.9, 1.5, bath);
  sideWall(-1, 3.9, 10, 6, bed);
  sideWall(1, 0, 5.1, 2, living);
  sideWall(1, 5.1, 10, 7.5, kitchen);

  wall(-5 - THICK, -THICK, -5, 3.9, [bath]);
  wall(-5, -THICK, -1 - THICK, 0, [bath]);
  wall(-5, 3.8, -1 - THICK, 4, [bath, bed]);
  wall(-5 - THICK, 3.9, -5, 10 + THICK, [bed]);
  wall(-5, 10, -1 - THICK, 10 + THICK, [bed]);

  wall(6.5, -THICK, 6.5 + THICK, 5.1, [living]);
  wall(1 + THICK, -THICK, 6.5, 0, [living]);
  wall(1 + THICK, 5, 3.3, 5.2, [living, kitchen]);
  wall(4.5, 5, 6.5, 5.2, [living, kitchen]);
  wall(3.3, 5, 4.5, 5.2, [living, kitchen], DOOR_HEIGHT);
  wall(6.5, 5.1, 6.5 + THICK, 10 + THICK, [kitchen]);
  wall(1 + THICK, 10, 6.5, 10 + THICK, [kitchen]);

  furniture(hall, "cabinet", [0.6, 0, 4.2], [1, 0.9, 5.4]);
  furniture(bath, "tub", [-5, 0, 0], [-4.2, 0.6, 1.7]);
  furniture(bath, "sink", [-3.4, 0, 3.35], [-2.7, 0.85, 3.8]);
  furniture(bed, "bed", [-5, 0, 8], [-3, 0.5, 10]);
  furniture(bed, "nightstand", [-2.9, 0, 9.5], [-2.4, 0.55, 10]);
  furniture(bed, "wardrobe", [-5, 0, 4], [-4.4, 2, 5.2]);
  furniture(living, "sofa", [5.6, 0, 1.2], [6.5, 0.8, 3.4]);
  furniture(living, "coffee-table", [3.8, 0, 1.9], [4.9, 0.45, 2.7]);
  furniture(living, "radio-table", [1.9, 0, 4.5], [2.9, 0.8, 5]);
  furniture(kitchen, "counter", [5.9, 0, 5.4], [6.5, 0.9, 9]);
  furniture(kitchen, "table", [3.2, 0, 6.9], [4.6, 0.75, 8.1]);

  const archway: Link = { rooms: [living, kitchen], point: new Vector3(3.9, 0, 5.1) };
  return { rooms, links: [...doors, archway], doors, meshes };
}

/** Movable things can end up in any room, so every lamp has to light them. */
export function lightEverywhere(rooms: Room[], mesh: AbstractMesh) {
  for (const room of rooms) room.light.includedOnlyMeshes.push(mesh);
  if (mesh.material instanceof StandardMaterial) mesh.material.maxSimultaneousLights = rooms.length + 2;
}
