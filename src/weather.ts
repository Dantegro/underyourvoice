import { isMotel, isStation } from "./site";
import { POOL, walkwayRoof } from "./motelSpots";
import { CANOPY } from "./stationSpots";
import {
  Color3,
  Constants,
  Effect,
  MaterialPluginBase,
  Mesh,
  MeshBuilder,
  Scene,
  ShaderMaterial,
  StandardMaterial,
  Texture,
  Vector3,
  Vector4,
  VertexData,
  type DirectionalLight,
  type HemisphericLight,
  type MaterialDefines,
  type UniformBuffer,
} from "./babylon";
import { Flicker } from "./clock";
import { drawTexture } from "./drawn";
import { HEIGHT, type Outline } from "./house";
import type { World } from "./world";

export type Sky = "clear" | "fog" | "rain" | "storm";

/** How likely each is, and what it's like: cloud 0..1, fog per metre, rain and wind 0..1. */
/** `mist` is how much lies along the ground outside, 0..1: most on a still night, and torn up by wind. */
const SKIES: Record<Sky, { odds: number; cloud: number; fog: number; rain: number; wind: number; mist: number }> = {
  clear: { odds: 2, cloud: 0.35, fog: 0.011, rain: 0, wind: 0.25, mist: 0.75 },
  fog: { odds: 2.5, cloud: 0.7, fog: 0.05, rain: 0, wind: 0.1, mist: 1 },
  rain: { odds: 2.5, cloud: 0.85, fog: 0.02, rain: 0.6, wind: 0.45, mist: 0.4 },
  storm: { odds: 3, cloud: 1, fog: 0.022, rain: 1, wind: 1, mist: 0.15 },
};

const MOONLIGHT = 1.4;
// A moon's light is near white to the eye, a little cold: at (0.6, 0.72, 1) the yard was a day-for-night blue card.
const MOON = new Color3(0.78, 0.84, 0.95);
const SUN = new Color3(1, 0.82, 0.62);
const DAYLIGHT = 1.9;
const DAY_BREAKS_IN = 75;
const BOLT = new Color3(0.85, 0.9, 1);
/** The sky at the horizon, and what a flash and the morning add to it. */
const HORIZON = new Color3(0.0075, 0.0105, 0.0165);
const FLASHED = new Color3(0.05, 0.055, 0.07);
const MORNING = new Color3(0.16, 0.135, 0.115);
/**
 * The fill that's left in a dark room, the night's own light come in and gone round: from above, a touch cold, and only about
 * a third of it from below. The same from every side, the dark had no top or bottom, and one dark room read as any other.
 * Now floors and the tops of things hold a little of it, walls less, ceilings and undersides least.
 */
const FILL_ABOVE = new Color3(1.04, 1.07, 1.14);
const FILL_BELOW = new Color3(0.38, 0.36, 0.34);
/**
 * The night sky's own light, on what's outdoors only (2026-11-28): with the moon the only light out there, everything in its
 * shadow went pure black. A moonlit night's shadows are a deep blue, lit by the whole sky. `SKY_FILL` is about a quarter of
 * the moon; less under cloud. Undersides get `SKY_BELOW` of it, from the ground.
 */
const SKY_FILL = 0.2;
const SKY = new Color3(0.55, 0.6, 0.72);
const SKY_BELOW = new Color3(0.16, 0.18, 0.18);
/** Seconds between bolts at a storm's height. */
const BOLTS = { min: 9, max: 38 };
const SPEED_OF_SOUND = 340;
/** How much of it covers other sounds, under a roof and not. */
const DIN_INDOORS = 0.07;
const DIN_OUTDOORS = 0.2;
/** How much gets in with everything shut, how much more by something wide open right there, and the most. */
const SHUT_IN = 0.22;
const OPENING = 0.46;
const MOST_INDOORS = 0.8;
/** The thickest the haze gets in the house, a clear night's: thicker lit up the dark far ends of rooms and halls. */
const FOG_INDOORS = 0.011;

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

/** The same ground in pieces that don't overlap: each rectangle less whatever of it those before already cover. */
function apart(rects: Rect[]) {
  const pieces: Rect[] = [];
  for (const rect of rects) {
    let left = [rect];
    for (const o of pieces) {
      left = left.flatMap((r) => {
        if (r.maxX <= o.minX || r.minX >= o.maxX || r.maxZ <= o.minZ || r.minZ >= o.maxZ) return [r];
        const out: Rect[] = [];
        if (r.minX < o.minX) out.push({ ...r, maxX: o.minX });
        if (r.maxX > o.maxX) out.push({ ...r, minX: o.maxX });
        const [minX, maxX] = [Math.max(r.minX, o.minX), Math.min(r.maxX, o.maxX)];
        if (r.minZ < o.minZ) out.push({ minX, maxX, minZ: r.minZ, maxZ: o.minZ });
        if (r.maxZ > o.maxZ) out.push({ minX, maxX, minZ: o.maxZ, maxZ: r.maxZ });
        return out;
      });
    }
    pieces.push(...left);
  }
  return pieces;
}

/**
 * Fog is in the air outside, not in whoever's looking. Each sightline is fogged by how much of it is out of doors and how much
 * under the roof, so stepping over the threshold changes only the half metre that was walked. Until 2026-12-05 the whole
 * scene's fog went thin or thick with where the player stood: a step back off the doorstep tripled the fog on the trees.
 * `fogDepth(eye, at, outdoors)` is how much fog there is between two points, for `exp(-d * d)`. Babylon's materials use it
 * in place of their own, and the figure's shader too. Set once the house's outline is known, before anything is drawn.
 */
