import { Effect, PostProcess, Texture, Vector2, type UniversalCamera } from "./babylon";

/** The bodycam, and flat for `perf.bend = false` in dev. */
export type Look = "plain" | "bodycam";

/**
 * A flat picture stretches whatever's off to the sides, which eyes and real lenses don't. `bend` is how far it's put right:
 * 1 is a lens that shows equal angles as equal lengths. `fov` is vertical, in degrees, before the bending.
 */
const LOOKS: Record<Look, { fov: number; bend: number; fringe: number; dark: number; shake: number }> = {
  plain: { fov: 52.9, bend: 0, fringe: 0, dark: 0, shake: 0.5 },
  bodycam: { fov: 78.75, bend: 0.9, fringe: 0.0026, dark: 0.45, shake: 1.1 },
};

/**
 * How sharp it is unless they've chosen, as a share of the screen's own pixels: less on a big screen, whose pixels are many
 * and small enough. `AMPLE` is pixels drawn, a 2560x1440 screen's, so that one and anything bigger gets no more than its own.
 * Given in the window's units, which on a scaled screen are bigger than its pixels.
 */
const DETAIL = [0.75, 1.25];
const AMPLE = 2560 * 1440;
export const usualDetail = () => {
  const ratio = window.devicePixelRatio;
  return ratio * Math.max(DETAIL[0], Math.min(DETAIL[1], Math.sqrt(AMPLE / (screen.width * screen.height * ratio * ratio))));
};

Effect.ShadersStore.bentLensFragmentShader = `
  precision highp float;
  varying vec2 vUV;
  uniform sampler2D textureSampler;
  uniform float aspect;
  /** The angle from the middle of the picture to a corner. */
  uniform float corner;
  uniform float bend;
  uniform float fringe;
  uniform float dark;
  uniform float pulse;
  // Of 255, and a new one each frame. Put on here, after the bending, so it's as fine in the middle as at the edges and the
  // fringe doesn't split it into colours.
  uniform float grain;
  uniform float seed;
  // Half a pixel of what's bent, so the fringe never reads past the edge.
  uniform vec2 inside;
  // A tape's faults: colour that runs on past an edge to the right, a pixel of it as a share of the
  // width, and how much a bright thing smears after it. Both always, faintly.
  uniform float bleed;
  uniform float smear;
  // The ghost getting into the signal, as it gets into the radio (Walkie.interference), 0..1: lines of the picture pulled
  // sideways and the colour slipping off them. Never a meter of where it is: it's the radio's own number.
  uniform float wobble;
  // 0..1 and round again: kept small, as the desktop app's sine is only good near nothing.
  uniform float phase;
  vec2 through(vec2 p, float r, float size) {
    float bent = mix(r, tan(r * corner) / tan(corner), bend) * size;
    return clamp(0.5 + p * (bent / max(r, 0.0001)) * 0.5 / vec2(aspect, 1.0), inside, 1.0 - inside);
  }
  vec3 at(vec2 p, float r) {
    float f = fringe * (r * r + 0.6 * pulse);
    return vec3(
      texture2D(textureSampler, through(p, r, 1.0 - f)).r,
      texture2D(textureSampler, through(p, r, 1.0)).g,
      texture2D(textureSampler, through(p, r, 1.0 + f)).b);
  }
  void main() {
    vec2 p = (vUV - 0.5) * 2.0 * vec2(aspect, 1.0);
    float diagonal = length(vec2(aspect, 1.0));
    float r = length(p) / diagonal;
    // Interference: a band or two of lines pulled sideways, drifting up the picture.
    float band = fract(vUV.y * 2.3 - phase * 3.0);
    // Only when it's bad: below that, door frames and window bars went wavy with nothing on screen to say why.
    float pulled = wobble * smoothstep(0.35, 0.8, wobble) * (smoothstep(0.0, 0.05, band) - smoothstep(0.08, 0.2, band));
    // And every few lines a little off the next, new each sixtieth of the round: tape's tracking, not a wave through it.
    vec2 h = fract(vec2(floor(gl_FragCoord.y / 3.0), floor(phase * 60.0)) * vec2(0.1031, 0.1030));
    h += dot(h, h.yx + 33.33);
    float jitter = fract((h.x + h.y) * h.x) * 2.0 - 1.0;
    float shift = (0.012 * pulled + 0.0004 * pulled * jitter) * 2.0 * aspect;
    p.x += shift;
    vec3 color = at(p, r);
    // To the left of here, on the same line: what runs on into this pixel, and what's left of a bright thing gone past.
    float step1 = bleed * 2.0 * aspect * (1.0 + 4.0 * wobble);
    vec3 left1 = at(p - vec2(step1, 0.0), r);
    vec3 left2 = at(p - vec2(3.0 * step1, 0.0), r);
    const vec3 Y = vec3(0.299, 0.587, 0.114);
    float luma = dot(color, Y);
    // Colour is carried at a third of the sharpness of brightness, as on tape, so it runs to the right of edges.
    vec3 chroma = (color - luma) * 0.4 + (left1 - dot(left1, Y)) * 0.35 + (left2 - dot(left2, Y)) * 0.25;
    color = luma + chroma;
    float trail = max(dot(left1, Y) - 0.62, 0.0) * 0.6 + max(dot(left2, Y) - 0.62, 0.0) * 0.4;
    color += smear * trail * vec3(1.0, 0.92, 0.78);
    // As Babylon's grain has it: most in the middle tones, none in black or white.
    float lum = clamp(dot(color, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    // Hashed without sine, which the desktop app gets flat far from zero (see the sky's).
    vec3 q = fract(vec3(gl_FragCoord.xy, gl_FragCoord.x + seed * 97.0) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    float speck = mix(-grain, grain, fract((q.x + q.y) * q.z)) / 255.0;
    color = max(color + speck * (cos(-3.14159265 + lum * 6.2831853) + 1.0) / 2.0, 0.0);
    // Frightened, the edges of what they see close in a little, as eyes do.
    color *= 1.0 - (dark + 0.22 * pulse) * smoothstep(0.62 - 0.14 * pulse, 1.04, r);
    gl_FragColor = vec4(color, 1.0);
  }`;

