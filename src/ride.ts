import { Color3, Constants, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Texture, TransformNode, Vector3, VertexBuffer } from "./babylon";
import { buildCabin, DIM, MARSH, TERMINAL, unlit, type Vec } from "./cabin";
import { PARKED } from "./car";
import { canBeLeftAs, type Ending } from "./endings";
import { speakingTime } from "./nerves";
import { slipsFor } from "./speech";
import { CALL_SIGN } from "./walkie";
import { vary } from "./vary";
import { rollOf, seedOf } from "./caseNumber";
import { controls } from "./controls";
import { drawTexture } from "./drawn";
import type { Ghost } from "./ghost";
import { isRoadside } from "./site";
import { ACROSS, clockFace, terminalRows } from "./terminal";
import type { World } from "./world";

type State = "waiting" | "driving" | "arriving" | "parked" | "leaving" | "over" | "boarding" | "sat" | "off";

/** Where the road they're driven along is: nowhere near the house, facing the way the car will be parked, so the sky doesn't turn. */
const AWAY = new Vector3(0, 0, -2600);
/** Which way the car faces, as the parked one does: its front toward -x. */
const HEADING = -Math.PI / 2;
/** Where its cabin's middle is from where `Car` is put. */
const CABIN_AT = -0.12;
/** Their eyes in it: beside dispatch in front, or in the back behind their own officer. Across, up, forward. */
const SEATS: Vec[] = [[-0.36, 1.16, -0.06], [-0.4, 1.13, -1.02]];
/** How far dispatch's head is turned to the place once they've pulled up, which is out of their own window. */
const LOOKS_AT_IT = 0.8;
/** How far round they can look from straight ahead, and up and down. */
const TURNS = 2.5;
const NODS = [-0.95, 0.8];
/** Metres a second: a lane to the house, the highway to the motel. */
const SPEED = isRoadside ? 19 : 12.5;
/** Where the road's middle is from the car's: they keep to the left of a highway, and to the middle of a lane. */
const LANE = isRoadside ? 1.7 : 0;
/** Metres of road to one go of its picture, and of trees to one of theirs. */
const ROAD_TILE = 12;
const WOODS_TILE = 75;
/** How far the trees stand off the road. */
const WOODS_OFF = isRoadside ? 13 : 8.5;
/** Seconds: the opening and the mic check are the drive, and this is only if neither was said. */
const SKIPPED_WITHIN = 2;
/** Seconds to slow down, into black, in it, and out of it again, as they pull up. */
const SLOWS = 2.4;
const DIP = 0.55;
// Long enough in the dark, with the engine dropping, to be the last of the road.
const DARK = 2.0;
/**
 * Seconds parked before the door will open, and of black as they get out. Not while dispatch is still saying what they're
 * there for, beside them: the voice on the radio is first heard once they're out. No longer than `HEARD_OUT`, whatever's said.
 */
const SETTLES = 1;
const HEARD_OUT = 20;
const OUT_DARK = 1.1;
/** How bright the road is in the headlights, and the terminal's face. */
const ROAD = 1.05;
const SCREEN = 0.62;
/** How near the middle of their view the terminal has to be to be read, as a cosine, and how far it's brought up then. */
const READS = 0.93;
const READ_ZOOM = 0.6;
const AMBER = "#ffb040";
/**
 * Going home (`Ride.leave`). Seconds the car waits for them before the night's closed without it, and how near its door
 * they have to be. Then seconds of black getting in, sat there before dispatch says anything, sat at the least and at the
 * most, the starter, and driven for with the last of it going dark. Metres a second each second, and at most.
 */
const WAITS = 50;
const REACH = 2.6;
const IN_DARK = 0.7;
const SAYS_AT = 1.6;
const SITS = 4;
const SITS_MOST = 13;
const STARTER = 1.1;
const GOES_FOR = 8.5;
const GOES_DARK = 1.8;
const PULLS = 1.5;
const TOP = 9;
/** When what the place does behind them is done, from the engine starting, and how far round they're looking as they sit down. */
const SHOWS_AT = 1.5;
/**
 * Seconds into pulling away that the radio, put away, keys once more with them in the car:
 * a call left standing, in their voice, from the house behind them. Only before it can leave as them (visits one and two),
 * so the first that's heard of what a call left standing means is this, and nothing explains it. Marsh doesn't answer.
 */
const LAST_WORD_AT = 2.6;
const LAST_WORDS = ["Still inside.", "I'm still in here.", "Still in the house."];
/**
 * Endings it doesn't come after: what was in it is gone or in the car. A call left standing is what makes a night "signed", so
 * that's where it's mostly heard, with the front door coming open behind them.
 */
const NO_LAST_WORD: Ending[] = ["rest", "brought", "followed"];
const TO_THE_PLACE = 0.85;
/**
 * What dispatch says with them in the car, by how the night came out. One thing, and nothing that says what the page is
 * about to: with somebody in the back it's about them, and with what came out holding their coat they say nothing at all.
 */
