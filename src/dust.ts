import { Color3, Constants, Effect, Mesh, Scene, ShaderMaterial, Vector3, VertexData, type DirectionalLight } from "./babylon";
import { AIRS } from "./air";
import { LAMP_AS_WAS, LAMP_SOFT } from "./house";
import type { World } from "./world";

const MOTES = 1100;
const BOX = 8;
/**
 * Moonlight through a window, as a slanting shaft of motes the shape of the opening, at the moon's own angle, so it meets
 * the patch of moonlight on the floor. Only windows facing the moon have one, and only as much as the curtain leaves open.
 * `SHAFTS` is how many are drawn at once (the nearest), `SHAFT_REACH` how far into the room it carries, `SHAFT_GLOW` how
 * bright the motes in it are under a full moon. Lightning is the moon turned up, so it flares in them too.
 */
const SHAFTS = 4;
const SHAFT_REACH = 5;
const SHAFT_GLOW = 1.3;
const SHAFT_MOTES = 140;
/** How bright a shaft's own motes are, against the air's motes in it: faint, so it's a haze of specks and not a swarm. */
const MOTE_GLOW = 0.4;
/** Seconds a window's shaft takes to come and go, as it becomes one of the nearest or stops being. */
const SHAFT_FADES = 1.2;
/** The moon's brightness on a clear night (`MOONLIGHT` in `weather.ts`), and the most lightning makes of that. */
const FULL_MOON = 1.4;
const MOST_MOON = 3;
/**
 * Motes in lamplight: a few near the walls, a swarm round the bulb, falling off as the lamp does (`lampReaching`, which is
 * 1 on the floor under it, about 2.4 m away).
 */
const LAMP_GLOW = 0.07;
const WHITE = Color3.White();

Effect.ShadersStore.dustVertexShader = `
  precision highp float;
  attribute vec3 position;
  attribute vec2 uv;
  attribute vec2 uv2;
  uniform mat4 viewProjection;
  uniform vec3 eye;
  uniform vec3 right;
  uniform vec3 up;
  uniform vec3 torch;
  uniform vec3 aim;
  uniform float power;
  uniform float time;
  uniform vec4 airs[${AIRS}];
  uniform vec3 lampAt;
  uniform float lampPower;
  uniform vec3 lampTint;
  uniform vec3 moonGoes;
  uniform vec3 moonTint;
  // Each window's middle in the wall (x, z), half its width and how bright its shaft is; which way is in (x, z), its sill
  // and its top; and its room, which the shaft stays in.
  uniform vec4 shaftAt[${SHAFTS}];
  uniform vec4 shaftSide[${SHAFTS}];
  uniform vec4 shaftRoom[${SHAFTS}];
  varying vec2 vUv;
  varying float vLight;
  varying vec3 vColor;
  void main() {
    vUv = uv;
    vec3 drift = vec3(sin(mod(time * 0.13 + uv2.x * 40.0, 6.2831853)), 0.4 * sin(mod(time * 0.21 + uv2.y * 30.0, 6.2831853)), cos(mod(time * 0.11 + uv2.x * 23.0, 6.2831853))) * 0.35;
    vec3 w = position * ${BOX}.0 + vec3(0.0, -0.35 * 0.35 * time * (0.06 + 0.1 * uv2.y), 0.0);
    vec3 p = eye + mod(w + drift - eye, ${BOX}.0) - ${BOX / 2}.0;
    // Warm air rising, cold sinking, each mote up or down a stretch of it and fading at its ends. Cold air is still air.
    float phase = fract(time * 0.09 + uv2.y * 7.0 + uv2.x * 3.0);
    float rise = 0.0;
    float calm = 0.0;
    float fade = 1.0;
    for (int i = 0; i < ${AIRS}; i++) {
      vec4 a = airs[i];
      float f = a.w * (1.0 - smoothstep(0.2, 1.2, length(p.xz - a.xz)));
      rise += f;
      calm = max(calm, -f);
      fade *= mix(1.0, sin(3.14159 * phase), min(1.0, abs(f)));
    }
    p.y += rise * (phase - 0.5) * 1.6;
    p.xz -= drift.xz * min(1.0, calm);
    vec3 ray = p - torch;
    float far = length(ray);
    float beam = pow(max(dot(ray / far, aim), 0.0), 34.0);
    float torchLight = power * beam * (1.0 - smoothstep(1.0, ${BOX / 2}.0, far));
    vec3 fromLamp = p - lampAt;
    float lamp = lampPower / (1.0 + dot(fromLamp, fromLamp) / ${(LAMP_SOFT ** 2).toFixed(1)});
    // Back along the moonlight to the window's wall, and whether that's in the opening. Softer the further it's come.
    float shaft = 0.0;
    for (int i = 0; i < ${SHAFTS}; i++) {
      vec4 a = shaftAt[i];
      vec4 s = shaftSide[i];
      vec4 r = shaftRoom[i];
      float into = dot(p.xz - a.xy, s.xy);
      float back = into / max(dot(moonGoes.xz, s.xy), 0.05);
      vec3 hit = p - moonGoes * back;
      float along = abs(dot(hit.xz - a.xy, vec2(-s.y, s.x)));
      float soft = 0.04 + 0.05 * back;
      float opening = (1.0 - smoothstep(a.z - soft, a.z + soft, along)) * smoothstep(s.z - soft, s.z + soft, hit.y) * (1.0 - smoothstep(s.w - soft, s.w + soft, hit.y));
      float inRoom = step(r.x, p.x) * step(p.x, r.z) * step(r.y, p.z) * step(p.z, r.w);
      shaft += a.w * opening * inRoom * smoothstep(0.1, 0.4, into) * (1.0 - smoothstep(0.3 * ${SHAFT_REACH}.0, ${SHAFT_REACH}.0, back));
    }
    float total = torchLight + lamp + shaft;
    vColor = (torchLight * vec3(1.0, 0.93, 0.8) + lamp * lampTint + shaft * moonTint) / max(total, 0.0001);
    // Flakes turn, and catch the light only some of the time.
    float glint = 0.5 + 0.8 * abs(sin(mod(time * (0.6 + 1.7 * uv2.y) + uv2.x * 60.0, 6.2831853)));
    vLight = total * smoothstep(0.25, 0.7, distance(p, eye)) * glint * (0.35 + 0.65 * uv2.x) * fade;
    float size = (0.0016 + 0.0032 * uv2.y * uv2.y);
    gl_Position = vLight < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : viewProjection * vec4(p + (right * (uv.x - 0.5) + up * (uv.y - 0.5)) * size * 2.0, 1.0);
  }`;
