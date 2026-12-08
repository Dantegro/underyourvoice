import { Vector3 } from "./babylon";
import type { Ghost } from "./ghost";
import type { Sense } from "./search";
import { recall, remember } from "./storage";
import { shuffled, vary } from "./vary";
import type { World } from "./world";

/**
 * How far dispatch has got with telling them what to do when it goes quiet: 0 never, 1 once, 2 again after it found them. And
 * whether one has ever looked for them and gone away again: until then it's said at the first silence of every visit, since said
 * once ever it was gone by the visits where it would have been understood.
 */
const TAUGHT = "searchTaught";
type Taught = { level: number; passed?: boolean };
/**
 * The same for every one of them. Told by why it's still here (tried 2026-12-05) it named the haunting in the first silence, when
 * working that out is the visit, and every one of them still finds them by light, steps and heart: "go dark" is right for all.
 */
// "Don't move" until 2026-12-05: it comes first to where they were when it went quiet, so doing just that in the open was found in
// every search measured. Out of sight is what works: hidden, or gone from that room.
const FIRST = "Twelve. Go dark. Get out of sight.";
const ONCE_MORE = "Go dark, Twelve. Out of sight.";
const AGAIN = "When it goes quiet like that, Twelve. Go dark, and get out of sight.";
/** How far the outside has thinned at the start of the silence, by two fifths of it, and by three quarters: it comes, it isn't switched. */
const THINS = [0.45, 0.2, 0.06];
/** How quickly the first of that comes (a time constant): a drop that's noticed, and not a cut. */
const FIRST_STEP = 0.35;
/** Seconds into the silence that dispatch says it. */
const SAYS_AFTER = 1.4;
/** Seconds after they come around that it's said again, and how often it tries while the radio's busy. */
const AGAIN_AFTER = 9;
const TRIES = 6;

/**
 * How plain the signs are: from how nasty it is and how worked up, and some of nothing. The first ever is never faint. None is
 * shown fainter than `least`, which was 0.1: lamps a few hundredths down and a heart at a quarter strength were signs nobody had.
 * How many there are still goes by what it would have been.
 */
const PLAIN = { base: 0.2, aggression: 0.45, agitation: 0.35, jitter: 0.25, first: 0.55, least: 0.35 };
/** Below this there's only one sign, and above the next there are two of its own. */
const ONE_BELOW = 0.35;
const TWO_ABOVE = 0.7;
/** How often one of another's signs comes too, so that none of them is proof of which it is. */
const STRAY = 0.3;

type Sign = "dim" | "tick" | "click" | "inhale" | "pulse" | "static";
const SIGNS: Record<Sense, Sign[]> = {
  light: ["dim", "tick"],
  sound: ["click", "inhale"],
  heart: ["pulse", "static"],
};
/** How far off, at most, what's heard of one that listens is: from where it is, a wall or two took all of a breath. */
const HEARD_FROM = 3;

const between = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * What comes before it looks for them. The house drains of sound, outside and in, whatever it goes by: the silence was only one
 * kind's sign, so for the others it was a lull like any other. Then the house goes wrong in the way it goes by. Lamps sink and
 * tick for one that goes by light, or their flashlight where no lamp's on; one that listens clicks its tongue and breathes in,
 * not far off; and their own heart comes up, and the radio with it, for one that feels for it. How plain that is goes by its
 * nature and its mood, so a grieving one may give a single sign and a spiteful one all of them. Now and then the same comes
 * over the house and nothing follows (`Rhythm`): it was listening, and let it be.
 */
