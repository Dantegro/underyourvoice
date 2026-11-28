import { Matrix, Quaternion, Vector3, VertexBuffer, type BoundingBox, type Mesh } from "./babylon";

const GRAVITY = 9.8;
/** No step moves anything further than this, so that nothing goes through a door. */
const FURTHEST = 0.012;
const MAX_STEP = 1 / 120;
const ITERATIONS = 6;
/** Slower than this it doesn't bounce. */
const NO_BOUNCE = 0.5;
const FASTEST_SPIN = 32;
/** On something, steady and slower than this, it's as good as still, and its last movement dies away this fast, per second. */
const STEADY = 0.3;
const STEADY_TURNING = 2.5;
const STEADIES = 14;
/** How fast a rolling ball slows down, in metres a second each second. */
const ROLLS_OUT = 0.15;
/** How far outside what it stands on its weight may be. */
const BALANCE = 0.003;
/** How deep something may stay in what it's on, so that it goes on touching it. */
const SLOP = 0.0006;
/** Still enough to have come to rest, and for how long. */
const STILL = 0.05;
const STILL_TURNING = 0.4;
const RESTS_AFTER = 0.3;
/** Or it's shut in by something and can't settle: it hasn't got this far in this long. */
const STUCK = 0.006;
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
}

interface Contact {
  /** From its middle to where it touches. */
  arm: Vector3;
  normal: Vector3;
  depth: number;
  /** How fast what it touches is moving there. */
  carried: Vector3;
  /** Speed it should leave with. */
  leave: number;
  /** How hard it has been pushed so far in this step, and rubbed along what it touches. */
  push: number;
  rub: Vector3;
}