export function fogFollowsOutline(outline: Outline) {
  const f = (n: number) => n.toFixed(3);
  const rects = apart(Object.values(outline)).map((r) => `vec4(${f(r.minX)},${f(r.maxX)},${f(r.minZ)},${f(r.maxZ)})`);
  const { IncludesShadersStore: includes } = Effect;
  // Made not to overlap (the motel's wing lies over its main block and rear), so what's under the roof is the share of the
  // line inside each, added up. Only below the
  // ceiling: a sightline from the yard to the roof or the trees beyond crosses the outline above it, in the open air.
  includes.outdoorFog =
    `float underRoof(vec2 a,vec2 d,vec4 r,float b0,float b1){vec2 s=mix(d,vec2(1e-5),vec2(lessThan(abs(d),vec2(1e-5))));` +
    `vec2 t0=(vec2(r.x,r.z)-a)/s,t1=(vec2(r.y,r.w)-a)/s,lo=min(t0,t1),hi=max(t0,t1);` +
    `return max(0.,min(min(hi.x,hi.y),b1)-max(max(lo.x,lo.y),b0));}\n` +
    `float fogDepth(vec3 eye,vec3 at,float outdoors){vec2 a=eye.xz,d=at.xz-eye.xz;float inside=0.,dy=at.y-eye.y,b0=0.,b1=1.;` +
    `if(abs(dy)>1e-5){float c=(${f(HEIGHT)}-eye.y)/dy;if(dy>0.)b1=min(b1,c);else b0=max(b0,c);}else if(eye.y>${f(HEIGHT)})b1=0.;` +
    rects.map((r) => `inside+=underRoof(a,d,${r},b0,b1);`).join("") +
    `inside=min(inside,1.);return distance(eye,at)*mix(outdoors,min(outdoors,${FOG_INDOORS.toFixed(4)}),inside);}\n`;
  // Only in the standard material's: the fog of particles and lines has no place in the world to go by.
  const { ShadersStore: shaders } = Effect;
  const shader = shaders.defaultPixelShader;
  const [declared, mixed] = ["#include<fogFragmentDeclaration>", "#include<fogFragment>"];
  if (shader.includes("fogDepth")) return;
  if (shader.split(declared).length === 2 && shader.split(mixed).length === 2)
    shaders.defaultPixelShader = shader
      .replace(declared, `${declared}\n#ifdef FOG\n#include<outdoorFog>\n#endif\n`)
      .replace(mixed, "#ifdef FOG\n{float depth=fogDepth(vEyePosition.xyz,vPositionW,vFogInfos.w);color.rgb=mix(vFogColor,color.rgb,clamp(exp(-depth*depth),0.,1.));}\n#endif\n");
  else console.warn("Babylon's shader has changed, so fog is as thick indoors as out");
}

/**
 * How much more of the moon's light there is on what's under the roof than out in the yard (2026-12-10). A moonlit floor
 * under a window was 3 in 255, so the dark in the house had no shape and a figure in it nothing to be seen against: what the
 * eyes see of moonlight indoors, once used to the dark, is far more than a camera does. Outdoors is as it was.
 */
export const MOON_INDOORS = 5;
/**
 * Metres in from the outline's outside edge where it starts, and where it's all there: past the outside walls, their windows
 * and what hangs at them, then over a hand's breadth or so, so that nothing near a window has a seam in it.
 */
const IN_FROM_WALLS: [number, number] = [0.3, 0.65];

/**
 * The parts of the pieces' edges that are the outline's outside: an edge, less where another piece lies against it. As
 * segments, low end first.
 */
function outside(pieces: Rect[]) {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  const less = (spans: [number, number][], [lo, hi]: [number, number]) =>
    spans.flatMap(([a, b]): [number, number][] => (hi <= a || lo >= b ? [[a, b]] : ([[a, Math.min(b, lo)], [Math.max(a, hi), b]] as [number, number][]).filter(([c, d]) => d - c > 1e-4)));
  const segments: [number, number, number, number][] = [];
  for (const r of pieces) {
    // Across x at a z, and across z at an x, each with what lies against it on the other side.
    for (const [z, against] of [[r.minZ, "maxZ"], [r.maxZ, "minZ"]] as const) {
      let spans: [number, number][] = [[r.minX, r.maxX]];
      for (const o of pieces) if (o !== r && near(o[against], z)) spans = less(spans, [o.minX, o.maxX]);
      for (const [a, b] of spans) segments.push([a, z, b, z]);
    }
    for (const [x, against] of [[r.minX, "maxX"], [r.maxX, "minX"]] as const) {
      let spans: [number, number][] = [[r.minZ, r.maxZ]];
      for (const o of pieces) if (o !== r && near(o[against], x)) spans = less(spans, [o.minZ, o.maxZ]);
      for (const [a, b] of spans) segments.push([x, a, x, b]);
    }
  }
  return segments;
}
/** The moon's light on a clear night, its colour's parts added up, past which it's lightning or the day (`MOONLIGHT`, `MOON`). */
const MOON_DIFFUSE = MOONLIGHT * (MOON.r + MOON.g + MOON.b) + 0.05;

/**
 * Gives the moon's light `MOON_INDOORS` times over on anything under the roof, inside the outline and below the ceiling, by
 * the standard material's light code. The moon is told from the other directional lights (the hand's own) by sending back
 * nothing (`specular` black). Set once the outline is known, before anything is drawn.
 */
