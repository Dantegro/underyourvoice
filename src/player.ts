import { Color3, Effect, Matrix, Ray, SpotLight, Texture, UniversalCamera, Vector2, Vector3, type AbstractMesh } from "./babylon";
import { isMotel, isStation } from "./site";
import { isOverPool, poolFloor } from "./motelSpots";
import { isOverPit, pitFloor } from "./stationSpots";
import { controls } from "./controls";
import { firstMet, met } from "./acoustics";
import { bounceOf, landingOn, PLAIN_SURFACE, surfaceColor, type Bounce } from "./bounce";
import { Flicker } from "./clock";
import { BODY } from "./bumps";
import { Collapse } from "./collapse";
import { Touch } from "./touch";
import { Door } from "./door";
import { drawTexture } from "./drawn";
import { HideSpot, Hiding, type Hidden } from "./hide";
import { BARRIER, HEIGHT, type Room } from "./house";
import { FrontDoor, Item, LightSwitch } from "./props";
import { drawBeam } from "./textures";
import { together } from "./together";
import { vary } from "./vary";
import type { Interactable, World } from "./world";

/** Seconds without a new place from another officer's game before their stand-in counts as standing still (they come 15 a second). */
const STILL_AFTER = 0.25;
/** How fast how fast they're turning catches up, per second, and a turn in one frame too big to be one (put facing another way). */
const TURN_SETTLES = 10;
const TURN_JUMP = 1;
const REACH = 2;
/**
 * How the flashlight's light falls off (2026-11-28). Babylon's spot lights fade in a straight line to their range, which lit
 * the far end of a hall nearly as well as the walls beside them. Now it's as a bulb's: the square of the distance, softened
 * within `BEAM_SOFT`, and gone at the range. So the walls near them are lit and the end of the hall is left to the dark.
 * Up close it's eased off as well, to `NEAR_LEAST` of itself and all of it by `NEAR_FULL` metres, or whatever's held up in
 * it burns out: a real beam's small hard middle is less than a wall of light. `BEAM_NORM` keeps it as bright as it was at
 * about a metre. Only spot lights with an exponent, which is only the flashlight: the lamps through doorways (`spill.ts`)
 * have none, and keep the straight line their shape was worked out for.
 */
const NEAR_LEAST = 0.62;
const NEAR_FULL = 1.3;
const BEAM_SOFT = 4;
const BEAM_NORM = 0.985;
{
  const { IncludesShadersStore: includes } = Effect;
  const LINEAR = "vec3 lightVectorW=normalize(direction);float attenuation=max(0.,1.0-length(direction)/range);float cosAngle";
  const lights = includes.lightsFragmentFunctions;
  const at = lights.indexOf(LINEAR);
  if (at > lights.indexOf("computeSpotLighting") && lights.indexOf(LINEAR, at + 1) < 0) {
    const f = (n: number) => n.toFixed(4);
    includes.lightsFragmentFunctions = lights.replace(
      LINEAR,
      "vec3 lightVectorW=normalize(direction);float far=length(direction);float attenuation=max(0.,1.0-far/range);" +
        `if(lightData.w>0.5){float edge=max(0.,1.0-pow(far/range,4.0));attenuation=${f(BEAM_NORM)}*edge*edge/(1.0+far*far/${f(BEAM_SOFT ** 2)})` +
        `*mix(${f(NEAR_LEAST)},1.0,smoothstep(0.1,${f(NEAR_FULL)},far));}float cosAngle`,
    );
  } else console.warn("Babylon's shader has changed, so the flashlight lights the end of a hall as well as what's near again");
}
/**
 * Its pattern shapes its shine as well as its light. Babylon puts a light's picture on the light alone, so the shine on
 * glass, tiles and paint kept the whole cone, cut off sharp at its edge: a flat bright disc with a hard rim.
 */
{
  const { IncludesShadersStore: includes } = Effect;
  const LIGHT_ONLY = "info.diffuse*=computeProjectionTextureDiffuseLighting(projectionLightTexture{X},textureProjectionMatrix{X},vPositionW);";
  if (includes.lightFragment.split(LIGHT_ONLY).length === 2) {
    includes.lightFragment = includes.lightFragment.replace(
      LIGHT_ONLY,
      "{vec3 pattern=computeProjectionTextureDiffuseLighting(projectionLightTexture{X},textureProjectionMatrix{X},vPositionW);info.diffuse*=pattern;\n#ifdef SPECULARTERM\ninfo.specular*=pattern;\n#endif\n}",
    );
  } else console.warn("Babylon's shader has changed, so the flashlight's shine is a disc with a hard edge again");
}
/** Seconds of holding E for a door to be eased and not opened, and how far from the nearest of it they can be. */
const EASES_AFTER = 0.28;
/** How far open, as a share, an eased door has to be not to fall shut when let go (`stopPeek`). */
const EASED_OPEN = 0.04;
const EASES_WITHIN = 2.4;
/** How fast they go, the metres between footsteps, how loud those sound, and how loud they are to the house. */
interface Gait {
  speed: number;
  stride: number;
  strength: number;
  noise: number;
}
/** Metres a second for each 1 of the camera's `speed`. */
const PACE = 2 * Math.sqrt(10);
// A walk through a dark house, a frightened run indoors and a creep (2026-12-09; 1.9, 3 and 1 before, a brisk walk outdoors
// and a jog; 1.4 and 3.5 for an afternoon, which was a real careful walk and felt like wading). Strides go with them, so
// that steps come as often as they did, for whatever's listening.
const WALK: Gait = { speed: 1.6 / PACE, stride: 0.85, strength: 1, noise: 0.05 };
const RUN: Gait = { speed: 3.0 / PACE, stride: 1.07, strength: 1.5, noise: 0.5 };
const CREEP: Gait = { speed: 0.9 / PACE, stride: 0.66, strength: 0.55, noise: 0.025 };
/**
 * Metres a second each second it gets going at, and stops at, and how fast it gathers a run once it's past a walk. Only a
 * trace of a body's weight: at what a real one takes (a quarter of a second to walk, a second to run, half of one to stop)
 * the keys answered late, and it played worse for being truer. A walk is there in a twentieth of a second and gone in less,
 * and a run in a fifth: felt as a lean, not waited for.
 */
const STARTS = 32;
const STOPS = 45;
const GATHERS_RUN = 9;
/** Breathing slow on purpose: how much of their pace is left, seconds from one breath to the next, and how loud each is to them and to the house. */
const STEADY_WALKS = 0.6;
const STEADY_BREATH = 2.3;
const STEADY_LOUD = 0.55;
const STEADY_NOISE = 0.06;
/** Eye height standing: twice the collision ellipsoid's half height. */
const EYES = 1.7;
/** How far crouching lowers their eyes, and how quickly, per second. */
const CROUCH = 0.62;
const CROUCH_EASE = 9;
/** The share of that left, walking or running, with the radio in hand and while talking into it. */
const RADIO_IN_HAND = 0.9;
const RADIO_TALKING = 0.8;
/** Materials cut light off at 1, one colour at a time, so much more than that burns a pale disc with a yellow rim. */
const FLASHLIGHT_INTENSITY = 1.45;
/**
 * How far it reaches, in metres, fading to nothing there. It was 14 at 1.7: bright enough at the end of a passage to show
 * the ghost whole. Now a room is lit across and the far end of a passage only just, where what's there is half made out.
 * Up to `BEAM_FULL` something in the beam is lit fully, and less from there out (`beamReaching`).
 */
// 10 since 2026-11-28 (9 for a while, after the picture got brighter). 12 since 2026-12-06, with `BEAM_SOFT` 4 (was 3): at
// 7 m down a hall it gave 0.09 of its light at a metre, and the end showed nothing. Now about 0.2, the same at a metre. 11.5
// later that day: the player wanted it to carry half a metre less.
const FLASHLIGHT_REACH = 11.5;
const BEAM_FULL = 3;
/** Radians across the cone its pattern is drawn over. It was 1.5, which lit most of what's off to the sides outdoors. */
const BEAM_ANGLE = 1.32;
/**
 * It's an old flashlight: now and then it stutters by itself, with nothing to do with anything, so that the light failing isn't
 * always the house. Seconds of it on, on average, between one and the next, how much likelier when they run and it's jolted, how
 * long it stutters, and how often it goes out for a moment as well.
 */