const SAID: Partial<Record<Ending, string[]>> = {
  rest: ["Line's been clear since you came out. First time I've known it.", "Listen to that. Nothing on it. Nothing at all.", "It's gone quiet in there. I don't know what you did."],
  brought: ["Out cold already. Leave them be, it's twenty minutes.", "Don't wake them. Let somebody else ask the questions."],
  sent: ["Second car's four minutes out. It's theirs now.", "They'll go in after us. Not our night any more."],
  wrong: ["Second car's on its way. I hope you heard what you heard.", "They're sending two in. On your say."],
  closed: ["All on paper. Somebody else's night, next time.", "That's it filed. They'll send somebody out again. They always do."],
  open: ["We'll be back out here. We always are.", "Not much to file. I've had worse come out of there."],
  left: ["Nobody in there. That's what I'm writing. ...I hope I've got that right.", "You're sure about in there. ...All right. All right."],
  signed: ["Don't look at the door, 12. Eyes front.", "I heard it too. We're going."],
};

/** How lit the road is by their own headlights, at a place in the car's own space. */
function pool(x: number, z: number) {
  const ahead = z - 2.3;
  if (ahead < 0.4) return 0;
  const along = Math.min(1, ahead / 5) / (1 + (ahead / 20) ** 2);
  const wide = 1.5 + 0.17 * ahead;
  return along * Math.exp(-(x * x) / (2 * wide * wide));
}

/**
 * The drive there (notes/play.md, "The drive"): beside dispatch in their car, at night, while they say what the opening call and
 * the mic check used to say at a locked front door. They can look about, and read the county's terminal (`terminal.ts`). It's
 * as long as what's said, then they're parked at the gate with the house past dispatch's window, and get out when they choose.
 *
 * None of it is lit by a light: the cabin's own glow is worked out once into its corners, and the road is drawn as its
 * headlights leave it. The road is somewhere else altogether, moved under a car that stays where it is, and pulling up is a
 * cut: the place itself is only ever seen from the car standing still. Nothing ever happens in here.
 */
export class Ride {
  state: State = "waiting";
  private readonly root: TransformNode;
  private readonly outside: TransformNode;
  private readonly cabin: StandardMaterial;
  private readonly face: DynamicTexture;
  private readonly head: Mesh;
  private readonly body: Mesh;
  readonly riders: Mesh[];
  /** Whoever's small and in the back as they're driven home. */
  private readonly small: Mesh;
  /** Going home: how the night came out, what's to be done once they're gone, and how far along it is. */
  private away: { ending: Ending; done: () => void; waited: number; isNear: boolean; said: boolean; heard: boolean; shown: boolean; lastWord?: boolean } | null = null;
  private readonly road: { mesh: Mesh; picture: Texture };
  private readonly woods: Mesh[] = [];
  private readonly things: { mesh: Mesh; material: StandardMaterial; color: Color3; x: number; z: number; every: number }[] = [];
  private readonly wipers: Mesh[] = [];
  private readonly lamps: { node: TransformNode; material: StandardMaterial; shell: StandardMaterial; z: number; next: number };
  private readonly dip: HTMLElement;
  private readonly screenAt = new Vector3();
  private readonly marshAt = new Vector3();
  private readonly roll = rollOf(seedOf(78));
  rows: string[] = [];
  private shownFace = "";
  private seat = 0;
  private time = 0;
  private since = 0;
  private speed = SPEED;
  private gone = 0;
  private zoom = 1;
  /** How wide their view was last left: set by anything else since (the settings), it's taken as it is. */
  private fov = 0;
  private bump = 0;
  private nextBump = 3;
  private turned = 0;
  private engine: ReturnType<World["audio"]["startEngine"]> | null = null;
  private kept = { collides: true, falls: true };
  /** They're out of the car: put at the door, with their light on. */
  onOut = () => {};

