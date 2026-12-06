import HavokPhysics from "@babylonjs/havok";
import havokWasm from "@babylonjs/havok/lib/esm/HavokPhysics.wasm?url";
import { HavokPlugin, PhysicsBody, PhysicsMotionType, PhysicsShapeBox, PhysicsShapeContainer, PhysicsShapeConvexHull, PhysicsShapeSphere, Quaternion, TransformNode, Vector3, type Mesh, type PhysicsShape, type Scene } from "./babylon";
import type { Make, Obstacle } from "./body";

/**
 * Havok, for what's loose (2026-12-06): things fall, tumble, roll, stack and knock each other over, and doors, drawers and
 * sashes shove them. What's in the way is the house's solids and floors, all one body that never moves, and each door, drawer
 * and sash a box that's moved where the game has it (`Mover`). It's stepped by the game, on its clock (`stepPhysics`), never by
 * Babylon's render loop, so pausing and fast simulation work. Only the host's game steps it; a guest's is sent where things are.
 *
 * Loose things the game isn't following (lying still, or in a hand) aren't read back: setting a mesh's position redraws the
 * shadows it's in. One that Havok moves all the same, knocked by something, says so (`isNudged`) and is followed again.
 */
const STEP = 1 / 120;
const MOST_STEPS = 8;
/** A door's corner goes no further than this in a step, so a slam sweeps what's in its way rather than landing in it. */
const SWEEPS = 0.05;
const MOST_SWEEPING_STEPS = 24;
const GRAVITY = 9.8;
/** Lying still, and going this fast: it's been knocked. */
const NUDGED = 0.15;
const NUDGED_TURNING = 1.5;
/** Or moved this far, or turned this far, slowly: pushed gently, by a door or a drawer. */
const DRIFTS = 0.01;
const DRIFTS_TURNING = 0.1;
/** A door's corner that has gone further than this in a frame was put there, not swung. */
const JUMPS = 1.5;
/** Broken pieces pass through each other: heaped up, they'd push themselves apart. */
const PIECES = 2;
const ALL = 0xffffffff;

const havok = HavokPhysics({ locateFile: () => havokWasm });

/** Put where its node is, at once. Havok isn't told where nodes are every step, so that it can move what isn't followed. */
function teleport(plugin: HavokPlugin, body: PhysicsBody, node: TransformNode) {
  body.disablePreStep = false;
  plugin.setPhysicsBodyTransformation(body, node);
  body.disablePreStep = true;
}

/** What Havok has of one loose thing. Its place and speeds are the game's, shared with `Body`. */
export class Loose {
  body: PhysicsBody | null = null;
  private shape: PhysicsShape | null = null;
  /** Followed by the game: read back every step. */
  isFollowed = false;
  /** In a hand: nothing touches it and it doesn't fall. */
  isHeld = false;
  /** Since the game last asked: the hardest it was hit (speed lost or gained, beyond falling), and whether it touched anything. */
  impact = 0;
  isTouching = false;
  /** Lying still, and moved by something all the same. */
  isNudged = false;
  /** Lying still: how far Havok has moved and turned it since it was last put where its mesh is. Shaking in place cancels out. */
  readonly drift = new Vector3();
  readonly driftTurned = new Vector3();
  /** As it was last given to Havok or read from it. */
  readonly at = new Vector3(NaN, NaN, NaN);
  readonly turned = new Quaternion(NaN, NaN, NaN, NaN);
  readonly velocity = new Vector3();
  readonly spin = new Vector3();
  readonly before = new Vector3();

  constructor(
    readonly mesh: Mesh,
    readonly make: Make,
    /** The game's own speeds. */
    readonly speed: Vector3,
    readonly turning: Vector3,
  ) {
    if (physics) physics.add(this);
    else waiting.push(this);
  }

