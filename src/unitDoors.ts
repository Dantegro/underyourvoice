import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3, type AbstractMesh } from "./babylon";
import { controls } from "./controls";
import type { Door } from "./door";
import { drawTexture } from "./drawn";
import { CROOKED, HEAD_HEIGHT, type Figure } from "./figure";
import type { Glimpse } from "./glimpse";
import type { Room } from "./house";
import { Kit } from "./kit";
import type { Peeping } from "./player";
import { shuffled, vary } from "./vary";
import type { Interactable, World } from "./world";

/** The peephole: how high in the door (from its middle), and how far behind the door their eye is. */
const HOLE = 0.47;
const EYE_BACK = 0.32;
/** Seconds to put an eye to it and to step back, how wide it sees, and how far the eye can roll in it. */
const LEANS_IN = 0.3;
const SEES = 1.95;
const ROLLS = 0.5;
const TIPS = 0.36;
/** The card on the handle: where it hangs from, in the door's own space, and its size. */
const CARD = { y: -0.085, z: 0.445, width: 0.09, height: 0.23, off: 0.046 };
/** How much likelier the ghost is to leave the handle alone with the card out, before it resents them, and less likely after. */
const LEFT_ALONE = 0.5;
const RESENTED = -0.3;

type Face = "quiet" | "maid";

/** The number plate on the corridor face, above the peephole, and its size. */
const PLATE = { y: 0.74, width: 0.085, height: 0.11 };
/** The chain on the unit's face: the height it's at, and where it's anchored along the door. */
const CHAIN = { y: 0.3, from: 0.24, to: 0.56 };

/** A brass number on dark wood, for each unit. */
function plateOf(world: World, number: string) {
  const { scene } = world;
  const mat = new StandardMaterial(`plate-${number}`, scene);
  mat.diffuseTexture = drawTexture(scene, `plate-${number}`, 96, 128, (c, w, h) => {
    c.fillStyle = "#2a1c12";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#5a4524";
    c.lineWidth = 4;
    c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = "#8f7440";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 84px Georgia, serif";
    c.fillText(number, w / 2, h / 2 + 4);
    for (let i = 0; i < 30; i++) {
      c.fillStyle = `rgba(10,8,5,${Math.random() * 0.3})`;
      c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 12, 1 + Math.random() * 2);
    }
  });
  mat.specularColor = Color3.Black();
  return mat;
}

/** The card's two faces: what it asks of whoever's in the corridor. */
function faces(world: World): Record<Face, StandardMaterial> {
  const { scene } = world;
  const face = (name: Face, ground: string, ink: string, lines: string[]) => {
    const mat = new StandardMaterial(`card-${name}`, scene);
    mat.diffuseTexture = drawTexture(scene, `card-${name}`, 128, 328, (c, w, h) => {
      c.fillStyle = ground;
      c.fillRect(0, 0, w, h);
      // The hole it hangs by, and the slit to it.
      c.fillStyle = "#0c0a08";
      c.beginPath();
      c.arc(w / 2, 62, 30, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = 3;
      c.strokeRect(9, 9, w - 18, h - 18);
      c.fillStyle = ink;
      c.textAlign = "center";
      c.font = `bold ${lines.length > 2 ? 21 : 27}px Georgia, serif`;
      lines.forEach((line, i) => c.fillText(line, w / 2, 165 + (i - (lines.length - 1) / 2) * (lines.length > 2 ? 30 : 36) + 30, w - 26));
      for (let i = 0; i < 60; i++) {
        c.fillStyle = `rgba(20,14,8,${Math.random() * 0.2})`;
        c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 30, 1 + Math.random() * 3);
      }
    });
    mat.specularColor = Color3.Black();
    return mat;
  };
  return {
    quiet: face("quiet", "#5e2620", "#d9cdb0", ["DO NOT", "DISTURB"]),
    maid: face("maid", "#2f4a3a", "#d9cdb0", ["MAID", "PLEASE", "MAKE UP", "THIS ROOM"]),
  };
}

/**
 * A motel unit's door from the corridor (notes/maps.md). It has what a house's door hasn't: a peephole, to look out along the
 * corridor without opening it, and a card on its handle. Out in the corridor with DO NOT DISTURB showing, the card asks
 * whatever goes by to leave the handle alone, and for a while it does. It can also be turned over by somebody else.
 */
