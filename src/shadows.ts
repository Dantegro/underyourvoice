import { ShadowGenerator, Vector3, type AbstractMesh, type DirectionalLight, type Scene, type SpotLight } from "./babylon";
import type { Room } from "./house";
import type { Sight } from "./sight";

/** Walls, floors and ceilings surround a lamp, so they've nothing to cast a shadow on. */
const SHELL = ["detail-wall", "floor", "ceiling"];
const MAP_SIZE = 2048;

/** Changes whenever any of them has moved. */
const stateOf = (meshes: AbstractMesh[], from: number) => meshes.reduce((sum, m) => (sum * 31 + m.uniqueId + m.getWorldMatrix().updateFlag) | 0, from);

function sharp(light: SpotLight | DirectionalLight, casters: AbstractMesh[]) {
  const shadows = new ShadowGenerator(MAP_SIZE, light);
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  shadows.bias = 0.0005;
  shadows.normalBias = 0.01;
  for (const mesh of casters) shadows.addShadowCaster(mesh, false);
  return shadows.getShadowMap()!;
}

/** Shadows of what's in reach of the flashlight and in front of it, not behind walls, and none while it's off. */
export function castBeamShadows(scene: Scene, light: SpotLight, casters: AbstractMesh[], sight: Sight) {
  const map = sharp(light, casters);
  const reached: AbstractMesh[] = [];
  const toward = new Vector3();
  map.getCustomRenderList = (_, list) => {
    reached.length = 0;
    const at = light.getAbsolutePosition();
    const aim = light.getShadowDirection();
    for (const mesh of list ?? []) {
      // It's held next to the eyes, so it's the same walls that are in the way.
      if (!sight.couldShow(mesh)) continue;
      const { centerWorld, radiusWorld } = mesh.getBoundingInfo().boundingSphere;
      centerWorld.subtractToRef(at, toward);
      if (toward.length() - radiusWorld < light.range && Vector3.Dot(toward, aim) > -radiusWorld) reached.push(mesh);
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

/** The moon doesn't move, so its shadows are only drawn again when something they're of does. */
export function castMoonShadows(scene: Scene, light: DirectionalLight, casters: AbstractMesh[]) {
  const map = sharp(light, casters);
  map.refreshRate = 0;
  const movable = casters.filter((m) => !m.isWorldMatrixFrozen);
  let drawn = NaN;
  let next = 0;
  scene.onBeforeRenderObservable.add(() => {
    const now = performance.now();
    if (now < next) return;
    next = now + MOON_EVERY;
    const state = stateOf(movable, 0);
    // Drawing it before its shaders have compiled would leave it empty.
    if (state === drawn || !map.isReadyForRendering()) return;
    drawn = state;
    map.resetRefreshCounter();
  });
  // How far it has to reach is worked out from everything it's of, for every frame. Once will do: the house stays where it is.
  map.onAfterUnbindObservable.addOnce(() => {
    light.autoUpdateExtends = false;
    light.autoCalcShadowZBounds = false;
  });
}

/**
 * Shadows of what each lamp lights. They're drawn again only when something in the room has moved, or the lamp has, since
 * each takes six passes over the room.
 */
export function castLampShadows(scene: Scene, rooms: Room[], casters: AbstractMesh[], sight: Sight) {
  const able = new Set(casters.filter((m) => !SHELL.includes(m.name)));
  for (const room of rooms) {
    const { light } = room;
    // Past the globe it hangs in, and as far as it reaches.
    light.shadowMinZ = 0.15;
    light.shadowMaxZ = light.range;
    const shadows = new ShadowGenerator(768, light, true, null, true);
    shadows.usePoissonSampling = true;
    shadows.blurScale = 1; // wider, its four samples show as separate edges
    shadows.bias = 0.0025;
    shadows.normalBias = 0.01;
    // The room's walls would light these up a little.
    shadows.darkness = 0.3;
    const map = shadows.getShadowMap()!;
    map.refreshRate = 0;
    const inRoom = () => light.includedOnlyMeshes.filter((m) => able.has(m));
    // Now and not only when it's lit: materials leave out lights whose list is empty.
    map.renderList = inRoom();

    let drawn = NaN;
    scene.onBeforeRenderObservable.add(() => {
      if (light.intensity === 0 || !sight.seen.has(room)) return;
      const meshes = inRoom();
      const state = stateOf(meshes, Math.round(light.position.x * 5000) * 31 + Math.round(light.position.z * 5000));
      if (state === drawn) return;
      map.renderList = meshes;
      if (!map.isReadyForRendering()) return;
      drawn = state;
      map.resetRefreshCounter();
    });
  }
}
