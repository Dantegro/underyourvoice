import type { GameAudio } from "./audio";
import { unitOf } from "./channel";
import { controls, type Control } from "./controls";
import { ENDINGS, record, type Ending } from "./endings";
import type { Statement } from "./statement";
import { desktop } from "./desktop";
import { forget, read, recall, write } from "./storage";
import { HEARD_IMITATION, imitationOf, SECOND_THUMP, sentence, type Imitation } from "./tape";
import { forgetWordings, the } from "./vary";
import { isRoadside, PLACE, site } from "./site";
import { chosenPlace, CHOSEN, unlocked, BEATEN, weeklyCase, type Site } from "./caseNumber";
import { together } from "./together";

/** What's kept of their visits. Settings and keys stay. */
const KEPT = ["statement", "visit", "cases", BEATEN, CHOSEN, "hinted", "hintedVisits", "taught", "micChecked", "shown", "dispatchMet", "dispatchSelf", "dispatchWarnedOff", "searchTaught", "searched", "vigilNear", "wonder", HEARD_IMITATION];
/**
 * What they've found out for themselves and will need again, in their own words: Past calls says it so that forgetting
 * plainly takes it too. Only what they were told or caught, never what's still to find (play.md, "What you know").
 */
const KNOWN: [has: () => boolean, text: string][] = [
  [() => recall<string[]>("taught", []).length > 0, "It calls dispatch in my voice, and that goes down as me. Under my own lines there's my heart."],
  [() => recall<string[]>(HEARD_IMITATION, []).length > 0, "It's started putting a heart under its own. Never quite right."],
  [() => recall<{ level: number }>("searchTaught", { level: 0 }).level > 0, isRoadside ? "When the place goes quiet, it's looking. Light out, and keep still." : "When the house goes quiet, it's looking. Light out, and keep still."],
  [() => recall<string[]>("dispatchWarnedOff", []).length > 0, "With my radio off, it answers for me."],
];
/** What each place is called where it's asked for. */
const PLACE_NAMES: Record<Site, string> = { house: "The house", motel: "The motel", station: "The garage" };
/** The opening has been seen since the browser was opened. */
const OPENED = "opened";
/** How well the ghost does the player's heart in the title, for each line left standing. */
const KNOWN_FROM_EACH = 0.15;
const RESTING_BPM = 58;
const TITLE_STRENGTH = 0.75;
const VOLUME = 0.55;
/** Seconds the trace shows, and how long a beat takes to fade from everything else. */
const SPAN = 4.2;
const FADES = 0.22;
/** Seconds between the first choice saying something else, and how long it does. */
const SLIPS = { min: 9, max: 22, for: 0.16 };

interface Hooks {
  statement: Statement;
  audio: GameAudio;
  /** The player's heart, for the pause screen. */
  pulse(): { bpm: number; strength: number };
  timeOfNight(): string;
  /** One thump of the title's heart. */
  onThump(strength: number): void;
  play(): void;
  leave(): void;
  /** A visit left in the middle that going in takes up again (`kept.ts`): what the title says of it. None once playing together. */
  left(): string[] | null;
  /** Let that visit go, for another case. */
  letGo(): void;
  /** What quitting now does to the visit: kept, or not and why (`Keeping.quitWords`). */
  quitWords(): string;
}

const byId = (id: string) => document.getElementById(id)!;

/** The title and pause screens. Under the title runs a heart, and once lines have been left standing it isn't a real one. */
export class Menu {
  /** Before the first time they go in. */
  isTitle = true;
  isReady = false;
  private root = byId("menu");
  private front = this.root.querySelector<HTMLElement>(".front")!;
  private go = byId("go") as HTMLButtonElement;
  private trace = byId("trace") as HTMLCanvasElement;
  private below = byId("below");
  private thumps: { at: number; strength: number }[] = [];
  private nextBeat = 0;
  private beats = 0;
  private glow = 0;
  private drawnAt = 0;
  private nextSlip = 0;
  /** A frame of it is asked for: showing it again while it's up mustn't start a second loop. */
  private isDrawing = false;
  private readonly imitation: Imitation | null;

