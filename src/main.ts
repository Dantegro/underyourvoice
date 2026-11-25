import { Color3, Color4, ColorCurves, Constants, DefaultRenderingPipeline, Engine, HemisphericLight, Scene, SSAO2RenderingPipeline, Vector3, type AbstractMesh } from "./babylon";
import { Attic } from "./attic";
import { GameAudio } from "./audio";
import { Car } from "./car";
import { CaseFile } from "./caseFile";
import { caseNumber, rollFreely, rollFromCase } from "./caseNumber";
import { Claim } from "./claim";
import { Clock } from "./clock";
import { controls } from "./controls";
import { DebugOverlay } from "./debug";
import { buildDust } from "./dust";
import { describeVisit } from "./details";
import { Door } from "./door";
import { Figure } from "./figure";
import { Finds } from "./finds";
import { Ghost } from "./ghost";
import { Guises } from "./guise";
import { Habits } from "./habits";
import { Handset } from "./handset";
import { Heart } from "./heart";
import { buildHides } from "./hide";
import { Hints } from "./hints";
import { Hold } from "./hold";
import { buildAdditions, buildHouse } from "./house";
import { castBeamShadows, castLampShadows, castMoonShadows } from "./shadows";
import { Lesson } from "./lesson";
import { Lens, usualDetail, type Look } from "./lens";
import { Log } from "./log";
import { LostTime } from "./lostTime";
import { Menu } from "./menu";
import { Mirrors } from "./mirror";
import { Movers } from "./movers";
import { Notebook } from "./notebook";
import { buildOpenables } from "./openables";
import { buildOutside } from "./outside";
import { rollPast } from "./past";
import { Player } from "./player";
import { buildProps } from "./props";
import { Readback } from "./readback";
import { Reading } from "./reading";
import { RoomNames } from "./roomNames";
import { ScareWarning } from "./scareWarning";
import { Overhead } from "./overhead";
import { Pace } from "./pace";
import { Pictures } from "./pictures";
import { Seep } from "./seep";
import { Sight } from "./sight";
import { leaveSigns } from "./signs";
import { Statement } from "./statement";
import { read, write } from "./storage";
import { Telephone } from "./telephone";
import { Testimony } from "./testimony";
import { leaveTraces } from "./traces";
import { vary } from "./vary";
import { ViewMotion } from "./viewMotion";
import { Walkie } from "./walkie";
import { Weather, type Sky } from "./weather";
import { HouseWindow } from "./window";
import { World } from "./world";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const sensitivity = document.getElementById("sensitivity") as HTMLInputElement;
const warnScares = document.getElementById("warn-scares") as HTMLInputElement;
const aggressive = document.getElementById("aggressive") as HTMLInputElement;
const reveal = document.getElementById("reveal") as HTMLInputElement;
const details = document.getElementById("details")!;
/** For testing, and not for players: it gives things away. `?dev` in a build. */
const isDev = import.meta.env.DEV || new URLSearchParams(location.search).has("dev");
document.getElementById("dev")!.hidden = !isDev;

// Smoothing the canvas itself would do nothing: all that's ever drawn on it is the finished picture.
const engine = new Engine(canvas, false);
const scene = new Scene(engine);
scene.collisionsEnabled = true;
scene.gravity = new Vector3(0, -0.15, 0);

const ambient = new HemisphericLight("ambient", Vector3.Up(), scene);
ambient.intensity = 0.04;
ambient.groundColor = Color3.White();

const audio = new GameAudio();
// The same case number makes the same house, with the same things in it, the same ghost and the same past.
rollFromCase(1);
const clock = new Clock();
const house = buildHouse(scene, clock);
const notebook = new Notebook(clock, document.getElementById("note")!);
const world = new World(scene, clock, audio, house, notebook);
aggressive.checked = world.aggressive = isDev && read("aggressive") === "true";
world.doors = house.doors.map((spec) => new Door(world, spec));
world.windows = house.windows.map((spec) => new HouseWindow(world, spec));
buildOpenables(world);
buildProps(world);
buildHides(world);
const player = new Player(world, document.getElementById("prompt")!);
world.player = player;
world.heart = new Heart(world);
notebook.stamp = () => ({ from: player.room.name, pulse: world.heart.pulse });
notebook.nerves = () => world.heart.nerves;

