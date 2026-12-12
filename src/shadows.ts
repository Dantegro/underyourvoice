import { ShadowGenerator, Vector3, type AbstractMesh, type DirectionalLight, type Scene, type SpotLight } from "./babylon";
import { lightChanges, THROUGH_SHADE, type Room } from "./house";
import type { Sight } from "./sight";

/** Flat against something or under everything, so the flashlight gets no shadow from them that could be told. */
const FLAT = ["floor", "ceiling", "detail-rug", "detail-art", "detail-mirror"];
/**
 * How small something may look from the flashlight, in radians, before its shadow is left out. At 0.012 a cup's came on
 * three metres off as they walked up, where it could be seen to; at half that it's six, where it's a soft smudge.
 */
const TINY = 0.006;
/** Walls, floors and ceilings surround a lamp, so they've nothing to cast a shadow on. */
const SHELL = ["detail-wall", "floor", "ceiling"];
/**
 * Metres, the radius round it, under which something casts no shadow from the moon or a lamp. A cup's would be a blur in
 * maps that coarse, and every flight of one had them drawn again over and over. The flashlight has its own rule.
 */
const SMALL = 0.1;
const isSmall = (m: AbstractMesh) => m.getBoundingInfo().boundingSphere.radiusWorld < SMALL;

/**
 * How wide the flashlight's bulb and reflector are, as a share of what its shadow map covers. Filtered evenly, the shadow of a
 * door frame on the passage ceiling was a hard black cut-out, sharper than anything else in the picture.
 */
const BEAM_SOURCE = 0.06;

/** Changes whenever any of them has moved. */
const stateOf = (meshes: AbstractMesh[], from: number) => meshes.reduce((sum, m) => (sum * 31 + m.uniqueId + m.getWorldMatrix().updateFlag) | 0, from);

/**
 * `source` is how wide the light is, as a share of what its map covers, for a shadow sharp where a thing meets what it
 * falls on and softer further off; without, it's filtered evenly.
 */
function sharp(light: SpotLight | DirectionalLight, casters: AbstractMesh[], size: number, source = 0) {
  const shadows = new ShadowGenerator(size, light);
  if (source > 0) {
    shadows.useContactHardeningShadow = true;
    shadows.contactHardeningLightSizeUVRatio = source;
  } else shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  shadows.bias = 0.0005;
  shadows.normalBias = 0.01;
  for (const mesh of casters) shadows.addShadowCaster(mesh, false);
  return shadows.getShadowMap()!;
}

/**
 * Shadows of what's in reach of the flashlight and in front of it, not behind walls, and none while it's off. None of what's
 * in their other hand, which is right in front of it and would throw its shadow over everything.
 */
export function castBeamShadows(scene: Scene, light: SpotLight, casters: AbstractMesh[], sight: Sight, size: number, held: () => AbstractMesh | null) {
  const map = sharp(light, casters.filter((m) => !FLAT.includes(m.name)), size, BEAM_SOURCE);
  const reached: AbstractMesh[] = [];
  const toward = new Vector3();
  map.getCustomRenderList = (_, list) => {
    reached.length = 0;
    const at = light.getAbsolutePosition();
    const aim = light.getShadowDirection();
    // As wide as the shadow map is drawn, which is wider than the beam so that its shake stays inside it.
    const sin = Math.sin((light.angle * light.shadowAngleScale) / 2);
    const cos = Math.cos((light.angle * light.shadowAngleScale) / 2);
    const hand = held();
    for (const mesh of list ?? []) {
      if (mesh === hand) continue;
      // It's held next to the eyes, so it's the same walls that are in the way. Not on the title, where it's in the house
      // with somebody else and the eyes are out in the yard (`leftInside.ts`): the walls round it weren't seen from there,
      // so they threw no shadow, and its light came out through the corners of the house (2026-12-09).
      if (light.parent && !sight.couldShow(mesh)) continue;
      const { centerWorld, radiusWorld } = mesh.getBoundingInfo().boundingSphere;
      centerWorld.subtractToRef(at, toward);
      const away = toward.length();
      if (away - radiusWorld > light.range || radiusWorld < TINY * away) continue;
      // Outside the cone of it.
      const ahead = Vector3.Dot(toward, aim);
      const aside = Math.sqrt(Math.max(0, away * away - ahead * ahead));
      if (aside * cos - ahead * sin < radiusWorld && ahead > -radiusWorld) reached.push(mesh);
    }
    return reached;
  };
  let on = true;
  scene.onBeforeRenderObservable.add(() => {
    if (on === light.intensity > 0) return;
    on = !on;
    map.refreshRate = on ? 1 : 0;
  });
}

