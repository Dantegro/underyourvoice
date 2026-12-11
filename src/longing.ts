import type { Ghost } from "./ghost";
import type { ActionName } from "./ghostActions";
import type { Happening } from "./past";
import { vary } from "./vary";
import { isRoadside } from "./site";
import type { World } from "./world";

/** How far it has to be given it or kept from it, for how many seconds, and how long before it'd show it again. */
const GIVEN = -0.5;
const GIVEN_FOR = 6;
const GIVEN_AGAIN = 110;
const DENIED = 0.35;
const DENIED_FOR = 30;
const DENIED_AGAIN = 75;
/** How much being given it settles it. */
const EASES = 0.3;
const HUSHES = 3;
/** How near it has to be for any of it to be about them. */
const WITHIN = 11;
/** Seconds between tries at its own way, while the moment for it hasn't come. Working that out can take a look around. */
const TRIES_EVERY = 0.5;

const OWN_WAY: Record<Happening, ActionName> = { fire: "flare", drowned: "drip", "shut away": "shut in", vanished: "beckon", killed: "fall", left: "latch" };

/** What they'd just done, and what came of it. */
const EASED: Record<Happening, string[]> = {
  fire: ["I stood in the dark, and something in here let its breath go", "With the light out, it breathed out. Everything went quiet"],
  drowned: ["The window was open, and something drew a long breath by it", "Something breathed in, by the open window, as if it hadn't for years"],
  "shut away": ["I was shut in, and something sighed on the other side of the door", "With every door shut, it went quiet. It sounded content"],
  vanished: ["I looked right at nothing, and it sighed", "Something breathed out where I was looking. It went quiet"],
  killed: isRoadside ? ["I said what it did, and it let its breath go", "Dispatch had it from me, and the place went quiet"] : ["I said what it did, and it let its breath go", "Dispatch had it from me, and the house went quiet"],
  left: ["I stood still, and something sighed, like somebody sitting down", "It went quiet when I stopped. It sounded pleased"],
};

/** It shows what it's after, by how it takes to getting it and to not getting it. */
export class Longing {
  private given = 0;
  private denied = 0;
  private easedAt = -Infinity;
  private deniedAt = -Infinity;
  private nextTry = 0;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  /** `denied` is how far it's kept from it just now. */
  update(dt: number, denied: number) {
    const { ghost, world } = this;
    const now = world.clock.time;
    if (!world.isIndoors(world.player.position) || ghost.isShowing || ghost.lure || ghost.rhythm.isHushed || world.player.isOut || world.reading.isOn) return;
    this.given = denied <= GIVEN && ghost.playerDistance < WITHIN ? this.given + dt : 0;
    this.denied = denied >= DENIED ? this.denied + dt : Math.max(0, this.denied - dt);
    if (this.given > GIVEN_FOR && now > this.easedAt + GIVEN_AGAIN && world.hold.stage > 0) this.ease();
    else if (this.denied > DENIED_FOR && now > this.deniedAt + DENIED_AGAIN && now >= this.nextTry) {
      this.nextTry = now + TRIES_EVERY;
      if (!ghost.tryTo(OWN_WAY[world.past.happening])) return;
      this.deniedAt = now;
      this.denied = 0;
    }
  }

  private ease() {
    const { ghost, world } = this;
    const { audio, clock, notebook, past } = world;
    this.easedAt = clock.time;
    this.given = 0;
    ghost.agitation = Math.max(0, ghost.agitation - EASES);
    ghost.rhythm.settle();
    audio.hush(HUSHES);
    const at = ghost.head;
    if (past.happening === "drowned") audio.breath(at, true);
    clock.after(past.happening === "drowned" ? 1.2 : 0.3, () => audio.breath(at, false));
    if (!world.canHear(at, 1.4, false)) return;
    notebook.addOnceOver({ text: vary("note eased", EASED[past.happening]), kind: "eased", room: ghost.room.name, weight: 2 }, { after: 2 });
  }
}