  constructor(
    private world: World,
    private ghost: Ghost,
    private prompt: HTMLElement,
  ) {
    const { scene } = world;
    // Built at nothing, facing +z with dispatch on the right, and put where it goes once it's all there.
    const root = (this.root = new TransformNode("ride", scene));
    this.outside = new TransformNode("ride-outside", scene);
    this.outside.parent = root;

    const unlitNamed = (name: string) => unlit(scene, name);
    // The inside of the car, which is the one seen through the glass of the car at the gate (`cabin.ts`).
    const cabin = buildCabin(scene, "ride", true);
    cabin.root.parent = root;
    this.cabin = cabin.material;
    this.body = cabin.body;
    this.head = cabin.head;
    // Whoever else is riding, playing together: their own officer in front, seen from the back, and the other behind.
    this.riders = [cabin.rider(-0.36, -0.06), cabin.rider(-0.4, -1.0)];
    this.small = cabin.small(0, -1.0);
    // Sat up enough that their head is against the back window: lower, there was nothing to tell them from the seat.
    this.small.position.y = 0.19;
    this.small.setEnabled(false);
    // What the terminal says, in the amber of its tube.
    this.face = new DynamicTexture("ride-screen", { width: 512, height: 384 }, scene, true);
    cabin.screen.diffuseTexture = this.face;
    cabin.screen.emissiveColor.setAll(SCREEN);
    const lights: Mesh[] = [];

    // Rain on the windscreen, as on the house's panes, and the wipers through it. Not beside them: that near, it hid the night.
    const wet = world.weather.wetGlass;
    if (wet) {
      const pane = (corners: Vec[]) => {
        const film = new Mesh("ride-wet", scene);
        film.setVerticesData(VertexBuffer.PositionKind, corners.flat());
        // As much of the picture as there's glass, so the drops are no longer one way than the other.
        const [across, up] = [Math.hypot(corners[1][0] - corners[0][0], corners[1][2] - corners[0][2]), Math.hypot(corners[3][1] - corners[0][1], corners[3][2] - corners[0][2])];
        film.setVerticesData(VertexBuffer.UVKind, [0, 0, 0.5 * across, 0, 0.5 * across, up, 0, up]);
        film.setIndices([0, 1, 2, 0, 2, 3]);
        film.createNormals(false);
        film.material = wet;
        lights.push(film);
      };
      pane([[-0.76, 0.93, 0.93], [0.76, 0.93, 0.93], [0.66, 1.41, 0.33], [-0.66, 1.41, 0.33]]);
      const black = unlitNamed("ride-wiper");
      for (const x of [-0.5, 0.2]) {
        const wiper = MeshBuilder.CreateTube("ride-wiper", { path: [new Vector3(0, 0, 0), new Vector3(0, 0.5, 0)], radius: 0.008, tessellation: 6 }, scene);
        // Lying in the glass: tipped back as it is, and swept round what it's fixed by.
        const pivot = new TransformNode("ride-wiper", scene);
        pivot.position.set(x, 0.945, 0.925);
        pivot.rotation.x = -Math.atan2(0.6, 0.48);
        pivot.parent = root;
        wiper.parent = pivot;
        wiper.material = black;
        wiper.isPickable = false;
        this.wipers.push(wiper);
      }
    }
    for (const mesh of lights) {
      mesh.parent = root;
      mesh.isPickable = false;
    }

    // The road, as their headlights leave it: lit most a little way out, and nothing to either side.
    const lane = isRoadside ? drawHighway : drawLane;
    const picture = drawTexture(scene, "ride-road", 512, 256, lane);
    picture.wrapU = Texture.CLAMP_ADDRESSMODE;
    picture.wrapV = Texture.WRAP_ADDRESSMODE;
    const [wide, long, from] = [40, 180, -40];
    picture.vScale = long / ROAD_TILE;
    const ground = MeshBuilder.CreateGround("ride-road", { width: wide, height: long, subdivisionsX: 40, subdivisionsY: 120 }, scene);
    ground.position.set(LANE, 0.012, from + long / 2);
    ground.bakeCurrentTransformIntoVertices();
    const at = ground.getVerticesData(VertexBuffer.PositionKind)!;
    const shades: number[] = [];
    for (let i = 0; i < at.length; i += 3) {
      const light = ROAD * (0.012 + pool(at[i], at[i + 2]));
      shades.push(light, 0.94 * light, 0.8 * light, 1);
    }
    ground.setVerticesData(VertexBuffer.ColorKind, shades);
    const asphalt = unlitNamed("ride-road");
    asphalt.diffuseTexture = picture;
    asphalt.emissiveColor.setAll(1);
    ground.material = asphalt;
    ground.parent = this.outside;
    ground.isPickable = false;
    this.road = { mesh: ground, picture };

    // The wood either side, as round the house: the same wall of firs, going by.
    const firs = scene.getMaterialByName("treeline");
    if (firs)
      for (const side of [-1, 1]) {
        const length = WOODS_TILE * 8;
        const wall = MeshBuilder.CreatePlane("ride-woods", { width: length, height: 11, sideOrientation: Mesh.DOUBLESIDE }, scene);
        const uvs = wall.getVerticesData(VertexBuffer.UVKind)!;
        for (let i = 0; i < uvs.length; i += 2) uvs[i] *= length / WOODS_TILE / 5;
        wall.setVerticesData(VertexBuffer.UVKind, uvs);
        wall.rotation.y = Math.PI / 2;
        wall.position.set(LANE + side * WOODS_OFF, 5, 100);
        wall.material = firs;
        wall.parent = this.outside;
        wall.isPickable = false;
        this.woods.push(wall);
      }

    // What stands by the road and comes up out of the dark: poles down one side, a fir here and there nearer than the rest.
    const stands = (mesh: Mesh, albedo: Vec, x: number, z: number, every: number) => {
      const material = unlitNamed("ride-thing");
      mesh.material = material;
      mesh.parent = this.outside;
      mesh.isPickable = false;
      this.things.push({ mesh, material, color: new Color3(...albedo), x, z, every });
    };
    const pole = (() => {
      const post = MeshBuilder.CreateCylinder("ride-pole", { height: 7.5, diameter: 0.22, tessellation: 8 }, scene);
      post.position.y = 3.75;
      const arm = MeshBuilder.CreateBox("ride-pole", { width: 1.7, height: 0.1, depth: 0.1 }, scene);
      arm.position.y = 6.9;
      return Mesh.MergeMeshes([post, arm], true)!;
    })();
    const fir = (() => {
      const trunk = MeshBuilder.CreateCylinder("ride-fir", { height: 2.4, diameter: 0.3, tessellation: 7 }, scene);
      trunk.position.y = 1.2;
      const tiers = [0, 1, 2].map((i) => {
        const tier = MeshBuilder.CreateCylinder("ride-fir", { height: 3.4, diameterTop: 0, diameterBottom: 3.4 - 0.8 * i, tessellation: 9 }, scene);
        tier.position.y = 3 + 1.9 * i;
        return tier;
      });
      return Mesh.MergeMeshes([trunk, ...tiers], true)!;
    })();
    const polesAt = LANE - (isRoadside ? 6.4 : 3.4);
    for (let i = 0; i < 5; i++) stands(i === 0 ? pole : pole.clone("ride-pole"), [0.3, 0.26, 0.2], polesAt, -20 + i * 34, 170);
    for (let i = 0; i < 9; i++) {
      const tree = i === 0 ? fir : fir.clone("ride-fir");
      const side = i % 2 ? 1 : -1;
      tree.scaling.setAll(0.8 + 0.7 * this.roll());
      stands(tree, [0.1, 0.16, 0.1], LANE + side * (WOODS_OFF - 1.5 - 3 * this.roll() ** 2 * (isRoadside ? 2 : 1)), -30 + i * 21 + 9 * this.roll(), 189);
    }

    // Somebody coming the other way, on the highway, now and then: two lamps, and their light through the cabin as they go by.
    const halo = drawTexture(scene, "ride-halo", 64, 64, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.12, "#999");
      g.addColorStop(0.3, "#333");
      g.addColorStop(0.6, "#0c0c0c");
      g.addColorStop(1, "#000");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    const beams = unlitNamed("ride-lamps");
    beams.opacityTexture = halo;
    halo.getAlphaFromRGB = true;
    beams.alphaMode = Constants.ALPHA_ADD;
    // A car, not two lights: a dark body, seen by its own light on the road and by theirs as it nears, two small lamps with a
    // flare no wider than a metre that the fog takes, and the patch they throw on the road ahead of it. Two lamps 2.6 m across
    // with nothing behind them, and no fog on them, read as one glowing disc.
    const oncoming = new TransformNode("ride-lamps", scene);
    oncoming.parent = this.outside;
    const shell = unlitNamed("ride-oncoming");
    shell.diffuseColor.setAll(0);
    for (const [w, h, d, y, z] of [[1.78, 0.62, 4.6, 0.55, 0], [1.42, 0.46, 2.3, 1.09, 0.25]]) {
      const box = MeshBuilder.CreateBox("ride-oncoming", { width: w, height: h, depth: d }, scene);
      box.position.set(0, y, z);
      box.material = shell;
      box.parent = oncoming;
      box.isPickable = false;
    }
    for (const x of [-0.62, 0.62]) {
      const lamp = MeshBuilder.CreatePlane("ride-lamps", { size: 0.7 }, scene);
      lamp.position.set(x, 0.62, -2.6);
      lamp.billboardMode = Mesh.BILLBOARDMODE_ALL;
      lamp.material = beams;
      lamp.parent = oncoming;
      lamp.isPickable = false;
    }
    const thrown = MeshBuilder.CreateGround("ride-lamps", { width: 3.4, height: 9 }, scene);
    thrown.position.set(0, 0.03, -7.2);
    thrown.material = beams;
    thrown.parent = oncoming;
    thrown.isPickable = false;
    oncoming.setEnabled(false);
    this.lamps = { node: oncoming, material: beams, shell, z: 0, next: isRoadside ? 9 + 10 * this.roll() : Infinity };

    // To black and back, as they pull up and as they get out.
    this.dip = document.createElement("div");
    this.dip.style.cssText = "position:fixed;inset:0;z-index:8;background:#000;pointer-events:none;opacity:0";
    document.body.append(this.dip);

    this.put(AWAY);
    this.draw();
    controls.onPress.add(({ control, down }) => {
      if (control !== "use" || !down || !world.player.isActive) return;
      if (this.canGetOut) this.getOut();
      else if (this.isWaiting && this.away!.isNear) this.board();
    });
  }

