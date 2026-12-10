import { Ray, Vector3, type AbstractMesh, type PickingInfo } from "./babylon";
import type { Door } from "./door";
import type { HouseWindow } from "./window";
import type { Link, Room } from "./house";
import type { World } from "./world";

const WALL_LOSS = 1.3;
const SHUT_DOOR_LOSS = 1;
/**
 * How much a shut door takes the top off, against a wall's (2026-12-10). A door has gaps round it and under it, which a high
 * sound gets through: dulled as much as a wall, a telephone ringing behind one was 30 dB down and gone, where a real one is
 * plainly a telephone. It's as much in the way of how loud a sound is as before (`loss`); only less of it is the top.
 */
const SHUT_DOOR_DULL = 0.65;
const GLASS_LOSS = 0.75;
const DRAWN_CURTAIN_LOSS = 0.12;
/** Getting in or out from around the side of an opening, and the least that has to be open for it to be a way. */
const AROUND_LOSS = 0.6;
const LEAST_OPEN = 0.03;
/** Open this far, as a share of all the way, a door's hardly in the way of a sound. */
const OUT_OF_THE_WAY = 0.4;
/** Bending around a doorway. With a clear line through it, sound takes the direct path and loses nothing. */
const DOORWAY_LOSS = 0.2;
const MAX_LOSS = 2.5;
/** How many metres of extra distance one unit of loss is worth when choosing a path. */
const LOSS_AS_METRES = 4;
/** Within this distance of a doorway, the sound swings from the doorway toward what's beyond it. */
const DOORWAY_BLEND = 1;

/** How a sound reaches the player. */
export interface SoundPath {
  /** Where it seems to come from: the source itself, or the doorway it arrives through, pushed back to its true distance. */
  from: Vector3;
  distance: number;
  /** How much it was blocked: 0 is unobstructed, 1 is about one shut door. */
  loss: number;
  /** How much of its top was taken off on the way, on the same scale: a wall's as much as its loss, a shut door's less. */
  dull: number;
}

interface Route {
  link: Link;
  /** Doorways in order from the player. */
  points: Vector3[];
  length: number;
  loss: number;
  dull: number;
}

const cost = (r: { length: number; loss: number }) => r.length + r.loss * LOSS_AS_METRES;

/** Whether a mesh could be in the way of a line. Most of the house isn't anywhere near it, and picking it all is slow. */
export function between(from: Vector3, to: Vector3) {
  const [low, high] = [Vector3.Minimize(from, to), Vector3.Maximize(from, to)];
  return (m: AbstractMesh) => {
    const { minimumWorld: min, maximumWorld: max } = m.getBoundingInfo().boundingBox;
    return min.x <= high.x && max.x >= low.x && min.y <= high.y && max.y >= low.y && min.z <= high.z && max.z >= low.z;
  };
}

/** How near a line has to come to a mesh's box, in metres, to be looked at more closely. */
const GRAZES = 0.001;

/** Whether a line gets to a mesh's box. Written out, since it's asked thousands of times a frame. */
function passing({ origin, direction, length }: Ray) {
  const [ox, oy, oz] = [origin.x, origin.y, origin.z];
  // Never none at all, so that there's no dividing by it.
  const [dx, dy, dz] = [direction.x || 1e-12, direction.y || 1e-12, direction.z || 1e-12];
  return (m: AbstractMesh) => {
    const { minimumWorld: min, maximumWorld: max } = m.getBoundingInfo().boundingBox;
    const x1 = (min.x - GRAZES - ox) / dx;
    const x2 = (max.x + GRAZES - ox) / dx;
    let enters = x1 < x2 ? x1 : x2;
    let leaves = x1 < x2 ? x2 : x1;
    if (enters > length || leaves < 0) return false;
    const z1 = (min.z - GRAZES - oz) / dz;
    const z2 = (max.z + GRAZES - oz) / dz;
    enters = Math.max(enters, z1 < z2 ? z1 : z2);
    leaves = Math.min(leaves, z1 < z2 ? z2 : z1);
    if (enters > leaves || enters > length || leaves < 0) return false;
    const y1 = (min.y - GRAZES - oy) / dy;
    const y2 = (max.y + GRAZES - oy) / dy;
    enters = Math.max(enters, y1 < y2 ? y1 : y2);
    leaves = Math.min(leaves, y1 < y2 ? y2 : y1);
    return enters <= leaves && enters <= length && leaves >= 0;
  };
}

