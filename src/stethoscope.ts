import { Vector3, type Mesh, type Quaternion } from "./babylon";
import { Door } from "./door";
import type { Ghost } from "./ghost";
import { Sheet } from "./child";
import { HideSpot } from "./hide";
import { floorIn, surfaceIn } from "./keepsakes";
import { drawCarried, Item } from "./props";
import { APART, type Room } from "./house";
import { together } from "./together";
import { isMotel } from "./site";
import { vary, the } from "./vary";
import type { World } from "./world";

/** In how many cases there's one in the house at all. */
const FOUND_IN = 0.5;
/** How long they listen for, in seconds, and how close they have to be to what they press it to. */
const LISTENS = 6;
const PRESSED_WITHIN = 1.4;
/** Moved this far, they've taken it away. */
const MOVED = 0.25;
/** A heart heard through it, so near to what it's pressed to, in metres. */
const IN_THERE = 1.6;
const BEHIND_DOOR = 2.6;
/** How well the ghost has to know their heart to put one behind a door (`dispatch.ts`, the same for its voice). */
const SOUNDS_RIGHT = 0.6;
/** How much a real heart wanders from one beat to the next. The ghost's doesn't. */
const WANDERS = 0.09;
const AT: Record<HideSpot["kind"], string> = { wardrobe: "at the wardrobe", bed: "at the bed", coats: "at the coats", curtain: "at the shower curtain" };

type Heard = "nothing" | "own" | "child" | "ghost";
interface Target {
  of: Door | HideSpot | Sheet;
  at: Vector3;
  room: Room;
  where: string;
}

/**
 * A doctor's stethoscope, for somebody else's heart (play.md, Things to try). Only in some cases, and only once the ghost has
 * fooled them as dispatch: until then it's in nobody's way, unseen. Pressed to a door, a hiding place or a sheet, the house goes
 * muffled, and what's in there answers with a heart or doesn't: the child's, small and quick; their own, if they're frightened;
 * or, once the ghost knows theirs, one a little too even.
 */
export class Stethoscope extends Item {
  private isHidden = true;
  private listening: { target: Target; since: number; from: Vector3; nextBeat: number; nextHush: number; heard: Heard } | null = null;

  /** Made with the house, in the cases that have one. */
  static build(world: World, ghost: Ghost) {
    if (Math.random() >= FOUND_IN) return null;
    const rooms = world.rooms.filter((r) => r !== world.house.rooms.hallway && !APART.includes(r.name));
    const room = rooms[Math.floor(Math.random() * rooms.length)];
    const at = surfaceIn(world, room) ?? floorIn(world, room);
    if (!at) return null;
    const mesh = drawCarried(world, "stethoscope", "shiny", (k, f) => {
      k.cylinder(f, [0, -0.012, 0.1], 0.014, 0.046, "#8d8a84");
      k.cylinder(f, [0, 0, 0.1], 0.004, 0.036, "#2a2826");
      k.rod(f, [0, -0.005, 0.078], [0.015, -0.005, -0.02], 0.009, "#1c1b1a");
      for (const x of [-0.035, 0.065]) {
        k.rod(f, [0.015, -0.005, -0.02], [x, -0.005, -0.075], 0.008, "#1c1b1a");
        k.rod(f, [x, -0.005, -0.075], [x * 0.6 + 0.006, -0.005, -0.15], 0.005, "#9a968e");
        k.ball(f, [x * 0.6 + 0.006, -0.004, -0.155], 0.014, "#2a2826");
      }
    });
    const found = new Stethoscope(world, mesh, at, ghost);
    world.items.push(found);
    world.player.knowOf(found);
    return found;
  }

  constructor(
    world: World,
    mesh: Mesh,
    at: Vector3,
    private ghost: Ghost,
  ) {
    super(world, mesh, at);
    // Out of everything's way, as if in somebody's hand, until it's there to be found.
    this.pickUp();
    mesh.setEnabled(false);
    mesh.isPickable = false;
    this.fooled = world.onFooled.add(() => {
      world.onFooled.remove(this.fooled);
      this.show();
    });
  }

  private fooled: ReturnType<World["onFooled"]["add"]>;

  /** It had been brought out for them, in a visit left in the middle (`kept.ts`). */
  get isOut() {
    return !this.isHidden;
  }

  /** Taken up again: somewhere they aren't (`room`, where they're put back), as before, and dispatch has already said so. */
  restoreOut(room: Room) {
    if (!this.isHidden) return;
    this.world.onFooled.remove(this.fooled);
    this.show(false, room);
  }

  /** Put somewhere they aren't, and dispatch tells them of it. */
  private show(tell = true, theirs = this.world.player.room) {
    const { world } = this;
    const { player } = world;
    const rooms = world.rooms.filter((r) => r !== theirs && r !== world.house.rooms.hallway && !APART.includes(r.name)).sort(() => Math.random() - 0.5);
    for (const room of rooms) {
      const at = surfaceIn(world, room);
      if (!at || player.canSee(at.add(new Vector3(0, 0.05, 0)))) continue;
      this.isHidden = false;
      this.mesh.setEnabled(true);
      this.moveTo(at, Math.random() * Math.PI * 2);
      if (!tell) return;
      world.walkie.tellWhenQuiet(
        vary("stethoscope", [
          `The last call-out to this ${isMotel ? "motel" : "house"} was a doctor's. She says she left her stethoscope in ${the(room.name)}. Don't take my word for what's in there tonight. Listen for yourself.`,
          `I've had the family doctor on. There's a stethoscope of hers in ${the(room.name)}. If you can't trust what you hear on here, use that.`,
        ]),
      );
      return;
    }
  }

