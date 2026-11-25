import { Vector3 } from "./babylon";
import { Flicker } from "./clock";
import type { Figure } from "./figure";
import { CROOKED, FROM_GROUND } from "./figure";
import type { Ghost } from "./ghost";
import type { Lens } from "./lens";
import { drawCarried, Item } from "./props";
import { vary } from "./vary";
import type { World } from "./world";

/** On the chest in the hallway, with the rest of what the 12 before left. */
const AT = new Vector3(0.71, 0.905, 4.47);
const SHOTS = 8;
/** Of those, how many it takes itself. */
const GHOST_SHOTS = 2;
/** How bright the flash is, as light from everywhere, and how fast it goes, per second. */
const FLASH = 0.8;
const FLASH_FADES = 16;
const GHOST_FLASH = 0.3;
/** Seconds before it can be used again: the print's still coming out. */
const WINDS_ON = 2.4;
/** Seconds a print takes to come up, and that it's held up for. */
const DEVELOPS = 8;
const HELD_FOR = 13;
/** How loud it is to the house. */
const HEARD = 0.28;
/** Within this, something looking for them is dazzled, and how nearly it has to be what they're pointing at. */
const DAZZLES = 6;
const DAZZLE_FACING = 0.8;
/** How often it's there in the picture, when there was nothing to see, by stage, and how near and far it can be. */
const CAUGHT = [0.22, 0.5, 0.7, 0.85];
const CAUGHT_FROM = 1.6;
const CAUGHT_TO = 9;
const CAUGHT_FIRM = 0.3;
/** Seconds before a picture may have somebody in it, or somebody nearer, and between one such and the next. */
const CHANGES_AFTER = 70;
const CHANGES_AGAIN = [45, 120];
const NEAREST = 3;
/** What's printed, and how much of the height of the view. */
export const PRINT = { width: 460, height: 400 };
const TAKES_IN = 0.9;
const BORDER = 20;
const FOOT = 64;

/** One print. */
export interface Print {
  canvas: HTMLCanvasElement;
  /** Only the picture. */
  picture: HTMLCanvasElement;
  caption: string;
  /** The ghost's in it, as it was. */
  hasFigure: boolean;
  /** They never took it. */
  isTheirs: boolean;
  /** How near whoever has got into it since has come. */
  nearer: number;
  takenAt: number;
}

/** An instant camera. */
class Instant extends Item {
  constructor(
    world: World,
    private shots: Snapshots,
  ) {
    const mesh = drawCarried(world, "camera", "shiny", (k, f) => {
      k.box(f, [-0.07, -0.05, -0.045], [0.07, 0.05, 0.03], "#34322e");
      k.box(f, [-0.07, 0.018, -0.02], [0.07, 0.066, 0.032], "#b3aa92");
      k.rod(f, [0.005, -0.004, 0.03], [0.005, -0.004, 0.062], 0.066, "#1b1a18", 0.056, 22);
      k.rod(f, [0.005, -0.004, 0.06], [0.005, -0.004, 0.064], 0.036, "#3c4a55", 0.036, 18);
      k.box(f, [-0.064, 0.026, 0.03], [-0.022, 0.058, 0.036], "#d6d2c4");
      k.box(f, [0.036, 0.034, 0.03], [0.06, 0.054, 0.036], "#15171a");
      k.box(f, [-0.056, -0.052, 0.018], [0.056, -0.042, 0.04], "#0c0b0a");
      k.ball(f, [0.054, -0.012, 0.034], 0.018, "#7a231a");
      for (let i = 0; i < 4; i++) k.box(f, [-0.07, 0.008 - i * 0.006, 0.0285], [0.07, 0.011 - i * 0.006, 0.0315], ["#7a231a", "#8a5a22", "#7f7a3a", "#34505a"][i]);
    });
    super(world, mesh, AT);
  }

  override get isHeldAside() {
    return true;
  }

  override pickUp() {
    super.pickUp();
    this.shots.lookOver();
  }

  override useLabel() {
    const { left } = this.shots;
    return left > 0 ? `Take a picture (${left} left)` : "No film left";
  }

  override use() {
    this.shots.take();
  }
}

/** Pictures of how things were. To begin with. */
export class Snapshots {
  left = SHOTS;
  readonly prints: Print[] = [];
  readonly camera: Instant;
  lens!: Lens;
  private ready = 0;
  /** How bright the flash is this moment. */
  private flash = 0;
  /** The next picture drawn is kept. */
  private keeps: { isTheirs: boolean; withGhost: boolean; caption: string } | null = null;
  /** Taken by nobody, and not yet looked at. */
  private waiting: Print[] = [];
  private ghostShots = 0;
  private nextChange = 0;
  private shownUntil = 0;
  private shown: Print | null = null;
  private readonly held: HTMLElement;
  private readonly glare: HTMLElement;

