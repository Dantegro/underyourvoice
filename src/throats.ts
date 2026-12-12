import type { Who } from "./person";
import type { Throat } from "./speech";

// Every throat that speaks, apart from `audio.ts` (which needs Babylon), so that the voice check (`scripts/voices.mjs`) measures
// these and not copies of them, which went stale.

/** Who talks, and how. The ghost says everything evenly, whoever it's being. */
export const THROATS = {
  whisper: { size: 1, pitch: 90, voiced: 0, uneven: 0.12, slow: 1.45 },
  under: { size: 0.94, pitch: 80, voiced: 0, uneven: 0.3, slow: 1.7 },
  /** The player's, on a tape: three and a half semitones under dispatch, breathier and rougher, so the two are never mixed up. A shorter or longer mouth told them apart more but was harder to make out. */
  officer: { size: 1, pitch: 100, voiced: 0.66, uneven: 0.5, rough: 0.18, fillers: 0.12 },
  /**
   * At the desk all night: higher and clearer, more voice than breath, an "uh" now and then, and worn out: dry lips before they
   * key up, the ends of lines sinking into a creak, the breath let go after. What the ghost does of them is never tired.
   */
  dispatch: { size: 0.97, pitch: 122, voiced: 0.82, uneven: 0.4, rough: 0.1, fillers: 0.3, tired: 0.6 },
  /**
   * The county desk, when it takes the channel from Marsh (`relief.ts`): a woman, a shorter mouth and nearly an octave up, brisk
   * and clear, hardly an "uh", and not worn out, since her night's just started. Never mistaken for Marsh.
   */
  county: { size: 1.16, pitch: 196, voiced: 0.88, uneven: 0.25, rough: 0.04, fillers: 0.06, tired: 0.1 },
  /** Over the air. */
  line: { size: 0.97, pitch: 92, voiced: 0.55, uneven: 0, rough: 0.5 },
  radio: { size: 1.02, pitch: 112, voiced: 0.8, uneven: 0.3 },
  /**
   * The other officer, playing together: lower than the player's own and rougher, so that "is that them or me" is never a
   * question of the voice, only of who said it.
   */
  partner: { size: 0.96, pitch: 91, voiced: 0.7, uneven: 0.45, rough: 0.26, fillers: 0.18 },
  /** The other cars on the channel, each with a voice of its own. */
  unit0: { size: 1.04, pitch: 98, voiced: 0.75, uneven: 0.45, rough: 0.25, fillers: 0.3, tired: 0.4 },
  unit1: { size: 0.95, pitch: 126, voiced: 0.7, uneven: 0.5, rough: 0.1, fillers: 0.2, tired: 0.15 },
  unit2: { size: 1.0, pitch: 108, voiced: 0.8, uneven: 0.35, rough: 0.3, fillers: 0.35, tired: 0.3 },
  unit3: { size: 0.94, pitch: 92, voiced: 0.7, uneven: 0.4, rough: 0.2, fillers: 0.25, tired: 0.5 },
  child: { size: 1.24, pitch: 258, voiced: 0.2, uneven: 0.85 },
  asChild: { size: 1.24, pitch: 258, voiced: 0.2, uneven: 0 },
  /** The ghost as somebody grown, answering to a name: as even as the child it does. */
  asGrown: { size: 1.02, pitch: 132, voiced: 0.35, uneven: 0 },
} satisfies Record<string, Throat>;
/**
 * The people of the house as they were, alive, for that night kept in its room (`thatNight.ts`): each a voice of its own,
 * fuller than anything the ghost does now, since this is them and not it.
 */
export const ALIVE: Record<Who, Throat> = {
  child: { size: 1.24, pitch: 262, voiced: 0.6, uneven: 0.6 },
  "old man": { size: 0.95, pitch: 96, voiced: 0.55, uneven: 0.5, rough: 0.45, slow: 1.2 },
  lodger: { size: 1, pitch: 108, voiced: 0.7, uneven: 0.4, rough: 0.2 },
  patient: { size: 1.02, pitch: 104, voiced: 0.35, uneven: 0.6, rough: 0.4, slow: 1.3 },
  father: { size: 0.94, pitch: 94, voiced: 0.85, uneven: 0.25, rough: 0.3 },
  "old woman": { size: 1.12, pitch: 176, voiced: 0.6, uneven: 0.45, rough: 0.3, slow: 1.15 },
  landlord: { size: 0.95, pitch: 98, voiced: 0.85, uneven: 0.2, rough: 0.35 },
  nurse: { size: 1.17, pitch: 196, voiced: 0.8, uneven: 0.15, rough: 0.05 },
};