  constructor(private hooks: Hooks) {
    const { statement } = hooks;
    const { length: standing } = statement.standing;
    this.imitation = standing > 0 ? imitationOf(Math.min(0.95, KNOWN_FROM_EACH * standing)) : null;
    byId("file").replaceChildren(...this.file().map((text) => Object.assign(document.createElement("span"), { textContent: text })));

    this.listKeys();
    this.listRecord();
    this.listPlaces();
    if (isRoadside) for (const word of this.root.querySelectorAll(".leave-word")) word.textContent = `Leave the ${PLACE}`;
    this.forgetting(byId("forget") as HTMLButtonElement);
    // Another case from the title, with a visit left in the middle, took its place without a word, and the one left was gone
    // when they came back for it. Asked first, as "Take another call" is.
    this.root.addEventListener(
      "click",
      (e) => {
        const link = (e.target as HTMLElement).closest?.<HTMLAnchorElement>("a[href*='case=']");
        if (link && !this.mayLeaveTheCall()) e.preventDefault();
      },
      true,
    );
    byId("reset-keys").addEventListener("click", () => {
      controls.reset();
      this.listKeys();
    });
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-open]")) button.addEventListener("click", () => this.open(button.dataset.open!));
    this.go.addEventListener("click", () => hooks.play());
    byId("leave").addEventListener("click", () => hooks.leave());
    // A tab is closed, so only the desktop app has a way out. On the title it's straight away, in a visit it's asked.
    if (desktop) {
      byId("quit").addEventListener("click", () => (this.isTitle ? desktop!.quit() : this.open("quit")));
      byId("quit-now").addEventListener("click", () => desktop!.quit());
    } else byId("quit").remove();
    window.addEventListener("keydown", (e) => this.key(e));
    for (const range of this.root.querySelectorAll<HTMLInputElement>("input[type=range]")) {
      const show = () => (range.parentElement!.querySelector("output")!.textContent = `${Math.round(Number(range.value) * 100)}%`);
      range.addEventListener("input", show);
      // Once the remembered value has been put in.
      queueMicrotask(show);
    }

