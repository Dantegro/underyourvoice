import { Vector3 } from "./babylon";
import type { Ghost } from "./ghost";
import { PASSAGES, type Room } from "./house";
import { vary, the } from "./vary";
import type { World } from "./world";

/** What it can talk the player into, in dispatch's voice: putting out their light, standing still, coming to it, or out. */
export type Ask = "light" | "still" | "come" | "out";

/** Seconds it waits for them to do it. */
const PATIENCE: Record<Ask, number> = { light: 25, still: 20, come: 45, out: 30 };
/** Seconds the player has to have been doing it, so that a pause for breath isn't a yes. */
const MEANT_IT = 1.5;
const REPLAN = 0.7;
const BEHIND = 0.75;
const THERE = 0.25;
/** How far into the room they have to be. */
const WELL_IN = 0.7;
const HELD_FOR = 6;
/** How near it has to have got to be there as they come out. */
const WAITS_WITHIN = 3.5;

const ASKS: Record<Exclude<Ask, "come">, string[]> = {
  light: ["Turn your light off for me. Just for a second.", "Kill your flashlight. I want to try something.", "Put the light out, officer. Trust me."],
  out: ["All clear. You can come out.", "It's gone. Come on out, 12.", "I've got eyes on it, it's outside. You can come out now."],
  still: ["Stay right where you are. Don't turn around.", "Hold still for me. Very still.", "Don't move. I'm nearly there."],
};
const COME = (room: string) => [`Go and stand in ${the(room)}. I'll wait.`, `Check ${the(room)} again. Go right in.`, `There's somebody in ${the(room)} for you.`];

/** Waiting for the player to do as "dispatch" told them. It really has to get to them, or be where it sent them. */
export class Lure {
  readonly line: string;
  /** In dispatch's voice, and not the other officer's. */
  private readonly isDispatch: boolean;
  private readonly room: Room;
  private until: number;
  private from: number;
  private obeyed = 0;
  private nextPlan = 0;

  constructor(
    private world: World,
    private ghost: Ghost,
    readonly ask: Ask,
    /** What it says instead of dispatch's words: as the other officer, playing together (`channel.ts`). */
    line?: string,
    /** What they'd write down if they came, instead of being sent by dispatch. */
    private note?: string,
  ) {
    this.room = ghost.room;
    this.isDispatch = line === undefined;
    this.line = line ?? vary(`lure ${ask}`, ask === "come" ? COME(this.room.name) : ASKS[ask]);
    // Once it's done talking, or nearly.
    this.from = world.clock.time + 3;
    this.until = this.from + PATIENCE[ask];
  }

  /** Said as dispatch, with whatever it opens with before the ask: it's obeyed from when that's nearly said, not before. */
  saidFor(seconds: number) {
    this.from = this.world.clock.time + Math.max(3, seconds - 0.5);
    this.until = this.from + PATIENCE[this.ask];
  }

  /** What would work on them here and now. */
  static options({ world, room }: Ghost): Ask[] {
    const { player } = world;
    if (player.hiding) return ["out"];
    const options: Ask[] = ["still"];
    if (player.flashlightOn && !player.room.lit) options.push("light");
    if (room !== player.room && !PASSAGES.includes(room.name)) options.push("come");
    return options;
  }

  /** False once it's over, whether or not it worked. */
  update(dt: number) {
    const { world, ghost } = this;
    const { player, clock, heart } = world;
    if (clock.time > this.until || !world.isIndoors(player.position)) return false;
    if (clock.time < this.from) return true;

    if (this.ask === "come") {
      if (ghost.room !== this.room && !ghost.isMoving) ghost.walkTo(this.room);
      if (ghost.room !== this.room || !this.room.contains(player.position, -WELL_IN)) return true;
      this.shutIn();
      return false;
    }

    if (this.ask === "out") return this.waitOutside();
    const obeying = this.ask === "light" ? !player.flashlightOn && !player.room.lit : heart.isStill;
    this.obeyed = obeying ? this.obeyed + dt : 0;
    if (this.obeyed < MEANT_IT) {
      ghost.halt();
      return true;
    }
    // It won't give up on them while they're doing as they were told and keeping still: walking about in the dark, it can't
    // creep up behind them, and waiting on would stop everything else it does.
    if (heart.isStill) this.until = Math.max(this.until, clock.time + 2);
    const behind = this.behindPlayer();
    if (Math.hypot(ghost.position.x - behind.x, ghost.position.z - behind.z) < THERE) {
      this.fooled();
      ghost.breathe();
      return false;
    }
    if (clock.time >= this.nextPlan) {
      this.nextPlan = clock.time + REPLAN;
      ghost.creepTo(player.room, behind);
    }
    return true;
  }

  /** They did as they were told, and it worked. */
  private fooled() {
    this.world.hold.add("obeyed");
    if (this.isDispatch) this.world.onFooled.notifyObservers();
  }

  /** It's where they'll come out. */
  private waitOutside() {
    const { player } = this.world;
    const { ghost } = this;
    if (!player.hiding) {
      if (ghost.playerDistance > WAITS_WITHIN) return false;
      this.fooled();
      // Nothing warned them of it.
      if (this.world.noAttacks || !ghost.catchInFront()) ghost.breathe();
      return false;
    }
    const { room, front } = player.hiding.spot;
    const isThere = Math.hypot(ghost.position.x - front.x, ghost.position.z - front.z) < THERE;
    if (isThere || ghost.isMoving) return true;
    ghost.creepTo(room, front);
    return true;
  }

  private behindPlayer() {
    const { player } = this.world;
    const { room, position, forward } = player;
    const back = new Vector3(forward.x, 0, forward.z).normalize().scale(-BEHIND);
    const inside = (v: number, min: number, max: number) => Math.min(max - 0.2, Math.max(min + 0.2, v));
    return new Vector3(inside(position.x + back.x, room.minX, room.maxX), 0, inside(position.z + back.z, room.minZ, room.maxZ));
  }

  /** They came. Whatever can shut behind them does, the light goes, and it's in there. */
  private shutIn() {
    const { world, room, ghost } = this;
    const { audio, player, clock } = world;
    const doors = world.doors.filter((d) => d.rooms.includes(room));
    const slammed = doors.some((d) => d.isOpen);
    for (const door of doors) {
      if (door.isOpen) door.slam();
      door.holdShut(HELD_FOR);
    }
    if (room.lit) {
      room.setLit(false);
      audio.click(room.light.position);
    }
    player.flicker.start(0.4, 1.8);
    clock.after(1.2, () => audio.breath(ghost.head, true));
    clock.after(2.5, () => audio.breath(ghost.head, false));
    this.fooled();
    ghost.lured(
      this.note ??
      (slammed
        ? vary("note shut in", ["The door shut behind me", "I went in, and the door slammed", "Dispatch sent me in there. Something shut the door"])
        : vary("note waiting", [`Something was waiting in ${the(room.name)}`, `I wasn't alone in ${the(room.name)}. I was sent there`])),
    );
  }
}