  /** Made in Havok, where its mesh is. */
  create(scene: Scene) {
    const { mesh, make } = this;
    this.body = new PhysicsBody(mesh, PhysicsMotionType.DYNAMIC, false, scene);
    this.body.disableSync = true;
    this.shape = make.ball ? new PhysicsShapeSphere(Vector3.Zero(), make.ball, scene) : new PhysicsShapeConvexHull(mesh, scene);
    this.shape.material = { friction: make.grip, restitution: make.bounce };
    this.body.shape = this.shape;
    this.body.setMassProperties({ mass: make.mass });
    // Turning slows by itself only a little: it's what it touches that stops it.
    this.body.setAngularDamping(make.ball ? 0.5 : make.drag * 0.15);
    this.body.setLinearDamping(0.02);
    this.hold(this.isHeld);
  }

  /** Put back where its mesh is, still, at the next step: what Havok did to it since is forgotten. */
  resync() {
    this.at.set(NaN, NaN, NaN);
    this.velocity.set(NaN, NaN, NaN);
    this.spin.set(NaN, NaN, NaN);
    this.drift.setAll(0);
    this.driftTurned.setAll(0);
    this.isNudged = false;
  }

  hold(isHeld: boolean) {
    this.isHeld = isHeld;
    if (!this.body || !this.shape) return;
    const group = this.make.isPiece ? PIECES : 1;
    this.shape.filterMembershipMask = isHeld ? 0 : group;
    this.shape.filterCollideMask = isHeld ? 0 : this.make.isPiece ? ALL - PIECES : ALL;
    this.body.setMotionType(isHeld ? PhysicsMotionType.ANIMATED : PhysicsMotionType.DYNAMIC);
    // Babylon turns its own syncing back on with that, which would move every mesh every step and redraw its shadows.
    this.body.disableSync = true;
    if (!isHeld) this.body.setMassProperties({ mass: this.make.mass });
  }

  remove() {
    if (physics) physics.remove(this);
    else if (waiting.includes(this)) waiting.splice(waiting.indexOf(this), 1);
    this.body?.dispose();
    this.shape?.dispose();
    this.body = null;
  }
}

/** A box moved where the game has it, a door or a drawer, given as loose things used to bump into it (`Obstacle`). */
class Mover {
  private readonly node: TransformNode;
  readonly body: PhysicsBody;
  private shape: PhysicsShape | null = null;
  private readonly size = new Vector3();
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly fromTurned = new Quaternion();
  private readonly toTurned = new Quaternion();
  private isMoving = false;
  /** How far its furthest corner goes this frame. */
  jump = 0;
  private readonly p = new Vector3();
  private readonly q = new Quaternion();

  constructor(
    private readonly scene: Scene,
    private readonly plugin: HavokPlugin,
    private readonly where: () => Obstacle | null,
  ) {
    this.node = new TransformNode("mover", scene);
    this.node.position.set(0, -100, 0);
    this.node.rotationQuaternion = new Quaternion();
    this.body = new PhysicsBody(this.node, PhysicsMotionType.ANIMATED, false, scene);
    this.body.disableSync = true;
    this.aim(true);
  }