Effect.ShadersStore.dustFragmentShader = `
  precision highp float;
  varying vec2 vUv;
  varying float vLight;
  varying vec3 vColor;
  void main() {
    float a = smoothstep(1.0, 0.1, length(vUv * 2.0 - 1.0)) * vLight * 0.5;
    gl_FragColor = vec4(vColor * a, a);
  }`;

// What's in the air around them is too thin to show a shaft's shape: a couple of motes to a cubic metre. So each shaft has
// its own as well, drifting about inside it, slowly sinking and wrapping round, thinning toward its edges and the floor.
Effect.ShadersStore.moonDustVertexShader = `
  precision highp float;
  // Which shaft, then where across and up the opening; and how far in, and its own.
  attribute vec3 position;
  attribute vec2 uv;
  attribute vec2 uv2;
  uniform mat4 viewProjection;
  uniform vec3 eye;
  uniform vec3 right;
  uniform vec3 up;
  uniform float time;
  uniform vec3 moonGoes;
  uniform vec3 moonTint;
  uniform vec4 shaftAt[${SHAFTS}];
  uniform vec4 shaftSide[${SHAFTS}];
  uniform vec4 shaftRoom[${SHAFTS}];
  varying vec2 vUv;
  varying float vLight;
  varying vec3 vColor;
  void main() {
    vUv = uv;
    vColor = moonTint;
    vec4 a = vec4(0.0);
    vec4 s = vec4(0.0);
    vec4 r = vec4(0.0);
    for (int i = 0; i < ${SHAFTS}; i++) {
      if (float(i) == position.x) {
        a = shaftAt[i];
        s = shaftSide[i];
        r = shaftRoom[i];
      }
    }
    float own = uv2.y;
    float across = fract(position.y + 0.011 * time * (own - 0.5));
    float high = fract(position.z - 0.007 * time * (0.4 + own));
    float deep = fract(uv2.x + 0.004 * time * (own - 0.3));
    vec2 side = vec2(-s.y, s.x) * (across * 2.0 - 1.0) * a.z;
    vec3 start = vec3(a.x + side.x + 0.12 * s.x, mix(s.z, s.w, high), a.y + side.y + 0.12 * s.y);
    float reach = min(${SHAFT_REACH}.0, start.y / max(-moonGoes.y, 0.1));
    vec3 p = start + moonGoes * deep * reach + 0.03 * vec3(sin(mod(time * 0.3 + own * 40.0, 6.2831853)), sin(mod(time * 0.23 + own * 17.0, 6.2831853)), cos(mod(time * 0.27 + own * 29.0, 6.2831853)));
    float edges = sin(3.14159 * across) * sin(3.14159 * high) * smoothstep(0.0, 0.1, deep) * (1.0 - smoothstep(0.55, 1.0, deep));
    float inRoom = step(r.x, p.x) * step(p.x, r.z) * step(r.y, p.z) * step(p.z, r.w);
    float glint = 0.6 + 0.5 * abs(sin(mod(time * (0.4 + 1.1 * own) + uv2.x * 60.0, 6.2831853)));
    // Up close a speck is out of focus and lost: they show from a little way off.
    vLight = ${MOTE_GLOW.toFixed(2)} * a.w * edges * inRoom * smoothstep(0.5, 1.6, distance(p, eye)) * glint * (0.35 + 0.65 * fract(own * 7.0));
    // Never much under a pixel, or across the room it would be none: a speck in a beam looks bigger than it is anyway.
    float size = max(0.0016 + 0.0032 * own * own, 0.0022 * distance(p, eye));
    gl_Position = vLight < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : viewProjection * vec4(p + (right * (uv.x - 0.5) + up * (uv.y - 0.5)) * size * 2.0, 1.0);
  }`;

