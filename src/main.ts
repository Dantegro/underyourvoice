import { Color3, Color4, DefaultRenderingPipeline, Engine, HemisphericLight, Scene, ShadowGenerator, Vector3 } from "@babylonjs/core";
import { GameAudio } from "./audio";
import { Clock } from "./clock";
import { DebugOverlay } from "./debug";
import { Door } from "./door";
import { buildFigure } from "./figure";
import { Ghost } from "./ghost";
import { buildHouse, lightEverywhere } from "./house";
import { Notebook, showReport } from "./notebook";
import { Player } from "./player";
import { buildProps } from "./props";
import { World } from "./world";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const hint = document.getElementById("hint")!;

const engine = new Engine(canvas, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(0, 0, 0, 1);
scene.collisionsEnabled = true;
scene.gravity = new Vector3(0, -0.15, 0);

const ambient = new HemisphericLight("ambient", Vector3.Up(), scene);
ambient.intensity = 0.04;
ambient.groundColor = Color3.White();

const clock = new Clock();
const audio = new GameAudio();
const house = buildHouse(scene, clock);
const notebook = new Notebook(clock, document.getElementById("note")!);
const world = new World(scene, clock, audio, house, notebook);
world.doors = house.doors.map((spec) => new Door(world, spec));
buildProps(world);
const player = new Player(world, document.getElementById("prompt")!);
world.player = player;

const figure = buildFigure(scene);
for (const mesh of figure.meshes) lightEverywhere(world.rooms, mesh);
const ghost = new Ghost(world, figure.root);
const debug = new DebugOverlay(world, ghost, document.getElementById("debug")!);

const shadows = new ShadowGenerator(1024, player.flashlight);
shadows.usePercentageCloserFiltering = true;
shadows.bias = 0.0005;
shadows.normalBias = 0.01;
for (const mesh of [...house.meshes, ...world.interactables.map((i) => i.mesh), ...figure.meshes]) {
  shadows.addShadowCaster(mesh);
}

// Grain also hides the colour banding you get in near-black scenes.
const lens = new DefaultRenderingPipeline("lens", true, scene, [player.camera]);
lens.samples = 4;
lens.grainEnabled = true;
lens.grain.intensity = 9;
lens.grain.animated = true;
lens.imageProcessing.vignetteEnabled = true;
lens.imageProcessing.vignetteWeight = 1.5;
lens.imageProcessing.vignetteColor = new Color4(0, 0, 0, 0);

// The officer's pulse follows how much has been going on.
let nextBeat = 0;
function updateHeartbeat() {
  const fear = Math.min(1, ghost.pressure);
  if (fear < 0.6 || clock.time < nextBeat) return;
  audio.heartbeat(fear);
  nextBeat = clock.time + 1.2 - 0.55 * fear;
}

function simulate(dt: number) {
  clock.update(dt);
  player.update(dt);
  for (const door of world.doors) door.update(dt);
  for (const item of world.items) item.update(dt);
  ghost.update(dt);
  updateHeartbeat();
  debug.update();
}

// The game runs only while it has the mouse: Escape or switching windows pauses everything, sound included.
let playing = false;
let ended = false;
function setPlaying(value: boolean) {
  playing = value;
  hint.hidden = playing || ended;
  player.setActive(playing);
  void (playing ? audio.resume() : audio.suspend());
}
setPlaying(false);
document.addEventListener("pointerlockchange", () => setPlaying(document.pointerLockElement === canvas));

world.frontDoor.onUse = () => {
  if (ghost.refusesExit()) {
    audio.thud(world.frontDoor.mesh.position);
    notebook.add("The front door wouldn't open");
    return;
  }
  ended = true;
  document.exitPointerLock();
  setPlaying(false);
  showReport(document.getElementById("report")!, notebook, ghost, clock.time);
};

scene.onBeforeRenderObservable.add(() => {
  if (playing) simulate(Math.min(0.25, engine.getDeltaTime() / 1000));
});

// Dev only: ?nolock plays without capturing the mouse (drag to look), for browsers that refuse pointer lock.
const noLock = import.meta.env.DEV && new URLSearchParams(location.search).has("nolock");
if (noLock) window.addEventListener("keydown", (e) => e.code === "Escape" && setPlaying(false));

canvas.addEventListener("pointerdown", () => {
  if (playing) player.throwHeld();
  else if (noLock) setPlaying(true);
  else canvas.requestPointerLock();
});

engine.runRenderLoop(() => scene.render());
window.addEventListener("resize", () => engine.resize());

// Dev-console access.
if (import.meta.env.DEV) Object.assign(window, { scene, audio, world, ghost, figure, simulate });
