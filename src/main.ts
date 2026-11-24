import { Color3, Color4, DefaultRenderingPipeline, Engine, HemisphericLight, Scene, ShadowGenerator, Vector3 } from "@babylonjs/core";
import { GameAudio } from "./audio";
import { Clock } from "./clock";
import { DebugOverlay } from "./debug";
import { describeVisit } from "./details";
import { Door } from "./door";
import { Figure } from "./figure";
import { Ghost } from "./ghost";
import { Handset } from "./handset";
import { Heart } from "./heart";
import { buildAdditions, buildHouse } from "./house";
import { castLampShadows } from "./lampShadows";
import { Log } from "./log";
import { Notebook } from "./notebook";
import { buildOutside } from "./outside";
import { rollPast } from "./past";
import { Player } from "./player";
import { buildProps } from "./props";
import { Readback } from "./readback";
import { RoomNames } from "./roomNames";
import { ScareWarning } from "./scareWarning";
import { leaveSigns } from "./signs";
import { Statement } from "./statement";
import { Testimony } from "./testimony";
import { leaveTraces } from "./traces";
import { vary } from "./vary";
import { Walkie } from "./walkie";
import { HouseWindow } from "./window";
import { World } from "./world";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const hint = document.getElementById("hint")!;
const sensitivity = document.getElementById("sensitivity") as HTMLInputElement;
const warnScares = document.getElementById("warn-scares") as HTMLInputElement;
const showControls = document.getElementById("show-controls") as HTMLButtonElement;
const reveal = document.getElementById("reveal") as HTMLInputElement;
const details = document.getElementById("details")!;

const engine = new Engine(canvas, true);
const scene = new Scene(engine);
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
world.windows = house.windows.map((spec) => new HouseWindow(world, spec));
buildProps(world);
const player = new Player(world, document.getElementById("prompt")!);
world.player = player;
world.heart = new Heart(world);
notebook.stamp = () => ({ from: player.room.name, pulse: world.heart.pulse });

const figure = new Figure(scene);
const ghost = new Ghost(world, figure);
world.past = rollPast(ghost);
world.statement = new Statement();
world.testimony = new Testimony(world);
world.log = new Log(world);
leaveTraces(world, world.past);
const signs = leaveSigns(world, ghost);
buildAdditions(house);
const roomNames = new RoomNames(world, document.getElementById("room")!);
const scareWarning = new ScareWarning(world, ghost, document.getElementById("warning")!);
const debug = new DebugOverlay(world, ghost, document.getElementById("debug")!);

const moon = buildOutside(scene);
// After every other light exists, since it keeps them off the handset.
const handset = new Handset(scene, player.camera);
const walkie = new Walkie(world, ghost, document.getElementById("walkie")!, document.getElementById("comms")!, handset);
world.walkie = walkie;
const solid = world.interactables.map((i) => i.mesh).filter((m) => m.visibility > 0);
const casters = [...house.meshes, ...solid, ...world.windows.flatMap((w) => w.frames)];
for (const [size, light] of [[2048, player.flashlight], [2048, moon]] as const) {
  const shadows = new ShadowGenerator(size, light);
  shadows.usePercentageCloserFiltering = true;
  shadows.bias = 0.0005;
  shadows.normalBias = 0.01;
  for (const mesh of casters) shadows.addShadowCaster(mesh, false);
}
castLampShadows(scene, world.rooms, casters);

// Grain also hides the colour banding you get in near-black scenes.
const lens = new DefaultRenderingPipeline("lens", true, scene, [player.camera]);
lens.samples = 4;
lens.grainEnabled = true;
lens.grain.intensity = 9;
lens.grain.animated = true;
lens.imageProcessing.vignetteEnabled = true;
lens.imageProcessing.vignetteWeight = 1.5;
lens.imageProcessing.vignetteColor = new Color4(0, 0, 0, 0);

let readback: Readback | null = null;
function simulate(dt: number) {
  clock.update(dt);
  player.update(dt);
  for (const door of world.doors) door.update(dt);
  world.frontDoor.update(dt);
  for (const window of world.windows) window.update(dt);
  for (const item of world.items) item.update(dt);
  ghost.update(dt);
  world.heart.update(dt);
  notebook.update();
  world.testimony.update();
  walkie.update(dt);
  readback?.update();
  roomNames.update();
  scareWarning.update();
  debug.update();
}

// The game runs only while it has the mouse: Escape or switching windows pauses everything, sound included.
let playing = false;
let ended = false;
function toggleControls(show: boolean) {
  hint.classList.toggle("controls", show);
  showControls.textContent = show ? "Hide controls" : "Show controls";
}
function updateDetails() {
  details.hidden = !reveal.checked;
  if (reveal.checked) details.textContent = describeVisit(world, ghost, walkie.dispatch, signs);
}
reveal.checked = localStorage.getItem("reveal") === "true";
reveal.addEventListener("change", () => {
  updateDetails();
  localStorage.setItem("reveal", String(reveal.checked));
});
showControls.addEventListener("click", () => toggleControls(!hint.classList.contains("controls")));
function setPlaying(value: boolean) {
  playing = value;
  hint.hidden = playing || ended;
  // From the first pause on, the controls are only there when asked for.
  if (playing) hint.classList.add("paused");
  toggleControls(false);
  updateDetails();
  player.setActive(playing);
  void (playing ? audio.resume() : audio.suspend());
}
setPlaying(false);
document.addEventListener("pointerlockchange", () => setPlaying(document.pointerLockElement === canvas));

