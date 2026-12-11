import { Color3, MeshBuilder, StandardMaterial, Vector3, type Mesh } from "./babylon";
import { CAR } from "./stationSpots";
import type { Interactable, World } from "./world";

/** As loud as anything they can make: a horn in a tin shed. */
const LOUD = 1;
/** Seconds between taps of it, and that its lamps stay up when it's held down by nobody. */
const TAP_APART = 0.8;
const HELD = 3.6;
/** Out from the car's middle to its headlamps, how high, and how far in from its nose (`car` in `stationFurnish.ts`). */
const LAMP_OUT = CAR.wide / 2 - 0.17;
const LAMP_Y = 0.7;
const LAMP_IN = 0.11;

/**
 * The car on the ramp in the garage's workshop (2026-12-11), whose battery should be long flat. Through its open window its
 * horn can be sounded, as loud as anything they've got, which brings whatever's here. And the ghost can lean on it (`horn` in
 * `ghostActions.ts`): the horn held down by nobody, the headlamps coming up with it, then dying back. The lamps are glowing
 * surfaces, as the motel's are, and nodes, so a guest's game is sent them.
 */
export class GarageCar {
  readonly at: Vector3;
  private lamps: Mesh[];
  private lampsUntil = -Infinity;
  private tappedAt = -Infinity;

  constructor(private world: World) {
    const { scene } = world;
    this.at = new Vector3(CAR.x, 1.0, (CAR.minZ + CAR.maxZ) / 2);
    const glow = new StandardMaterial("garage-car-lamp", scene);
    glow.disableLighting = true;
    glow.diffuseColor = glow.specularColor = Color3.Black();
    glow.emissiveColor = new Color3(1, 0.9, 0.7);
    this.lamps = [-1, 1].map((side) => {
      const lamp = MeshBuilder.CreateDisc("garage-car-lamp", { radius: 0.085, tessellation: 18 }, scene);
      lamp.position.set(CAR.x + side * LAMP_OUT, LAMP_Y, CAR.minZ + LAMP_IN - 0.006);
      // Facing out of the nose, toward -z.
      lamp.rotation.y = 0;
      lamp.material = glow;
      lamp.isPickable = false;
      lamp.setEnabled(false);
      return lamp;
    });
    // Through the driver's window, on the open side of the car: past its solid, or aiming finds that first.
    const pick = MeshBuilder.CreateBox("garage-car-horn", { width: 0.3, height: 0.5, depth: 0.9 }, scene);
    pick.position.set(CAR.x + CAR.wide / 2 + 0.02, 1.1, CAR.minZ + 2.0);
    pick.visibility = 0;
    pick.computeWorldMatrix(true);
    const horn: Interactable = {
      mesh: pick,
      shared: true,
      label: () => "Sound the horn",
      interact: () => this.tap(),
    };
    world.player.knowOf(horn);
  }

  /** A tap on it from the window. Loud, and heard: whatever's here comes. */
  private tap() {
    const { audio, clock } = this.world;
    if (clock.time - this.tappedAt < TAP_APART) return;
    this.tappedAt = clock.time;
    audio.horn(this.at);
    this.world.makeNoise(this.at, LOUD);
  }

  /** Held down by nobody, the lamps up with it. */
  lean() {
    this.world.audio.horn(this.at, true);
    this.lampsUntil = this.world.clock.time + HELD;
    for (const lamp of this.lamps) lamp.setEnabled(true);
  }

  get isSounding() {
    return this.world.clock.time < this.lampsUntil;
  }

  /** In the host's game: the lamps die with the horn, guttering a moment as they go. */
  update() {
    const left = this.lampsUntil - this.world.clock.time;
    const on = left > 0 && (left > 0.4 || Math.floor(left * 24) % 2 === 0);
    for (const lamp of this.lamps) if (lamp.isEnabled() !== on) lamp.setEnabled(on);
  }
}
