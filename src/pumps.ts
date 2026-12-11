import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3, type Mesh } from "./babylon";
import { drawTexture } from "./drawn";
import { PUMPS } from "./stationSpots";
import type { Interactable, World } from "./world";

/** Where a pump's island puts its foot (`stationOutside.ts`), and its globe and its gallons window over that. */
const FOOT = -0.15 + 0.16;
const GLOBE = 1.75;
const WINDOW = 1.13;
/** Gallons a second it runs at, a few seconds' globe after, and what a tick of the drums sounds of. */
const FLOW = 1.1;
const AFTER = 1.6;
/** How many drums, and how much of a turn each digit is. */
const DRUMS = 4;
const STEP = (2 * Math.PI) / 10;
/** Turns the drum so its 0 is in the window: how the digits are painted round it, and each next one a step on. */
const ZERO = -7 * STEP;

interface Pump {
  at: Vector3;
  globe: Mesh;
  /** Each face's drums, highest first. */
  drums: TransformNode[][];
  /** Hundredths of a gallon the dial shows. */
  shown: number;
}

/**
 * The garage's two pumps on their island (2026-12-11), dead since it shut. The ghost can run one (`pump` in `ghostActions.ts`):
 * its globe comes on, and its bell rings a gallon at a time as the drums roll, as for a customer, until they stop on a number,
 * nineteen gallons and something, which is the year it happened (`past.year`). The globe goes out and the dial keeps it. Whoever
 * finds it can turn the drums back with the handle on the side, which is all the pump does for them. The drums and the globe are
 * nodes, so a guest's game is sent them.
 */
export class Pumps {
  readonly pumps: Pump[];
  /** The numbers already written down. */
  private noted = new Set<string>();
  private running: { pump: Pump; to: number; from: number; t: number; rung: number; doneAt: number | null } | null = null;

  constructor(private world: World) {
    const { scene } = world;
    const glow = new StandardMaterial("pump-globe", scene);
    glow.disableLighting = true;
    glow.diffuseColor = glow.specularColor = Color3.Black();
    glow.emissiveColor = new Color3(1, 0.86, 0.62);
    const digits = new StandardMaterial("pump-drum", scene);
    digits.specularColor = new Color3(0.04, 0.04, 0.04);
    // The ten digits round the drum, black on cream, each across a tenth of the way round.
    digits.diffuseTexture = drawTexture(scene, "pump-drum", 640, 64, (c, w, h) => {
      c.fillStyle = "#cfc6ad";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#151310";
      c.font = "bold 50px monospace";
      c.textAlign = "center";
      c.textBaseline = "middle";
      for (let d = 0; d < 10; d++) {
        c.save();
        c.translate((d + 0.5) * (w / 10), h / 2);
        c.rotate(Math.PI / 2);
        c.scale(-1, 1);
        c.fillText(String(d), 0, 2);
        c.restore();
      }
    });
    this.pumps = PUMPS.xs.map((x) => {
      const at = new Vector3(x, FOOT, PUMPS.z);
      const globe = MeshBuilder.CreateSphere("pump-globe", { diameter: 1, segments: 12 }, scene);
      // Over the dead one drawn with the pump (`stationOutside.ts`).
      globe.scaling.set(0.345, 0.285, 0.155);
      globe.position.set(x, FOOT + GLOBE, PUMPS.z);
      globe.material = glow;
      globe.isPickable = false;
      globe.setEnabled(false);
      const drums = [1, -1].map((side) => {
        const face = new TransformNode("pump-face", scene);
        face.position.set(x, FOOT + WINDOW, PUMPS.z);
        face.rotation.y = side > 0 ? 0 : Math.PI;
        return Array.from({ length: DRUMS }, (_, n) => {
          const spin = new TransformNode("pump-drum", scene);
          spin.parent = face;
          // Highest on the left, as seen from in front.
          spin.position.set(((DRUMS - 1) / 2 - n) * 0.068, 0, 0.17);
          spin.rotation.x = ZERO;
          const drum = MeshBuilder.CreateCylinder("pump-drum", { diameter: 0.1, height: 0.058, tessellation: 20 }, scene);
          drum.parent = spin;
          drum.rotation.z = Math.PI / 2;
          drum.material = digits;
          drum.isPickable = false;
          drum.receiveShadows = true;
          return spin;
        });
      });
      // The handle on the side that turns the drums back to nothing.
      const pick = MeshBuilder.CreateBox("pump-reset", { width: 0.24, height: 0.5, depth: 0.5 }, scene);
      pick.position.set(x - 0.3, FOOT + 1.1, PUMPS.z);
      pick.visibility = 0;
      pick.computeWorldMatrix(true);
      const pump: Pump = { at, globe, drums, shown: 0 };
      const handle: Interactable = {
        mesh: pick,
        shared: true,
        label: () => (pump.shown > 0 && this.running?.pump !== pump ? "Turn the dial back" : ""),
        interact: () => this.reset(pump),
      };
      world.player.knowOf(handle);
      // The dial, read up close from either side: written down, once for each number it's stopped on.
      const dial = MeshBuilder.CreateBox("pump-dial", { width: 0.4, height: 0.3, depth: 0.6 }, scene);
      dial.position.set(x, FOOT + WINDOW, PUMPS.z);
      dial.visibility = 0;
      dial.computeWorldMatrix(true);
      world.player.knowOf({
        mesh: dial,
        label: () => (this.dialOf(pump) > 0 && !pump.globe.isEnabled() ? "Read the dial" : ""),
        interact: () => this.read(pump),
      });
      return pump;
    });
  }

