import { Vector3, type AbstractMesh, type Matrix, type Scene, type SubMesh } from "./babylon";
import { lightChanges, type Room, type WindowSpec } from "./house";
import type { World } from "./world";

/** Somewhere to be: a room, or null for outdoors. */
type Space = Room | null;

/** A way to see from one space into another. */
interface Portal {
  spaces: [Space, Space];
  middle: Vector3;
  /** Across it, level, from the first space into the second. */
  across: Vector3;
  corners: Vector3[];
  halfWidth: number;
  /** Seen from the first of its spaces, this far off. */
  isShut(isFirst: boolean, distance: number): boolean;
}

/** Doors, arches and windows are taken to be this much bigger than they are, and their walls this much thicker. */
const SPARE = 0.12;
const WALL = 0.45;
/** Nearer a portal than this, it may be all around the view. */
const IN_IT = 0.6;
/** Closer to the eye's plane than this, a corner can't be told from one behind it. */
const BEHIND = 0.02;
const MOST_DEEP = 8;
/** Nearer than this, the room shows past the ends of a drawn curtain. */
const PAST_CURTAINS = 8;
/** Metres inside a window's wall within which the eye could still see its outside face. */
const FACING = 0.25;
/** Drawn after every room, so that what's in front of it hides it. */
const LAST = 100;

/**
 * Which rooms the view could get a look into, through doors, arches and windows, so that the rest of the house needn't be
 * drawn. It only ever leaves out what's behind walls, so nothing in the game needs to know.
 */
export class Sight {
  /** Draws all of it, walls or no walls, so that nothing is held up by being drawn for the first time in play. */
  isLoading = true;
  /** In order from the one they're in. Null is outdoors. */
  readonly seen = new Set<Space>();
  private readonly portals = new Map<Space, Portal[]>();
  /** What's drawn only when its spaces are seen, and what always may be. */
  private readonly held = new Map<Space, AbstractMesh[]>();
  private always: AbstractMesh[] = [];
  private spaces = new Map<AbstractMesh, Space[]>();
  /** Each window's meshes, and the window: from outdoors they only show to an eye outside its wall. */
  private windowOf = new Map<AbstractMesh, WindowSpec>();
  private readonly candidates = { data: [] as AbstractMesh[], length: 0 };
  private readonly rank = new Map<AbstractMesh, number>();
  private isStale = true;
  private sortedAt = -1;
  /** The spaces looked through to get where `visit` is, kept from frame to frame. */
  private readonly path: Space[] = [];

  constructor(
    private world: World,
    /** What's only outdoors. */
    private yard: AbstractMesh[],
    private sky: AbstractMesh | null,
  ) {
    const { scene } = world;
    for (const space of [...world.rooms, null]) {
      this.portals.set(space, []);
      this.held.set(space, []);
    }
    this.findPortals();
    const stale = () => void (this.isStale = true);
    scene.onNewMeshAddedObservable.add(stale);
    scene.onMeshRemovedObservable.add(stale);
    scene.getActiveMeshCandidates = () => this.look(scene);
    const order = (s: SubMesh) => this.rank.get(s.getMesh()) ?? 0;
    // Nearest room first, so that what's behind it isn't worked out only to be drawn over. Otherwise by material, as usual.
    scene.setRenderingOrder(0, (a, b) => order(a) - order(b) || (a.getMaterial()?.uniqueId ?? 0) - (b.getMaterial()?.uniqueId ?? 0));
  }

  /** Any of its spaces was seen in the last picture. What belongs nowhere in particular always may have been. */
  couldShow(mesh: AbstractMesh) {
    const spaces = this.spaces.get(mesh);
    if (!spaces) return true;
    // A loop and not `some`, since it's asked of every shadow's every mesh, every frame.
    for (const space of spaces) if (this.seen.has(space)) return true;
    return false;
  }

  private findPortals() {
    const { house, doors, frontDoor, windows } = this.world;
    const add = (from: Space, to: Space, at: { x: number; z: number }, across: Vector3, width: number, low: number, high: number, isShut: Portal["isShut"]) => {
      const half = width / 2 + SPARE;
      const along = new Vector3(across.z, 0, -across.x).scaleInPlace(half);
      const corners = [-1, 1].flatMap((side) => [low - SPARE, high + SPARE].map((y) => new Vector3(at.x + along.x * side, y, at.z + along.z * side)));
      const portal: Portal = { spaces: [from, to], middle: new Vector3(at.x, 0, at.z), across, corners, halfWidth: half, isShut };
      this.portals.get(from)!.push(portal);
      this.portals.get(to)!.push(portal);
    };
    for (const link of house.links) {
      const [a, b] = link.rooms;
      const door = doors.find((d) => d.spec === link);
      // Rooms that meet side by side in x are joined across x.
      const across = a.maxX < b.minX ? new Vector3(1, 0, 0) : b.maxX < a.minX ? new Vector3(-1, 0, 0) : new Vector3(0, 0, a.maxZ < b.minZ ? 1 : -1);
      add(a, b, link.point, across, link.width, 0, 2.1, () => door !== undefined && !door.isOpen && !door.isMoving && !door.isSeenThrough);
    }
    add(null, house.rooms.hallway, frontDoor.spec.point, new Vector3(0, 0, 1), frontDoor.spec.width, 0, 2.1, () => !frontDoor.isOpen && !frontDoor.isMoving);
    for (const w of windows) {
      const { room, inward, width, sill, top } = w.spec;
      // A drawn curtain that nothing is stirring covers all of it, or leaves only a little of the dark outside.
      add(null, room, w.spec, inward, width, sill, top, (isOutside, distance) => !w.curtain.isOpen && !w.curtain.isMoving && !w.isOpen && !w.isMoving && (!isOutside || distance > PAST_CURTAINS));
    }
  }