export class Omen {
  /** It held the outside quiet, and has to let it go if nothing comes of it. */
  private isHolding = false;
  /** Dispatch told them in this visit, for the first time ever. */
  private taughtNow = false;
  /** Dispatch has said it in this visit. */
  private hasSaid = false;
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
    const taught = recall<Taught>(TAUGHT, { level: 0 });
    const isFirst = !idle && taught.level === 0;
    let rolled = PLAIN.base + PLAIN.aggression * haunting.aggression + PLAIN.agitation * agitation + between(-PLAIN.jitter, PLAIN.jitter);
    if (isFirst) rolled = Math.max(rolled, PLAIN.first);
    rolled = Math.min(1, rolled);
    const plain = Math.max(PLAIN.least, rolled);
    const own = shuffled(SIGNS[sense]);
    const count = rolled < ONE_BELOW ? 1 : rolled > TWO_ABOVE || Math.random() < 0.5 ? 2 : 1;
    const signs = own.slice(0, count);
    if (rolled >= ONE_BELOW && Math.random() < STRAY) {
      const others = (Object.keys(SIGNS) as Sense[]).filter((s) => s !== sense);
      signs.push(shuffled(SIGNS[others[Math.floor(Math.random() * others.length)]])[0]);
    }
    const id = ++this.run;
    this.undim = [];
    // Outside goes, a step at a time: the crickets dead at once, the music sagging, half the rest in a moment and then slowly. It
    // was all cut in a third of a second (`hush`), which was a switch, and hid the steps (2026-12-08).
    const { audio, clock, walkie } = this.world;
    audio.thin(THINS[0], FIRST_STEP);
    clock.after(seconds * 0.4, () => id === this.run && audio.thin(THINS[1], 1.4));
    clock.after(seconds * 0.75, () => id === this.run && audio.thin(THINS[2], 1));
    this.isHolding = true;
    audio.goStill(seconds);
    // And whatever it was about, it leaves off, mid-way.
    this.ghost.breakOff();
    for (const sign of signs) this.show(sign, seconds, plain, id);
    if (idle || taught.passed || this.hasSaid) return;
    clock.after(SAYS_AFTER, () => {
      if (!this.ghost.rhythm.isHushed || this.hasSaid || !walkie.warn(isFirst ? FIRST : ONCE_MORE)) return;
      this.hasSaid = true;
      if (isFirst) this.taught(1);
    });
  }

  /**
   * It looked for them and went away again: they know what the quiet is, and dispatch has no more to say about it. Not if it
   * never got to say it (the radio off or busy, a silence too short): getting through by luck isn't knowing.
   */
  cameThrough() {
    const taught = recall<Taught>(TAUGHT, { level: 0 });
    if (!taught.passed && taught.level > 0) remember(TAUGHT, { ...taught, passed: true });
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

  /**
   * A silence that came to nothing was for something (2026-12-05): it was listening, and what it was listening for shows, off
   * somewhere, if they're near enough to have it. One looking for somebody who lived here asks under its breath; one that thinks
   * it's alive puts a lamp on in the room it's in, and off again; one after its thing goes through a drawer. A spiteful one gives
   * nothing: it was listening for them.
   */
  listened() {
    const { ghost, world } = this;
    const { audio, clock } = world;
    const { room, head } = ghost;
    if (!world.canHear(head, 0.8, false)) return;
    const way = ghost.haunting.name;
    if (way === "grieving") {
      clock.after(0.6, () => audio.whisper(ghost.head, vary("listened", ["Was that you", "Is somebody there", "I thought I heard you"])));
    } else if (way === "unaware" && room !== world.player.room && !room.dead && !room.lit) {
      let isOn = false;
      clock.after(0.4, () => {
        if (room.lit || room.dead) return;
        room.setLit(true);
        isOn = true;
        audio.click(room.light.position);
      });
      clock.after(2.6 + Math.random(), () => {
        if (!isOn || !room.lit || room.dead) return;
        room.setLit(false);
        audio.click(room.light.position);
      });
    } else if (way === "unfinished") {
      clock.after(0.5, () => audio.drawer(ghost.position.add(new Vector3(0, 0.8, 0))));
    }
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
    remember(TAUGHT, { ...recall<Taught>(TAUGHT, { level: 0 }), level });
    if (level === 1) this.taughtNow = true;
    return true;
  }

  /** Toward where it is, and no farther off than can be heard. */
  private near() {
    const { head } = this.ghost;
    const from = this.world.player.position;
    const off = Vector3.Distance(from, head);
    return off <= HEARD_FROM ? head : Vector3.Lerp(from, head, HEARD_FROM / off);
  }

  private show(sign: Sign, seconds: number, plain: number, id: number) {
    const isOn = () => id === this.run;
    const { audio, clock, heart, player, rooms, walkie } = this.world;
    const lit = rooms.filter((r) => r.lit);
    switch (sign) {
      case "dim":
        // Every lamp in the house, together, and slowly. With none on where they are, the one in their hand.
        for (const room of lit) this.undim.push(room.flicker.dip(seconds + 1, 1 - 0.6 * plain));
        if (!player.room.lit && player.flashlight.intensity > 0) this.undim.push(player.flicker.dip(seconds + 1, 1 - 0.6 * plain));
        break;
      case "tick": {
        // Bulbs ticking as they cool, nearest first, or the flashlight's own.
        const near = lit.sort((a, b) => Vector3.Distance(a.light.position, player.position) - Vector3.Distance(b.light.position, player.position)).slice(0, 2);
        const inHand = player.flashlight.intensity > 0;
        const ticks = 2 + Math.round(3 * plain);
        for (let i = 0; i < ticks && (near.length > 0 || inHand); i++) {
          clock.after(0.6 + i * between(0.5, 1.4), () => isOn() && audio.tick(near.length > 0 ? near[i % near.length].light.position : player.position.add(player.forward.scale(0.4))));
        }
        break;
      }
      case "click": {
        // Its tongue, once or twice, as it does when it has something.
        const at = this.near();
        const clicks = plain > TWO_ABOVE ? 2 : 1;
        for (let i = 0; i < clicks; i++) clock.after(between(0.8, 1.6) + i * 0.42, () => isOn() && audio.tick(at));
        break;
      }
      case "inhale": {
        // Not far off, one long breath in, as somebody does before they listen.
        const at = this.near();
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