export class UnitDoor {
  readonly unit: Room;
  readonly corridor: Room;
  /** Which of the door's faces is the unit's, along its own x. */
  private readonly inside: 1 | -1;
  /** Out of the unit, flat, toward the corridor. */
  readonly outward: Vector3;
  private readonly card: TransformNode;
  private readonly leaf: AbstractMesh[];
  private readonly hole: AbstractMesh;
  private readonly grab: AbstractMesh;
  /** The card's out on the corridor side, and which face shows. Inside it's always the quiet one. */
  private out = false;
  private face: Face = "quiet";
  /** Who last moved the card: whether what it says is their doing. */
  private theirs = false;
  /** The number on the corridor face: its own, and the one it may be swapped for, its partner's (`renumber`). */
  private readonly ownPlate: AbstractMesh;
  private readonly otherPlate: AbstractMesh;
  partner: UnitDoor | null = null;
  /** The chain, on and hooked to the frame, or off and hanging. */
  private readonly chainOn: TransformNode;
  private readonly chainOff: TransformNode;

  constructor(
    private world: World,
    readonly door: Door,
    materials: Record<Face, StandardMaterial>,
    plates: (name: string) => StandardMaterial,
  ) {
    const { scene, house } = world;
    const [a, b] = door.rooms;
    this.unit = a.name.startsWith("room ") ? a : b;
    this.corridor = this.unit === a ? b : a;
    const mid = (r: Room) => new Vector3((r.minX + r.maxX) / 2, 0, (r.minZ + r.maxZ) / 2);
    const across = mid(this.corridor).subtract(mid(this.unit));
    // Square to the wall the door's in.
    const normal = Vector3.TransformNormal(new Vector3(1, 0, 0), door.mesh.getWorldMatrix());
    this.inside = Vector3.Dot(normal, across) < 0 ? 1 : -1;
    this.outward = normal.scale(-this.inside).normalize();
    const lit = [...new Set(door.rooms)];

    // The lens, in a brass ring on both faces.
    const kit = new Kit(scene, house.finishes);
    for (const side of [1, -1]) {
      kit.rod("shiny", [side * 0.03, HOLE, 0], [side * 0.037, HOLE, 0], 0.03, "#6a5730", 0.026, 12);
      kit.rod("matte", [side * 0.037, HOLE, 0], [side * 0.0385, HOLE, 0], 0.014, "#050506", 0.014, 10);
    }
    for (const mesh of kit.build(lit)) mesh.parent = door.mesh;
    // Aimed at by a band of the door round it at eye height, from inside: the lens alone is too small to have to find. Lower
    // down, toward the handle, it opens.
    const hole = MeshBuilder.CreateBox("peephole", { width: 0.03, height: 0.5, depth: 0.6 }, scene);
    hole.parent = door.mesh;
    hole.position.set(this.inside * 0.052, HOLE + 0.08, 0);
    hole.visibility = 0;
    this.hole = hole;
    const look: Interactable = {
      mesh: hole,
      label: () => (this.canLook ? "Look through" : ""),
      interact: () => {
        const { player } = world;
        if (!this.canLook || player.peeping || player.hiding) return;
        // Held, it was drawn in the middle of what's seen through the hole, and could be thrown from the door's face.
        player.setAside();
        player.peeping = new Peep(world, this);
      },
    };
    world.player.knowOf(look);

    // The card, hung on the handle by its hole: a face each way, and the board between.
    this.card = new TransformNode("door-card", scene);
    this.card.parent = door.mesh;
    const board = new Kit(scene, house.finishes);
    board.box("matte", [-0.0015, -CARD.height / 2, -CARD.width / 2], [0.0015, CARD.height / 2, CARD.width / 2], "#1c1612");
    const parts: AbstractMesh[] = board.build(lit);
    for (const [name, way] of [["quiet", 1], ["maid", -1]] as const) {
      const plane = MeshBuilder.CreatePlane(`card-${name}`, { width: CARD.width, height: CARD.height }, scene);
      plane.material = materials[name];
      plane.position.x = way * 0.002;
      // A plane faces -z: turned to face along the door's x.
      plane.rotation.y = (-way * Math.PI) / 2;
      plane.isPickable = false;
      for (const room of lit) room.light.includedOnlyMeshes.push(plane);
      parts.push(plane);
    }
    const grab = MeshBuilder.CreateBox("card-grab", { width: 0.05, height: CARD.height, depth: CARD.width + 0.03 }, scene);
    grab.visibility = 0;
    this.grab = grab;
    parts.push(grab);
    for (const part of parts) part.parent = this.card;
    world.player.knowOf({
      mesh: grab,
      shared: true,
      // Which side it hangs on, which is all a guest's game is sent.
      label: () => (this.card.position.x * this.inside < 0 ? "Take the card in" : "Hang it outside"),
      interact: () => {
        this.hang(!this.out, "quiet", true);
        world.audio.paper(door.center);
        if (!this.out) return;
        const text = vary("note card out", [`Hung the card on the door of ${this.unit.name}. Do not disturb`, `Put the do-not-disturb card out on ${this.unit.name}`, `The card's on the handle of ${this.unit.name}, outside`]);
        world.notebook.addOnceOver({ text, kind: "disturb", room: this.unit.name, weight: 1, isPlain: true }, { after: 0.4 });
      },
    });
    // Its number, and its partner's ready on top of it for when they're swapped.
    const plate = (name: string) => {
      const mesh = MeshBuilder.CreatePlane("plate", { width: PLATE.width, height: PLATE.height }, scene);
      mesh.material = plates(name);
      mesh.parent = door.mesh;
      const side = -this.inside;
      mesh.position.set(side * 0.0405, PLATE.y, 0);
      mesh.rotation.y = (-side * Math.PI) / 2;
      mesh.isPickable = false;
      for (const room of lit) room.light.includedOnlyMeshes.push(mesh);
      return mesh;
    };
    this.ownPlate = plate(this.number);
    this.otherPlate = plate(this.number);
    this.otherPlate.setEnabled(false);

    // The chain and its slide, on the unit's face: across to the frame when it's on, hanging from the slide when it's off.
    const face = this.inside * 0.042;
    const slide = new Kit(scene, house.finishes);
    slide.box("shiny", [face - 0.004, CHAIN.y - 0.012, CHAIN.from - 0.07], [face + 0.004, CHAIN.y + 0.012, CHAIN.from + 0.02], "#5c4d2c");
    for (const mesh of slide.build(lit)) mesh.parent = door.mesh;
    const links = (points: [number, number, number][]) => {
      const node = new TransformNode("chain", scene);
      node.parent = door.mesh;
      const k = new Kit(scene, house.finishes);
      for (let i = 1; i < points.length; i++) k.rod("shiny", points[i - 1], points[i], 0.006, "#6a5730", 0.006, 6);
      for (const mesh of k.build(lit)) mesh.parent = node;
      return node;
    };
    this.chainOn = links([[face + 0.006 * this.inside, CHAIN.y, CHAIN.from], [face + 0.01 * this.inside, CHAIN.y - 0.01, (CHAIN.from + CHAIN.to) / 2], [face + 0.006 * this.inside, CHAIN.y, CHAIN.to]]);
    this.chainOff = links([[face + 0.006 * this.inside, CHAIN.y, CHAIN.from], [face + 0.008 * this.inside, CHAIN.y - 0.09, CHAIN.from + 0.01], [face + 0.008 * this.inside, CHAIN.y - 0.17, CHAIN.from + 0.03]]);
    this.chainOn.setEnabled(false);

    this.leaf = [door.mesh, ...door.mesh.getChildMeshes()];
    this.place();
  }