  get isRunning() {
    return !!this.running;
  }

  /** What the dial on this one says, as it's read out: "19.58". */
  reading(pump: Pump) {
    return (pump.shown / 100).toFixed(2);
  }

  /** It starts, from whatever it showed, and runs to the year as gallons: 1958 is 19.58. */
  run(pump: Pump, year: number) {
    const to = Math.round(year) % 10000;
    this.running = { pump, to, from: 0, t: 0, rung: 0, doneAt: null };
    this.show(pump, 0);
    pump.globe.setEnabled(true);
    this.world.audio.rattle(pump.at.add(new Vector3(0, 1.1, 0)));
  }

  /** What each dial says, which a visit taken up again finds as it was left (`kept.ts`). */
  keep() {
    return this.pumps.map((p) => (this.running?.pump === p ? this.running.to : p.shown));
  }

  restore(kept: number[]) {
    this.pumps.forEach((p, i) => typeof kept[i] === "number" && this.show(p, kept[i]));
  }

  /** In the host's game: a guest's is sent the drums and the globe, and the bell. */
  update(dt: number) {
    const run = this.running;
    if (!run) return;
    const { pump } = run;
    const time = this.world.clock.time;
    if (run.doneAt === null) {
      run.t += dt;
      const gallons = Math.min(run.to / 100, run.t * FLOW);
      this.show(pump, Math.round(gallons * 100));
      // The bell, a gallon at a time, as they rang to tell the attendant.
      if (Math.floor(gallons) > run.rung) {
        run.rung = Math.floor(gallons);
        this.world.audio.servantBell(pump.globe.position);
      }
      if (gallons >= run.to / 100) run.doneAt = time;
    } else if (time - run.doneAt > AFTER) {
      pump.globe.setEnabled(false);
      this.running = null;
    }
  }

  /** Whether it's running or the globe is still lit. */
  isOn(pump: Pump) {
    return this.running?.pump === pump;
  }

  /**
   * What its drums say, read back off them: a guest's game is sent only where they've turned to, and never has `shown` set.
   */
  private dialOf(pump: Pump) {
    return pump.drums[0].reduce((sum, spin, n) => sum + (((Math.round((spin.rotation.x - ZERO) / STEP) % 10) + 10) % 10) * 10 ** (DRUMS - 1 - n), 0);
  }

  /** What it says goes in the notebook, as evidence: once for each number, a visit taken up again included. */
  private read(pump: Pump) {
    const reading = (this.dialOf(pump) / 100).toFixed(2);
    const { notebook } = this.world;
    if (this.noted.has(reading) || notebook.entries.some((e) => e.kind === "dial" && e.text.includes(reading))) return;
    this.noted.add(reading);
    const text = `The pump's dial stopped at ${reading}. Gallons. Or a year`;
    notebook.addOnceOver({ text, kind: "dial", room: this.world.player.room.name, weight: Infinity }, { after: 0.3 });
  }

  private reset(pump: Pump) {
    if (this.running?.pump === pump) return;
    this.show(pump, 0);
    this.world.audio.rattle(pump.at.add(new Vector3(-0.3, 1.1, 0)));
    this.world.makeNoise(pump.at, 0.3);
  }

  /** The drums to `hundredths`, the last one rolling between its digits; only those that move are touched. */
  show(pump: Pump, hundredths: number) {
    pump.shown = hundredths;
    for (const face of pump.drums) {
      face.forEach((spin, n) => {
        const place = 10 ** (DRUMS - 1 - n);
        const digit = Math.floor(hundredths / place) % 10;
        const angle = ZERO + digit * STEP;
        if (Math.abs(spin.rotation.x - angle) > 1e-4) spin.rotation.x = angle;
      });
    }
  }
}