export function moonFollowsOutline(outline: Outline) {
  const f = (n: number) => n.toFixed(3);
  // Pulled in past the outside walls, their windows and what hangs at them: seen from the yard, a window's frame, glass and
  // curtain given the moon five times over shone like a lit room. Only from the outside edge: where two pieces meet inside the
  // house is no edge, and stepping there put a line across the moonlight on a floor.
  const pieces = apart(Object.values(outline));
  const rects = pieces.map((r) => `vec4(${f(r.minX)},${f(r.maxX)},${f(r.minZ)},${f(r.maxZ)})`);
  const edges = outside(pieces).map(([x0, z0, x1, z1]) => `d=min(d,distance(p.xz,clamp(p.xz,vec2(${f(x0)},${f(z0)}),vec2(${f(x1)},${f(z1)}))));`);
  const { IncludesShadersStore: includes } = Effect;
  const LINE = "diffuseBase+=info.diffuse*shadow;";
  const fragment = includes.lightFragment;
  if (includes.lightsFragmentFunctions.includes("moonIndoors") || !fragment.includes(LINE)) {
    if (!fragment.includes(LINE)) console.warn("Babylon's shader has changed, so the moon is as faint indoors as out");
    return;
  }
  includes.lightsFragmentFunctions +=
    `\nfloat moonIndoors(vec3 p){if(p.y>${f(HEIGHT)})return 1.;bool inside=false;` +
    rects.map((r) => `inside=inside||(p.x>${r}.x&&p.x<${r}.y&&p.z>${r}.z&&p.z<${r}.w);`).join("") +
    "if(!inside)return 1.;float d=1e3;" +
    edges.join("") +
    `return mix(1.,${MOON_INDOORS.toFixed(2)},smoothstep(${f(IN_FROM_WALLS[0])},${f(IN_FROM_WALLS[1])},d));}\n`;
  const at = fragment.indexOf(LINE);
  includes.lightFragment =
    fragment.slice(0, at) +
    // Moonlight only: lightning and the day breaking drive the same light far harder, and given five times over indoors they burnt
    // the rooms out. So it goes back to 1 as the light gets past what a clear moon gives (`MOON_DIFFUSE`).
    "\n#if defined(DIRLIGHT{X}) && !defined(PBR)\nif(dot(light{X}.vLightSpecular.rgb,vec3(1.))<0.0001)" +
    `info.diffuse*=mix(moonIndoors(vPositionW),1.,clamp((dot(light{X}.vLightDiffuse.rgb,vec3(1.))-${f(MOON_DIFFUSE)})/${f(MOON_DIFFUSE / 2)},0.,1.));\n#endif\n` +
    fragment.slice(at);
}

/** How much rain on windows is heard with none of them near, how near one has to be to be all that's heard, and how far off they count. */
const FAR_PANES = 0.4;
const BY_PANE = 1.6;
const PANES_WITHIN = 9;
/** Seconds between one look at those and the next. */
const EXPOSED_EVERY = 0.2;

const DROPS = 1300;
const SPLASHES = 350;
/** How far the roofs hang over. */
const EAVES = 0.4;
/** What rain falls in, around the player. */
const BOX = 18;
const DROP_WIDTH = 0.009;
/** Ground mist: thin sheets this high, over this much of the yard around the house's middle. */
const MIST_AT = [0.06, 0.18, 0.32, 0.5, 0.72];
const MIST_SIZE = 76;
const MIST_CENTER = new Vector3(isMotel ? -5 : isStation ? 3.9 : -1.5, 0, 7);

/**
 * 0..1 for a whole-numbered point, for value noise. In whole numbers, because the noise needs a corner's value to come out the
 * same from each cell it's a corner of. In floats, the desktop app (Direct3D 11 on 12) works `hash(i + vec2(1, 0))` out a
 * little differently from the next cell's `hash(i)`, the hash makes that a different value, and the clouds broke into flat
 * patches with straight edges, more of them the longer a visit went on and they drifted. Sine was an earlier cause of the same.
 */
// Highp throughout: a fragment shader's whole numbers are mediump unless said, which some phones take at its word.
const LATTICE_HASH = `
  float hash(vec2 p) {
    highp ivec2 i = ivec2(floor(p));
    highp uvec2 q = uvec2(i) * uvec2(1597334673u, 3812015801u);
    highp uint n = (q.x ^ q.y) * 1597334673u;
    return float(n >> 8) / 16777216.0;
  }`;

// All of these write linear colour: the lens turns it into what's shown.
Effect.ShadersStore.skyVertexShader = `
  precision highp float;
  attribute vec3 position;
  uniform mat4 worldViewProjection;
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = worldViewProjection * vec4(position, 1.0);
  }`;
Effect.ShadersStore.skyFragmentShader = `
  precision highp float;
  uniform vec3 horizon;
  uniform vec3 moon;
  uniform float cloud;
  uniform float time;
  uniform float flash;
  uniform float day;
  varying vec3 vDirection;
  ${LATTICE_HASH}
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return v;
  }
  void main() {
    vec3 d = normalize(vDirection);
    float up = max(d.y, 0.0);
    vec3 color = mix(horizon, vec3(0.0022, 0.0035, 0.008), smoothstep(0.0, 0.55, up));
    // Low down the sky is never quite black: what the air holds of the moon and of towns far off. It's what the trees and the
    // roof stand out against. Not in the fog's colour, which would lift the dark indoors.
    color += vec3(0.011, 0.0125, 0.0155) * (1.0 - smoothstep(0.0, 0.32, up)) * (1.0 - 0.5 * day);
    vec2 sheet = d.xz / (up + 0.18);
    float shape = fbm(sheet * 1.3 + time * 0.012) + 0.25 * fbm(sheet * 4.0 - time * 0.02);
    float cover = smoothstep(0.75 - 0.6 * cloud, 1.0 - 0.35 * cloud, shape);
    cover *= smoothstep(0.0, 0.15, up);
    // Stars, each in its own cell.
    vec2 cell = sheet * 38.0;
    vec2 at = vec2(hash(floor(cell)), hash(floor(cell) + vec2(7, 13))) - 0.5;
    float star = step(0.93, hash(floor(cell) + vec2(3, 29))) * smoothstep(0.09, 0.0, length(fract(cell) - 0.5 - at * 0.6));
    color += star * (0.15 + 0.1 * sin(mod(time * 2.0 + hash(floor(cell)) * 40.0, 6.2831853))) * smoothstep(0.02, 0.3, up) * (1.0 - cover);
    float near = max(dot(d, moon), 0.0);
    // A tight glow, and a wide pale one in the haze round it.
    float glow = pow(near, 220.0) * 0.12 + pow(near, 14.0) * 0.012 + pow(near, 4.0) * 0.006;
    color += vec3(0.75, 0.85, 1.0) * glow * (1.0 - 0.6 * cloud);
    // The moon, with its darker plains.
    float disc = smoothstep(0.99964, 0.99974, near);
    color = mix(color, vec3(0.36, 0.4, 0.46) * (0.72 + 0.5 * fbm(d.xy * 120.0 + 3.0)) * (1.0 - 0.9 * cloud), disc * (1.0 - 0.8 * cloud));
    // Clouds are grey from underneath, lit by the moon through them: brighter the nearer it, and brightest at their thin edges,
    // where it gets through. Dark heavy middles. So the sky has a shape, and isn't only a darker black.
    float thin = 1.0 - smoothstep(0.0, 0.5, cover);
    vec3 clouds = mix(vec3(0.0028, 0.0034, 0.005), vec3(0.016, 0.019, 0.025), fbm(sheet * 2.2 + 4.0)) * (0.8 + 0.5 * pow(near, 2.0));
    clouds += vec3(0.05, 0.055, 0.065) * pow(near, 10.0) * (1.0 - 0.6 * cloud);
    clouds += vec3(0.07, 0.078, 0.09) * pow(near, 24.0) * thin * (1.0 - 0.5 * cloud);
    clouds += vec3(0.75, 0.82, 1.0) * flash * (0.12 + 0.5 * fbm(sheet * 1.7 + 9.0));
    color = mix(color + vec3(0.1, 0.11, 0.14) * flash, clouds, cover * 0.92);
    // Day comes up from the edges.
    vec3 morning = mix(vec3(0.36, 0.27, 0.2), vec3(0.09, 0.13, 0.2), smoothstep(0.0, 0.6, up));
    color = mix(color, morning * (1.0 - 0.35 * cover * cloud), day * (1.0 - 0.45 * smoothstep(0.0, 1.0, up) * (1.0 - day)));
    gl_FragColor = vec4(color, 1.0);
  }`;