  /** The unit's number, as on its plate. */
  get number() {
    return this.unit.name.slice(5);
  }

  /** Its plate shows its partner's number, and the partner's shows its own. */
  get isRenumbered() {
    return this.otherPlate.isEnabled(false);
  }

  /** Swapped with its partner's, or put back. */
  renumber(swapped: boolean) {
    for (const u of [this, this.partner]) {
      if (!u || u.isRenumbered === swapped) continue;
      u.ownPlate.setEnabled(!swapped);
      u.otherPlate.setEnabled(swapped);
    }
  }

  /** Where the plate is, in the world. */
  get plateAt() {
    return this.ownPlate.getAbsolutePosition().clone();
  }

  /** Matches the plates to a partner's: each shows the other's number when they're swapped. */
  pairWith(other: UnitDoor, plates: (name: string) => StandardMaterial) {
    this.partner = other;
    other.partner = this;
    this.otherPlate.material = plates(other.number);
    other.otherPlate.material = plates(this.number);
  }

  get isChained() {
    return this.door.chained;
  }

  /** On, or off, with the sound of it. */
  chain(on: boolean) {
    if (this.door.chained === on) return;
    this.door.chained = on;
    this.world.audio.hookKeys(this.door.center);
  }

  /** Shut, and they're on its room's side of it. */
  private get canLook() {
    const { door, world } = this;
    return !door.isOpen && !door.isMoving && world.player.room === this.unit && !world.player.peeping;
  }

