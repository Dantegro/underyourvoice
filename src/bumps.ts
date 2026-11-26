import { Collider, Engine, Vector3, type AbstractMesh, type ICollisionCoordinator, type Nullable, type Scene } from "./babylon";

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
    displacement.divideToRef(collider._radius, this.scaledVelocity);
    collider.collidedMesh = null;
    collider._retry = 0;
    collider._initialVelocity = this.scaledVelocity;
    collider._initialPosition = this.scaledPosition;
    this.collide(this.scaledPosition, this.scaledVelocity, collider, maximumRetry, this.finalPosition, slideOnCollide, excludedMesh);
    this.finalPosition.multiplyInPlace(collider._radius);
    onNewPosition(collisionIndex, this.finalPosition, collider.collidedMesh);
    return this.finalPosition;
  }

  /** As Babylon's, but only through what may be solid. */
  private collide(position: Vector3, velocity: Vector3, collider: Collider, maximumRetry: number, finalPosition: Vector3, slideOnCollide: boolean, excludedMesh: Nullable<AbstractMesh>) {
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
      collider._getResponse(position, velocity, slideOnCollide);
      if (!slideOnCollide) velocity.setAll(0);
    }
    if (velocity.length() <= closeDistance) {
      finalPosition.copyFrom(position);
      return;
    }
    collider._retry++;
    this.collide(position, velocity, collider, maximumRetry, finalPosition, slideOnCollide, excludedMesh);
  }

  private candidates() {
    if (this.isStale) {
      this.isStale = false;
      this.solid = this.scene.meshes.filter((m) => m.checkCollisions || this.toggling.has(m));
    }
    return this.solid;
  }
}
