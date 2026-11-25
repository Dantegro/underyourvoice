import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3, VertexBuffer, type Texture } from "./babylon";
import { paintTexture } from "./drawn";
import type { WindowSpec } from "./house";
import type { Interactable, World } from "./world";

const RAIL = 0.05;
const SLIDE_SPEED = 0.62;
const SLAM_SPEED = 6;
/** It sticks, and then it goes: how far it takes to get going and to stop, and the slowest it moves. */
const STICKS = 0.12;
const SLOWEST = 0.25;
const DRAW_SPEED = 1.2;
/** How much of its width a curtain takes up when pulled aside. */
const BUNCHED = 0.2;
/** Seconds to hang still once something keeps the draft off it. */
const STILLS = 1.2;
/** Rows of points it's made of, how far a draft moves the cloth, and walking past it, and for how long. */
const ROWS = 9;
const RIPPLES = 0.055;
const BRUSHED = 0.05;
const BRUSH_SETTLES = 0.9;
const BRUSHES_WITHIN = 0.75;
/** How far outside the glass someone looking in would stand. */
const STANDOFF = 0.9;

/** A window whose lower half slides up, with a curtain. */
export class HouseWindow implements Interactable {
  /** Invisible box filling the opening, to aim at. It also keeps thrown items indoors. */
  readonly mesh: Mesh;
  /** What casts shadows. */
  readonly frames: Mesh[];
  /** Just inside the opening, so that it counts as being in the room. */
  readonly center: Vector3;
  /** Head height just outside. */
  readonly outside: Vector3;
  readonly curtain: Curtain;
  /** All there is to see of it hangs off this. */
  readonly root: TransformNode;
  /** The ghost opened it, and hasn't shown itself there since. Until it's shut. */
  openedByGhost = false;
  private lower: Mesh;
  private travel = 0;
  private restY: number;
  private openHeight: number;
  private target = 0;
  private speed = SLIDE_SPEED;
  private slidFrom = 0;
  private stopWind = () => {};

  constructor(
    private world: World,
    readonly spec: WindowSpec,
  ) {
    const { scene } = world;
    const { inward, width, sill, top } = spec;
    const height = top - sill;
    const opening = new Vector3(spec.x, (sill + top) / 2, spec.z);
    this.center = opening.add(inward.scale(0.15));
    this.outside = new Vector3(spec.x - inward.x * STANDOFF, 1.6, spec.z - inward.z * STANDOFF);

    // Everything hangs off this: x along the wall, z into the room, origin at the middle of the opening.
    const root = (this.root = new TransformNode("window", scene));
    root.position.copyFrom(opening);
    root.rotation.y = Math.atan2(inward.x, inward.z);

    const paint = new StandardMaterial("window-frame", scene);
    paint.diffuseColor = Color3.FromHexString("#a39d8e");
    paint.specularColor = Color3.Black();
    const glass = new StandardMaterial("glass", scene);
    glass.diffuseColor = Color3.FromHexString("#101820");
    glass.specularColor = new Color3(0.5, 0.5, 0.5);
    glass.specularPower = 256;
    glass.useSpecularOverAlpha = true;
    glass.alpha = 0.15;
    glass.backFaceCulling = false;

    /** Half the window: rails, a bar up the middle, and glass. */
    const sash = (y: number, z: number) => {
      const h = height / 2 + RAIL / 2;
      const bar = (w: number, tall: number, x: number, at: number) => {
        const box = MeshBuilder.CreateBox("sash", { width: w, height: tall, depth: 0.04 }, scene);
        box.position.set(x, at, 0);
        return box;
      };
      const frame = Mesh.MergeMeshes([
        bar(width, RAIL, 0, (h - RAIL) / 2),
        bar(width, RAIL, 0, (RAIL - h) / 2),
        bar(RAIL, h, (width - RAIL) / 2, 0),
        bar(RAIL, h, (RAIL - width) / 2, 0),
        bar(RAIL / 2, h, 0, 0),
      ])!;
      frame.material = paint;
      frame.receiveShadows = true;
      const pane = MeshBuilder.CreatePlane("glass", { width, height: h }, scene);
      pane.material = glass;
      pane.parent = frame;
      frame.parent = root;
      frame.position.set(0, y, z);
      for (const mesh of [frame, pane]) {
        mesh.isPickable = false;
        spec.room.light.includedOnlyMeshes.push(mesh);
      }
      return frame;
    };
    const offset = height / 4 - RAIL / 4;
    this.lower = sash(-offset, 0.025);
    this.frames = [sash(offset, -0.025), this.lower];
    this.restY = -offset;
    this.openHeight = height / 2 - RAIL;

    this.mesh = MeshBuilder.CreateBox("window", { width, height, depth: 0.1 }, scene);
    this.mesh.parent = root;
    this.mesh.visibility = 0;
    this.mesh.computeWorldMatrix(true);

    this.curtain = new Curtain(world, spec, root);
  }