Effect.ShadersStore.rainVertexShader = `
  precision highp float;
  attribute vec3 position;
  attribute vec2 uv;
  attribute vec2 uv2;
  uniform mat4 viewProjection;
  uniform vec3 eye;
  uniform float time;
  uniform float wind;
  uniform float rain;
  uniform float pixel;
  uniform vec4 roofs[4];
  uniform vec4 pool;
  uniform vec4 poolFloor;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vSplash;
  bool under(vec2 p, vec4 r) { return p.x > r.x && p.x < r.y && p.y > r.z && p.y < r.w; }
  // How high the ground is there: the motel's drained pool goes down below it (poolFloor in motelSpots.ts, without its steps).
  float ground(vec2 p) {
    if (!under(p, pool)) return -0.15;
    return -0.15 - mix(poolFloor.x, poolFloor.y, clamp((p.y - poolFloor.z) / (poolFloor.w - poolFloor.z), 0.0, 1.0));
  }
  // Without sine, which the desktop app gets wrong far from zero (see the sky's).
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  void main() {
    vUv = uv;
    vSplash = uv2.x;
    vec3 p;
    vec3 corner = vec3(0.0);
    float speed = 8.0 + 2.5 * uv2.y;
    float lean = 0.06 + 0.22 * wind;
    if (vSplash < 0.5) {
      vec3 w = position * ${BOX}.0;
      float fallen = time * speed;
      w.y -= fallen;
      w.x += fallen * lean;
      p = eye + mod(w - eye, ${BOX}.0) - ${BOX / 2}.0;
      vec3 along = normalize(vec3(-lean, 1.0, 0.0));
      vec3 side = normalize(cross(along, eye - p));
      // Narrower than a pixel or so, it would break up into dots. Far off it's fainter instead.
      float away = distance(p, eye);
      float width = max(${DROP_WIDTH}, 1.6 * pixel * away);
      corner = along * (uv.y * (0.35 + 0.35 * uv2.y)) + side * (uv.x - 0.5) * width;
      vAlpha = 0.55 * smoothstep(0.6, 2.0, away) * ${DROP_WIDTH} / width;
    } else {
      // Each lands somewhere new every time it comes around.
      float life = time * 2.2 + uv2.y * 7.0;
      vec2 jump = vec2(hash(vec2(floor(life), position.x * 977.0)), hash(vec2(floor(life) + 51.0, position.z * 977.0)));
      vec2 w = (position.xz + jump) * ${BOX}.0;
      p.xz = eye.xz + mod(w - eye.xz, ${BOX}.0) - ${BOX / 2}.0;
      p.y = ground(p.xz) + 0.005;
      float t = fract(life);
      corner = vec3(uv.x - 0.5, 0.0, uv.y - 0.5) * (0.03 + 0.13 * t);
      vAlpha = (1.0 - t) * 0.6;
    }
    vAlpha *= step(uv2.y, rain);
    // Nothing falls through the roof or the porch, or into the ground.
    bool dry = under(p.xz, roofs[0]) || under(p.xz, roofs[1]) || under(p.xz, roofs[2]) || under(p.xz, roofs[3]);
    if (dry || p.y < ground(p.xz)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    else gl_Position = viewProjection * vec4(p + corner, 1.0);
  }`;
Effect.ShadersStore.rainFragmentShader = `
  precision highp float;
  uniform float glow;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vSplash;
  void main() {
    vec2 c = vUv * 2.0 - 1.0;
    float ring = smoothstep(0.22, 0.0, abs(length(c) - 0.75));
    float streak = (1.0 - abs(c.x)) * (1.0 - abs(c.y));
    float a = vAlpha * mix(streak, ring, step(0.5, vSplash));
    gl_FragColor = vec4(vec3(0.55, 0.62, 0.75) * glow * a, a);
  }`;

// Ground mist, in thin sheets one over another, so that it's thickest along the ground and thins upward. Drifting with the wind,
// in patches, faded out near the eye (or each sheet shows as a line across whatever stands in it) and never in the house.
Effect.ShadersStore.mistVertexShader = `
  precision highp float;
  attribute vec3 position;
  uniform mat4 viewProjection;
  varying vec3 vPosition;
  void main() {
    vPosition = position;
    gl_Position = viewProjection * vec4(position, 1.0);
  }`;
