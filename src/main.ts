import { Color3, Color4, Engine, HemisphericLight, Scene, ShadowGenerator, Vector3 } from "@babylonjs/core";
import { GameAudio } from "./audio";
import { Clock } from "./clock";
import { DebugOverlay } from "./debug";
import { Door } from "./door";
import { buildFigure } from "./figure";
import { Ghost } from "./ghost";
import { buildHouse, lightEverywhere } from "./house";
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
const world = new World(scene, clock, audio, house);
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

function simulate(dt: number) {
  clock.update(dt);
  player.update(dt);
  for (const door of world.doors) door.update(dt);
  for (const item of world.items) item.update(dt);
  ghost.update(dt);
  debug.update();
}

// Nothing happens until the player clicks in.
let started = false;
scene.onBeforeRenderObservable.add(() => {
  if (started) simulate(Math.min(0.25, engine.getDeltaTime() / 1000));
});

canvas.addEventListener("pointerdown", () => {
  if (document.pointerLockElement === canvas) {
    player.throwHeld();
    return;
  }
  started = true;
  void audio.resume();
  canvas.requestPointerLock();
});
document.addEventListener("pointerlockchange", () => {
  hint.hidden = document.pointerLockElement === canvas;
});

engine.runRenderLoop(() => scene.render());
window.addEventListener("resize", () => engine.resize());

// Dev-console access.
if (import.meta.env.DEV) Object.assign(window, { scene, audio, world, ghost, figure, simulate });