  get isOut() {
    return this.out;
  }

  get showing() {
    return this.face;
  }

  /** What it says is what they hung it to say. */
  get isTheirs() {
    return this.theirs;
  }

  /** Where the card is, in the world. */
  get cardAt() {
    return this.card.getAbsolutePosition().clone();
  }

  /** Where their eye is, at the hole, and where somebody stands to be seen through it. */
  get eye() {
    const { x, z } = this.door.spec.point;
    return new Vector3(x - this.outward.x * EYE_BACK, 1.05 + HOLE, z - this.outward.z * EYE_BACK);
  }

  standsAt(away: number) {
    const { x, z } = this.door.spec.point;
    return new Vector3(x + this.outward.x * away, 0, z + this.outward.z * away);
  }

  /** On the handle inside or out, one face or the other to the corridor. */
  hang(out: boolean, face: Face, theirs: boolean) {
    this.out = out;
    this.face = out ? face : "quiet";
    this.theirs = theirs;
    this.place();
  }

  private place() {
    const side = this.out ? -this.inside : this.inside;
    this.card.position.set(side * CARD.off, CARD.y, CARD.z);
    // The quiet face is the one along the card's own x: turned to whoever's on its side of the door.
    const turned = (this.face === "quiet") === side > 0 ? 0 : Math.PI;
    if (this.card.rotation.y !== turned) this.card.rotation.y = turned;
  }

  /** Each frame: what the card asks of the ghost at this door (`Ghost.meetDoor`), in the game that runs it. */
  update() {
    // Only in the way of the door's own handle while there's something to look through.
    const lookable = this.canLook;
    if (this.hole.isPickable !== lookable) this.hole.isPickable = lookable;
    // Never drawn, so nothing else works out where they are as the door swings: aiming would find them where they were.
    this.hole.computeWorldMatrix(true);
    this.grab.computeWorldMatrix(true);
    // The chain's state is the door's, whoever changed it. A guest's game is sent the door's (`Mirror.extras`).
    const on = this.door.chained;
    if (this.chainOn.isEnabled(false) !== on) {
      this.chainOn.setEnabled(on);
      this.chainOff.setEnabled(!on);
    }
    const asked = this.out && this.face === "quiet" && this.theirs;
    this.door.asks = asked ? (this.world.hold.stage < 2 ? LEFT_ALONE : RESENTED) : 0;
  }

  /** The door and what's on it, drawn or not: their eye is at the hole, and the door isn't what it sees. */
  show(shown: boolean) {
    this.door.isSeenThrough = !shown;
    for (const mesh of this.leaf) if (mesh.isVisible !== shown && mesh.visibility !== 0) mesh.isVisible = shown;
  }
}

let ring: HTMLElement | null = null;
/** What's round the picture with an eye to the hole: the dark of the door, and the rim of the lens. */
function rim() {
  if (ring) return ring;
  ring = document.createElement("div");
  Object.assign(ring.style, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    opacity: "0",
    background: "radial-gradient(circle closest-side at center, #0000 0 70%, #0006 76%, #000e 82%, #000 87%), radial-gradient(circle closest-side at center, #0000 0 78%, #2a241c 81%, #0000 85%)",
  });
  const hide = document.getElementById("hide");
  (hide?.parentElement ?? document.body).insertBefore(ring, hide);
  return ring;
}

/** An eye at a unit's peephole. They stand at the door, see the corridor through it, small and bent, and hear what's in it. */
export class Peep implements Peeping {
  private age = 0;
  private leavingFor: number | null = null;
  readonly from: Vector3;
  readonly fromYaw: number;
  private readonly fromPitch: number;
  private readonly fromSees: number;
  private readonly heading: number;
  private readonly element = rim();