  constructor(
    private world: World,
    private ghost: Ghost,
    private figure: Figure,
    element: HTMLElement,
    glare: HTMLElement,
  ) {
    this.held = element;
    this.glare = glare;
    this.camera = new Instant(world, this);
    world.items.push(this.camera);
    world.player.knowOf(this.camera);
    world.scene.onAfterRenderObservable.add(() => this.keeps && this.keep(this.keeps));
  }

  /** What it adds to the light there is everywhere. */
  get light() {
    return this.flash;
  }

  take() {
    const { audio, clock, player } = this.world;
    if (this.left === 0 || clock.time < this.ready || this.keeps) return audio.deadClick(player.position);
    this.left--;
    this.ready = clock.time + WINDS_ON;
    audio.shutter(player.position);
    this.world.makeNoise(player.position, HEARD);
    this.fire(FLASH);
    const { room } = player;
    const isIndoors = this.world.isIndoors(player.position);
    const withGhost = this.isInFrame();
    if (withGhost) this.poseGhost();
    // Not in its own picture.
    this.camera.mesh.isVisible = false;
    this.keeps = { isTheirs: false, withGhost, caption: `${clock.timeOfNight()}, ${isIndoors ? room.name : "outside"}` };
    this.ghost.dazzle(DAZZLES, DAZZLE_FACING);
    this.world.child?.flashed();
  }

  /** Nothing can be seen while it goes off, or they'd see more than they should. */
  private fire(flash: number) {
    this.flash = flash;
    const { style } = this.glare;
    const color = Flicker.isGentle ? "#000" : "#fff9ea";
    style.transition = "none";
    style.background = color;
    style.opacity = "1";
    void this.glare.offsetWidth;
    style.transition = "opacity 0.75s 0.09s ease-out";
    style.opacity = "0";
  }

  /** The ghost's where they're pointing it, with nothing to see of it, and the film has it. */
  private isInFrame() {
    const { ghost } = this;
    const { hold, player, visibility } = this.world;
    if (visibility === 0 || ghost.isAtRest || ghost.isShowing || ghost.shade.isShowing || !this.world.isIndoors(player.position)) return false;
    const distance = ghost.playerDistance;
    if (distance < CAUGHT_FROM || distance > CAUGHT_TO || Math.random() > CAUGHT[hold.stage]) return false;
    const { width, height } = printed(this.canvas);
    const within = this.lens.within(width / this.canvas.width, height / this.canvas.height);
    return player.canSee(ghost.head, within) && player.canSee(ghost.position.add(new Vector3(0, 1, 0)), within);
  }

  private get canvas() {
    return this.world.scene.getEngine().getRenderingCanvas()!;
  }