  private put(at: Vector3) {
    const was = this.marshAt.clone();
    this.root.position.copyFrom(at);
    this.root.rotation.y = HEADING;
    this.root.computeWorldMatrix(true);
    Vector3.TransformCoordinatesToRef(new Vector3(...TERMINAL), this.root.getWorldMatrix(), this.screenAt);
    Vector3.TransformCoordinatesToRef(new Vector3(...MARSH), this.root.getWorldMatrix(), this.marshAt);
    // Said as the car was moved: it goes on being said in it.
    if (was.lengthSquared() > 0) this.world.audio.carried(was, this.marshAt);
  }

  /** In the car: the game goes no further than what's said in it. */
  get isOn() {
    return this.state !== "waiting" && this.state !== "over";
  }

  /** Every mesh of it, for whatever has to know them all. */
  get meshes() {
    return this.root.getChildMeshes();
  }

  /** As they go in. `seat` 0 beside dispatch, 1 in the back. False if there's no drive: they're put at the door. */
  begin(seat: number, hasCompany: boolean) {
    const { world } = this;
    const { player, weather, walkie, audio } = world;
    // Somebody who joins after the door's open missed it.
    if (world.frontDoor.unlocked) {
      this.putAway();
      return false;
    }
    this.seat = seat;
    this.state = "driving";
    this.rows = terminalRows(world, this.ghost);
    this.riders[0].setEnabled(seat === 1);
    this.riders[1].setEnabled(seat === 0 && hasCompany);
    player.isSeated = true;
    const { camera } = player;
    this.kept = { collides: camera.checkCollisions, falls: camera.applyGravity };
    camera.checkCollisions = camera.applyGravity = false;
    camera.rotation.set(0.06, HEADING, 0);
    weather.isUnderRoof = true;
    if (seat === 0) walkie.beside = this.marshAt;
    this.engine = audio.startEngine(this.front, true);
    this.fov = camera.fov;
    this.sit();
    return true;
  }

  private get front() {
    return this.root.position.add(new Vector3(-1.9, 0.7, 0));
  }

  /** No drive this time, or it's over: nothing of it is left in the world. */
  putAway() {
    this.state = "over";
    this.root.setEnabled(false);
    this.dip.remove();
  }