const STUTTERS_EVERY = 170;
const JOLTED = 2.5;
/**
 * Each time it has this visit, the next is this much further off (2026-12-11): a running player's light stuttered seven to nine
 * times in eight minutes, the most repeated note in a visit, and a decoy that often stops being one.
 */
const STUTTERS_LESS = 0.7;
const STUTTERS_FOR = [0.3, 1];
const GOES_OUT = 0.2;
const OUT_FOR = [0.4, 1.3];
/**
 * Where it's held, from the eyes: to the right, down, and forward. Turns with the body, but doesn't tip when looking up or
 * down. Hardly to the right, so that shadows fall away from the player instead of always showing on the left of things.
 */
const HAND = new Vector3(0.05, -0.3, 0.15);
/** How far ahead its beam meets the middle of the view. */
const BEAM_MEETS = 3;
/** The hand follows the view a little late: how fast it catches up, per second, and the furthest behind it gets, in radians. */
const HAND_CATCHES_UP = 8;
const HAND_BEHIND = 0.2;
/** How far fear wanders it and shakes it, in radians, and shakes what's carried, in metres. Never the view: that's queasy. */
const WANDERS = 0.01155;
const TREMBLES = 0.00819;
/** The hand swings with the walk, a little across and a dip at each footfall, in radians at a walk. */
const SWINGS = 0.016;
const DIPS = 0.01;
const CARRIED_TREMBLES = 0.0153;
/** Seconds what's put down takes to go from the hand to where it stands: placed at once, it jumped there. */
const PLACES = 0.22;
/** Metres from the middle of a light switch that looking still finds it: a little past its plate all round. */
const SWITCH_SLACK = 0.1;
/** How far beside the view, in metres, something lying there still counts as aimed at, and how much more for each metre off. */
const ITEM_SLACK = 0.07;
const ITEM_SLACK_PER_METRE = 0.03;
/**
 * How much wider than the beam its shadows are drawn. They're drawn aimed where the hand means to point, without the shake,
 * the walk's swing or the view's motion, so that this much covers all of those. Aimed with the shake, every frame turned the
 * shadow map a little, and the edges of what's in the beam crawled even with the player standing still.
 */
const SHADOW_SPARE = 1.12;
/** Where what's carried is held, in metres from the eyes: ahead along the view, to the right, and down. */
const HOLD = { ahead: 0.6, right: 0.24, down: 0.2 };
/** How much further to the right and down what they have to see past is held. */
const ASIDE = 0.08;
const ASIDE_DOWN = 0.05;
/** Seconds after taking something that what can be done with it is shown though they aren't looking at anywhere to do it. */
const CARRY_HINTS = 4;
/** How far ahead along the view a throw is aimed at, from the hand low and to the right. */
const THROWN_AT = 6;
/** How much of the beam lands near enough to count, for the eyes (`beamLanding`). */
const BOUNCE = 0.075;
/**
 * Light that comes back off what the beam is on (`bounce.ts`): how strong, from a pale surface with all of the beam on it,
 * and how quickly it follows the beam. All of the beam lands wherever it lands, so near or far it sends back as much,
 * only less as it fades toward its range.
 */
const BOUNCE_STRENGTH = 1.5;
const BOUNCE_FOLLOWS = 6;
/** How far before the box the beam lands on, and past it, what it lands on is looked for. */
const LANDING_BEFORE = 0.35;
const LANDING_PAST = 0.6;
/**
 * How many looks running it has to land in another room before it goes there. At the edge of a doorway, with the walk's sway,
 * it landed on either side by turns, and each turn put it out.
 */
const ROOM_AGREES = 3;
/** Outdoors it's kept from the house up to the middle of its outer walls: the siding lit, the rooms behind it not. */
const WALL_SPARE = 0.1;
const BOUNCE_REACH = 8;
const BOUNCE_EVERY = 0.06;
/** Where across the beam that's looked for, and how much each counts: the middle, and four around it. */
const BOUNCE_RAYS: [number, number, number][] = [[0, 0, 0.4], [0.3, 0, 0.15], [-0.3, 0, 0.15], [0, 0.22, 0.15], [0, -0.3, 0.15]];
const BOUNCE_AXES = new Vector3();
/** One of those that met something. */
interface Look {
  ray: Ray;
  distance: number;
  part: number;
}
const blocksSight = (m: AbstractMesh) => m.checkCollisions && m.name !== BARRIER;
/** How much of a step's noise carpet leaves for anything listening. */
const ON_CARPET = 0.75;
/** How much of their pace they keep going backwards. Sideways they keep all of it: stepping round a doorway slower read as the keys dragging. */
const BACKS_AWAY = 0.8;
const SIDEWAYS = 1;
/** How quickly the view follows a step up or down, per second. */
const STEP_EASE = 9;

/**
 * Their eye put to something that stays where it is, such as the peephole in a motel door (`unitDoors.ts`): they can't walk,
 * and using it again steps back.
 */
export interface Peeping {
  readonly prompt: string;
  /** Where they stood, and which way they faced, before they put their eye to it. */
  readonly from: Vector3;
  readonly fromYaw: number;
  leave(): void;
  /** False once they've stepped back. */
  update(dt: number): boolean;
}

export class Player {
  readonly camera: UniversalCamera;
  readonly flashlight: SpotLight;
  readonly flicker: Flicker;
  flashlightOn = true;
  /** When they first went into the house. */
  enteredAt: number | null = null;
  private active = false;
  sprinting = false;
  isCrouched = false;
  /** How far down their eyes are just now. */
  private down = 0;
  /** In the car on the way there (`ride.ts`): they look about, and go nowhere. */
  isSeated = false;
  /** Unconscious. */
  isOut = false;
  /** Their legs going, when it's too much (`collapse.ts`). */
  readonly collapse: Collapse;
  /** What the ghost does to them, right behind them (`touch`). */
  readonly touch: Touch;
  /** Where they're hidden, if they are. */
  hiding: Hidden | null = null;
  /** Their eye's to something (`Peeping`), and they stand where they are until they step back. */
  peeping: Peeping | null = null;
  private held: Item | null = null;
  /** When they took what they're carrying, on the clock. */
  private tookAt = -Infinity;
  /** Put down, and on its way from the hand to where it's to stand (`PLACES`). */
  private placing: { item: Item; on: Vector3; yaw: number; left: number } | null = null;
  /** What they're holding is what using anything would be about: there's nothing else there, or only something to pick up. */
  private putsDown = false;
  /** What there is to walk on. */
  private grounds: AbstractMesh[] = [];
  /** The door they have by the handle, since when, and whether they've begun to ease it. */
  private grip: { door: Door; since: number; easing: boolean; bracing: boolean; fromShut?: boolean } | null = null;
  private aimedAt: Interactable | undefined;
  private lastStep: Vector3;
  /** Height of what the view is standing on. Null until the first update. */
  private standing: number | null = null;
  private byMesh: Map<AbstractMesh, Interactable>;
  private aimables: { solid: AbstractMesh[]; meshes: AbstractMesh[] } | null = null;
  private used = new Map<Interactable, number>();
  private left = new Map<Interactable, boolean>();
  /** How much of the picture the lens leaves at the middle of the sides and the top. */
  visible = new Vector2(1, 1);
  /** Metres a second, along the ground. */
  readonly pace = new Vector3();
  private wasAt: Vector3 | null = null;
  /** Radians a second they're turning, toward their right, smoothed over about a tenth of a second. */
  turning = 0;
  private turnedFrom: number | null = null;
  /** Light coming back off what the flashlight is on. */
  bounce = 0;
  private bounceTo = 0;
  private bounceDue = 0;
  /** Where that light comes back from, as shown, and where it's going to. */
  private readonly bounced: Bounce;
  private readonly bounceAim = { at: new Vector3(), facing: new Vector3(0, 1, 0), color: new Color3() };
  /** The room it's lighting, or null outdoors. */
  private bounceRoom: Room | null | undefined = undefined;
  /** Another room it's landed in, and how many times running: see `ROOM_AGREES`. */
  private nextRoom: Room | null | undefined = undefined;
  private nextRoomFor = 0;
  private handYaw = 0;
  private handPitch = 0;
  /** Where the flashlight's shadows are drawn toward, in the world: see `SHADOW_SPARE`. */
  private readonly steadyAim = new Vector3(0, 0, 1);
  /** Where the beam really points, in the world, shake and all: what's lit, as against where its shadows are drawn. */
  readonly beamAim: () => Vector3;
  private lastYaw = 0;
  private lastPitch = 0;
  private handTime = 0;
  /** Metres walked, for the hand's swing, and how fast they're going, eased. */
  /** Where they are in their walk, a half turn a step: added up step by step, so that a longer or shorter stride doesn't jump it. */
  private handStep = 0;
  private handPace = 0;
  /** How fast they mean to be going along the floor, in metres a second, which their keys bring on and off (`walkLevel`), and the fastest a run has got to yet. */
  private readonly going = new Vector3();
  private gathered = 0;

