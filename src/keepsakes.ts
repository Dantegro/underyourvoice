import { firstMet } from "./acoustics";
import { Ray, Vector3, type AbstractMesh, type Mesh } from "./babylon";
import { APART, PASSAGES, type Room } from "./house";
import type { Finish, Kit } from "./kit";
import type { Household, Past } from "./past";
import { drawCarried, Item } from "./props";
import { floorAt } from "./rugs";
import { Scene } from "./signs";
import { shuffled } from "./vary";
import { isMotel } from "./site";
import type { World } from "./world";

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/** How high what one's left on is, how far in from the edge, how much space it needs over it, and how near they can get. */
const SURFACE = [0.4, 1.1];
const EDGE = 0.09;
const OVER = 0.16;
const REACHABLE = 0.75;
const TRIES = 60;
/** Where around a spot what's drawn is looked for, and how far below and above the solid's top it may be. */
const AROUND = [[0, 0], [0.04, 0], [-0.04, 0], [0, 0.04], [0, -0.04]];
const DRAWN_WITHIN = [0.008, 0.008];
/** How much likelier it is to go where its own is: put down somewhere, and in their hand. And where the other's is. */
const DRAWN_TO = 3.5;
const DRAWN_TO_HAND = 2;
const DRAWN_TO_OTHER = 1.15;
/** How much carrying its own gives them away to it while it's looking, per second, right beside it, and from how far off. */
const GIVES_AWAY = 0.16;
const GIVES_AWAY_WITHIN = 7;
/** How it takes to its own being where it happened, and to somebody having it in their hand, per second. */
const SETTLES = 0.004;
const STIRS = 0.003;
/** Seconds one has to have been left for it to do anything, and how often it carries it all the way, by stage. */
const LEFT_FOR = 12;
const CARRIES_OFF = [0, 0.25, 0.45, 0.5];
const TURNS = 0.35;
/** How far it moves one otherwise. */
const MOVES = [0.7, 1.8];

interface Look {
  name: string;
  finish: Finish;
  /** For their case file. */
  gist: string;
  draw(k: Kit, finish: Finish): void;
}

