import type { Verdict } from "./endings";
import type { Slips } from "./speech";
import type { Entry, EntryKind, Stamp } from "./notebook";
import { PIECES, type Call, type Piece } from "./testimony";
import type { Imitation } from "./tape";
import type { World } from "./world";

/** Taking back this many of their own, all visit, and dispatch stops listening. */
export const MAX_MISTAKES = 3;
/** How much has to be new before it's worth playing, and how many of the player's own lines are played at once. */
const ENOUGH_NEW = 3;
const NOTES_AT_ONCE = 2;
/** How many lines are played at the end. */
const AT_END = 2;
/** Seconds within which one of the player's lines shows that they weren't where a call came from. */
const ALIBI = 60;

/** A line of the log: something the player noted, or something said in their voice. */
export interface LogLine {
  time: number;
  text: string;
  from: Stamp["from"];
  /** The heart behind it on the tape. The ghost has none. */
  pulse: Stamp["pulse"] | null;
  /** What kind of thing the player noted, and how much it stood out. */
  kind?: EntryKind;
  weight: number;
  call?: Call;
  /** Caught once, and put back while it had their radio (`putBack`). */
  isBack?: boolean;
  struck: boolean;
  /** Played to the player, or left out when it could have been. */
  passed: boolean;
  heard: boolean;
  /** The heart that isn't one that it was played with. */
  imitated: Imitation | null;
  /** What gives away its copy of their voice, kept so it sounds the same every time it is played. */
  slips?: Slips;
}

/** Everything dispatch has on file from tonight, as it's played, struck and signed for. */
export class Log {
  readonly lines: LogLine[] = [];
  mistakes = 0;
  /** The ghost has been caught without a heart, and has worked out how. */
  learned = false;
  /** What they found out for themselves, and told dispatch. */
  readonly witnessed = new Set<Piece>();
  /** Whether they say somebody alive was still in there. Null if they couldn't. */
  verdict: Verdict | null = null;
  private filed = new Map<Entry | Call, LogLine>();

  constructor(private world: World) {}

  /** Takes down whatever is new. */
  sync() {
    const { notebook, testimony } = this.world;
    // Asked for every frame the radio's menu is up, so it only sorts when something's new.
    const notes = notebook.noticed;
    if (this.filed.size === notes.length + testimony.calls.length) return;
    const fresh = { struck: false, passed: false, heard: false, imitated: null };
    const file = (source: Entry | Call, line: LogLine) => {
      this.filed.set(source, line);
      this.lines.push(line);
    };
    for (const entry of notes) {
      if (this.filed.has(entry)) continue;
      const { time, text, from, pulse, kind, weight } = entry;
      file(entry, { time, text, from, pulse, kind, weight, ...fresh });
    }
    for (const call of testimony.calls) {
      if (this.filed.has(call)) continue;
      file(call, { time: call.time, text: call.text, from: call.room.name, pulse: null, weight: 1, call, ...fresh });
    }
    this.lines.sort((a, b) => a.time - b.time);
  }

  /** For a visit left in the middle (`kept.ts`): what's become of each line, in the order they're on it. */
  keep() {
    this.sync();
    // The heart it was played with by name: it's made of functions, which don't keep. What it says and where from as well: a forged
    // call is rewritten as it's played (`asLogged`), and filed again from the call it went back to what the call itself said.
    const lines = this.lines.map(({ text, from, struck, passed, heard, imitated, slips, isBack }) => ({ text, from, struck, passed, heard, imitated: imitated?.name ?? null, slips, isBack }));
    return { lines, mistakes: this.mistakes, learned: this.learned, witnessed: [...this.witnessed], verdict: this.verdict };
  }

  /** After the notes and calls it's made of are back. `imitation`: the heart of that name (`tape.ts`). */
  restore(kept: ReturnType<Log["keep"]>, imitation: (name: string) => Imitation | null) {
    this.sync();
    // Visits kept before text and place were have neither.
    if (kept.lines.length === this.lines.length)
      this.lines.forEach((line, i) => {
        const { text = line.text, from = line.from, imitated, ...rest } = kept.lines[i];
        Object.assign(line, { ...rest, text, from, imitated: imitated === null ? null : imitation(imitated) });
      });
    this.mistakes = kept.mistakes;
    this.learned = kept.learned;
    for (const piece of kept.witnessed) this.witnessed.add(piece);
    this.verdict = kept.verdict;
  }

