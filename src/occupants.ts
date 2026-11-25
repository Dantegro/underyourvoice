import { read, recall } from "./storage";

/** Who's in the house besides the player. Never announced. */
export interface Occupants {
  ghost: boolean;
  /** Somebody alive, hiding. */
  child: boolean;
}

/** How often, of a hundred. The rest have nobody in them at all. */
const GHOST = 60;
const BOTH = 20;
const CHILD = 13;

/** It comes of the case number alone, so that the same number is always the same house. */
export function occupantsOf(roll: number): Occupants {
  const of100 = roll * 100;
  return { ghost: of100 < GHOST + BOTH, child: of100 >= GHOST && of100 < GHOST + BOTH + CHILD };
}

/** What a visit that isn't to any case in particular has to have: what was asked for, or else going by the ones before it. */
export function isDue({ ghost, child }: Occupants) {
  const asked = ASKED[read("occupants") ?? ""];
  if (asked) return ghost === asked.ghost && child === asked.child;
  const visits = recall<{ haunted?: boolean }[]>("cases", []);
  // The first is the ghost's alone.
  if (visits.length === 0) return ghost && !child;
  const hasCaught = recall<string[]>("taught", []).length > 0;
  const { standing = [] } = recall<{ standing?: unknown[] }>("statement", {});
  // What has the player's voice doesn't leave, and two quiet houses running would be one too many.
  return ghost || (hasCaught && standing.length === 0 && visits[visits.length - 1].haunted !== false);
}

/** The setting. */
const ASKED: Record<string, Occupants> = {
  ghost: { ghost: true, child: false },
  both: { ghost: true, child: true },
  child: { ghost: false, child: true },
  nobody: { ghost: false, child: false },
};
