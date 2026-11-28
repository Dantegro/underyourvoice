import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Vector3, type Scene } from "./babylon";
import type { HouseWindow } from "./window";
import type { World } from "./world";

/**
 * Breath on cold glass. Whoever's alive and close to a shut window clouds it on their own side, and it comes and goes as they
 * breathe. It has no breath, so its face at the glass leaves it clear. Nothing says so.
 *
 * Once it knows their heart it knows the rest of how they sound, and it does this too, from what it saw of it. It only ever
 * saw the fog, from where they stood, so it puts it where they'd have put it: on their side of the glass, after it's gone, in
 * one go. It never breathes in, so the patch is never made again, only fades.
 */

/** How far from the glass a mouth clouds it, and how near before it's thickest. */
const REACHES = 0.62;
const THICKEST = 0.4;
/** Breaths a minute, calm and at worst. */
const BREATHS = [13, 34];
/** How much of a breath is breathing out. */
const OUT_FOR = 0.42;
/** How fast a breath out thickens it, and seconds for it to clear: a big patch takes longer. */
const THICKENS = 2.4;
const CLEARS = 1.7;
/** The most it hides of the glass. */
const MOST = 0.5;
/** Its size in metres, thin and full. */
const SIZE = [0.13, 0.24];
/** Where each sash's glass is, out from the middle of the opening, and how far off it a patch sits, just past its rails. */
const SASH_AT = 0.025;
const OFF_GLASS = 0.022;
/** Their mouth is this far under their eyes. */
const MOUTH = 0.09;
/** Seconds after it's gone before its breath shows, how fast it comes, how thick, and how much slower it clears. */
const COPY_AFTER = 0.5;
const COPY_COMES = 0.3;
const COPY_THICK = 0.42;
const COPY_LINGERS = 1.6;
/** How near the glass its face has to have been. */
const COPY_WITHIN = 0.7;
/** How much of their heart it has to know. */
const COPY_KNOWN = 0.99;
/** Patches a window can hold at once, and how far their mouth can move, in metres, and still breathe on the same one. */
const SPOTS = 4;
const JOINS = 0.07;

interface Patch {
  window: HouseWindow;
  mesh: Mesh;
  /** 0..1, and what it's on its way to when it's a copy. */
  thick: number;
  /** Seconds left before a copy shows, how thick it will be, and whether the one there is one. */
  copyIn: number;
  copyTo: number;
  isCopy: boolean;
  /** Which side, in the window's own terms: 1 is the room. */
  side: number;
  /** It's on the lower sash, and goes up with it, and how high it is with the sash shut. */
  onLower: boolean;
  shutY: number;
}

/** A window and the patches on it. */
interface Pane {
  window: HouseWindow;
  patches: Patch[];
}

export class Fog {
  /** They've clouded a window this visit. It was watching: that's how it knows to. */
  hasShown = false;
  private readonly panes: Pane[];
  private phase = 0;
  private readonly mouth = new Vector3();

  constructor(
    private world: World,
    windows: HouseWindow[],
  ) {
    // One for every patch: how thick each is goes in its mesh's visibility.
    const material = new StandardMaterial("breath-fog", world.scene);
    material.diffuseTexture = condensation(world.scene);
    material.useAlphaFromDiffuseTexture = true;
    material.diffuseColor = Color3.FromHexString("#c9cfd3");
    material.specularColor = Color3.Black();
    material.backFaceCulling = false;
    material.maxSimultaneousLights = 5;
    const patch = (window: HouseWindow): Patch => {
      const mesh = MeshBuilder.CreatePlane("breath-fog", { width: 1, height: 0.75 }, world.scene);
      mesh.material = material;
      mesh.visibility = 0;
      mesh.parent = window.root;
      mesh.isPickable = false;
      mesh.isVisible = false;
      window.spec.room.light.includedOnlyMeshes.push(mesh);
      return { window, mesh, thick: 0, copyIn: 0, copyTo: 0, isCopy: false, side: 1, onLower: false, shutY: 0 };
    };
    this.panes = windows.map((window) => ({ window, patches: Array.from({ length: SPOTS }, () => patch(window)) }));
  }

  update(dt: number) {
    const { player, heart } = this.world;
    const fear = heart.intensity;
    this.phase = (this.phase + (dt * (BREATHS[0] + (BREATHS[1] - BREATHS[0]) * fear)) / 60) % 1;
    const isOut = this.phase < OUT_FOR && !player.hiding;
    const mouth = this.mouth.copyFrom(player.position).addInPlaceFromFloats(0, -MOUTH, 0);
    for (const { window, patches } of this.panes) {
      // Not while its copy is waiting to show.
      if (isOut && !patches.some((p) => p.copyIn > 0)) this.breathe(window, patches, mouth, dt);
      for (const patch of patches) {
        if (patch.copyIn > 0) {
          patch.copyIn -= dt;
          if (patch.copyIn <= 0) patch.isCopy = true;
        }
        if (patch.isCopy) {
          if (patch.thick < patch.copyTo) patch.thick = Math.min(patch.copyTo, patch.thick + dt / COPY_COMES);
          else {
            patch.copyTo = 0;
            patch.thick *= Math.exp(-dt / (CLEARS * COPY_LINGERS));
          }
        } else patch.thick *= Math.exp(-dt / (CLEARS * (0.6 + 0.6 * patch.thick)));
        if (patch.thick < 0.004 && patch.copyIn <= 0) {
          patch.thick = 0;
          patch.isCopy = false;
        }
        this.show(patch);
      }
    }
  }

