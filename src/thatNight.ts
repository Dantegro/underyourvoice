import type { Happening, Past } from "./past";
import { CULPRIT, VICTIM, type Who } from "./person";

/**
 * That night, kept. In the room where it happened, now and then, two voices: whoever it
 * happened to and whoever was with them, as they were that night, through the wall. Never all of it at once, and never in a
 * way that says what happened, only that it did and who was there. Each time it's the next piece, so that somebody who keeps
 * listening hears it get closer to the end, and the end is never said: it stops, or it's a sound.
 *
 * "v" is whoever it happened to, "c" whoever else was in it: who did it, or, when nothing did it, the other one of theirs.
 */
export interface Said {
  who: "v" | "c";
  line: string;
}
/** A piece, and what's heard after it in place of an ending, if anything. */
export interface Piece {
  said: Said[];
  then?: "bolt" | "fall" | "door";
}

const v = (line: string): Said => ({ who: "v", line });
const c = (line: string): Said => ({ who: "c", line });

export const SCENES: Record<Happening, Piece[]> = {
  fire: [
    { said: [c("Leave the lamp."), v("I can't see."), c("Leave it, I said.")] },
    { said: [v("It's warm. Why is it so warm?"), c("Go to sleep.")] },
    { said: [v("I can smell it."), c("Stay in your bed."), v("Open the door. Please, open the")], then: "door" },
  ],
  drowned: [
    { said: [c("Sit still."), v("It's cold."), c("It's meant to be cold.")] },
    { said: [v("Where is the water coming from?"), c("Hush now. Hush.")] },
    { said: [c("Nearly done."), v("I can't"), c("Nearly done.")] },
  ],
  "shut away": [
    { said: [v("Is somebody there?"), c("It's for your own good.")] },
    { said: [v("I can hear you breathing."), c("Not tonight.")] },
    { said: [v("I'll be good. I'll be quiet, I promise.")], then: "bolt" },
  ],
  vanished: [
    { said: [v("Did you hear that?"), c("It's only the house.")] },
    { said: [v("There's somebody in the wall."), c("Come away from there.")] },
    { said: [v("It's opening."), c("Who are you talking to?"), c("Who are you talking to?")] },
  ],
  killed: [
    { said: [c("Where were you?"), v("Nowhere. I was only")] },
    { said: [c("Don't lie to me."), v("I'm not. I'm not lying.")] },
    { said: [v("Please."), c("Look at me.")], then: "fall" },
  ],
  left: [
    { said: [v("Did you move the chairs?"), c("No.")] },
    { said: [v("It's in the room with us."), c("Don't look at it.")] },
    { said: [c("Get your coat. Leave everything."), v("What about supper?"), c("Leave it.")], then: "door" },
  ],
};

/** Whose two voices: whoever it happened to, and who did it, or when nothing did, the other one of their own. */
export function voicesOf(past: Past): Record<Said["who"], Who> {
  return { v: VICTIM[past.household], c: past.happening === "left" ? CULPRIT[past.household] : CULPRIT[past.by] };
}