Effect.ShadersStore.mistFragmentShader = `
  precision highp float;
  uniform vec3 eye;
  uniform vec3 light;
  uniform float time;
  uniform float wind;
  uniform float amount;
  uniform vec4 roofs[3];
  varying vec3 vPosition;
  ${LATTICE_HASH}
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float outside(vec2 p, vec4 r) {
    vec2 d = max(vec2(r.x - p.x, r.z - p.y), vec2(p.x - r.y, p.y - r.w));
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  }
  void main() {
    vec2 p = vPosition.xz;
    float h = vPosition.y;
    // Under the roofs first: indoors the sheets cover the floor of every room, five deep, and there's nothing to draw.
    float away = min(outside(p, roofs[0]), min(outside(p, roofs[1]), outside(p, roofs[2])));
    if (away < 0.1) discard;
    vec2 drift = vec2(0.6, 0.25) * time * (0.025 + 0.09 * wind);
    float n = 0.55 * noise(p * 0.11 + drift + h) + 0.3 * noise(p * 0.27 - drift * 1.7 + 3.1) + 0.15 * noise(p * 0.7 + drift * 2.3);
    float patches = smoothstep(0.25, 0.75, n);
    float a = patches * exp(-h / 0.32) * amount;
    a *= smoothstep(0.1, 1.4, away);
    a *= smoothstep(0.8, 3.2, distance(eye.xz, p));
    a *= 1.0 - smoothstep(${(MIST_SIZE * 0.3).toFixed(2)}, ${(MIST_SIZE * 0.48).toFixed(2)}, distance(p, vec2(${MIST_CENTER.x.toFixed(2)}, ${MIST_CENTER.z.toFixed(2)})));
    a *= 0.32;
    gl_FragColor = vec4(light, a);
  }`;

/**
 * Rain arriving on a pane, on top of what's already there: drops landing and drying, and now and then one running down,
 * stopping and going. Worked out where it's drawn, from the film's own texture coordinates, so it costs nothing per frame here.
 */
class RainOnGlass extends MaterialPluginBase {
  time = 0;
  /** 0..1, how hard it's raining. */
  amount = 0;

  constructor(material: StandardMaterial) {
    super(material, "RainOnGlass", 200, { RAINGLASS: false });
    this._enable(true);
  }

  override getClassName() {
    return "RainOnGlass";
  }

  override prepareDefines(defines: MaterialDefines) {
    defines.RAINGLASS = true;
  }

  override getUniforms() {
    return { ubo: [{ name: "rainGlass", size: 2, type: "vec2" }], fragment: "#ifdef RAINGLASS\nuniform vec2 rainGlass;\n#endif" };
  }

  override bindForSubMesh(ubo: UniformBuffer) {
    ubo.updateFloat2("rainGlass", this.time, this.amount);
  }

  override getCustomCode(shaderType: string) {
    if (shaderType !== "fragment") return null;
    // TILE: a tile of the film's texture is about this many metres across and down.
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        float rainHash(vec2 p) {
          vec3 q = fract(p.xyx * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        float rainOnGlass(vec2 uv, float time, float amount) {
          const vec2 TILE = vec2(0.45, 0.7);
          // Landing: one in a cell, each at its own moment, then slowly drying.
          const vec2 CELLS = vec2(30.0, 45.0);
          vec2 cell = floor(uv * CELLS);
          vec2 inCell = fract(uv * CELLS);
          float a = rainHash(cell), b = rainHash(cell + 17.3), c = rainHash(cell + 41.9);
          float life = fract(time / mix(2.5, 7.0, b) + a);
          vec2 at = (inCell - 0.25 - 0.5 * vec2(b, c)) * TILE / CELLS;
          float r = 0.002 + 0.002 * c;
          float landed = step(c, amount * 0.85) * smoothstep(r, r * 0.45, length(at)) * pow(1.0 - life, 1.5);
          // Running: one way down a column at a time, with stretches off the pane between.
          const float COLUMNS = 9.0;
          float column = floor(uv.x * COLUMNS);
          float h = rainHash(vec2(column, 3.1));
          float p = time * mix(0.6, 1.1, h) + h * 13.0;
          // Stop and go, but never back up.
          float run = p + 0.85 * sin(mod(p * 2.4, 6.2831853)) / 2.4;
          float head = 1.35 - fract(run * 0.12) * 1.7;
          float down = fract(uv.y);
          float x = (column + 0.3 + 0.4 * rainHash(vec2(column, 7.7)) + 0.012 * sin(down * 38.0 + h * 20.0)) / COLUMNS;
          vec2 off = vec2(uv.x - x, down - head) * TILE;
          float drop = smoothstep(0.0045, 0.002, length(off * vec2(1.0, 0.75)));
          float trail = step(0.0, off.y) * smoothstep(0.0011, 0.0003, abs(off.x)) * exp(-off.y / 0.09) * (0.55 + 0.45 * sin(off.y * 260.0));
          float running = step(h, amount * 0.75) * max(drop, 0.6 * trail);
          return clamp(max(landed, running), 0.0, 1.0);
        }`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
        #ifdef RAINGLASS
          float water = rainOnGlass(vDiffuseUV, rainGlass.x, rainGlass.y);
          // Fresh water is clearer than what's dried on, and catches more.
          baseColor.rgb = mix(baseColor.rgb, vec3(1.7, 1.8, 1.9), water);
          alpha = max(alpha, water * 0.85 * vDiffuseColor.a);
        #endif`,
    };
  }
}

/** How much of the weather is heard in the car, with its windows up. */
const IN_CAR = 0.3;

/** The sky, and what falls out of it. Rolled for each visit, and it comes and goes as the visit wears on. */
export class Weather {
  /** Now, 0..1. */
  rain = 0;
  wind = 0;
  /** How bright lightning is just now. */
  flash = 0;
  /** 1 is out in it. */
  private exposure = 1;
  /** How near the windows it beats on, 0..1. Out there, whatever else it does. */
  private panes = 0;
  private nextExposure = 0;
  private strikes: { at: number; power: number }[] = [];
  private nextBolt = 0;
  private time = 0;
  private isBreaking = false;
  /** 0..1, how far the morning has come. */
  private day = 0;
  private horizon = new Color3();
  private mistLight = new Color3();
  private swell = Math.random() * 100;
  private sky: ShaderMaterial;
  readonly dome: Mesh;
  private drops: ShaderMaterial;
  private rainMesh: Mesh;
  private mist: ShaderMaterial;
  private wet: StandardMaterial;
  private onGlass: RainOnGlass;
  /** In the car (`ride.ts`): under its roof, with the rain on it and on the glass, and none falling through it. */
  isUnderRoof = false;
  /** Lights only what's outdoors (`SKY_FILL`). Made once that's all there, in `main.ts`. */
  skyFill: HemisphericLight | null = null;

