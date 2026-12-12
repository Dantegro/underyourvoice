import { Color3, ColorCurves, Constants, DefaultRenderingPipeline, Engine, AbstractEngine, HemisphericLight, ImageProcessingConfiguration, Scene, SSAO2RenderingPipeline, Vector3, type Texture, type AbstractMesh } from "./babylon";
import { isMotel, isRoadside, isStation, site } from "./site";
import { FRONT_DOOR, PUMPS } from "./stationSpots";
import { buildAtticPane } from "./attic";
import { Bumps } from "./bumps";
import { GameAudio } from "./audio";
import { spelledOut } from "./speech";
import { Calling } from "./calling";
import { Car } from "./car";
import { CaseFile } from "./caseFile";
import { caseNumber, DEV_ASKS, hasChild, rollFreely, rollFromCase, startPlay } from "./caseNumber";
import { buildSheets, Child } from "./child";
import { Claim } from "./claim";
import { Clock, Flicker } from "./clock";
import { controls } from "./controls";
import { DebugOverlay } from "./debug";
import { desktop, isDemo } from "./desktop";
import { DevTools } from "./devTools";
import { drawAgain, drawnShare, drawNow, drawSome } from "./drawn";
import { buildDust } from "./dust";
import { Air } from "./air";
import { Door } from "./door";
import { Figure } from "./figure";
import { addFlaws } from "./flaws";
import { Finds } from "./finds";
import { FlashCamera } from "./flashCamera";
import { Ghost } from "./ghost";
import { Guises } from "./guise";
import { Habits } from "./habits";
import { buildGlare } from "./glare";
import { Grip } from "./grip";
import { Handset } from "./handset";
import { OwnBody } from "./ownBody";
import { Heart } from "./heart";
import { buildHides } from "./hide";
import { Hints } from "./hints";
import { Hold, type Stage } from "./hold";
import { Taken } from "./taken";
import { buildAdditions, buildHouse, lampReaching } from "./house";
import { Keepsakes } from "./keepsakes";
import { forgetVisit, Keeping, keptVisit, leftAs } from "./kept";
import { castBeamShadows, castLampShadows, castMoonShadows } from "./shadows";
import { allowEveryLight, buildSpills } from "./spill";
import { Leading } from "./leading";
import { Lesson } from "./lesson";
import { CURVE_AT, Lens, usualDetail } from "./lens";
import { Log } from "./log";
import { LostTime } from "./lostTime";
import { Shift } from "./shift";
import { Menu } from "./menu";
import { Movers } from "./movers";
import { END_DOOR_NAME } from "./motel";
import { EndDoor } from "./endRoom";
import { MotelLife } from "./motelLife";
import { buildUnitDoors } from "./unitDoors";
import { Notebook } from "./notebook";
import { buildOpenables } from "./openables";
import { buildOutside } from "./outside";
import { rollPast } from "./past";
import { Person } from "./person";
import { Player } from "./player";
import { buildProps, physicsOf } from "./props";
import { Readback } from "./readback";
import { Reading } from "./reading";
import { Rehearsal } from "./rehearsal";
import { prepareLandings } from "./bounce";
import { bakeLampBounce, recolourLampBounce } from "./lampBounce";
import { giveSurfaces, surfacesOn } from "./surface";
import { isPhysicsRunning, startPhysics, stepPhysics } from "./physics";
import { Fog } from "./fog";
import { StoppedClocks } from "./stopped";
import { dropFlashlight, LeftInside } from "./leftInside";
import { Stethoscope } from "./stethoscope";
import { loadModels } from "./models";
import { buildClutter, layMotel } from "./clutter";
import { filedName, isFirstVisit, record } from "./endings";
import { Recorder } from "./recorder";
import { RoomNames } from "./roomNames";
import { Overhead } from "./overhead";
import { Pace, SHARES } from "./pace";
import { Pictures } from "./pictures";
import { Seep } from "./seep";
import { Residual } from "./residual";
import { Ride } from "./ride";
import { Settling } from "./settling";
import { Sight } from "./sight";
import { leaveSigns } from "./signs";
import { Statement, stoppedAt } from "./statement";
import { read, write } from "./storage";
import { Telephone } from "./telephone";
import { Testimony } from "./testimony";
import { leaveTraces } from "./traces";
import { dressRooms, fileCards, MotelCase } from "./motelCase";
import { Records } from "./records";
import { Fuses } from "./fuses";
import { ShopBell } from "./shopBell";
import { Pumps } from "./pumps";
import { GarageCar } from "./garageCar";
import { leaveGarageFinds } from "./garageFinds";
import { Welfare } from "./welfare";
import { buildRoomPhones } from "./roomPhones";
import { vary } from "./vary";
import { ViewMotion } from "./viewMotion";
import { Walkie } from "./walkie";
import { fogFollowsOutline, moonFollowsOutline, Weather, type Sky } from "./weather";
import { Tracks } from "./tracks";
import { HouseWindow } from "./window";
import { World } from "./world";
import { Mirror } from "./mirror";
import { Pursuit } from "./pursuit";
import { Channel, signOf } from "./channel";
import { GuestRadio } from "./guestRadio";
import { CARRIED, MOST_PLAYERS, together } from "./together";
import { TITLE_FROM } from "./yard";

/** Where loading has got to, for the scripts that time it (`load.mjs`). */
const mark = (phase: string) => performance.mark(`load:${phase}`);
mark("modules");
// What's being made, said under the opening, and a line for how much of the load is done: it was a word pulsing on black for
// as long as it took. Each share is how far through a load that phase starts, from timed loads (`load.mjs`, 2026-12-11).
const loadCue = document.getElementById("cue")!;
const loadLine = document.createElement("div");
loadLine.style.cssText = "width: 200px; height: 1px; margin: 16px auto 0; background: #2a2823;";
const loadDone = document.createElement("div");
loadDone.style.cssText = "height: 100%; width: 0; background: #8a8274; transition: width 0.5s;";
loadLine.append(loadDone);
loadCue.after(loadLine);
const placeName = isMotel ? "motel" : isStation ? "garage" : "house";
const showLoad = (words: string, share: number) => {
  loadCue.textContent = words;
  loadDone.style.width = `${Math.round(share * 100)}%`;
};
/**
 * The next phase said, and the page let draw it: building is all one stretch otherwise, and nothing shows until it's done.
 * Only just before the case's chance is set again (`rollFromCase`), so nothing that runs meanwhile can take from it.
 */
async function loading(phase: string, words: string, share: number) {
  mark(phase);
  showLoad(words, share);
  // A frame to draw it in. A window out of sight draws none, so not for long.
  await new Promise<void>((done) => {
    const late = setTimeout(done, 100);
    requestAnimationFrame(() => setTimeout(() => (clearTimeout(late), done())));
  });
}
showLoad(`Building the ${placeName}`, 0.05);
const canvas = document.getElementById("game") as HTMLCanvasElement;
const sensitivity = document.getElementById("sensitivity") as HTMLInputElement;
/** For testing, and not for players: it gives things away. `?dev` in a build. */
// The public demo is the whole game, and only leaves out the testing settings that ?dev shows in a build.
const isDev = import.meta.env.DEV || (!isDemo && new URLSearchParams(location.search).has("dev"));
/** In somebody else's house: their game runs it, and this one shows it (notes/multiplayer.md). */
const isGuest = together.role === "guest";
document.getElementById("dev")!.hidden = !isDev;

// Smoothing the canvas itself would do nothing: all that's ever drawn on it is the finished picture.
const engine = new Engine(canvas, false);
if (engine.webGLVersion < 2) throw new Error("WebGL 2 is needed");
// Babylon drops what's left of a move after a hit when it's shorter than ten of these (in the body's own size), and the floor is
// hit every frame: at 0.001, a step under 3 mm a frame went nowhere, so crouching slowly stopped dead at a high frame rate and
// sliding along a wall at a slant came to almost nothing. Read through `AbstractEngine`, which `Bumps` follows.
AbstractEngine.CollisionsEpsilon = 0.0002;
const bumps = new Bumps();
Scene.CollisionCoordinatorFactory = () => bumps;
const scene = new Scene(engine);
scene.collisionsEnabled = true;
// Babylon would look for what's under the mouse at every click. The game looks for itself.
scene.skipPointerMovePicking = scene.skipPointerDownPicking = scene.skipPointerUpPicking = true;
scene.gravity = new Vector3(0, -0.15, 0);

const ambient = new HemisphericLight("ambient", Vector3.Up(), scene);
ambient.intensity = 0.04;
ambient.groundColor = Color3.White();

const audio = new GameAudio();
// Whose voice is whose on the radio, playing together (`officerVoice`).
audio.seat = together.seat;
// The same case number makes the same house, with the same things in it, the same ghost and the same past.
mark("engine");
await loadModels();
await loading("models", `Building the ${placeName}`, 0.2);
rollFromCase(1);
const clock = new Clock();
const house = buildHouse(scene, clock);
mark("house");
fogFollowsOutline(house.outline);
moonFollowsOutline(house.outline);
const notebook = new Notebook(clock, document.getElementById("note")!);
const world = new World(scene, clock, audio, house, notebook);
world.doors = house.doors.map((spec) => (spec.name === END_DOOR_NAME ? new EndDoor(world, spec) : new Door(world, spec)));
world.windows = house.windows.map((spec) => new HouseWindow(world, spec));
world.fog = new Fog(world, world.windows);
buildOpenables(world);
buildProps(world);
buildHides(world);
// Solid only some of the time.
for (const mesh of [...world.doors.map((d) => d.mesh), world.frontDoor.mesh, ...world.openables.map((o) => o.barrier)]) bumps.toggling.add(mesh);
const player = new Player(world, document.getElementById("prompt")!);
world.player = player;
if (isMotel) world.unitDoors = buildUnitDoors(world);
world.heart = new Heart(world);
// Only their own heart, and their own legs: a guest's stand-in has neither (`pursuit.ts`).
world.heart.onFright = (scare, fright, from) => player.collapse.frightened(scare, fright, from);
notebook.stamp = () => ({ from: player.room.name, pulse: world.heart.pulse });
notebook.nerves = () => world.heart.nerves;