  constructor(
    private world: World,
    readonly at: UnitDoor,
  ) {
    const { camera } = world.player;
    this.from = camera.position.clone();
    this.heading = Math.atan2(at.outward.x, at.outward.z);
    const off = camera.rotation.y - this.heading;
    this.fromYaw = this.heading + Math.atan2(Math.sin(off), Math.cos(off));
    this.fromPitch = camera.rotation.x;
    this.fromSees = camera.fov;
    camera.checkCollisions = camera.applyGravity = false;
  }

  /** Their eye's at it, and not on its way there or back. */
  get isIn() {
    return this.age >= LEANS_IN && this.leavingFor === null;
  }

  get prompt() {
    return this.isIn ? `[${controls.label("use")}] Step back` : "";
  }

  leave() {
    if (this.leavingFor === null) this.leavingFor = Math.max(0, LEANS_IN - this.age);
  }

  update(dt: number) {
    const { world, at } = this;
    const { camera } = world.player;
    this.age += dt;
    if (world.player.isOut) return this.stop();
    // Opened in their face: they're back from it before they know.
    if (this.leavingFor === null && (at.door.isOpen || at.door.isMoving)) {
      this.leave();
      world.heart.frighten(0.25);
    }
    if (this.leavingFor !== null) this.leavingFor += dt;
    const t = Math.min(1, this.leavingFor === null ? this.age / LEANS_IN : 1 - this.leavingFor / LEANS_IN);
    if (t <= 0) return this.stop();
    const eased = t * t * (3 - 2 * t);
    Vector3.LerpToRef(this.from, at.eye, eased, camera.position);
    if (this.leavingFor === null && t < 1) {
      camera.rotation.y = this.fromYaw + (this.heading - this.fromYaw) * eased;
      camera.rotation.x = this.fromPitch * (1 - eased);
    } else {
      camera.rotation.y = Math.min(this.heading + ROLLS, Math.max(this.heading - ROLLS, camera.rotation.y));
      camera.rotation.x = Math.min(TIPS, Math.max(-TIPS, camera.rotation.x));
    }
    camera.fov = this.fromSees + (SEES - this.fromSees) * eased;
    at.show(eased < 0.6);
    const shade = eased.toFixed(2);
    if (this.element.style.opacity !== shade) this.element.style.opacity = shade;
    return true;
  }

  private stop() {
    const { camera } = this.world.player;
    camera.position.copyFrom(this.from);
    camera.fov = this.fromSees;
    camera.checkCollisions = camera.applyGravity = true;
    this.at.show(true);
    this.element.style.opacity = "0";
    return false;
  }
}

/** Seconds for it to be there, once they're looking; of a look before it leans in to the hole; and for that. */
const ARRIVES = [1.2, 3];
const COMES = 0.35;
const LOOKED_AT = [1.3, 2.2];
const LEANS = 0.28;
/** How far from the door it stands, and how near its face comes. */
const STANDS = 0.85;
const NEAR = 0.3;
/** Seconds it waits there with nobody at the hole. */
const WAITS = 9;
/**
 * What it's doing out there, picked each time (2026-12-07): leaning in to the hole every time was known by the third look.
 * Now that's three in ten. Otherwise it only stands and is gone when they look away; or has its back to the door and is
 * facing it the moment after; or is at the next door along, listening at that one, until it turns to theirs.
 */
type Manner = "leans" | "stays" | "away" | "along";
const MANNERS: [Manner, number][] = [["leans", 0.3], ["stays", 0.2], ["away", 0.25], ["along", 0.25]];
/** Seconds it's facing them, once it's turned, before the corridor's empty. */
const FACES_FOR = 0.7;

/**
 * Seen only through a unit's peephole: somebody standing in the corridor, right outside that door, facing it. A moment after
 * they've had a look it leans in until its face is the whole of the hole, and then the corridor's empty.
 */
export class Outside implements Glimpse {
  readonly kind = "outside";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private there = 0;
  private leaning = 0;
  private readonly arrives = ARRIVES[0] + Math.random() * (ARRIVES[1] - ARRIVES[0]);
  private readonly lookedAt = LOOKED_AT[0] + Math.random() * (LOOKED_AT[1] - LOOKED_AT[0]);
  private readonly feet: Vector3;
  private readonly manner: Manner;
  private facing = 0;

