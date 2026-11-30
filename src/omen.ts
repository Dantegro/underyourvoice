import { Vector3 } from "./babylon";
import type { Ghost } from "./ghost";
import type { Sense } from "./search";
import { recall, remember } from "./storage";
import { shuffled } from "./vary";
import type { World } from "./world";

/** How far dispatch has got with telling them what to do when it goes quiet: 0 never, 1 once, 2 again after it found them. */
const TAUGHT = "searchTaught";
const FIRST = "Twelve. Go dark. Don't move.";
const AGAIN = "When it goes quiet like that, Twelve. Go dark, and don't move.";
/** Seconds into the silence that dispatch says it. */
const SAYS_AFTER = 1.4;
/** Seconds after they come around that it's said again, and how often it tries while the radio's busy. */
const AGAIN_AFTER = 9;
const TRIES = 6;

/** How plain the signs are: from how nasty it is and how worked up, and some of nothing. The first ever is never faint. */
const PLAIN = { base: 0.2, aggression: 0.45, agitation: 0.35, jitter: 0.25, first: 0.55 };
/** Below this there's only one sign, and above the next there are two of its own. */
const ONE_BELOW = 0.35;
const TWO_ABOVE = 0.7;
/** How often one of another's signs comes too, so that none of them is proof of which it is. */
const STRAY = 0.3;

type Sign = "dim" | "tick" | "drain" | "inhale" | "pulse" | "static";
const SIGNS: Record<Sense, Sign[]> = {
  light: ["dim", "tick"],
  sound: ["drain", "inhale"],
  heart: ["pulse", "static"],
};

const between = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * What comes before it looks for them: the house goes wrong in the way it goes by. Lamps sink and tick for one that goes by light,
 * the house drains of sound for one that listens, and their own heart comes up, and the radio with it, for one that feels for it.
 * How plain that is goes by its nature and its mood, so a grieving one may give a single faint sign and a spiteful one all of
 * them. Now and then the same comes over the house and nothing follows (`Rhythm`): it was listening, and let it be.
 */
export class Omen {
  /** It held the outside quiet, and has to let it go if nothing comes of it. */
  private isHolding = false;
  /** Dispatch told them in this visit, for the first time ever. */
  private taughtNow = false;
  /** Which silence the queued signs are for: anything queued for an earlier one does nothing. */
  private run = 0;
  /** What brings the lamps back if the silence is called off. */
  private undim: (() => void)[] = [];

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  /** For `seconds` of silence. `idle` when nothing's to come of it. */
  begin(seconds: number, idle: boolean) {
    const { haunting, agitation, sense } = this.ghost;
    const taught = recall<{ level: number }>(TAUGHT, { level: 0 }).level;
    const isFirst = !idle && taught === 0;
    let plain = PLAIN.base + PLAIN.aggression * haunting.aggression + PLAIN.agitation * agitation + between(-PLAIN.jitter, PLAIN.jitter);
    if (isFirst) plain = Math.max(plain, PLAIN.first);
    plain = Math.max(0.1, Math.min(1, plain));
    const own = shuffled(SIGNS[sense]);
    const count = plain < ONE_BELOW ? 1 : plain > TWO_ABOVE || Math.random() < 0.5 ? 2 : 1;
    const signs = own.slice(0, count);
    if (plain >= ONE_BELOW && Math.random() < STRAY) {
      const others = (Object.keys(SIGNS) as Sense[]).filter((s) => s !== sense);
      signs.push(shuffled(SIGNS[others[Math.floor(Math.random() * others.length)]])[0]);
    }
    const id = ++this.run;
    this.undim = [];
    for (const sign of signs) this.show(sign, seconds, plain, id);
    if (isFirst) this.world.clock.after(SAYS_AFTER, () => this.ghost.rhythm.isHushed && this.world.walkie.warn(FIRST) && this.taught(1));
  }

  /** The silence is over without a search coming of it. */
  end() {
    this.run++;
    for (const undim of this.undim) undim();
    this.undim = [];
    if (!this.isHolding) return;
    this.isHolding = false;
    // The reading holds it quiet too, and lets it go itself.
    if (!this.ghost.search && !this.world.reading.isOn) this.world.audio.hold(false);
  }

  /** A search has taken over the quiet, and lets it go itself. */
  handOver() {
    this.run++;
    this.isHolding = false;
  }

  /** Found the visit dispatch first told them, they've come around: once more, and that's all it's ever said. */
  cameRound() {
    if (!this.taughtNow) return;
    this.taughtNow = false;
    const { clock, walkie } = this.world;
    let tries = TRIES;
    const say = () => {
      if (walkie.warn(AGAIN)) return this.taught(2);
      if (--tries > 0) clock.after(3, say);
    };
    clock.after(AGAIN_AFTER, say);
  }

  private taught(level: number) {
    remember(TAUGHT, { level });
    if (level === 1) this.taughtNow = true;
    return true;
  }

  private show(sign: Sign, seconds: number, plain: number, id: number) {
    const isOn = () => id === this.run;
    const { audio, clock, heart, player, rooms, walkie } = this.world;
    const lit = rooms.filter((r) => r.lit);
    switch (sign) {
      case "dim":
        // Every lamp in the house, together, and slowly.
        for (const room of lit) this.undim.push(room.flicker.dip(seconds + 1, 1 - 0.6 * plain));
        break;
      case "tick": {
        // Bulbs ticking as they cool, nearest first.
        const near = lit.sort((a, b) => Vector3.Distance(a.light.position, player.position) - Vector3.Distance(b.light.position, player.position)).slice(0, 2);
        const ticks = 2 + Math.round(3 * plain);
        for (let i = 0; i < ticks && near.length > 0; i++) clock.after(0.6 + i * between(0.5, 1.4), () => isOn() && audio.tick(near[i % near.length].light.position));
        break;
      }
      case "drain":
        // Outside goes first. Plain enough, and the house's own sounds go with it.
        audio.hold(true);
        this.isHolding = true;
        if (plain > ONE_BELOW) audio.hush(seconds, 1.5);
        break;
      case "inhale": {
        // Somewhere off, one long breath in, as somebody does before they listen.
        const at = this.ghost.head;
        clock.after(between(1, Math.max(1.5, seconds - 3)), () => isOn() && audio.breath(at, true));
        break;
      }
      case "pulse": {
        // Their own heart, louder than it should be, for a few beats.
        const beats = 3 + Math.round(4 * plain);
        const gap = 60 / heart.pulse.bpm;
        for (let i = 0; i < beats; i++) clock.after(0.8 + i * gap, () => isOn() && audio.heartbeat((0.2 + 0.45 * plain) * (1 - (0.5 * i) / beats)));
        break;
      }
      case "static": {
        // The radio's hiss swells in time with it, with nobody on the channel.
        if (walkie.isOff) break;
        const beats = 2 + Math.round(3 * plain);
        const gap = 60 / heart.pulse.bpm;
        for (let i = 0; i < beats; i++) clock.after(1 + i * gap, () => !isOn() || walkie.isOff || walkie.isBusy || audio.dispatchNoise(0.22, 0.6, false, 0.25 + 0.5 * plain));
        break;
      }
    }
  }
}
