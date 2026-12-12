import { LEADS } from "./door";
import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3, VertexBuffer, VertexData, type Scene, type Texture } from "./babylon";
import { sharpness } from "./surface";
import { isStation } from "./site";
import { drawTexture, paintTexture } from "./drawn";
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
/**
 * Something unseen brushing past it: how hard it's pushed into the room (radians a second, for a stir of 1), and how long the
 * cloth goes on rippling after. Slight: a hand's breadth at the hem, and gone in a few swings.
 */
const STIR_PUSH = 0.24;
const STIR_SETTLES = 1.6;
/** It swings like what it is, cloth hung from a rail: how fast (radians a second) and how little that dies down, 0..1. */
const SWINGS = 2.6;
const SWING_DAMPS = 0.16;
/** The furthest it swings back out toward the window, in radians. */
const OUT_AS_FAR = 0.03;
/** Seconds for the cloth's ripple to take hold of a draft, and to die down once it's gone. */
const FLUTTER_RISES = 0.35;
const FLUTTER_SETTLES = 1.8;
/** How much the cloth ripples as it swings, per radian a second. */
const SWING_RIPPLES = 0.12;
/**
 * How bright a lit room's window is from outside at its middle. A flat dim card of lamplight, as it was, came out a muddy
 * brown-olive the same all over, which read as a green tint (more so to colour-blind eyes) and hid the room: this is lamplight
 * clear enough to read as yellow-orange, strongest a little above the middle where a lamp's light falls and fading to the frame.
 */
const GLOWS = 0.55;
const SHADED = new Color3(1, 0.8, 0.52);
const lights = new WeakMap<Scene, Texture>();
/**
 * One for each room, shared by its windows: its colour is the lamp's as it is, a tube's green-white or a bulb's amber going
 * red as it dims, and as bright as the filament is hot, so a flicker inside is seen outside too.
 */
