import { Collider, Engine, Vector3, type AbstractMesh, type ICollisionCoordinator, type Nullable, type Scene } from "./babylon";

/**
 * The player's body, which is what bumps: an upright ellipsoid this wide across, this tall from its middle, with its middle
 * this high over the floor. Twice `half` is where their eyes are. What has to keep clear of them (openables, doors) goes by it.
 */
export const BODY = { radius: 0.3, half: 0.85, centre: 0.9 };

/** Times a step along the floor may turn off something it met: a squeeze touching both sides takes several. */
const SLIDES = 6;

/**
 * What the player bumps into. Babylon's own looks through every mesh in the scene, several times a frame, though only a
 * third of them are solid. This keeps a list of what's solid, made again whenever a mesh is added or taken away.
 * `toggling` is what's solid only some of the time, and is always on the list: anything else made solid in play has to be
 * added to it, or it's walked through.
 */
export class Bumps implements ICollisionCoordinator {
  toggling = new Set<AbstractMesh>();
  private scene!: Scene;
  private solid: AbstractMesh[] = [];
  private isStale = true;
  private readonly scaledPosition = Vector3.Zero();
  private readonly scaledVelocity = Vector3.Zero();
  private readonly finalPosition = Vector3.Zero();
  private readonly destination = Vector3.Zero();
  private readonly away = Vector3.Zero();

  init(scene: Scene) {
    this.scene = scene;
    const stale = () => void (this.isStale = true);
    scene.onNewMeshAddedObservable.add(stale);
    scene.onMeshRemovedObservable.add(stale);
  }

  createCollider() {
    return new Collider();
  }

  getNewPosition(
    position: Vector3,
    displacement: Vector3,
    collider: Collider,
    maximumRetry: number,
    excludedMesh: Nullable<AbstractMesh>,
    onNewPosition: (collisionIndex: number, newPosition: Vector3, collidedMesh: Nullable<AbstractMesh>) => void,
    collisionIndex: number,
    slideOnCollide = true,
  ) {
    position.divideToRef(collider._radius, this.scaledPosition);
    collider.collidedMesh = null;
    // The body only ever moves along the floor (the view does the climbing: `Player.followGround`), so the walk is worked out
    // flat, with every retry its own, and then what gravity pulls is a move of its own straight down onto the floor. Together,
    // the floor took one of Babylon's three every frame, and a squeeze between two things touching both ran out of them.
    this.finalPosition.copyFrom(this.scaledPosition);
    if (displacement.x !== 0 || displacement.z !== 0) {
      this.scaledVelocity.set(displacement.x / collider._radius.x, 0, displacement.z / collider._radius.z);
      collider._retry = 0;
      collider._initialVelocity = this.scaledVelocity;
      collider._initialPosition = this.scaledPosition;
      this.collide(this.scaledPosition, this.scaledVelocity, collider, Math.max(maximumRetry, SLIDES), this.finalPosition, slideOnCollide, excludedMesh, true);
    }
    if (displacement.y !== 0) {
      this.scaledPosition.copyFrom(this.finalPosition);
      this.scaledVelocity.set(0, displacement.y / collider._radius.y, 0);
      collider._retry = 0;
      collider._initialVelocity = this.scaledVelocity;
      collider._initialPosition = this.scaledPosition;
      this.collide(this.scaledPosition, this.scaledVelocity, collider, maximumRetry, this.finalPosition, slideOnCollide, excludedMesh, false);
    }
    this.finalPosition.multiplyInPlace(collider._radius);
    onNewPosition(collisionIndex, this.finalPosition, collider.collidedMesh);
    return this.finalPosition;
  }

  /**
   * As Babylon's, but only through what may be solid. `isFlat` keeps it along the floor: whatever it meets turns it as a
   * wall standing straight up would. A low edge meets the body's round underside, whose slant made part of each step a
   * climb that gravity took back, so walking along a bed or a low table dragged on it.
   */
  private collide(position: Vector3, velocity: Vector3, collider: Collider, maximumRetry: number, finalPosition: Vector3, slideOnCollide: boolean, excludedMesh: Nullable<AbstractMesh>, isFlat: boolean) {
    const closeDistance = Engine.CollisionsEpsilon * 10;
    if (collider._retry >= maximumRetry) {
      finalPosition.copyFrom(position);
      return;
    }
    const collisionMask = excludedMesh ? excludedMesh.collisionMask : collider.collisionMask;
    collider._initialize(position, velocity, closeDistance);
    for (const mesh of excludedMesh?.surroundingMeshes ?? this.candidates()) {
      if (mesh.checkCollisions && mesh.isEnabled() && mesh.subMeshes && mesh !== excludedMesh && (collisionMask & mesh.collisionGroup) !== 0) mesh._checkCollision(collider);
    }
    if (!collider.collisionFound) {
      position.addToRef(velocity, finalPosition);
      return;
    }
    if (velocity.x !== 0 || velocity.y !== 0 || velocity.z !== 0) {
      if (isFlat && slideOnCollide) this.slideFlat(position, velocity, collider, closeDistance);
      else collider._getResponse(position, velocity, slideOnCollide);
      if (!slideOnCollide) velocity.setAll(0);
    }
    if (velocity.length() <= closeDistance) {
      finalPosition.copyFrom(position);
      return;
    }
    collider._retry++;
    this.collide(position, velocity, collider, maximumRetry, finalPosition, slideOnCollide, excludedMesh, isFlat);
  }

  /** Up to what it met, then on along it, as against a wall: the rest of the move less the part into what it met. */
  private slideFlat(position: Vector3, velocity: Vector3, collider: Collider, closeDistance: number) {
    const { y } = position;
    position.addToRef(velocity, this.destination);
    collider._getResponse(position, velocity, true);
    // Babylon's own steps off what it met along the slant; along the floor instead, and as far as it would have.
    position.y = y;
    const away = position.subtractToRef(collider.intersectionPoint, this.away);
    away.y = 0;
    const out = away.length();
    this.destination.subtractToRef(position, velocity);
    velocity.y = 0;
    if (out < 1e-9) return;
    away.scaleInPlace(1 / out);
    position.addInPlaceFromFloats(away.x * closeDistance, 0, away.z * closeDistance);
    const into = Vector3.Dot(velocity, away);
    if (into < 0) velocity.subtractInPlace(away.scaleInPlace(into));
  }

  private candidates() {
    if (this.isStale) {
      this.isStale = false;
      this.solid = this.scene.meshes.filter((m) => m.checkCollisions || this.toggling.has(m));
    }
    return this.solid;
  }
}