  constructor(
    private world: World,
    private prompt: HTMLElement,
  ) {
    const { scene } = world;
    // The collision ellipsoid hangs below the camera, so 2 * ellipsoid.y is eye height.
    const camera = new UniversalCamera("player", new Vector3(0, 1.75, -6), scene);
    camera.ellipsoid = new Vector3(BODY.radius, BODY.half, BODY.radius);
    camera.checkCollisions = true;
    camera.applyGravity = true;
    camera.minZ = 0.05;
    camera.fov *= 1.1; // 10% wider than Babylon's default
    camera.speed = WALK.speed;
    camera.inertia = 0.5;
    camera.movement.rotationInertia = 0; // smoothing the mouse only makes it late
    camera.angularSensibility = 1000;
    // Babylon's own would move the view past everything here that decides where they can go, walls included while they're out.
    camera.inputs.removeByType("FreeCameraGamepadInput");
    camera.inputs.removeByType("FreeCameraTouchInput");
    this.camera = camera;
    this.collapse = new Collapse(world, this);
    this.touch = new Touch(world);
    this.walkLevel();
    this.lastStep = camera.position.clone();

    const flashlight = new SpotLight("flashlight", HAND.clone(), new Vector3(0, 0, 1), BEAM_ANGLE, 1.5, scene);
    flashlight.parent = camera;
    flashlight.diffuse = new Color3(1, 0.93, 0.78);
    flashlight.specular = flashlight.diffuse;
    flashlight.range = FLASHLIGHT_REACH;
    flashlight.shadowMinZ = 0.1;
    flashlight.shadowMaxZ = FLASHLIGHT_REACH;
    flashlight.shadowAngleScale = SHADOW_SPARE;
    const ownShadowDirection = flashlight.getShadowDirection.bind(flashlight);
    this.beamAim = () => ownShadowDirection(0);
    flashlight.getShadowDirection = (face) => (flashlight.parent === camera ? this.steadyAim : ownShadowDirection(face));
    this.flashlight = flashlight;
    this.bounced = bounceOf(flashlight);
    // Its pattern. The light's own falloff is left wide, and this does the rest.
    const beam = drawTexture(scene, "beam", 512, 512, drawBeam);
    beam.wrapU = beam.wrapV = Texture.CLAMP_ADDRESSMODE;
    flashlight.projectionTexture = beam;
    flashlight.projectionTextureLightNear = 0.05;
    flashlight.projectionTextureLightFar = 20;
    scene.onBeforeRenderObservable.add(() => {
      // Babylon only works out `globalPosition` with the view, and the last view was drawn with the view's motion on it.
      camera.getViewMatrix();
      this.aimFlashlight(Math.min(0.1, scene.getEngine().getDeltaTime() / 1000));
    });
    this.flicker = new Flicker(world.clock, () => this.applyFlashlight());
    this.applyFlashlight();

    this.byMesh = new Map(world.interactables.map((i) => [i.mesh, i]));
    // Every part of a place to hide is aimed at as it.
    for (const spot of world.hides) for (const mesh of spot.meshes) this.byMesh.set(mesh, spot);

    controls.onPress.add(({ control, down }) => {
      if (!this.active || this.isOut || this.isSeated) return;
      // Down on the floor there's the light, the radio and getting up, and nothing else.
      if (this.collapse.isActive) {
        if (control === "crouch" && down) this.collapse.getUp();
        if (control === "flashlight" && down) this.toggleFlashlight();
        return;
      }
      // Not from a hiding place: it would only work their heart up.
      if (control === "run") this.sprinting = down && !this.hiding;
      // Nobody runs crouched: running stands them up.
      if (control === "run" && down && !this.hiding) this.isCrouched = false;
      if (control === "breath" && !down) this.hiding?.letGo();
      if (control === "use" && !down) this.letGoOfDoor();
      if (!down) return;
      if (control === "crouch" && !this.hiding) {
        this.isCrouched = !this.isCrouched;
        // Crouching stops a run, even with the key still held.
        if (this.isCrouched) this.sprinting = false;
      }
      if (control === "flashlight") this.toggleFlashlight();
      if (control === "use") this.takeHold();
      if (control === "throw") this.throwHeld();
      if (control === "tool" && !this.hiding && !this.world.finds.isReading) this.held?.use();
      if (control === "breath") this.hiding?.holdBreath();
    });
  }

  /** Babylon walks along the view, so looking up or down would slow them. They walk along the ground instead. */
  private walkLevel() {
    const { camera } = this;
    const { keyboard } = camera.inputs.attached;
    keyboard.checkInputs = () => {
      if (!this.active || this.isOut || this.isSeated) return this.going.setAll(0);
      const { x, z } = controls.going;
      const dt = Math.min(0.1, this.world.scene.getEngine().getDeltaTime() / 1000);
      // Babylon adds what's left of the last frame's at half: given half, it settles at what's asked.
      if (!this.hiding && !this.peeping) camera.cameraDirection.addInPlace(this.collapse.shoved(dt).scaleInPlace(0.5));
      if (this.collapse.isActive) {
        camera.cameraDirection.addInPlace(this.collapse.crawl(z, dt).scaleInPlace(0.5));
        this.going.setAll(0);
        return;
      }
      // Worked out here in metres a second, not by Babylon: its own goes with the square root of the frame's time, so a slow
      // frame lost half its walking, and it starts and stops at once.
      const { going } = this;
      const top = camera.speed * PACE;
      // Nobody backs away or steps sideways as fast as they go forward.
      const [ahead, aside] = [z < 0 ? z * BACKS_AWAY : z, x * SIDEWAYS];
      const [sin, cos] = [Math.sin(camera.rotation.y), Math.cos(camera.rotation.y)];
      const wish = new Vector3((aside * cos + ahead * sin) * top, 0, (ahead * cos - aside * sin) * top);
      const now = going.length();
      const gap = Vector3.Distance(wish, going);
      if (gap > 1e-6) Vector3.LerpToRef(going, wish, Math.min(1, ((wish.length() > now ? STARTS : STOPS) * dt) / gap), going);
      // Past a walk it gathers slowly, from however fast they were already going.
      this.gathered = Math.min(top, Math.max(WALK.speed * PACE, Math.min(this.gathered, now) + GATHERS_RUN * dt));
      const fast = going.length();
      if (fast > this.gathered) going.scaleInPlace(this.gathered / fast);
      // Babylon adds what's left of the last frame's at half, as above.
      camera.cameraDirection.addInPlaceFromFloats(going.x * dt * 0.5, 0, going.z * dt * 0.5);
    };
    camera.inputs.rebuildInputCheck();
  }

  get isActive() {
    return this.active;
  }

  /** Turns all player input on or off. */
  setActive(active: boolean) {
    this.active = active;
    this.sprinting = false;
    this.hiding?.letGo(true);
    if (!active) controls.release();
    // Let go of as if the key were, so that a tap just before still opens or shuts it.
    this.letGoOfDoor();
    if (active) this.camera.attachControl(true);
    else this.camera.detachControl();
  }

  get position() {
    return this.camera.globalPosition;
  }

  /** The height of the floor under them, as their eyes stand on it. */
  get floor() {
    return this.camera.position.y - EYES + this.down;
  }

  /** How far crouching has their eyes down. A place to hide has a height of its own. */
  get lowered() {
    return this.hiding ? 0 : this.down;
  }

  /** Crouched, which is never running. */
  get isCreeping() {
    return this.isCrouched;
  }

  /** Where they are in their walk, a half turn for each step, and how much they're walking: 1 at a walk, more running. Both hands swing with it. */
  get walk() {
    return { step: this.handStep, amount: Math.min(1.6, this.handPace / (WALK.speed * PACE)) };
  }