  /** For as long as the film's open. */
  private poseGhost() {
    const { figure, ghost } = this;
    figure.root.position.set(ghost.position.x, 0, ghost.position.z);
    figure.face(this.world.player.position.subtract(ghost.position));
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED);
    figure.stature = 0.97 + Math.random() * 0.12;
    figure.show({ murk: true, tail: FROM_GROUND, firm: CAUGHT_FIRM });
  }

  /** What was just drawn. */
  private keep({ isTheirs, withGhost: wasPosed, caption }: NonNullable<Snapshots["keeps"]>) {
    this.keeps = null;
    // Unless it has begun to show itself since, and the figure is for that.
    const withGhost = wasPosed && !this.ghost.hasFigure;
    if (withGhost) this.figure.hide();
    this.camera.mesh.isVisible = true;
    const from = this.canvas;
    const picture = document.createElement("canvas");
    [picture.width, picture.height] = [PRINT.width, PRINT.height];
    const c = picture.getContext("2d")!;
    const { width, height } = printed(from);
    c.filter = isTheirs ? "contrast(1.2) brightness(1.5) saturate(0.6) sepia(0.25)" : "contrast(1.12) brightness(1.12) saturate(0.75) sepia(0.2)";
    c.drawImage(from, (from.width - width) / 2, (from.height - height) / 2, width, height, 0, 0, PRINT.width, PRINT.height);
    c.filter = "none";
    fade(c);
    const { clock } = this.world;
    const print: Print = { canvas: document.createElement("canvas"), picture, caption, hasFigure: withGhost, isTheirs, nearer: 0, takenAt: clock.time };
    this.mount(print);
    if (isTheirs) return void this.waiting.push(print);
    this.prints.push(print);
    this.holdUp(print);
    if (!withGhost) return;
    clock.after(DEVELOPS * 0.8, () => {
      const { heart, hold, notebook, player } = this.world;
      const text = vary("note photo", ["There's somebody in the picture. There was nobody there", "I took a picture of nobody, and there they are", "Somebody's standing in the photograph. I was looking right at it"]);
      notebook.addOnceOver({ text, kind: "photo", room: player.room.name, weight: 3 }, { after: 0.5 });
      heart.frighten(0.55);
      hold.add("shown");
    });
  }

  /** In its white border, with when and where it was. */
  private mount({ canvas, picture, caption, isTheirs }: Print) {
    canvas.width = PRINT.width + 2 * BORDER;
    canvas.height = PRINT.height + BORDER + FOOT;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#cfc8b4";
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = "rgba(80,60,25,0.08)";
    for (let i = 0; i < 160; i++) c.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2 + Math.random() * 26, 1);
    c.drawImage(picture, BORDER, BORDER);
    c.fillStyle = "#22345a";
    c.font = "26px 'Segoe Print', 'Bradley Hand', cursive";
    c.textAlign = "center";
    // Nobody wrote anything on one they didn't take.
    if (!isTheirs) c.fillText(caption, canvas.width / 2, canvas.height - 22, canvas.width - 40);
  }

  /** It comes up slowly. */
  private holdUp(print: Print, develops = true) {
    const { clock } = this.world;
    this.shown = print;
    // A copy: the print itself may be in their case file.
    const copy = document.createElement("canvas");
    [copy.width, copy.height] = [print.canvas.width, print.canvas.height];
    copy.getContext("2d")!.drawImage(print.canvas, 0, 0);
    this.held.replaceChildren(copy);
    this.held.className = "";
    void this.held.offsetWidth;
    this.held.className = develops ? "show develops" : "show";
    this.shownUntil = clock.time + (develops ? HELD_FOR : HELD_FOR / 2);
  }

  /** One from their case file, or put away. */
  show(index: number | null) {
    const print = index === null ? null : this.prints[index];
    if (!print || print === this.shown) return this.putAway();
    this.holdUp(print, false);
    this.held.classList.add("large");
    this.shownUntil = Infinity;
  }

  putAway() {
    this.held.className = "";
    this.held.replaceChildren();
    this.shown = null;
    this.shownUntil = 0;
  }

  // ---- What it does with it ----

  /** It could take one itself. */
  get canBeTaken() {
    const { camera } = this;
    return this.left > 0 && this.ghostShots < GHOST_SHOTS && !this.keeps && camera.isResting && camera.room !== null;
  }

  /** With nobody near it. What's on it is what they were looking at, wherever that was. */
  takeByItself() {
    const { audio, player } = this.world;
    this.left--;
    this.ghostShots++;
    const at = this.camera.mesh.position;
    audio.shutter(at);
    this.keeps = { isTheirs: true, withGhost: false, caption: "" };
    if (player.room === this.camera.room || player.canSee(at)) this.flash = GHOST_FLASH;
    return at;
  }

  /** They've picked it up, and there's something on it. */
  lookOver() {
    const print = this.waiting.shift();
    if (!print) return;
    const { audio, clock, heart, hold, notebook, player } = this.world;
    audio.paper(player.position);
    this.prints.push(print);
    this.holdUp(print);
    clock.after(DEVELOPS * 0.8, () => {
      const text = vary("note photo theirs", ["There's a picture on it I didn't take. It's of what I was looking at", "Something took a picture with it. It's what I was seeing. It wasn't with me", "There's one on here I never took. It's from where my eyes were"]);
      notebook.addOnceOver({ text, kind: "photo", room: player.room.name, weight: 3 }, { after: 0.5 });
      heart.frighten(0.4);
      hold.add("noticed");
    });
  }

  update(dt: number) {
    const { clock, hold, player } = this.world;
    this.flash = this.flash < 0.01 ? 0 : this.flash * Math.exp(-dt * FLASH_FADES);
    if (this.shownUntil > 0 && (clock.time > this.shownUntil || player.isOut || player.hiding)) this.putAway();
    if (hold.stage < 2 || clock.time < this.nextChange) return;
    this.nextChange = clock.time + CHANGES_AGAIN[0] + Math.random() * (CHANGES_AGAIN[1] - CHANGES_AGAIN[0]);
    this.change();
  }

  /** Somebody has got into one, or is nearer than they were. Never while it's looked at, and never noted. */
  private change() {
    const { clock } = this.world;
    const options = this.prints.filter((p) => !p.hasFigure && !p.isTheirs && p.nearer < NEAREST && clock.time - p.takenAt > CHANGES_AFTER && p !== this.shown && !p.canvas.isConnected);
    const print = options[Math.floor(Math.random() * options.length)];
    if (!print) return;
    print.nearer++;
    const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    [c.canvas.width, c.canvas.height] = [PRINT.width, PRINT.height];
    c.drawImage(print.picture, 0, 0);
    drawSomebody(c, darkest(c), print.nearer);
    const { picture } = print;
    print.picture = c.canvas;
    this.mount(print);
    print.picture = picture;
  }
}