  get isOpen() {
    return this.target > 0;
  }

  get isMoving() {
    return this.travel !== this.target;
  }

  /** How far up it is at the moment, as a share of all the way. */
  get gap() {
    return this.travel / this.openHeight;
  }

  label() {
    return this.isOpen ? "Close window" : "Open window";
  }

  /** Running while closing it slams it. */
  interact() {
    const hard = this.isOpen && this.world.heart.isRunning;
    if (!this.isOpen) this.open();
    else if (hard) this.slam();
    else this.close();
    this.world.makeNoise(this.center, hard ? 0.9 : 0.25);
  }

  open() {
    this.openSilently();
    this.world.audio.slide(this.center);
  }

  /** Only the draft is heard. */
  openSilently() {
    this.slide(this.openHeight, SLIDE_SPEED);
    this.stopWind();
    this.stopWind = this.world.audio.startDraft(this.center);
  }

  close() {
    this.slide(0, SLIDE_SPEED);
    this.world.audio.slide(this.center);
  }

  slam() {
    this.slide(0, SLAM_SPEED);
  }

  update(dt: number) {
    this.curtain.update(dt, this.travel / this.openHeight);
    if (!this.isMoving) return;
    const toGo = this.target - this.travel;
    const eased = SLOWEST + (1 - SLOWEST) * Math.min(1, Math.abs(this.travel - this.slidFrom) / STICKS, this.speed === SLAM_SPEED ? 1 : Math.abs(toGo) / STICKS);
    const step = this.speed * eased * dt;
    this.travel = Math.abs(toGo) <= step ? this.target : this.travel + Math.sign(toGo) * step;
    this.lower.position.y = this.restY + this.travel;
    if (this.isMoving || this.isOpen) return;
    if (this.speed === SLAM_SPEED) this.world.audio.sashSlam(this.center);
    else this.world.audio.sashShut(this.center);
    this.stopWind();
    this.stopWind = () => {};
  }

  private slide(target: number, speed: number) {
    this.target = target;
    this.speed = speed;
    this.slidFrom = this.travel;
    if (target === 0) this.openedByGhost = false;
  }
}

/** How far the draft leans a curtain in, in radians, with something right in front of it and with nothing, and how far from the wall it hangs, its pleats included. */
const LEANS = [0.05, 0.22];
const HANGS_OUT = 0.21;

/** Slides along its rail, and billows when the window is open. */
export class Curtain implements Interactable {
  readonly mesh: Mesh;
  readonly center: Vector3;
  /** Its middle and both its ends. */
  readonly outline: Vector3[];
  /** Something's keeping the draft off it. */
  isStilled = false;
  private target: number;
  private readonly width: number;
  /** 0..1, how much of the draft gets to it. */
  private exposed = 1;
  private swayFrom = Math.random() * 10;
  /** Where each point is when nothing's moving it. */
  private readonly hung: ArrayLike<number>;
  private readonly moved: Float32Array;
  private readonly height: number;
  private rippled = 0;
  private brushed = 0;
  /** How far the draft leans it into the room, in radians. */
  private readonly leans: number;

  constructor(
    private world: World,
    spec: WindowSpec,
    root: TransformNode,
  ) {
    const width = (this.width = spec.width + 0.3);
    // Ends just above the sill, clear of any furniture under the window.
    const height = spec.top - spec.sill + 0.15;
    this.leans = Math.max(LEANS[0], Math.min(LEANS[1], (this.room(spec) - HANGS_OUT) / height));
    this.center = new Vector3(spec.x + spec.inward.x * 0.2, (spec.sill + spec.top) / 2, spec.z + spec.inward.z * 0.2);
    const along = new Vector3(spec.inward.z, 0, -spec.inward.x).scaleInPlace(width * 0.45);
    this.outline = [this.center, this.center.add(along), this.center.subtract(along)];

    // Pleats, hung from the top corner so it can be squashed sideways and swung.
    const pleats = Math.round(width / 0.16);
    const hem: Vector3[] = [];
    for (let i = 0; i <= pleats * 6; i++) {
      hem.push(new Vector3((i / (pleats * 6)) * width, 0, 0.03 * Math.sin((i / 6) * Math.PI * 2)));
    }
    this.mesh = MeshBuilder.CreateRibbon(
      "curtain",
      { pathArray: Array.from({ length: ROWS }, (_, row) => hem.map((p) => p.subtractFromFloats(0, (height * row) / (ROWS - 1), 0))), sideOrientation: Mesh.DOUBLESIDE, updatable: true },
      world.scene,
    );
    this.mesh.parent = root;
    this.mesh.position.set(-width / 2, (spec.top - spec.sill) / 2 + 0.12, 0.17);
    this.mesh.receiveShadows = true;
    const cloth = new StandardMaterial("curtain", world.scene);
    cloth.diffuseTexture = (world.scene.getTextureByName("brocade") as Texture | null) ?? paintTexture(world.scene, "brocade", 512, 512, ["brocade"]);
    cloth.specularColor = Color3.Black();
    this.mesh.material = cloth;
    spec.room.light.includedOnlyMeshes.push(this.mesh);

    this.hung = this.mesh.getVerticesData(VertexBuffer.PositionKind)!.slice();
    this.moved = Float32Array.from(this.hung);
    this.height = height;

    // Different every visit.
    this.target = Math.random() < 0.6 ? BUNCHED : 1;
    this.mesh.scaling.x = this.target;
  }