rollFromCase(2);
const figure = new Figure(scene, clock);
const ghost = new Ghost(world, figure);
world.past = rollPast(ghost);
world.seep = new Seep(world);
world.statement = new Statement();
world.testimony = new Testimony(world);
world.hold = new Hold(world, ghost);
world.habits = new Habits(world, ghost);
world.claim = new Claim(world, ghost);
world.log = new Log(world);
world.lesson = new Lesson(world, ghost);
world.lost = new LostTime(world, ghost, document.getElementById("under")!);
world.reading = new Reading(world, ghost, figure);
world.telephone = new Telephone(world, ghost);
const overhead = new Overhead(world);
rollFromCase(3);
world.finds = new Finds(world, ghost, document.getElementById("read")!);
leaveTraces(world, world.past);
rollFromCase(4);
const attic = new Attic(world, ghost);
const signs = leaveSigns(world, ghost);
const movers = new Movers(world);
world.movers = movers;
world.finds.leave();
buildAdditions(house);
world.pictures = new Pictures(world, ghost);
world.guises = new Guises(world);
world.mirrors = new Mirrors(world);
const roomNames = new RoomNames(world, document.getElementById("room")!);
const scareWarning = new ScareWarning(world, ghost, document.getElementById("warning")!);
const debug = isDev ? new DebugOverlay(world, ghost, document.getElementById("debug")!) : null;
const hints = new Hints(world, document.getElementById("hint")!);
const caseFile = new CaseFile(world, document.getElementById("case")!, String(caseNumber));
rollFromCase(5);

const outdoors = scene.meshes.length;
const moon = buildOutside(scene, house.outline);
// Dev only: ?weather=storm and so on.
const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get("weather") : null;
const weather = new Weather(world, moon, ambient, (forced as Sky | null) ?? undefined);
const yard = scene.meshes.slice(outdoors).filter((m) => m.name !== "wet-glass");
world.weather = weather;
// After every other light exists, since it keeps them off the handset.
const handset = new Handset(scene, player.camera);
const walkie = new Walkie(world, ghost, document.getElementById("walkie")!, document.getElementById("comms")!, handset);
world.walkie = walkie;
world.car = new Car(world);
rollFreely();
const sight = new Sight(world, [...house.yard, ...yard, ...world.car.meshes, ...movers.yard], weather.dome);
const solid = world.interactables.map((i) => i.mesh).filter((m) => m.visibility > 0);
const opens = world.openables.flatMap((o) => o.meshes).filter((m) => m.material !== house.finishes.mark);
const casters = [...house.meshes, ...solid, ...opens, ...world.windows.flatMap((w) => w.frames), ...movers.meshes];
buildDust(scene, world, () => ({ at: player.flashlight.getAbsolutePosition(), aim: player.flashlight.getShadowDirection(), power: player.flashlight.intensity }));

// Darkens where surfaces meet, which is most of what makes things look like they're standing on the floor.
// It has to come before the rest of the lens, so it's only put on or left off at the start.
const hasCorners = read("corners") !== "false";
if (hasCorners) {
  const corners = new SSAO2RenderingPipeline("corners", scene, { ssaoRatio: 0.5, blurRatio: 1 }, [player.camera], false, Constants.TEXTURETYPE_HALF_FLOAT);
  corners.radius = 0.9;
  corners.totalStrength = 1.15;
  corners.base = 0.05;
  corners.samples = 8;
  corners.maxZ = 18;
  corners.minZAspect = 0.4;
  corners.expensiveBlur = false;
  corners.textureSamples = 2;
}