const BRASS = "#8a7a52";
const CHINA = "#b8b2a2";
const STEEL = "#8d8f92";
const LOOKS: Record<Household, Look> = {
  family: {
    name: "child's shoe",
    finish: "shiny",
    gist: "A child's shoe. From the family with a child.",
    draw: (k, f) => {
      k.box(f, [-0.034, -0.03, -0.09], [0.034, -0.018, 0.09], "#2a1a12");
      k.box(f, [-0.031, -0.02, -0.086], [0.031, 0.034, 0.012], "#6b3630");
      k.box(f, [-0.03, -0.02, 0], [0.03, 0.012, 0.085], "#6b3630");
      k.box(f, [-0.035, 0.006, 0.002], [0.035, 0.02, 0.026], "#57281f");
      k.ball(f, [0.035, 0.013, 0.014], 0.014, BRASS);
    },
  },
  elderly: {
    name: "pocket watch",
    finish: "shiny",
    gist: "A pocket watch, stopped. From the old couple.",
    draw: (k, f) => {
      k.cylinder(f, [0, -0.012, 0], 0.022, 0.085, BRASS, 0.085, 22);
      k.cylinder(f, [0, 0.01, 0], 0.004, 0.07, "#b5ad9a", 0.07, 20);
      k.box(f, [-0.002, 0.013, -0.028], [0.002, 0.0155, 0.002], "#17130f");
      k.box(f, [-0.002, 0.013, -0.002], [0.018, 0.0155, 0.002], "#17130f");
      k.rod(f, [0, 0, 0.04], [0, 0, 0.062], 0.014, BRASS, 0.012, 10);
      for (let i = 0; i < 9; i++) k.ball(f, [0.008 * Math.sin(i * 1.4), -0.004, 0.07 + i * 0.013], [0.009, 0.007, 0.012], "#7a6b45");
    },
  },
  lodger: {
    name: "latchkey",
    finish: "wood",
    gist: isMotel ? "A latchkey, on a tag with a room number. From the owner and the guest." : "A latchkey, on a tag with a room number. From the landlord and the lodger.",
    draw: (k, f) => {
      k.box(f, [-0.03, -0.01, -0.11], [0.03, 0.006, -0.01], "#6b4d33");
      k.box(f, [-0.018, 0.005, -0.09], [0.018, 0.008, -0.04], "#b5ad9a");
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const b = ((i + 1) / 8) * Math.PI * 2;
        k.rod(f, [Math.sin(a) * 0.018, 0, 0.018 + Math.cos(a) * 0.018], [Math.sin(b) * 0.018, 0, 0.018 + Math.cos(b) * 0.018], 0.007, STEEL, 0.007, 6);
      }
      k.rod(f, [0, 0, 0.036], [0, 0, 0.11], 0.009, STEEL, 0.009, 8);
      for (const z of [0.088, 0.104]) k.box(f, [0, -0.004, z - 0.005], [0.022, 0.004, z + 0.005], STEEL);
    },
  },
  nurse: {
    name: "feeding cup",
    finish: "shiny",
    gist: "A cup with a spout, for somebody lying down. From the patient and the nurse.",
    draw: (k, f) => {
      k.lathe(f, [0, -0.05, 0], [[0, 0.06], [0.008, 0.07], [0.04, 0.1], [0.08, 0.104], [0.098, 0.088]], CHINA, 22);
      k.cylinder(f, [0, 0.04, 0], 0.006, 0.084, "#9c9788", 0.084, 20);
      k.rod(f, [0.045, 0, 0], [0.095, 0.045, 0], 0.022, CHINA, 0.013, 12);
      for (const [y1, y2] of [[0.026, 0.02], [-0.022, -0.016]]) k.rod(f, [-0.045, y1, 0], [-0.08, y2, 0], 0.009, CHINA, 0.009, 8);
      k.rod(f, [-0.08, 0.022, 0], [-0.08, -0.018, 0], 0.009, CHINA, 0.009, 8);
    },
  },
};

/** Something small that one household left behind. */
class Keepsake extends Item {
  /** They've had it in their hand. */
  isFound = false;
  /** Where they put it themselves, if it's been left alone since, and when. */
  leftIn: { room: Room; time: number } | null = null;

  constructor(
    world: World,
    mesh: Mesh,
    at: Vector3,
    readonly gist: string,
  ) {
    super(world, mesh, at);
  }

  override pickUp() {
    super.pickUp();
    this.isFound = true;
    this.leftIn = null;
  }

  override setDown(on: Vector3, yaw: number) {
    super.setDown(on, yaw);
    this.remember();
  }

  override letGo(throwing: Vector3 | null) {
    super.letGo(throwing);
    this.remember();
  }

  override moveTo(on: Vector3, yaw: number) {
    super.moveTo(on, yaw);
    this.leftIn = null;
  }

  private remember() {
    const { clock, player } = this.world;
    this.leftIn = this.world.isIndoors(player.position) ? { room: player.room, time: clock.time } : null;
  }

  /** In this room, in their hand or not. */
  isAt(room: Room) {
    if (this.held) return this.world.player.room === room && this.world.isIndoors(this.world.player.position);
    return this.room === room && this.isResting;
  }
}

/**
 * One thing of each of the two it happened to. The ghost takes to its own and not to the other, so carrying them about is how to
 * try out which it was. Nothing it does with one is proof.
 */
export class Keepsakes {
  readonly own: Keepsake;
  readonly other: Keepsake;

  constructor(private world: World) {
    const { past } = world;
    const apart = new Set<Room>([past.place, past.other.place]);
    const make = ({ household }: Pick<Past, "household">) => {
      const { name, finish, gist, draw } = LOOKS[household];
      // Where neither happened, and not both in one room.
      const at = this.somewhere(apart);
      const thing = new Keepsake(world, drawCarried(world, name, finish, draw), at, gist);
      world.items.push(thing);
      world.player.knowOf(thing);
      return thing;
    };
    // Which is made first says nothing.
    const [first, second] = shuffled([past, past.other]);
    const a = make(first);
    const b = make(second);
    [this.own, this.other] = first === past ? [a, b] : [b, a];
  }