await loading("furnish", "Furnishing it", 0.27);
rollFromCase(2);
const figure = new Figure(scene, clock);
const ghost = new Ghost(world, figure);
// What the body reacts to is the ghost: some of it in view (`collapse.ts`).
player.collapse.figureSeen = () => figure.root.isEnabled() && player.canSee(figure.head);
world.past = rollPast(ghost, filedName());
figure.cast(world.past, ghost.haunting.name, hasChild);
// Who it was, from a part of the case of its own, so the house's rolls are untouched. A guest's game makes the same.
world.person = new Person(world, ghost, world.past);
figure.carry(world.person.carries);
// How much of the flashlight is on a point: inside its cone, nearer brighter, and nothing with it off or stuttered out.
figure.glint = (at) => {
  const { player } = world;
  if (!player.flashlightOn) return 0;
  const light = player.flashlight;
  const to = at.subtract(light.getAbsolutePosition());
  const far = to.length();
  const along = Vector3.Dot(to.scaleInPlace(1 / far), light.transformedDirection ?? light.direction);
  const edge = Math.cos(light.angle / 2);
  const inside = Math.max(0, Math.min(1, (along - edge) / (1 - edge) * 3));
  return inside * player.flicker.level / (1 + 0.06 * far * far);
};
world.seep = new Seep(world);
// A visit taken up again is built from the statement it was built from.
world.statement = new Statement(keptVisit()?.built);
world.testimony = new Testimony(world);
world.hold = new Hold(world, ghost);
world.taken = new Taken(world, ghost);
world.habits = new Habits(world, ghost);
world.claim = new Claim(world, ghost);
world.log = new Log(world);
world.lesson = new Lesson(world, ghost);
world.lost = new LostTime(world, ghost, document.getElementById("under")!);
world.shift = new Shift(world);
world.reading = new Reading(world, ghost, figure);
const stoppedClocks = new StoppedClocks(world, stoppedAt(), house.solids.filter((m) => m.name === "clock").map((m) => m.position.clone()));
world.telephone = new Telephone(world, ghost);
if (isMotel) world.roomPhones = buildRoomPhones(world, ghost);
rollFromCase(9);
const overhead = new Overhead(world, ghost);
rollFromCase(3);
world.finds = new Finds(world, ghost, document.getElementById("read")!);
leaveTraces(world, world.past);
if (isMotel) {
  world.motelCase = new MotelCase(world);
  fileCards(world);
  dressRooms(world);
} else {
  world.records = new Records(world);
  if (!isFirstVisit) world.welfare = new Welfare(world);
}
rollFromCase(4);
// The motel's and the garage's roofs are flat, with no attic in them.
if (!isRoadside) buildAtticPane(scene);
leaveSigns(world, ghost);
const movers = new Movers(world);
world.movers = movers;
// After the traces, which it keeps clear of, and before the papers, which keep clear of it.
world.fuses = new Fuses(world);
if (isStation) {
  world.shopBell = new ShopBell(world);
  world.pumps = new Pumps(world);
  world.garageCar = new GarageCar(world);
}
if (isMotel) world.motel = new MotelLife(world, ghost);
world.finds.leave();
// After the papers, so that what's kept of them by their place in the list stays where it was.
if (isStation) leaveGarageFinds(world);
// That takes more rolls the more earlier visits left standing.
rollFromCase(6);
addFlaws(world);
buildAdditions(house);
world.pictures = new Pictures(world, ghost);
world.guises = new Guises(world);
const roomNames = new RoomNames(world, document.getElementById("room")!);
const debug = isDev ? new DebugOverlay(world, ghost, document.getElementById("debug")!, document.getElementById("details")!) : null;
// Only ever on the dev server: a build leaves all of it out.
const devTools = import.meta.env.DEV ? new DevTools(world, ghost, figure) : null;
const hints = new Hints(world, document.getElementById("hint")!);
// A visit left in the middle, in this house, to be taken up again as they go in.
const leftVisit = keptVisit();
const keeping = new Keeping(world, ghost);
keeping.hints = hints;
const caseFile = new CaseFile(world, document.getElementById("case")!, String(caseNumber));
layMotel(world);
rollFromCase(7);
world.keepsakes = new Keepsakes(world);
world.recorder = new Recorder(world, ghost, document.getElementById("reel")!);
rollFromCase(11);
Stethoscope.build(world, ghost);
buildClutter(world);
rollFromCase(10);
world.camera = new FlashCamera(world, figure);
world.calling = new Calling(world, ghost, document.getElementById("ask")!);
world.leading = new Leading(world, ghost);
const creaks = new Settling(world, ghost);
const residual = new Residual(world, ghost);
const sheets = (world.sheets = buildSheets(world));
if (hasChild) world.child = new Child(world, ghost, sheets);
// Last of the items, and the rolls it takes only after a visit that ended taken are followed by starting again from the case
// number. Playing together, items are known by their place in the list (`mirror.ts`), and only this one depends on the machine.
if (record().at(-1)?.ending === "taken") dropFlashlight(world, world.statement.leftIn);
await loading("contents", "Making the yard", 0.29);
rollFromCase(5);

const outdoors = scene.meshes.length;
const moon = buildOutside(scene, house.outline);
// Dev only: ?weather=storm and so on.
const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get("weather") : null;
const weather = new Weather(world, moon, ambient, (forced as Sky | null) ?? undefined);
const yard = scene.meshes.slice(outdoors).filter((m) => m.name !== "wet-glass");
world.weather = weather;
world.tracks = new Tracks(world);
movers.takeDownSwingIn(weather.strongestWind);
// After every other light exists, since it keeps them off the handset.
const handset = new Handset(scene, player.camera, signOf(together.seat));
const grip = new Grip(scene, player.camera, handset);
// A guest's walkie-talkie is theirs to use (`guestRadio.ts`): this one, the host's kind, talks to nobody in their game.
const walkie = isGuest ? new Walkie(world, ghost, document.createElement("div"), document.createElement("div"), handset) : new Walkie(world, ghost, document.getElementById("walkie")!, document.getElementById("comms")!, handset);
world.walkie = walkie;
const guestRadio = isGuest ? new GuestRadio(world, handset, document.getElementById("walkie")!, document.getElementById("comms")!) : null;
world.handheld = guestRadio;
world.car = new Car(world);
rollFreely();
await loading("car", "Making the car", 0.4);
// The drive there, in that car. Made with the rest so that its shaders are worked out with theirs.
const ride = new Ride(world, ghost, document.getElementById("prompt")!);
const outdoorMeshes = [...house.yard, ...yard, ...world.car.meshes, ...movers.yard];
const sight = new Sight(world, outdoorMeshes, weather.dome);
// After the handset, which keeps the lights there were then off itself: this one only lights what's outdoors anyway.
weather.skyFill = new HemisphericLight("sky fill", Vector3.Up(), scene);
weather.skyFill.includedOnlyMeshes = outdoorMeshes;
weather.update(0);
const solid = world.interactables.map((i) => i.mesh).filter((m) => m.visibility > 0);
const opens = world.openables.flatMap((o) => o.meshes).filter((m) => m.material !== house.finishes.mark);
const casters = [...house.meshes, ...solid, ...opens, ...world.windows.flatMap((w) => w.frames), ...movers.meshes];
// The moon only gets into rooms with windows, and the hallway by the front door. What's in the others and stays there has no
// moon shadow anybody could see, and moving would have the whole house drawn again. Their walls and ceilings stay, so it
// can't get anywhere it couldn't before.
const moonLit = new Set([house.rooms.hallway, ...house.windows.map((w) => w.room)]);
const staysPut = new Set<AbstractMesh>([...world.doors.map((d) => d.mesh), ...opens, ...world.rooms.flatMap((r) => r.fittings)]);
const unseenByMoon = new Map<AbstractMesh, boolean>();
for (const room of world.rooms) for (const mesh of [...room.light.includedOnlyMeshes, ...room.fittings]) unseenByMoon.set(mesh, (unseenByMoon.get(mesh) ?? true) && !moonLit.has(room));
const moonCasters = casters.filter((m) => !(unseenByMoon.get(m) && !["detail-wall", "ceiling"].includes(m.name) && (m.isWorldMatrixFrozen || staysPut.has(m))));
// One, filled in each time, since the dust and the glare both ask every frame.
const beam = { at: Vector3.Zero(), aim: Vector3.Zero(), power: 0 };
const torch = () => {
  beam.at = player.flashlight.getAbsolutePosition();
  beam.aim = player.beamAim();
  beam.power = player.flashlight.intensity;
  return beam;
};
const air = new Air(world, ghost);
buildDust(scene, world, torch, () => air.sources, moon);
const glare = buildGlare(scene, torch);
// Their own body, seen looking down: in the world and lit as the room is, so made with the rest of what's in it.
const body = new OwnBody(world, player);
mark("outside");

/** What quality was chosen when the page loaded. Shadows' sizes and contact shadows go by it, and change from the next visit. */
const startQuality = read("quality") ?? "balanced";
const isBest = startQuality === "best";

// Darkens where surfaces meet, which is most of what makes things look like they're standing on the floor.
// It has to come before the rest of the lens, so it's only put on or left off at the start.
// "auto" is off on fast and full otherwise. "low" works it out on fewer pixels.
const cornersChoice = read("corners") ?? "auto";
const hasCorners = cornersChoice === "auto" ? startQuality !== "fast" : cornersChoice !== "off";
const CORNERS_STRENGTH = 0.95;
/** The setting's share of that. */
let cornersSetting = 1;
/**
 * How much less where they meet darkens a dark room seen by the flashlight alone. It's the light that comes from all round
 * that corners keep out, and the beam's comes straight from their hand: darkened as much, what it lit looked dirty.
 */