  constructor(
    private world: World,
    private figure: Figure,
    readonly at: UnitDoor,
  ) {
    this.room = at.corridor;
    let roll = Math.random();
    const manner = (MANNERS.find(([, share]) => (roll -= share) < 0) ?? MANNERS[0])[0];
    // The nearest other unit's door, if it's along the same wall and near enough to be seen from the hole: within the
    // narrower, upright half of what it shows, so it's in frame however wide the window is.
    const here = at.standsAt(0);
    const eye = at.eye;
    eye.y = 0;
    const inView = (u: UnitDoor) => Vector3.Dot(u.standsAt(STANDS).subtract(eye).normalize(), at.outward) > Math.cos(SEES / 2);
    const next = world.unitDoors.filter((u) => u !== at && Vector3.Dot(u.outward, at.outward) > 0.9 && inView(u)).sort((a, b) => Vector3.Distance(a.standsAt(0), here) - Vector3.Distance(b.standsAt(0), here))[0];
    this.manner = manner === "along" && !next ? "stays" : manner;
    const stands = this.manner === "along" ? next : at;
    this.feet = stands.standsAt(STANDS);
    figure.root.position.copyFrom(this.feet);
    figure.face(stands.outward.scale(this.manner === "away" ? 1 : -1));
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED * (0.6 + Math.random()));
    figure.stature = 1 + Math.random() * 0.1;
    figure.show({ firm: 0.75 });
    figure.fade(0);
    figure.eyesOpen = 1;
  }

  get head() {
    return new Vector3(this.figure.root.position.x, HEAD_HEIGHT, this.figure.root.position.z);
  }

  /** Their eye's at this door's hole. */
  /** Seen through the shut door, which still blocks `hasLineOfSight`: what counts as in view (`Ghost.updateGlimpse`). */
  get isWatched() {
    const { peeping } = this.world.player;
    return peeping instanceof Peep && peeping.at === this.at && peeping.isIn;
  }

  update(dt: number) {
    const { figure, at } = this;
    this.age += dt;
    const watched = this.isWatched;
    // Not there when they first look: the corridor's empty, and then it isn't.
    if (this.age < this.arrives) return watched || this.age < 1 || this.end();
    if (this.there === 0 && !watched) return this.end();
    this.there = Math.min(1, this.there + dt / COMES);
    if (watched && this.there === 1) this.seenFor += dt;
    // The door opened, or they've stepped back from it: nobody's there when they look again.
    if (at.door.isOpen || (!watched && this.seenFor > 0) || this.age > this.arrives + WAITS) return this.end();
    if (this.seenFor > this.lookedAt && (this.manner === "away" || this.manner === "along")) {
      // No turning to watch: it's the other way, and then it's this way.
      if (this.facing === 0) figure.face(at.standsAt(0).subtract(this.feet).normalize());
      if ((this.facing += dt) > FACES_FOR) return this.end();
    } else if (this.seenFor > this.lookedAt && this.manner === "leans") {
      this.leaning += dt / LEANS;
      if (this.leaning >= 1) return this.end();
      const eased = this.leaning * this.leaning;
      figure.root.position.copyFrom(at.standsAt(STANDS + (NEAR - STANDS) * eased));
      figure.pose(0.35 * eased, 0);
    }
    figure.fade(this.there);
    return true;
  }

  private end() {
    this.figure.hide();
    return false;
  }
}

/** The motel's unit doors, after the player's made: each has things to aim at. */
export function buildUnitDoors(world: World) {
  const materials = faces(world);
  const made = new Map<string, StandardMaterial>();
  const plates = (name: string) => made.get(name) ?? made.set(name, plateOf(world, name)).get(name)!;
  const doors = world.doors.filter((d) => /^room \d+ door$/.test(d.spec.name)).map((door) => new UnitDoor(world, door, materials, plates));
  // Paired off for the night, whichever two the case makes neighbours, so that a pair's plates can be swapped (`renumber`).
  const order = shuffled(doors);
  for (let i = 0; i + 1 < order.length; i += 2) order[i].pairWith(order[i + 1], plates);
  return doors;
}