  get all() {
    return [this.own, this.other];
  }

  private somewhere(apart: Set<Room>) {
    const rooms = shuffled(this.world.rooms.filter((r) => !PASSAGES.includes(r.name) && !APART.includes(r.name) && !apart.has(r)));
    for (const room of rooms) {
      const at = surfaceIn(this.world, room) ?? floorIn(this.world, room);
      if (!at) continue;
      apart.add(room);
      return at;
    }
    return this.world.house.rooms["back hall"].randomPoint();
  }

  /** How much likelier it is to go to a room for what's in it. */
  draw(room: Room) {
    const { own, other } = this;
    if (own.held) return own.isAt(room) ? DRAWN_TO_HAND : 1;
    // It leaves it be until somebody has had it.
    if (own.isFound && own.isAt(room)) return DRAWN_TO;
    return other.isFound && other.isAt(room) ? DRAWN_TO_OTHER : 1;
  }

  /** How much carrying its own gives them away to it, per second, that far off. */
  exposure(distance: number) {
    return this.own.held ? GIVES_AWAY * Math.max(0, 1 - distance / GIVES_AWAY_WITHIN) : 0;
  }

  /** How it changes how worked up it is, per second. */
  get mood() {
    if (this.own.held) return STIRS;
    return this.own.isFound && this.own.isAt(this.world.past.place) ? -SETTLES : 0;
  }

  /** How likely something is to be what's thrown, next to anything else. */
  thrown(item: Item) {
    return item === this.own ? 0.15 : item === this.other ? 2.2 : 1;
  }

  /** One it could do something with, left by them in a room they've gone from, and out of their sight. */
  tendable(room: Room) {
    const { clock, player } = this.world;
    if (player.room === room && this.world.isIndoors(player.position)) return null;
    // Not one shut in a drawer: moved in there, it's pushed out through the front.
    return this.all.find((k) => k.isResting && k.room === room && k.leftIn?.room === room && clock.time - k.leftIn.time > LEFT_FOR && !player.canSee(k.mesh.position) && !this.world.openables.some((o) => o.shutsIn(k.mesh.position))) ?? null;
  }

  /** Turns it, moves it, or takes it home. Where they'd find it now, or null if it's where they left it. */
  tend(thing: Keepsake) {
    const { hold, house, past } = this.world;
    const { room } = thing;
    if (!room) return null;
    const { x, z } = thing.mesh.position;
    const home = past.place;
    const isOwn = thing === this.own;
    const middle = home.light.position;
    const byWay = house.links.filter((l) => l.rooms.includes(room)).sort((a, b) => Vector3.DistanceSquared(a.point, middle) - Vector3.DistanceSquared(b.point, middle))[0];
    const toward = home === room || !byWay ? middle : byWay.point;
    const yaw = Math.atan2(toward.x - x, toward.z - z);
    const roll = Math.random();
    if (isOwn && room !== home && roll < CARRIES_OFF[hold.stage]) {
      const to = this.unseen(home, () => home.randomPoint());
      if (to) {
        thing.moveTo(to, Math.random() * 6);
        return home;
      }
    }
    if (roll > 1 - TURNS) {
      // Its own to face where it happened, and the other's away.
      const left = thing.leftIn;
      const bottom = thing.mesh.getBoundingInfo().boundingBox.minimumWorld.y;
      thing.moveTo(new Vector3(x, bottom, z), isOwn ? yaw : yaw + Math.PI);
      thing.leftIn = left;
      return null;
    }
    const to = this.unseen(room, () => {
      const heading = isOwn ? yaw + rand(-0.7, 0.7) : rand(0, Math.PI * 2);
      const far = rand(MOVES[0], MOVES[1]);
      return new Vector3(x + Math.sin(heading) * far, 0, z + Math.cos(heading) * far);
    });
    if (!to) return null;
    thing.moveTo(to, yaw);
    return room;
  }