/** Milliseconds between redrawing the moon's shadows while things keep moving, as the swing does in the wind: it's the whole house. */
const MOON_EVERY = 90;
/** Metres from the eye within which something moving gets its moon shadow redrawn every frame. */
const MOON_NEAR = 4;
/** Metres further than that within which it's looked for, since that's only worked out every `MOON_EVERY`. */
const NEAR_SLACK = 1.5;
/** How much further than the house its shadow reaches on the ground, in metres the way the light goes. */
const GROUND_PAST = 6;

/** The moon doesn't move, so its shadows are only drawn again when something they're of does. */
/**
 * `size` covers the whole place, yard and all: at 1024 that was four centimetres a texel, and the shafts through a window
 * came in stairs. It's drawn again only when something near moves, so a finer one costs little.
 */
export function castMoonShadows(scene: Scene, light: DirectionalLight, casters: AbstractMesh[], sight: Sight, size: number, held: () => AbstractMesh | null, shell: Set<AbstractMesh>) {
  const map = sharp(light, casters.filter((m) => !isSmall(m)), size);
  map.refreshRate = 0;
  // Only what's in a space that can be seen: the rest is behind walls, which are in their own rooms, and was most of the
  // cost of every redraw, the whole house each time something moved nearby (2026-11-28). What's in their hand moves every
  // frame and would have it drawn again each time, so it has no moon shadow while it's held.
  // The house's outside (`shell`: roofs, siding, porch) always, though it's the yard's and can't be seen from a shut room.
  // Left out, the moon came through the roof, since a ceiling faces down and the moon only sees what faces it, and lit the
  // room under it, cut into slanting bands by its walls (2026-12-05).
  const listed: AbstractMesh[] = [];
  map.getCustomRenderList = (_, list) => {
    const hand = held();
    listed.length = 0;
    for (const m of list ?? []) if (m !== hand && (shell.has(m) || sight.couldShow(m))) listed.push(m);
    return listed;
  };
  const movable = map.renderList!.filter((m) => !m.isWorldMatrixFrozen);
  const drawn = new Map<AbstractMesh, number>();
  // Lost with everything else on the graphics card.
  scene.getEngine().onContextRestoredObservable.add(() => drawn.clear());
  let next = 0;
  let near: AbstractMesh[] = [];
  let nearAt = 0;
  /** The spaces it was last drawn for. */
  let drawnFor = new Set(sight.seen);
  // Picked up, its shadow is still where it lay until the map's drawn again without it.
  let wasHeld: AbstractMesh | null = null;
  let hand: AbstractMesh | null = null;
  const hasMoved = (m: AbstractMesh) => m !== hand && drawn.get(m) !== m.getWorldMatrix().updateFlag && sight.couldShow(m);
  // Every frame for something moving close by, such as a door being opened: a shadow a few frames old falls across it, and flickers.
  let eye: Vector3 | undefined;
  const isWithin = (m: AbstractMesh, metres: number) => !!eye && Vector3.DistanceSquared(eye, m.getBoundingInfo().boundingSphere.centerWorld) < metres * metres;
  const isNear = (m: AbstractMesh) => isWithin(m, MOON_NEAR) && hasMoved(m);
  // At once for a room that has just come into view, since what's in it wasn't drawn.
  const sawNew = () => {
    for (const room of sight.seen) if (!drawnFor.has(room)) return true;
    return false;
  };
  const draw = () => {
    for (const m of movable) drawn.set(m, m.getWorldMatrix().updateFlag);
    drawnFor = new Set(sight.seen);
    map.resetRefreshCounter();
  };
  scene.onBeforeRenderObservable.add(() => {
    const now = performance.now();
    hand = held();
    if (hand !== wasHeld && map.isReadyForRendering()) {
      const pickedUp = hand !== null;
      wasHeld = hand;
      if (pickedUp) return draw();
    }
    eye = scene.activeCamera?.globalPosition;
    // What's near enough to look at every frame is found again only now and then, a little further out than it has to be.
    if (now >= nearAt) {
      nearAt = now + MOON_EVERY;
      near = movable.filter((m) => isWithin(m, MOON_NEAR + NEAR_SLACK));
    }
    // Nearness first: asking whether it has moved works out where it is, which is most of a frame's cost here.
    if (now < next && !near.some(isNear)) return;
    next = now + MOON_EVERY;
    // Only for what may be seen to have moved: the swing outside moves in any wind.
    if (!movable.some(hasMoved)) return;
    // Drawing it before its shaders have compiled would leave it empty.
    if (!map.isReadyForRendering()) return;
    draw();
  });
  // A room that has just come into view is known only once what's to be drawn has been worked out, which is still before
  // the shadows are drawn: in time, so that it's never seen a frame without them.
  // One seen before, but out of view while something in it moved (a door the ghost swung), would show its old shadow until
  // the next redraw.
  const seenLast = new Set(sight.seen);
  scene.onAfterActiveMeshesEvaluationObservable.add(() => {
    let isBack = false;
    for (const room of sight.seen) if (!seenLast.has(room)) isBack = true;
    seenLast.clear();
    for (const room of sight.seen) seenLast.add(room);
    if ((sawNew() || (isBack && movable.some(hasMoved))) && map.isReadyForRendering()) draw();
  });
  // How far it has to reach is worked out from everything it's of, for every frame. Once will do: the house stays where it is.
  map.onAfterUnbindObservable.addOnce(() => {
    light.autoUpdateExtends = false;
    light.autoCalcShadowZBounds = false;
    // What they fall on lies past everything they're of, and further than it reaches there are none.
    light.shadowMaxZ! += GROUND_PAST;
    map.resetRefreshCounter();
  });
}

