import { Constants, Effect, Mesh, Scene, ShaderMaterial, Vector3, VertexData } from "./babylon";
import { AIRS } from "./air";
import type { World } from "./world";

const MOTES = 1100;
const BOX = 8;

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
  uniform float lit;
  uniform float time;
  uniform vec4 airs[${AIRS}];
  varying vec2 vUv;
  varying float vLight;
  void main() {
    vUv = uv;
    vec3 drift = vec3(sin(time * 0.13 + uv2.x * 40.0), 0.4 * sin(time * 0.21 + uv2.y * 30.0), cos(time * 0.11 + uv2.x * 23.0)) * 0.35;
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
    // Flakes turn, and catch the light only some of the time.
    float glint = 0.5 + 0.8 * abs(sin(time * (0.6 + 1.7 * uv2.y) + uv2.x * 60.0));
    vLight = (power * beam * (1.0 - smoothstep(1.0, ${BOX / 2}.0, far)) + 0.05 * lit) * smoothstep(0.25, 0.7, distance(p, eye)) * glint * (0.35 + 0.65 * uv2.x) * fade;
    float size = (0.0016 + 0.0032 * uv2.y * uv2.y);
    gl_Position = vLight < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : viewProjection * vec4(p + (right * (uv.x - 0.5) + up * (uv.y - 0.5)) * size * 2.0, 1.0);
  }`;
Effect.ShadersStore.dustFragmentShader = `
  precision highp float;
  varying vec2 vUv;
  varying float vLight;
  void main() {
    float a = smoothstep(1.0, 0.1, length(vUv * 2.0 - 1.0)) * vLight * 0.5;
    gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * a, a);
  }`;

/** Dust in the air, seen where the flashlight or a lamp catches it. */
/** `airs` is which way the air moves where (`Air`). */
export function buildDust(scene: Scene, world: World, torch: () => { at: Vector3; aim: Vector3; power: number }, airs: () => Float32Array) {
  const [positions, uvs, uvs2, indices]: number[][] = [[], [], [], []];
  for (let i = 0; i < MOTES; i++) {
    const at = [Math.random(), Math.random(), Math.random()];
    const own = [Math.random(), Math.random()];
    for (const corner of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      positions.push(...at);
      uvs.push(...corner);
      uvs2.push(...own);
    }
    indices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const mesh = new Mesh("dust", scene);
  Object.assign(new VertexData(), { positions, uvs, uvs2, indices }).applyToMesh(mesh);
  mesh.alwaysSelectAsActiveMesh = true;
  // Its vertices are all near the origin, so sorted by where it is it would be drawn before or after other see-through
  // things depending on the room. It only adds light and keeps no depth, so last is always right: past the default, which
  // is the largest number.
  mesh.alphaIndex = Infinity;
  mesh.isPickable = false;
  const mat = new ShaderMaterial("dust", scene, "dust", {
    attributes: ["position", "uv", "uv2"],
    uniforms: ["viewProjection", "eye", "right", "up", "torch", "aim", "power", "lit", "time", "airs"],
    needAlphaBlending: true,
  });
  mat.alphaMode = Constants.ALPHA_ONEONE;
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  mesh.material = mat;
  const [right, up] = [new Vector3(), new Vector3()];
  mat.onBindObservable.add(() => {
    // Straight to the shader, since by now the material's own values for this frame have already gone.
    const effect = mat.getEffect()!;
    const camera = scene.activeCamera!;
    const m = camera.getWorldMatrix().asArray();
    const { at, aim, power } = torch();
    const indoors = world.isIndoors(camera.globalPosition);
    effect.setVector3("eye", camera.globalPosition);
    effect.setVector3("right", Vector3.FromArrayToRef(m, 0, right));
    effect.setVector3("up", Vector3.FromArrayToRef(m, 4, up));
    effect.setVector3("torch", at);
    effect.setVector3("aim", aim);
    // Thicker in fog, and washed out of the air by rain.
    effect.setFloat("power", power * (indoors ? 1 : world.weather.kind === "fog" ? 1.6 : 0.25));
    effect.setFloat("lit", indoors ? world.player.room.shining : 0);
    effect.setFloat("time", world.clock.time);
    effect.setFloatArray4("airs", airs());
  });
}
