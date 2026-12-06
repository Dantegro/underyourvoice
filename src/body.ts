import { Matrix, Quaternion, Vector3, VertexBuffer, type BoundingBox, type Mesh } from "./babylon";

import { Loose } from "./physics";

/** How fast a rolling ball slows down, in metres a second each second. */
const ROLLS_OUT = 0.15;
/** Still enough to have come to rest, and for how long. */
const STILL = 0.05;
const STILL_TURNING = 0.4;
const RESTS_AFTER = 0.3;
/** Or it's shut in by something and can't settle, or Havok has put it to sleep still saying it's turning: it hasn't got
 * this far, or turned this far, in this long. */
const STUCK = 0.006;
const STUCK_TURNING = 0.05;
const STUCK_FOR = 0.9;
/** Directions a shape's outermost points are looked for in. */
const FEELERS = 70;

/** Something to bump into: a box, and for one that's turned, where it's hinged and how it's turning. */
export interface Obstacle {
  min: Vector3;
  max: Vector3;
  hinge?: { at: Vector3; angle: number; turning: number };
}

export interface Make {
  mass: number;
  /** 0..1, how much of its speed it keeps when it bounces. */
  bounce: number;
  grip: number;
  /** How fast it stops rolling, per second. */
  drag: number;
  /** A ball of this radius. Otherwise its shape is worked out from its mesh. */
  ball?: number;
  /** A broken piece: it passes through other pieces (`physics.ts`). */
  isPiece?: boolean;
}

/**
 * Something loose: it falls, tips over edges, tumbles, rolls, lands on whichever side it lands on, and stacks and knocks
 * into other loose things. Havok works it out (`physics.ts`); this says when the game can stop following it.
 */
export class Body {
  readonly velocity = new Vector3();
  /** Radians a second. */
  readonly spin = new Vector3();
  /** How far out it goes from its middle. */
  readonly reach: number;
  isTouching = false;
  /** How hard it was hit in the last update, in metres a second. */
  impact = 0;
  private readonly points: Vector3[];
  private readonly skin: number;
  private readonly loose: Loose;
  private still = 0;
  private was = new Vector3();
  private wasTurned = new Quaternion();
  private wasFor = 0;
  private readonly turn = new Matrix();

  constructor(
    readonly at: Vector3,
    readonly turned: Quaternion,
    mesh: Mesh,
    readonly make: Make,
  ) {
    this.skin = make.ball ?? 0;
    this.points = make.ball ? [Vector3.Zero()] : outline(mesh);
    this.reach = make.ball ?? Math.max(...this.points.map((p) => p.length()));
    this.loose = new Loose(mesh, make, this.velocity, this.spin);
  }

  /** How far its lowest point is below its middle, turned some way. */
  hangs(turned = this.turned) {
    turned.toRotationMatrix(this.turn);
    return this.skin - Math.min(...this.points.map((p) => Vector3.TransformNormal(p, this.turn).y));
  }

  /** Followed again, from where it is. */
  wake() {
    this.still = this.wasFor = 0;
    this.was.setAll(Infinity);
    this.loose.isFollowed = true;
    this.loose.isNudged = false;
  }

  /** Lying still, and moved all the same: knocked, shoved by a door, or what it was on taken away. Asking forgets it. */
  get wasNudged() {
    const was = this.loose.isNudged;
    this.loose.isNudged = false;
    return was;
  }

  /** In a hand, or shut away in a drawer: nothing touches it, and it touches nothing. */
  hold(isHeld: boolean) {
    this.loose.hold(isHeld);
    if (isHeld) this.loose.isFollowed = false;
  }

  /** Put to rest where its mesh is, by the game: no longer followed, and Havok's body put back there, still. */
  rest() {
    this.velocity.setAll(0);
    this.spin.setAll(0);
    this.still = 0;
    this.loose.isFollowed = false;
    this.loose.resync();
  }

  /** Gone for good, broken or lost. */
  remove() {
    this.loose.remove();
  }

  /** Returns whether it has come to rest. Havok has moved it already (`stepPhysics`). */
  update(dt: number) {
    const { loose } = this;
    this.impact = loose.impact;
    this.isTouching = loose.isTouching;
    loose.impact = 0;
    loose.isTouching = false;
    // Before Havok has loaded, as the house is being put together, it lies where it was put.
    if (!loose.body) return true;
    // What it's on holds it back from turning, which Havok leaves out: a bottle spun on its base turned for ever, and a ball
    // rolled across the house. Given to Havok at the next step.
    if (this.isTouching) {
      this.spin.scaleInPlace(Math.exp(-this.make.drag * dt));
      if (this.make.ball) {
        const keep = Math.max(0, 1 - (ROLLS_OUT * dt) / Math.max(1e-6, this.velocity.length()));
        this.velocity.scaleInPlace(keep);
        this.spin.scaleInPlace(keep);
      }
    }
    const isStill = this.isTouching && this.velocity.lengthSquared() < STILL ** 2 && this.spin.lengthSquared() < STILL_TURNING ** 2;
    this.still = isStill ? this.still + dt : 0;
    this.wasFor += dt;
    const turned = 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(this.turned, this.wasTurned))));
    const isStuck = this.wasFor > STUCK_FOR && this.isTouching && Vector3.Distance(this.at, this.was) < STUCK && turned < STUCK_TURNING;
    if (this.wasFor > STUCK_FOR) {
      this.was.copyFrom(this.at);
      this.wasTurned.copyFrom(this.turned);
      this.wasFor = 0;
    }
    if (this.still > RESTS_AFTER || isStuck) {
      this.velocity.setAll(0);
      this.spin.setAll(0);
      this.still = 0;
      loose.isFollowed = false;
      loose.drift.setAll(0);
      loose.driftTurned.setAll(0);
      return true;
    }
    return false;
  }
}

/** Its outermost points every way, and for something boxy, the middles of its edges and sides too. */
function outline(mesh: Mesh) {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  const points: Vector3[] = [];
  const keep = (p: Vector3) => {
    if (!points.some((q) => Vector3.DistanceSquared(p, q) < 0.006 ** 2)) points.push(p);
  };
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
  const around = Array.from({ length: FEELERS }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / FEELERS;
    const a = i * 2.399963;
    return [Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)];
  });
  for (const [x, y, z] of [...corners, ...around]) {
    let best = 0;
    let most = -Infinity;
    for (let i = 0; i < positions.length; i += 3) {
      const out = positions[i] * x + positions[i + 1] * y + positions[i + 2] * z;
      if (out > most) [most, best] = [out, i];
    }
    keep(Vector3.FromArray(positions, best));
  }
  const { minimum: min, maximum: max } = mesh.getBoundingInfo().boundingBox as BoundingBox;
  const spot = ([x, y, z]: number[]) => new Vector3(x < 0 ? min.x : x > 0 ? max.x : (min.x + max.x) / 2, y < 0 ? min.y : y > 0 ? max.y : (min.y + max.y) / 2, z < 0 ? min.z : z > 0 ? max.z : (min.z + max.z) / 2);
  const isBoxy = corners.every((c) => points.some((p) => Vector3.Distance(p, spot(c)) < 0.014));
  if (isBoxy) for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) keep(spot([x, y, z]));
  return points;
}