  /** A breath out at the glass thickens the patch where their mouth is, or starts one there. What's left elsewhere stays put. */
  private breathe(window: HouseWindow, patches: Patch[], mouth: Vector3, dt: number) {
    // Most windows are too far off to need working out, every frame of every breath.
    if (Math.hypot(mouth.x - window.spec.x, mouth.z - window.spec.z) > REACHES + window.spec.width / 2) return;
    const local = window.toLocal(mouth);
    const away = Math.abs(local.z);
    if (away >= REACHES || !window.hasGlassAt(local.x, local.y, 0.04)) return;
    const side = Math.sign(local.z) || 1;
    const isThere = (p: Patch) => !p.isCopy && p.copyIn <= 0 && p.thick >= 0.02;
    // Breathing on the other side of it takes a moment to clear what's there first.
    if (patches.some((p) => isThere(p) && p.side !== side)) return;
    let patch = patches.find((p) => isThere(p) && Math.hypot(p.mesh.position.x - local.x, p.mesh.position.y - local.y) < JOINS);
    if (!patch) {
      patch = thinnest(patches);
      if (!patch) return;
      patch.thick = 0;
      patch.side = side;
      this.place(patch, local.x, local.y);
    }
    patch.thick = Math.min(1, patch.thick + dt * THICKENS * Math.min(1, (REACHES - away) / (REACHES - THICKEST)));
    if (patch.thick > 0.25) this.hasShown = true;
  }

  /** Its face was at `head`, on the other side of the glass from them, and it's gone now. */
  imitate(window: HouseWindow, head: Vector3) {
    const patch = thinnest(this.panes.find((p) => p.window === window)?.patches ?? []);
    if (!patch || !this.hasShown || this.world.testimony.heartKnown < COPY_KNOWN) return;
    const local = window.toLocal(head.subtract(new Vector3(0, MOUTH, 0)));
    if (Math.abs(local.z) > COPY_WITHIN || !window.hasGlassAt(local.x, local.y, 0.06)) return;
    // Their side, which is the side it isn't.
    patch.side = -(Math.sign(local.z) || 1);
    patch.copyIn = COPY_AFTER;
    patch.copyTo = COPY_THICK;
    patch.thick = 0;
    patch.isCopy = false;
    this.place(patch, local.x, local.y);
  }

  /**
   * On whichever sash's glass their breath meets first: from the room that's the lower one wherever it is, from outside the
   * upper one. The lower one's glass is under the meeting rail, which goes up with it.
   */
  private place(patch: Patch, x: number, y: number) {
    const lift = patch.window.lift;
    patch.onLower = patch.side > 0 ? y < lift : y < 0;
    patch.shutY = patch.onLower ? y - lift : y;
    if (patch.mesh.position.x !== x) patch.mesh.position.x = x;
    this.follow(patch);
  }

  /** Where it is on its glass, as the sash moves. */
  private follow(patch: Patch) {
    const { mesh, side, onLower, shutY } = patch;
    const y = onLower ? shutY + patch.window.lift : shutY;
    const z = (onLower ? SASH_AT : -SASH_AT) + side * OFF_GLASS;
    if (mesh.position.y !== y || mesh.position.z !== z) mesh.position.set(mesh.position.x, y, z);
  }

  private show(patch: Patch) {
    const { mesh, thick } = patch;
    const isVisible = thick > 0;
    if (mesh.isVisible !== isVisible) mesh.isVisible = isVisible;
    if (!isVisible) return;
    this.follow(patch);
    mesh.visibility = MOST * Math.min(1, thick * 1.4);
    // It spreads as it thickens, and doesn't shrink much as it clears.
    const size = SIZE[0] + (SIZE[1] - SIZE[0]) * Math.sqrt(thick);
    if (mesh.scaling.x !== size) mesh.scaling.setAll(size);
  }
}

/** The faintest patch of their breath, to be made again somewhere else. Not one of its copies. */
const thinnest = (patches: Patch[]) =>
  patches.filter((p) => !p.isCopy && p.copyIn <= 0).reduce<Patch | undefined>((a, p) => (a && a.thick <= p.thick ? a : p), undefined);

/** A soft patch, thicker in the middle and uneven at its edge, as breath settles. */
function condensation(scene: Scene) {
  const size = 128;
  const texture = new DynamicTexture("breath-fog", { width: size, height: size }, scene, true);
  texture.hasAlpha = true;
  const c = texture.getContext() as unknown as CanvasRenderingContext2D;
  c.clearRect(0, 0, size, size);
  const blot = (x: number, y: number, r: number, a: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.55, `rgba(255,255,255,${a * 0.6})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
  };
  blot(size / 2, size / 2, size * 0.42, 0.85);
  // Its own unevenness, the same every time: what's rolled for the visit isn't used up here.
  const uneven = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
  for (let i = 0; i < 9; i++) {
    const turn = (i / 9) * Math.PI * 2 + uneven(i) * 0.5;
    const out = size * (0.18 + uneven(i + 20) * 0.12);
    blot(size / 2 + Math.cos(turn) * out, size / 2 + Math.sin(turn) * out * 0.8, size * (0.08 + uneven(i + 40) * 0.08), 0.35);
  }
  texture.update(false);
  return texture;
}