const TORCH_SPARES = 0.45;
let corners: SSAO2RenderingPipeline | null = null;
if (hasCorners) {
  const ratio = cornersChoice === "low" ? 0.35 : 0.5;
  corners = new SSAO2RenderingPipeline("corners", scene, { ssaoRatio: ratio, blurRatio: ratio }, [player.camera], false, Constants.TEXTURETYPE_HALF_FLOAT);
  corners.radius = 0.9;
  corners.totalStrength = CORNERS_STRENGTH;
  corners.base = 0.05;
  corners.samples = 16; // with fewer, its shader reads past the end of them
  corners.maxZ = 18;
  corners.minZAspect = 0.4;
  // The cheap one leaves smudges on plain walls.
  corners.expensiveBlur = true;
}

// Grain also hides the colour banding you get in near-black scenes.
const lens = new DefaultRenderingPipeline("lens", true, scene, [player.camera]);
// Without the corners, edges are smoothed by drawing several samples of each pixel. With them, that would be of all the
// extra pictures they need too, which cost a sixth of the frame on a laptop's graphics, so edges are smoothed afterwards.
lens.samples = hasCorners ? 1 : 2;
lens.fxaaEnabled = hasCorners;
lens.grainEnabled = true;
// Of 255 at its most. 23 while it was laid evenly over the middle tones; the bent lens's (`lens.ts`) is most in the dark,
// where 23 drowned what little was there.
const GRAIN = 14;
lens.grain.intensity = GRAIN;
lens.grain.animated = true;
let hasGrain = true;
// No vignette here: the bent lens has the one (`dark`), which the house's hold closes further. Both together darkened the
// corners twice, in two different curves.
// Glow around bulbs, lightning and the hot middle of the beam.
lens.bloomEnabled = true;
// Only the brightest glow (bulbs, the beam up close), and those a little more than the rest did.
lens.bloomThreshold = 0.78;
lens.bloomWeight = 0.3;
/** Wider on best. Set with the quality. */
const BLOOMS = { best: 72, other: 48 };
lens.bloomScale = 0.5;
// A little drained and a little yellow-green, like a screen of the eighties with its night light on low. The dark keeps some blue.
// The picture's curve is our own in ACES's place (`CURVE_AT` in `lens.ts`), fitted at this exposure. The tint below goes on after it.
const EXPOSURE = CURVE_AT;
lens.imageProcessing.toneMappingEnabled = true;
lens.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
lens.imageProcessing.exposure = EXPOSURE;
lens.imageProcessing.contrast = 1;
lens.imageProcessing.colorCurvesEnabled = true;
// Under the grain, so that the steps in the near-black, where most of the night is, are broken up even with it turned off.
lens.imageProcessing.ditheringEnabled = true;
// Materials listen to the scene's settings, and every change (exposure follows the eyes every frame) had all of them checked
// again: a fifth of the processor while walking. The lens does all of it after, so they get settings of their own that
// never change and give the same shaders.
const settled = new ImageProcessingConfiguration();
settled.applyByPostProcess = true;
const settle = () => {
  for (const material of scene.materials) {
    const m = material as { imageProcessingConfiguration?: ImageProcessingConfiguration };
    if (m.imageProcessingConfiguration === scene.imageProcessingConfiguration) m.imageProcessingConfiguration = settled;
  }
};
settle();
// Materials take the scene's after they're added, so they're moved once they have.
scene.onNewMaterialAddedObservable.add(() => void Promise.resolve().then(settle));
const curves = new ColorCurves();
// Warmer than it was (2026-11-28: saturation -8, blue in the dark 14, middle tones 44 at 11): the user's yellow-green is kept
// in the light, and the middle has more of a lamp's amber.
// A little richer than the source since 2026-12-11 (was -2): lit rooms read as one mud colour, olive paper, brown wood and
// amber light all drained toward each other. The bulbs stay warm; what they light keeps its own colour under them.
const SATURATION = 5;
const DARK_BLUE = 5;
curves.globalSaturation = SATURATION;
curves.shadowsHue = 215;
curves.shadowsDensity = DARK_BLUE;
// Near neutral above the dark (2026-12-11, was 8 and 21): the colour is the lights' own, warm bulbs against a cold moon, not
// the lens's. A yellow over every highlight read as the tape filter half the genre wears.
curves.midtonesHue = 38;
curves.midtonesDensity = 0;
curves.highlightsHue = 50;
curves.highlightsDensity = 2;
lens.imageProcessing.colorCurves = curves;

/** The further the house has hold of them, the more colour drains and the dark closes in. Too slow to see it happen. */
let grade = 0;
/**
 * Eyes take time to change (reworked 2026-11-28). A light coming on is too bright for a moment, and used to the dark a while
 * they see more in it, slowly. Never the other way: leaving the light used to darken the whole picture for ten seconds, which
 * looked like the dark room going darker the moment they walked into it. What they're in counts by where they are and not
 * where they look: a lit room's lamp by how near it is, through an open way into their room, as much as it's open. So
 * nothing changes at a doorway, or with turning round. `level` is roughly how much light they're in, as a logarithm.
 */
let used = NaN;
let usedDark = NaN;
let beamSeen = 0;
/** Seconds for what the beam lands on to count. */
const BEAM_SEEN = 3;
let brightSetting = 1;
/** How used to the dark, or dazzled, their eyes are: a factor on the exposure. */
let eyes = 1;
/** Seconds for eyes to catch up with more light (the dazzle), and to get used to the dark, either way. */
const BRIGHTENS = 0.7;
const ADAPTS = 4;
/** The most a light coming on dazzles, and how much more they see when they've been in the dark a while. */
const DAZZLE = 1.22;
const NIGHT_EYES = 0.5;
/** How much light they have to be used to already for more not to dazzle them, as a logarithm: a little under a lit room's. */
const LIT_ENOUGH = Math.log(0.35);
const ways = house.links.map((link) => ({ link, door: world.doors.find((d) => d.spec === link) }));
/** How much light from lamps reaches where they are, from their own room's and those open to it. */
function lampLight(at: Vector3) {
  const here = world.isIndoors(at) ? world.player.room : null;
  let most = 0;
  for (const room of world.rooms) {
    if (room.shining <= 0) continue;
    let open = room === here ? 1 : 0;
    if (here && room !== here)
      for (const { link, door } of ways) if (link.rooms.includes(room) && link.rooms.includes(here)) open = Math.max(open, door ? Math.min(1, door.gap * 1.5) : 1);
    if (open > 0) most = Math.max(most, open * room.shining * lampReaching(Vector3.Distance(at, room.light.position)) * room.sends(at.subtract(room.light.position)));
  }
  return Math.min(1.5, most);
}
function updateEyes(dt: number) {
  const { player } = world;
  const at = player.camera.globalPosition;
  // The flashlight only counts by what it lights: pointed at the sky, nothing comes back to their eyes, and the night stays
  // as dark as it was. Slowly: eyes don't change with where a beam is pointed. Off, it's gone at once.
  if (!player.flashlightOn) beamSeen = 0;
  beamSeen += (player.beamLanding - beamSeen) * (1 - Math.exp(-dt / BEAM_SEEN));
  const beam = beamSeen;
  const lamp = lampLight(at);
  let level = 0.03 + 0.55 * beam + 0.6 * weather.flash + lamp;
  // In steps, set only when the step changes, so it's not set again every frame for nothing.
  const cornersNow = CORNERS_STRENGTH * cornersSetting * (1 - TORCH_SPARES * Math.round(10 * beam * Math.max(0, 1 - 2 * lamp)) / 10);
  if (corners && corners.totalStrength !== cornersNow) corners.totalStrength = cornersNow;
  if (!world.isIndoors(at)) level += 0.25 * (moon.intensity / 1.4);
  const now = Math.log(level);
  if (Number.isNaN(used)) used = now;
  used += (now - used) * (1 - Math.exp(-dt / (now > used ? BRIGHTENS : ADAPTS)));
  // The beam is a small part of what they see, so with it they stay mostly used to the dark around it.
  const dark = Math.log(level - 0.25 * beam);
  if (Number.isNaN(usedDark)) usedDark = dark;
  usedDark += (dark - usedDark) * (1 - Math.exp(-dt / ADAPTS));
  // Only light out of the dark dazzles. Opening a lit room's door onto a lit hall raised the level too, where its lamp was
  // nearer, and the whole picture brightened half a second after the door had swung (2026-11-29).
  const dazzle = Math.min(Flicker.isGentle ? 1.06 : DAZZLE, Math.max(1, Math.exp(0.3 * (Math.min(now, LIT_ENOUGH) - Math.min(used, LIT_ENOUGH)))));
  const night = 1 + NIGHT_EYES * Math.exp(-Math.exp(usedDark) / 0.3);
  // In steps too small to see.
  eyes = Math.round(dazzle * night * 200) / 200;
  lens.imageProcessing.exposure = EXPOSURE * brightSetting * eyes;
}

function updateGrade(dt: number) {
  // The picture takes the radio's interference: what gets into the one gets into the other.
  view.interference = (world.handheld ?? world.walkie).interference;
  view.isGentle = Flicker.isGentle;
  view.time = world.clock.time;
  const target = world.hold.stage === 3 ? 1 : 0.8 * world.hold.level;
  const before = grade;
  grade += (target - grade) * (1 - Math.exp(-dt / 12));
  if (Math.abs(grade - before) < 1e-6) return;
  view.closing = grade;
  curves.globalSaturation = SATURATION - 16 * grade;
  curves.shadowsDensity = DARK_BLUE + 20 * grade;
}

const view = new Lens(player.camera);
player.visible = handset.visible = grip.visible = view.visible;
ghost.onScreen.bend = (x, y) => view.shownAt(x, y);
// Before the bent lens, grain is blown up in the middle and split into colours by the fringe, so then it goes on after it.
const placeGrain = (isBent: boolean) => {
  lens.grainEnabled = hasGrain && !isBent;
  view.grain = hasGrain ? GRAIN : 0;
};
view.onBend = placeGrain;

