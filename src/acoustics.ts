import { Ray, Vector3, type AbstractMesh } from "./babylon";
import type { Door } from "./door";
import type { Link, Room } from "./house";
import type { World } from "./world";

const WALL_LOSS = 1.3;
const SHUT_DOOR_LOSS = 1;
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
}

interface Route {
  link: Link;
  /** Doorways in order from the player. */
  points: Vector3[];
  length: number;
  loss: number;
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

export class Acoustics {
  constructor(private world: World) {}

  /** The easier of going straight through whatever is in between, or around through the doorways. */
  pathFrom(source: Vector3): SoundPath {
    const ear = this.world.player.position;
    const direct = { length: Vector3.Distance(ear, source), loss: this.directLoss(ear, source) };
    // Doorways only join rooms, so nothing reaches outdoors through one.
    const route = direct.loss > 0 && this.world.isIndoors(ear) && this.world.isIndoors(source) ? this.bestRoute(ear, source) : null;
    if (!route || cost(direct) <= cost(route)) {
      return { from: source.clone(), distance: direct.length, loss: Math.min(MAX_LOSS, direct.loss) };
    }

    const [first, next = source] = route.points;
    const nearness = Math.max(0, 1 - Vector3.Distance(ear, first) / DOORWAY_BLEND);
    const toward = Vector3.Lerp(first, next, nearness).subtractInPlace(ear).normalize();
    return { from: ear.add(toward.scale(route.length)), distance: route.length, loss: Math.min(MAX_LOSS, route.loss) };
  }

  private directLoss(ear: Vector3, source: Vector3) {
    const toSource = source.subtract(ear);
    // Stop short, so a sound made on a wall or by a door isn't blocked by it.
    const reach = toSource.length() - 0.25;
    if (reach <= 0) return 0;
    const doors = new Map<AbstractMesh, number>([...this.world.doors, this.world.frontDoor].map((d) => [d.mesh, SHUT_DOOR_LOSS * shutness(d)]));
    const ray = new Ray(ear.clone(), toSource.normalize(), reach);
    const isNear = between(ear, source);
    const hits = this.world.scene.multiPickWithRay(ray, (m) => (m.name === "wall" || (doors.get(m) ?? 0) > 0) && isNear(m)) ?? [];
    return hits.reduce((sum, h) => sum + (doors.get(h.pickedMesh!) ?? WALL_LOSS), 0);
  }

  private bestRoute(ear: Vector3, source: Vector3) {
    const { links } = this.world.house;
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
      const point = opening(link);
      offer({ link, points: [point], length: Vector3.Distance(ear, point), loss: this.linkLoss(link) });
    }
    // Routes through the house are at most a few doorways long.
    for (let pass = 0; pass < links.length && improved; pass++) {
      improved = false;
      for (const from of [...best.values()]) {
        for (const link of links) {
          if (link === from.link || !sharesRoom(link, from.link.rooms)) continue;
          const point = opening(link);
          const length = from.length + Vector3.Distance(from.points[from.points.length - 1], point);
          offer({ link, points: [...from.points, point], length, loss: from.loss + this.linkLoss(link) });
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
    return door ? DOORWAY_LOSS + (SHUT_DOOR_LOSS - DOORWAY_LOSS) * shutness(door) : DOORWAY_LOSS;
  }
}

/** 1 is shut, and 0 far enough open. A crack lets by a good deal. */
const shutness = ({ gap }: Door) => 1 - Math.sqrt(Math.min(1, gap / OUT_OF_THE_WAY));

/** Middle of the doorway, at about ear height. */
const opening = (link: Link) => new Vector3(link.point.x, 1.4, link.point.z);

const sharesRoom = (link: Link, rooms: Room[]) => link.rooms.some((r) => rooms.includes(r));