/** The same for a lamp's, which are smaller. */
const LAMP_EVERY = 22;
/**
 * As for the moon's: something moving this near the eye, a door being opened, has them drawn again every frame. Every other
 * frame, the door fell in a shadow of itself a frame old, a band across it that came and went as it swung.
 */
const LAMP_NEAR = 4;

/**
 * Shadows of what each lamp lights. They're drawn again only when something in the room has moved, or the lamp has, since
 * each takes six passes over the room.
 */
export function castLampShadows(scene: Scene, rooms: Room[], casters: AbstractMesh[], sight: Sight, size: number, held: () => AbstractMesh | null) {
  // Nor what's flat against a wall or the floor, whose shadow is under it.
  const able = new Set(casters.filter((m) => !SHELL.includes(m.name) && !FLAT.includes(m.name) && !isSmall(m)));
  for (const room of rooms) {
    const { light } = room;
    // Past the globe it hangs in, and as far as it reaches. A standing lamp's shade is nearer than that, and in its shadows.
    light.shadowMinZ = room.hangs ? 0.15 : 0.03;
    light.shadowMaxZ = light.range;
    // Coarser than the others is plenty over eight metres, and it takes six of them.
    const shadows = new ShadowGenerator(size, light, false, null, true);
    shadows.usePoissonSampling = true;
    shadows.blurScale = 1; // wider, its four samples show as separate edges
    shadows.bias = 0.0025;
    shadows.normalBias = 0.01;
    // The room's walls would light these up a little. Under a lamp's shade it's what comes through the shade (`Room.gives`).
    shadows.darkness = room.hangs ? 0.3 : THROUGH_SHADE;
    const map = shadows.getShadowMap()!;
    map.refreshRate = 0;
    // Each of the six sides only what's in its quarter of the view from the lamp: Babylon draws everything in every one, and
    // a room's took 350 draws (2026-11-28). As for the moon's, what's in their hand moves every frame, so it has none while
    // it's held.
    const faced: AbstractMesh[] = [];
    const toward = new Vector3();
    map.getCustomRenderList = (face, list) => {
      const hand = held();
      const at = light.getAbsolutePosition();
      const aim = light.getShadowDirection(face);
      faced.length = 0;
      for (const mesh of list ?? []) {
        if (mesh === hand) continue;
        const { centerWorld, radiusWorld } = mesh.getBoundingInfo().boundingSphere;
        centerWorld.subtractToRef(at, toward);
        const ahead = Vector3.Dot(toward, aim);
        // The side's frustum is a square pyramid, 45 degrees off its axis each way; a sphere reaches it within root 2 times its radius.
        const aside = Math.max(Math.abs(toward.x) * (1 - Math.abs(aim.x)), Math.abs(toward.y) * (1 - Math.abs(aim.y)), Math.abs(toward.z) * (1 - Math.abs(aim.z)));
        if (ahead > -radiusWorld && aside <= ahead + radiusWorld * Math.SQRT2) faced.push(mesh);
      }
      return faced;
    };
    // Worked out again only when what the lamp lights has changed, since it's asked every frame the room is in view.
    let kept: AbstractMesh[] = [];
    /** Of those, what can move: the rest stays put, so only that it's on the list counts, and that's in `keptFor`. */
    let moving: AbstractMesh[] = [];
    let keptFor = [NaN, NaN];
    const inRoom = () => {
      const { length } = light.includedOnlyMeshes;
      if (keptFor[0] === lightChanges() && keptFor[1] === length) return kept;
      keptFor = [lightChanges(), length];
      kept = [...light.includedOnlyMeshes.filter((m) => able.has(m)), ...room.casters];
      moving = kept.filter((m) => !m.isWorldMatrixFrozen);
      return kept;
    };
    // Now and not only when it's lit: materials leave out lights whose list is empty.
    map.renderList = inRoom();

    let drawn = NaN;
    let next = 0;
    scene.getEngine().onContextRestoredObservable.add(() => void (drawn = NaN));
    /** Where each thing that can move was when last looked at. */
    const lookedAt = new Map<AbstractMesh, number>();
    // Nearness first, as for the moon's: asking whether it has moved works out where it is.
    const nearMoved = () => {
      const eye = scene.activeCamera?.globalPosition;
      if (!eye) return false;
      const hand = held();
      for (const m of moving) {
        if (m === hand || Vector3.DistanceSquared(eye, m.getBoundingInfo().boundingSphere.centerWorld) > LAMP_NEAR * LAMP_NEAR) continue;
        if (lookedAt.get(m) !== m.getWorldMatrix().updateFlag) return true;
      }
      return false;
    };
    const look = () => {
      const now = performance.now();
      const meshes = inRoom();
      // Looked at as often as it would be drawn while something moves, and no more.
      next = now + LAMP_EVERY;
      const hand = held();
      // Picking it up or putting it down draws it once, without it or with it.
      const seed = (((keptFor[0] * 31 + keptFor[1]) * 31 + Math.round(light.position.x * 5000)) * 31 + Math.round(light.position.z * 5000)) * 31 + (hand?.uniqueId ?? 0);
      const state = stateOf(hand ? moving.filter((m) => m !== hand) : moving, seed);
      for (const m of moving) lookedAt.set(m, m.getWorldMatrix().updateFlag);
      if (state === drawn) return;
      map.renderList = meshes;
      if (!map.isReadyForRendering()) return;
      drawn = state;
      map.resetRefreshCounter();
    };
    scene.onBeforeRenderObservable.add(() => {
      if (light.intensity === 0 || !sight.seen.has(room) || (performance.now() < next && !nearMoved())) return;
      look();
    });
    // A room just come into view is known only once what's to be drawn has been worked out, still before the shadows are
    // drawn: what moved in there while it was out of sight, a door the ghost swung, was a frame where it had been.
    let wasSeen = false;
    scene.onAfterActiveMeshesEvaluationObservable.add(() => {
      const isSeen = sight.seen.has(room);
      if (isSeen && !wasSeen && light.intensity > 0) look();
      wasSeen = isSeen;
    });
  }
}