/** Milliseconds the picture goes on being drawn after a change while paused, and before asking for the mouse again. */
const STILL_DRAWS = 1500;
const TRY_AGAIN = 1400;

let readback: Readback | null = null;
/** When they came out, for what's put on the record. */
let closedAt = 0;
/** Gone (quit, closed) while dispatch read it back: what it came to is put on the record now, or it never would be. */
const fileIfGone = () => readback && !ended && readback.file(closedAt);
let hasEntered = false;
// Using anything while dispatch gives the opening words runs the clock faster, up to the mic check, which can't be hurried.
// On the dev server it skips all of what's said before going in.
let hurrying = false;
controls.onPress.add(({ control, down }) => {
  if (control !== "use" || !down || !playing) return;
  if (import.meta.env.DEV) walkie.skipIntro();
  // Not in the car: there it's the door, or nothing, and a curious first press cut the drive to a gabble.
  else if (walkie.isOpening && !ride.isOn) hurrying = true;
});
/**
 * In somebody else's house: only what's theirs, and what's drawn of what the host's game sends. The ghost, the house's own
 * doings, dispatch and the clock that counts are all the host's.
 */
function simulateGuest(dt: number) {
  clock.update(dt);
  if (ride.isOn) return simulateRide(dt);
  player.update(dt);
  body.update(dt);
  for (const door of world.doors) door.update(dt);
  // The front door's own doings are the host's (who's leaving, when it shuts): here it only goes where it's said to be.
  world.car.showLeaving();
  world.frontDoor.lead(dt);
  // Shut on them in the host's game, it isn't solid to them while they're in it here.
  world.frontDoor.letThrough();
  for (const window of world.windows) window.update(dt);
  world.fog.update(dt);
  air.update(dt);
  for (const openable of world.openables) openable.update(dt);
  for (const item of world.items) item.lead(dt);
  for (const lamp of world.switches) lamp.update(dt);
  for (const door of world.unitDoors) door.update();
  world.motel?.show();
  // A lamp's filament warms and cools with the frames: without this every lamp was on and none gave any light.
  for (const room of world.rooms) room.updateGlow(dt);
  weather.update(dt);
  world.heart.update(dt);
  world.lost.update();
  // What they're reading is put down when they walk off from it, or get in somewhere, as the host's is.
  world.finds.update();
  caseFile.update();
  guestRadio?.update(dt);
  // For what's shown of it while hidden.
  walkie.isOff = guestRadio?.isOff ?? false;
  hints.update();
  updateGrade(dt);
  updateEyes(dt);
  audio.insects = world.hold.stage < 2;
  if (!hasEntered && player.enteredAt !== null) {
    hasEntered = true;
    audio.score.motif(0, 0.8);
  }
  audio.score.update({ hold: world.hold.level, stage: world.hold.stage, fear: world.heart.intensity, indoors: world.isIndoors(player.position), isListening: false, released: false });
  notebook.update();
  roomNames.update();
  mirror.update(dt);
  debug?.update();
}

/**
 * In the car on the way there (`ride.ts`): the clock, what's said and their own heart for the mic check, the weather on the
 * roof, and nothing of the house, which they aren't at yet.
 */
function simulateRide(dt: number) {
  ride.update(dt);
  // Going home, or pulled up at it, the place is still there past the glass, and what it does then has to be seen to move.
  if (ride.isAway || ride.isAtGate) {
    if (ride.isAway) world.frontDoor.update(dt);
    for (const window of world.windows) window.update(dt);
    for (const lamp of world.switches) lamp.update(dt);
    for (const room of world.rooms) room.updateGlow(dt);
    // Something left in their name, the house goes on beating in its lamps (`stillInside`).
    world.hold.update(dt);
  }
  weather.update(dt);
  world.heart.update(dt);
  updateEyes(dt);
  audio.score.update({ hold: 0, stage: 0, fear: 0, indoors: true, isListening: walkie.isBusy, released: false });
  notebook.update();
  if (isGuest) guestRadio?.update(dt);
  else {
    walkie.update(dt);
    world.car.update(dt);
    if (mirror.isHost) {
      pursuit.update(dt);
      channel.update();
    }
  }
  mirror.update(dt);
}

function simulate(dt: number) {
  if (isGuest) return simulateGuest(dt);
  if (!walkie.isOpening) hurrying = false;
  const steps = hurrying ? 6 : 1;
  for (let i = 0; i < steps; i++) clock.update(dt);
  if (ride.isOn) return simulateRide(dt);
  player.update(dt);
  body.update(dt);
  for (const door of world.doors) door.update(dt);
  world.frontDoor.update(dt);
  for (const window of world.windows) window.update(dt);
  world.fog.update(dt);
  air.update(dt);
  // Before the items, which expect whatever's hinged to be where it is this frame.
  for (const openable of world.openables) openable.update(dt);
  stepPhysics(dt);
  for (const item of world.items) item.update(dt);
  for (const lamp of world.switches) lamp.update(dt);
  weather.update(dt);
  world.tracks.update();
  movers.update(dt);
  for (const door of world.unitDoors) door.update();
  world.motel?.update(dt);
  world.motelCase?.update(dt);
  for (const phone of world.roomPhones) phone.update();
  world.motel?.show();
  world.shopBell?.update(dt);
  world.pumps?.update(dt);
  world.garageCar?.update();
  // A guest is sent where the coats are, like anything else that moves.
  world.guises.update(dt);
  // Together, the ghost is after one officer at a time, and for it they're the player.
  if (mirror.isHost) {
    pursuit.update(dt);
    channel.update();
  }
  // The last guest gone, it's one officer's house again.
  else world.company = 1;
  pursuit.asTarget(() => ghost.update(dt), dt);
  devTools?.update();
  world.child?.update(dt);
  creaks.update(dt);
  residual.update(dt);
  world.pictures.update();
  world.heart.update(dt);
  world.habits.update(dt);
  world.person.update();
  world.claim.update(dt);
  world.seep.update(dt);
  world.finds.update();
  world.lesson.update();
  world.shift.update();
  world.lost.update();
  world.reading.update(dt);
  stoppedClocks.update();
  caseFile.update();
  hints.update();
  world.telephone.update();
  world.camera.update(dt);
  world.calling.update(dt);
  overhead.update(dt);
  world.hold.update(dt);
  updateGrade(dt);
  updateEyes(dt);
  audio.insects = world.hold.stage < 2;
  if (!hasEntered && player.enteredAt !== null) {
    hasEntered = true;
    audio.score.motif(0, 0.8);
  }
  audio.score.update({ hold: world.hold.level, stage: world.hold.stage, fear: world.heart.intensity, indoors: world.isIndoors(player.position), isListening: walkie.isBusy || walkie.isTaping || world.recorder.isPlaying, released: world.reading.isDone });
  notebook.update();
  world.testimony.update();
  walkie.update(dt);
  grip.update(dt, { child: world.child, ghost }, !player.isOut && !player.hiding && (readback === null || world.leading.hasFollowed), world.heart.sinceBeat);
  world.car.update(dt);
  readback?.update();
  roomNames.update();
  mirror.update(dt);
  debug?.update();
  ride.wait(dt);
  if (readback === null) keeping.update(dt);
}

// The game runs only while it has the mouse: Escape or switching windows pauses everything, sound included.
let playing = false;
let ended = false;
/** They've chosen to go, so there's nothing to ask. */
let isGoing = false;
const params = new URLSearchParams(location.search);
function setPlaying(value: boolean) {
  if (value && menu.isTitle) goIn();
  playing = controls.isPlaying = value;
  document.body.classList.toggle("playing", playing && !noLock);
  if (playing) menu.say("");
  // A guest whose visit ended with the host's has no report to read: the menu says why, and lets them leave.
  if (playing || (ended && !isGuest)) menu.hide();
  else menu.show();
  // Keys only reach the game while it has the focus, which the menu took.
  if (playing) canvas.focus();
  player.setActive(playing);
  // Not over the closing music on the page at the end: letting go of the mouse comes back here after it's begun.
  if (playing) void audio.resume();
  // Nor over the morning after laying it to rest, which goes on under the page.
  else if (!audio.isClosing && !ended && !(together.hasCompany && hasGoneIn)) void audio.suspend();
}
document.addEventListener("pointerlockchange", () => setPlaying(document.pointerLockElement === canvas));

const menu = new Menu({
  statement: world.statement,
  audio,
  pulse: () => world.heart.pulse,
  timeOfNight: () => clock.timeOfNight(),
  onThump: (strength) => (titleBeat = Math.max(titleBeat, strength)),
  left: () => (leftVisit && !together.isTogether ? leftAs(leftVisit) : null),
  letGo: forgetVisit,
  quitWords: () => keeping.quitWords(),
  play: () => (noLock ? setPlaying(true) : void resume()),
  leave: () => {
    fileIfGone();
    // Walked away from, it isn't waiting for them.
    keeping.end();
    // Before anything goes: the page's own guard would otherwise ask them to stay in a visit that's no longer there.
    isGoing = true;
    if (together.isTogether) {
      together.leave();
      if (isGuest) return location.replace(location.pathname);
    }
    location.reload();
  },
});
player.setActive(false);

// The title looks at the house from the yard, with the flashlight off. What was left standing is still in there.
drawNow(player.flashlight.projectionTexture as Texture);
const doorstep = { position: player.camera.position.clone(), rotation: player.camera.rotation.clone() };
// The garage's door is off to one side of its front, the pumps' island between it and the road, and a post of the canopy
// straight out from the middle: put between the island and the shop, in line with the door, or the first thing seen there
// is a post filling the view and the way in is round the back of it.
if (isStation) doorstep.position.set((FRONT_DOOR.from + FRONT_DOOR.to) / 2, doorstep.position.y, PUMPS.z + 2.6);
const TITLE_AT = new Vector3(-5, 2.9, 0);
let titleBeat = 0;
let titleGlow = 0;
let titleTime = 0;
player.flashlightOn = false;
player.flicker.start(0);
const leftInside = record().at(-1)?.ending === "taken" ? LeftInside.of(world, TITLE_FROM, world.statement.leftIn) : null;
const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
/**
 * One lamp on in the place on the title, in a window toward the view: the ghost's own room's if one of its windows is, or the
 * window nearest the middle of the view. All dark, it was a dark shape on dark under the name, with nothing to look at. Only
 * its pane glows: the room's lamp is left off, since lighting it and putting it out again still changed how the visit went.
 */
