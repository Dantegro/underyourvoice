import { Vector3 } from "./babylon";
import type { Door } from "./door";
import { chair, scratchedOut, turnedToWall } from "./furniture";
import type { Ghost } from "./ghost";
import type { ActionName } from "./ghostActions";
import type { Room } from "./house";
import { Kit, type Picture, type Vec } from "./kit";
import { floorAt } from "./rugs";
import { ART, MARK } from "./textures";
import type { World } from "./world";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

const COUNT = { min: 10, max: 13 };
/** Signs of a haunting the ghost doesn't have still turn up, so that no single one proves anything. */
const MISLEADING = 1;
/** Each kind gets less likely every time it's used. */
const REPEAT = 0.45;
/** How much likelier signs are around its favorite room: there and in the rooms next to it alike, so they don't single it out. */
const AROUND = 1.8;
const SHEET = "#b3ad9c";
const TRIES = 150;

interface Sign {
  name: string;
  /** How well it fits each haunting. Unlisted ones are `MISLEADING`. */
  fits: Partial<Record<Ghost["haunting"]["name"], number>>;
  /** The habit it's left by, if any. */
  habit?: ActionName;
  /** Overrides `AROUND`. */
  around?: number;
  /** Leaves it somewhere in the room. False when there's no place for it. */
  leave(s: Scene, room: Room): boolean;
}

/** What's left of what the ghost has been doing here. Likelier to fit this ghost than not, and different every visit. */
export function leaveSigns(world: World, ghost: Ghost) {
  const { house } = world;
  const scene = new Scene(world);
  const near = new Set([ghost.favorite, ...house.links.filter((l) => l.rooms.includes(ghost.favorite)).flatMap((l) => l.rooms)]);
  const { name, likes } = ghost.haunting;
  const weights = SIGNS.map(({ fits, habit }) => (fits[name] ?? MISLEADING) * (habit ? (likes[habit] ?? 1) : 1));

  const count = Math.round(rand(COUNT.min, COUNT.max));
  for (let left = count, tries = 0; left > 0 && tries < 100; tries++) {
    const index = weighted(weights);
    const sign = SIGNS[index];
    const room = world.rooms[weighted(world.rooms.map((r) => (near.has(r) ? (sign.around ?? AROUND) : 1)))];
    if (!sign.leave(scene, room)) continue;
    weights[index] *= REPEAT;
    left--;
  }
}

function weighted(weights: number[]) {
  let left = Math.random() * weights.reduce((a, b) => a + b, 0);
  return Math.max(0, weights.findIndex((w) => (left -= w) <= 0));
}

/** How far a door opens, in radians. */
const DOOR_OPENS = 1.75;

/** Moves a point in from the walls, so that something round and this wide doesn't run past them. */
export function keepIn(room: Room, p: Vector3, size: number) {
  const inside = (v: number, min: number, max: number) => Math.max(min + size / 2, Math.min(max - size / 2, v));
  return new Vector3(inside(p.x, room.minX, room.maxX), p.y, inside(p.z, room.minZ, room.maxZ));
}

/** Finds places for signs that aren't already taken. */
export class Scene {
  private used = new Set<Picture | Door>();

  constructor(readonly world: World) {}

  kit(room: Room) {
    return this.world.house.kits.get(room)!;
  }

