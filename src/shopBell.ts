import { TransformNode } from "./babylon";
import type { Door } from "./door";
import { Kit } from "./kit";
import type { World } from "./world";

/**
 * The bell over the door from the garage's shop to its workshop, on a spring, so the man under a car heard the shop. The top of
 * the door knocks it as it goes by a hand's width from shut, opening or shutting, so it rings for whatever goes through: the
 * officer, and anything else. An inch's crack doesn't reach it. Ringing is heard, as any noise they make is.
 */

/** Radians from shut where the door's top meets the bell's lever. */
const LEVER = 0.2;
/** How loud a ring is to the ghost, as their own noise (`World.makeNoise`). */
const LOUD = 0.9;
/** Seconds after they last touched the door that its ringing is still theirs. */
const THEIRS = 2;
/** How far it swings when knocked, and how fast that dies away (per second). */
const SWING = 0.5;
const DIES = 2.6;

export class ShopBell {
  private node: TransformNode;
  private door: Door;
  private wasPast: boolean;
  private since = Infinity;

  constructor(private world: World) {
    const { scene, house } = world;
    this.door = world.doors.find((d) => d.spec.name === "workshop door")!;
    const shop = house.rooms.hallway;
    // On the shop side of the door's head, on a bracket out from the wall.
    const { point } = this.door.spec;
    this.node = new TransformNode("shop-bell", scene);
    this.node.position.set(point.x + 0.16, 2.2, point.z);
    const kit = new Kit(scene, house.finishes);
    kit.box("shiny", [-0.15, 0.06, -0.006], [0, 0.075, 0.006], "#3a3833");
    // The coil, a few turns of wire, and the bell under it.
    for (let i = 0; i < 6; i++) kit.rod("shiny", [-0.005, 0.06 - i * 0.012, 0], [0.005, 0.054 - i * 0.012, 0], 0.03, "#5c5a52", 0.03, 8);
    kit.rod("shiny", [0, -0.01, 0], [0, -0.075, 0], 0.025, "#a08a48", 0.07, 14);
    kit.rod("shiny", [0, -0.075, 0], [0, -0.09, 0], 0.012, "#6e6040", 0.012, 6);
    for (const mesh of kit.build([shop])) mesh.parent = this.node;
    this.wasPast = this.isPast();
  }

  private isPast() {
    return Math.abs(this.door.angle - this.door.spec.shutAngle) > LEVER;
  }

  /** `rings` in the game that makes the sound, which a guest's is sent; the bell swings in both. */
  update(dt: number, rings: boolean) {
    const { world } = this;
    const isPast = this.isPast();
    if (isPast !== this.wasPast) {
      this.wasPast = isPast;
      this.since = 0;
      if (rings) {
        const at = this.node.position;
        world.audio.servantBell(at);
        const by = world.officers().find((officer) => officer.hasUsed(this.door, world.clock.time - THEIRS));
        if (by) world.makeNoise(at, LOUD, by);
      }
    }
    if (this.since === Infinity) return;
    this.since += dt;
    const swing = SWING * Math.exp(-DIES * this.since) * Math.sin(this.since * 19);
    if (Math.abs(swing) < 0.004) {
      this.since = Infinity;
      this.node.rotation.x = 0;
      return;
    }
    this.node.rotation.x = swing;
  }
}