const titleLamp = (() => {
  const view = TITLE_AT.subtract(TITLE_FROM).normalize();
  const seen = world.windows
    .map((w) => ({ w, to: w.center.subtract(TITLE_FROM) }))
    .filter(({ w, to }) => Vector3.Dot(to, w.spec.inward) > 0 && Vector3.Dot(to.normalizeToNew(), view) > 0.93 && to.length() < 45 && !w.spec.room.dead)
    // Not one behind another wing: the first chosen was round the side of the house, lit and never seen.
    // From inside the yard: the title looks from past its edge, which is solid.
    .filter(({ w, to }) => player.hasLineOfSight(w.center.subtract(w.spec.inward.scale(0.3)), TITLE_FROM.add(to.normalizeToNew().scale(6))));
  const middle = (to: Vector3) => -Vector3.Dot(to.normalizeToNew(), view);
  seen.sort((a, b) => middle(a.to) - middle(b.to));
  // One whose curtains are drawn back, if any is: behind drawn curtains the glow doesn't show at all.
  const open = seen.filter(({ w }) => w.curtain.letsIn > 0.3);
  const ghostRoom = ghost.room;
  const from = open.length > 0 ? open : seen;
  return (from.find(({ w }) => w.spec.room === ghostRoom) ?? from[0])?.w ?? null;
})();
/** How warm the title's window has come up, as a bulb does. */
let titleHeat = 0;
// Brighter than a lit room's window is in play: from the road, through the curtains and the title's dark, that one barely showed.
const TITLE_BULB = new Color3(2.6, 2.2, 1.7);
function updateTitle(dt: number) {
  titleTime += dt;
  if (titleLamp && !leftInside) {
    titleHeat += (1 - titleHeat) * (1 - Math.exp(-dt * 3));
    titleLamp.showGlow(titleHeat, TITLE_BULB);
  }
  const drift = lessMotion.matches ? 0 : titleTime;
  player.camera.position.copyFrom(TITLE_FROM).addInPlaceFromFloats(0.35 * Math.sin(drift * 0.07), 0.05 * Math.sin(drift * 0.11), 0.25 * Math.sin(drift * 0.05));
  player.camera.setTarget(TITLE_AT);
  weather.update(dt);
  audio.warm();
  audio.score.update({ hold: 0, stage: 0, fear: 0, indoors: true, isListening: false, released: false });
  if (audio.ctx.state === "running") audio.score.title();
  titleBeat *= Math.exp(-dt / 0.17);
  titleGlow += (titleBeat - titleGlow) * (1 - Math.exp(-dt * 22));
  if (world.statement.standing.length > 0) for (const room of world.rooms) room.setBeat(titleGlow < 0.004 ? 0 : titleGlow, false);
  leftInside?.update(dt);
}
/** Out of the car, at the door of the place, with their light on. */
function atTheDoor() {
  player.camera.position.copyFrom(doorstep.position);
  // A guest stands beside the host at the door, not in them.
  if (isGuest) player.camera.position.x += 0.9 * together.seat;
  player.camera.rotation.copyFrom(doorstep.rotation);
  player.flashlightOn = true;
  player.flicker.start(0.3);
}
ride.onOut = atTheDoor;
let hasGoneIn = false;
function goIn() {
  hasGoneIn = true;
  // Out at once, not cooling through the drive: nothing of the place is updated until they're there.
  titleLamp?.showGlow();
  startPlay();
  // Nobody else joins a visit that's under way.
  together.close();
  document.getElementById("together-open")?.remove();
  for (const room of world.rooms) room.setBeat(0, false);
  leftInside?.end();
  // Not playing together: the house is the host's, and a visit of their own waits for them alone.
  const takenUp = leftVisit && !together.isTogether ? leftVisit : null;
  // They're driven there (`ride.ts`), unless it's a visit taken up where it was left. The scripts start at the door, as they
  // always have, unless they ask for the drive (`?drive`).
  const isDriven = !takenUp && (!navigator.webdriver || params.has("drive"));
  if (!isDriven) ride.putAway();
  if (!isDriven || !ride.begin(isGuest ? 1 : 0, together.hasCompany)) atTheDoor();
  if (takenUp) keeping.restore(takenUp);
  audio.button();
  document.getElementById("veil")!.classList.add("lift");
}

// Chrome on Windows sometimes reports one huge bogus movement while the mouse is captured, which would whip the view
// around. Drops the first move after capture. A big move far faster than the ones before it is held back for one event:
// the bogus one comes alone, where a real flick goes on the same way, and then the held move is turned after all, a frame
// late. Dropped outright, the start of a quick turn toward a sound was lost. Speeds are pixels per ms, so catching up after
// a slow frame doesn't look fast.
let firstMove = true;
let lastMoveAt = 0;
let usualSpeed = 0;
let heldMove: { x: number; y: number } | null = null;
let heldInARow = 0;
document.addEventListener("pointerlockchange", () => {
  firstMove = true;
  usualSpeed = 0;
  heldMove = null;
  heldInARow = 0;
});
window.addEventListener(
  "pointermove",
  (e) => {
    if (document.pointerLockElement !== canvas) return;
    const size = Math.hypot(e.movementX, e.movementY);
    const speed = size / Math.min(100, Math.max(8, e.timeStamp - lastMoveAt));
    lastMoveAt = e.timeStamp;
    const held = heldMove;
    heldMove = null;
    // Never more than two held back in a row, or a long fast turn would be lost.
    const isFast = size > 150 && speed > Math.max(8, usualSpeed * 8) && heldInARow < 2;
    // Going on the same way, not a crawl after it and not another jump: the held one was the start of it. Two jumps in a
    // row are both bogus, and the held one is dropped.
    const isFlick = held !== null && !isFast && held.x * e.movementX + held.y * e.movementY > 0 && size > 0.25 * Math.hypot(held.x, held.y);
    if (held && isFlick) {
      const { camera } = player;
      camera.cameraRotation.y += held.x / camera.angularSensibility;
      camera.cameraRotation.x += ((invertY.checked ? -1 : 1) * held.y) / camera.angularSensibility;
    }
    // A move that also reports a button change has to get through.
    if (e.button === -1 && (firstMove || isFast)) {
      if (!firstMove) {
        heldMove = { x: e.movementX, y: e.movementY };
        heldInARow++;
      }
      firstMove = false;
      e.stopImmediatePropagation();
      return;
    }
    heldInARow = 0;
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
    const event = { text, kind: "exit" as const, room: world.house.rooms.hallway.name, weight: Infinity };
    notebook.addOnceOver(event, { after: 0.6 });
    world.heart.frighten(0.4);
    return;
  }
  if (world.leading.atDoor()) return;
  if (walkie.isFree && !walkie.isOff && world.lesson.wouldMiss()) return walkie.say({ line: walkie.dispatch.tooSoon() });
  world.frontDoor.letOut();
};
/** They're out, or something is out in their place. */
function closeVisit(taken: boolean) {
  // Once only: carried out, they could walk back in and out again, and it was all read back and filed twice.
  if (readback) return;
  world.frontDoor.seal();
  keeping.end();
  player.hiding?.stop();
  player.hiding = null;
  world.lost.stop();
  world.finds.putDown();
  world.recorder.stopPlaying();
  world.calling.close();
  caseFile.close();
  notebook.flush();
  const left = clock.time;
  closedAt = left;
  const report = () => {
    ended = true;
    document.exitPointerLock();
    setPlaying(false);
    reading.showReport(document.getElementById("report")!, left);
  };
  // They're driven home, as they were driven there (`Ride.leave`), and the page is at the end of that. Not when it's the
  // ghost that's out, which that car drives off with. The scripts get the page where they always have, unless they ask.
  const isDriven = !taken && (!navigator.webdriver || params.has("drive"));
  const finish = () => (isDriven ? ride.leave(reading.file(left), report) : report());
  const reading: Readback = new Readback(world, ghost, walkie, finish, taken);
  readback = reading;
  // Taken, it's on the record as it goes out: nothing they answer changes it, and the statement already says so.
  if (taken) reading.file(left);
  // The others' visit is over with the host's, whoever walked out.
  if (together.role === "host") {
    pursuit.flush();
    together.send({ t: "over", taken });
  }
}

/**
 * Playing together, another officer's flashlight is one more light on whatever it reaches, and a mesh's shader is different
 * with it. So before anybody goes in, it's put on everything and all the shaders are asked for again: after that, coming
 * into its beam or going out of it only changes to a shader that's already there, where it would have held the game up.
 */
let warming = false;
let hasWarmed = false;
let afterWarming = () => {};
function warmForCompany() {
  if (hasWarmed) return;
  hasWarmed = warming = true;
  mirror.lightOfficers(true);
}

/** Their partner's visit is over, so theirs is: what they saw is theirs to make of. */
function partnerGone(text: string) {
  if (ended) return;
  ended = true;
  player.hiding?.stop();
  player.hiding = null;
  notebook.flush();
  document.exitPointerLock();
  setPlaying(false);
  // Nothing to go on with: only leaving is left. Not offered at all, since a disabled one looks like the rest.
  const go = document.getElementById("go") as HTMLButtonElement;
  go.disabled = go.hidden = true;
  menu.say(text);
}

