import { TransformNode, Vector3, VertexBuffer, type Mesh } from "./babylon";
import type { Room } from "./house";
import type { World } from "./world";

/** How far a mattress or a cushion gives, how wide the hollow is and where it's cut off. */
const DEPTH = 0.075;
const SPREAD = 0.2;
const REACH = 0.5;
/** Seconds to go down, and to come back: slowly, as upholstery does once somebody's got up. */
const SETTLES = 0.5;
const COMES_BACK = 2.8;
/**
 * How far below the top the sides are drawn down with it, how far over the solid's top the cloth's own top can be, and how far
 * above that what lies on it (a pillow, a cushion, the blanket's roll) sinks in with it.
 */
const SIDES = 0.16;
const OVER = 0.14;
const ABOVE = 0.6;
/** How far the ghost can be from where it sat before the weight's off. */
const STILL_ON = 0.45;

/** Somewhere to sit: the top of it, where it gets up to, and its room. */
export interface Seat {
  kind: "bed" | "sofa";
  room: Room;
  at: Vector3;
  front: Vector3;
}

interface Pressed {
  mesh: Mesh;
  positions: Float32Array;
  normals: Float32Array;
  index: Int32Array;
  /** For each: its height and normal at rest, how much of the hollow it gets, and the hollow's slope there. */
  rest: Float32Array;
}

/**
 * Its weight on what it sits on (sightings.md): the mattress or the sofa's cushion goes down under it and comes back slowly
 * when it gets up, with nothing there. No mesh of its own: the points of the room's cloth under it are moved, and their
 * normals with them, or the hollow wouldn't shade. Where and how deep is a node, so a guest's game is sent it.
 */
export class Weight {
  /** Where it presses (`position`), and how far down it is, 0 to 1 (`scaling.x`). */
  readonly node: TransformNode;
  private down = false;
  private level = 0;
  private pressed: Pressed[] = [];
  private gatheredAt = new Vector3(NaN, 0, NaN);
  private shown = 0;
  private found: Seat[] | null = null;
  private readonly kept = new Map<Mesh, { positions: Float32Array; normals: Float32Array }>();

  constructor(private world: World) {
    this.node = new TransformNode("weight", world.scene);
    this.node.scaling.x = 0;
    world.scene.onBeforeRenderObservable.add(() => this.show());
  }

  /** How far down it is, 0 to 1. */
  get depth() {
    return this.node.scaling.x;
  }

  /** The top of what's under it, as it's seen. */
  get top() {
    return this.node.position;
  }