// Grain also hides the colour banding you get in near-black scenes.
const lens = new DefaultRenderingPipeline("lens", true, scene, [player.camera]);
lens.samples = hasCorners ? 1 : 2; // with them, they've already smoothed it
lens.grainEnabled = true;
lens.grain.intensity = 13; // of 255, so 5%
lens.grain.animated = true;
lens.imageProcessing.vignetteEnabled = true;
lens.imageProcessing.vignetteWeight = 1.1;
lens.imageProcessing.vignetteColor = new Color4(0, 0, 0, 0);
// Glow around bulbs, lightning and the hot middle of the beam.
lens.bloomEnabled = true;
lens.bloomThreshold = 0.62;
lens.bloomWeight = 0.32;
lens.bloomKernel = 72;
lens.bloomScale = 0.5;
// A little drained and a little warm, like a screen with its night light on low. The dark keeps some blue.
const EXPOSURE = 1.6;
lens.imageProcessing.exposure = EXPOSURE;
lens.imageProcessing.contrast = 1.1;
lens.imageProcessing.colorCurvesEnabled = true;
const curves = new ColorCurves();
const SATURATION = -8;
const DARK_BLUE = 14;
curves.globalSaturation = SATURATION;
curves.shadowsHue = 215;
curves.shadowsDensity = DARK_BLUE;
curves.midtonesHue = 26;
curves.midtonesDensity = 10;
curves.highlightsHue = 38;
curves.highlightsDensity = 19;
lens.imageProcessing.colorCurves = curves;

/** The further the house has hold of them, the more colour drains and the dark closes in. Too slow to see it happen. */
let grade = 0;
function updateGrade(dt: number) {
  const target = world.hold.stage === 3 ? 1 : 0.8 * world.hold.level;
  const before = grade;
  grade += (target - grade) * (1 - Math.exp(-dt / 12));
  if (Math.abs(grade - before) < 1e-6) return;
  lens.imageProcessing.vignetteWeight = 1.1 + 1.3 * grade;
  curves.globalSaturation = SATURATION - 16 * grade;
  curves.shadowsDensity = DARK_BLUE + 20 * grade;
}

const view = new Lens(player.camera);
player.visible = handset.visible = view.visible;

/** Milliseconds the picture goes on being drawn after a change while paused, and before asking for the mouse again. */
const STILL_DRAWS = 1500;
const TRY_AGAIN = 1400;

let readback: Readback | null = null;
let hasEntered = false;
// Using anything while dispatch gives the opening words runs the clock faster, up to the mic check, which can't be hurried.
let hurrying = false;
controls.onPress.add(({ control, down }) => {
  if (control === "use" && down && playing && walkie.isOpening) hurrying = true;
});
function simulate(dt: number) {
  if (!walkie.isOpening) hurrying = false;
  const steps = hurrying ? 6 : 1;
  for (let i = 0; i < steps; i++) clock.update(dt);
  player.update(dt);
  for (const door of world.doors) door.update(dt);
  world.frontDoor.update(dt);
  for (const window of world.windows) window.update(dt);
  for (const item of world.items) item.update(dt);
  for (const lamp of world.switches) lamp.update(dt);
  for (const openable of world.openables) openable.update(dt);
  weather.update(dt);
  movers.update(dt);
  ghost.update(dt);
  world.pictures.update();
  world.heart.update(dt);
  world.habits.update(dt);
  world.claim.update(dt);
  world.seep.update(dt);
  world.finds.update();
  world.lesson.update();
  world.lost.update();
  world.reading.update(dt);
  caseFile.update();
  hints.update();
  world.telephone.update();
  overhead.update(dt);
  attic.update(dt);
  world.hold.update(dt);
  updateGrade(dt);
  audio.insects = world.hold.stage < 2;
  if (player.enteredAt === null) audio.warm();
  if (!hasEntered && player.enteredAt !== null) {
    hasEntered = true;
    audio.score.motif(0, 0.8);
  }
  audio.score.update({ hold: world.hold.level, stage: world.hold.stage, fear: world.heart.intensity, indoors: world.isIndoors(player.position), isListening: walkie.isBusy || walkie.isTaping });
  notebook.update();
  world.testimony.update();
  walkie.update(dt);
  world.car.update(dt);
  readback?.update();
  roomNames.update();
  scareWarning.update();
  debug?.update();
}

