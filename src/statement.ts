import type { RoomName } from "./house";
import { rollOf, seedOf } from "./caseNumber";
import { recall, remember } from "./storage";
import { isRoadside } from "./site";
import { vary } from "./vary";
import type { World } from "./world";

/** In words no note uses. */
const WALKED_OUT = isRoadside ? ["Building's clear. I'm coming out", "Every room's empty. I'm coming home", "Nobody in there but me. I'm done"] : ["House is clear. I'm coming out", "Every room's empty. I'm coming home", "Nobody in there but me. I'm done"];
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
  /** It wasn't them who did. */
  wasTaken: boolean;
  /** The last visit left none, though there were some to catch. */
  isClean: boolean;
  /** The room they were left in, when it walked out as them. */
  leftIn?: RoomName;
  /** Where they left the recorder, if they didn't take it with them. */
  recorder?: { room: RoomName; at: [number, number, number] };
}

/**
 * Minutes past midnight that every clock in the house stopped at: when the 12 before stopped. That's a little after two, when
 * the heart on dispatch's tape stops, or, if the last 12 was the player, when they came out of the last visit that left lines
 * standing. Read before the house is built, and of the case number alone otherwise, so it uses up nothing that's rolled.
 */
export function stoppedAt() {
  const { standing, out } = recall<Partial<Saved>>(STORED, {});
  const came = Array.isArray(standing) && standing.length > 0 && typeof out === "string" ? /^(\d+):(\d\d)$/.exec(out) : null;
  if (came) return Number(came[1]) * 60 + Number(came[2]);
  return 2 * 60 + 3 + Math.floor(rollOf(seedOf(STOPPED))() * 14);
}
const STOPPED = 7331;

/** What earlier visits left standing in the player's name. Catching the ghost repeating one takes it out. */
export class Statement {
  private saved: Saved = { standing: [], out: "", wasTaken: false, isClean: false, ...recall<Partial<Saved>>(STORED, {}) };

  /**
   * What stood when this visit's house was built, which 12's paper reads (`writePapers`). A visit taken up again is given the
   * one it was built from (`kept.ts`): a line struck in it since has gone from what's saved, and the house would be another.
   */
  readonly asBuilt: readonly Standing[];

  constructor(built?: readonly Standing[]) {
    // It may have been kept by something else, or spoiled.
    const valid = (list: unknown) => (Array.isArray(list) ? list.filter((s) => [s?.text, s?.from, s?.at].every((kept) => typeof kept === "string")) : []);
    this.saved.standing = valid(this.saved.standing);
    this.asBuilt = built ? valid(built) : [...this.saved.standing];
  }

  /** The room it left them in, the last time it walked out as them. */
  get leftIn() {
    return this.saved.wasTaken && typeof this.saved.leftIn === "string" ? this.saved.leftIn : null;
  }

  /** Where the last 12 left the recorder, when that was the player. */
  get recorderLeft() {
    const left = this.standing.length > 0 ? this.saved.recorder : undefined;
    return left && typeof left.room === "string" && Array.isArray(left.at) && left.at.length === 3 && left.at.every(Number.isFinite) ? left : null;
  }

  get standing(): readonly Standing[] {
    return this.saved.standing;
  }

  get out() {
    return this.saved.out;
  }

  get wasTaken() {
    return this.saved.wasTaken;
  }

  get isClean() {
    return this.saved.isClean;
  }

  strike(standing: Standing) {
    // By what it says, not which copy: a visit taken up again has its own, read back from what was kept.
    this.saved.standing = this.saved.standing.filter((s) => !(s.text === standing.text && s.from === standing.from && s.at === standing.at));
    this.save();
  }

  /** The visit is over, and whatever wasn't struck is signed for. */
  sign({ log, clock, testimony, recorder }: World, taken = false) {
    for (const { call, struck, text, from, time } of log.lines) {
      if (!call || struck || this.standing.some((s) => s.text === text)) continue;
      this.saved.standing.push({ text, from, at: clock.timeOfNight(time) });
    }
    this.saved.standing.splice(0, this.standing.length - MOST);
    if (taken || log.isSignedForIt) {
      this.saved.out = clock.timeOfNight();
      this.saved.wasTaken = taken;
    }
    this.saved.isClean = testimony.calls.length > 0 && this.standing.length === 0;
    this.saved.recorder = this.standing.length > 0 ? recorder.leftAt() : undefined;
    this.save();
  }

  /** Something walked out as them, and signed for all of it, and for having been the one to. */
  signAsThem(world: World) {
    this.saved.leftIn = world.player.room.name;
    this.saved.standing.push({ text: vary("walked out", WALKED_OUT), from: world.house.rooms.hallway.name, at: world.clock.timeOfNight() });
    this.sign(world, true);
  }

  private save() {
    remember(STORED, this.saved);
  }
}
