import { Matrix, Vector3, type Scene, type UniversalCamera } from "./babylon";
import type { Lens } from "./lens";
import type { World } from "./world";

/** Metres a second at a run. */
const FULL_SPEED = 3;

/**
 * The view moving as if on somebody: dipping with each step, leaning into turns, breathing, and shaking when frightened.
 * It's put on just before drawing and taken off straight after, so nothing else ever sees it.
 */
export class ViewMotion {
  /** Player setting. 0 keeps the view perfectly still. */
  amount = 1;
  private last: Vector3;
  private lastYaw: number;
  private pace = 0;
  private strafe = 0;
  private turn = 0;
  private time = Math.random() * 50;
  private readonly held = { position: new Vector3(), rotation: new Vector3(), on: false, light: null as Vector3 | null };
  private readonly lightAt = new Vector3();
  private readonly unshaken = new Matrix();

  constructor(
    private world: World,
    private camera: UniversalCamera,
    private lens: Lens,
    scene: Scene,
  ) {
    this.last = camera.position.clone();
    this.lastYaw = camera.rotation.y;
    scene.onBeforeRenderObservable.add(() => this.put(scene.getEngine().getDeltaTime() / 1000));
    scene.onAfterRenderObservable.add(() => this.take());
  }

  private put(elapsed: number) {
    const { camera, held } = this;
    const dt = Math.min(0.1, Math.max(0.001, elapsed));
    const playing = this.world.player.isActive;
    this.measure(dt);
    if (playing) this.time += dt;
    held.position.copyFrom(camera.position);
    held.rotation.copyFrom(camera.rotation);
    held.on = true;
    const { time, lens } = this;
    const fear = this.world.heart.intensity;
    lens.pulse = fear;
    const size = this.amount;
    if (size === 0) {
      // Babylon only straightens this when the roll changes, and it no longer does.
      camera.upVector.set(0, 1, 0);
      return;
    }

    const light = this.world.player.flashlight;
    if (light.parent === camera) Vector3.TransformCoordinatesToRef(light.position, camera.getWorldMatrix(), this.lightAt);

    // A dip for each step, as long as their stride is at the pace they're going, and so in time with what's heard of it.
    const step = this.world.player.walk.step;
    const run = Math.min(1.5, this.pace / FULL_SPEED);
    const breath = Math.sin(time * (1.5 + 1.6 * fear)) * (0.5 + 0.9 * fear);
    const unsteady = lens.shake * (0.0011 + 0.002907 * fear + 0.0016 * run);
    const wander = (a: number, b: number, c: number) => Math.sin(time * a) + 0.6 * Math.sin(time * b + 1.3) + 0.35 * Math.sin(time * c + 4.1);

    const aside = Math.cos(step) * 0.016 * run * size;
    const yaw = camera.rotation.y;
    camera.position.x += Math.cos(yaw) * aside;
    camera.position.z -= Math.sin(yaw) * aside;
    camera.position.y += ((Math.abs(Math.sin(step)) - 0.5) * 0.034 * run + breath * 0.0035) * size;
    camera.rotation.x += (Math.sin(step * 2) * 0.0042 * run * lens.shake + breath * 0.0016 + wander(1.1, 2.7, 5.9) * unsteady * 0.5) * size;
    camera.rotation.y += (Math.cos(step) * 0.0034 * run * lens.shake + wander(0.9, 2.3, 6.7) * unsteady * 0.5) * size;
    camera.rotation.z += (-this.strafe * 0.016 - this.turn * 0.014 * lens.shake + Math.cos(step) * 0.0045 * run + wander(0.7, 1.9, 4.3) * unsteady * 0.5) * size;
    // Going down, and pushing along the floor (`collapse.ts`).
    const { collapse } = this.world.player;
    camera.rotation.x += collapse.pitch * size;
    camera.rotation.z += collapse.roll * size;
    // Touched from behind (`touch.ts`): the head comes up at a breath, a shove at the shoulder, a weight leaned on them.
    const touched = this.world.player.touch.view;
    if (touched) {
      camera.rotation.x += touched.pitch * size;
      camera.rotation.y += touched.turn * size;
      camera.rotation.z += touched.roll * size;
      camera.position.x += Math.sin(yaw) * touched.forward * size;
      camera.position.z += Math.cos(yaw) * touched.forward * size;
    }
    this.holdLight();
  }

  /**
   * The flashlight hangs from the camera, but it's in their hand, which has its own sway (`Player.aimFlashlight`). Moved with
   * the head's, every shadow it throws swam while they were frightened (2026-11-29). It still points as the view does, so
   * only where it is is kept.
   */
  private holdLight() {
    const { camera, held } = this;
    const light = this.world.player.flashlight;
    if (light.parent !== camera) return;
    held.light = light.position;
    camera.getWorldMatrix().invertToRef(this.unshaken);
    // Assigned rather than changed in place, as the light needs, and `take` puts back the one it had.
    light.position = Vector3.TransformCoordinates(this.lightAt, this.unshaken);
  }

  /** Puts the camera back where it really is. Also after a frame that threw before it was drawn, or the sway would stay. */
  take() {
    const { camera, held } = this;
    if (!held.on) return;
    held.on = false;
    camera.position.copyFrom(held.position);
    camera.rotation.copyFrom(held.rotation);
    if (held.light) this.world.player.flashlight.position = held.light;
    held.light = null;
  }

  private measure(dt: number) {
    const { camera } = this;
    let [x, z] = [camera.position.x - this.last.x, camera.position.z - this.last.z];
    this.last.copyFrom(camera.position);
    // Put somewhere else, slid into a place to hide or leant in to a peephole: none of it is walked.
    if (Math.hypot(x, z) > 1 || this.world.player.hiding || this.world.player.peeping) x = z = 0;
    const yaw = camera.rotation.y;
    let turned = yaw - this.lastYaw;
    this.lastYaw = yaw;
    if (Math.abs(turned) > 1) turned = 0;
    const speed = Math.min(8, Math.hypot(x, z) / dt);
    const sideways = (x * Math.cos(yaw) - z * Math.sin(yaw)) / dt / FULL_SPEED;
    const ease = (rate: number) => 1 - Math.exp(-rate * dt);
    this.pace += (speed - this.pace) * ease(7);
    this.strafe += (Math.max(-1.3, Math.min(1.3, sideways)) - this.strafe) * ease(6);
    this.turn += (Math.max(-1, Math.min(1, turned / dt / 4)) - this.turn) * ease(5);
  }
}