  /** How far it is to what stands nearest in front of it, from the wall. */
  private room({ room, x, z, inward, sill, top }: WindowSpec) {
    const aside = this.width / 2;
    let nearest = Infinity;
    for (const { min, max } of this.world.house.kits.get(room)!.shapes) {
      // Over it there's only what hides the rail.
      if (max[1] < sill || min[1] > top - 0.2) continue;
      const [from, to, left, right] = inward.x !== 0 ? [min[0] - x, max[0] - x, min[2] - z, max[2] - z] : [min[2] - z, max[2] - z, min[0] - x, max[0] - x];
      if (right < -aside || left > aside) continue;
      const away = Math.min(from * (inward.x + inward.z), to * (inward.x + inward.z));
      // Nearer than it hangs, it's part of the window.
      if (away > HANGS_OUT) nearest = Math.min(nearest, away);
    }
    return nearest;
  }

  get isOpen() {
    return this.target < 1;
  }

  get isMoving() {
    return this.mesh.scaling.x !== this.target;
  }

  /** How far it reaches, from the middle of the window toward the end it's drawn to. */
  get edge() {
    return this.width * (this.mesh.scaling.x - 0.5);
  }

  /** The cloth itself, more toward its hem. */
  private ripple(size: number, t: number) {
    if (size === 0 && this.rippled === 0) return;
    this.rippled = size;
    const { hung, moved } = this;
    for (let i = 0; i < moved.length; i += 3) {
      const down = -hung[i + 1] / this.height;
      moved[i + 2] = hung[i + 2] + size * down * (Math.sin(hung[i] * 5.2 - t * 3.1 + down * 2.6) + 0.5 * Math.sin(hung[i] * 11 + t * 4.7 - down * 4));
    }
    this.mesh.updateVerticesData(VertexBuffer.PositionKind, moved);
  }

  label() {
    return this.isOpen ? "Close curtain" : "Open curtain";
  }

  interact() {
    this.toggle();
    this.world.makeNoise(this.center, 0.1);
  }

  toggle() {
    this.toggleSilently();
    this.world.audio.swish(this.center);
  }

  toggleSilently() {
    this.target = this.isOpen ? 1 : BUNCHED;
  }

  /** `draft` 0..1 is how far open the window is. */
  update(dt: number, draft: number) {
    // Only when it really moves: setting the same value again still counts as moving, and gets its shadows redrawn.
    if (this.isMoving) {
      const toGo = this.target - this.mesh.scaling.x;
      const step = DRAW_SPEED * dt;
      this.mesh.scaling.x = Math.abs(toGo) <= step ? this.target : this.mesh.scaling.x + Math.sign(toGo) * step;
    }

    this.exposed = Math.min(1, Math.max(0, this.exposed + (this.isStilled ? -dt : dt) / STILLS));
    const t = this.world.clock.time + this.swayFrom;
    const gust = 0.5 + 0.35 * Math.sin(t * 0.9) + 0.15 * Math.sin(t * 2.3);
    // Negative leans into the room.
    const lean = draft > 0 ? -this.leans * draft * gust * this.exposed : 0;
    if (lean !== this.mesh.rotation.x) this.mesh.rotation.x = lean;

    const { position, pace } = this.world.player;
    if (Math.hypot(position.x - this.center.x, position.z - this.center.z) < BRUSHES_WITHIN) this.brushed = Math.max(this.brushed, Math.min(1, pace.length() / 2.5));
    this.brushed *= Math.exp(-dt / BRUSH_SETTLES);
    this.ripple(RIPPLES * draft * (0.4 + gust) * this.exposed + (this.brushed > 0.03 ? BRUSHED * this.brushed * this.exposed : 0) + (this.isMoving ? 0.02 : 0), t);
  }
}