// Playing together, on the title: one hosts and gives the others a code; they join with it, and their page loads again into
// the host's house, built from the same case number, with the host's progress deciding the visit.
{
  const status = document.getElementById("together-status")!;
  const say = (text: string) => (status.textContent = text);
  const hostButton = document.getElementById("host") as HTMLButtonElement;
  const joinButton = document.getElementById("join") as HTMLButtonElement;
  const code = document.getElementById("join-code") as HTMLInputElement;
  const go = document.getElementById("go") as HTMLButtonElement;
  const waiting = () => [...together.guests.values()].some((g) => !g.ready);
  if (!together.canConnect) {
    say("Playing together needs a relay, and this copy of the game doesn't know of one.");
    hostButton.disabled = joinButton.disabled = true;
  }
  if (isGuest) {
    hostButton.hidden = joinButton.hidden = code.hidden = true;
    say(`In visit ${together.code}. Go in when you're ready: the front door opens once the other officer's dispatch says so.`);
    together.rejoin();
    // Still at the car, there's no visit to end: back to their own house. So too when the visit they loaded into isn't there.
    const backToOwn = () => {
      together.leave();
      isGoing = true;
      location.replace(location.pathname);
    };
    // Mid-visit a refusal is the redial finding the visit gone: it's over, not to be left without a word.
    together.on("refused", () => (menu.isTitle ? backToOwn() : partnerGone("The other officer's visit is over, and so is yours.")));
    together.on("gone", () => (menu.isTitle ? backToOwn() : partnerGone("The other officer's visit is over, and so is yours.")));
    together.on("over", (m) => {
      if (m.taken !== true) return partnerGone("The other officer has signed off. Your visit ends with theirs.");
      // Taken, it's the host that's gone quiet: dispatch tells them so on their own set, and calls them out, before it ends.
      const line = `${signOf(together.seat)}, ${signOf(0)} isn't answering. Get out of the house. Now.`;
      clock.after((guestRadio?.fromDispatch(line) ?? 0) + 1.5, () => partnerGone(`${signOf(0)} stopped answering, and dispatch called you out. Your visit ends there.`));
    });
    together.on("lost", () => (menu.isTitle ? backToOwn() : partnerGone("The line to the other officer has gone dead.")));
  } else {
    // The host's line to the relay went: the other officer can't be reached, and the visit is the host's alone.
    together.on("lost", (m) => {
      if (m.was !== "host") return;
      go.disabled = false;
      hostButton.disabled = joinButton.disabled = hasGoneIn;
      say("The line to the other officer has gone dead.");
      if (!menu.isTitle) menu.say("The line to the other officer has gone dead.");
    });
  }
  // A line that drops by itself is tried again for a minute (`redial` in together.ts), the host's included: the house
  // freezes for the guest meanwhile, and goes on for the host. Said where the room's name goes, since nobody opens a menu for it.
  const line = document.getElementById("room")!;
  const lineSays = (text: string) => {
    line.textContent = text;
    line.classList.add("show");
    say(text);
  };
  together.on("waiting", (m) => lineSays(m.self ? "Your radio's lost the channel. Trying again..." : "The other officer's gone off the air. Waiting for them..."));
  together.on("back", () => {
    lineSays("Back on the air.");
    world.clock.after(3, () => line.textContent === "Back on the air." && line.classList.remove("show"));
  });
  together.on("lost", () => line.classList.remove("show"));
  together.on("gone", () => line.classList.remove("show"));
  hostButton.addEventListener("click", () => {
    hostButton.disabled = joinButton.disabled = true;
    say("Opening the visit...");
    together.host().then(
      (got) => {
        say(`Give them this code: ${got}. When they've joined, go in together.`);
        // A visit of their own left in the middle isn't this one, and stays kept (`kept.ts`).
        document.getElementById("another")!.hidden = true;
        go.textContent = "Go in";
      },
      () => {
        hostButton.disabled = joinButton.disabled = false;
        say("The relay won't open a visit just now. Try again in a moment.");
      },
    );
  });
  together.on("peer", (m) => {
    const seat = Number(m.seat);
    together.guests.set(seat, { ready: false });
    // On the dev server, what the address asked for besides the case makes another house: the guest's must ask for the same.
    const dev = import.meta.env.DEV ? Object.fromEntries(DEV_ASKS.flatMap((name) => (params.has(name) ? [[name, params.get(name)!]] : []))) : {};
    if (!m.again) together.send({ t: "welcome", to: seat, case: caseNumber, site, dev, carried: Object.fromEntries(CARRIED.map((key) => [key, read(key)])) });
    warmForCompany();
    // Back in after their page loaded again mid-visit: `go` is the pause menu's "Go on" now, and nobody waits at the car.
    if (!menu.isTitle) return;
    say("The other officer is on their way...");
    go.disabled = true;
  });
  // Both: their house is built, and this one's shaders know their flashlight.
  const company = () => {
    if (waiting() || warming || !menu.isTitle) return;
    say("The other officer is at the car. Go in when you're ready.");
    go.disabled = false;
  };
  afterWarming = () => together.role === "host" && together.guests.size > 0 && company();
  together.on("ready", (m) => {
    together.guests.set(Number(m.from), { ready: true });
    company();
  });
  together.on("left", (m) => {
    const seat = Number(m.seat);
    // Joining ends with their page loading again, which drops the line they joined on. The relay keeps their place
    // meanwhile, and says so again once it stops keeping it.
    if (m.kept && together.guests.get(seat)?.ready === false) return;
    if (!together.guests.delete(seat)) return;
    go.disabled = false;
    if (menu.isTitle) say("The other officer has gone.");
  });
  const join = () => {
    // As pasted from a message: spaces, a full stop, lower case (a leading space once cut the code short, 2026-12-01).
    // Or the whole message it came in: the five on their own in it ("Code: AB12C").
    const words = code.value.match(/[a-z0-9]+/gi) ?? [];
    const asked = ([...words].reverse().find((w) => w.length === 5) ?? words.join("")).toUpperCase();
    if (asked.length !== 5) return say("The code is five letters and numbers.");
    hostButton.disabled = joinButton.disabled = true;
    say("Finding them...");
    together.join(asked).then(
      (welcome) => {
        isGoing = true;
        // The site too, for the dev server, where `?site=` can outweigh the case.
        const dev = import.meta.env.DEV ? `&site=${welcome.site}` + DEV_ASKS.filter((name) => typeof welcome.dev[name] === "string").map((name) => `&${name}=${encodeURIComponent(welcome.dev[name])}`).join("") + (params.has("drive") ? "&drive" : "") : "";
        location.replace(`${location.pathname}?case=${welcome.case}&join=${asked}${dev}`);
      },
      (error: Error) => {
        hostButton.disabled = joinButton.disabled = false;
        const why: Record<string, string> = { none: "There's no visit with that code.", full: "That visit already has its officers.", started: "They've already gone in.", busy: "The relay is full just now." };
        say(why[error.message] ?? "Couldn't reach them.");
      },
    );
  };
  joinButton.addEventListener("click", join);
  code.addEventListener("keydown", (e) => e.key === "Enter" && join());
}
world.frontDoor.onLeft = () => {
  world.claim.stop();
  world.leading.cameOut();
  closeVisit(false);
};
world.claim.onTaken = () => closeVisit(true);
world.lost.onCarriedOut = () => ended || readback || closeVisit(false);

// Together, the house doesn't stop for the menu: the others are still in it.
scene.onBeforeRenderObservable.add(() => {
  if (playing || (together.hasCompany && hasGoneIn && !ended)) simulate(Math.min(0.25, Math.max(0.001, engine.getDeltaTime() / 1000)));
  // Its shadow with nothing to cast it, posed this frame: read back after the frame's moving, not a frame behind.
  ghost.shade.cast();
  ghost.shade.castFigure(figure);
});
// A lit room's light through its doorways and under its doors, after doors and lamps have moved for the frame.
buildSpills(scene, world, ghost);
allowEveryLight(scene);
// After everything has moved, so that shadows aren't a frame behind.
castBeamShadows(scene, player.flashlight, casters, sight, isBest ? 2048 : 1024, () => player.holding?.mesh ?? null);
castMoonShadows(scene, moon, moonCasters, sight, startQuality === "fast" ? 1024 : 2048, () => player.holding?.mesh ?? null, new Set(house.yard));
castLampShadows(scene, world.rooms, casters, sight, isBest ? 768 : 512, () => player.holding?.mesh ?? null);

// Dev only: ?nolock plays without capturing the mouse (drag to look), for browsers that refuse pointer lock.
const noLock = import.meta.env.DEV && new URLSearchParams(location.search).has("nolock");
window.addEventListener("keydown", (e) => {
  if (e.code !== "Escape" || !playing) return;
  // Full screen, the key may come to the game and not to the browser.
  if (document.pointerLockElement) document.exitPointerLock();
  else setPlaying(false);
});
// Shut in the middle of a visit, it's kept as it stands (`kept.ts`).
window.addEventListener("pagehide", () => {
  fileIfGone();
  if (!hasGoneIn || ended || isGoing) return;
  // What was still to be written once it was over goes in now, or it's lost with the page.
  world.notebook.flush();
  keeping.keep();
});
// With a visit left in the middle, the title offers another call in its place: that one is let go.
{
  const another = document.getElementById("another") as HTMLButtonElement;
  another.hidden = leftVisit === null;
  another.addEventListener("click", () => {
    forgetVisit();
    isGoing = true;
    location.replace(location.pathname);
  });
}
// The app asks itself when it's closed some other way than Quit (`desktop/main.mjs`), so it's told what quitting would keep.
if (desktop) {
  let told = "";
  setInterval(() => {
    const words = keeping.quitWords();
    if (words !== told) desktop!.setQuitWords((told = words));
  }, 1000);
}
// Ctrl and W close the page, and one of them is how to walk.
window.addEventListener("beforeunload", (e) => {
  if (!import.meta.env.DEV && !menu.isTitle && !ended && !isGoing) e.preventDefault();
});