  private get gait() {
    if (this.isCrouched) return CREEP;
    return this.sprinting && !this.isSteadying ? RUN : WALK;
  }

  /**
   * Breathing slow and deep on purpose, anywhere but hidden (there the same key holds it): their heart comes down faster, and in
   * the dark all the way (`heart.ts`). It costs them their pace, it can't be done running, and every breath can be heard.
   */
  get isSteadying() {
    return this.active && !this.isOut && !this.hiding && !this.peeping && !this.collapse.isActive && this.enteredAt !== null && controls.isHeld("breath");
  }

  private nextBreath = 0;
  private breathesIn = true;

  private breatheSlow(dt: number, steadying: boolean) {
    if (!steadying) return void (this.nextBreath = 0);
    this.nextBreath -= dt;
    if (this.nextBreath > 0) return;
    this.nextBreath = STEADY_BREATH;
    this.world.audio.ownBreath(STEADY_LOUD, this.breathesIn);
    this.breathesIn = !this.breathesIn;
    this.world.makeNoise(this.position, STEADY_NOISE);
  }

  get forward() {
    return this.camera.getForwardRay().direction;
  }

  get room() {
    return this.world.roomAt(this.position);
  }

  isFacing(point: Vector3, minDot: number) {
    return Vector3.Dot(this.forward, point.subtract(this.position).normalize()) > minDot;
  }

  /** No wall, door or furniture between the player's eyes, or where they will be, and the point. */
  hasLineOfSight(point: Vector3, from: Vector3 = this.position) {
    return this.blockerTo(point, from) === null;
  }

  /** The first thing between the player's eyes and the point, and how far short of the point it is. */
  blockerTo(point: Vector3, from: Vector3 = this.position) {
    const toPoint = point.subtract(from);
    // Stops short, so a shut door doesn't hide itself. Walls are thicker than that.
    const ray = new Ray(from.clone(), toPoint.normalizeToNew(), Math.max(0, toPoint.length() - 0.1));
    const hit = firstMet(ray, this.world.solid, blocksSight);
    return hit?.pickedMesh ? { mesh: hit.pickedMesh, gap: toPoint.length() - hit.distance } : null;
  }

  /** The point falls inside the picture on screen, edges included, or inside this much of what's drawn, and nothing is in the way. */
  canSee(point: Vector3, within = this.visible) {
    const { camera } = this;
    const engine = this.world.scene.getEngine();
    const width = engine.getRenderWidth();
    const height = engine.getRenderHeight();
    const onScreen = Vector3.Project(point, Matrix.IdentityReadOnly, camera.getTransformationMatrix(), camera.viewport.toGlobal(width, height));
    const inView = onScreen.z > 0 && onScreen.z < 1 && Math.abs(onScreen.x - width / 2) <= (width / 2) * within.x && Math.abs(onScreen.y - height / 2) <= (height / 2) * within.y;
    return inView && this.hasLineOfSight(point);
  }

  /** The point is in the flashlight's beam, and near enough for it to show anything. */
  isLighting(point: Vector3) {
    return this.flashlightOn && this.flicker.level > 0 && this.beamReaching(point) > 0 && this.isFacing(point, 0.88) && this.hasLineOfSight(point);
  }

  /** 0..1, how much of the beam is left this far off: all of it near, fading out toward the end of its reach. */
  beamReaching(point: Vector3) {
    const far = Vector3.Distance(point, this.camera.globalPosition);
    return Math.max(0, Math.min(1, (FLASHLIGHT_REACH - far) / (FLASHLIGHT_REACH - BEAM_FULL)));
  }

  /** When a stand-in's place last changed (`follow`). */
  private followedAt = 0;

  /**
   * Another officer, in the host's game (`mirror.ts`): put where their own game says they are, so that what the ghost asks of
   * a player (where, what room, what they can see and light) is about them. Nothing else of a player is worked out for it.
   */
  follow(eyes: Vector3, yaw: number, pitch: number, down: number, crouched: boolean, running: boolean, lightOn: boolean) {
    const { camera } = this;
    // Where they are comes a few times a second, not every frame: their pace is over the time since it last changed.
    const now = this.world.clock.time;
    if (!eyes.equals(camera.position)) {
      this.pace.copyFrom(eyes).subtractInPlace(camera.position).scaleInPlace(1 / Math.max(0.001, now - this.followedAt)).y = 0;
      if (this.pace.length() > 8) this.pace.setAll(0);
      this.followedAt = now;
    } else if (now - this.followedAt > STILL_AFTER) this.pace.setAll(0);
    this.trackTurn(yaw, now - (this.followedTurnAt ?? now));
    this.followedTurnAt = now;
    camera.position.copyFrom(eyes);
    camera.rotation.set(pitch, yaw, 0);
    camera.getViewMatrix(true);
    this.down = down;
    this.isCrouched = crouched;
    this.sprinting = running;
    if (this.flashlightOn !== lightOn) {
      this.flashlightOn = lightOn;
      this.applyFlashlight();
    }
    if (this.enteredAt === null && this.world.isIndoors(eyes)) this.enteredAt = this.world.clock.time;
  }

  /** Something more that can be used. */
  knowOf(thing: Interactable) {
    this.byMesh.set(thing.mesh, thing);
    this.aimables = null;
  }

  /** What's used, and everything solid that could be in front of it. Made again when what's solid is, as meshes come and go. */
  private get aimable() {
    const { solid } = this.world;
    if (this.aimables?.solid !== solid) this.aimables = { solid, meshes: [...this.byMesh.keys(), ...solid] };
    return this.aimables.meshes;
  }

  /** What's in their hand, if anything is. */
  get holding() {
    return this.held;
  }

  take(item: Item) {
    this.placed();
    this.held = item;
    this.tookAt = this.world.clock.time;
    item.pickUp();
  }

  throwHeld() {
    // At a peephole the hand's at the door's face: nothing goes through it.
    if (!this.held || this.world.finds.isReading || this.peeping) return;
    this.world.habits.threw(this.held);
    const thrown = this.held;
    this.held = null;
    thrown.mesh.position.copyFrom(this.letGoAt(thrown));
    // At what's in the middle of the view, from the hand.
    const toward = this.position.add(this.forward.scale(THROWN_AT)).subtractInPlace(thrown.mesh.position).normalize();
    thrown.letGo(toward.scaleInPlace(7).addInPlaceFromFloats(0, 1, 0));
    // It goes with them as well, whatever it weighs.
    thrown.velocity.addInPlace(this.pace);
  }

  /** Whatever they're holding, put down where they are: it doesn't go with them to a peephole, in hiding, or the like. */
  setAside() {
    this.putDown();
  }

  /** On a surface they're looking at, or else let go of. */
  private putDown() {
    this.placed();
    if (!this.held) return;
    const on = this.surfaceAimedAt();
    if (on) this.placing = { item: this.held, on, yaw: this.camera.rotation.y, left: PLACES };
    else {
      this.held.mesh.position.copyFrom(this.letGoAt(this.held));
      this.held.letGo(null);
    }
    this.held = null;
  }

  /** What's on its way down onto a surface stood there now. */
  private placed() {
    if (!this.placing) return;
    this.placing.item.setDown(this.placing.on, this.placing.yaw);
    this.placing = null;
  }

  /** Taken out of their hand. */
  letGoOf() {
    this.placed();
    if (!this.held) return;
    this.held.mesh.position.copyFrom(this.letGoAt(this.held));
    this.held.letGo(null);
    this.held = null;
  }

  /**
   * Where it's let go of from: where it's seen, lagging behind the hand, so it doesn't jump to the hand as it goes. Unless
   * that's past or into something solid, as it can be when the view meets a wall, and then where the hand is (`holdPoint`).
   */
  private letGoAt(item: Item) {
    const at = item.mesh.position;
    const to = at.subtract(this.position);
    const far = to.length();
    if (far < 0.05) return this.holdPoint();
    const ray = new Ray(this.position.clone(), to.scaleInPlace(1 / far), far + item.reach);
    return firstMet(ray, this.world.solid, (m) => this.stopsHand(m)) ? this.holdPoint() : at.clone();
  }

  /** What what's in their hand can't go into. Doors too, though they stop blocking while one is pushing into them. */
  private stopsHand(m: AbstractMesh) {
    return blocksSight(m) || m.name === "window" || this.world.doors.some((d) => d.mesh === m) || m === this.world.frontDoor.mesh;
  }