  /** Each frame they're in it, in real seconds: the clock may be hurried, and the road isn't. */
  update(dt: number) {
    const { world } = this;
    const { clock, walkie, frontDoor, weather, audio } = world;
    this.time += dt;
    this.since += dt;
    // Nothing was said on the way (the scripts, and the dev server's skip): there was no way.
    if (this.state === "driving" && this.time < SKIPPED_WITHIN && (frontDoor.unlocked || walkie.wasIntroSkipped)) return this.out();
    if (this.state === "driving") {
      // The mic check is done, and the door's theirs: they're there.
      if (frontDoor.unlocked || walkie.wasIntroSkipped) this.go("arriving");
    } else if (this.state === "arriving") {
      this.speed = SPEED * Math.max(0.12, 1 - this.since / SLOWS) ** 1.5;
      const black = SLOWS - DIP;
      this.dip.style.opacity = String(Math.min(1, Math.max(0, (this.since - black) / DIP)));
      if (this.since > SLOWS && this.outside.isEnabled(false)) this.park();
      if (this.since > SLOWS + DARK) this.go("parked");
    } else if (this.state === "parked") {
      this.dip.style.opacity = String(Math.max(0, 1 - this.since / (2 * DIP)));
      if (this.since > 2 * DIP) walkie.arrived();
      this.say(this.canGetOut ? `[${controls.label("use")}] Get out` : "");
    } else if (this.state === "leaving") {
      this.dip.style.opacity = String(Math.min(1, this.since / DIP));
      if (this.since > DIP) return this.out();
    } else if (this.away && this.goHome(dt, this.away)) return;
    if (this.outside.isEnabled(false)) this.drive(dt);
    this.engine?.follow(this.front, this.outside.isEnabled(false) ? 0.12 + 0.3 * (this.speed / SPEED) : this.state === "off" ? 0.12 + 0.3 * (this.speed / TOP) : 0);
    this.sit();
    this.read(dt);
    this.marsh(dt);
    // Lightning through the glass, and whoever's passing.
    const passing = this.lamps.node.isEnabled(false) ? Math.max(0, 1 - Math.abs(this.lamps.z - 4) / 22) : 0;
    this.cabin.emissiveColor.setAll(Math.min(1, DIM * (1 + 5 * weather.flash + 1.1 * passing ** 2)));
    const face = clockFace(clock.minutesAt()) + (Math.floor(this.time * 1.6) % 2);
    if (face !== this.shownFace) this.draw();
    audio.updateListener(world.player.camera);
  }

  private get canGetOut() {
    const heard = this.seat !== 0 || !this.world.walkie.isDispatchTalking || this.since > HEARD_OUT;
    return this.state === "parked" && this.since > SETTLES && heard;
  }

  private go(state: State) {
    this.state = state;
    this.since = 0;
  }

  /** The road going under them, and what's beside it going by. */
  private drive(dt: number) {
    const moved = this.speed * dt;
    this.gone += moved;
    this.road.picture.vOffset = (this.gone / ROAD_TILE) % 1;
    for (const wall of this.woods) wall.position.z = 100 - (this.gone % WOODS_TILE);
    for (const thing of this.things) {
      thing.z -= moved;
      if (thing.z < -45) thing.z += thing.every;
      thing.mesh.position.set(thing.x, 0, thing.z);
      const light = 0.012 + 0.3 * pool(thing.x * 0.55, thing.z);
      thing.material.emissiveColor.set(thing.color.r * light, thing.color.g * light * 0.95, thing.color.b * light * 0.85);
    }
    // A hole in the lane now and then.
    this.nextBump -= dt;
    if (this.nextBump < 0) {
      this.nextBump = (isRoadside ? 9 : 3.5) + 7 * this.roll();
      this.bump = (isRoadside ? 0.004 : 0.011) * (0.5 + this.roll());
    }
    this.bump *= Math.exp(-dt * 7);
    const { lamps } = this;
    lamps.next -= dt;
    if (lamps.next < 0 && !lamps.node.isEnabled(false) && this.state === "driving") {
      lamps.next = 14 + 16 * this.roll();
      lamps.z = 190;
      lamps.node.setEnabled(true);
      this.world.audio.unrecorded(() => this.world.audio.carPass(this.front, 190 / (2 * SPEED)));
    }
    if (lamps.node.isEnabled(false)) {
      lamps.z -= 2 * SPEED * dt;
      lamps.node.position.set(2 * LANE, 0, lamps.z);
      lamps.material.emissiveColor.setAll(Math.min(1, 0.25 + 40 / Math.max(8, lamps.z)));
      // Its body by what light reaches it: theirs as it comes into it, and the spill of its own.
      const seen = 0.002 + 0.03 * pool(2 * LANE * 0.55, lamps.z - 2.3);
      lamps.shell.emissiveColor.set(seen * 0.8, seen * 0.82, seen * 0.88);
      if (lamps.z < -30) lamps.node.setEnabled(false);
    }
    if (this.wipers.length > 0) {
      const raining = this.world.weather.rain > 0.05;
      const sweep = raining ? 0.5 - 0.5 * Math.cos(this.time * (2.2 + 2 * this.world.weather.rain)) : 0;
      const angle = 1.35 - 1.75 * sweep;
      for (const wiper of this.wipers) if (wiper.rotation.z !== angle) wiper.rotation.z = angle;
    }
  }

