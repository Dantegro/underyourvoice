import { MeshBuilder, Vector3, type Mesh } from "./babylon";
import type { Ghost } from "./ghost";
import type { Room } from "./house";
import { NIGHTSTAND_AT, PHONE_UP } from "./motelSpots";
import { The, the, vary } from "./vary";
import type { Interactable, World } from "./world";

/**
 * A telephone on the wall by the bed in every unit (notes/maps.md, "Room to room"). Only in the motel. They go through the
 * switchboard at reception like any motel's, on lines that were cut when it shut: a call to one is from the room the ghost
 * is in, and says so; a call from one rings the front desk, where something may pick up.
 */

const RING_GAP = 2.6;
const RINGS_FOR = [14, 20];
/** Seconds the front desk rings when they call it, how loud that is to what listens, and before they can again. */
const DESK_RINGS = 16;
const DESK_HEARD = 0.7;
const DESK_AGAIN = 75;
/** How near the desk's telephone it has to be to pick it up, and seconds before it speaks, and hangs up. */
const PICKS_UP_WITHIN = 2.6;
/** How loud its ring is to whatever listens for one (`audio.onLoud`), as the desk's is. */
const LOUD = 0.6;
const SPEAKS_AFTER = 1.1;
const HANGS_UP_AFTER = 5;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

export class RoomPhone implements Interactable {
  readonly mesh: Mesh;
  readonly at: Vector3;
  readonly shared = true;
  private until = 0;
  private nextRing = 0;
  private stopRing = () => {};
  /** Where the call it's ringing with is from. */
  private from: Room | null = null;
  /** They've rung the front desk from here: until when it rings there, and when it next sounds. */
  private desk: { until: number; nextHeard: number } | null = null;
  private deskAgain = 0;

  constructor(
    private world: World,
    private ghost: Ghost,
    readonly room: Room,
  ) {
    this.at = new Vector3(room.maxX - 0.06, PHONE_UP, NIGHTSTAND_AT);
    // Out past the wall's face, which would be hit first.
    this.mesh = MeshBuilder.CreateBox("room-phone", { width: 0.16, height: 0.36, depth: 0.3 }, world.scene);
    this.mesh.position.set(room.maxX - 0.08, PHONE_UP, NIGHTSTAND_AT);
    this.mesh.visibility = 0;
    this.mesh.computeWorldMatrix(true);
    world.player.knowOf(this);
  }

  /** In a guest's game, as the host's has it (`Mirror.extras`): the call and the desk are the host's game's. */
  private heard = { ringing: false, busy: false };

  get isRinging() {
    return this.world.clock.time < this.until || this.heard.ringing;
  }

  /** It's rung the desk, and won't again for a while. */
  get isBusy() {
    return this.desk !== null || this.world.clock.time < this.deskAgain || this.heard.busy;
  }

  follow(ringing: boolean, busy: boolean) {
    this.heard = { ringing, busy };
  }

  label() {
    const { walkie } = this.world;
    if (this.isRinging) return walkie.isFree ? "Answer it" : "";
    return this.isBusy ? "" : "Ring the front desk";
  }

  interact() {
    const { audio, clock, telephone, walkie } = this.world;
    this.world.makeNoise(this.at, 0.1);
    if (this.isRinging) return this.answer();
    if (this.desk || clock.time < this.deskAgain) return;
    audio.deadClick(this.at);
    // Not across anybody on the radio, nor a call the desk's already ringing with.
    if (!walkie.isFree || telephone.isRinging) return;
    this.desk = { until: clock.time + DESK_RINGS, nextHeard: clock.time };
    this.deskAgain = clock.time + DESK_AGAIN;
    // Their room's lamp, on the board behind the counter.
    telephone.ring(DESK_RINGS, this.room);
  }

  /** It rings: `from` is where the ghost is calling from. */
  ring(from: Room, seconds = between(RINGS_FOR)) {
    this.until = this.world.clock.time + seconds;
    this.nextRing = 0;
    this.from = from;
  }

  /** What it says is where it is: the one thing a call tells them that's true. In their voice. */
  private answer() {
    const { audio, heart, hold, walkie, player } = this.world;
    if (!walkie.isFree) return audio.deadClick(this.at);
    this.until = 0;
    this.stopRing();
    audio.deadClick(this.at);
    heart.frighten(0.25);
    hold.add("noticed");
    const from = this.from ?? this.room;
    const here = the(player.room.name);
    const isUnit = from.name.startsWith("room ");
    const lines = isUnit
      ? [`This is ${The(from.name)}. Could you keep it down in there.`, `${The(from.name)}. I can hear you through the wall.`, `It's ${the(from.name)}. Is that you in ${here}? ...Stay there.`, `This is ${The(from.name)}. There's somebody in my room. They've got a flashlight.`]
      : [`Front desk. You've a call from ${the(from.name)}. ...Hold, please.`, `This is ${the(from.name)}. Are you still in ${here}?`, `It's ${the(from.name)}. Don't come down here.`];
    walkie.overPhone(vary(isUnit ? "room phone unit" : "room phone", lines), true, false, this.at);
  }

  update() {
    const { audio, clock, telephone, walkie, notebook, heart } = this.world;
    if (this.isRinging && clock.time >= this.nextRing) {
      this.nextRing = clock.time + RING_GAP;
      this.stopRing = audio.telephone(this.at);
      audio.onLoud(this.at, LOUD, 1);
    }
    const { desk } = this;
    if (!desk) return;
    if (clock.time >= desk.until || !telephone.isRinging) return void (this.desk = null);
    if (clock.time >= desk.nextHeard) {
      desk.nextHeard = clock.time + RING_GAP;
      // What they've done, and heard as theirs: something to send it to reception with.
      this.world.makeNoise(telephone.at, DESK_HEARD);
    }
    const { ghost } = this;
    if (ghost.isAtRest || ghost.room !== telephone.room || Vector3.Distance(ghost.position, telephone.at) > PICKS_UP_WITHIN) return;
    this.desk = null;
    telephone.pickUp();
    const { name } = this.room;
    clock.after(SPEAKS_AFTER, () => {
      // Nobody at this end to hear it any more.
      if (!walkie.isFree || this.world.player.room !== this.room) return;
      heart.frighten(0.3);
      walkie.overPhone(vary("front desk", ["Front desk.", `Front desk. ...Yes. I know which room.`, `Front desk. We have you down as checked in.`, `Front desk. ...Stay in ${the(name)}. Somebody's coming along.`]), true, false, this.at);
      notebook.addOnceOver({ text: vary("note front desk", [`I rang the front desk from ${the(name)}. Somebody picked up`, "The front desk answered. In my voice", `Rang reception from ${the(name)}. It was picked up. It's at the desk`]), kind: "phone", room: name, weight: 2 }, { after: 0.8 });
    });
    clock.after(HANGS_UP_AFTER, () => telephone.hangUp());
  }
}

/** One in each unit, in the order the units are in. */
export function buildRoomPhones(world: World, ghost: Ghost) {
  return world.rooms.filter((r) => r.name.startsWith("room ")).map((room) => new RoomPhone(world, ghost, room));
}