  /** Where it would be put down: the top of what's solid, of something lying there, or the bottom of an open drawer. */
  private surfaceAimedAt() {
    const { world } = this;
    const ray = this.camera.getForwardRay(REACH);
    const hit = firstMet(ray, world.solid, blocksSight);
    const normal = hit?.hit ? hit.getNormal(true) : null;
    let best = hit ? { point: normal && normal.y > 0.7 ? hit.pickedPoint : null, distance: hit.distance } : null;
    // Only onto what stands upright: the box of a ball or a bottle on its side is mostly air, and what was put on it floated.
    const up = new Vector3();
    const upright = (item: Item) => item.mesh.name !== "ball" && Vector3.TransformNormalToRef(Vector3.UpReadOnly, item.mesh.getWorldMatrix(), up).normalize().y > 0.95;
    const lying = world.items.filter((item) => item.isResting && upright(item)).map((item) => item.mesh);
    for (const on of met(ray, lying, () => true)) {
      if (best && best.distance <= on.distance) continue;
      const top = on.pickedMesh!.getBoundingInfo().boundingBox.maximumWorld.y;
      best = { point: new Vector3(on.pickedPoint!.x, top, on.pickedPoint!.z), distance: on.distance };
    }
    for (const openable of world.openables) {
      const bottom = openable.bottomMet(ray, this.held?.reach ?? 0);
      if (bottom && (!best || bottom.distance < best.distance)) best = bottom;
    }
    return best?.point ?? null;
  }

  /** Shoves the player sideways, still stopping at walls. */
  push(by: Vector3) {
    // Knocked out, nothing stops them: a door swinging into them would push them through a wall.
    if (!this.camera.checkCollisions) return;
    // Babylon adds what's left of the last frame's at half: given half, it settles at what's asked (as `walkLevel`).
    this.camera.cameraDirection.addInPlace(by.scale(0.5));
  }

  update(dt: number) {
    const { audio } = this.world;
    const walkie = this.world.handheld ?? this.world.walkie;
    const slowed = walkie.isTalking ? RADIO_TALKING : walkie.isInHand ? RADIO_IN_HAND : 1;
    const steadying = this.isSteadying;
    this.camera.speed = this.gait.speed * slowed * this.collapse.walking * (steadying ? STEADY_WALKS : 1);
    this.breatheSlow(dt, steadying);
    // Hidden or at a peephole too, so a jolt just before eases off and isn't left tilting the view.
    this.collapse.update(dt);
    if (this.hiding) {
      this.camera.speed = 0;
      if (!this.hiding.update(dt)) {
        this.hiding = null;
        this.sprinting = controls.isHeld("run") && !this.isCrouched;
      }
    } else if (this.peeping) {
      this.camera.speed = 0;
      if (!this.peeping.update(dt)) this.peeping = null;
    } else {
      this.followGround(dt);
      if (this.collapse.isActive) this.camera.speed = 0;
      this.crouch(dt);
    }
    this.updateBounce(dt);
    const at = this.camera.position;
    this.pace.copyFrom(at).subtractInPlace(this.wasAt ?? at).scaleInPlace(1 / Math.max(0.001, dt)).y = 0;
    // Put somewhere else, and not walked there.
    if (this.pace.length() > 8) this.pace.setAll(0);
    (this.wasAt ??= new Vector3()).copyFrom(at);
    this.trackTurn(this.camera.rotation.y, dt);
    audio.updateListener(this.camera);

    if (this.enteredAt === null && this.world.isIndoors(this.position)) this.enteredAt = this.world.clock.time;
    this.stutter(dt);

    // Only what can be used, and what's in the way of it.
    const aim = this.camera.getForwardRay(REACH);
    const met = firstMet(aim, this.aimable, (m) => m.isPickable && m.isVisible && m.isEnabled());
    const hit = met?.pickedMesh;
    const used = hit ? this.byMesh.get(hit) : undefined;
    // A bed or a table is somewhere to hide as a whole, and a sheet is aimed at by a box around all of it: what's lying on them,
    // just beside the view, comes first. A watch left on the sheeted chair couldn't be taken, only the sheet touched.
    // Not a bare wall, also invisible: a light switch beside where they aimed is still found on it.
    const isWhole = used instanceof HideSpot || (used !== undefined && hit?.visibility === 0);
    this.aimedAt = isWhole ? (this.itemNear(aim) ?? used) : (used ?? this.switchNear(aim, met?.distance ?? Infinity) ?? this.itemNear(aim));
    if (this.grip) this.easeDoor(this.grip);
    const surface = this.held ? this.surfaceAimedAt() : null;
    // Something with nothing to do just now, such as the front door open, or the top of a bed or a table, is somewhere to put it.
    const aimed = this.aimedAt;
    this.putsDown = this.held !== null && (!aimed || aimed instanceof Item || !aimed.label() || (aimed instanceof HideSpot && surface !== null));
    const uses = this.held?.useLabel();
    const throws = this.held ? `   [${controls.label("throw")}] Throw${uses ? `   [${controls.label("tool")}] ${uses}` : ""}` : "";
    const isEasable = !this.putsDown && this.aimedAt && this.canEase(this.aimedAt) ? this.aimedAt : null;
    // Holding the key goes with the key, and throwing, which is always there while something's carried, last.
    const eases = isEasable ? `   [Hold ${controls.label("use")}] ${isEasable.holdLabel}` : "";
    // Dropping and throwing are said for the first seconds and over somewhere to put it: up the whole time, they were a caption
    // under everything. What it's for, if it's for something, stays.
    const isNew = this.world.clock.time - this.tookAt < CARRY_HINTS;
    const using = uses ? `[${controls.label("tool")}] ${uses}` : "";
    const carrying = isNew ? throws : using && `   ${using}`;
    const label = this.putsDown ? (surface || isNew ? `${surface ? "Put down" : "Drop"}${this.held?.downNote}${throws}` : null) : this.aimedAt?.label() && `${this.aimedAt.label()}${eases}${carrying}`;
    const prompt = this.isOut ? "" : this.collapse.isActive ? this.collapse.prompt : this.world.finds.isReading ? `[${controls.label("use")}] Put it back` : this.hiding ? this.hiding.prompt : this.peeping ? this.peeping.prompt : label ? `[${controls.label("use")}] ${label}` : label === null ? using : label;
    if (this.prompt.hidden === Boolean(prompt)) this.prompt.hidden = !prompt;
    if (prompt && this.prompt.textContent !== prompt) this.prompt.textContent = prompt;

    // Nothing goes with them into hiding, to a peephole or down on the floor, whichever way they got there: each of those lets
    // go of it as it starts, and this is for any way in that doesn't.
    if (this.held && (this.hiding || this.peeping || this.isOut || this.collapse.isActive)) this.letGoOf();
    if (this.placing) {
      const { item, on, yaw } = this.placing;
      item.carry(on.add(new Vector3(0, item.standsAbove, 0)), yaw, dt);
      if ((this.placing.left -= dt) <= 0) this.placed();
    }
    if (this.held) {
      const target = this.holdPoint();
      const { x, y } = this.world.heart.tremor(5);
      const { y: yaw } = this.camera.rotation;
      // Only as it's carried: let go of there, it could be in a wall.
      if (this.held.isHeldAside) target.addInPlaceFromFloats(Math.cos(yaw) * ASIDE, -ASIDE_DOWN, -Math.sin(yaw) * ASIDE);
      target.addInPlaceFromFloats(Math.cos(yaw) * x * CARRIED_TREMBLES, y * CARRIED_TREMBLES, -Math.sin(yaw) * x * CARRIED_TREMBLES);
      this.held.carry(target, yaw, dt);
    }

    // Pushing along the floor isn't walking: it has sounds of its own (`Collapse.crawl`).
    if (this.hiding || this.peeping || this.isOut || this.collapse.isActive) this.lastStep.copyFrom(this.camera.position);
    // Along the floor: crouching or standing up isn't a step, and counted, it gave one away to the ghost.
    const { x: sx, z: sz } = this.lastStep;
    if (Math.hypot(this.camera.position.x - sx, this.camera.position.z - sz) > this.gait.stride) {
      this.lastStep.copyFrom(this.camera.position);
      audio.footstep(this.gait.strength, this.isCrouched);
      // Carpet takes some of it: the motel's units and its corridor are where to go quietly.
      this.world.makeNoise(this.position, this.gait.noise * (audio.floorAt(this.position) === "carpet" ? ON_CARPET : 1));
    }
  }