  lineFor(call: Call) {
    this.sync();
    return this.filed.get(call)!;
  }

  /** Dispatch won't strike anything more. */
  get isClosed() {
    return this.mistakes >= MAX_MISTAKES;
  }

  get hasNew() {
    this.sync();
    // A call that got by them is always worth it, however little else is new.
    return this.lines.some((l) => l.call && !l.struck && !l.heard) || this.lines.filter((l) => !l.passed).length >= ENOUGH_NEW;
  }

  get caught() {
    return this.lines.flatMap((l) => (l.call && l.struck ? [l.call] : []));
  }

  get isSignedForIt() {
    return this.lines.some((l) => l.call && !l.struck);
  }

  /** Calls put back that they haven't caught again. They stand on the log, and aren't any more of them for it to pass as (`claim.ts`). */
  get putBacks() {
    return this.lines.filter((l) => l.call && l.isBack && !l.struck).length;
  }

  get known() {
    const { caught } = this;
    return PIECES.filter((p) => this.witnessed.has(p) || caught.some((c) => c.piece === p));
  }

  get missing() {
    const { known } = this;
    return PIECES.filter((p) => !known.includes(p));
  }

  /** A call they'd caught stands again, as theirs, to be played and caught again. The last of them, or null. */
  putBack() {
    const line = this.lines.filter((l) => l.call && l.struck).at(-1);
    if (!line) return null;
    line.struck = line.heard = line.passed = false;
    line.isBack = true;
    // What it told them stays known: with it unlearned as well, dispatch never got to say how it's ended, and two visits in two
    // went to it leaving as them (pacing, 2026-12-08). It's the signature that's back, not the ignorance.
    if (line.call) this.witnessed.add(line.call.piece);
    return line;
  }

  /** What's new, or the most memorable of it. The rest is let pass. */
  takeNew() {
    this.sync();
    const fresh = this.lines.filter((l) => !l.passed);
    const chosen = this.choose(fresh, NOTES_AT_ONCE);
    for (const line of fresh) if (!chosen.includes(line)) line.passed = true;
    return chosen;
  }

  /** The end of it: the last thing that was said for them and is still on there, if there's any, and something of theirs. */
  takeLast() {
    this.sync();
    const left = this.lines.filter((l) => !l.struck);
    const call = left.filter((l) => l.call).at(-1);
    return this.choose(left.filter((l) => !l.call || l === call), call ? AT_END - 1 : AT_END);
  }

  /** Every call, and the player's lines that stood out most, of as many kinds as there are. */
  private choose(from: LogLine[], maxNotes: number) {
    const calls = from.filter((l) => l.call);
    for (const line of calls) if (line.call && !line.heard) Object.assign(line, this.world.testimony.asLogged(line.call));
    // What the ghost repeated comes first, so there's something to mix it up with. Then what shows they were elsewhere.
    const isAlibi = (l: LogLine) => calls.some((c) => c.from !== l.from && Math.abs(c.time - l.time) < ALIBI);
    const worth = (l: LogLine) => (calls.some((c) => c.text === l.text) ? 20 : 0) + (isAlibi(l) ? 15 : 0) + (l.heard ? 10 : 0) + Math.min(l.weight, 3) + 0.4 * Math.random();
    const best = from
      .filter((l) => !l.call)
      .map((line) => ({ line, worth: worth(line) }))
      .sort((a, b) => b.worth - a.worth)
      .map(({ line }) => line);
    const kinds = new Set<EntryKind | undefined>();
    const first = best.filter((l) => !kinds.has(l.kind) && kinds.add(l.kind));
    const notes = [...first, ...best.filter((l) => !first.includes(l))].slice(0, maxNotes);

    // Until they've heard their own heart, one of theirs comes first, so that they know when there's none.
    const opener = this.lines.find((l) => !l.call);
    const neverHeard = !this.lines.some((l) => l.heard && !l.call);
    if (neverHeard && opener && calls[0] && opener.time < calls[0].time && !notes.some((n) => n.time < calls[0].time)) notes.splice(-1, 1, opener);
    return [...calls, ...notes].sort((a, b) => a.time - b.time);
  }
}