// Mouse sensitivity, remembered between visits. 1 is the default speed.
sensitivity.value = read("sensitivity") ?? "1";
const invertY = document.getElementById("invert-y") as HTMLInputElement;
invertY.checked = read("invert-y") === "true";
/** How far the view turns for the mouse, and which way up it looks for it: Babylon's own rotation, its vertical turned round. */
const applySensitivity = () => {
  const { camera } = player;
  camera.angularSensibility = 500 / (Number(sensitivity.value) || 1);
  for (const entry of camera.movement.input.getEntries("pointer", "rotate")) {
    if (entry.source !== "pointer") continue;
    if (invertY.checked) entry.sensitivityY = -1 / camera.angularSensibility;
    else delete entry.sensitivityY;
  }
};
invertY.addEventListener("input", () => {
  applySensitivity();
  write("invert-y", String(invertY.checked));
});
applySensitivity();
sensitivity.addEventListener("input", () => {
  applySensitivity();
  write("sensitivity", sensitivity.value);
});

// How often it's seen: Default or High (200%) for everyone, and the testing slider, which goes further, over it in dev.
const sightings = document.getElementById("sightings") as HTMLSelectElement;
sightings.value = read("sightings") ?? "1";
if (sightings.selectedIndex < 0) sightings.value = "1";
const visibility = document.getElementById("visibility") as HTMLInputElement;
visibility.value = (isDev && read("visibility")) || sightings.value;
const applyVisibility = () => (world.visibility = Number(visibility.value));
applyVisibility();
visibility.addEventListener("input", () => {
  applyVisibility();
  // Whatever's on its way isn't any more.
  if (world.visibility === 0 && !world.reading.isOn) ghost.leaveOff();
  write("visibility", visibility.value);
});
sightings.addEventListener("input", () => {
  write("sightings", sightings.value);
  visibility.value = sightings.value;
  visibility.dispatchEvent(new Event("input"));
});

const stage = document.getElementById("stage") as HTMLSelectElement;
stage.value = (isDev && read("stage")) || "";
const applyStage = () => world.hold.keepAt(stage.value === "" ? null : (Number(stage.value) as Stage));
applyStage();
stage.addEventListener("change", () => {
  applyStage();
  write("stage", stage.value);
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
    if (!playing && !ended) await captureMouse().catch(() => menu.say("The browser won't give up the mouse. Click the picture to try again."));
  }
}

if (noLock) canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  // Only the main button throws. Without the mouse captured a left press is the start of looking round, so it's the right.
  if (playing && (noLock || document.pointerLockElement)) {
    if (e.button === (noLock ? 2 : 0)) player.throwHeld();
  }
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
// What the ghost shows of itself is there for less time than its shaders take to compile.
// Other officers, made whether or not anyone joins, so that their shaders are worked out with the rest.
const mirror = new Mirror(world, ghost, figure, player, MOST_PLAYERS - 1);
const pursuit = new Pursuit(world, ghost, mirror, MOST_PLAYERS - 1);
mirror.pursuit = pursuit;
// How lit the other officers are, for how far they're lost in the dark: the lamps next door count too.
for (const officer of [...mirror.officers, mirror.decoy]) officer.patches = (room) => ghost.cast.patches(room);
ghost.decoy = mirror.decoy;
mirror.radio = guestRadio;
const channel = new Channel(world, ghost, walkie, mirror, pursuit, player);
mark("officers");
const shown = [...figure.meshes, ghost.trail.mesh, ghost.trail.wall, ...(world.child?.runner.meshes ?? []), ...[...mirror.officers, mirror.decoy].flatMap((o) => o.meshes)];
for (const item of world.items) item.prepare();
prepareLandings(scene.meshes);
await loading("light", "Working out the light", 0.47);
bakeLampBounce(scene, world.rooms);
mark("bake");
giveSurfaces(scene);
{
  const { solids, moving } = physicsOf(world);
  // Loading waits for it, so failing has to be said, or it's an endless load.
  startPhysics(scene, solids, moving).catch((error: unknown) => {
    console.error("Physics failed to load", error);
    hasToldSlow = true;
    document.getElementById("menu")?.classList.remove("quick");
    const cue = document.getElementById("cue");
    if (cue) cue.textContent = "Part of the game failed to load. Try reloading, or another browser.";
  });
}
// The glare too, whatever the quality: it's switched off on fast only after this, and may be switched on again in play.
const rehearsal = new Rehearsal(scene, world, [...shown, ...glare]);
// Each game's own body is its own.
mirror.begin([...glare, body.root, ...(debug?.markers ?? [])]);
mark("built");
const isLoaded = (m: AbstractMesh) => m.isReady(true);
let nextCheck = 0;
/** Since the page opened. Past this, a shader or a picture has most likely failed for good, and nothing else would say so. */
const LOADS_WITHIN = 90_000;
let hasToldSlow = false;
/** Frames drawn before the shaders are asked for. Until then it isn't settled what they have to work out. One more before
 * them, to show that it's the shaders: the first frame holds the page for as long as they take, which on a first load is
 * twenty seconds or more. */
let settling = 3;
/** Every picture drawn, for `mark`. */
let hasDrawn = false;
/** How far through a load the shaders are worked out, the pictures start to be painted, and what is left is waited for (`showLoad`). */
const LOAD_SHADERS = 0.53;
const LOAD_DRAWS = 0.78;
const LOAD_SHADES = 0.86;
/** Milliseconds of each frame that go on drawing pictures, while there's nothing to see. */
const DRAWS_FOR = 60;
/** Frames of the whole house once its shaders are ready, behind the opening. */
let toLoad = 8;
const pace = new Pace(engine, view, () => menu.isTitle);
let contextLost = false;
engine.onContextLostObservable.add(() => {
  contextLost = true;
  if (playing && document.pointerLockElement) document.exitPointerLock();
  else if (playing) setPlaying(false);
  // The app has no page to reload.
  menu.say(desktop ? "The graphics driver stopped. If the picture doesn't come back, quit and start the game again." : "The graphics driver stopped. If the picture doesn't come back, reload the page.");
});
engine.onContextRestoredObservable.add(() => {
  contextLost = false;
  drawAgain();
  menu.say("The graphics driver restarted. If anything looks wrong, leave and go in again.");
  redraw();
});

function frame() {
  if (ended) return;
  const began = performance.now();
  // Before anything that could throw on every frame.
  if (!menu.isReady && !hasToldSlow && began > LOADS_WITHIN) {
    hasToldSlow = true;
    document.getElementById("menu")?.classList.remove("quick");
    const cue = document.getElementById("cue");
    if (cue) cue.textContent = "It's taking too long to start. Try another browser, or check that hardware acceleration is on.";
  }
  if (menu.isTitle) {
    // They're worked out while the pictures are drawn. Asked after in between, each would be waited for.
    if (settling > 2) {
      settling--;
      if (!hasToldSlow) showLoad("Working out the shaders", LOAD_SHADERS);
      return;
    }
    if (settling > 0) {
      scene.render();
      if (--settling > 0) return;
      for (const mesh of scene.meshes) if (mesh.isEnabled() && mesh.visibility > 0) isLoaded(mesh);
      void rehearsal.isReady;
      mark("asked");
      glowPrepared = true;
      prepareGlow();
      for (const light of scene.lights) light.getShadowGenerator()?.getShadowMap()?.isReadyForRendering();
      return;
    }
    if (!drawSome(DRAWS_FOR)) {
      if (!hasToldSlow) showLoad("Painting it", LOAD_DRAWS + (LOAD_SHADES - LOAD_DRAWS) * drawnShare());
      return;
    }
    if (!hasDrawn) {
      mark("drawn");
      // The light round each room had to be worked out before its pictures were painted: now they have their colours.
      recolourLampBounce();
      mark("recoloured");
    }
    hasDrawn = true;
    // Asking takes a while.
    if (!menu.isReady && began > nextCheck) {
      nextCheck = began + 150;
      // All of them, for how many are left to show, where finding the first that isn't would do.
      const toShow = scene.meshes.filter((m) => m.isEnabled() && m.visibility > 0);
      const waiting = toShow.filter((m) => !isLoaded(m)).length;
      if (!hasToldSlow) showLoad("Getting the picture ready", LOAD_SHADES + (1 - LOAD_SHADES) * (1 - waiting / Math.max(1, toShow.length)) * 0.95);
      if (waiting === 0 && rehearsal.isReady && isPhysicsRunning()) {
        // Before anything can be seen past the opening.
        rehearsal.draw();
        loadLine.remove();
        menu.ready();
        mark("ready");
        if (isGuest) warmForCompany();
      }
    }
    // Every shader again with another officer's flashlight on it, asked for the same way and found the same way.
    if (warming && menu.isReady && began > nextCheck) {
      nextCheck = began + 150;
      if (scene.meshes.every((m) => !m.isEnabled() || m.visibility === 0 || isLoaded(m)) && rehearsal.isReady) {
        warming = false;
        mirror.lightOfficers(false);
        if (isGuest) together.send({ t: "ready" });
        afterWarming();
      }
    }
    updateTitle(Math.min(0.1, engine.getDeltaTime() / 1000));
  }
  // All of it has to be drawn again if the graphics card loses it.
  else if (!drawSome(DRAWS_FOR)) redraw();
  // Together, the house goes on while the menu's up, and it only goes on while it's drawn.
  if (!playing && !menu.isTitle && began > drawUntil && !(together.hasCompany && hasGoneIn)) return;
  scene.render();
  // Loading is slow whatever the picture's size.
  if (!sight.isLoading) pace.drew(performance.now() - began);
  // In play too, in case they went in before it was done.
  else if (menu.isReady && toLoad-- <= 0) sight.isLoading = false;
}
let lastError = "";
let lastFrame = 0;
function step() {
  lastFrame = performance.now();
  // Left to itself, Babylon never draws again after an error. What it's about may be over by the next frame.
  try {
    frame();
  } catch (error) {
    motion.take();
    if (String(error) !== lastError) console.error(error);
    lastError = String(error);
  }
  // A slow frame isn't a missing one.
  lastFrame = performance.now();
}
/** Milliseconds between steps for a page the browser isn't giving frames (below). */
const BEHIND = 1000 / 20;
/** Whether the browser has gone over to giving it a frame now and then (a second apart, minimised), and when it last gave one. */
let isStarved = false;
let lastGiven = 0;
engine.runRenderLoop(() => {
  const now = performance.now();
  isStarved = now - lastGiven > 4 * BEHIND;
  lastGiven = now;
  step();
});
/**
 * Together, a page out of sight goes on: the browser stops giving it frames, or gives it one a second, and the others would
 * find the house (or this officer) stopped where it was. Minimised, it may still say it's in sight, so it goes by whether
 * frames come. A page that makes sound keeps its timers. Once frames are that far apart, it's stepped as soon as one is
 * due: waiting for four to be missed after each frame the browser gave fed the others in fits, a fifth of a second missing
 * after every one.
 */
