import type { Ghost } from "./ghost";
import type { LogLine } from "./log";
import { recall, remember } from "./storage";
import type { World } from "./world";

const STORED = "taught";
/** Seconds after the ghost's first call for dispatch to read the log back, and how far off it has to be to leave the line clear. */
const AFTER = 26;
const CLEAR_OF = 4.6;

/** They've found the ghost out at least once, so they know how. A second entry once they've been reminded, the visit after. */
export const learned = () => recall<string[]>(STORED, []).length === 0 && remember(STORED, ["true"]);

/**
 * Until a player has caught it once, dispatch doesn't wait to be asked for the log: they read it back soon after its first call,
 * and say what to listen for. Once a visit.
 */
export class Lesson {
  readonly isNeeded: boolean;
  /** The visit after the one they learned it in: dispatch puts it another way, once, after the first call. */
  private readonly isReminder: boolean;
  private isDone = false;
  private hasNudged = false;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    const taught = recall<string[]>(STORED, []).length;
    // Calls left standing from before mean they were let by, not learned: the lesson again, until one is caught.
    this.isNeeded = taught === 0 && !world.statement.isClean;
    this.isReminder = taught === 1;
  }

  update() {
    const { world, ghost } = this;
    const { clock, log, player, testimony, walkie } = world;
    if (this.isReminder) return this.remind();
    if (!this.isNeeded || this.isDone) return;
    if (log.lines.some((l) => l.heard)) {
      this.isDone = true;
      return;
    }
    const [call] = testimony.calls;
    if (!call || clock.time < call.time + AFTER || !world.isIndoors(player.position)) return;
    if (ghost.isShowing || ghost.lure || ghost.playerDistance < CLEAR_OF || !walkie.canReadBack) return;
    log.sync();
    if (!log.lines.some((l) => !l.call)) return;
    this.isDone = true;
    walkie.teach(log.takeNew(), (caught) => this.done(caught));
  }

  /** Said once it has called in their name, when nothing's in the way. Only counted once it's been heard. */
  private remind() {
    const { world, ghost } = this;
    const { clock, log, player, testimony, walkie } = world;
    const [call] = testimony.calls;
    if (this.isDone) return;
    if (log.caught.length > 0) {
      // They caught it themselves, which is better than being reminded.
      this.isDone = true;
      remember(STORED, ["true", "true"]);
      return;
    }
    if (!call || clock.time < call.time + AFTER || !world.isIndoors(player.position)) return;
    if (ghost.isShowing || ghost.lure || ghost.playerDistance < CLEAR_OF || !walkie.canReadBack) return;
    this.isDone = true;
    walkie.say({ line: walkie.unprompted(walkie.dispatch.lessonReminder()), linger: 2, heard: () => remember(STORED, ["true", "true"]) });
  }

  /** Two of them again, if they let it by. */
  private done(caught: number) {
    const { walkie, log } = this.world;
    const { dispatch } = walkie;
    if (caught > 0) return walkie.say({ line: dispatch.lessonCaught(), linger: 2 });
    const missed = log.lines.find((l) => l.call && !l.struck);
    const own = log.lines.find((l) => !l.call && !l.struck);
    if (!missed || !own || log.isClosed) return walkie.say({ line: dispatch.lessonMissed() });
    const again: LogLine[] = [own, missed];
    walkie.say({
      line: dispatch.lessonAgain(),
      ended: () => walkie.teach(again, (n) => walkie.say({ line: n > 0 ? dispatch.lessonCaught() : dispatch.lessonMissed(), linger: 2 }), false),
    });
  }

  /** They're going before any of it has happened. True once, if they should be asked to stay. */
  wouldMiss() {
    const { testimony, reading, leading, child } = this.world;
    // Not once it's over, or with somebody to bring out.
    if (!this.isNeeded || this.hasNudged || testimony.calls.length > 0 || reading.isDone || leading.isLeading || child?.isOut) return false;
    this.hasNudged = true;
    return true;
  }
}
