import { Color3, KeyboardEventTypes, Matrix, Ray, SpotLight, UniversalCamera, Vector3, type AbstractMesh } from "@babylonjs/core";
import { Flicker } from "./clock";
import { BARRIER } from "./house";
import type { Item } from "./props";
import type { Interactable, World } from "./world";

const REACH = 2;
const STRIDE = 1.0;
const WALK_SPEED = 0.35;
const SPRINT_SPEED = 0.62;
/** Materials cut light off at 1, one colour at a time, so much more than that burns a pale disc with a yellow rim. */
const FLASHLIGHT_INTENSITY = 1.4;
/**
 * Where it's held, from the eyes: to the right, down, and forward. Turns with the body, but doesn't tip when looking up or
 * down. Hardly to the right, so that shadows fall away from the player instead of always showing on the left of things.
 */
const HAND = new Vector3(0.05, -0.3, 0.15);
/** How far ahead its beam meets the middle of the view. */
const BEAM_MEETS = 3;
const blocksSight = (m: AbstractMesh) => m.checkCollisions && m.name !== BARRIER;
/** How quickly the view follows a step up or down, per second. */
const STEP_EASE = 9;

export class Player {
  readonly camera: UniversalCamera;
  readonly flashlight: SpotLight;
  readonly flicker: Flicker;
  flashlightOn = true;
  /** When they first went into the house. */
  enteredAt: number | null = null;
  private active = false;
  sprinting = false;
  private held: Item | null = null;
  private aimedAt: Interactable | undefined;
  private lastStep: Vector3;
  /** Height of what the view is standing on. Null until the first update. */
  private standing: number | null = null;
  private byMesh: Map<AbstractMesh, Interactable>;

  constructor(
    private world: World,
    private prompt: HTMLElement,
  ) {
    const { scene } = world;
    // The collision ellipsoid hangs below the camera, so 2 * ellipsoid.y is eye height.
    const camera = new UniversalCamera("player", new Vector3(0, 1.75, -6), scene);
    camera.ellipsoid = new Vector3(0.3, 0.85, 0.3);
    camera.checkCollisions = true;
    camera.applyGravity = true;
    camera.minZ = 0.05;
    camera.fov *= 1.1; // 10% wider than Babylon's default
    camera.speed = WALK_SPEED;
    camera.inertia = 0.5;
    camera.angularSensibility = 1000;
    camera.keysUp = [87]; // W
    camera.keysLeft = [65]; // A
    camera.keysDown = [83]; // S
    camera.keysRight = [68]; // D
    this.camera = camera;
    this.lastStep = camera.position.clone();

    const flashlight = new SpotLight("flashlight", HAND.clone(), new Vector3(0, 0, 1), 1.5, 16, scene); // wide enough to fade out before its edge
    flashlight.parent = camera;
    flashlight.diffuse = new Color3(1, 0.93, 0.78);
    flashlight.specular = flashlight.diffuse;
    flashlight.range = 14;
    flashlight.shadowMinZ = 0.1;
    flashlight.shadowMaxZ = 14;
    this.flashlight = flashlight;
    scene.onBeforeRenderObservable.add(() => this.aimFlashlight());
    this.flicker = new Flicker(world.clock, () => this.applyFlashlight());
    this.applyFlashlight();

    this.byMesh = new Map(world.interactables.map((i) => [i.mesh, i]));

    scene.onKeyboardObservable.add(({ type, event }) => {
      if (!this.active) return;
      const down = type === KeyboardEventTypes.KEYDOWN;
      if (event.code === "ShiftLeft") this.sprinting = down;
      if (!down || event.repeat) return;
      if (event.code === "KeyF") this.toggleFlashlight();
      if (event.code === "KeyE") this.use();
    });
  }

  get isActive() {
    return this.active;
  }

  /** Turns all player input on or off. */
  setActive(active: boolean) {
    this.active = active;
    this.sprinting = false;
    if (active) this.camera.attachControl(true);
    else this.camera.detachControl();
  }

  get position() {
    return this.camera.globalPosition;
  }

  get forward() {
    return this.camera.getForwardRay().direction;
  }

  get room() {
    return this.world.roomAt(this.position);
  }

  isFacing(point: Vector3, minDot: number) {
    return Vector3.Dot(this.forward, point.subtract(this.position).normalize()) > minDot;
  }

  /** No wall, door or furniture between the player's eyes and the point. */
  hasLineOfSight(point: Vector3) {
    const toPoint = point.subtract(this.position);
    // Stops short, so a shut door doesn't hide itself. Walls are thicker than that.
    const ray = new Ray(this.position.clone(), toPoint.normalizeToNew(), Math.max(0, toPoint.length() - 0.1));
    return !this.world.scene.pickWithRay(ray, blocksSight)?.hit;
  }