  /** The body walks on one flat level everywhere. Only the view rises and falls with the grass, steps and floors. */
  private followGround(dt: number) {
    const { camera } = this;
    const down = new Ray(camera.position.clone(), Vector3.Down(), 3);
    if (this.grounds.length === 0) this.grounds = this.world.scene.meshes.filter((m) => m.name === "ground" || m.name === "porch" || m.name === "floor");
    const { x, z } = camera.position;
    // In the motel's drained pool there's no ground: the floor, the steps and the slope to the deep end.
    // And down the garage's pit, its steps and its floor.
    const height = isMotel && isOverPool(x, z) ? poolFloor(x, z) : isStation && isOverPit(x, z) ? pitFloor(z) : this.grounds.reduce((highest, m) => Math.max(highest, groundAt(down, m)), -Infinity);
    if (height === -Infinity) return;
    const before = this.standing ?? 0;
    this.standing = this.standing === null ? height : before + (height - before) * (1 - Math.exp(-STEP_EASE * dt));
    this.raise(this.standing - before);
  }

  private crouch(dt: number) {
    if (this.isOut) return;
    // Going down or getting up, the eyes are where the fall has them.
    const change = this.collapse.isActive ? this.collapse.lowering - this.down : ((this.isCrouched ? CROUCH : 0) - this.down) * (1 - Math.exp(-CROUCH_EASE * dt));
    this.down += change;
    this.raise(-change);
  }

  /** The view, and not the body, which stays as tall: nothing can be crawled under. */
  private raise(by: number) {
    this.camera.position.y += by;
    this.camera.ellipsoidOffset.y -= by;
  }

  /** Their legs have gone (`Collapse.fall`): whatever they had hold of goes, and so does running or crouching. */
  fellDown() {
    this.isCrouched = false;
    this.sprinting = false;
    if (this.grip?.easing) this.letGoOfDoor();
    this.grip = null;
    this.letGoOf();
  }

  /** On their feet again: running if the key's still down. */
  stoodUp() {
    this.sprinting = controls.isHeld("run") && !this.hiding;
  }

  /** They pass out, and their light goes. */
  goUnder() {
    this.collapse.drop();
    this.isOut = true;
    this.isCrouched = false;
    this.sprinting = false;
    if (this.grip?.easing) this.letGoOfDoor();
    this.grip = null;
    // Dropped where the hand was, not set down on whatever they were looking at.
    this.letGoOf();
    this.flashlightOn = false;
    this.applyFlashlight();
  }

  /** `lightOn`: as their flashlight was, for a visit left in the middle (`kept.ts`); otherwise it stays off. */
  comeAround(lightOn = false) {
    this.isOut = false;
    this.sprinting = controls.isHeld("run");
    if (!lightOn) return;
    this.flashlightOn = true;
    this.applyFlashlight();
  }

  hide(spot: HideSpot) {
    // It wouldn't go in with them.
    this.putDown();
    this.sprinting = false;
    if (this.hiding) return;
    this.hiding = new Hiding(this.world, spot, this.camera);
    this.world.walkie.hideWith();
  }

  private canEase(thing: Interactable): thing is Door {
    // Not a guest's yet: easing and leaning on a door are done to their own copy of it, which the host's then puts back.
    return thing instanceof Door && !(thing instanceof FrontDoor) && !thing.isHeld && !thing.isLatchedOn && together.role !== "guest";
  }

  /** A door may only be wanted open a little, so it waits to see how long the key is held. */
  private takeHold() {
    if (this.world.finds.isReading) this.world.finds.putDown();
    else if (!this.hiding && !this.putsDown && this.aimedAt && this.canEase(this.aimedAt)) this.grip = { door: this.aimedAt, since: this.world.clock.time, easing: false, bracing: false };
    else this.use();
  }

  private easeDoor(grip: NonNullable<Player["grip"]>) {
    const { door } = grip;
    if (this.hiding || door.playerDistance > EASES_WITHIN || door.isHeld) return this.letGoOfDoor();
    // Leaning on it while something tries the handle, they keep holding it for as long as the key is down.
    if (!grip.easing && (grip.bracing || door.isTried) && !door.isOpen && this.world.clock.time - grip.since > EASES_AFTER) {
      grip.bracing = true;
      return door.brace();
    }
    if (!grip.easing && !grip.bracing && this.world.clock.time - grip.since > EASES_AFTER) {
      grip.easing = true;
      grip.fromShut = !door.isOpen && !door.isMoving;
      door.startPeek();
    }
    // Eased open past where letting go would let it fall shut again, it's as opened as pushed: what may be standing behind it is offered the same.
    if (grip.easing && grip.fromShut && door.gap > EASED_OPEN) {
      grip.fromShut = false;
      this.world.onOpened.notifyObservers(door);
    }
    if (grip.easing) door.peek();
  }

  private letGoOfDoor() {
    const { grip } = this;
    this.grip = null;
    if (!grip) return;
    if (grip.easing) grip.door.stopPeek();
    else if (!grip.bracing) grip.door.interact();
    this.markUsed(grip.door);
    this.world.habits.used(grip.door);
  }

  private use() {
    if (this.hiding) this.hiding.leave();
    else if (this.peeping) this.peeping.leave();
    else if (this.putsDown) this.putDown();
    else if (this.aimedAt) {
      this.aimedAt.interact();
      this.markUsed(this.aimedAt);
      this.world.habits.used(this.aimedAt);
    }
  }

  /** When, and for a door or a lamp, whether they left it open or lit. */
  private markUsed(thing: Interactable) {
    this.used.set(thing, this.world.clock.time);
    if (thing instanceof Door) this.left.set(thing, thing.isOpen);
    else if (thing instanceof LightSwitch) this.left.set(thing, thing.room.lit);
  }

  /** Whether they left a door open or a lamp lit, the last time they used it. */
  leftAs(thing: Interactable) {
    return this.left.get(thing) ?? null;
  }

  /** Which of these they used last, and when. */
  lastUsed<T extends Interactable>(of: readonly T[]) {
    let last: { thing: T; time: number } | null = null;
    for (const thing of of) {
      const time = this.used.get(thing);
      if (time !== undefined && (!last || time > last.time)) last = { thing, time };
    }
    return last;
  }

  /** When they last used it, if they have. */
  usedAt(thing: Interactable) {
    return this.used.get(thing) ?? null;
  }

  /** They've used it themselves since then. */
  hasUsed(thing: Interactable, since: number) {
    return (this.used.get(thing) ?? -Infinity) >= since;
  }

  /** In front of the player, pulled back so it never ends up inside a wall. */
  private holdPoint() {
    // Low and to the right, in the hand, as against in the middle of everything they look at: centred, a jar or a book was
    // the one thing in the picture.
    const { y: yaw } = this.camera.rotation;
    const aim = this.forward.scale(HOLD.ahead).addInPlaceFromFloats(Math.cos(yaw) * HOLD.right, 0, -Math.sin(yaw) * HOLD.right);
    const far = aim.length();
    const ray = new Ray(this.position.clone(), aim.scaleInPlace(1 / far), far + 0.25);
    const hit = firstMet(ray, this.world.solid, (m) => this.stopsHand(m));
    const distance = hit ? Math.max(0, hit.distance - 0.25) : far;
    const point = this.position.add(ray.direction.scale(distance));
    // Down, but not into a table.
    const down = new Ray(point.clone(), Vector3.Down(), HOLD.down + 0.1);
    const under = firstMet(down, this.world.solid, blocksSight);
    point.y -= under ? Math.max(0, Math.min(HOLD.down, under.distance - 0.1)) : HOLD.down;
    return point;
  }

  /** Times it has stuttered by itself this visit, kept with a visit left in the middle (`kept.ts`). */
  stutters = 0;