  /** Draws on a bare patch of wall, centred on `y`, with local z = 0 as its face. `inReach` is for what has to be walked up to, and `unless` rules places out. */
  onWall(room: Room, width: number, height: number, y: number, draw: (k: Kit) => void, { inCorner = false, inReach = false, unless = (_: Vector3): boolean => false } = {}) {
    const kit = this.kit(room);
    for (let i = 0; i < TRIES; i++) {
      const side = pick(["south", "north", "west", "east"] as const);
      const alongX = side === "south" || side === "north";
      const [min, max] = alongX ? [room.minX, room.maxX] : [room.minZ, room.maxZ];
      const margin = width / 2 + 0.05;
      if (max - min < 2 * margin) continue;
      const along = inCorner ? pick([min + margin, max - margin]) : rand(min + margin, max - margin);
      const face = { south: room.minZ, north: room.maxZ, west: room.minX, east: room.maxX }[side];
      const inward = side === "south" || side === "west" ? 1 : -1;
      /** A point by how far along the wall, how high, and how far out of it. */
      const at = (p: number, h: number, out: number): Vec => (alongX ? [p, h, face + inward * out] : [face + inward * out, h, p]);

      const corners: Vec[] = [-1, 1].flatMap((a) => [-1, 1].map((b): Vec => at(along + (a * width) / 2, y + (b * height) / 2, -0.05)));
      if (inReach && !room.isClear(Vector3.FromArray(at(along, 0, 0.6)), 0.25)) continue;
      const isWall = [...corners, at(along, y, -0.05)].every((p) => this.inWall(p));
      if (!isWall) continue;
      // Anything drawn on it or against it, down to the skirting. The paper itself doesn't reach past the face.
      const [a, b] = [at(along - width / 2, y - height / 2, 0.003), at(along + width / 2, y + height / 2, 0.12)];
      const taken = kit.shapes.some((s) => [0, 1, 2].every((n) => s.max[n] > Math.min(a[n], b[n]) && s.min[n] < Math.max(a[n], b[n])));
      if (taken) continue;
      const middle = Vector3.FromArray(at(along, y, 0));
      if ([-0.5, 0, 0.5].some((a) => unless(Vector3.FromArray(at(along + a * width, y, 0.05))))) continue;
      const { windows, switches } = this.world;
      const crowded =
        windows.some((w) => w.spec.room === room && Vector3.Distance(w.center, middle) < w.spec.width / 2 + width / 2 + 0.45) ||
        switches.some((s) => Vector3.Distance(s.mesh.position, middle) < Math.max(width, height) / 2 + 0.15);
      if (crowded) continue;

      const yaw = { south: 0, north: Math.PI, west: Math.PI / 2, east: -Math.PI / 2 }[side];
      kit.place(at(along, 0, 0), yaw, () => draw(kit));
      return true;
    }
    return false;
  }

  /** Something that reaches this far from there is out of the way of every door as it swings. */
  clearOfDoors(at: Vector3, reach: number) {
    const { doors, frontDoor } = this.world;
    return [...doors, frontDoor].every(({ spec }) => {
      for (let turned = 0; turned <= DOOR_OPENS; turned += 0.25) {
        const angle = spec.shutAngle + turned * spec.turn;
        const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
        const along = Math.max(0, Math.min(1, (at.x - spec.x) * dx + (at.z - spec.z) * dz));
        if (Math.hypot(spec.x + along * dx - at.x, spec.z + along * dz - at.z) < reach) return false;
      }
      return true;
    });
  }

  /** Open floor at least this far from furniture and walls, and clear of doors and things lying about. `fits` is for what reaches further than that. */
  onFloor(room: Room, space: number, draw: (k: Kit, at: Vector3) => void, fits: (at: Vector3) => boolean = () => true) {
    const { house, items, frontDoor } = this.world;
    for (let i = 0; i < TRIES; i++) {
      const p = room.randomPoint();
      if (!room.isClear(p, space) || !fits(p)) continue;
      const nearDoor = [...house.links, frontDoor.spec].some((l) => Math.hypot(l.point.x - p.x, l.point.z - p.z) < 1.2);
      const nearItem = items.some((item) => Math.hypot(item.mesh.position.x - p.x, item.mesh.position.z - p.z) < 0.7);
      if (nearDoor || nearItem) continue;
      draw(this.kit(room), p);
      return true;
    }
    return false;
  }

  /** Draws over one of the room's pictures, with its middle as the origin. */
  onPicture(room: Room, finish: Picture["finish"], draw: (k: Kit, picture: Picture) => void) {
    const kit = this.kit(room);
    const picture = pick(kit.pictures.filter((p) => p.finish === finish && !this.used.has(p)));
    if (!picture) return false;
    this.used.add(picture);
    picture.isSign = true;
    if (picture.own) draw(picture.own, picture);
    else kit.onto(picture.at, () => draw(kit, picture));
    return true;
  }

  /** Draws on a door, which carries it along. Its middle is the origin, z runs from the hinge to the knob, and it faces x both ways. */
  onDoor(door: Door, draw: (k: Kit) => void) {
    const kit = new Kit(this.world.scene, this.world.house.finishes);
    draw(kit);
    for (const mesh of kit.build(door.rooms)) mesh.parent = door.mesh;
    this.used.add(door);
  }

  /** A door into the room that nothing has been done to yet. */
  aDoor(room: Room): Door | undefined {
    const door = pick(this.world.doors.filter((d) => d.rooms.includes(room) && !this.used.has(d)));
    if (door) this.used.add(door);
    return door;
  }

  private inWall([x, y, z]: Vec) {
    return this.world.house.solids.some((mesh) => mesh.name === "wall" && mesh.getBoundingInfo().boundingBox.intersectsPoint(new Vector3(x, y, z)));
  }
}