  private unseen(room: Room, at: () => Vector3) {
    for (let i = 0; i < 20; i++) {
      const p = at();
      p.y = floorAt(p.x, p.z);
      if (room.isClear(p, 0.2) && !this.world.player.canSee(p.add(new Vector3(0, 0.06, 0)))) return p;
    }
    return null;
  }
}

/** On top of a piece of furniture they can walk up to, with nothing on it there. */
export function surfaceIn(world: World, room: Room) {
  const { house, items } = world;
  const kit = house.kits.get(room)!;
  const tops = house.solids
    .map((m) => m.getBoundingInfo().boundingBox)
    .filter(({ minimumWorld: min, maximumWorld: max }) => max.y > SURFACE[0] && max.y < SURFACE[1] && min.x > room.minX - 0.1 && max.x < room.maxX + 0.1 && min.z > room.minZ - 0.1 && max.z < room.maxZ + 0.1)
    .filter(({ minimumWorld: min, maximumWorld: max }) => max.x - min.x > 3 * EDGE && max.z - min.z > 3 * EDGE);
  for (let i = 0; i < TRIES && tops.length > 0; i++) {
    const { minimumWorld: min, maximumWorld: max } = tops[Math.floor(Math.random() * tops.length)];
    const at = new Vector3(rand(min.x + EDGE, max.x - EDGE), max.y, rand(min.z + EDGE, max.z - EDGE));
    const over = { min: [at.x - EDGE, at.y + 0.008, at.z - EDGE], max: [at.x + EDGE, at.y + OVER, at.z + EDGE] };
    const overlaps = (min: ArrayLike<number>, max: ArrayLike<number>) => [0, 1, 2].every((n) => max[n] > over.min[n] && min[n] < over.max[n]);
    // Things built apart from the room's kit, such as the radio, are only among the solids.
    const isTaken =
      kit.shapes.some((s) => overlaps(s.min, s.max)) ||
      house.solids.some((m) => {
        const { minimumWorld: min, maximumWorld: max } = m.getBoundingInfo().boundingBox;
        return overlaps([min.x, min.y, min.z], [max.x, max.y, max.z]);
      });
    if (isTaken || items.some((o) => Vector3.Distance(o.mesh.position, at) < 0.3)) continue;
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, z]) => room.isClear(new Vector3(at.x + x * REACHABLE, 0, at.z + z * REACHABLE), 0.3))) continue;
    // Drawn as high as it's solid, under it and around it, or it hangs over a seat or sinks into a cushion. Boxes around what's
    // drawn weren't enough: a sheet over a chair is one box as high as its back, and a pocket watch floated over the seat.
    // Asked last, since it looks through every triangle of the room: first, it was most of a second of loading.
    const isDrawn = AROUND.every(([dx, dz]) => {
      const y = drawnTop(world, room, at.x + dx, at.y, at.z + dz);
      return y > at.y - DRAWN_WITHIN[0] && y < at.y + DRAWN_WITHIN[1];
    });
    if (isDrawn) return at;
  }
  return null;
}

/** How high what the room's lamp lights is at a place, looked for from just over a height. */
function drawnTop(world: World, room: Room, x: number, y: number, z: number) {
  const items = new Set<AbstractMesh>(world.items.map((i) => i.mesh));
  const ray = new Ray(new Vector3(x, y + 0.05, z), new Vector3(0, -1, 0), 0.2);
  const hit = firstMet(ray, room.light.includedOnlyMeshes, (m) => m.isVisible && m.isEnabled() && m.visibility > 0 && !items.has(m));
  return hit ? ray.origin.y - hit.distance : -Infinity;
}

/** Somewhere on the floor of a room, clear of what's in it. */
export function floorIn(world: World, room: Room) {
  const found: Vector3[] = [];
  new Scene(world).onFloor(room, 0.3, (_, at) => found.push(at.clone()));
  return found[0] ?? null;
}