/** Where a line meets these. Babylon would go through every mesh there is, most of which are only for show. */
export function met(ray: Ray, meshes: AbstractMesh[], isWanted: (m: AbstractMesh) => boolean) {
  const out: PickingInfo[] = [];
  const passes = passing(ray);
  for (const m of meshes) {
    if (!passes(m) || !isWanted(m)) continue;
    const info = ray.intersectsMesh(m, false, undefined, false, m.computeWorldMatrix());
    if (info.hit) out.push(info);
  }
  return out;
}

/** The first of those. */
export const firstMet = (...asked: Parameters<typeof met>) => met(...asked).reduce<PickingInfo | null>((first, hit) => (first && first.distance <= hit.distance ? first : hit), null);

/** A way between indoors and out. */
interface Way {
  room: Room;
  /** In the opening, and just inside it. */
  at: Vector3;
  inside: Vector3;
  loss: number;
  dull: number;
}

export class Acoustics {
  /** What's shut, and how much each stops, as things are just now. And each doorway: its middle, and what going through costs. */
  private shut: { time: number; losses: Map<AbstractMesh, number>; dulls: Map<AbstractMesh, number>; ways: Way[]; links: Map<Link, { point: Vector3; loss: number; dull: number }> } = { time: -1, losses: new Map(), dulls: new Map(), ways: [], links: new Map() };

  constructor(private world: World) {}

  private get now() {
    const { clock, doors, frontDoor, house, windows } = this.world;
    if (this.shut.time !== clock.time) {
      const losses = new Map<AbstractMesh, number>([...doors, frontDoor].map((d) => [d.mesh, SHUT_DOOR_LOSS * shutness(d)]));
      const dulls = new Map<AbstractMesh, number>([...doors, frontDoor].map((d) => [d.mesh, SHUT_DOOR_DULL * shutness(d)]));
      for (const w of windows) losses.set(w.mesh, paneLoss(w));
      for (const w of windows) dulls.set(w.mesh, paneLoss(w));
      const ways = windows.filter((w) => w.gap > LEAST_OPEN).map((w): Way => ({ room: w.spec.room, at: new Vector3(w.spec.x, w.center.y, w.spec.z), inside: w.center, loss: DOORWAY_LOSS + paneLoss(w), dull: DOORWAY_LOSS + paneLoss(w) }));
      if (frontDoor.gap > LEAST_OPEN) ways.push({ room: house.rooms.hallway, at: frontDoor.center, inside: frontDoor.center.add(new Vector3(0, 0, 0.3)), loss: DOORWAY_LOSS + SHUT_DOOR_LOSS * shutness(frontDoor), dull: DOORWAY_LOSS + SHUT_DOOR_DULL * shutness(frontDoor) });
      const links = new Map(house.links.map((l) => [l, { point: opening(l), ...this.linkLoss(l) }]));
      this.shut = { time: clock.time, losses, dulls, ways, links };
    }
    return this.shut;
  }

  /** The easier of going straight through whatever is in between, or around through the doorways. */
  pathFrom(source: Vector3, ear: Vector3 = this.world.player.position): SoundPath {
    const direct = { length: Vector3.Distance(ear, source), ...this.directLoss(ear, source) };
    const [isEarIn, isSourceIn] = [this.world.isIndoors(ear), this.world.isIndoors(source)];
    const route = direct.loss === 0 || (!isEarIn && !isSourceIn) ? null : isEarIn && isSourceIn ? this.bestRoute(ear, source) : this.outsideRoute(ear, source, isEarIn);
    if (!route || cost(direct) <= cost(route)) {
      return { from: source.clone(), distance: direct.length, loss: Math.min(MAX_LOSS, direct.loss), dull: Math.min(MAX_LOSS, direct.dull) };
    }

    const [first, next = source] = route.points;
    const nearness = Math.max(0, 1 - Vector3.Distance(ear, first) / DOORWAY_BLEND);
    const toward = Vector3.Lerp(first, next, nearness).subtractInPlace(ear).normalize();
    return { from: ear.add(toward.scale(route.length)), distance: route.length, loss: Math.min(MAX_LOSS, route.loss), dull: Math.min(MAX_LOSS, route.dull) };
  }

