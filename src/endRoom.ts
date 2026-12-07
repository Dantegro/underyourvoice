import { TransformNode, Vector3 } from "./babylon";
import { Door } from "./door";
import type { DoorSpec } from "./house";
import { Kit } from "./kit";
import { vary } from "./vary";
import type { World } from "./world";

/** How much it stirs it that the room's been let into (`Hold.add`'s amount). */
const OPENED_STIRS = 2;

/**
 * The door at the end of the motel's corridor, to the room with no number (notes/maps.md). Locked: it only rattles. The key is
 * the one on the board behind the desk whose number is scraped off (`Bells.takeKey`), and with it in hand the door unlocks for
 * good, the key left in it. The ghost goes through it as through a wall, as it does a door held shut, and the hold's easing
 * every door leaves it be. Only its own act (`unlock`) or a rattled handle given up on opens it otherwise, with no key: the
 * key's in the lock only if theirs was used. If something has it standing open all the same, it's as good as unlocked.
 */
export class EndDoor extends Door {
  /** Enabled while it's locked: a node, so that a guest's game is sent it (`mirror.ts`). */
  private readonly lock: TransformNode;
  /** In the lock, on the corridor's side, once it's been used. */
  private readonly key;

  constructor(world: World, spec: DoorSpec) {
    super(world, spec);
    this.lock = new TransformNode("end lock", world.scene);
    this.holdShut(Infinity);
    // Which of its faces is the corridor's: the corridor is east of it.
    const out = Vector3.TransformNormal(new Vector3(1, 0, 0), this.mesh.getWorldMatrix()).x > 0 ? 1 : -1;
    const [corridor] = spec.rooms.filter((r) => r.name === "corridor");
    const lit = corridor ? [corridor] : [...new Set(spec.rooms)];
    // Where the number was: paler wood the plate kept the years off, and its two screw holes.
    const plate = new Kit(world.scene, world.house.finishes);
    plate.box("wood", [out > 0 ? 0.0345 : -0.036, 0.56, -0.085], [out > 0 ? 0.036 : -0.0345, 0.68, 0.085], "#7b6550");
    for (const z of [-0.065, 0.065]) plate.ball("matte", [out * 0.036, 0.62, z], 0.008, "#120e0b");
    for (const mesh of plate.build(lit)) mesh.parent = this.mesh;
    // The key, with its fob hanging, under the knob.
    const key = new Kit(world.scene, world.house.finishes);
    key.box("shiny", [out > 0 ? 0.038 : -0.075, -0.104, 0.441], [out > 0 ? 0.075 : -0.038, -0.096, 0.449], "#8a7a4a");
    key.box("shiny", [out * 0.075 - 0.002, -0.112, 0.435], [out * 0.075 + 0.002, -0.088, 0.455], "#8a7a4a");
    key.box("matte", [out * 0.079 - 0.004, -0.215, 0.429], [out * 0.079 + 0.004, -0.12, 0.461], "#24221f");
    this.key = key.build(lit);
    for (const mesh of this.key) {
      mesh.parent = this.mesh;
      mesh.setEnabled(false);
    }
  }

  override get isLocked() {
    return this.lock.isEnabled(false);
  }

  /** They've the key, or they're in the room, where it's a latch to turn: nobody's locked in. */
  private get canUnlock() {
    const { world } = this;
    return world.movers.bells.hasKey || world.player.room === world.house.rooms["end room"];
  }

  override label() {
    if (!this.isLocked) return super.label();
    return this.canUnlock ? "Unlock it" : "Locked";
  }

  override interact() {
    const { world } = this;
    if (!this.isLocked) return super.interact();
    if (!this.canUnlock) {
      // Held shut, it rattles, as any door does that won't open.
      super.interact();
      const text = vary("note locked end", ["The door at the end of the corridor is locked. There's no number on it", "Tried the last door. Locked. No number", "The end door won't open. It's the only one with no number"]);
      if (!this.noted) world.notebook.addOnceOver({ text, kind: "key", room: world.player.room.name, weight: 1.5, isPlain: true }, { after: 0.4 });
      this.noted = true;
      return;
    }
    this.unlock(world.movers.bells.hasKey);
    world.audio.bolt(this.center);
    world.makeNoise(this.center, 0.4);
    world.hold.add("noticed", OPENED_STIRS);
    world.heart.frighten(0.15);
    // Let out from inside, there's no key to say anything about.
    if (!world.movers.bells.hasKey) return;
    const text = vary("note unlocked end", ["The key with no number fits the door at the end. It's open", "Unlocked the last door, with the key that had no number", "The scraped key is for the end room. I've unlocked it"]);
    world.notebook.addOnceOver({ text, kind: "key", room: world.player.room.name, weight: Infinity, isPlain: true }, { after: 0.4 });
  }
  private noted = false;

  /** Still locked, whatever else wants it held: nothing lets go of it but the key. */
  override holdShut(seconds: number) {
    // Called by `Door`'s own constructor, before there's a lock: it's locked from the start.
    super.holdShut(!this.lock || this.isLocked ? Infinity : seconds);
  }

  /** The key's left in the lock, if it was theirs that opened it. */
  get hasKeyIn() {
    return this.key[0]?.isEnabled(false) ?? false;
  }

  /** With the key, from inside, or as a visit left in the middle had it (`kept.ts`). */
  unlock(withKey = false) {
    if (withKey) for (const mesh of this.key) mesh.setEnabled(true);
    if (!this.isLocked) return;
    this.lock.setEnabled(false);
    this.release();
  }

  /** Let go of being held shut once it's unlocked, here or, in a guest's game, in the host's. */
  private release() {
    if (!this.isHeldLocked) return;
    this.isHeldLocked = false;
    super.holdShut(0);
  }
  private isHeldLocked = true;

  override update(dt: number) {
    // Standing open, it isn't locked, whoever opened it.
    if (this.isLocked && this.isOpen) this.unlock();
    if (!this.isLocked) this.release();
    super.update(dt);
  }
}
