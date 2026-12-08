import { Vector3 } from "./babylon";
import type { GameAudio } from "./audio";
import type { Ghost } from "./ghost";
import type { Happening } from "./past";
import { vary } from "./vary";
import type { World } from "./world";

/** Seconds inside before the first, and between one and the next. */
const FIRST = [80, 140];
const GAP = [150, 260];
/** How loud it is, for whether they'd hear it. */
const LOUDNESS = 1.3;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

type Play = (audio: GameAudio, at: Vector3, after: (seconds: number, then: () => void) => void, pace: number) => number;

/** What happened, as it sounded. Each returns how long it takes. `pace` is fixed for the visit, so it's the same each time. */
const REPLAYS: Record<Happening, Play> = {
  fire: (audio, at, after, pace) => {
    for (let i = 0; i < 6; i++) after(i * 0.22 * pace, () => audio.ghostStep(at));
    for (let i = 0; i < 4; i++) after(1.6 * pace + i * 0.5, () => audio.doorThud(at, 0.7));
    after(3.8 * pace, () => audio.whimper(at));
    return 4.5 * pace;
  },
  drowned: (audio, at, after, pace) => {
    after(0, () => audio.struck(at));
    for (let i = 0; i < 3; i++) after(0.6 + i * 0.9 * pace, () => audio.breath(at, true));
    for (let i = 0; i < 6; i++) after(3.4 * pace + i * 0.7, () => audio.drip(at));
    return 3.4 * pace + 4.5;
  },
  "shut away": (audio, at, after, pace) => {
    // Knocking from the inside of a door, slower and slower, and a scratch.
    let t = 0;
    for (let i = 0; i < 7; i++) after((t += (0.3 + i * 0.15) * pace), () => audio.knock(at));
    after(t + 1.2, () => audio.scratch(at));
    return t + 2;
  },
  vanished: (audio, at, after, pace) => {
    for (let i = 0; i < 6; i++) after(i * 0.55 * pace, () => audio.ghostStep(at));
    after(3.6 * pace, () => audio.doorClose(at));
    return 4 * pace;
  },
  killed: (audio, at, after, pace) => {
    const steps = 5;
    for (let i = 0; i < steps; i++) after(i * 0.28 * pace, () => audio.ghostStep(at));
    const hits = steps * 0.28 * pace + 0.15;
    after(hits, () => audio.struck(at));
    after(hits + 0.35, () => audio.bodyFall(at));
    return hits + 1.5;
  },
  left: (audio, at, after, pace) => {
    for (let i = 0; i < 8; i++) after(i * 0.2 * pace, () => audio.ghostStep(at));
    after(1.9 * pace, () => audio.drawer(at));
    after(2.6 * pace, () => audio.cupboardShut(at));
    for (let i = 0; i < 5; i++) after(3.2 * pace + i * 0.2, () => audio.ghostStep(at));
    after(4.6 * pace, () => audio.slam(at));
    return 5 * pace;
  },
};

/** What happened, as it sounded, for whatever else plays it (`reading.ts`). */
export const replayOf = (happening: Happening) => REPLAYS[happening];

const HEARD: Record<Happening, string[]> = {
  fire: ["Somebody running, then beating on a door", "Someone trying to get a door open. Then crying"],
  drowned: ["Something went under. Gasping, then dripping", "Somebody fighting for breath, then water dripping"],
  "shut away": ["Knocking from inside a room, slower and slower", "Somebody knocking to be let out"],
  vanished: ["Footsteps went into a room. A door shut. Nothing after", "Somebody walked in somewhere and never came out"],
  killed: ["Somebody running, a blow, and something heavy fell", "A struggle, very short"],
  left: ["Somebody packing in a hurry, then a door slammed", "Drawers, running feet, a slam"],
};

/**
 * What happened, heard again where it happened, the same way each time: a recording, not the ghost. It goes on whatever the ghost
 * is doing and pays no attention to anyone, so listening to it is how what happened can be learned without reading it.
 */
export class Residual {
  private next = between(FIRST);
  private readonly at: Vector3;
  private readonly pace = 0.85 + Math.random() * 0.3;
  private times = 0;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    const { place } = world.past;
    let at = place.randomPoint();
    for (let i = 0; i < 20 && !place.isClear(at, 0.5); i++) at = place.randomPoint();
    this.at = new Vector3(at.x, 1, at.z);
  }

  update(dt: number) {
    const { player, reading } = this.world;
    if (player.enteredAt === null || player.isOut || reading.isOn || reading.isDone || this.ghost.rhythm.isHushed || !this.world.isIndoors(player.position)) return;
    this.next -= dt;
    if (this.next > 0) return;
    this.next = between(GAP);
    this.play();
  }

  private play() {
    const { audio, clock, notebook, past } = this.world;
    const lasts = REPLAYS[past.happening](audio, this.at, (seconds, then) => clock.after(seconds, then), this.pace);
    if (!this.world.canHear(this.at, LOUDNESS, false)) return;
    const text = this.times++ === 0 ? vary(`note residual ${past.happening}`, HEARD[past.happening]) : vary("note residual again", ["The same sounds again. Exactly the same", "It happened again, the same way, to the second"]);
    notebook.addOnceOver({ text, kind: "residual", room: past.place.name, weight: 1.2 }, { after: lasts + 0.5 });
  }
}