  /** Where it's going this frame, and whether it's put there at once. */
  aim(isPut = false) {
    const box = this.where();
    const { p, q } = this;
    if (box) {
      const angle = box.hinge?.angle ?? 0;
      Quaternion.RotationYawPitchRollToRef(angle, 0, 0, q);
      box.min.add(box.max).scaleInPlace(0.5).rotateByQuaternionToRef(q, p);
      if (box.hinge) p.addInPlace(box.hinge.at);
      const size = box.max.subtract(box.min);
      if (!this.shape || !size.equalsWithEpsilon(this.size, 0.002)) {
        this.size.copyFrom(size);
        this.shape?.dispose();
        this.shape = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), size, this.scene);
        this.shape.material = { friction: 0.8, restitution: 0 };
        this.body.shape = this.shape;
      }
    } else {
      p.set(0, -100, 0);
      q.set(0, 0, 0, 1);
    }
    const { node } = this;
    // How far its furthest corner has gone: its middle's way, and the corner's around its middle.
    const turned = 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(q, node.rotationQuaternion!))));
    const jump = Vector3.Distance(p, node.position) + 0.5 * Math.hypot(this.size.x, this.size.z) * turned;
    const wasMoving = this.isMoving;
    this.isMoving = jump > 1e-5;
    this.jump = 0;
    if (isPut || jump > JUMPS || !box) {
      node.position.copyFrom(p);
      node.rotationQuaternion!.copyFrom(q);
      if (this.isMoving || isPut) teleport(this.plugin, this.body, node);
      this.isMoving = false;
      if (wasMoving) this.stop();
      return;
    }
    if (!this.isMoving) {
      if (wasMoving) this.stop();
      return;
    }
    this.jump = jump;
    this.from.copyFrom(node.position);
    this.fromTurned.copyFrom(node.rotationQuaternion!);
    this.to.copyFrom(p);
    this.toTurned.copyFrom(q);
    node.position.copyFrom(p);
    node.rotationQuaternion!.copyFrom(q);
  }

  /** Part of the way there, for one of the frame's steps: Havok gives it the speed to get there, which is what shoves. */
  stepTo(share: number) {
    if (!this.isMoving) return;
    Vector3.LerpToRef(this.from, this.to, share, this.p);
    Quaternion.SlerpToRef(this.fromTurned, this.toTurned, share, this.q);
    this.plugin.setTargetTransform(this.body, this.p, this.q);
  }

  private stop() {
    this.body.setLinearVelocity(Vector3.Zero());
    this.body.setAngularVelocity(Vector3.Zero());
  }
}

class Physics {
  private readonly loose: Loose[] = [];
  private readonly bodies: PhysicsBody[] = [];
  private readonly movers: Mover[];
  private readonly turning = new Vector3();

  constructor(
    private readonly scene: Scene,
    readonly plugin: HavokPlugin,
    solids: { min: Vector3; max: Vector3 }[],
    moving: (() => Obstacle | null)[],
  ) {
    const node = new TransformNode("solids", scene);
    const house = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
    const all = new PhysicsShapeContainer(scene);
    for (const { min, max } of solids) {
      const box = new PhysicsShapeBox(min.add(max).scaleInPlace(0.5), Quaternion.Identity(), max.subtract(min), scene);
      box.material = { friction: 0.8, restitution: 0 };
      all.addChild(box);
    }
    house.shape = all;
    this.bodies.push(house);
    this.movers = moving.map((where) => new Mover(scene, plugin, where));
    for (const mover of this.movers) this.bodies.push(mover.body);
  }

  add(loose: Loose) {
    loose.create(this.scene);
    this.loose.push(loose);
    this.bodies.push(loose.body!);
  }

  remove(loose: Loose) {
    const i = this.loose.indexOf(loose);
    if (i >= 0) this.loose.splice(i, 1);
    const j = loose.body ? this.bodies.indexOf(loose.body) : -1;
    if (j >= 0) this.bodies.splice(j, 1);
  }

