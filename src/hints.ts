import { controls, type Control } from "./controls";
import { recall, remember } from "./storage";
import type { World } from "./world";

const STORED = "hinted";
const SHOWS_FOR = 7;
const GAP = 9;

interface Hint {
  control: Control;
  /** Remembered by this instead of the key, for a second hint on a key they already know. */
  id?: string;
  text: string;
  /** It would be of use now. */
  when(world: World): boolean;
}

/** Each once ever, and not if they've found it out for themselves. */
const HINTS: Hint[] = [
  { control: "flashlight", text: "Flashlight", when: ({ player, clock }) => player.enteredAt !== null && clock.time - player.enteredAt > 4 },
  { control: "radio", text: "Walkie-talkie. Dispatch is listening", when: ({ player, clock, notebook }) => player.enteredAt !== null && clock.time - player.enteredAt > 14 && notebook.entries.length > 0 },
  { control: "use", text: "Drawers and cupboards open. Some have something left in them", when: ({ player, clock }) => player.enteredAt !== null && clock.time - player.enteredAt > 30 },
  { control: "crouch", text: "Crouch. Slower, and quieter", when: ({ player, clock }) => player.enteredAt !== null && clock.time - player.enteredAt > 60 },
  { control: "file", text: "Your case file", when: ({ finds }) => finds.found.length > 0 && !finds.isReading },
  { control: "tool", text: "Use what you're holding", when: ({ player }) => Boolean(player.holding?.useLabel()) },
  { control: "speak", text: "Call out. Somebody may answer", when: ({ player, clock }) => player.enteredAt !== null && clock.time - player.enteredAt > 45 },
  { control: "radio", id: "let go", text: "Ask dispatch, here, for what lets it go", when: ({ reading }) => reading.isOffered },
  { control: "breath", text: "Hold your breath. It listens for it", when: ({ player }) => player.hiding !== null && player.hiding.age > 1.5 },
];

/** A player's first visits: what there is to press, when it first matters. */
export class Hints {
  private readonly told = new Set(recall<string[]>(STORED, []));
  private shownUntil = 0;
  private next = 0;

  constructor(
    private world: World,
    private element: HTMLElement,
  ) {
    controls.onPress.add(({ control, down }) => down && world.player.isActive && control !== "choose" && control !== "use" && this.didSomething(control) && this.know(control));
  }

  /** A press that did nothing, out of habit, isn't finding it out. */
  private didSomething(control: string) {
    const { player } = this.world;
    if (control === "breath") return player.hiding !== null;
    if (control === "tool") return Boolean(player.holding?.useLabel());
    return true;
  }

  private know(control: string) {
    if (this.told.has(control)) return;
    this.told.add(control);
    remember(STORED, [...this.told]);
  }

  update() {
    const { clock, finds, walkie, lost, reading } = this.world;
    if (clock.time > this.shownUntil) this.element.classList.remove("show");
    if (clock.time < this.next || walkie.isSignedOff || lost.isOn || reading.isOn || reading.isDone || finds.isReading) return;
    const hint = HINTS.find((h) => !this.told.has(h.id ?? h.control) && h.when(this.world));
    if (!hint) return;
    this.know(hint.id ?? hint.control);
    this.element.textContent = `[${controls.label(hint.control)}]  ${hint.text}`;
    this.element.classList.add("show");
    this.shownUntil = clock.time + SHOWS_FOR;
    this.next = this.shownUntil + GAP;
  }
}