    if (read(OPENED, "sessionStorage")) this.root.classList.add("opened", "quick");
    // Browsers keep sound back until something is pressed.
    const hear = (e: Event) => {
      if (!this.isTitle) return;
      void hooks.audio.resume();
      if (!this.isReady || this.root.classList.contains("opened")) return;
      e.preventDefault();
      write(OPENED, "true", "sessionStorage");
      this.root.classList.add("opened");
      this.begin(2.2);
    };
    window.addEventListener("pointerdown", hear);
    window.addEventListener("keydown", hear);
    // Or Enter would press what's still behind the opening.
    this.front.inert = true;
    this.show();
  }

  /** Everything is loaded, so that the house can be shown. */
  ready() {
    this.isReady = true;
    this.root.classList.add("ready");
    byId("cue").textContent = "Press anything";
    if (this.root.classList.contains("opened")) this.begin(0.6);
  }

  get isShowing() {
    return !this.root.hidden;
  }

  /** They've pressed something, so there may be sound. */
  get hasOpened() {
    return this.root.classList.contains("opened");
  }

  show() {
    this.root.hidden = false;
    this.root.classList.toggle("title", this.isTitle);
    this.open("");
    byId("heading").textContent = this.isTitle ? "" : `Paused, ${this.hooks.timeOfNight()}`;
    this.go.textContent = this.isTitle ? this.goWord : "Go on";
    if (!this.isTitle) {
      this.thumps = [];
      this.beginHeart(0.3);
    }
    if (this.isDrawing) return;
    this.isDrawing = true;
    requestAnimationFrame(() => this.draw());
  }

  hide() {
    controls.stopRebinding();
    this.isTitle = false;
    this.root.hidden = true;
  }

  /** On the title. With a visit left in the middle (`kept.ts`), it's that visit they go back into. */
  private get goWord() {
    return this.hooks.left() ? "Go back in" : "Go in";
  }

  private file() {
    const { standing, isClean } = this.hooks.statement;
    const left = this.hooks.left();
    if (left) return left;
    // A guest has 12's statement for the visit (`CARRIED`): it isn't theirs to have signed.
    if (together.role === "guest") return [`${unitOf(together.seat)}. Assisting Unit 12.`];
    if (standing.length === 0) return [isClean ? "Unit 12. Last statement signed and filed." : "Unit 12. No statement on file."];
    // A line of it, as signed. Never how many aren't theirs, or that any isn't: they'd have to remember saying it.
    const { at, from, text } = standing[Math.floor(Math.random() * standing.length)];
    return ["Unit 12. From your last statement, signed:", `${at}, from ${the(from)}. "${sentence(text)}"`];
  }

  /** One of the panels, or none. */
  private open(panel: string) {
    controls.stopRebinding();
    const last = this.root.dataset.panel;
    // What's printed on them may only be known by now. Quitting keeps the place only while the visit can be taken up again.
    if (panel === "controls") this.listKeys();
    if (panel === "quit") byId("quit-keeps").textContent = this.hooks.quitWords();
    this.root.dataset.panel = panel;
    for (const section of this.root.querySelectorAll<HTMLElement>(".panel")) section.hidden = section.id !== `panel-${panel}`;
    const focus = panel ? this.root.querySelector<HTMLElement>(`#panel-${panel} .back`) : last ? this.root.querySelector<HTMLElement>(`#choices [data-open="${last}"]`) : this.go;
    focus?.focus({ preventScroll: true });
  }

  /** To the next thing in the menu or the panel, or the one before. */
  private step(by: 1 | -1) {
    if (!this.hasOpened) return;
    const within = this.root.dataset.panel ? byId(`panel-${this.root.dataset.panel}`) : byId("choices");
    const all = [...within.querySelectorAll<HTMLElement>("button, input, select, a")].filter((b) => b.offsetParent);
    const at = all.indexOf(document.activeElement as HTMLElement);
    // On none of them, it's the first or the last.
    const next = at < 0 ? (by > 0 ? 0 : all.length - 1) : (at + by + all.length) % all.length;
    all[next]?.focus();
  }

  /** Each with its key, which can be pressed to change it. */
  private listKeys(waiting?: Control, focused?: Control) {
    byId("keys").replaceChildren(
      ...controls.list.flatMap((control) => {
        const key = document.createElement("button");
        key.textContent = control === waiting ? "Press a key" : controls.label(control);
        key.addEventListener("click", () => {
          controls.stopRebinding();
          this.listKeys(control);
          controls.rebind(
            control,
            () => this.listKeys(undefined, control),
            () => (byId("keys").querySelector(".waiting")!.textContent = "Not that one"),
          );
        });
        key.classList.toggle("waiting", control === waiting);
        if (control === waiting || control === focused) requestAnimationFrame(() => key.focus());
        const dt = document.createElement("dt");
        dt.append(key);
        return [dt, Object.assign(document.createElement("dd"), { textContent: controls.name(control) })];
      }),
    );
  }

  /**
   * Once a place has been laid to rest, it can be asked for (`chosenPlace`). Not for a visit left in the middle, which goes back
   * where it was, nor a guest, who goes where the host is.
   */
  private listPlaces() {
    const open = byId("place-open");
    const places = unlocked();
    open.hidden = places.length === 0 || this.hooks.left() !== null || together.role === "guest";
    if (open.hidden) return;
    const chosen = chosenPlace();
    open.textContent = `Where: ${chosen ? PLACE_NAMES[chosen].toLowerCase() : "wherever the call is"}`;
    const choices: [Site | null, string][] = [[null, "Wherever the call is"], ...places.map((p): [Site, string] => [p, PLACE_NAMES[p]])];
    byId("places").replaceChildren(
      ...choices.map(([place, text]) => {
        const button = Object.assign(document.createElement("button"), { textContent: text });
        button.classList.toggle("chosen", place === chosen);
        button.addEventListener("click", () => {
          if (place) write(CHOSEN, place);
          else forget(CHOSEN);
          // This visit is already built: only another place needs another one.
          if (!place || place === site) {
            this.listPlaces();
            this.open("");
            return;
          }
          const params = new URLSearchParams(location.search);
          params.delete("case");
          params.delete("site");
          location.replace(`${location.pathname}${params.size ? `?${params}` : ""}`);
        });
        return button;
      }),
    );
  }

  /** Asks once more before it's all gone. */
  private forgetting(button: HTMLButtonElement) {
    const { textContent: text } = button;
    button.addEventListener("blur", () => (button.textContent = text));
    button.addEventListener("click", () => {
      if (button.textContent === text) {
        button.textContent = "Press again: everything you signed and learned";
        return;
      }
      for (const key of KEPT) forget(key);
      forgetWordings();
      this.hooks.leave();
    });
  }

  /** Something went wrong that they should know of. */
  say(text: string) {
    byId("trouble").textContent = text;
  }

  /**
   * A case somebody gave them, from the first visit: "Copy the case" gives the number in the app, where there's no link to
   * follow, and somebody new was handed a case they had no way to take. This week's call from the third visit, as the first two
   * are to the house.
   */
  private takeACase(isWeekly: boolean) {
    const row = document.createElement("div");
    row.className = "row take";
    const week = weeklyCase();
    const weekly = isWeekly ? Object.assign(document.createElement("a"), { href: `?case=${week}`, textContent: `This week's call: case ${week}` }) : Object.assign(document.createElement("span"), { textContent: "A case you were given" });
    const number = Object.assign(document.createElement("input"), { type: "text", inputMode: "numeric", maxLength: 5, placeholder: "Case number", ariaLabel: "Case number" });
    const take = Object.assign(document.createElement("button"), { textContent: "Take it" });
    const go = () => {
      const asked = Number(number.value.trim());
      if (Number.isInteger(asked) && asked >= 10000 && asked <= 99999) this.mayLeaveTheCall() && location.assign(`${location.pathname}?case=${asked}`);
      else number.value = "";
    };
    take.addEventListener("click", go);
    number.addEventListener("keydown", (e) => e.key === "Enter" && go());
    row.append(weekly, number, take);
    return row;
  }

  /** With a visit left in the middle, whether they'll let it go for another case; it's let go if so. */
  private mayLeaveTheCall() {
    if (!this.hooks.left()) return true;
    if (!confirm("You're still on a call. Taking another case lets that one go.")) return false;
    this.hooks.letGo();
    return true;
  }

  /** Every visit that came to an end, the latest first. */
  private listRecord() {
    const visits = record().reverse();
    const list = byId("record");
    const known = KNOWN.filter(([has]) => has()).map(([, text]) => text);
    if (visits.length === 0 && known.length === 0) {
      list.replaceChildren(Object.assign(document.createElement("p"), { textContent: "Nothing on file yet." }), this.takeACase(false));
      return;
    }
    // Forgetting starts all of this over, so it's said here, where the button is.
    const learned = document.createElement("div");
    learned.className = "known";
    if (known.length > 0) {
      const title = document.createElement("h3");
      title.textContent = "What I know";
      learned.append(title, ...known.map((text) => Object.assign(document.createElement("p"), { textContent: text })));
    }
    const note = Object.assign(document.createElement("p"), { className: "note", textContent: "Forgetting starts you over: the record, what you've learned, and what dispatch knows of you." });
    learned.append(note);
    if (visits.length === 0) {
      list.replaceChildren(learned, this.takeACase(false));
      return;
    }
    // Which ways it can end they've had, best first, and only how many more there are: a reason to go back, never a list to tick.
    const had = (Object.keys(ENDINGS) as Ending[]).filter((e) => visits.some((v) => v.ending === e));
    const left = Object.keys(ENDINGS).length - had.length;
    const endings = document.createElement("p");
    endings.className = "endings";
    endings.textContent = `${had.map((e) => ENDINGS[e].stamp).join(". ")}.${left > 0 ? ` ${left === 1 ? "One other way" : `${left} other ways`} it could have gone.` : ""}`;
    list.replaceChildren(
      learned,
      endings,
      this.takeACase(visits.length >= 2),
      ...visits.map(({ number, ending, minutes, found, of, laid }) => {
        const row = document.createElement("a");
        row.href = `?case=${number}`;
        row.className = ending;
        const name = document.createElement("b");
        name.textContent = `${number}. ${ENDINGS[ending].stamp}`;
        const about = document.createElement("span");
        // What the county has on file of it, where they closed it: the one thing here that's about the place and not about them.
        about.textContent = laid ? `On file: ${laid}` : ENDINGS[ending].kept;
        const small = document.createElement("small");
        // Not how many calls were caught: what was theirs and what wasn't stays unsettled (play.md, "Nothing is stamped").
        small.textContent = `${minutes} min. Read: ${found} of ${of}.`;
        row.append(name, about, small);
        return row;
      }),
    );
  }

  private key(e: KeyboardEvent) {
    if (!this.isShowing) return;
    if (e.code === "Escape" && this.root.dataset.panel) this.open("");
    if (e.code !== "ArrowDown" && e.code !== "ArrowUp") return;
    // Arrows change sliders and lists when they're on one.
    if (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLSelectElement) return;
    this.step(e.code === "ArrowDown" ? 1 : -1);
    e.preventDefault();
  }

  /** The opening is over. */
  private begin(wait: number) {
    this.front.inert = false;
    this.go.focus({ preventScroll: true });
    this.beginHeart(wait);
  }

  private beginHeart(wait: number) {
    this.nextBeat = performance.now() / 1000 + wait;
    this.beats = 0;
  }

  private thump(at: number, strength: number) {
    this.thumps.push({ at, strength });
  }

  private beat(now: number) {
    const { bpm, strength } = this.isTitle ? { bpm: RESTING_BPM, strength: TITLE_STRENGTH } : this.hooks.pulse();
    const wrong = this.isTitle ? this.imitation : null;
    if (wrong) {
      for (const after of wrong.thumps(this.beats)) this.thump(now + after, strength);
      this.nextBeat = now + wrong.gap(this.beats++);
    } else {
      this.thump(now, strength);
      this.thump(now + SECOND_THUMP, 0.62 * strength);
      this.nextBeat = now + (60 / bpm) * (0.96 + 0.08 * Math.random());
    }
  }

  private draw() {
    if (!this.isShowing) {
      this.isDrawing = false;
      return;
    }
    requestAnimationFrame(() => this.draw());
    const now = performance.now() / 1000;
    const isBeating = this.isReady && (this.root.classList.contains("opened") || !this.isTitle);
    if (isBeating && now >= this.nextBeat && this.nextBeat > 0) this.beat(now);

    const fresh = this.thumps.filter((t) => t.at <= now && t.at > this.drawnAt);
    for (const { strength } of fresh) {
      this.glow = Math.max(this.glow, strength);
      if (!this.isTitle) continue;
      if (this.hooks.audio.ctx.state === "running") this.hooks.audio.tapeBeat(VOLUME * strength);
      this.hooks.onThump(strength);
    }
    this.thumps = this.thumps.filter((t) => t.at > now - SPAN);
    this.glow *= Math.exp(-Math.min(0.1, now - this.drawnAt) / FADES);
    this.drawnAt = now;
    this.below.style.setProperty("--beat", this.glow.toFixed(3));
    this.drawTrace(now);
    this.slip(now);
  }

  /** The tape runs from right to left, and the newest of it is at the right. */
  private drawTrace(now: number) {
    const { trace } = this;
    const ratio = window.devicePixelRatio;
    const [width, height] = [Math.round(trace.clientWidth * ratio), Math.round(trace.clientHeight * ratio)];
    if (width === 0) return;
    if (trace.width !== width || trace.height !== height) [trace.width, trace.height] = [width, height];
    const c = trace.getContext("2d")!;
    c.clearRect(0, 0, width, height);
    c.lineWidth = 1.4 * ratio;
    c.lineJoin = "round";
    const bell = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));
    c.beginPath();
    for (let x = 0; x <= width; x += ratio) {
      const time = now - SPAN * (1 - x / width);
      let y = 0.018 * Math.sin(time * 61) * Math.sin(time * 23.7 + 2);
      for (const { at, strength } of this.thumps) {
        const since = time - at;
        if (since > -0.1 && since < 0.3) y += strength * (0.82 * bell(since, 0.02, 0.013) - 0.5 * bell(since, 0.055, 0.016) + 0.14 * bell(since, 0.12, 0.03));
      }
      const down = height * (0.58 - 0.5 * y);
      if (x === 0) c.moveTo(x, down);
      else c.lineTo(x, down);
    }
    const ink = c.createLinearGradient(0, 0, width, 0);
    ink.addColorStop(0, "rgba(190,170,130,0)");
    ink.addColorStop(0.5, "rgba(190,170,130,0.4)");
    ink.addColorStop(1, "rgba(232,214,176,0.95)");
    c.strokeStyle = ink;
    c.stroke();
  }

  /** With something left standing, the house now and then says it its own way. */
  private slip(now: number) {
    if (!this.isTitle || !this.imitation || now < this.nextSlip) return;
    const isFirst = this.nextSlip === 0;
    this.nextSlip = now + SLIPS.min + Math.random() * (SLIPS.max - SLIPS.min);
    if (isFirst || this.go.matches(":hover")) return;
    this.go.textContent = "Come in";
    this.below.classList.add("slip");
    setTimeout(() => {
      this.below.classList.remove("slip");
      if (this.isTitle) this.go.textContent = this.goWord;
    }, SLIPS.for * 1000);
  }
}