  /** In the black: the same car, stopped at the gate where dispatch's always is, and the road they came by gone. */
  private park() {
    const { world } = this;
    this.outside.setEnabled(false);
    this.put(PARKED.add(new Vector3(CABIN_AT, 0, 0)));
    world.car.show(false);
    this.engine?.stop();
    this.engine = null;
    this.speed = 0;
    for (const wiper of this.wipers) wiper.rotation.z = 1.35;
    world.audio.click(this.front.add(new Vector3(1.6, 0.2, 0.4)));
  }

  private getOut() {
    this.say("");
    this.go("leaving");
    this.world.audio.unrecorded(() => this.world.audio.cupboard(this.world.player.position));
  }

  /** Out of it, by the door or because there was no drive: at the door of the place, the car behind them as it always was. */
  private out() {
    const { world } = this;
    const { player, weather, walkie, audio, clock } = world;
    const wasRiding = this.state === "leaving";
    this.engine?.stop();
    this.engine = null;
    this.say("");
    world.car.show(true);
    weather.isUnderRoof = false;
    walkie.beside = null;
    if (!wasRiding) walkie.gotOut();
    player.isSeated = false;
    const { camera } = player;
    if (camera.fov === this.fov) camera.fov /= this.zoom;
    this.zoom = 1;
    camera.checkCollisions = this.kept.collides;
    camera.applyGravity = this.kept.falls;
    this.state = "over";
    this.root.setEnabled(false);
    this.onOut();
    if (!wasRiding) return this.dip.remove();
    // The car door behind them, and up the path, in the dark of having got out.
    this.dip.style.opacity = "1";
    audio.unrecorded(() => audio.doorShut(PARKED));
    for (const after of [0.35, 0.7]) clock.after(after, () => audio.footstep(0.7, false));
    clock.after(OUT_DARK, () => {
      this.dip.style.transition = "opacity 0.9s";
      this.dip.style.opacity = "0";
      clock.after(1.2, () => this.dip.remove());
    });
  }

  /**
   * Going home (notes/play.md, "The drive back"): the night's closed and they're outside, and the car that brought them is
   * waiting at the gate. They walk to it and get in, and it's the drive there the other way round: beside dispatch, who says
   * one thing, the place past their window, and then it's behind them. What it does as they go is the one thing the night
   * left it able to (`lookBack`). `done` is the page. Not when it's the ghost that came out: that car leaves without them.
   */
  leave(ending: Ending, done: () => void) {
    this.away = { ending, done, waited: 0, isNear: false, said: false, heard: false, shown: false };
    this.world.car.flash();
  }

  /** The car's waiting for them, and they're still on their feet. */
  get isWaiting() {
    return this.away !== null && this.state === "over";
  }

  /** They're in it, going home: the place is still there to be seen, and goes on (`simulateRide`). */
  get isAway() {
    return this.away !== null && this.isOn;
  }

  /** Each frame it waits: the door's theirs once they're at it. Nobody's made to walk to it: after a while it's over anyway. */
  wait(dt: number) {
    const { away } = this;
    if (!away || this.state !== "over") return;
    away.waited += dt;
    if (away.waited > WAITS) {
      this.away = null;
      if (away.isNear) this.say("");
      return away.done();
    }
    const { player } = this.world;
    const at = player.position;
    // Not over what they're aiming at or holding: the key would do both. Their own prompt is written each frame before this.
    const isNear = Math.hypot(at.x - PARKED.x, at.z - PARKED.z) < REACH && !player.aimed && !player.holding;
    if (isNear) this.say(`[${controls.label("use")}] Get in`);
    away.isNear = isNear;
  }

  private board() {
    this.say("");
    document.body.append(this.dip);
    this.dip.style.transition = "";
    this.go("boarding");
    this.world.audio.unrecorded(() => this.world.audio.cupboard(this.world.player.position));
  }

  /** In the black: sat beside dispatch in the car at the gate, looking past them at the place. */
  private getIn(ending: Ending) {
    const { world } = this;
    const { player, weather, walkie, audio } = world;
    this.root.setEnabled(true);
    this.outside.setEnabled(false);
    this.put(PARKED.add(new Vector3(CABIN_AT, 0, 0)));
    world.car.show(false);
    for (const rider of this.riders) rider.setEnabled(false);
    // Between the two seats' backs, where somebody shows against the back window from the front: nearer dispatch's side
    // if they were brought out, and in the middle if they weren't. Behind either seat they couldn't be seen at all.
    const isIn = ending === "brought" || ending === "followed";
    this.small.setEnabled(isIn);
    if (isIn) this.small.position.x = ending === "brought" ? 0.22 : 0.1;
    if (this.rows.length === 0) this.rows = terminalRows(world, this.ghost);
    // How the night went down on the sheet, in its last line: the same cold words whether they were right or not.
    this.rows = [...this.rows.slice(0, 9), `${clockFace(world.clock.minutesAt())}     ${CLEARED[ending]}`.slice(0, 30)];
    this.seat = 0;
    this.speed = 0;
    player.isSeated = true;
    player.flashlight.intensity = 0;
    const { camera } = player;
    this.kept = { collides: camera.checkCollisions, falls: camera.applyGravity };
    camera.checkCollisions = camera.applyGravity = false;
    camera.rotation.set(0.04, HEADING + TO_THE_PLACE, 0);
    weather.isUnderRoof = true;
    walkie.beside = this.marshAt;
    // Put away: the readback had its key (`Readback`, to say a line wasn't right), and with that still taken the set was
    // held up in front of them all the way home.
    walkie.giveBackKeys();
    this.fov = camera.fov;
    this.zoom = 1;
    audio.unrecorded(() => audio.doorShut(PARKED));
    this.sit();
  }

