import { Observable } from "./babylon";
import { recall, remember } from "./storage";

export type Control = "forward" | "back" | "left" | "right" | "run" | "crouch" | "use" | "throw" | "flashlight" | "breath" | "radio" | "power" | "file" | "tool" | "speak";

/** What each does, as the menu has it, and its key. Those without a name can't be changed. */
const CONTROLS: Record<Control, { name?: string; key: string }> = {
  forward: { name: "Walk forward", key: "KeyW" },
  back: { name: "Walk back", key: "KeyS" },
  left: { name: "Step left", key: "KeyA" },
  right: { name: "Step right", key: "KeyD" },
  run: { name: "Run", key: "ShiftLeft" },
  crouch: { name: "Crouch or stand up", key: "KeyC" },
  use: { name: "Use, pick up or put down. Hold it on a door to ease it open", key: "KeyE" },
  throw: { name: "Throw what you're holding. A click always does", key: "" },
  tool: { name: "Use what you're holding", key: "KeyQ" },
  speak: { name: "Call out", key: "KeyV" },
  flashlight: { name: "Flashlight", key: "KeyF" },
  radio: { name: "Walkie-talkie. While your log plays, say a line isn't right", key: "KeyT" },
  power: { name: "Radio on or off", key: "KeyR" },
  breath: { name: "Breathe slow. Hidden, hold your breath", key: "Space" },
  file: { name: "Your case file", key: "Tab" },
};
const ALL = Object.keys(CONTROLS) as Control[];
const STORED = "keys";
/** Held for as long as the key is, rather than pressed once. */
const STEADY = new Set<Control>(["forward", "back", "left", "right", "run"]);

/** A browser has its own use for these with other keys, and closes the page with some. Arrows are kept from scrolling in play, like Tab. */
const TAKEN = /^((Digit|Numpad)[1-9]$|Control|Meta|Alt)/;

export interface Press {
  control: Control | "choose";
  down: boolean;
  /** Which, from 0, for "choose". */
  index: number;
}

/** A key, as what it's for. Nothing else in the game knows which keys there are. */
export class Controls {
  readonly onPress = new Observable<Press>();
  /** In play, rather than in the menu. */
  isPlaying = false;
  private keys: Record<Control, string>;
  private readonly held = new Set<Control>();
  /** Given the next key that's pressed, or null if they'd rather not. */
  private rebinding: ((code: string | null) => void) | null = null;
  private refused = () => {};
  /** What's printed on each key, where the browser knows. */
  private layout: ReadonlyMap<string, string> | null = null;
  /** What each key typed when pressed, for browsers that won't say what's printed on it (Firefox, Safari). */
  private typed = new Map<string, string>();

  constructor() {
    const kept = recall<Partial<Record<Control, string>>>(STORED, {});
    for (const control of ALL) {
      if (typeof kept[control] === "string") continue;
      // New since they chose theirs. If one they chose has its key, it gets what that one had.
      let { key } = CONTROLS[control];
      for (let other; (other = ALL.find((c) => kept[c] === key)); ) ({ key } = CONTROLS[other]);
      kept[control] = key;
    }
    this.keys = kept as Record<Control, string>;
    const { keyboard } = navigator as Navigator & { keyboard?: { getLayoutMap?(): Promise<ReadonlyMap<string, string>> } };
    keyboard?.getLayoutMap?.().then((map) => (this.layout = map), () => {});
    window.addEventListener("keydown", (e) => this.key(e, true), true);
    window.addEventListener("keyup", (e) => this.key(e, false), true);
    window.addEventListener("blur", () => this.release());
  }

  /** Those that can be changed. */
  get list() {
    return ALL.filter((c) => CONTROLS[c].name);
  }

  name(control: Control) {
    return CONTROLS[control].name ?? "";
  }

  /** What's printed on it. */
  label(control: Control) {
    // Throwing has no key until one's given it.
    return this.keys[control] ? printed(this.keys[control], this.layout ?? this.typed) : "Click";
  }