  /** Now and then, by itself, and written down in the same words as when it isn't by itself. */
  private stutter(dt: number) {
    const { heart, notebook } = this.world;
    // Not over anything the house is doing with it, a glare included.
    if (!this.flashlightOn || this.flicker.level !== 1 || this.isOut || this.enteredAt === null || !this.world.isIndoors(this.position) || this.world.reading.isDone) return;
    if (Math.random() > (dt / (STUTTERS_EVERY * (1 + STUTTERS_LESS * this.stutters))) * (heart.isRunning ? JOLTED : 1)) return;
    this.stutters++;
    const range = ([min, max]: number[]) => min + Math.random() * (max - min);
    const out = Math.random() < GOES_OUT ? range(OUT_FOR) : 0;
    const stutter = range(STUTTERS_FOR);
    this.flicker.start(stutter, out);
    const again = notebook.hasSeen("flashlight");
    const text = out ? vary("note flashlight died", ["My flashlight died", "Flashlight went dead", "Lost my light", ...(again ? ["My flashlight died again"] : [])]) : vary("note flashlight flicker", ["My flashlight flickered", "Flashlight's acting up", "My light stuttered", ...(again ? ["Flashlight flickering again"] : [])]);
    notebook.addOnceOver({ text, kind: "flashlight", room: this.room.name, weight: 1 }, { after: stutter + 0.3 });
  }