  /** Sorts everything there is by where it is. Only when something was added, taken away, or changed rooms. */
  private sort(scene: Scene) {
    this.isStale = false;
    this.sortedAt = lightChanges();
    this.spaces = new Map();
    for (const list of this.held.values()) list.length = 0;
    this.always = [];
    const put = (mesh: AbstractMesh, space: Space) => {
      const spaces = this.spaces.get(mesh);
      if (!spaces) this.spaces.set(mesh, [space]);
      else if (!spaces.includes(space)) spaces.push(space);
      else return;
      this.held.get(space)!.push(mesh);
    };
    for (const room of this.world.rooms) {
      for (const mesh of room.light.includedOnlyMeshes) put(mesh, room);
      for (const mesh of room.fittings) put(mesh, room);
    }
    for (const mesh of this.yard) put(mesh, null);
    this.windowOf = new Map();
    for (const w of this.world.windows) {
      for (const mesh of w.root.getChildMeshes()) {
        this.windowOf.set(mesh, w.spec);
        put(mesh, null);
        put(mesh, w.spec.room);
      }
    }
    const front = this.world.frontDoor.mesh;
    for (const mesh of [front, ...front.getChildMeshes()]) put(mesh, null);
    // What's only there to be bumped into or aimed at has no material, and is never seen.
    for (const mesh of scene.meshes) if (!this.spaces.has(mesh) && (mesh.visibility > 0 || mesh.material)) this.always.push(mesh);
  }

  private look(scene: Scene) {
    if (this.isStale || this.sortedAt !== lightChanges()) this.sort(scene);
    const { candidates, rank, seen } = this;
    const eye = scene.activeCamera!.globalPosition;
    seen.clear();
    this.path.length = 0;
    this.visit(this.world.rooms.find((r) => r.contains(eye)) ?? null, eye, scene.getTransformMatrix(), -1, -1, 1, 1);
    if (this.isLoading) for (const space of this.held.keys()) seen.add(space);

    rank.clear();
    const { data } = candidates;
    let count = 0;
    let order = 0;
    for (const mesh of this.always) data[count++] = mesh;
    for (const space of seen) {
      order++;
      for (const mesh of this.held.get(space)!) {
        if (rank.has(mesh)) continue;
        // Seen from outdoors, every window in the house was drawn, a fifth of the draws in some rooms. One whose wall the eye
        // is inside of can only be seen from its own room, which adds it if that's in view.
        if (space === null && !this.isLoading) {
          const w = this.windowOf.get(mesh);
          if (w && (eye.x - w.x) * w.inward.x + (eye.z - w.z) * w.inward.z > FACING) continue;
        }
        rank.set(mesh, order);
        data[count++] = mesh;
      }
    }
    if (this.sky) rank.set(this.sky, LAST);
    candidates.length = count;
    return candidates;
  }

  /** Looks through everything that shows inside this part of the picture, -1 to 1 each way. */
  private visit(space: Space, eye: Vector3, project: Matrix, left: number, bottom: number, right: number, top: number) {
    this.seen.add(space);
    const { path } = this;
    if (path.length >= MOST_DEEP) return;
    path.push(space);
    const m = project.m;
    for (const portal of this.portals.get(space)!) {
      const isFirst = portal.spaces[0] === space;
      const next = portal.spaces[isFirst ? 1 : 0];
      // A straight line is never in the same room twice.
      if (path.includes(next)) continue;
      const { middle, across } = portal;
      const dx = eye.x - middle.x;
      const dz = eye.z - middle.z;
      if (portal.isShut(isFirst, Math.hypot(dx, dz))) continue;
      const beyond = (dx * across.x + dz * across.z) * (isFirst ? 1 : -1);
      if (beyond > WALL) continue;
      let l = left;
      let b = bottom;
      let r = right;
      let t = top;
      const aside = Math.abs(dx * across.z - dz * across.x);
      if (Math.abs(beyond) > IN_IT || aside > portal.halfWidth + IN_IT) {
        let x1 = Infinity;
        let y1 = Infinity;
        let x2 = -Infinity;
        let y2 = -Infinity;
        let behind = 0;
        for (const { x, y, z } of portal.corners) {
          const w = x * m[3] + y * m[7] + z * m[11] + m[15];
          if (w < BEHIND) {
            behind++;
            continue;
          }
          const px = (x * m[0] + y * m[4] + z * m[8] + m[12]) / w;
          const py = (x * m[1] + y * m[5] + z * m[9] + m[13]) / w;
          x1 = Math.min(x1, px);
          y1 = Math.min(y1, py);
          x2 = Math.max(x2, px);
          y2 = Math.max(y2, py);
        }
        if (behind === 4) continue;
        // Partly behind, where it ends in the picture isn't known.
        if (behind === 0) {
          l = Math.max(l, x1);
          b = Math.max(b, y1);
          r = Math.min(r, x2);
          t = Math.min(t, y2);
        }
        if (l >= r || b >= t) continue;
      }
      this.visit(next, eye, project, l, b, r, t);
    }
    path.pop();
  }
}