// The game runs only while it has the mouse: Escape or switching windows pauses everything, sound included.
let playing = false;
let ended = false;
function updateDetails() {
  details.hidden = !reveal.checked;
  if (reveal.checked) details.textContent = describeVisit(world, ghost, walkie.dispatch, signs);
}
reveal.checked = isDev && read("reveal") === "true";
reveal.addEventListener("change", () => {
  updateDetails();
  write("reveal", String(reveal.checked));
});
function setPlaying(value: boolean) {
  if (value && menu.isTitle) goIn();
  playing = controls.isPlaying = value;
  if (playing || ended) menu.hide();
  else menu.show();
  // Keys only reach the game while it has the focus, which the menu took.
  if (playing) canvas.focus();
  updateDetails();
  player.setActive(playing);
  void (playing ? audio.resume() : audio.suspend());
}
document.addEventListener("pointerlockchange", () => setPlaying(document.pointerLockElement === canvas));
controls.onPause = () => {
  if (ended) return;
  if (playing && document.pointerLockElement) document.exitPointerLock();
  else if (menu.isReady && menu.hasOpened) setPlaying(!playing);
};

const menu = new Menu({
  statement: world.statement,
  audio,
  pulse: () => world.heart.pulse,
  timeOfNight: () => clock.timeOfNight(),
  onThump: (strength) => (titleBeat = Math.max(titleBeat, strength)),
  // A controller has no need of the mouse.
  play: () => (noLock || controls.isPad ? setPlaying(true) : void resume()),
  leave: () => location.reload(),
});
controls.onMenu = (press) => {
  if (!ended) return menu.press(press);
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("#report button")];
  const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
  if (press === "press") buttons[at]?.click();
  else if (press !== "back") buttons[(at + 1) % buttons.length]?.focus();
};
player.setActive(false);
updateDetails();

// The title looks at the house from the yard, with the flashlight off. What was left standing is still in there.
const doorstep = { position: player.camera.position.clone(), rotation: player.camera.rotation.clone() };
const TITLE_FROM = new Vector3(0.6, 1.45, -13.4);
const TITLE_AT = new Vector3(-5, 2.9, 0);
let titleBeat = 0;
let titleGlow = 0;
let titleTime = 0;
player.flashlightOn = false;
player.flicker.start(0);
function updateTitle(dt: number) {
  titleTime += dt;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const drift = still ? 0 : titleTime;
  player.camera.position.copyFrom(TITLE_FROM).addInPlaceFromFloats(0.35 * Math.sin(drift * 0.07), 0.05 * Math.sin(drift * 0.11), 0.25 * Math.sin(drift * 0.05));
  player.camera.setTarget(TITLE_AT);
  weather.update(dt);
  audio.warm();
  audio.score.update({ hold: 0, stage: 0, fear: 0, indoors: true, isListening: false });
  if (audio.ctx.state === "running") audio.score.title();
  titleBeat *= Math.exp(-dt / 0.17);
  titleGlow += (titleBeat - titleGlow) * (1 - Math.exp(-dt * 22));
  if (world.statement.standing.length > 0) for (const room of world.rooms) room.setBeat(titleGlow < 0.004 ? 0 : titleGlow, false);
}
function goIn() {
  player.camera.position.copyFrom(doorstep.position);
  player.camera.rotation.copyFrom(doorstep.rotation);
  for (const room of world.rooms) room.setBeat(0, false);
  player.flashlightOn = true;
  player.flicker.start(0.3);
  audio.button();
  document.getElementById("veil")!.classList.add("lift");
}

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
    audio.rattle(world.frontDoor.center);
    // Trying again during the same hold is the same event: note and scare once.
    if (ghost.holdingExitUntil === notedHold) return;
    notedHold = ghost.holdingExitUntil;
    const text = vary("note exit", ["The front door wouldn't open", "Couldn't get the front door open", "Something held the front door shut"]);
    const event = { text, kind: "exit" as const, room: "hallway" as const, weight: Infinity };
    notebook.addOnceOver(event, { after: 0.6 });
    world.heart.frighten(0.4);
    return;
  }
  if (world.lesson.wouldMiss() && !walkie.isBusy && !walkie.isOff) return walkie.say({ line: walkie.dispatch.tooSoon() });
  world.frontDoor.letOut();
};
/** They're out, or something is out in their place. */
function closeVisit(taken: boolean) {
  player.hiding?.stop();
  player.hiding = null;
  world.lost.stop();
  world.finds.putDown();
  caseFile.close();
  notebook.flush();
  const left = clock.time;
  const finish = () => {
    ended = true;
    document.exitPointerLock();
    setPlaying(false);
    reading.showReport(document.getElementById("report")!, left);
  };
  const reading: Readback = new Readback(world, ghost, walkie, finish, taken);
  readback = reading;
}
world.frontDoor.onLeft = () => {
  world.claim.stop();
  closeVisit(false);
};
world.claim.onTaken = () => closeVisit(true);