  /** The point falls inside the picture on screen, edges included, and nothing is in the way. */
  canSee(point: Vector3) {
    const { camera } = this;
    const engine = this.world.scene.getEngine();
    const width = engine.getRenderWidth();
    const height = engine.getRenderHeight();
    const onScreen = Vector3.Project(point, Matrix.IdentityReadOnly, camera.getTransformationMatrix(), camera.viewport.toGlobal(width, height));
    const inView = onScreen.z > 0 && onScreen.z < 1 && onScreen.x >= 0 && onScreen.x <= width && onScreen.y >= 0 && onScreen.y <= height;
    return inView && this.hasLineOfSight(point);
  }

  /** The point is in the flashlight's beam. */
  isLighting(point: Vector3) {
    return this.flashlightOn && this.flicker.level > 0 && this.isFacing(point, 0.88) && this.hasLineOfSight(point);
  }

  take(item: Item) {
    this.held = item;
    item.pickUp();
  }

  throwHeld() {
    this.releaseHeld(this.forward.scale(7).add(new Vector3(0, 1, 0)));
  }

  /** Shoves the player sideways, still stopping at walls. */
  push(by: Vector3) {
    this.camera.cameraDirection.addInPlace(by);
  }

  update(dt: number) {
    const { scene, audio } = this.world;
    this.camera.speed = this.sprinting ? SPRINT_SPEED : WALK_SPEED;
    this.followGround(dt);
    audio.updateListener(this.camera);

    if (this.enteredAt === null && this.world.isIndoors(this.position)) this.enteredAt = this.world.clock.time;

    const hit = scene.pickWithRay(this.camera.getForwardRay(REACH))?.pickedMesh;
    this.aimedAt = hit ? this.byMesh.get(hit) : undefined;
    const label = this.held ? "Drop   [Click] Throw" : this.aimedAt?.label();
    this.prompt.hidden = !label;
    if (label) this.prompt.textContent = `[E] ${label}`;

    if (this.held) {
      const target = this.holdPoint();
      const follow = 1 - Math.exp(-15 * dt);
      Vector3.LerpToRef(this.held.mesh.position, target, follow, this.held.mesh.position);
    }

    if (Vector3.Distance(this.camera.position, this.lastStep) > STRIDE) {
      this.lastStep.copyFrom(this.camera.position);
      audio.footstep();
      this.world.makeNoise(this.position, this.sprinting ? 0.5 : 0.05);
    }
  }

  /** The body walks on one flat level everywhere. Only the view rises and falls with the grass, steps and floors. */
  private followGround(dt: number) {
    const { camera } = this;
    const down = new Ray(camera.position.clone(), Vector3.Down(), 3);
    const under = this.world.scene.pickWithRay(down, (m) => m.name === "ground" || m.name === "porch" || m.name === "floor");
    const height = under?.pickedPoint?.y;
    if (height === undefined) return;
    const before = this.standing ?? 0;
    this.standing = this.standing === null ? height : before + (height - before) * (1 - Math.exp(-STEP_EASE * dt));
    const change = this.standing - before;
    camera.position.y += change;
    camera.ellipsoidOffset.y -= change;
  }

  private use() {
    if (this.held) this.releaseHeld(Vector3.Zero());
    else this.aimedAt?.interact();
  }

  private releaseHeld(velocity: Vector3) {
    if (!this.held) return;
    this.held.mesh.position.copyFrom(this.holdPoint());
    this.held.launch(velocity, true);
    this.held = null;
  }

  /** In front of the player, pulled back so it never ends up inside a wall. */
  private holdPoint() {
    const ray = this.camera.getForwardRay(0.95);
    const hit = this.world.scene.pickWithRay(ray, blocksSight);
    const distance = hit?.hit ? Math.max(0, hit.distance - 0.25) : 0.7;
    const point = this.position.add(ray.direction.scale(distance));
    point.y -= 0.15;
    return point;
  }

  private toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn;
    if (this.flicker.level > 0) this.world.audio.click(this.position);
    else this.world.audio.deadClick(this.position);
    this.applyFlashlight();
  }

  /** It's parented to the camera, so the pitch has to be taken back out of the hand's place. */
  private aimFlashlight() {
    const [sin, cos] = [Math.sin(this.camera.rotation.x), Math.cos(this.camera.rotation.x)];
    const { position, direction } = this.flashlight;
    position.set(HAND.x, HAND.y * cos + HAND.z * sin, HAND.z * cos - HAND.y * sin);
    direction.set(-position.x, -position.y, BEAM_MEETS - position.z).normalize();
  }

  private applyFlashlight() {
    this.flashlight.intensity = this.flashlightOn ? FLASHLIGHT_INTENSITY * this.flicker.level : 0;
  }
}