  constructor(
    private world: World,
    private moon: DirectionalLight,
    private ambient: HemisphericLight,
    readonly kind: Sky = roll(),
  ) {
    const { scene } = world;
    ambient.diffuse.copyFrom(FILL_ABOVE);
    ambient.groundColor.copyFrom(FILL_BELOW);
    scene.fogMode = Scene.FOGMODE_EXP2;
    this.nextBolt = 6 + Math.random() * 14;

    this.sky = new ShaderMaterial("sky", scene, "sky", { attributes: ["position"], uniforms: ["worldViewProjection", "horizon", "moon", "cloud", "time", "flash", "day"] });
    this.sky.backFaceCulling = false;
    this.sky.disableDepthWrite = true;
    this.sky.setVector3("moon", moon.direction.scale(-1).normalize());
    const dome = (this.dome = MeshBuilder.CreateSphere("sky", { diameter: 400, segments: 24 }, scene));
    dome.material = this.sky;
    dome.infiniteDistance = true;
    dome.isPickable = false;
    dome.applyFog = false;
    dome.alwaysSelectAsActiveMesh = true;

    this.drops = new ShaderMaterial("rain", scene, "rain", {
      attributes: ["position", "uv", "uv2"],
      uniforms: ["viewProjection", "eye", "time", "wind", "rain", "pixel", "glow", "roofs", "pool", "poolFloor"],
      needAlphaBlending: true,
    });
    this.drops.backFaceCulling = false;
    this.drops.alphaMode = Constants.ALPHA_ONEONE;
    this.drops.disableDepthWrite = true;
    // The fourth is the porch roof, or the motel's walkway roof, as long as its units go, or the garage's canopy.
    const porch = isMotel ? walkwayRoof(Math.min(...world.rooms.map((r) => r.minX))) : isStation ? [CANOPY.minX, CANOPY.maxX, CANOPY.minZ, CANOPY.maxZ] : [-1.6, 1.6, -2.05, 0];
    this.drops.setArray4("roofs", [...Object.values(world.house.outline).flatMap((r) => [r.minX - EAVES, r.maxX + EAVES, r.minZ - EAVES, r.maxZ + EAVES]), ...porch]);
    // Into the motel's drained pool it falls to the bottom: until 2026-12-09 it stopped, and splashed, level with the grass.
    if (isMotel) {
      this.drops.setVector4("pool", new Vector4(POOL.minX, POOL.maxX, POOL.minZ, POOL.maxZ));
      this.drops.setVector4("poolFloor", new Vector4(POOL.shallow, POOL.deep, POOL.slope[0], POOL.slope[1]));
    } else {
      this.drops.setVector4("pool", new Vector4(0, 0, 0, 0));
      this.drops.setVector4("poolFloor", new Vector4(0, 0, 0, 1));
    }
    this.rainMesh = buildDrops(scene);
    this.rainMesh.material = this.drops;

    this.mist = new ShaderMaterial("mist", scene, "mist", { attributes: ["position"], uniforms: ["viewProjection", "eye", "light", "time", "wind", "amount", "roofs"], needAlphaBlending: true });
    this.mist.backFaceCulling = false;
    this.mist.disableDepthWrite = true;
    this.mist.setArray4("roofs", Object.values(world.house.outline).flatMap((r) => [r.minX, r.maxX, r.minZ, r.maxZ]));
    const sheets = MIST_AT.map((y) => {
      const sheet = MeshBuilder.CreateGround("mist", { width: MIST_SIZE, height: MIST_SIZE }, scene);
      sheet.position.set(MIST_CENTER.x, y, MIST_CENTER.z);
      sheet.bakeCurrentTransformIntoVertices();
      return sheet;
    });
    const mist = Mesh.MergeMeshes(sheets)!;
    mist.name = "mist";
    mist.material = this.mist;
    mist.isPickable = false;
    mist.freezeWorldMatrix();

    this.wet = new StandardMaterial("wet", scene);
    this.wet.diffuseColor = new Color3(0.5, 0.55, 0.6);
    this.wet.specularColor = new Color3(0.04, 0.04, 0.04);
    this.wet.backFaceCulling = false;
    this.wet.useAlphaFromDiffuseTexture = true;
    this.onGlass = new RainOnGlass(this.wet);
    // A night that can't rain has no water on the glass to draw, or to make ready while loading.
    if (SKIES[kind].rain > 0) {
      // What's been on the glass a while stays where it is. What's arriving and running down is `RainOnGlass`.
      const beads = drawTexture(scene, "beads", 512, 512, drawBeads, true);
      beads.wrapU = beads.wrapV = Texture.WRAP_ADDRESSMODE;
      beads.uScale = 2;
      this.wet.diffuseTexture = beads;
      for (const pane of scene.meshes.filter((m) => m.name === "glass")) {
        const film = (pane as Mesh).clone("wet-glass", pane.parent);
        film.material = this.wet;
        film.position.z -= 0.006;
        film.isPickable = false;
      }
    }
    this.update(0.001);
  }

  /** Water on glass, for the car's (`ride.ts`): none on a night that can't rain. */
  get wetGlass() {
    return this.wet.diffuseTexture ? this.wet : null;
  }

  /** The moon's light now, as a share of a clear night's, with lightning on top: what comes in at the windows. */
  get moonlight() {
    return this.moon.intensity / MOONLIGHT;
  }

  /** How much it covers other sounds where the player is. */
  get din() {
    const indoors = this.world.isIndoors(this.world.player.position);
    return (indoors ? DIN_INDOORS : DIN_OUTDOORS) * Math.max(this.rain, 0.6 * this.wind);
  }