  /** Each frame they're in it going home. True once it's over. */
  private goHome(dt: number, away: NonNullable<Ride["away"]>) {
    const { world } = this;
    if (this.state === "boarding") {
      this.dip.style.opacity = String(Math.min(1, this.since / DIP));
      if (this.since > DIP && !world.player.isSeated) this.getIn(away.ending);
      if (this.since > DIP + IN_DARK) this.go("sat");
    } else if (this.state === "sat") {
      this.dip.style.opacity = String(Math.max(0, 1 - this.since / (2 * DIP)));
      if (!away.said && this.since > SAYS_AT) {
        away.said = true;
        const lines = SAID[away.ending];
        if (lines) world.walkie.say({ line: vary(`home ${away.ending}`, lines), ended: () => (away.heard = true) });
        else away.heard = true;
      }
      if ((away.heard && this.since > SITS) || this.since > SITS_MOST) {
        this.go("off");
        this.engine = world.audio.startEngine(this.front);
      }
    } else if (this.state === "off") {
      if (this.since > STARTER) {
        this.speed = Math.min(TOP, this.speed + PULLS * dt);
        this.put(this.root.position.add(new Vector3(-this.speed * dt, 0, 0)));
      }
      if (!away.shown && this.since > SHOWS_AT) {
        away.shown = true;
        this.lookBack(away.ending);
      }
      if (!away.lastWord && this.since > LAST_WORD_AT) {
        away.lastWord = true;
        this.lastWord(away.ending);
      }
      this.dip.style.opacity = String(Math.min(1, Math.max(0, (this.since - (GOES_FOR - GOES_DARK)) / GOES_DARK)));
      if (this.since > GOES_FOR) {
        this.engine?.stop();
        this.engine = null;
        this.away = null;
        this.state = "over";
        world.walkie.beside = null;
        const { camera } = world.player;
        if (camera.fov === this.fov) camera.fov /= this.zoom;
        this.zoom = 1;
        away.done();
        this.dip.remove();
        return true;
      }
    }
    return false;
  }

  /**
   * What the place does as they pull away, which is whatever the night left in it. Let go, or with what was in it in the
   * car, nothing: it's a house. Signed for what they never said, its front door comes open. Somebody alive left in there
   * moves a curtain to watch them go. Anything else, and a lamp in the nearest room to the road goes on, or goes out.
   */
  private lookBack(ending: Ending) {
    const { world } = this;
    if (ending === "rest" || ending === "brought" || ending === "followed") return;
    if (ending === "signed") return world.frontDoor.open();
    const from = this.root.position;
    const nearest = [...world.windows].sort((a, b) => Vector3.DistanceSquared(a.center, from) - Vector3.DistanceSquared(b.center, from))[0];
    if (!nearest) return;
    if (ending === "left") return nearest.curtain.toggleSilently();
    nearest.spec.room.setLit(!nearest.spec.room.lit);
  }

  /** Their voice on the radio from the house, if a call of its own is still on their log and it can't yet leave as them. */
  private lastWord(ending: Ending) {
    const { world } = this;
    if (canBeLeftAs || NO_LAST_WORD.includes(ending) || !world.log.isSignedForIt) return;
    const said = vary("last word", LAST_WORDS);
    const words = `${CALL_SIGN}. ${said}`;
    const slips = slipsFor(0.5);
    world.walkie.say({ line: said, speaker: CALL_SIGN, softly: true, voice: () => world.audio.tapeVoice(words, speakingTime(words), 0, slips) });
  }

  private say(text: string) {
    if (this.prompt.hidden === Boolean(text)) this.prompt.hidden = !text;
    if (text && this.prompt.textContent !== text) this.prompt.textContent = text;
  }

  /** In their seat: the engine in it, a hole in the road, and no further round than a neck goes. */
  private sit() {
    const { camera } = this.world.player;
    // Still on their feet at its door, in the black of getting in.
    if (this.state === "boarding" && !this.world.player.isSeated) return;
    const [x, y, z] = SEATS[this.seat];
    const moving = this.outside.isEnabled(false) ? this.speed / SPEED : this.state === "off" ? this.speed / TOP : 0;
    const shake = moving * (0.0016 * Math.sin(this.time * 47) + 0.0011 * Math.sin(this.time * 31.3)) + this.bump * Math.sin(this.time * 19);
    Vector3.TransformCoordinatesFromFloatsToRef(x, y + shake, z, this.root.getWorldMatrix(), camera.position);
    camera.rotation.y = Math.min(HEADING + TURNS, Math.max(HEADING - TURNS, camera.rotation.y));
    camera.rotation.x = Math.min(NODS[1], Math.max(NODS[0], camera.rotation.x));
  }

  /** Looked at, the terminal is brought up to read. */
  private read(dt: number) {
    const { camera } = this.world.player;
    const to = this.screenAt.subtract(camera.position).normalize();
    const reading = Vector3.Dot(to, camera.getForwardRay().direction) > READS;
    if (camera.fov !== this.fov) this.zoom = 1;
    const zoom = this.zoom + ((reading ? READ_ZOOM : 1) - this.zoom) * (1 - Math.exp(-dt * 5));
    camera.fov *= zoom / this.zoom;
    this.zoom = zoom;
    this.fov = camera.fov;
  }