// Chrome on Windows sometimes reports one huge bogus movement while the mouse is captured, which would whip the view
// around. Drops the first move after capture, and big moves far faster than the ones before them. Never more than two
// in a row, so a real flick isn't lost. Speeds are pixels per ms, so catching up after a slow frame doesn't look fast.
let firstMove = true;
let lastMoveAt = 0;
let usualSpeed = 0;
let dropped = 0;
document.addEventListener("pointerlockchange", () => {
  firstMove = true;
  usualSpeed = 0;
  dropped = 0;
});
window.addEventListener(
  "pointermove",
  (e) => {
    if (document.pointerLockElement !== canvas) return;
    const size = Math.hypot(e.movementX, e.movementY);
    const speed = size / Math.min(100, Math.max(8, e.timeStamp - lastMoveAt));
    lastMoveAt = e.timeStamp;
    const spike = size > 150 && speed > Math.max(8, usualSpeed * 8) && dropped < 2;
    // A move that also reports a button change has to get through.
    if (e.button === -1 && (firstMove || spike)) {
      if (!firstMove) dropped++;
      firstMove = false;
      e.stopImmediatePropagation();
      return;
    }
    dropped = 0;
    usualSpeed += (speed - usualSpeed) / 2;
  },
  true,
);

let notedHold = 0;
world.frontDoor.onUse = () => {
  if (ghost.refusesExit()) {
    audio.thud(world.frontDoor.center);
    // Trying again during the same hold is the same event: note and scare once.
    if (ghost.holdingExitUntil === notedHold) return;
    notedHold = ghost.holdingExitUntil;
    const text = vary("note exit", ["The front door wouldn't open", "Couldn't get the front door open", "Something held the front door shut"]);
    const event = { text, kind: "exit" as const, room: "hallway" as const, weight: Infinity };
    notebook.addOnceOver(event, { after: 0.6 });
    world.heart.frighten(0.4);
    return;
  }
  world.frontDoor.letOut();
};
world.frontDoor.onLeft = () => {
  notebook.flush();
  const left = clock.time;
  const reading: Readback = new Readback(world, ghost, walkie, () => {
    ended = true;
    document.exitPointerLock();
    setPlaying(false);
    reading.showReport(document.getElementById("report")!, left);
  });
  readback = reading;
};

scene.onBeforeRenderObservable.add(() => {
  if (playing) simulate(Math.min(0.25, engine.getDeltaTime() / 1000));
});

// Dev only: ?nolock plays without capturing the mouse (drag to look), for browsers that refuse pointer lock.
const noLock = import.meta.env.DEV && new URLSearchParams(location.search).has("nolock");
if (noLock) window.addEventListener("keydown", (e) => e.code === "Escape" && setPlaying(false));

// Mouse sensitivity, remembered between visits. 1 is the default speed.
sensitivity.value = localStorage.getItem("sensitivity") ?? "1";
const applySensitivity = () => (player.camera.angularSensibility = 1000 / (Number(sensitivity.value) || 1));
applySensitivity();
sensitivity.addEventListener("input", () => {
  applySensitivity();
  localStorage.setItem("sensitivity", sensitivity.value);
});

const visibility = document.getElementById("visibility") as HTMLInputElement;
const visibilityValue = document.getElementById("visibility-value")!;
visibility.value = localStorage.getItem("visibility") ?? "1";
const applyVisibility = () => {
  world.visibility = Number(visibility.value);
  visibilityValue.textContent = `${world.visibility.toFixed(1)}×`;
};
applyVisibility();
visibility.addEventListener("input", () => {
  applyVisibility();
  localStorage.setItem("visibility", visibility.value);
});

warnScares.checked = localStorage.getItem("warnScares") === "true";
world.warnsOfScares = warnScares.checked;
warnScares.addEventListener("change", () => {
  world.warnsOfScares = warnScares.checked;
  localStorage.setItem("warnScares", String(warnScares.checked));
});

/** Asks for raw movement, without Windows' mouse acceleration. Not every system has it. */
async function captureMouse() {
  try {
    await canvas.requestPointerLock({ unadjustedMovement: true });
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "NotSupportedError")) throw error;
    await canvas.requestPointerLock();
  }
}

canvas.addEventListener("pointerdown", () => {
  if (playing) player.throwHeld();
  else if (noLock) setPlaying(true);
  else void captureMouse();
});

engine.runRenderLoop(() => scene.render());
window.addEventListener("resize", () => engine.resize());

// Dev-console access.
if (import.meta.env.DEV) Object.assign(window, { scene, audio, world, ghost, walkie, figure, simulate });