/**
 * Materials cut each colour off at 1 on its own, so a warm light too many went white, then blue and green, in rings. Past
 * `KNEE` the whole colour is eased off together, which keeps what colour it is, toward `CEILING` and never past it. Low and
 * gentle since 2026-11-28 (was 0.72 and 1): a pale paper under a lamp and the flashlight both glowed white, as lights added
 * up in a straight line. Now a second light on something already lit adds less, and the dark keeps all of it.
 */
const KNEE = 0.5;
const CEILING = 0.9;
const { ShadersStore } = Effect;
const eased = ShadersStore.defaultPixelShader
  .replace("void main(void) {", `vec3 easeOff(vec3 c) {
    float most = max(c.r, max(c.g, c.b));
    if (most <= ${KNEE.toFixed(3)}) return max(c, 0.0);
    float eased = ${KNEE.toFixed(3)} + ${(CEILING - KNEE).toFixed(3)} * (1.0 - exp((${KNEE.toFixed(3)} - most) / ${(CEILING - KNEE).toFixed(3)}));
    return mix(c * (eased / most), vec3(eased), 0.1 * smoothstep(1.0, 2.5, most));
  }
  void main(void) {`)
  .replaceAll(/finalDiffuse=clamp\((.+?),0\.0,1\.0\)\*baseColor/g, "finalDiffuse=easeOff($1)*baseColor");
// Only as a whole: half of it wouldn't compile.
if (eased.includes("vec3 easeOff") && eased.includes("finalDiffuse=easeOff")) ShadersStore.defaultPixelShader = eased;
else console.warn("Babylon's shader has changed, so bright light will band again");

/**
 * The picture's curve, from light as it is to what's shown (2026-11-28). It stands in for Babylon's ACES, which is chosen in
 * `main.ts` only to have a curve at all: ACES was too steep through the middle, so lit rooms were hard and cold and the
 * brightest parts glared. This keeps black where ACES had it, lifts what's dim a little, and takes the middle and the top
 * down: nothing goes past about nine tenths of white. Fitted at an exposure of `CURVE_AT`, as `main.ts` has it. Per colour,
 * without ACES's turn toward blue in the light, so a lamp's warmth stays warm.
 */