  /** Some control is on this key. */
  isTaken(code: string) {
    return ALL.some((c) => this.keys[c] === code);
  }

  isHeld(control: Control) {
    return this.held.has(control);
  }

  /** Where they're trying to go, as a share of their full pace: x to the right, z ahead. */
  get going() {
    const is = (control: Control) => (this.held.has(control) ? 1 : 0);
    const x = is("right") - is("left");
    const z = is("forward") - is("back");
    const size = Math.hypot(x, z);
    return size > 1 ? { x: x / size, z: z / size } : { x, z };
  }

  /** Lets go of everything. */
  release() {
    for (const control of [...this.held]) this.press(control, false);
  }

  /** Waits for a key. If something else had it, they change places. */
  rebind(control: Control, done: () => void, refused: () => void) {
    this.refused = refused;
    this.rebinding = (code) => {
      const other = code === null ? undefined : ALL.find((c) => this.keys[c] === code);
      // Throwing without a key has none to give in exchange.
      if (other && other !== control && !this.keys[control]) return this.refused();
      this.rebinding = null;
      if (code !== null) {
        if (other) this.keys[other] = this.keys[control];
        this.keys[control] = code;
        remember(STORED, this.keys);
      }
      done();
    };
  }

  /** They've gone on to something else. */
  stopRebinding() {
    this.rebinding?.(null);
  }

  reset() {
    this.keys = Object.fromEntries(ALL.map((c) => [c, CONTROLS[c].key])) as Record<Control, string>;
    remember(STORED, this.keys);
  }

  private key(e: KeyboardEvent, down: boolean) {
    // Some have none, such as what a browser fills in.
    if (!e.code) return;
    if (down && !this.layout && /^\S$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) this.typed.set(e.code, e.key);
    if (this.rebinding) {
      e.preventDefault();
      e.stopPropagation();
      if (!down || e.repeat) return;
      if (TAKEN.test(e.code)) this.refused();
      else this.rebinding(e.code === "Escape" ? null : e.code);
      return;
    }
    const control = ALL.find((c) => this.keys[c] === e.code);
    // Held down, too: the browser has its own use for Tab, and for others they may have chosen.
    if (control && this.isPlaying && !e.ctrlKey && !e.metaKey) e.preventDefault();
    // Still held after a pause or a switch away, which let go of everything: only the browser's repeats say so.
    if (e.repeat) {
      if (down && this.isPlaying && control && STEADY.has(control) && !this.held.has(control) && !e.ctrlKey && !e.metaKey) this.press(control, true);
      return;
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (digit) {
      // Not with Ctrl, which is the browser's: Ctrl+2 goes to the second tab.
      if (down && !e.ctrlKey && !e.metaKey && !e.altKey) this.onPress.notifyObservers({ control: "choose", down, index: Number(digit[1]) - 1 });
      return;
    }
    // With Ctrl it's the browser's, such as Ctrl+F to find: not the flashlight as well.
    if (control && down && (e.ctrlKey || e.metaKey)) return;
    if (control) this.press(control, down);
  }

  private press(control: Control, down: boolean) {
    if (down) this.held.add(control);
    else if (!this.held.delete(control)) return;
    this.onPress.notifyObservers({ control, down, index: 0 });
  }
}

/** As on a keyboard. */
function printed(code: string, layout: ReadonlyMap<string, string> | null) {
  const letter = layout?.get(code);
  if (letter && /^\S$/.test(letter)) return letter.toUpperCase();
  const plain = code.replace(/^(Key|Digit)/, "");
  return { ShiftLeft: "Shift", ShiftRight: "Right Shift", ControlLeft: "Ctrl", ControlRight: "Right Ctrl", AltLeft: "Alt", CapsLock: "Caps", Backquote: "`" }[plain] ?? plain.replace(/([a-z])([A-Z])/g, "$1 $2");
}

export const controls = new Controls();
