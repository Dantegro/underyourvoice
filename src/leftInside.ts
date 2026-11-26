import { Vector3 } from "./babylon";
import type { Room } from "./house";
import type { HouseWindow } from "./window";
import type { World } from "./world";

/** As bright as theirs was. */
const BRIGHT = 1.7;
/** How far in from the walls it keeps, and how far from the window's wall at most, where it can be seen from the yard. */
const IN_FROM_WALLS = 0.7;
const NEAR_WINDOW = 2.6;
/** How high it's held, and how fast it's carried about, in metres a second. */
const HELD_AT = 1.25;
const CARRIED = 0.55;
/** Seconds it stops in one place, how often it's turned to the window instead, and for how long. */
const STOPS = [3, 7];
const TO_WINDOW = 0.3;
const AT_WINDOW = [1.2, 2.4];
/** Seconds between its going out, and how long until it comes back, as theirs did. */
const DIES_EVERY = [14, 30];
const DEAD_FOR = [2, 5];

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/**
 * When the last visit ended with it walking out as them, the title is that night still: dispatch's car has gone, with it in, and
 * somebody is going about one of the rooms with a flashlight, looking for the way out. The flashlight goes out now and then and
 * comes back after a few seconds, as theirs always did. It's the player's own, taken off them for as long as the title's up.
 * Nothing says so.
 */
export class LeftInside {
  private at: Vector3;
  private to: Vector3;
  private aim: Vector3;
  private stopsFor = 0;
  private lookingOut = 0;
  private diesIn = between(DIES_EVERY);
  private deadFor = 0;

  private constructor(
    private world: World,
    private room: Room,
    private window: HouseWindow,
  ) {
    this.at = this.spot();
    this.to = this.at.clone();
    this.aim = window.center.subtract(this.at).normalize();
    const { flashlight } = world.player;
    flashlight.parent = null;
    for (const mesh of world.car.meshes) mesh.setEnabled(false);
  }

  /** Only through a window with its curtain open, facing the yard where the title looks from. */
  static of(world: World, from: Vector3, leftIn: string | null) {
    const seen = world.windows.filter((w) => w.curtain.isOpen && Vector3.Dot(w.spec.inward, from.subtract(w.center)) < 0 && Vector3.Distance(from, w.center) < 30);
    if (seen.length === 0) return null;
    const window = seen.find((w) => w.spec.room.name === leftIn) ?? seen.reduce((a, b) => (Vector3.Distance(from, a.center) < Vector3.Distance(from, b.center) ? a : b));
    return new LeftInside(world, window.spec.room, window);
  }

  update(dt: number) {
    const { flashlight } = this.world.player;
    // Carried, and stopping to look around.
    const toGo = this.to.subtract(this.at);
    if (toGo.length() > 0.02) this.at.addInPlace(toGo.normalize().scale(Math.min(toGo.length(), CARRIED * dt)));
    else if ((this.stopsFor -= dt) <= 0) {
      this.to = this.spot();
      this.stopsFor = between(STOPS);
      if (Math.random() < TO_WINDOW) this.lookingOut = between(AT_WINDOW);
    }
    this.lookingOut = Math.max(0, this.lookingOut - dt);
    const t = performance.now() / 1000;
    // Over the room's other walls, which is what shows from outside, and now and then out of the window onto the yard.
    const along = new Vector3(this.window.spec.inward.z, 0, -this.window.spec.inward.x).scaleInPlace(Math.sin(t * 0.35 + 1.3 * Math.sin(t * 0.13)));
    const around = along.addInPlace(this.window.spec.inward.scale(0.6 + 0.3 * Math.sin(t * 0.21)));
    const wanted = this.lookingOut > 0 ? this.window.center.subtract(this.at).normalize() : around.addInPlaceFromFloats(0, -0.12 + 0.08 * Math.sin(t * 0.9), 0).normalize();
    this.aim = Vector3.Lerp(this.aim, wanted, 1 - Math.exp(-dt * 2.2)).normalize();
    flashlight.position = this.at.clone();
    flashlight.direction = this.aim.clone();

    if (this.deadFor > 0) this.deadFor -= dt;
    else if ((this.diesIn -= dt) <= 0) {
      this.deadFor = between(DEAD_FOR);
      this.diesIn = between(DIES_EVERY);
    }
    flashlight.intensity = this.deadFor > 0 ? 0 : BRIGHT * (0.92 + 0.08 * Math.sin(t * 7.3) * Math.sin(t * 2.1));
  }

  /** Theirs again, on the way in. */
  end() {
    const { player, car } = this.world;
    player.flashlight.parent = player.camera;
    player.flashlight.intensity = 0;
    for (const mesh of car.meshes) mesh.setEnabled(true);
  }

  /** Somewhere in the room, not far in from the window. */
  private spot() {
    const { minX, maxX, minZ, maxZ } = this.room;
    const { x: wx, z: wz, inward } = this.window.spec;
    const across = (from: number, to: number, wall: number, into: number) => {
      const [low, high] = into > 0 ? [Math.max(from, wall), Math.min(to, wall + NEAR_WINDOW)] : into < 0 ? [Math.max(from, wall - NEAR_WINDOW), Math.min(to, wall)] : [from, to];
      return low + IN_FROM_WALLS + Math.random() * Math.max(0, high - low - 2 * IN_FROM_WALLS);
    };
    return new Vector3(across(minX, maxX, wx, inward.x), HELD_AT, across(minZ, maxZ, wz, inward.z));
  }
}