  /** Every bed and sofa: on the edge of a bed nearer the middle of its room, on the sofa in front of its back. */
  get seats() {
    if (this.found) return this.found;
    const { world } = this;
    const box = (m: Mesh) => m.getBoundingInfo().boundingBox;
    const seats: Seat[] = [];
    for (const solid of world.house.solids) {
      const { minimumWorld: min, maximumWorld: max } = box(solid);
      const center = new Vector3((min.x + max.x) / 2, 0, (min.z + max.z) / 2);
      const room = world.roomAt(center);
      if (solid.name === "bed" && Math.abs(min.y - 0.24) < 0.02 && max.x - min.x > 1 && max.z - min.z > 1) {
        // On the long side toward the room.
        const alongX = max.x - min.x > max.z - min.z;
        const middle = new Vector3((room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2);
        const side = alongX ? Math.sign(middle.z - center.z) || 1 : Math.sign(middle.x - center.x) || 1;
        const half = (alongX ? max.z - min.z : max.x - min.x) / 2;
        const out = alongX ? new Vector3(0, 0, side) : new Vector3(side, 0, 0);
        seats.push({ kind: "bed", room, at: center.add(out.scale(half - 0.32)).add(new Vector3(0, max.y, 0)), front: center.add(out.scale(half + 0.45)) });
      } else if (solid.name === "sofa" && min.y < 0.01 && Math.abs(max.y - 0.42) < 0.02) {
        // Its back is the slices over the seat, along one side.
        const backs = world.house.solids.filter((s) => {
          const b = box(s);
          return s.name === "sofa" && Math.abs(b.minimumWorld.y - 0.42) < 0.02 && b.maximumWorld.y > 0.7 && b.centerWorld.x > min.x && b.centerWorld.x < max.x && b.centerWorld.z > min.z && b.centerWorld.z < max.z;
        });
        if (!backs.length) continue;
        const back = backs.reduce((sum, s) => sum.addInPlace(box(s).centerWorld), new Vector3()).scaleInPlace(1 / backs.length);
        const out = new Vector3(center.x - back.x, 0, center.z - back.z);
        if (Math.abs(out.x) > Math.abs(out.z)) out.set(Math.sign(out.x), 0, 0);
        else out.set(0, 0, Math.sign(out.z));
        const along = new Vector3(out.z, 0, out.x);
        const half = (Math.abs(out.x) > 0 ? max.x - min.x : max.z - min.z) / 2;
        // One for each cushion of three.
        for (const t of [-0.62, 0, 0.62]) {
          seats.push({ kind: "sofa", room, at: center.add(out.scale(0.1)).add(along.scale(t)).add(new Vector3(0, max.y, 0)), front: center.add(out.scale(half + 0.4)).add(along.scale(t)) });
        }
      }
    }
    return (this.found = seats);
  }

  /** It sits down here. */
  press(at: Vector3) {
    if (Math.hypot(at.x - this.node.position.x, at.z - this.node.position.z) > 0.01) {
      this.level = 0;
      this.node.scaling.x = 0;
      this.node.position.set(at.x, at.y, at.z);
    }
    this.down = true;
  }

  lift() {
    this.down = false;
  }

  /** The host's: down while it's there, and back once it's gone, however it went. */
  update(dt: number, ghost: Vector3) {
    if (this.down && Math.hypot(ghost.x - this.node.position.x, ghost.z - this.node.position.z) > STILL_ON) this.down = false;
    if (!this.down && this.level === 0) return;
    this.level = Math.min(1, Math.max(0, this.level + (this.down ? dt / SETTLES : -dt / COMES_BACK)));
    const depth = this.level * this.level * (3 - 2 * this.level);
    if (depth !== this.node.scaling.x) this.node.scaling.x = depth;
  }

  /** Both games: the cloth as the node says. */
  private show() {
    const { position, scaling } = this.node;
    const depth = scaling.x;
    if (depth === this.shown && (depth === 0 || (position.x === this.gatheredAt.x && position.z === this.gatheredAt.z))) return;
    if (position.x !== this.gatheredAt.x || position.z !== this.gatheredAt.z) {
      if (this.shown > 0) this.apply(0);
      if (depth === 0) return;
      this.gather(position.x, position.y, position.z);
    }
    this.apply(depth);
  }

  private gather(x: number, solidTop: number, z: number) {
    this.gatheredAt.set(x, 0, z);
    this.pressed = [];
    for (const mesh of this.world.scene.meshes as Mesh[]) {
      if (mesh.name !== "detail-cloth") continue;
      const { minimumWorld: min, maximumWorld: max } = mesh.getBoundingInfo().boundingBox;
      if (x < min.x || x > max.x || z < min.z || z > max.z) continue;
      let kept = this.kept.get(mesh);
      if (!kept) {
        const [p, n] = [mesh.getVerticesData(VertexBuffer.PositionKind), mesh.getVerticesData(VertexBuffer.NormalKind)];
        if (!p || !n) continue;
        kept = { positions: new Float32Array(p), normals: new Float32Array(n) };
      }
      const { positions, normals } = kept;
      // The top of what's right under it.
      let top = -Infinity;
      for (let i = 0; i < positions.length; i += 3) {
        const y = positions[i + 1];
        if (y > top && y < solidTop + OVER && y > solidTop - 0.05 && normals[i + 1] > 0.6 && Math.hypot(positions[i] - x, positions[i + 2] - z) < 0.14) top = y;
      }
      if (top === -Infinity) continue;
      const index: number[] = [];
      const rest: number[] = [];
      for (let i = 0; i < positions.length; i += 3) {
        const [dx, y, dz] = [positions[i] - x, positions[i + 1], positions[i + 2] - z];
        const d = Math.hypot(dx, dz);
        if (d > REACH || y < top - SIDES || y > top + ABOVE) continue;
        // All of it on top and of what lies there; less down the sides, so they stretch.
        const band = Math.min(1, (y - (top - SIDES)) / (SIDES * 0.6));
        const edge = 1 - Math.min(1, Math.max(0, (d - REACH * 0.8) / (REACH * 0.2)));
        const f = Math.exp(-((d / SPREAD) ** 2)) * band * edge;
        if (f < 0.004) continue;
        index.push(i);
        rest.push(y, normals[i], normals[i + 1], normals[i + 2], f, (f * 2 * dx) / SPREAD ** 2, (f * 2 * dz) / SPREAD ** 2);
      }
      if (!index.length) continue;
      if (!this.kept.has(mesh)) {
        // Made so they can be changed, the first time anything of this room's is sat on.
        this.kept.set(mesh, kept);
        mesh.setVerticesData(VertexBuffer.PositionKind, positions, true);
        mesh.setVerticesData(VertexBuffer.NormalKind, normals, true);
      }
      this.pressed.push({ mesh, positions, normals, index: Int32Array.from(index), rest: Float32Array.from(rest) });
    }
  }

  private apply(depth: number) {
    this.shown = depth;
    const by = DEPTH * depth;
    for (const { mesh, positions, normals, index, rest } of this.pressed) {
      for (let k = 0; k < index.length; k++) {
        const i = index[k];
        const r = k * 7;
        positions[i + 1] = rest[r] - by * rest[r + 4];
        // The hollow's slope leans what faces up in toward its middle.
        const up = Math.max(0, rest[r + 2]);
        const nx = rest[r + 1] - up * by * rest[r + 5];
        const nz = rest[r + 3] - up * by * rest[r + 6];
        const length = Math.hypot(nx, rest[r + 2], nz) || 1;
        normals[i] = nx / length;
        normals[i + 1] = rest[r + 2] / length;
        normals[i + 2] = nz / length;
      }
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions, false, false);
      mesh.updateVerticesData(VertexBuffer.NormalKind, normals, false, false);
    }
  }
}