  /** The night's over, over the next minute or so. */
  breakDay() {
    this.isBreaking = true;
  }

  /** The most `wind` ever gets to, with the swell and a gust at their strongest. */
  get strongestWind() {
    return Math.min(1, SKIES[this.kind].wind * 1.2);
  }

  update(dt: number) {
    const { scene, player, audio, clock } = this.world;
    const indoors = this.world.isIndoors(player.position);
    this.time += dt;
    if (this.isBreaking) this.day = Math.min(1, this.day + dt / DAY_BREAKS_IN);
    const day = this.day * this.day * (3 - 2 * this.day);
    const sky = SKIES[this.kind];
    // Swells and slackens over minutes, with gusts on top.
    const swell = 0.72 + 0.28 * Math.sin(this.time / 47 + this.swell) * Math.cos(this.time / 113 + this.swell * 2);
    const gust = 0.75 + 0.25 * Math.sin(this.time * 0.41 + this.swell) + 0.2 * Math.sin(this.time * 1.13);
    this.rain = sky.rain * swell * Math.max(0, 1 - 2.5 * day);
    this.wind = Math.min(1, sky.wind * swell * gust) * (1 - 0.7 * day);
    this.lightning(this.kind === "storm" && !this.isBreaking ? swell : 0);

    const bolt = Math.min(1, this.flash);
    this.moon.intensity = MOONLIGHT * (1 - 0.72 * sky.cloud) * (1 - day) + DAYLIGHT * day + 2.4 * this.flash;
    Color3.LerpToRef(MOON, BOLT, bolt, this.moon.diffuse);
    if (day > 0) Color3.LerpToRef(this.moon.diffuse, SUN, day, this.moon.diffuse);
    // A lamp's light that has landed and gone on is each lamp's own (`LAMP_FILL` in `house.ts`), so it's in its room and
    // nowhere else. It was here, one amount for the whole house, set by where they stood: crossing a doorway put it out.
    // The flashlight's that comes back is its own too (`bounce.ts`), from where it lands. It was here, all over the house.
    this.ambient.intensity = 0.04 + 0.09 * bolt + 0.1 * (this.world.camera?.light ?? 0) + (indoors ? 0.09 : 0.24) * day;
    if (this.skyFill) {
      this.skyFill.intensity = SKY_FILL * (1 - 0.55 * sky.cloud) * (1 - day) + 0.25 * bolt;
      this.skyFill.diffuse.copyFrom(SKY);
      this.skyFill.groundColor.copyFrom(SKY_BELOW);
    }

    const haze = 0.35 + (1.3 * Math.max(0, sky.fog - 0.011)) / 0.04;
    const { horizon } = this;
    HORIZON.scaleToRef(haze, horizon);
    FLASHED.scaleAndAddToRef(this.flash, horizon);
    MORNING.scaleAndAddToRef(day, horizon);
    // Outside's: how much of it reaches into a sightline is `fogFollowsOutline`'s.
    scene.fogDensity = sky.fog;
    horizon.toGammaSpaceToRef(scene.fogColor);
    scene.clearColor.set(horizon.r, horizon.g, horizon.b, 1);
    this.sky.setColor3("horizon", horizon);
    this.sky.setFloat("cloud", sky.cloud);
    this.sky.setFloat("time", this.time);
    this.sky.setFloat("flash", this.flash);
    this.sky.setFloat("day", day);
    // Once it has been seen, or a slow frame would never show the most of it.
    this.flash = this.flash < 0.004 ? 0 : this.flash * Math.exp(-dt * 11);

    const raining = this.rain > 0.01;
    this.rainMesh.setEnabled(raining && !this.isUnderRoof);
    if (raining) {
      this.drops.setVector3("eye", scene.activeCamera!.globalPosition);
      this.drops.setFloat("time", this.time);
      this.drops.setFloat("wind", sky.wind);
      this.drops.setFloat("rain", this.rain);
      // How wide one is a metre off.
      this.drops.setFloat("pixel", (2 * Math.tan(player.camera.fov / 2)) / scene.getEngine().getRenderHeight());
      this.drops.setFloat("glow", 0.06 + 0.5 * bolt);
      // Water on glass catches what light there is outside, more than the dark glass does, and every flash.
      const caught = 0.09 + 0.6 * bolt;
      this.wet.emissiveColor.set(caught * 0.9, caught * 0.95, caught);
      this.onGlass.time = this.time;
      this.onGlass.amount = this.rain;
      this.wet.alpha = 0.6 + 0.4 * this.rain;
    }

    this.mist.setVector3("eye", scene.activeCamera!.globalPosition);
    this.mist.setFloat("time", this.time);
    this.mist.setFloat("wind", this.wind);
    this.mist.setFloat("amount", sky.mist * (1 - 0.6 * this.wind) * (1 - 0.5 * day));
    // Moonlit, a little brighter than the sky, and lit up by lightning.
    this.mist.setColor3("light", this.moon.diffuse.scaleToRef(0.05 * this.moon.intensity + 0.012, this.mistLight));

    if (clock.time >= this.nextExposure) {
      this.nextExposure = clock.time + EXPOSED_EVERY;
      this.exposure = indoors ? this.getsIn() : 1;
      this.panes = indoors ? this.nearPanes() : FAR_PANES;
    }
    if (this.isUnderRoof) [this.exposure, this.panes] = [IN_CAR, 1];
    audio.setWeather(this.rain, this.wind, this.exposure, this.panes);
    if (this.strikes.length > 0) this.strikes = this.strikes.filter((s) => {
      if (clock.time < s.at) return true;
      audio.thunder(s.power, this.exposure);
      audio.onLoud(player.position, 0.9 * s.power, 2);
      return false;
    });
  }

