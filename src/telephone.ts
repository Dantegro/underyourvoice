import { MeshBuilder, Vector3, type Mesh } from "./babylon";
import type { Ghost } from "./ghost";
import type { ActionName } from "./ghostActions";
import type { Room } from "./house";
import { happened, may } from "./gags";
import { isMotel } from "./site";
import { vary } from "./vary";
import type { Interactable, World } from "./world";

/** On the chest in the hallway, off the hook. */
const AT = new Vector3(0.8, 0.98, 3.86);
const RING_GAP = 2.6;
const RINGS_FOR = [17, 25];
/** Minutes from now that what it says hasn't happened yet, and seconds it goes on trying to make it true. */
const AHEAD = [2, 4];
const TRIES_FOR = 70;
/** How often it says what's going to happen, rather than something of its own. */
const FORETELLS = 0.65;
const LOUD = 0.6;

/** Things it could do, as they'd write them down. */
const TO_COME: Partial<Record<ActionName, string[]>> = {
  knock: isMotel ? ["Something's knocking.", "Heard knocking. Inside the building."] : ["Something's knocking.", "Heard knocking. Inside the house."],
  door: ["A door, by itself.", "Heard a door. I didn't touch it."],
  footsteps: ["Somebody's walking about. It isn't me.", "Footsteps. Not mine."],
  lights: ["The light's going.", "The lights are stuttering."],
  window: ["One of the windows is open.", "Heard a window go up."],
  ring: ["A bell. For nobody.", "Somebody rang one of the bells."],
  scratch: ["There's scratching in the wall."],
  flashlight: ["My flashlight's gone out.", "I've lost my light."],
};
const ITS_OWN = [
  isMotel ? "I'd like to report somebody in my room. They've got a flashlight." : "I'd like to report somebody in my house. They've got a flashlight.",
  "It's for you. ...It's always for you.",
  "There's a police officer in here. I can see the light moving about. Please send somebody.",
  "Don't hang up. They go away when I hang up.",
  "I can hear you in both ears.",
];

/**
 * Now and then (`gags.ts`) a person, ordinary and alive, who has the wrong number, on a line that's been cut for years. Never
 * explained: the next time it rings, it could be either.
 */
const WRONG_NUMBER = [
  "Hi, yeah. Is this Rosa's? ...Do you still deliver out this way? ...Hello?",
  "Oh. Sorry, I think I've got the wrong number. ...Is Dennis there? ...Okay. Sorry.",
  "Yeah, hi. I'm calling about the car? The blue one, in the paper? ...Is it still for sale?",
];

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** The line was cut off years ago, and it's off the hook. It rings for the ghost. */
export class Telephone implements Interactable {
  readonly mesh: Mesh;
  readonly room: Room;
  private until = 0;
  private nextRing = 0;
  private stopRing = () => {};
  private promise: { action: ActionName; said: string; from: number; until: number } | null = null;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    this.room = world.house.rooms.hallway;
    this.mesh = MeshBuilder.CreateBox("telephone", { width: 0.34, height: 0.3, depth: 0.5 }, world.scene);
    this.mesh.position.copyFrom(AT);
    this.mesh.visibility = 0;
    // Never drawn, so nothing else works out where it is, and aiming skips what isn't near the ray.
    this.mesh.computeWorldMatrix(true);
    world.player.knowOf(this);
  }

  get at() {
    return AT;
  }

  get isRinging() {
    return this.world.clock.time < this.until;
  }

  label() {
    // It won't cut into the radio, so nothing is offered that a press couldn't do.
    if (this.isRinging) return this.world.walkie.isFree ? "Answer it" : "";
    return "Listen to the telephone";
  }

  interact() {
    const { audio, player, walkie } = this.world;
    this.world.makeNoise(player.position, 0.1);
    if (this.isRinging) return this.answer();
    audio.deadClick(AT);
    if (walkie.isFree) walkie.overPhone("...", false);
  }

  /** For as long as it's let ring, or `seconds`. */
  ring(seconds = between(RINGS_FOR)) {
    this.until = this.world.clock.time + seconds;
    this.nextRing = 0;
  }

  /** Picked up by somebody who isn't them. */
  pickUp() {
    this.until = 0;
    this.stopRing();
    this.world.audio.deadClick(AT);
  }

  /** Whoever was calling gives up. */
  stopRinging() {
    this.until = 0;
    this.stopRing();
  }

  /** And put down again. */
  hangUp() {
    this.world.audio.deadClick(AT);
  }

  private answer() {
    const { audio, clock, heart, hold, walkie } = this.world;
    // It would cut off whoever's on the radio, so it rings on.
    if (!walkie.isFree) return audio.deadClick(AT);
    this.until = 0;
    this.stopRing();
    audio.deadClick(AT);
    heart.frighten(0.25);
    hold.add("noticed");
    if (may("wrong number")) {
      happened("wrong number");
      return walkie.overPhone(vary("wrong number", WRONG_NUMBER), false, true);
    }
    const options = (Object.keys(TO_COME) as ActionName[]).filter((a) => a !== "flashlight" || this.world.player.flashlightOn);
    const action = options[Math.floor(Math.random() * options.length)];
    if (Math.random() > FORETELLS) return walkie.overPhone(vary("phone own", ITS_OWN), true);
    const ahead = between(AHEAD) * 60;
    const said = clock.timeOfNight(clock.time + ahead);
    this.promise = { action, said, from: clock.time + ahead, until: clock.time + ahead + TRIES_FOR };
    walkie.overPhone(`${said}. ${vary(`phone ${action}`, TO_COME[action]!)}`, true);
  }

  update() {
    const { audio, clock } = this.world;
    if (this.isRinging && clock.time >= this.nextRing) {
      this.nextRing = clock.time + RING_GAP;
      this.stopRing = audio.telephone(AT);
      this.world.audio.onLoud(AT, LOUD, 1);
    }
    // What it said would happen does, if it can manage it.
    const { promise } = this;
    if (!promise || clock.time < promise.from) return;
    // They may have lost the time it was to be at.
    if (clock.time > promise.until || clock.timeOfNight(promise.from) !== promise.said || this.ghost.tryTo(promise.action)) this.promise = null;
  }
}