export const CURVE_AT = 4.1;
{
  const { IncludesShadersStore } = Effect;
  const functions = IncludesShadersStore.imageProcessingFunctions;
  const aces = /vec3 ACESFitted\(vec3 color\)\s*\{[^}]*\}/;
  if (aces.test(functions)) {
    IncludesShadersStore.imageProcessingFunctions = functions.replace(
      aces,
      `vec3 ACESFitted(vec3 color){vec3 x=max(color,0.0)/${CURVE_AT.toFixed(2)};vec3 p=pow(x,vec3(1.17));return clamp(0.85*p/(p+0.115)*x/(x+0.014),0.0,1.0);}`,
    );
  } else console.warn("Babylon's shader has changed, so the picture's curve is ACES again");
}

/** A light that's out is worked out like any other, shadows included, and most lamps are. This skips it. */
const { IncludesShadersStore } = Effect;
const START = "#ifdef LIGHT{X}\n";
const before = IncludesShadersStore.lightFragment;
if (before.startsWith(START) && before.trimEnd().endsWith("#endif")) {
  const body = before.trimEnd().slice(START.length, -"#endif".length);
  const unlessDark = (code: string) => `#ifndef HEMILIGHT{X}\n${code}\n#endif\n`;
  IncludesShadersStore.lightFragment = `${START}${unlessDark("if (light{X}.vLightDiffuse.r+light{X}.vLightDiffuse.g+light{X}.vLightDiffuse.b>0.0001) {")}${body}${unlessDark("}")}#endif\n`;
} else console.warn("Babylon's shader has changed, so lights that are out will cost as much as any");

/**
 * On tape (2026-12-10): pixels of the window, at its drawn size, that colour runs on to the right of an edge; how much
 * of a bright thing smears after it; seconds for the interference's bands to go round; and how much of it is left with less
 * flashing asked for.
 */
const BLEED_PIXELS = 1.6;
const SMEAR = 0.35;
const WOBBLE_ROUND = 7;
const GENTLE_WOBBLE = 0.3;
/** Of the radio's interference: at its worst, with it standing there whole, the picture tears but is still a picture. */
const PULLS = 0.45;

/** What the picture is seen through. */
export class Lens {
  /** How much of the unbent picture is left at the middle of the sides and of the top, 0..1. */
  readonly visible = new Vector2(1, 1);
  /** How unsteady it's held; 1 is ordinary. */
  shake = 1;
  /** How hard the heart is pounding, 0..1. */
  pulse = 0;
  /** Frames drawn, for the grain's seed: `Math.random` is the play's seeded stream, and a roll a frame made what the ghost did depend on how fast the machine drew. */
  private drawn = 0;
  /** How much grain there is, of 255. Only put on here while the picture is bent, which is after everything else. */
  grain = 0;
  /** How badly the ghost is getting into the signal just now, 0..1: the radio's own (`Walkie.interference`). */
  interference = 0;
  /** Less flashing asked for: the lines are hardly pulled. */
  isGentle = false;
  /** Told when the picture starts and stops being bent, before it does, so that the grain can be put on before it or here. */
  onBend: (isBent: boolean) => void = () => {};
  private look: Look = "bodycam";
  private detail = DETAIL[1];
  /** What's left of that where the machine can't keep up (`Pace`). */
  private relief = 1;
  private post: PostProcess | null = null;

  constructor(private camera: UniversalCamera) {}

  /**
   * `zoom` scales the field of view. `detail` is how many times more finely than the window the picture may be drawn: sharper,
   * and it costs its square.
   */
  set(look: Look, zoom: number, detail = this.detail) {
    this.look = look;
    this.detail = detail;
    const { fov, shake, bend } = LOOKS[look];
    this.camera.fov = (Math.min(118, fov * zoom) * Math.PI) / 180;
    this.shake = shake;
    if (bend > 0 && !this.post) {
      this.onBend(true);
      this.post = this.build();
    }
    if (bend === 0 && this.post) {
      this.post.dispose(this.camera);
      this.post = null;
      this.onBend(false);
    }
    this.measure();
  }