scene.onBeforeRenderObservable.add(() => {
  if (playing) simulate(Math.min(0.25, Math.max(0.001, engine.getDeltaTime() / 1000)));
});
// After everything has moved, so that shadows aren't a frame behind.
castBeamShadows(scene, player.flashlight, casters, sight);
castMoonShadows(scene, moon, casters);
castLampShadows(scene, world.rooms, casters, sight);

// Dev only: ?nolock plays without capturing the mouse (drag to look), for browsers that refuse pointer lock.
const noLock = import.meta.env.DEV && new URLSearchParams(location.search).has("nolock");
window.addEventListener("keydown", (e) => e.code === "Escape" && playing && !document.pointerLockElement && setPlaying(false));

// Mouse sensitivity, remembered between visits. 1 is the default speed.
sensitivity.value = read("sensitivity") ?? "1";
const applySensitivity = () => (player.camera.angularSensibility = 500 / (Number(sensitivity.value) || 1));
applySensitivity();
sensitivity.addEventListener("input", () => {
  applySensitivity();
  write("sensitivity", sensitivity.value);
});

const visibility = document.getElementById("visibility") as HTMLInputElement;
visibility.value = read("visibility") ?? "1";
const applyVisibility = () => (world.visibility = Number(visibility.value));
applyVisibility();
visibility.addEventListener("input", () => {
  applyVisibility();
  write("visibility", visibility.value);
});

warnScares.checked = read("warnScares") === "true";
world.warnsOfScares = warnScares.checked;
warnScares.addEventListener("change", () => {
  world.warnsOfScares = warnScares.checked;
  write("warnScares", String(warnScares.checked));
});