const glows = new WeakMap<WindowSpec["room"], StandardMaterial>();
function glowOf(scene: Scene, room: WindowSpec["room"]) {
  let m = glows.get(room);
  if (!m) {
    m = new StandardMaterial("window-glow", scene);
    // With no lights, what's drawn is the colour times the picture's: the lamp's colour falling off from the middle.
    m.disableLighting = true;
    m.diffuseColor = Color3.Black();
    m.specularColor = Color3.Black();
    m.emissiveColor = Color3.Black();
    let light = lights.get(scene);
    if (!light) {
      light = drawTexture(scene, "window-glow", 64, 64, (c, w, h) => {
        const g = c.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.45, w * 0.62);
        g.addColorStop(0, "rgba(255,255,255,0.95)");
        g.addColorStop(0.5, "rgba(255,255,255,0.6)");
        g.addColorStop(1, "rgba(255,255,255,0.18)");
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      }, true);
      lights.set(scene, light);
    }
    // Its colour given off, faded to the frame by the picture's alpha. Drawn as diffuse with lighting off, it came out black
    // through the light functions `surface.ts` rewrites, and the window was dark from the yard.
    m.opacityTexture = light;
    glows.set(room, m);
  }
  return m;
}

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
  private readonly glow: Mesh;
  private readonly through: Mesh;
  private travel = 0;
  private restY: number;
  private openHeight: number;
  private target = 0;
  /** A guest's game: how far up the host's game has it. Null in a game that slides its own. */
  private led: number | null = null;
  private speed = SLIDE_SPEED;
  private slidFrom = 0;
  private stopWind = () => {};
  /** A guest's game: its draft is being heard. */
  private isDrafty = false;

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
    glass.specularColor = new Color3(0.04, 0.04, 0.04);
    glass.specularPower = sharpness(0.2);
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
      // The uprights only between the rails: run through them, their faces were drawn where the rails' are, and flickered.
      const between = h - 2 * RAIL;
      const frame = Mesh.MergeMeshes([
        bar(width, RAIL, 0, (h - RAIL) / 2),
        bar(width, RAIL, 0, (RAIL - h) / 2),
        bar(RAIL, between, (width - RAIL) / 2, 0),
        bar(RAIL, between, (RAIL - width) / 2, 0),
        bar(RAIL / 2, between, 0, 0),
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
    // A shop's front glass has no curtains: a bedroom's hung there.
    if (isStation && spec.room.name === "shop") this.curtain.mesh.setEnabled(false);

    // Its room's lamp on, seen from outside: a warm square behind the bars, a glowing surface rather than a light. From the yard
    // through glass with nothing lit near it, a lit room's window was as dark as an empty one's, and the house dead from outside.
    // A plane faces away from the room, so from inside it isn't there.
    this.glow = MeshBuilder.CreatePlane("window-glow", { width: width - 0.04, height: height - 0.04 }, scene);
    this.glow.material = glowOf(scene, spec.room);
    this.glow.parent = root;
    // Behind the curtains, so that they hang dark against it as cloth does against a lit room.
    this.glow.position.z = 0.3;
    this.glow.isPickable = false;
    this.glow.setEnabled(false);
    // And what comes through the cloth when they're drawn across it, in front of them: behind them alone, drawn curtains hid
    // the lamp entirely and a lit room's window was dark from the yard.
    this.through = this.glow.clone("window-glow");
    this.through.parent = root;
    this.through.position.z = 0.12;
    this.through.isPickable = false;
    this.through.setEnabled(false);
  }

  get isOpen() {
    return this.target > 0;
  }

  /** Where the host's game has the sash (`mirror.ts`). */
  follow(travel: number) {
    this.target = this.led = travel;
  }

  get isMoving() {
    return this.travel !== this.target;
  }

  /** How far up the lower sash is at the moment, in metres. */
  get lift() {
    return this.travel;
  }

  /** How far up it is at the moment, as a share of all the way. */
  get gap() {
    return this.travel / this.openHeight;
  }

  /** What stops a thrown thing: the opening, less the gap under the raised sash. */
  get obstacle() {
    const box = this.mesh.getBoundingInfo().boundingBox;
    if (this.travel === 0) return box;
    const { minimumWorld: min, maximumWorld } = box;
    return { minimumWorld: new Vector3(min.x, this.spec.sill + this.travel, min.z), maximumWorld };
  }

  /** In its own terms: along the wall, up from the middle of the opening, and into the room. */
  toLocal(point: Vector3) {
    const { x, z, inward, sill, top } = this.spec;
    const [dx, dz] = [point.x - x, point.z - z];
    return new Vector3(dx * inward.z - dz * inward.x, point.y - (sill + top) / 2, dx * inward.x + dz * inward.z);
  }

  /** There's glass there, in its own terms, and not the gap under the raised sash. */
  hasGlassAt(x: number, y: number, margin: number) {
    const half = (this.spec.top - this.spec.sill) / 2;
    return Math.abs(x) < this.spec.width / 2 - margin && y < half - margin && y > -half + this.travel + margin;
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
    // Not if what's lying in the way won't let it move at all.
    if (this.propped() < this.travel) this.world.audio.slide(this.center);
  }

  slam() {
    this.slide(0, SLAM_SPEED);
  }

  /**
   * Its pane glowing as warm as its room's lamp is, and nothing else of it. Or as warm as asked, in the colour asked, with the
   * room left as it is: the title's lit window is only seen, so that nothing of the visit is changed by it.
   */
  showGlow(heat = this.spec.room.heat, colour = this.spec.room.light.diffuse) {
    const lit = heat > 0.01;
    if (this.glow.isEnabled(false) !== lit) this.glow.setEnabled(lit);
    // Cloth lets about half through, more where it's thin at the pleats' backs: set only when it changes (moving a mesh's
    // look every frame redraws the shadows it's in).
    const through = lit ? Math.round(0.55 * this.curtain.drawn * 50) / 50 : 0;
    if (this.through.isEnabled(false) !== through > 0) this.through.setEnabled(through > 0);
    if (through > 0 && this.through.visibility !== through) this.through.visibility = through;
    if (lit) {
      // Through old curtains and yellowed shades a bulb's light comes out deeper than the bulb: a tube's stays as it is.
      const out = (this.glow.material as StandardMaterial).emissiveColor;
      colour.scaleToRef(GLOWS * Math.min(1, heat), out);
      if (!this.spec.room.isTube) out.multiplyInPlace(SHADED);
    }
  }

  update(dt: number) {
    this.showGlow();
    this.curtain.update(dt, this.travel / this.openHeight);
    // A guest's game: led to where the host's has it (see `Door.lead`), with none of its own sliding or sounds.
    if (this.led !== null) {
      // Its draft from where it is, in this game: the host's isn't sent, a sound that runs as long as it's open.
      const drafty = this.led > 0.02;
      if (drafty !== this.isDrafty) {
        this.isDrafty = drafty;
        this.stopWind();
        this.stopWind = drafty ? this.world.audio.startDraft(this.center) : () => {};
      }
      const left = this.led - this.travel;
      if (left === 0) return;
      this.travel = Math.abs(left) < 1e-3 ? this.led : this.travel + left * (1 - Math.exp(-dt * LEADS));
      this.lower.position.y = this.restY + this.travel;
      return;
    }
    if (!this.isMoving) return;
    // It comes down onto whatever's lying in the way, and stays there.
    if (this.target < this.travel) this.target = Math.min(this.travel, Math.max(this.target, this.propped()));
    const toGo = this.target - this.travel;
    const eased = SLOWEST + (1 - SLOWEST) * Math.min(1, Math.abs(this.travel - this.slidFrom) / STICKS, this.speed === SLAM_SPEED ? 1 : Math.abs(toGo) / STICKS);
    const step = this.speed * eased * dt;
    this.travel = Math.abs(toGo) <= step ? this.target : this.travel + Math.sign(toGo) * step;
    this.lower.position.y = this.restY + this.travel;
    if (this.isMoving) return;
    // Come down onto what's propping it: it's heard as it stops, and stays open.
    if (this.isOpen) {
      if (this.target < this.slidFrom) this.speed === SLAM_SPEED ? this.world.audio.sashSlam(this.center) : this.world.audio.sashShut(this.center);
      return;
    }
    if (this.speed === SLAM_SPEED) this.world.audio.sashSlam(this.center);
    else this.world.audio.sashShut(this.center);
    this.stopWind();
    this.stopWind = () => {};
  }

  /** How high the sash has to stay for what's lying in the opening: its own box, under the sash and not just near it. */
  private propped() {
    const { minimumWorld: min, maximumWorld: max } = this.mesh.getBoundingInfo().boundingBox;
    let most = 0;
    for (const item of this.world.items) {
      if (!item.isLying) continue;
      const { minimumWorld: low, maximumWorld: high } = item.mesh.getBoundingInfo().boundingBox;
      if (high.x < min.x || low.x > max.x || high.z < min.z || low.z > max.z || low.y > this.spec.sill + this.travel) continue;
      most = Math.max(most, Math.min(this.openHeight, high.y - this.spec.sill));
    }
    return most;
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
  /** Worked out again as it ripples, or its folds keep the light of when it hung still. */
  private readonly normals: Float32Array;
  private readonly indices: NonNullable<ReturnType<Mesh["getIndices"]>>;
  private readonly height: number;
  private rippled = 0;
  private brushed = 0;
  /** 0..1, how hard something unseen brushed past it, dying down. */
  stirred = 0;
  /** How far it's swung into the room (negative), and how fast it's going. */
  private swing = 0;
  private swingSpeed = 0;
  /** How much the cloth ripples, lagging what drives it. */
  private flutter = 0;
  /** How far the draft leans it into the room, in radians. */
  private readonly leans: number;

  constructor(
    private world: World,
    private spec: WindowSpec,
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
    // Uneven, as cloth hangs: the folds drift closer and further apart and some are deeper. Even, 16 cm apart and 3 cm deep, they
    // were organ pipes. From where the window is, not the visit's stream, so nothing else built after it changes.
    const pleats = Math.round(width / 0.16);
    const seed = spec.x * 1.7 + spec.z * 2.3;
    const hem: Vector3[] = [];
    for (let i = 0; i <= pleats * 6; i++) {
      const t = i / 6;
      const phase = t + 0.22 * Math.sin(t * 0.83 + seed) + 0.1 * Math.sin(t * 2.1 + seed * 0.7);
      const deep = 0.03 * (0.7 + 0.45 * Math.sin(t * 0.61 + seed * 1.3) ** 2);
      hem.push(new Vector3((i / (pleats * 6)) * width, 0, deep * Math.sin(phase * Math.PI * 2)));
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
    this.normals = Float32Array.from(this.mesh.getVerticesData(VertexBuffer.NormalKind)!);
    this.indices = this.mesh.getIndices()!;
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

  /** 0..1, how much of the window it leaves uncovered. */
  get letsIn() {
    return Math.min(1, Math.max(0, (1 - this.mesh.scaling.x) / (1 - BUNCHED)));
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
    // Both sides are vertices of their own, wound each its own way, so each gets its own side's.
    VertexData.ComputeNormals(moved, this.indices, this.normals);
    this.mesh.updateVerticesData(VertexBuffer.NormalKind, this.normals);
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
  /** How drawn it is in the host's game, and what `follow` takes (`mirror.ts`). */
  get drawn() {
    return this.target;
  }

  /** And how stirred: a fresh stir is pushed here too, and otherwise it dies down as the host's does. */
  follow(drawn: number, stirred: number) {
    this.target = drawn;
    if (stirred > this.stirred + 0.05) this.stir(stirred);
  }

  /** Brushed past by something that isn't there, `by` 0..1: it sways into the room a little and the cloth ripples. */
  stir(by: number) {
    this.stirred = Math.max(this.stirred, by);
    this.swingSpeed -= STIR_PUSH * by;
  }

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
    // The draft pushes it toward a lean, negative into the room. It gets there, and back, by swinging.
    const lean = draft > 0 ? -this.leans * draft * gust * this.exposed : 0;
    this.swingToward(lean, dt);
    if (this.swing !== this.mesh.rotation.x) this.mesh.rotation.x = this.swing;

    // Only from the room side, and in front of the cloth: not through the wall, nor where it's drawn aside.
    const { position, pace } = this.world.player;
    const { x, z, inward } = this.spec;
    const into = (position.x - x) * inward.x + (position.z - z) * inward.z;
    const across = (position.x - x) * inward.z - (position.z - z) * inward.x + this.width / 2;
    const isNear = into > 0 && into < BRUSHES_WITHIN && across > -0.3 && across < this.width * this.mesh.scaling.x + 0.3;
    if (isNear) this.brushed = Math.max(this.brushed, Math.min(1, pace.length() / 2.5));
    this.brushed *= Math.exp(-dt / BRUSH_SETTLES);
    if (this.stirred > 0) this.stirred = this.stirred < 0.01 ? 0 : this.stirred * Math.exp(-dt / STIR_SETTLES);

    const drive = RIPPLES * draft * (0.4 + gust) * this.exposed + SWING_RIPPLES * Math.abs(this.swingSpeed);
    this.flutter += (drive - this.flutter) * (1 - Math.exp(-dt / (drive > this.flutter ? FLUTTER_RISES : FLUTTER_SETTLES)));
    if (this.flutter < 0.001 && drive === 0) this.flutter = 0;
    this.ripple(this.flutter + (this.brushed > 0.03 ? BRUSHED * this.brushed * this.exposed : 0) + BRUSHED * this.stirred + (this.isMoving ? 0.02 : 0), t);
  }

  /** A damped swing toward `lean`, in steps short enough to stay steady on a slow frame. */
  private swingToward(lean: number, dt: number) {
    if (lean === 0 && this.swing === 0 && this.swingSpeed === 0) return;
    const steps = Math.ceil(dt / (1 / 60));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.swingSpeed += (SWINGS * SWINGS * (lean - this.swing) - 2 * SWING_DAMPS * SWINGS * this.swingSpeed) * h;
      this.swing += this.swingSpeed * h;
      // Swinging back out, it soon meets the sill and the glass.
      if (this.swing > OUT_AS_FAR) [this.swing, this.swingSpeed] = [OUT_AS_FAR, Math.min(0, -0.3 * this.swingSpeed)];
    }
    if (lean === 0 && Math.abs(this.swing) < 1e-4 && Math.abs(this.swingSpeed) < 1e-3) this.swing = this.swingSpeed = 0;
  }
}