/**
 * Something loose: it falls, tips over edges, tumbles, rolls and comes to lie on whichever side it lands on. It touches things
 * with the outermost points of its shape, so it needs no more than a few dozen.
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
  private readonly inertia: number;
  private isSteady = false;
  private still = 0;
  private was = new Vector3();
  private wasFor = 0;
  private readonly turn = new Matrix();
  private readonly arms: Vector3[];
  /** Its middle and one of its points, in an obstacle's own terms. */
  private readonly middle = new Vector3();
  private readonly p = new Vector3();
  /** Worked out many times a step, so kept. */
  private readonly speed = new Vector3();
  private readonly cross = new Vector3();

  constructor(
    readonly at: Vector3,
    readonly turned: Quaternion,
    mesh: Mesh,
    readonly make: Make,
  ) {
    this.skin = make.ball ?? 0;
    this.points = make.ball ? [Vector3.Zero()] : outline(mesh);
    this.arms = this.points.map(() => new Vector3());
    this.reach = make.ball ?? Math.max(...this.points.map((p) => p.length()));
    this.inertia = 0.4 * make.mass * (this.reach * 0.8) ** 2;
  }

  /** How far its lowest point is below its middle, turned some way. */
  hangs(turned = this.turned) {
    turned.toRotationMatrix(this.turn);
    return this.skin - Math.min(...this.points.map((p) => Vector3.TransformNormal(p, this.turn).y));
  }

  wake() {
    this.still = this.wasFor = 0;
    this.was.setAll(Infinity);
  }

  /** Returns whether it has come to rest. */
  update(dt: number, obstacles: Obstacle[]) {
    this.impact = 0;
    // A slammed door goes further in a frame than most things are wide.
    let swing = 0;
    for (const { min, max, hinge } of obstacles) if (hinge) swing = Math.max(swing, Math.abs(hinge.turning) * Math.max(-min.x, max.x, max.z));
    for (let left = dt; left > 1e-6; ) {
      const speed = this.velocity.length() + this.spin.length() * this.reach;
      const step = Math.min(left, MAX_STEP, FURTHEST / Math.max(0.1, speed, swing));
      left -= step;
      this.step(step, obstacles, left);
      const isStill = this.isTouching && this.isSteady && this.velocity.lengthSquared() < STILL ** 2 && this.spin.lengthSquared() < STILL_TURNING ** 2;
      this.still = isStill ? this.still + step : 0;
      this.wasFor += step;
      const isStuck = this.wasFor > STUCK_FOR && this.isTouching && Vector3.Distance(this.at, this.was) < STUCK;
      if (this.wasFor > STUCK_FOR) {
        this.was.copyFrom(this.at);
        this.wasFor = 0;
      }
      if (this.still > RESTS_AFTER || (isStuck && this.spin.lengthSquared() < 9)) {
        this.velocity.setAll(0);
        this.spin.setAll(0);
        this.still = 0;
        return true;
      }
    }
    return false;
  }

  /** `ahead` is how much of the update is still to come after this. What's hinged is given as it is by the end of it. */
  private step(dt: number, obstacles: Obstacle[], ahead: number) {
    const { velocity, spin, at, make } = this;
    velocity.y -= GRAVITY * dt;
    at.addInPlaceFromFloats(velocity.x * dt, velocity.y * dt, velocity.z * dt);
    const turning = spin.length();
    if (turning > FASTEST_SPIN) spin.scaleInPlace(FASTEST_SPIN / turning);
    if (turning > 0.001) {
      Quaternion.RotationAxis(spin.scale(1 / turning), Math.min(turning, FASTEST_SPIN) * dt).multiplyToRef(this.turned, this.turned);
      this.turned.normalize();
    }

    const contacts = this.contacts(obstacles, ahead);
    this.isTouching = contacts.length > 0;
    for (const c of contacts) {
      const into = -Vector3.Dot(this.speedAt(c), c.normal);
      this.impact = Math.max(this.impact, into);
      c.leave = into > NO_BOUNCE ? into * make.bounce : 0;
    }
    // To and fro, or whichever comes first would always get the most of the weight, and it would creep.
    for (let i = 0; i < ITERATIONS; i++) {
      for (const c of contacts) this.resolve(c);
      contacts.reverse();
    }
    if (contacts.length === 0) return;

    const out = new Vector3();
    for (const { normal, depth } of contacts) {
      for (const axis of ["x", "y", "z"] as const) {
        const by = normal[axis] * Math.max(0, depth - SLOP);
        if (Math.abs(by) > Math.abs(out[axis])) out[axis] = by;
      }
    }
    at.addInPlace(out.scaleInPlace(0.7));
    spin.scaleInPlace(Math.exp(-make.drag * dt));
    if (make.ball && contacts.some((c) => c.normal.y > 0.5)) {
      const keep = Math.max(0, 1 - (ROLLS_OUT * dt) / Math.max(1e-6, velocity.length()));
      velocity.scaleInPlace(keep);
      spin.scaleInPlace(keep);
    }
    this.isSteady = isSupported(contacts);
    if (!this.isSteady || make.ball || velocity.lengthSquared() > STEADY ** 2 || spin.lengthSquared() > STEADY_TURNING ** 2) return;
    const left = Math.exp(-STEADIES * dt);
    velocity.scaleInPlace(left);
    spin.scaleInPlace(left);
  }

  /** Into a kept vector, good until the next time it's asked. */
  private speedAt({ arm, carried }: Contact) {
    return Vector3.CrossToRef(this.spin, arm, this.speed).addInPlace(this.velocity).subtractInPlace(carried);
  }

  private resolve(c: Contact) {
    const speed = this.speedAt(c);
    const along = Vector3.Dot(speed, c.normal);
    // What was pushed too hard before may be taken back.
    const push = Math.max(-c.push, (c.leave - along) / this.give(c.arm, c.normal));
    c.push += push;
    this.kick(c.arm, c.normal, push);
    const slide = speed.subtractInPlace(c.normal.scale(along));
    const sliding = slide.length();
    if (sliding < 1e-5) return;
    slide.scaleInPlace(-1 / sliding);
    // All the rubbing of the step together, or each pass would grip as hard as it can over again.
    const rub = c.rub.add(slide.scale(sliding / this.give(c.arm, slide)));
    const most = this.make.grip * c.push;
    const hard = rub.length();
    if (hard > most) rub.scaleInPlace(most / hard);
    this.kick(c.arm, rub.subtract(c.rub), 1);
    c.rub = rub;
  }

  /** How easily it's moved at a point, in a direction. */
  private give(arm: Vector3, direction: Vector3) {
    return 1 / this.make.mass + Vector3.CrossToRef(arm, direction, this.cross).lengthSquared() / this.inertia;
  }

  private kick(arm: Vector3, direction: Vector3, push: number) {
    direction.scaleAndAddToRef(push / this.make.mass, this.velocity);
    Vector3.CrossToRef(arm, direction, this.cross).scaleAndAddToRef(push / this.inertia, this.spin);
  }

  private contacts(obstacles: Obstacle[], ahead: number) {
    const { at, turn, points, arms, skin } = this;
    this.turned.toRotationMatrix(turn);
    points.forEach((p, i) => Vector3.TransformNormalToRef(p, turn, arms[i]));
    const found: Contact[] = [];
    const { middle, p } = this;
    const r = this.reach;
    for (const { min, max, hinge } of obstacles) {
      // Into the obstacle's own terms, which for one that isn't hinged are the world's. Written out, without making anything:
      // it's asked for every point of everything moving, for each obstacle near it, many times a frame.
      const angle = hinge ? hinge.angle - hinge.turning * ahead : 0;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const [hx, hy, hz] = hinge ? [hinge.at.x, hinge.at.y, hinge.at.z] : [0, 0, 0];
      const [mx, mz] = [at.x - hx, at.z - hz];
      middle.set(mx * cos - mz * sin, at.y - hy, mx * sin + mz * cos);
      if (middle.x < min.x - r || middle.x > max.x + r || middle.y < min.y - r || middle.y > max.y + r || middle.z < min.z - r || middle.z > max.z + r) continue;
      for (const arm of arms) {
        const [x, z] = [mx + arm.x, mz + arm.z];
        p.set(x * cos - z * sin, middle.y + arm.y, x * sin + z * cos);
        if (p.x <= min.x - skin || p.x >= max.x + skin || p.y <= min.y - skin || p.y >= max.y + skin || p.z <= min.z - skin || p.z >= max.z + skin) continue;
        let depth = Infinity;
        const normal = new Vector3();
        // A ball is round, past an edge too.
        if (skin) {
          const gap = p.subtract(Vector3.Clamp(p, min, max));
          const away = gap.length();
          if (away >= skin) continue;
          if (away > 1e-6) {
            depth = skin - away;
            normal.copyFrom(gap).scaleInPlace(1 / away);
          }
        }
        // Out through the nearest face that its middle is on the outside of.
        for (const anyFace of [false, true]) {
          if (depth < Infinity) break;
          for (const axis of ["x", "y", "z"] as const) {
            const [up, down] = [max[axis] + skin - p[axis], p[axis] - min[axis] + skin];
            if ((anyFace || middle[axis] > max[axis]) && up < depth) {
              depth = up;
              normal.setAll(0)[axis] = 1;
            }
            if ((anyFace || middle[axis] < min[axis]) && down < depth) {
              depth = down;
              normal.setAll(0)[axis] = -1;
            }
          }
        }
        const carried = new Vector3();
        if (hinge) {
          normal.copyFromFloats(normal.x * cos + normal.z * sin, normal.y, normal.z * cos - normal.x * sin);
          carried.copyFromFloats(hinge.turning * (at.z + arm.z - hinge.at.z), 0, -hinge.turning * (at.x + arm.x - hinge.at.x));
        }
        const touch = skin ? arm.subtract(normal.scale(skin)) : arm.clone();
        found.push({ arm: touch, normal, depth, carried, leave: 0, push: 0, rub: Vector3.Zero() });
      }
    }
    return found;
  }
}

/** Its weight is over what it's standing on. */
function isSupported(contacts: Contact[]) {
  const under = contacts.filter((c) => c.normal.y > 0.5);
  if (under.length === 0) return false;
  for (let i = 0; i < 12; i++) {
    const [x, z] = [Math.sin(i * 0.5236), Math.cos(i * 0.5236)];
    if (under.every((c) => c.arm.x * x + c.arm.z * z < -BALANCE)) return false;
  }
  return true;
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