  /**
   * Dispatch: breathing, the road in their hands, and a look across now and then while they talk. Pulled up, they're looking
   * at the place, and stay looking at it.
   */
  private marsh(dt: number) {
    const { walkie } = this.world;
    const talking = walkie.isDispatchTalking && this.seat === 0;
    const across = talking ? -0.5 * Math.max(0, Math.sin(this.time * 0.9 + 1)) ** 3 : 0;
    const rest = this.outside.isEnabled(false) || this.speed > 0 ? 0 : LOOKS_AT_IT;
    this.turned += ((across || rest) + 0.04 * Math.sin(this.time * 0.37) - this.turned) * (1 - Math.exp(-dt * 3));
    if (Math.abs(this.head.rotation.y - this.turned) > 0.002) this.head.rotation.y = this.turned;
    const breath = 0.004 * Math.sin(this.time * 1.5);
    if (Math.abs(this.body.position.y - breath) > 0.0005) this.body.position.y = this.head.position.y = breath;
  }

  /** The terminal's face: the county's header and the time, what's on the call, and the cursor after it. */
  private draw() {
    const { clock } = this.world;
    const time = clockFace(clock.minutesAt());
    const isLit = Math.floor(this.time * 1.6) % 2 === 0;
    this.shownFace = time + (isLit ? 0 : 1);
    const c = this.face.getContext() as CanvasRenderingContext2D;
    const [w, h] = [512, 384];
    c.fillStyle = "#0a0602";
    c.fillRect(0, 0, w, h);
    // A tube's glow behind the letters, brightest in the middle.
    const g = c.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 340);
    g.addColorStop(0, "rgba(255,160,40,0.1)");
    g.addColorStop(1, "rgba(255,160,40,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.font = "bold 25px 'Courier New', monospace";
    c.textBaseline = "top";
    c.fillStyle = AMBER;
    const head = "CO SHERIFF  MDT-12";
    const lines = [head + time.padStart(ACROSS - head.length), ...this.rows];
    const wide = c.measureText("M".repeat(ACROSS)).width;
    const [left, top, line] = [(w - wide) / 2, 18, 29.5];
    lines.forEach((text, i) => c.fillText(text, left, top + i * line));
    if (isLit) c.fillRect(left, top + lines.length * line + 3, wide / ACROSS, 21);
    // The lines of the tube.
    c.fillStyle = "rgba(0,0,0,0.22)";
    for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
    this.face.update();
  }
}

/** The terminal's last line on the way home, by how it ended: what the county has, not what happened. */
const CLEARED: Record<Ending, string> = {
  rest: "CLEARED. NO FURTHER",
  brought: "CLEARED. 1 TRANSPORTED",
  sent: "2ND UNIT REQUESTED",
  closed: "CLEARED. FILE CLOSED",
  open: "CLEARED. FILE OPEN",
  wrong: "2ND UNIT REQUESTED",
  left: "CLEARED. NO OCCUPANTS",
  followed: "CLEARED. 2 TRANSPORTED",
  signed: "12 STILL LOGGED ON",
  taken: "12 STILL LOGGED ON",
};

/** A lane to a house: two worn tracks in dirt, grass up the middle and to either side. */
function drawLane(c: CanvasRenderingContext2D, w: number, h: number) {
  const across = (metres: number) => (metres / 40) * w;
  const middle = w / 2;
  c.fillStyle = "#3d4a34";
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = Math.random() < 0.5 ? "rgba(20,30,16,0.5)" : "rgba(96,110,74,0.35)";
    c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 2 + Math.random() * 7);
  }
  c.fillStyle = "#5a5142";
  c.fillRect(middle - across(1.9), 0, across(3.8), h);
  for (let i = 0; i < 900; i++) {
    c.fillStyle = Math.random() < 0.5 ? "rgba(40,34,26,0.5)" : "rgba(128,118,98,0.4)";
    c.fillRect(middle - across(1.9) + Math.random() * across(3.8), Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 4);
  }
  c.fillStyle = "rgba(34,30,24,0.6)";
  for (const side of [-1, 1]) c.fillRect(middle + side * across(0.85) - across(0.3), 0, across(0.6), h);
  c.fillStyle = "rgba(70,84,54,0.55)";
  c.fillRect(middle - across(0.3), 0, across(0.6), h);
}

/** A county highway: two lanes of old asphalt, a broken line down the middle, gravel and then grass. */
function drawHighway(c: CanvasRenderingContext2D, w: number, h: number) {
  const across = (metres: number) => (metres / 40) * w;
  const middle = w / 2;
  c.fillStyle = "#39432f";
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = Math.random() < 0.5 ? "rgba(20,30,16,0.5)" : "rgba(96,110,74,0.35)";
    c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 2 + Math.random() * 7);
  }
  c.fillStyle = "#6a655a";
  c.fillRect(middle - across(4), 0, across(8), h);
  c.fillStyle = "#3f3f3d";
  c.fillRect(middle - across(3.1), 0, across(6.2), h);
  for (let i = 0; i < 1200; i++) {
    c.fillStyle = Math.random() < 0.5 ? "rgba(20,20,20,0.5)" : "rgba(110,110,104,0.3)";
    c.fillRect(middle - across(3.1) + Math.random() * across(6.2), Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 5);
  }
  c.fillStyle = "#b09a52";
  c.fillRect(middle - across(0.07), 0, Math.max(2, across(0.14)), h * 0.34);
  c.fillStyle = "rgba(170,168,156,0.8)";
  for (const side of [-1, 1]) c.fillRect(middle + side * across(2.9) - 1, 0, 2, h);
}