setInterval(() => {
  const now = performance.now();
  const starved = isStarved || now - lastGiven > 4 * BEHIND;
  if (!together.hasCompany || !hasGoneIn || ended || contextLost || (starved ? now - lastGiven < BEHIND / 2 : now - lastFrame < 4 * BEHIND)) return;
  engine.beginFrame();
  step();
  engine.endFrame();
}, BEHIND);
/** Text is as big for its window whatever the screen, and then as much bigger or smaller as they've asked for. */
const textSize = document.getElementById("text-size") as HTMLSelectElement;
const fitText = () => document.documentElement.style.setProperty("--text", String(Math.max(0.9, Math.min(1.7, innerHeight / 900)) * (Number(textSize.value) || 1)));
fitText();
window.addEventListener("resize", () => {
  engine.resize();
  view.measure();
  fitText();
  prepareGlow();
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
  // What was kept may not be one of them any more.
  if (input instanceof HTMLSelectElement && input.selectedIndex < 0) input.selectedIndex = [...input.options].findIndex((o) => o.defaultSelected);
  apply(input);
  input.addEventListener("input", () => {
    apply(input);
    write(id, String(checkbox ? checkbox.checked : input.value));
  });
}
// Somebody who has asked their system for less of it gets less, until they say otherwise.
if (lessMotion.matches) {
  (document.getElementById("motion") as HTMLInputElement).value = "0";
  (document.getElementById("gentle") as HTMLInputElement).checked = true;
}
const zoom = document.getElementById("zoom") as HTMLInputElement;
/** How finely it's drawn, and how often at most. Where things meet (`hasCorners`) is only drawn darker above "fast", unless contact shadows are set otherwise. */
const QUALITIES = {
  fast: { detail: 0.75, rate: 60 },
  balanced: { detail: usualDetail(), rate: 120 },
  best: { detail: 1.4 * usualDetail(), rate: 1000 },
};
const quality = document.getElementById("quality") as HTMLSelectElement;
/**
 * Drawn less finely, the glow has shaders of its own, and both widths since the quality can be changed in play. Babylon
 * divides the width by the picture's scale, so again whenever that changes (look, zoom, quality, window size), or `Pace`
 * asks for ones never worked out just when frames are slow.
 */
let glowPrepared = false;
function prepareGlow() {
  if (!glowPrepared) return;
  const kernel = lens.bloomKernel;
  for (const width of Object.values(BLOOMS)) for (const share of SHARES) lens.bloomKernel = width * share;
  lens.bloomKernel = kernel;
}
const applyLook = () => {
  const { detail, rate } = QUALITIES[quality.value as keyof typeof QUALITIES];
  pace.most = rate;
  view.set("bodycam", Number(zoom.value) || 1, detail);
  lens.bloomKernel = quality.value === "best" ? BLOOMS.best : BLOOMS.other;
  // The flashlight in the window glass.
  for (const mesh of glare) mesh.setEnabled(quality.value !== "fast");
  prepareGlow();
};
remember("zoom", applyLook);
remember("quality", applyLook);
// Put on, taken off and how finely it's done change from the next visit. How strong is at once.
remember("corners", () => {});
remember("corners-strength", (input) => (cornersSetting = Number(input.value)));
remember("motion", (input) => (motion.amount = Number(input.value)));
remember("gentle", (input) => (Flicker.isGentle = (input as HTMLInputElement).checked));
remember("wakefulness", (input) => (world.wakefulness = Number(input.value) || 1));
// With the eyes as they are: set while paused, it dropped how used to the dark they'd got until play went on.
remember("bright", (input) => (lens.imageProcessing.exposure = EXPOSURE * (brightSetting = Number(input.value) || 1) * eyes));
remember("volume", (input) => (audio.volume = Number(input.value)));
remember("dispatch-voice", (input) => (audio.hearsDispatch = (input as HTMLInputElement).checked));
remember("music", (input) => (audio.score.volume = Number(input.value)));
remember("text-size", fitText);
remember("backed", (input) => document.body.classList.toggle("backed", (input as HTMLInputElement).checked));
// Every setting as it came, each told it's changed so that it's put on and remembered. Not full screen, which is the window's,
// nor what's only for testing.
document.getElementById("reset-settings")!.addEventListener("click", () => {
  for (const input of document.querySelectorAll<HTMLInputElement | HTMLSelectElement>("#panel-settings :is(input, select):not(#dev *, #full-screen)")) {
    if (input instanceof HTMLSelectElement) input.selectedIndex = Math.max(0, [...input.options].findIndex((o) => o.defaultSelected));
    else if (input.type === "checkbox") input.checked = input.defaultChecked;
    else input.value = input.defaultValue;
    input.dispatchEvent(new Event("input"));
  }
});

// Laptops often have a fast graphics card and a slow one, and the browser may pick the slow one whatever it's asked for.
const { renderer } = engine.getGlInfo();
if (/intel(?!.*\barc.* [ab]\d{3})|radeon(?!.*\b(rx|pro|vii|r9|hd)\b)|swiftshader|llvmpipe|basic render/i.test(renderer)) {
  // As in "ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001900) Direct3D11 vs_5_0 ps_5_0, D3D11)".
  const [, card] = /(?:ANGLE \([^,]*, )?(.*?)(?: \(0x| Direct3D|,|$)/.exec(renderer.replace(/\((tm|r)\)/gi, ""))!;
  const note = document.getElementById("slow-card")!;
  note.hidden = false;
  note.firstElementChild!.textContent = `The browser is using a slow graphics card, ${card}. If the computer has a faster one, choose it for the browser in the system's graphics settings.`;
}

const fullScreen = document.getElementById("full-screen") as HTMLInputElement;
// The desktop app's window is full screen, not the page, so Escape doesn't leave it.
if (desktop) {
  fullScreen.checked = desktop.isFullScreen();
  fullScreen.addEventListener("input", () => desktop!.setFullScreen(fullScreen.checked));
  desktop.onFullScreen((on) => (fullScreen.checked = on));
} else fullScreen.addEventListener("input", () => void (fullScreen.checked ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => {}));
document.addEventListener("fullscreenchange", () => {
  fullScreen.checked = document.fullscreenElement !== null;
  // Escape pauses and stays in full screen, and Ctrl with W no longer closes anything, where that's allowed.
  const { keyboard } = navigator as Navigator & { keyboard?: { lock?(keys: string[]): Promise<void>; unlock?(): void } };
  if (fullScreen.checked) keyboard?.lock?.(["Escape", "KeyW", "KeyN", "KeyT"]).catch(() => {});
  else keyboard?.unlock?.();
});

/**
 * Dev only: switches the costly parts of the picture on and off while it runs, so that each can be measured without
 * loading again (`npm run perf`). The bent lens has to stay last, and Babylon puts back whatever it rebuilds at the end,
 * so it's taken off around every change.
 */
const perf = import.meta.env.DEV
  ? (() => {
      const zoomed = () => Number(zoom.value) || 1;
      const keepingOrder = (change: () => void) => {
        view.set("plain", zoomed());
        change();
        view.set("bodycam", zoomed());
      };
      return {
        /** Keeps it drawn this finely (or as now), however slow, where `Pace` would ease off. */
        hold(detail?: number) {
          pace.held = true;
          view.ease = 1;
          if (detail) view.set("bodycam", zoomed(), detail);
        },
        /** Only there to switch off where the quality wasn't "fast" when the page loaded. */
        set corners(on: boolean) {
          if (!hasCorners) return;
          const pipelines = scene.postProcessRenderPipelineManager;
          keepingOrder(() => {
            pipelines.detachCamerasFromRenderPipeline("lens", player.camera);
            pipelines.detachCamerasFromRenderPipeline("corners", player.camera);
            if (on) pipelines.attachCamerasToRenderPipeline("corners", player.camera);
            pipelines.attachCamerasToRenderPipeline("lens", player.camera);
          });
        },
        set bloom(on: boolean) {
          keepingOrder(() => (lens.bloomEnabled = on));
        },
        set grain(on: boolean) {
          keepingOrder(() => {
            hasGrain = on;
            placeGrain(false);
          });
        },
        set shadows(on: boolean) {
          scene.shadowsEnabled = on;
        },
        /** Off is Babylon's own lighting in place of `surface.ts`. */
        set surfaces(on: boolean) {
          surfacesOn(scene, on);
        },
        /** Another officer beside them with their flashlight on everything in view: what playing together costs at its worst. */
        set company(on: boolean) {
          mirror.lightOfficers(on);
          const { camera } = player;
          const p = camera.globalPosition;
          mirror.officers[0].pose = on ? { p: [p.x + 0.5, p.y, p.z], yaw: camera.rotation.y, pitch: camera.rotation.x, down: 0, light: 1, run: false, radio: false, gone: false } : null;
        },
        /** Off is the plain look, which sees less to the sides. */
        set bend(on: boolean) {
          view.set(on ? ("bodycam") : "plain", zoomed());
        },
      };
    })()
  : null;

// Dev-console access.
if (import.meta.env.DEV) Object.assign(window, { spelledOut, ride, scene, sight, pace, weather, view, motion, audio, world, ghost, walkie, figure, simulate, devTools, perf, mirror, together, pursuit, channel, guestRadio, creaks, keeping });
