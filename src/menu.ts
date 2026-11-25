import type { GameAudio } from "./audio";
import { controls, type Control } from "./controls";
import { ENDINGS, record } from "./endings";
import type { Statement } from "./statement";
import { read, write } from "./storage";
import { imitationOf, SECOND_THUMP, type Imitation } from "./tape";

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
  private readonly imitation: Imitation | null;

  constructor(private hooks: Hooks) {
    const { statement } = hooks;
    const { length: standing } = statement.standing;
    this.imitation = standing > 0 ? imitationOf(Math.min(0.95, KNOWN_FROM_EACH * standing)) : null;
    byId("file").replaceChildren(...this.file().map((text) => Object.assign(document.createElement("span"), { textContent: text })));

    this.listKeys();
    this.listRecord();
    byId("reset-keys").addEventListener("click", () => {
      controls.reset();
      this.listKeys();
    });
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-open]")) button.addEventListener("click", () => this.open(button.dataset.open!));
    this.go.addEventListener("click", () => hooks.play());
    byId("leave").addEventListener("click", () => hooks.leave());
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
    this.go.textContent = this.isTitle ? "Go in" : "Go on";
    if (!this.isTitle) {
      this.thumps = [];
      this.beginHeart(0.3);
    }
    requestAnimationFrame(() => this.draw());
  }

  hide() {
    controls.stopRebinding();
    this.isTitle = false;
    this.root.hidden = true;
  }

  private file() {
    const { standing, isClean } = this.hooks.statement;
    if (standing.length === 0) return [isClean ? "Last statement: every line was yours." : "Unit 12. No statement on file."];
    const { at, from, text } = standing[Math.floor(Math.random() * standing.length)];
    const count = standing.length === 1 ? "1 line in your statement isn't yours." : `${standing.length} lines in your statement aren't yours.`;
    return [count, `${at}, from the ${from}. "${text}"`];
  }

  /** One of the panels, or none. */
  private open(panel: string) {
    controls.stopRebinding();
    const last = this.root.dataset.panel;
    this.root.dataset.panel = panel;
    for (const section of this.root.querySelectorAll<HTMLElement>(".panel")) section.hidden = section.id !== `panel-${panel}`;
    const focus = panel ? this.root.querySelector<HTMLElement>(`#panel-${panel} .back`) : last ? this.root.querySelector<HTMLElement>(`#choices [data-open="${last}"]`) : this.go;
    focus?.focus({ preventScroll: true });
  }

  /** On a controller: up and down between whatever there is, and left to the browser what that does. */
  press(press: "up" | "down" | "press" | "back") {
    if (!this.isShowing || !this.hasOpened) return;
    if (press === "back") return this.open("");
    if (press === "press") return (document.activeElement as HTMLElement | null)?.click();
    const within = this.root.dataset.panel ? byId(`panel-${this.root.dataset.panel}`) : byId("choices");
    const all = [...within.querySelectorAll<HTMLElement>("button, input, select, a")].filter((b) => b.offsetParent);
    const at = all.indexOf(document.activeElement as HTMLElement);
    all[(at + (press === "down" ? 1 : all.length - 1)) % all.length]?.focus();
  }

  /** Each with its key, which can be pressed to change it. */
  private listKeys(waiting?: Control) {
    byId("keys").replaceChildren(
      ...controls.list.flatMap((control) => {
        const key = document.createElement("button");
        key.textContent = control === waiting ? "Press a key" : controls.keyLabel(control);
        key.addEventListener("click", () => {
          controls.stopRebinding();
          this.listKeys(control);
          controls.rebind(control, () => this.listKeys());
        });
        const dt = document.createElement("dt");
        dt.append(key);
        return [dt, Object.assign(document.createElement("dd"), { textContent: controls.name(control) })];
      }),
    );
  }

  /** Every visit that came to an end, the latest first. */
  private listRecord() {
    const visits = record().reverse();
    const list = byId("record");
    if (visits.length === 0) {
      list.textContent = "Nothing on file yet.";
      return;
    }
    list.replaceChildren(
      ...visits.map(({ number, ending, minutes, calls, caught, found, of }) => {
        const row = document.createElement("a");
        row.href = `?case=${number}`;
        row.className = ending;
        const name = document.createElement("b");
        name.textContent = `${number}. ${ENDINGS[ending].stamp}`;
        const about = document.createElement("span");
        about.textContent = ENDINGS[ending].kept;
        const small = document.createElement("small");
        small.textContent = `${minutes} min. Calls taken out: ${caught} of ${calls}. Read: ${found} of ${of}.`;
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
    const choices = [...this.root.querySelectorAll<HTMLButtonElement>("#choices button")].filter((b) => b.offsetParent);
    const at = choices.indexOf(document.activeElement as HTMLButtonElement);
    choices[(at + (e.code === "ArrowDown" ? 1 : choices.length - 1)) % choices.length]?.focus();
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
    if (!this.isShowing) return;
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
    this.root.style.setProperty("--beat", this.glow.toFixed(3));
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
      if (this.isTitle) this.go.textContent = "Go in";
    }, SLIPS.for * 1000);
  }
}