  private toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn;
    if (this.flicker.level > 0) this.world.audio.button();
    else this.world.audio.deadClick(this.position);
    this.applyFlashlight();
  }

  private followedTurnAt: number | null = null;

  private trackTurn(yaw: number, dt: number) {
    if (this.turnedFrom !== null && dt > 0) {
      const by = Math.atan2(Math.sin(yaw - this.turnedFrom), Math.cos(yaw - this.turnedFrom));
      // Set facing another way (hidden, at a peephole, put somewhere), not turned there: as pace is when they're moved.
      if (Math.abs(by) > TURN_JUMP) this.turning = 0;
      else this.turning += (by / dt - this.turning) * (1 - Math.exp(-dt * TURN_SETTLES));
    }
    this.turnedFrom = yaw;
  }

  /** It's parented to the camera, so the pitch has to be taken back out of the hand's place. */
  private aimFlashlight(dt: number) {
    if (this.flashlight.parent !== this.camera) return;
    const { x: pitch, y: yaw } = this.camera.rotation;
    const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)];
    const position = new Vector3(HAND.x, HAND.y * cos + HAND.z * sin, HAND.z * cos - HAND.y * sin);
    // Swings after the view, and is never quite still.
    const behind = (late: number, turned: number) => Math.max(-HAND_BEHIND, Math.min(HAND_BEHIND, (late - (Math.abs(turned) < 1 ? turned : 0)) * Math.exp(-dt * HAND_CATCHES_UP)));
    this.handYaw = behind(this.handYaw, yaw - this.lastYaw);
    this.handPitch = behind(this.handPitch, pitch - this.lastPitch);
    [this.lastYaw, this.lastPitch] = [yaw, pitch];
    if (this.active) this.handTime += dt;
    const { heart } = this.world;
    const shake = 0.004 + WANDERS * (heart?.intensity ?? 0);
    const hand = heart?.tremor(1) ?? { x: 0, y: 0 };
    const t = this.handTime;
    // Swung with the walk, once each way for two steps, a step behind the head, which the view's own dip already moves it with.
    const speed = this.hiding || this.peeping || this.isOut ? 0 : Math.min(4, this.pace.length());
    this.handPace += (speed - this.handPace) * (1 - Math.exp(-dt * 6));
    this.handStep += ((speed * dt) / this.gait.stride) * Math.PI;
    const { step, amount: walking } = this.walk;
    const aside = this.handYaw + shake * (Math.sin(t * 1.3) + 0.5 * Math.sin(t * 3.7 + 1)) + TREMBLES * hand.x + SWINGS * walking * Math.sin(step - 0.6) + this.collapse.lightAside;
    const down = this.handPitch + shake * (Math.sin(t * 1.7 + 2) + 0.5 * Math.sin(t * 4.3)) - TREMBLES * hand.y + DIPS * walking * (Math.abs(Math.sin(step - 0.4)) - 0.5) + this.collapse.lightDown + this.touch.lightDown;
    const direction = new Vector3(-position.x + Math.sin(aside) * BEAM_MEETS, -position.y - Math.sin(down) * BEAM_MEETS, BEAM_MEETS - position.z);
    // Assigned rather than changed in place, which is how the light knows to move its pattern too.
    this.flashlight.position = position;
    this.flashlight.direction = direction.normalize();
    // Run before the view's motion is put on, so the camera's turn here is only the player's.
    const meant = new Vector3(-position.x + Math.sin(this.handYaw) * BEAM_MEETS, -position.y - Math.sin(this.handPitch) * BEAM_MEETS, BEAM_MEETS - position.z);
    Vector3.TransformNormalToRef(meant, Matrix.RotationYawPitchRoll(yaw, pitch, 0), this.steadyAim);
    this.steadyAim.normalize();
  }

  /** A switch the view passes just beside, with nothing nearer in the way: the plate alone is a small thing to have to hit. */
  private switchNear(aim: Ray, blocked: number) {
    let best: LightSwitch | undefined;
    let nearest = SWITCH_SLACK;
    for (const s of this.world.switches) {
      const to = s.mesh.position.subtract(aim.origin);
      const along = Vector3.Dot(to, aim.direction);
      if (along <= 0 || along > REACH || along > blocked + 0.05) continue;
      const off = Math.sqrt(Math.max(0, to.lengthSquared() - along * along));
      if (off < nearest) [best, nearest] = [s, off];
    }
    return best;
  }

  /** What's in front of them to use, if anything. */
  get aimed() {
    return this.aimedAt;
  }

  /** Something lying just beside where they look, in plain sight: a watch or a key is a small thing to have to hit dead on. */
  private itemNear(aim: Ray) {
    const near: { item: Item; off: number }[] = [];
    for (const item of this.world.items) {
      if (!item.isResting || !this.byMesh.has(item.mesh)) continue;
      const center = item.mesh.getBoundingInfo().boundingSphere.centerWorld;
      const to = center.subtract(aim.origin);
      const along = Vector3.Dot(to, aim.direction);
      if (along <= 0 || along > REACH) continue;
      const off = Math.sqrt(Math.max(0, to.lengthSquared() - along * along));
      if (off < ITEM_SLACK + ITEM_SLACK_PER_METRE * along) near.push({ item, off });
    }
    near.sort((a, b) => a.off - b.off);
    return near.find(({ item }) => {
      if (this.world.openables.some((o) => o.shutsIn(item.mesh.position))) return false;
      // Looked at over its top, since what it lies on can be in the way of its middle.
      const { boundingBox, boundingSphere } = item.mesh.getBoundingInfo();
      const over = new Vector3(boundingSphere.centerWorld.x, boundingBox.maximumWorld.y + 0.02, boundingSphere.centerWorld.z);
      return this.hasLineOfSight(over, this.camera.globalPosition);
    })?.item;
  }

  private updateBounce(dt: number) {
    // Only for the eye: with nothing drawn it was a fifth of a simulated visit.
    if (this.world.isUndrawn) return;
    // Eased toward, so it needn't be looked for every frame.
    this.bounceDue -= dt;
    if (this.bounceDue <= 0) {
      this.bounceDue = BOUNCE_EVERY;
      this.bounceTo = this.findBounce();
    }
    const follow = 1 - Math.exp(-dt * BOUNCE_FOLLOWS);
    this.bounce += (this.bounceTo - this.bounce) * follow;
    // Its light follows the beam over a moment, as the eye takes it in, rather than jumping from a chair to the wall behind.
    const { bounced, bounceAim: aim } = this;
    Vector3.LerpToRef(bounced.at, aim.at, follow, bounced.at);
    Vector3.LerpToRef(bounced.facing, aim.facing, follow, bounced.facing);
    bounced.facing.normalize();
    Color3.LerpToRef(bounced.color, aim.color, follow, bounced.color);
    bounced.power = this.flashlight.intensity / FLASHLIGHT_INTENSITY;
  }

  /**
   * Across the beam, not only down its middle: one ray at the end of a hall found nothing near, and all the light the walls
   * beside them were sending back went with it. Then what's really there, where each lands, for its colour and the way it faces.
   */
  private findBounce() {
    const aim = this.bounceAim;
    // Looked for through a flicker too: how bright the flashlight is goes on every frame, not eased (`Bounce.power`).
    if (!this.flashlightOn) {
      aim.color.set(0, 0, 0);
      return 0;
    }
    let sum = 0;
    let landed = 0;
    const looks: Look[] = [];
    for (const [x, y, weight] of BOUNCE_RAYS) {
      const ray = new Ray(this.camera.globalPosition.clone(), new Vector3(), BOUNCE_REACH);
      this.camera.getDirectionToRef(BOUNCE_AXES.set(x, y, 1), ray.direction);
      ray.direction.normalize();
      const hit = firstMet(ray, this.world.solid, blocksSight);
      if (!hit) continue;
      // Falling off as the beam does.
      const part = (weight * Math.max(0, 1 - hit.distance / BOUNCE_REACH)) / (1 + (hit.distance / BEAM_SOFT) ** 2);
      sum += part;
      landed += weight;
      looks.push({ ray, distance: hit.distance, part });
    }
    const power = this.flashlight.intensity / FLASHLIGHT_INTENSITY;
    if (looks.length > 0) this.findLanding(looks, BOUNCE_STRENGTH * landed);
    else aim.color.set(0, 0, 0);
    return power * BOUNCE * Math.min(1, sum * 1.25);
  }

  /**
   * What the beam's light comes back off: the surfaces that are shown, not the plain boxes that stand for them. It comes from
   * the middle of where the beam's light lands in the room it's most in, each part counting as much as the light on it. Until
   * 2026-12-05 it came from wherever the most of it landed alone, so a side of the beam brushing a nearer door frame or picture
   * threw the whole of it across the hall and back.
   */
  private findLanding(looks: Look[], strength: number) {
    const aim = this.bounceAim;
    const shown = (m: AbstractMesh) =>
      m.isVisible && m.isEnabled() && m.visibility > 0 && !!m.material && !m.material.needAlphaBlending() && !m.isDescendantOf(this.camera);
    const landings = looks.map(({ ray, distance, part }) => {
      // Near the box: what's shown can stand a little out from it, or well inside it.
      const hit = landingOn(ray, Math.max(0, distance - LANDING_BEFORE), distance + LANDING_PAST, this.world.scene.meshes, shown);
      const at = hit?.point ?? ray.origin.add(ray.direction.scale(distance));
      const facing = hit?.facing ?? ray.direction.negate();
      // Only into the room it landed in, which a lamp's light keeps to as well. Outdoors, anywhere in front of it but the house.
      const into = at.add(facing.scale(0.1));
      const room = this.world.isIndoors(into) ? this.world.roomAt(into) : null;
      // Fading to nothing at the beam's range.
      const fade = Math.max(0, 1 - distance / FLASHLIGHT_REACH) ** 2;
      return { at, facing, room, part, color: hit ? surfaceColor(hit) : PLAIN_SURFACE, fade };
    });
    const main = landings.reduce((a, b) => (b.part > a.part ? b : a));
    const { room } = main;
    const isIndoors = room !== null;
    const isOut = this.bounced.color.r + this.bounced.color.g + this.bounced.color.b < 0.01;
    if (room !== this.bounceRoom) {
      this.nextRoomFor = room === this.nextRoom ? this.nextRoomFor + 1 : 1;
      this.nextRoom = room;
      // A look or two across the edge of a doorway isn't leaving: it stays as it was.
      if (!isOut && this.nextRoomFor < ROOM_AGREES) return;
      // Gone from one room before it's in the next, or the first would go dark all at once.
      if (!isOut) {
        aim.color.set(0, 0, 0);
        return;
      }
      this.bounceRoom = room;
      this.bounced.isIndoors = isIndoors;
      if (room) {
        this.bounced.low.set(room.minX - 0.15, -0.5, room.minZ - 0.15);
        this.bounced.high.set(room.maxX + 0.15, HEIGHT + 0.5, room.maxZ + 0.15);
      }
    } else this.nextRoomFor = 0;
    const at = new Vector3();
    const facing = new Vector3();
    const color = [0, 0, 0];
    let whole = 0;
    for (const l of landings) {
      if (l.room !== room) continue;
      whole += l.part;
      at.addInPlace(l.at.scale(l.part));
      facing.addInPlace(l.facing.scale(l.part));
      for (let i = 0; i < 3; i++) color[i] += l.color[i] * l.fade * l.part;
    }
    at.scaleInPlace(1 / whole);
    for (let i = 0; i < 3; i++) color[i] /= whole;
    // Into a corner it faces out of it; straight at itself, as it was.
    if (facing.length() < 0.05 * whole) facing.copyFrom(main.facing);
    facing.normalize();
    // Turned to face the other way, it would never come round: put out first, then on again facing the new way.
    if (!isOut && Vector3.Dot(this.bounced.facing, facing) < 0) {
      aim.color.set(0, 0, 0);
      return;
    }
    // Outdoors it has no shadows, so the house is kept out of it, or the rooms behind the siding were lit through it.
    if (!room) this.keepOutOfHouse(at.add(facing.scale(0.1)));
    aim.color.set(color[0], color[1], color[2]).multiplyInPlace(this.flashlight.diffuse).scaleInPlace(strength);
    // Where it was, if there was none: it would come on sweeping across from wherever it last was.
    if (isOut) {
      this.bounced.at.copyFrom(at);
      this.bounced.facing.copyFrom(facing);
    }
    aim.at.copyFrom(at);
    aim.facing.copyFrom(facing);
  }

  /**
   * Outdoors, its space is everything on its own side of the house: cut off at the middle of the outer walls, on whichever side
   * leaves the most of the yard to it. With a back room missing, a corner of the yard has rooms on two sides, and then it's
   * kept from the nearest.
   */
  private keepOutOfHouse(spot: Vector3) {
    const { low, high } = this.bounced;
    low.setAll(-1e4);
    high.setAll(1e4);
    const distance = (r: Room) => Math.hypot(Math.max(r.minX - spot.x, 0, spot.x - r.maxX), Math.max(r.minZ - spot.z, 0, spot.z - r.maxZ));
    const near = this.world.rooms.filter((r) => distance(r) < BOUNCE_REACH);
    if (near.length === 0) return;
    const cutFrom = (rooms: Room[]) => {
      const cuts = [
        { side: "x", isHigh: true, at: Math.min(...rooms.map((r) => r.minX)) - WALL_SPARE, from: spot.x },
        { side: "x", isHigh: false, at: Math.max(...rooms.map((r) => r.maxX)) + WALL_SPARE, from: spot.x },
        { side: "z", isHigh: true, at: Math.min(...rooms.map((r) => r.minZ)) - WALL_SPARE, from: spot.z },
        { side: "z", isHigh: false, at: Math.max(...rooms.map((r) => r.maxZ)) + WALL_SPARE, from: spot.z },
      ] as const;
      // Only a cut with the spot on the yard's side of it, and of those the one furthest from it.
      return cuts.filter((c) => (c.isHigh ? c.from < c.at : c.from > c.at)).sort((a, b) => Math.abs(b.from - b.at) - Math.abs(a.from - a.at))[0];
    };
    const cut = cutFrom(near) ?? cutFrom([near.reduce((a, b) => (distance(b) < distance(a) ? b : a))]);
    if (!cut) return;
    (cut.isHigh ? high : low)[cut.side] = cut.at;
  }

  /** 0..1, how much of the beam lands on something near enough to light it back at them. None at the sky. */
  get beamLanding() {
    return Math.min(1, this.bounce / (0.5 * BOUNCE));
  }

  private applyFlashlight() {
    // As it looks, through the bulb's heat: a stutter dims and swells instead of switching.
    this.flashlight.intensity = this.flashlightOn ? FLASHLIGHT_INTENSITY * this.flicker.shown : 0;
  }
}

/**
 * How high what's under a line straight down is, or -Infinity. The yard is one ground of thousands of triangles, and going
 * through them all every frame was the biggest single cost of walking: its height is read where the line is.
 */
function groundAt(down: Ray, m: AbstractMesh) {
  if (!("getHeightAtCoordinates" in m)) return down.intersectsMesh(m).pickedPoint?.y ?? -Infinity;
  const { minimumWorld: min, maximumWorld: max } = m.getBoundingInfo().boundingBox;
  const { x, y, z } = down.origin;
  if (x < min.x || x > max.x || z < min.z || z > max.z) return -Infinity;
  const height = (m as AbstractMesh & { getHeightAtCoordinates(x: number, z: number): number }).getHeightAtCoordinates(x, z);
  return height <= y && height >= y - down.length ? height : -Infinity;
}
