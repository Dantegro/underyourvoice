import { Observable } from "./babylon";
import { recall, remember } from "./storage";

export type Control = "forward" | "back" | "left" | "right" | "run" | "use" | "throw" | "flashlight" | "breath" | "radio" | "power" | "file" | "up" | "down";

/** What each does, as the menu has it, and its key. Those without a name can't be changed. */
const CONTROLS: Record<Control, { name?: string; key: string }> = {
  forward: { name: "Walk forward", key: "KeyW" },
  back: { name: "Walk back", key: "KeyS" },
  left: { name: "Step left", key: "KeyA" },
  right: { name: "Step right", key: "KeyD" },
  run: { name: "Run", key: "ShiftLeft" },
  use: { name: "Use, pick up or put down. Hold it on a door to ease it open", key: "KeyE" },
  throw: { key: "" },
  flashlight: { name: "Flashlight", key: "KeyF" },
  radio: { name: "Walkie-talkie. While your log plays, say a line isn't right", key: "KeyT" },
  power: { name: "Radio on or off", key: "KeyR" },
  breath: { name: "Hidden, hold your breath", key: "Space" },
  file: { name: "Your case file", key: "Tab" },
  up: { key: "ArrowUp" },
  down: { key: "ArrowDown" },
};
const ALL = Object.keys(CONTROLS) as Control[];
const STORED = "keys";

/** Buttons of a standard controller, and what they're called. */
const PAD: Partial<Record<number, Control>> = { 0: "use", 1: "breath", 2: "radio", 3: "flashlight", 4: "power", 5: "throw", 7: "run", 8: "file", 10: "run", 12: "up", 13: "down" };
const PAD_NAMES: Partial<Record<Control, string>> = { use: "A", breath: "B", radio: "X", flashlight: "Y", power: "LB", throw: "RB", run: "RT", file: "View", up: "D-pad up", down: "D-pad down" };
const START = 9;
/** Sticks rest a little off the middle. */
const DEAD = 0.16;

export interface Press {
  control: Control | "choose";
  down: boolean;
  /** Which, from 0, for "choose". */
  index: number;
}

/** A key or a button on a controller, as what it's for. Nothing else in the game knows which keys there are. */
export class Controls {
  readonly onPress = new Observable<Press>();
  /** Start, on a controller. */
  onPause = () => {};
  /** On a controller, with the menu up. */
  onMenu = (_: "up" | "down" | "press" | "back") => {};
  /** The last thing touched was a controller. */
  isPad = false;
  /** In play, rather than in the menu. */
  isPlaying = false;
  /** Where the right stick is pushed, -1 to 1 each way. */
  readonly look = { x: 0, y: 0 };
  private keys: Record<Control, string>;
  private readonly held = new Set<Control>();
  private readonly padHeld = new Set<number>();
  private hasPad = false;
  private stick = { x: 0, z: 0 };
  /** Given the next key that's pressed, or null if they'd rather not. */
  private rebinding: ((code: string | null) => void) | null = null;

  constructor() {
    const kept = recall<Partial<Record<Control, string>>>(STORED, {});
    this.keys = Object.fromEntries(ALL.map((c) => [c, kept[c] ?? CONTROLS[c].key])) as Record<Control, string>;
    window.addEventListener("keydown", (e) => this.key(e, true), true);
    window.addEventListener("keyup", (e) => this.key(e, false), true);
    window.addEventListener("blur", () => this.release());
    window.addEventListener("mousemove", (e) => {
      if (e.movementX || e.movementY) this.isPad = false;
    });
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
    if (this.isPad) return PAD_NAMES[control] ?? "";
    return control === "throw" ? "Click" : this.keyLabel(control);
  }

  /** The same, whatever they're playing with. */
  keyLabel(control: Control) {
    return printed(this.keys[control]);
  }

  /** Where they're trying to go, as a share of their full pace: x to the right, z ahead. */
  get going() {
    const is = (control: Control) => (this.held.has(control) ? 1 : 0);
    const x = is("right") - is("left") + this.stick.x;
    const z = is("forward") - is("back") + this.stick.z;
    const size = Math.hypot(x, z);
    return size > 1 ? { x: x / size, z: z / size } : { x, z };
  }

  /** Lets go of everything. */
  release() {
    for (const control of [...this.held]) this.press(control, false);
    this.held.clear();
    this.stick = { x: 0, z: 0 };
    this.look.x = this.look.y = 0;
  }

  /** Waits for a key. If something else had it, they change places. */
  rebind(control: Control, done: () => void) {
    this.rebinding = (code) => {
      this.rebinding = null;
      if (code !== null) {
        const other = ALL.find((c) => this.keys[c] === code);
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
    this.isPad = false;
    if (this.rebinding) {
      e.preventDefault();
      e.stopPropagation();
      if (!down || e.repeat) return;
      const isTaken = /^((Digit|Numpad)[1-9]$|Arrow)/.test(e.code);
      if (!isTaken) this.rebinding(e.code === "Escape" ? null : e.code);
      return;
    }
    const control = ALL.find((c) => this.keys[c] === e.code);
    // Held down, too: the browser has its own use for Tab, and for others they may have chosen.
    if (control && this.isPlaying && !e.ctrlKey && !e.metaKey) e.preventDefault();
    if (e.repeat) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (digit) {
      if (down) this.onPress.notifyObservers({ control: "choose", down, index: Number(digit[1]) - 1 });
      return;
    }
    if (control) this.press(control, down);
  }

  private press(control: Control, down: boolean) {
    if (down) this.held.add(control);
    else if (!this.held.delete(control)) return;
    this.onPress.notifyObservers({ control, down, index: 0 });
  }

  /** Call every frame: browsers don't say when something on a controller changes. */
  update() {
    const pad = findPad();
    if (!pad) {
      // Unplugged, whatever was held on it isn't any more.
      if (this.hasPad) this.release();
      this.hasPad = false;
      this.padHeld.clear();
      return;
    }
    this.hasPad = true;
    const past = (v: number) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));
    const [x, y, lookX, lookY] = pad.axes.map(past);
    if (x || y || lookX || lookY) this.isPad = true;
    this.stick = this.isPlaying ? { x, z: -y } : { x: 0, z: 0 };
    this.look.x = lookX;
    this.look.y = lookY;
    pad.buttons.forEach(({ pressed }, i) => {
      if (pressed === this.padHeld.has(i)) return;
      this.isPad = true;
      if (pressed) this.padHeld.add(i);
      else this.padHeld.delete(i);
      if (i === START && pressed) return this.onPause();
      const control = PAD[i];
      if (!this.isPlaying) {
        if (pressed && (control === "up" || control === "down")) this.onMenu(control);
        else if (pressed && control === "use") this.onMenu("press");
        else if (pressed && control === "breath") this.onMenu("back");
      } else if (control) this.press(control, pressed);
    });
  }
}

/** Inside somebody else's page it may not be allowed. */
function findPad() {
  try {
    return navigator.getGamepads?.().find((p) => p?.connected && p.mapping === "standard");
  } catch {
    return undefined;
  }
}

/** As on a keyboard. */
function printed(code: string) {
  const plain = code.replace(/^(Key|Digit)/, "");
  return { ShiftLeft: "Shift", ShiftRight: "Right Shift", ControlLeft: "Ctrl", ControlRight: "Right Ctrl", AltLeft: "Alt", CapsLock: "Caps", Backquote: "`" }[plain] ?? plain.replace(/([a-z])([A-Z])/g, "$1 $2");
}

export const controls = new Controls();