  private directLoss(ear: Vector3, source: Vector3) {
    const toSource = source.subtract(ear);
    // Stop short, so a sound made on a wall or by a door isn't blocked by it.
    const reach = toSource.length() - 0.25;
    if (reach <= 0) return { loss: 0, dull: 0 };
    const { losses, dulls } = this.now;
    const ray = new Ray(ear.clone(), toSource.normalize(), reach);
    const hits = met(ray, this.world.solid, (m) => m.name === "wall" || (losses.get(m) ?? 0) > 0);
    return {
      loss: hits.reduce((sum, h) => sum + (losses.get(h.pickedMesh!) ?? WALL_LOSS), 0),
      dull: hits.reduce((sum, h) => sum + (dulls.get(h.pickedMesh!) ?? WALL_LOSS), 0),
    };
  }

  /** In or out by whatever's open: the front door, and windows. */
  private outsideRoute(ear: Vector3, source: Vector3, isEarIn: boolean): Omit<Route, "link"> | null {
    const [within, without] = isEarIn ? [ear, source] : [source, ear];
    const room = this.world.roomAt(within);
    const routes = this.now.ways.flatMap((way): Omit<Route, "link">[] => {
      const indoors = way.room === room ? { points: [], length: Vector3.Distance(within, way.at), loss: 0, dull: 0 } : this.bestRoute(within, way.inside);
      if (!indoors) return [];
      const outward = way.at.subtract(way.inside);
      const isAround = Vector3.Dot(without.subtract(way.at), outward) < 0;
      const around = isAround ? AROUND_LOSS : 0;
      return [{ points: isEarIn ? [...indoors.points, way.at] : [way.at], length: indoors.length + Vector3.Distance(way.at, without), loss: indoors.loss + way.loss + around, dull: indoors.dull + way.dull + around }];
    });
    return routes.sort((a, b) => cost(a) - cost(b))[0] ?? null;
  }

  private bestRoute(ear: Vector3, source: Vector3) {
    const { links } = this.world.house;
    const through = this.now.links;
    const earRoom = this.world.roomAt(ear);
    const sourceRoom = this.world.roomAt(source);
    const best = new Map<Link, Route>();
    let improved = false;
    const offer = (route: Route) => {
      const known = best.get(route.link);
      if (known && cost(route) >= cost(known)) return;
      best.set(route.link, route);
      improved = true;
    };

    for (const link of links) {
      if (!link.rooms.includes(earRoom)) continue;
      const { point, loss, dull } = through.get(link)!;
      offer({ link, points: [point], length: Vector3.Distance(ear, point), loss, dull });
    }
    // Routes through the house are at most a few doorways long.
    for (let pass = 0; pass < links.length && improved; pass++) {
      improved = false;
      for (const from of [...best.values()]) {
        for (const link of links) {
          if (link === from.link || !sharesRoom(link, from.link.rooms)) continue;
          const { point, loss, dull } = through.get(link)!;
          const length = from.length + Vector3.Distance(from.points[from.points.length - 1], point);
          offer({ link, points: [...from.points, point], length, loss: from.loss + loss, dull: from.dull + dull });
        }
      }
    }

    const arrivals = [...best.values()]
      .filter((r) => r.link.rooms.includes(sourceRoom))
      .map((r) => ({ ...r, length: r.length + Vector3.Distance(r.points[r.points.length - 1], source) }));
    return arrivals.sort((a, b) => cost(a) - cost(b))[0] ?? null;
  }

  private linkLoss(link: Link) {
    const door = this.world.doors.find((d) => d.spec === link);
    const shut = door ? shutness(door) : 0;
    return { loss: DOORWAY_LOSS + (SHUT_DOOR_LOSS - DOORWAY_LOSS) * shut, dull: DOORWAY_LOSS + (SHUT_DOOR_DULL - DOORWAY_LOSS) * shut };
  }
}

/** 1 is shut, and 0 far enough open. A crack lets by a good deal. */
const shutness = ({ gap }: Door) => 1 - Math.sqrt(Math.min(1, gap / OUT_OF_THE_WAY));

const paneLoss = ({ gap, curtain }: HouseWindow) => GLASS_LOSS * (1 - Math.sqrt(Math.min(1, gap))) + (curtain.isOpen ? 0 : DRAWN_CURTAIN_LOSS);

/** Middle of the doorway, at about ear height. */
const opening = (link: Link) => new Vector3(link.point.x, 1.4, link.point.z);

const sharesRoom = (link: Link, rooms: Room[]) => link.rooms.some((r) => rooms.includes(r));