/** How much of the view is printed, from the middle of it. */
function printed(view: HTMLCanvasElement) {
  const height = view.height * TAKES_IN;
  return { width: Math.min(view.width, (height * PRINT.width) / PRINT.height), height };
}

/** As film leaves it: dark in the corners, and coarse. */
function fade(c: CanvasRenderingContext2D) {
  const { width: w, height: h } = PRINT;
  const edge = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.68);
  edge.addColorStop(0, "rgba(14,10,6,0)");
  edge.addColorStop(1, "rgba(14,10,6,0.6)");
  c.fillStyle = edge;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = Math.random() < 0.5 ? "rgba(0,0,0,0.12)" : "rgba(220,205,170,0.07)";
    c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  }
}

/** Where across it there's least light for somebody to be standing in, as a share of the way. */
function darkest(c: CanvasRenderingContext2D) {
  const columns = 9;
  const { width: w, height: h } = PRINT;
  let best = { at: 0.5, light: Infinity };
  for (let i = 1; i < columns - 1; i++) {
    const x = Math.floor((w * i) / columns);
    const { data } = c.getImageData(x, Math.floor(h * 0.3), Math.floor(w / columns), Math.floor(h * 0.4));
    let light = 0;
    for (let p = 0; p < data.length; p += 4) light += data[p] + data[p + 1] + data[p + 2];
    light /= data.length;
    if (light < best.light) best = { at: (i + 0.5) / columns, light };
  }
  return best.at;
}

/** A person's shape, out of focus, with its arms too long. Nearer each time, and toward the middle. */
function drawSomebody(c: CanvasRenderingContext2D, across: number, nearer: number) {
  const { width: w, height: h } = PRINT;
  const size = [0.36, 0.58, 0.98][nearer - 1] * h;
  const x = w * (across + (0.5 - across) * 0.25 * (nearer - 1));
  const floor = h * [0.74, 0.88, 1.22][nearer - 1];
  const y = (up: number) => floor - up * size;
  c.save();
  c.filter = `blur(${2 + nearer * 1.3}px)`;
  c.fillStyle = c.strokeStyle = "rgba(5,4,3,0.93)";
  c.beginPath();
  c.moveTo(x - 0.08 * size, y(0));
  c.bezierCurveTo(x - 0.12 * size, y(0.35), x - 0.1 * size, y(0.55), x - 0.145 * size, y(0.7));
  c.bezierCurveTo(x - 0.13 * size, y(0.78), x - 0.04 * size, y(0.79), x - 0.035 * size, y(0.83));
  c.lineTo(x + 0.035 * size, y(0.83));
  c.bezierCurveTo(x + 0.04 * size, y(0.79), x + 0.13 * size, y(0.76), x + 0.145 * size, y(0.67));
  c.bezierCurveTo(x + 0.1 * size, y(0.55), x + 0.12 * size, y(0.35), x + 0.08 * size, y(0));
  c.fill();
  c.lineWidth = 0.05 * size;
  c.lineCap = "round";
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(x + side * 0.13 * size, y(0.7));
    c.quadraticCurveTo(x + side * 0.19 * size, y(0.5), x + side * 0.165 * size, y(0.2));
    c.stroke();
  }
  c.beginPath();
  c.ellipse(x + 0.012 * size, y(0.91), 0.06 * size, 0.085 * size, 0.14, 0, Math.PI * 2);
  c.fill();
  c.filter = `blur(${0.4 + nearer * 0.35}px)`;
  c.fillStyle = "rgba(205,210,200,0.8)";
  for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(x + 0.012 * size + side * 0.023 * size, y(0.915 + side * 0.006), Math.max(0.9, 0.0075 * size * (side > 0 ? 1.25 : 1)), 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