  step(dt: number) {
    if (dt <= 0) return;
    const { plugin } = this;
    // What the game has moved, put there; what it has set going, set going.
    for (const l of this.loose) {
      const { mesh, body } = l;
      if (!body) continue;
      const turned = mesh.rotationQuaternion!;
      if (!mesh.position.equalsWithEpsilon(l.at, 1e-5) || !turned.equalsWithEpsilon(l.turned, 1e-6)) {
        teleport(plugin, body, mesh);
        l.at.copyFrom(mesh.position);
        l.turned.copyFrom(turned);
        l.drift.setAll(0);
        l.driftTurned.setAll(0);
      }
      if (l.isHeld) continue;
      if (!l.speed.equalsWithEpsilon(l.velocity, 1e-6)) body.setLinearVelocity(l.speed);
      if (!l.turning.equalsWithEpsilon(l.spin, 1e-6)) body.setAngularVelocity(l.turning);
      l.velocity.copyFrom(l.speed);
      l.spin.copyFrom(l.turning);
    }
    let jump = 0;
    for (const mover of this.movers) {
      mover.aim();
      jump = Math.max(jump, mover.jump);
    }
    const steps = Math.max(Math.min(MOST_STEPS, Math.max(1, Math.ceil(dt / STEP - 0.01))), Math.min(MOST_SWEEPING_STEPS, Math.ceil(jump / SWEEPS)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      for (const mover of this.movers) mover.stepTo((i + 1) / steps);
      for (const l of this.loose) if (l.isFollowed) l.before.copyFrom(l.velocity);
      plugin.executeStep(h, this.bodies);
      for (const l of this.loose) {
        const { body } = l;
        if (!body || l.isHeld) continue;
        if (!l.isFollowed) {
          body.getLinearVelocityToRef(l.before);
          body.getAngularVelocityToRef(this.turning);
          const speed = l.before.length();
          l.drift.addInPlace(l.before.scaleInPlace(h));
          l.driftTurned.addInPlaceFromFloats(this.turning.x * h, this.turning.y * h, this.turning.z * h);
          if (speed > NUDGED || this.turning.lengthSquared() > NUDGED_TURNING ** 2 || l.drift.lengthSquared() > DRIFTS ** 2 || l.driftTurned.lengthSquared() > DRIFTS_TURNING ** 2) {
            // Hit while it lay still: from nothing to this is the blow, heard and maybe breaking it (`Item.knock`).
            if (!l.isNudged) l.impact = Math.max(l.impact, speed / (1 + l.make.bounce));
            l.isNudged = l.isTouching = true;
          }
          continue;
        }
        body.getLinearVelocityToRef(l.velocity);
        body.getAngularVelocityToRef(l.spin);
        // What touching it did to its speed, beyond what falling does.
        l.before.y -= GRAVITY * h;
        const change = Vector3.Distance(l.velocity, l.before);
        if (change > 0.4 * GRAVITY * h) l.isTouching = true;
        l.impact = Math.max(l.impact, change / (1 + l.make.bounce));
        plugin.sync(body);
      }
    }
    for (const l of this.loose) {
      if (!l.isFollowed || !l.body) continue;
      l.at.copyFrom(l.mesh.position);
      l.turned.copyFrom(l.mesh.rotationQuaternion!);
      l.speed.copyFrom(l.velocity);
      l.turning.copyFrom(l.spin);
    }
  }

  /** Everything let fall onto what it's on, together, as the house is first put together. */
  settle() {
    for (const l of this.loose) l.isFollowed = !l.isHeld;
    for (let i = 0; i < 90; i++) this.step(1 / 60);
    for (const l of this.loose) {
      l.isFollowed = false;
      l.isNudged = false;
      l.speed.setAll(0);
      l.turning.setAll(0);
      l.mesh.computeWorldMatrix(true);
    }
  }
}

let physics: Physics | null = null;
const waiting: Loose[] = [];

/**
 * Havok, once it has loaded, with the house's solids and what moves in it. Loose things made before then are made in it
 * now and let settle.
 */
export async function startPhysics(scene: Scene, solids: { min: Vector3; max: Vector3 }[], moving: (() => Obstacle | null)[]) {
  const plugin = new HavokPlugin(true, await havok);
  scene.enablePhysics(new Vector3(0, -GRAVITY, 0), plugin);
  // Stepped by the game, never by Babylon's render loop.
  scene.physicsEnabled = false;
  physics = new Physics(scene, plugin, solids, moving);
  for (const l of waiting.splice(0)) physics.add(l);
  physics.settle();
}

export const isPhysicsRunning = () => physics !== null;

export function stepPhysics(dt: number) {
  physics?.step(dt);
}