/** A quad for each mote: `at` is where, `own` its own two numbers. */
function motes(scene: Scene, name: string, count: number, at: (i: number) => number[]) {
  const [positions, uvs, uvs2, indices]: number[][] = [[], [], [], []];
  for (let i = 0; i < count; i++) {
    const where = at(i);
    const own = [Math.random(), Math.random()];
    for (const corner of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      positions.push(...where);
      uvs.push(...corner);
      uvs2.push(...own);
    }
    indices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const mesh = new Mesh(name, scene);
  Object.assign(new VertexData(), { positions, uvs, uvs2, indices }).applyToMesh(mesh);
  mesh.alwaysSelectAsActiveMesh = true;
  // Its vertices are all near the origin, so sorted by where it is it would be drawn before or after other see-through
  // things depending on the room. It only adds light and keeps no depth, so last is always right: past the default, which
  // is the largest number.
  mesh.alphaIndex = Infinity;
  mesh.isPickable = false;
  return mesh;
}

/** Dust in the air, seen where the flashlight, a lamp or the moon through a window catches it. */
/** `airs` is which way the air moves where (`Air`). */
export function buildDust(scene: Scene, world: World, torch: () => { at: Vector3; aim: Vector3; power: number }, airs: () => Float32Array, moon: DirectionalLight) {
  const made = (name: string, mesh: Mesh, uniforms: string[]) => {
    const mat = new ShaderMaterial(name, scene, { vertex: name, fragment: "dust" }, {
      attributes: ["position", "uv", "uv2"],
      uniforms: ["viewProjection", "eye", "right", "up", "time", "moonGoes", "moonTint", "shaftAt", "shaftSide", "shaftRoom", ...uniforms],
      needAlphaBlending: true,
    });
    mat.alphaMode = Constants.ALPHA_ONEONE;
    mat.disableDepthWrite = true;
    mat.backFaceCulling = false;
    mesh.material = mat;
    return mat;
  };
  const mat = made("dust", motes(scene, "dust", MOTES, () => [Math.random(), Math.random(), Math.random()]), ["torch", "aim", "power", "airs", "lampAt", "lampPower", "lampTint"]);
  const moonMat = made("moonDust", motes(scene, "moon-dust", SHAFTS * SHAFT_MOTES, (i) => [Math.floor(i / SHAFT_MOTES), Math.random(), Math.random()]), []);
  const [right, up] = [new Vector3(), new Vector3()];
  const [shaftAt, shaftSide, shaftRoom] = [new Float32Array(4 * SHAFTS), new Float32Array(4 * SHAFTS), new Float32Array(4 * SHAFTS)];
  const moonGoes = moon.direction.normalizeToNew();
  // A little paler than the moon on a wall: specks catch it as silver.
  const moonTint = new Color3();
  const lampTint = new Color3();
  type Window = World["windows"][number];
  const near: { window: Window; far: number }[] = [];
  // A window keeps its slot, and the motes that go with it, for as long as it has a shaft, and fades in and out of it: handed
  // round by distance each frame, a window's motes were swapped for another's in an instant as they walked.
  const slots: { window: Window | null; level: number }[] = Array.from({ length: SHAFTS }, () => ({ window: null, level: 0 }));
  let shaftsFor = -1;
  /** The windows nearest the camera that the moon's coming in at, once a frame. */
  const findShafts = () => {
    if (shaftsFor === scene.getFrameId()) return;
    shaftsFor = scene.getFrameId();
    const step = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000) / SHAFT_FADES;
    // The moon's colour changes with lightning and toward day.
    Color3.LerpToRef(moon.diffuse, WHITE, 0.3, moonTint);
    const camera = scene.activeCamera!;
    near.length = 0;
    const moonNow = world.isIndoors(camera.globalPosition) ? Math.min(MOST_MOON, moon.intensity / FULL_MOON) : 0;
    if (moonNow > 0.01) {
      for (const window of world.windows) {
        const { inward, x, z } = window.spec;
        const far = Math.hypot(x - camera.globalPosition.x, z - camera.globalPosition.z);
        if (far < BOX && moonGoes.x * inward.x + moonGoes.z * inward.z > 0.05 && window.curtain.letsIn > 0) near.push({ window, far });
      }
      near.sort((a, b) => a.far - b.far);
    }
    if (near.length > SHAFTS) near.length = SHAFTS;
    for (const slot of slots) {
      const wanted = slot.window !== null && near.some((n) => n.window === slot.window);
      slot.level = Math.min(1, Math.max(0, slot.level + (wanted ? step : -step)));
      if (!wanted && slot.level === 0) slot.window = null;
    }
    for (const { window } of near) {
      if (slots.some((s) => s.window === window)) continue;
      const free = slots.find((s) => s.window === null);
      if (free) free.window = window;
    }
    for (let i = 0; i < SHAFTS; i++) {
      const { window, level } = slots[i];
      shaftAt[4 * i + 3] = 0;
      if (!window) continue;
      const { spec, curtain } = window;
      shaftAt[4 * i] = spec.x;
      shaftAt[4 * i + 1] = spec.z;
      shaftAt[4 * i + 2] = spec.width / 2;
      shaftAt[4 * i + 3] = SHAFT_GLOW * moonNow * curtain.letsIn * level * level * (3 - 2 * level);
      shaftSide[4 * i] = spec.inward.x;
      shaftSide[4 * i + 1] = spec.inward.z;
      shaftSide[4 * i + 2] = spec.sill;
      shaftSide[4 * i + 3] = spec.top;
      shaftRoom[4 * i] = spec.room.minX;
      shaftRoom[4 * i + 1] = spec.room.minZ;
      shaftRoom[4 * i + 2] = spec.room.maxX;
      shaftRoom[4 * i + 3] = spec.room.maxZ;
    }
  };
  /** What both kinds have. Straight to the shader, since by now the material's own values for this frame have already gone. */
  const bindShared = (effect: Effect) => {
    findShafts();
    const camera = scene.activeCamera!;
    const m = camera.getWorldMatrix().asArray();
    effect.setVector3("eye", camera.globalPosition);
    effect.setVector3("right", Vector3.FromArrayToRef(m, 0, right));
    effect.setVector3("up", Vector3.FromArrayToRef(m, 4, up));
    effect.setFloat("time", world.clock.time);
    effect.setVector3("moonGoes", moonGoes);
    effect.setColor3("moonTint", moonTint);
    effect.setFloatArray4("shaftAt", shaftAt);
    effect.setFloatArray4("shaftSide", shaftSide);
    effect.setFloatArray4("shaftRoom", shaftRoom);
  };
  moonMat.onBindObservable.add(() => bindShared(moonMat.getEffect()!));
  mat.onBindObservable.add(() => {
    const effect = mat.getEffect()!;
    bindShared(effect);
    const { at, aim, power } = torch();
    const indoors = world.isIndoors(scene.activeCamera!.globalPosition);
    effect.setVector3("torch", at);
    effect.setVector3("aim", aim);
    // Thicker in fog, and washed out of the air by rain.
    effect.setFloat("power", power * (indoors ? 1 : world.weather.kind === "fog" ? 1.6 : 0.25));
    effect.setFloatArray4("airs", airs());
    const { room } = world.player;
    effect.setVector3("lampAt", room.light.position);
    effect.setFloat("lampPower", indoors ? LAMP_GLOW * room.shining * (1 + (LAMP_AS_WAS / LAMP_SOFT) ** 2) : 0);
    // Its own colour: redder while the filament warms, and its flashes.
    const { r, g, b } = room.light.diffuse;
    effect.setColor3("lampTint", lampTint.set(r, g, b).scaleInPlace(1 / Math.max(r, g, b, 0.001)));
  });
}