// The visit is made up as the page loads. At the title nothing is lost by making up another.
aggressive.addEventListener("change", () => {
  write("aggressive", String(aggressive.checked));
  if (menu.isTitle) location.reload();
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

/** Browsers refuse the mouse for a second or so after Escape, so a click that soon is tried again. */
async function resume() {
  try {
    await captureMouse();
  } catch {
    await new Promise((done) => setTimeout(done, TRY_AGAIN));
    if (!playing && !ended) await captureMouse().catch(() => {});
  }
}

canvas.addEventListener("pointerdown", () => {
  if (playing && (noLock || document.pointerLockElement)) player.throwHeld();
  else if (menu.isTitle) return;
  else if (noLock) setPlaying(true);
  else void resume();
});

const motion = new ViewMotion(world, player.camera, view, scene);

// Paused, the picture only changes when something in the menu or the window does.
let drawUntil = performance.now() + STILL_DRAWS;
const redraw = () => (drawUntil = performance.now() + STILL_DRAWS);
for (const event of ["input", "resize", "pointerlockchange"]) window.addEventListener(event, redraw, true);
document.addEventListener("visibilitychange", redraw);
document.addEventListener("visibilitychange", () => {
  if (menu.isTitle && menu.hasOpened) void (document.hidden ? audio.suspend() : audio.resume());
});
// With the mouse, losing that pauses it. A controller plays without.
window.addEventListener("blur", () => playing && !noLock && !document.pointerLockElement && setPlaying(false));
// What the ghost shows of itself is there for less time than its shaders take to compile.
const shown = [...figure.meshes, ghost.shade.mesh, ...world.mirrors.meshes];
const isLoaded = (m: AbstractMesh) => m.isReady(true);
let nextCheck = 0;
/** Frames of the whole house once its shaders are ready, behind the opening. */
let toLoad = 8;
const pace = new Pace(engine, view, () => menu.isTitle);
engine.runRenderLoop(() => {
  controls.update();
  if (ended) return;
  const began = performance.now();
  if (menu.isTitle) {
    // Asking takes a while.
    if (!menu.isReady && began > nextCheck) {
      nextCheck = began + 150;
      if (scene.meshes.every((m) => !m.isEnabled() || m.visibility === 0 || isLoaded(m)) && shown.every(isLoaded)) menu.ready();
    }
    updateTitle(Math.min(0.1, engine.getDeltaTime() / 1000));
  }
  if (!playing && !menu.isTitle && began > drawUntil) return;
  scene.render();
  // Loading is slow whatever the picture's size.
  if (!sight.isLoading) pace.drew(performance.now() - began);
  // In play too, in case they went in before it was done.
  else if (menu.isReady && toLoad-- <= 0) sight.isLoading = false;
});
window.addEventListener("resize", () => {
  engine.resize();
  view.measure();
});

/** A setting in the menu, remembered between visits. */
function remember(id: string, apply: (input: HTMLInputElement | HTMLSelectElement) => void) {
  const input = document.getElementById(id) as HTMLInputElement | HTMLSelectElement;
  const checkbox = input instanceof HTMLInputElement && input.type === "checkbox" ? input : null;
  const stored = read(id);
  if (stored !== null) {
    if (checkbox) checkbox.checked = stored === "true";
    else input.value = stored;
  }
  apply(input);
  input.addEventListener("input", () => {
    apply(input);
    write(id, String(checkbox ? checkbox.checked : input.value));
  });
}
const look = document.getElementById("look") as HTMLSelectElement;
const zoom = document.getElementById("zoom") as HTMLInputElement;
const detail = document.getElementById("detail") as HTMLInputElement;
detail.value = String(usualDetail());
const applyLook = () => view.set(look.value as Look, Number(zoom.value) || 1, Number(detail.value) || 1);
remember("look", applyLook);
remember("zoom", applyLook);
remember("detail", applyLook);
remember("motion", (input) => (motion.amount = Number(input.value)));
remember("corners", () => {});
remember("wakefulness", (input) => (world.wakefulness = Number(input.value) || 1));
remember("bright", (input) => (lens.imageProcessing.exposure = EXPOSURE * (Number(input.value) || 1)));
remember("text", (input) => document.documentElement.style.setProperty("--text", String(Number(input.value) || 1)));
remember("rate", (input) => (pace.most = Number(input.value)));
remember("volume", (input) => (audio.volume = Number(input.value)));
remember("music", (input) => (audio.score.volume = Number(input.value)));

// Dev-console access.
if (import.meta.env.DEV) Object.assign(window, { scene, sight, pace, weather, view, motion, audio, world, ghost, walkie, figure, simulate });
