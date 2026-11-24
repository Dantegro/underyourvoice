import type { RoomName } from "./house";
import { vary } from "./vary";
import type { World } from "./world";

/** In words no note uses. */
const WALKED_OUT = ["House is clear. I'm coming out", "Every room's empty. I'm coming home", "Nobody in there but me. I'm done"];
const STORED = "statement";
/** Older ones are forgotten. */
const MOST = 6;

/** A call the ghost made that the player once signed for. */
export interface Standing {
  text: string;
  from: RoomName;
  /** The time on the log. */
  at: string;
}

interface Saved {
  standing: Standing[];
  /** When they came out of the last visit that left any. */
  out: string;
  /** The last visit left none, though there were some to catch. */
  isClean: boolean;
}

/** What earlier visits left standing in the player's name. Catching the ghost repeating one takes it out. */
export class Statement {
  private saved: Saved = JSON.parse(localStorage.getItem(STORED) ?? "null") ?? { standing: [], out: "", isClean: false };

  get standing(): readonly Standing[] {
    return this.saved.standing;
  }

  get out() {
    return this.saved.out;
  }

  get isClean() {
    return this.saved.isClean;
  }

  strike(standing: Standing) {
    this.saved.standing = this.saved.standing.filter((s) => s !== standing);
    this.save();
  }

  /** The visit is over, and whatever wasn't struck is signed for. */
  sign({ log, clock, testimony }: World) {
    for (const { call, struck, text, from, time } of log.lines) {
      if (!call || struck || this.standing.some((s) => s.text === text)) continue;
      this.saved.standing.push({ text, from, at: clock.timeOfNight(time) });
    }
    this.saved.standing.splice(0, this.standing.length - MOST);
    if (log.isSignedForIt) this.saved.out = clock.timeOfNight();
    this.saved.isClean = testimony.calls.length > 0 && this.standing.length === 0;
    this.save();
  }

  /** Something walked out as them, and signed for all of it, and for having been the one to. */
  signAsThem(world: World) {
    this.saved.standing.push({ text: vary("walked out", WALKED_OUT), from: "hallway", at: world.clock.timeOfNight() });
    this.sign(world);
  }

  private save() {
    localStorage.setItem(STORED, JSON.stringify(this.saved));
  }
}
