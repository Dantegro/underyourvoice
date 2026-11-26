import { Constants, Effect, Mesh, Scene, ShaderMaterial, Vector3, VertexData } from "./babylon";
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
  varying vec2 vUv;
  varying float vLight;
  void main() {
    vUv = uv;
    vec3 w = position * ${BOX}.0;
    w += vec3(sin(time * 0.13 + uv2.x * 40.0), -0.35 * time * (0.06 + 0.1 * uv2.y) + 0.4 * sin(time * 0.21 + uv2.y * 30.0), cos(time * 0.11 + uv2.x * 23.0)) * 0.35;
    vec3 p = eye + mod(w - eye, ${BOX}.0) - ${BOX / 2}.0;
    vec3 ray = p - torch;
    float far = length(ray);
    float beam = pow(max(dot(ray / far, aim), 0.0), 34.0);
    vLight = (power * beam * (1.0 - smoothstep(1.0, ${BOX / 2}.0, far)) + 0.05 * lit) * smoothstep(0.25, 0.7, distance(p, eye)) * (0.35 + 0.65 * uv2.x);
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
export function buildDust(scene: Scene, world: World, torch: () => { at: Vector3; aim: Vector3; power: number }) {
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
  mesh.isPickable = false;
  const mat = new ShaderMaterial("dust", scene, "dust", {
    attributes: ["position", "uv", "uv2"],
    uniforms: ["viewProjection", "eye", "right", "up", "torch", "aim", "power", "lit", "time"],
    needAlphaBlending: true,
  });
  mat.alphaMode = Constants.ALPHA_ONEONE;
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  mesh.material = mat;
  mat.onBindObservable.add(() => {
    // Straight to the shader, since by now the material's own values for this frame have already gone.
    const effect = mat.getEffect()!;
    const camera = scene.activeCamera!;
    const m = camera.getWorldMatrix().asArray();
    const { at, aim, power } = torch();
    effect.setVector3("eye", camera.globalPosition);
    effect.setVector3("right", Vector3.FromArray(m, 0));
    effect.setVector3("up", Vector3.FromArray(m, 4));
    effect.setVector3("torch", at);
    effect.setVector3("aim", aim);
    // Thicker in fog, and washed out of the air by rain.
    effect.setFloat("power", power * (world.isIndoors(camera.globalPosition) ? 1 : world.weather.kind === "fog" ? 1.6 : 0.25));
    const { room } = world.player;
    effect.setFloat("lit", world.isIndoors(camera.globalPosition) && room.lit ? room.flicker.level : 0);
    effect.setFloat("time", world.clock.time);
  });
}