  /** How much of the weather gets to where they are, by every window and door that's open, however many rooms off. */
  private getsIn() {
    const { audio, frontDoor, windows } = this.world;
    const ways = [...windows.map((w) => ({ at: w.center, gap: w.gap })), { at: frontDoor.center, gap: frontDoor.gap }];
    const through = ways.reduce((sum, { at, gap }) => {
      if (gap < 0.02) return sum;
      const { distance, loss } = audio.tracePath(at);
      return sum + OPENING * Math.sqrt(Math.min(1, gap)) * Math.exp(-1.1 * loss) * Math.min(1, 2.5 / Math.max(1, distance));
    }, SHUT_IN);
    return Math.min(MOST_INDOORS, through);
  }

  /** The nearest window in hearing, less through a drawn curtain. It's the glass that's heard, so it needn't be open. */
  private nearPanes() {
    const { audio, player, windows } = this.world;
    const near = windows.reduce((most, { center, curtain }) => {
      if (Vector3.Distance(center, player.position) > PANES_WITHIN) return most;
      const { distance, loss } = audio.tracePath(center);
      return Math.max(most, Math.exp(-1.2 * loss) * Math.min(1, BY_PANE / Math.max(0.1, distance)) * (curtain.isOpen ? 1 : 0.75));
    }, 0);
    return FAR_PANES + (1 - FAR_PANES) * near;
  }

  /** A bolt somewhere out there: a few quick flashes now, and the sound of it when it gets here. */
  strike(power = Math.random(), flashes = flashesFor(power)) {
    const { clock } = this.world;
    for (const [wait, level] of Flicker.isGentle ? flashes.slice(0, 1) : flashes) clock.after(wait, () => (this.flash = level));
    const distance = 250 + (1 - power) * 2200;
    this.strikes.push({ at: clock.time + distance / SPEED_OF_SOUND, power: 0.25 + 0.75 * power });
  }

  /** False in a guest's game: its lightning is the host's, sent as it strikes (`mirror.ts`), so both see the same bolts. */
  rollsLightning = true;

  private lightning(strength: number) {
    if (!this.rollsLightning || strength === 0 || this.world.clock.time < this.nextBolt) return;
    this.nextBolt = this.world.clock.time + (BOLTS.min + Math.random() * (BOLTS.max - BOLTS.min)) / strength;
    this.strike();
  }
}

/** A bolt's flashes, as [seconds from now, brightness], rolled once so another officer's game can be sent the same. */
export function flashesFor(power: number) {
  const flashes: [number, number][] = [];
  let wait = 0;
  for (let i = 2 + Math.floor(Math.random() * 3); i > 0; i--) {
    flashes.push([wait, (0.35 + 0.65 * power) * (0.6 + Math.random() * 0.4)]);
    wait += 0.06 + Math.random() * 0.14;
  }
  return flashes;
}

function roll(): Sky {
  const skies = Object.keys(SKIES) as Sky[];
  let left = Math.random() * skies.reduce((sum, s) => sum + SKIES[s].odds, 0);
  return skies.find((s) => (left -= SKIES[s].odds) <= 0) ?? "clear";
}

/** One mesh of all the drops and splashes. The shader moves them, so nothing's done per frame here. */
function buildDrops(scene: Scene) {
  const [positions, uvs, uvs2, indices]: number[][] = [[], [], [], []];
  for (let i = 0; i < DROPS + SPLASHES; i++) {
    const at = [Math.random(), Math.random(), Math.random()];
    const own = Math.random();
    const first = positions.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      positions.push(...at);
      uvs.push(u, v);
      uvs2.push(i < DROPS ? 0 : 1, own);
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const mesh = new Mesh("rain", scene);
  Object.assign(new VertexData(), { positions, uvs, uvs2, indices }).applyToMesh(mesh);
  mesh.alwaysSelectAsActiveMesh = true;
  // Drawn after every other see-through thing, as dust is: it only adds light.
  mesh.alphaIndex = Infinity;
  mesh.isPickable = false;
  return mesh;
}

/** The ways water has run down a pane, for `drawBeads`: how far across. */
const WAYS = [0.04, 0.11, 0.17, 0.26, 0.34, 0.39, 0.48, 0.55, 0.63, 0.7, 0.78, 0.83, 0.91, 0.97];

/** Water on a pane: beads, and the threads left behind by those that ran. Tiles. */
function drawBeads(c: CanvasRenderingContext2D, w: number, h: number) {
  c.clearRect(0, 0, w, h);
  const bead = (x: number, y: number, r: number, strength: number) => {
    c.fillStyle = `rgba(150,160,168,${strength * 0.3})`;
    c.beginPath();
    c.ellipse(x, y, r, r * 1.15, 0, 0, 7);
    c.fill();
    // The light's upside down in it.
    c.fillStyle = `rgba(255,255,255,${strength})`;
    c.beginPath();
    c.ellipse(x, y + r * 0.6, r * 0.6, r * 0.32, 0, 0, 7);
    c.fill();
  };
  for (const way of WAYS) {
    const [sway, turn, strength] = [1 + Math.random() * 2, Math.random() * 6, 0.18 + Math.random() * 0.2];
    const across = (y: number) => way * w + sway * (Math.sin((y / h) * Math.PI * 4 + turn) + 0.4 * Math.sin((y / h) * Math.PI * 10 + turn * 2));
    for (let y = 0; y < h; y++) {
      // It breaks up behind.
      const thread = Math.sin((y / h) * Math.PI * 6 + turn * 3) + Math.sin((y / h) * Math.PI * 22 + turn * 5) * 0.6;
      c.fillStyle = `rgba(225,232,238,${strength * Math.max(0.12, Math.min(1, 0.4 + thread))})`;
      c.fillRect(across(y) - 0.6, y, 1.3, 1);
    }
    for (let i = 0; i < 9; i++) {
      const y = Math.random() * h;
      bead(across(y), y, 1 + Math.random() * 1.6, 0.3 + Math.random() * 0.4);
    }
  }
  for (let i = 0; i < 900; i++) bead(Math.random() * w, Math.random() * h, 0.4 + 0.9 * Math.random() ** 2, 0.12 + Math.random() * 0.34);
  for (let i = 0; i < 90; i++) bead(Math.random() * w, Math.random() * h, 1 + 1.4 * Math.random() ** 2, 0.3 + Math.random() * 0.4);
}