  /** Draws this share of the sharpness that was asked for. */
  set ease(share: number) {
    if (share === this.relief) return;
    this.relief = share;
    this.measure();
  }

  /** For when the look or the window changes. Works out what the bending crops, so that nothing is counted as seen that isn't. */
  measure() {
    const aspect = this.camera.getEngine().getAspectRatio(this.camera);
    const { bend } = LOOKS[this.look];
    const corner = this.corner(aspect);
    this.visible.copyFrom(this.within(1, 1));
    // Bending blows up the middle of the picture, so it's drawn finer to begin with, or whatever's far off goes soft.
    const enlarged = 1 / (1 - bend + (bend * corner) / Math.tan(corner));
    this.camera.getEngine().setHardwareScalingLevel(1 / (this.relief * Math.min(this.detail, enlarged * window.devicePixelRatio)));
  }

  /** How much of what's drawn is inside this share of the screen, across and up, around the middle. */
  within(across: number, up: number) {
    const aspect = this.camera.getEngine().getAspectRatio(this.camera);
    const { bend } = LOOKS[this.look];
    const diagonal = Math.hypot(aspect, 1);
    const corner = this.corner(aspect);
    const kept = (r: number) => (1 - bend) + (bend * Math.tan(r * corner)) / Math.tan(corner) / r;
    return new Vector2(across * kept((across * aspect) / diagonal), up * kept(up / diagonal));
  }

  /**
   * Where a point of the flat picture is shown once it's bent, both -1..1 from the middle across and up, and how much larger it
   * shows there: the inverse of `through` in the shader.
   */
  shownAt(x: number, y: number) {
    const { bend } = LOOKS[this.look];
    if (!this.post || bend === 0) return { x, y, scale: 1 };
    const aspect = this.camera.getEngine().getAspectRatio(this.camera);
    const diagonal = Math.hypot(aspect, 1);
    const corner = this.corner(aspect);
    const flat = (r: number) => r + bend * (Math.tan(r * corner) / Math.tan(corner) - r);
    const from = Math.hypot(x * aspect, y) / diagonal;
    // Past the corner it's off the screen whichever way.
    if (from >= 1) return { x, y, scale: 1 };
    if (from < 1e-4) {
      const scale = 1 / (1 - bend + (bend * corner) / Math.tan(corner));
      return { x: x * scale, y: y * scale, scale };
    }
    // Bending only pushes outward, so it's shown between where it was and the corner.
    let [lo, hi] = [from, 1];
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (flat(mid) < from) lo = mid;
      else hi = mid;
    }
    const scale = (lo + hi) / 2 / from;
    return { x: x * scale, y: y * scale, scale };
  }

  private corner(aspect: number) {
    return Math.atan(Math.tan(this.camera.fov / 2) * Math.hypot(aspect, 1));
  }

  private build() {
    const post = new PostProcess("bentLens", "bentLens", ["aspect", "corner", "bend", "fringe", "dark", "pulse", "grain", "seed", "inside", "bleed", "smear", "wobble", "phase"], null, 1, this.camera, Texture.BILINEAR_SAMPLINGMODE);
    const inside = new Vector2();
    post.onApply = (effect) => {
      const aspect = this.camera.getEngine().getAspectRatio(this.camera);
      const { bend, fringe, dark } = LOOKS[this.look];
      effect.setFloat("aspect", aspect);
      effect.setFloat("corner", this.corner(aspect));
      effect.setFloat("bend", bend);
      effect.setFloat("fringe", fringe);
      effect.setFloat("dark", dark);
      effect.setFloat("pulse", this.pulse);
      effect.setFloat("grain", this.grain);
      effect.setFloat("seed", 1 + ((++this.drawn * 0.6180339887) % 1));
      effect.setVector2("inside", inside.set(0.5 / post.width, 0.5 / post.height));
      effect.setFloat("bleed", BLEED_PIXELS / Math.max(1, post.width));
      effect.setFloat("smear", SMEAR);
      effect.setFloat("wobble", PULLS * Math.min(1, this.interference) * (this.isGentle ? GENTLE_WOBBLE : 1));
      effect.setFloat("phase", (performance.now() / 1000 / WOBBLE_ROUND) % 1);
    };
    return post;
  }
}