/** Broken bits, scattered on the floor around the origin, and not under the furniture in the room. */
export function shards(k: Kit, room: Room, from: number, to: number, spread: number) {
  for (let i = 0; i < 14; i++) {
    const [w, d] = [rand(0.02, 0.07), rand(0.02, 0.06)];
    const [x, z] = [rand(-spread, spread), rand(from, to)];
    const p = k.toWorld([x, 0, z]);
    if (!room.isClear(p, 0.04)) continue;
    k.place([x, floorAt(p.x, p.z), z], rand(0, 6), () => k.box("shiny", [0, 0, 0], [w, 0.006, d], "#a8a597"), rand(-0.2, 0.2));
  }
}

const SIGNS: Sign[] = [
  {
    name: "claw marks",
    fits: { unfinished: 3 },
    leave: (s, room) => {
      const size = rand(0.6, 0.9);
      const y = rand(1.2, 1.6);
      return s.onWall(room, size, size, y, (k) => k.picture("mark", MARK.scratches, [0, y, 0.004], size, size, rand(-0.4, 0.4)));
    },
  },
  {
    name: "door clawed on both sides",
    fits: { unfinished: 3 },
    habit: "door",
    leave: (s, room) => {
      const door = s.aDoor(room);
      if (!door) return false;
      s.onDoor(door, (k) => {
        for (const side of [1, -1]) {
          k.place([side * 0.036, rand(-0.4, 0.1), rand(-0.15, 0.1)], (side * Math.PI) / 2, () => k.picture("mark", MARK.scratches, [0, 0, 0], 0.6, 0.8, rand(-0.3, 0.3)));
        }
      });
      return true;
    },
  },
  {
    name: "door frame split by slamming",
    fits: { unfinished: 2, spiteful: 2 },
    habit: "door",
    leave: (s, room) => {
      const door = s.aDoor(room);
      if (!door) return false;
      const { x, z, shutAngle } = door.spec;
      const alongZ = shutAngle === 0;
      const dir = Math.sign(alongZ ? (room.minX + room.maxX) / 2 - x : (room.minZ + room.maxZ) / 2 - z);
      const kit = s.kit(room);
      const draw = () => kit.picture("mark", MARK.split, [0, rand(1, 1.3), 0], 0.036, 0.8);
      // Down the raised strip of the casing beyond the latch, which is all the width it has.
      if (alongZ) kit.place([x + dir * 0.1325, 0, z + 1.045], (dir * Math.PI) / 2, draw);
      else kit.place([x + 1.045, 0, z + dir * 0.1325], dir > 0 ? 0 : Math.PI, draw);
      return true;
    },
  },
  {
    name: "face scratched out of a picture",
    fits: { unfinished: 3, spiteful: 2.5 },
    leave: (s, room) => s.onPicture(room, "art", scratchedOut),
  },
  {
    name: "chair knocked over",
    fits: { unfinished: 2.5 },
    habit: "throw",
    leave: (s, room) =>
      // Room to walk around every side of it.
      s.onFloor(room, 1.1, (k, p) => {
        const yaw = pick([0, 1, 2, 3]) * (Math.PI / 2);
        k.place([p.x - Math.cos(yaw) * 0.475, 0.21, p.z + Math.sin(yaw) * 0.475], yaw, () => {
          chair(k, "#3a281c", false);
          // In pieces as it lies: the seat, the back, and a side of legs above and below. One box was a table top of air.
          k.solid("chair", [-0.21, 0.4, -0.21], [0.21, 0.48, 0.21]);
          k.solid("chair", [-0.21, 0.48, -0.21], [0.21, 0.95, -0.17]);
          for (const x of [-0.21, 0.16]) k.solid("chair", [x, 0, -0.21], [x + 0.05, 0.4, 0.21]);
        }, 0, -Math.PI / 2);
      }, (p) => s.clearOfDoors(p, 0.52)),
  },
  {
    name: "dent from something thrown",
    fits: { unfinished: 1.5, unaware: 1.5, spiteful: 2 },
    habit: "throw",
    leave: (s, room) =>
      s.onWall(room, 0.4, 0.4, 1.5, (k) => {
        k.picture("mark", MARK.dent, [0, 1.5, 0.004], 0.4, 0.4, rand(0, 6));
        shards(k, room, 0.08, 0.5, 0.35);
      }),
  },
  {
    name: "stacked blocks",
    fits: { unaware: 3 },
    leave: (s, room) =>
      s.onFloor(room, 0.3, (k, p) => {
        const size = 0.075;
        const height = Math.round(rand(4, 7));
        for (let i = 0; i < height; i++) {
          k.place([p.x + rand(-0.012, 0.012), floorAt(p.x, p.z) + i * size, p.z + rand(-0.012, 0.012)], rand(0, 2), () => k.box("wood", [-size / 2, 0, -size / 2], [size / 2, size, size / 2], pick(["#7a4a3a", "#4a5a6b", "#7a6f4a", "#5a6b4a"])));
        }
      }),
  },
  {
    name: "drawing in an odd place",
    fits: { unaware: 3 },
    leave: (s, room) => {
      const y = rand(1.1, 1.25);
      return s.onWall(room, 0.4, 0.4, y, (k) => k.picture("art", pick(ART.drawings), [0, y, 0.004], 0.3, 0.3, rand(-0.15, 0.15)));
    },
  },
  {
    name: "cups in a ring",
    fits: { unaware: 3 },
    habit: "throw",
    leave: (s, room) =>
      s.onFloor(room, 0.5, (k, p) => {
        const count = Math.round(rand(6, 9));
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          const [x, z] = [p.x + Math.sin(a) * 0.36, p.z + Math.cos(a) * 0.36];
          k.cylinder("shiny", [x, floorAt(x, z), z], 0.08, 0.06, pick(["#a8a597", "#6f7a6a", "#7d6f52"]), 0.075);
        }
      }),
  },
  {
    name: "picture upside down",
    fits: { unaware: 3 },
    leave: (s, room) => s.onPicture(room, "art", (_, p) => (p.upsideDown = true)),
  },
  {
    name: "picture turned to the wall",
    fits: { grieving: 3 },
    leave: (s, room) => s.onPicture(room, "art", turnedToWall),
  },
  {
    name: "mirror covered",
    fits: { grieving: 3 },
    leave: (s, room) =>
      s.onPicture(room, "mirror", (k, p) => {
        // Over the crest too, if the frame has one.
        const [w, h] = [p.width / 2 + 0.07, p.height / 2 + Math.max(0.06, (p.crest ?? 0) + 0.01)];
        k.box("cloth", [-w, h, 0], [w, h + 0.015, 0.07], SHEET);
        k.place([0, 0, 0.07], 0, () => k.pleats(-w, w, h + 0.01, -h, SHEET, 0.014));
      }),
  },
  {
    name: "tally marks low in a corner",
    fits: { grieving: 3 },
    leave: (s, room) => s.onWall(room, 0.4, 0.4, 0.5, (k) => k.picture("mark", MARK.tally, [0, 0.5, 0.004], 0.36, 0.36, rand(-0.1, 0.1)), { inCorner: true }),
  },
  {
    name: "bare footprints",
    fits: { grieving: 1.5 },
    habit: "footsteps",
    leave: (s, room) =>
      s.onFloor(room, 0.35, (k, start) => {
        const heading = rand(0, Math.PI * 2);
        const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
        // A step, or two, and nothing either side of them.
        for (let i = 0, count = Math.random() < 0.35 ? 1 : 2; i < count; i++) {
          const side = i % 2 ? 0.1 : -0.1;
          const p = new Vector3(start.x + sin * i * 0.42 + cos * side, 0, start.z + cos * i * 0.42 - sin * side);
          if (!room.isClear(p, 0.12)) break;
          k.place([p.x, 0.017, p.z], heading, () => k.flat("mark", MARK.foot, [0, 0, 0], i % 2 ? -0.17 : 0.17, 0.34));
        }
      }),
  },
  {
    name: "knuckle marks",
    fits: {},
    habit: "knock",
    leave: (s, room) =>
      s.onWall(room, 0.5, 0.35, 1.4, (k) => {
        for (let i = 0; i < 6; i++) k.picture("mark", MARK.dent, [rand(-0.2, 0.2), 1.4 + rand(-0.12, 0.12), 0.004], 0.1, 0.1, rand(0, 6));
      }),
  },
  {
    name: "handprint",
    fits: {},
    leave: (s, room) => {
      const y = rand(1.1, 1.5);
      return s.onWall(room, 0.3, 0.35, y, (k) => k.picture("mark", pick([MARK.hand, MARK.smear]), [0, y, 0.004], 0.22, 0.28, rand(-0.5, 0.5)));
    },
  },
  {
    name: "mold",
    fits: { grieving: 2.5, unaware: 2.5, unfinished: 2.5, spiteful: 2.5 },
    around: 4,
    leave: (s, room) => {
      const size = rand(1, 1.5);
      const p = keepIn(room, room.randomPoint(), size);
      s.kit(room).place([p.x, 2.694, p.z], 0, () => s.kit(room).picture("mark", MARK.mold, [0, 0, 0], size, size), Math.PI / 2);
      s.onWall(room, 0.9, 0.8, 2, (k) => k.picture("mark", MARK.mold, [0, 2, 0.004], 0.9, 0.8));
      return true;
    },
  },
];