  /** A guest's game: there once the host's has put it there. */
  override follow(at: Vector3, turned: Quaternion, isShown: boolean) {
    if (isShown && this.isHidden) {
      this.isHidden = false;
      this.held = false;
    }
    super.follow(at, turned, isShown);
  }

  override label() {
    return this.isHidden ? "" : super.label();
  }

  override pickUp() {
    super.pickUp();
    if (!this.isHidden) this.world.walkie.tellWhenQuiet(null);
  }

  override get isHeldAside() {
    return true;
  }

  override useLabel() {
    if (this.listening) return "Stop listening";
    return this.target() ? "Listen" : "";
  }

  override use() {
    if (this.listening) return this.stop();
    // Listening is worked out in `update`, which a guest's game doesn't run (`simulateGuest`).
    if (together.role === "guest") return;
    const target = this.target();
    if (!target) return;
    const { clock, audio, player } = this.world;
    audio.hideIn("ear");
    this.listening = { target, since: clock.time, from: player.position.clone(), nextBeat: clock.time + 0.8, nextHush: 0, heard: "nothing" };
  }

  override update(dt: number) {
    super.update(dt);
    const { listening } = this;
    if (!listening) return;
    const { clock, audio, player, heart } = this.world;
    const now = clock.time;
    const moved = Math.hypot(player.position.x - listening.from.x, player.position.z - listening.from.z);
    if (!this.held || player.hiding || moved > MOVED || player.aimed !== listening.target.of || now > listening.since + LISTENS) return this.stop();
    // Everything that's always there, kept off for as long as they listen.
    if (now >= listening.nextHush) {
      audio.hush(1, 0.6);
      listening.nextHush = now + 0.5;
    }
    if (now < listening.nextBeat) return;
    const heard = this.heard(listening.target);
    if (heard !== "nothing" && listening.heard === "nothing") listening.heard = heard;
    const wander = () => 1 + (Math.random() * 2 - 1) * WANDERS;
    if (heard === "own") audio.thump(0.8, 0.85);
    else if (heard === "child") audio.thump(0.35, 1.5);
    else if (heard === "ghost") audio.thump(0.5, 1.05);
    const bpm = heard === "child" ? this.world.child!.bpm : heard === "nothing" ? 60 : heart.bpm;
    listening.nextBeat = now + (60 / bpm) * (heard === "ghost" ? 1 : wander());
  }

  /** A shut or nearly shut door, or somewhere to hide, close enough to press it to. Never in a guest's game. */
  private target(): Target | null {
    if (together.role === "guest") return null;
    const { player } = this.world;
    const aimed = player.aimed;
    const near = (at: Vector3) => Math.hypot(at.x - player.position.x, at.z - player.position.z) < PRESSED_WITHIN;
    if (aimed instanceof Door && aimed.gap < 0.5 && near(aimed.center)) {
      const room = aimed.rooms.find((r) => r !== player.room) ?? aimed.rooms[1];
      return { of: aimed, at: aimed.center, room, where: `at the door to ${the(room.name)}` };
    }
    if (aimed instanceof HideSpot && near(aimed.front)) return { of: aimed, at: aimed.eye, room: aimed.room, where: AT[aimed.kind] };
    if (aimed instanceof Sheet && near(aimed.at)) return { of: aimed, at: aimed.at, room: aimed.room, where: "at the sheet" };
    return null;
  }

  /** What answers through it just now. */
  private heard({ of, at, room }: Target): Heard {
    const { heart, child, testimony } = this.world;
    // Their own heart is all there is to hear.
    if (heart.isScared) return "own";
    const within = of instanceof Door ? BEHIND_DOOR : IN_THERE;
    const isNear = (p: Vector3) => Math.hypot(p.x - at.x, p.z - at.z) < within;
    if (child && (child.state === "hidden" || child.state === "asking") && child.room === room && isNear(child.position)) return "child";
    const { ghost } = this;
    if (testimony.heartKnown > SOUNDS_RIGHT && !ghost.isAtRest && ghost.room === room && isNear(ghost.position)) return "ghost";
    return "nothing";
  }

  private stop() {
    const { listening } = this;
    if (!listening) return;
    this.listening = null;
    const { audio, player, notebook, clock } = this.world;
    if (!player.hiding) audio.hideIn(null);
    // Taken away at once, nothing was listened to.
    if (clock.time < listening.since + 2) return;
    const { where, room } = listening.target;
    const texts: Record<Heard, string[]> = {
      nothing: [`Listened ${where}. Nothing in there`, `Listened ${where}. Not a sound`],
      own: [`Listened ${where}. All I could hear was my own heart`, `Listened ${where}. Only my own heart, going too hard to hear past`],
      child: [`Listened ${where}. A heart in there, small and quick`, `Listened ${where}. Somebody small is in there. Their heart's racing`],
      ghost: [`Listened ${where}. A heart, slow and steady. Too steady`, `Listened ${where}. A heart in there, keeping time like a clock`],
    };
    const { heard } = listening;
    notebook.addOnceOver({ text: vary(`note listened ${heard}`, texts[heard]), kind: "listened", room: room.name, weight: heard === "nothing" ? 1 : 2 }, { after: 0.5 });
  }
}
