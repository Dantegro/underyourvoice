import { Constants, Effect, ShaderMaterial, Vector3, type Mesh, type Scene } from "./babylon";

/** Off the pane, so that it isn't in it. */
const OFF = 0.003;

Effect.ShadersStore.glareVertexShader = `
  precision highp float;
  attribute vec3 position;
  attribute vec3 normal;
  uniform mat4 world;
  uniform mat4 viewProjection;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec2 vOn;
  void main() {
    vec4 p = world * vec4(position, 1.0);
    vPosition = p.xyz;
    vNormal = mat3(world) * normal;
    vOn = position.xy;
    gl_Position = viewProjection * p;
  }`;

// The flashlight, as far behind the glass as it's in front of it: its lens, and the light that old glass scatters around that,
// with no edge to it anywhere.
Effect.ShadersStore.glareFragmentShader = `
  precision highp float;
  uniform vec3 eye;
  uniform vec3 torch;
  uniform vec3 aim;
  uniform float power;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec2 vOn;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    vec3 n = normalize(vNormal);
    n *= sign(dot(eye - vPosition, n));
    float before = dot(torch - vPosition, n);
    if (before <= 0.0 || power <= 0.0) discard;
    vec3 behind = torch - 2.0 * before * n;
    vec3 toLamp = normalize(behind - eye);
    // Panes were never quite flat.
    vec3 wave = vec3(noise(vOn * 5.0) - 0.5, noise(vOn * 5.0 + 19.0) - 0.5, noise(vOn * 5.0 + 41.0) - 0.5) * 0.006;
    float off = length(normalize(vPosition - eye + wave) - toLamp);
    // How squarely it's pointed back at them, by way of the glass.
    float back = smoothstep(0.8, 0.985, dot(reflect(aim, n), -toLamp));
    float lens = exp(-off * off / (0.015 * 0.015));
    float glow = 0.13 * exp(-off / 0.028) + 0.03 * exp(-off / 0.085);
    float dirt = 0.72 + 0.56 * noise(vOn * 9.0) * noise(vOn * vec2(40.0, 13.0) + 7.0);
    float light = power * back * (0.75 * lens + glow * dirt) * mix(1.0, 0.45, smoothstep(1.5, 7.0, distance(behind, eye)));
    gl_FragColor = vec4(vec3(1.0, 0.95, 0.84) * light, 1.0);
  }`;

/** What there is of the flashlight in the windows. */
export function buildGlare(scene: Scene, torch: () => { at: Vector3; aim: Vector3; power: number }): Mesh[] {
  const mat = new ShaderMaterial("glare", scene, "glare", {
    attributes: ["position", "normal"],
    uniforms: ["world", "viewProjection", "eye", "torch", "aim", "power"],
    needAlphaBlending: true,
  });
  mat.alphaMode = Constants.ALPHA_ONEONE;
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  mat.onBindObservable.add(() => {
    // Straight to the shader, since by now the material's own values for this frame have already gone.
    const effect = mat.getEffect()!;
    const { at, aim, power } = torch();
    effect.setVector3("eye", scene.activeCamera!.globalPosition);
    effect.setVector3("torch", at);
    effect.setVector3("aim", aim);
    effect.setFloat("power", power);
  });
  return scene.meshes
    .filter((m) => m.name === "glass")
    .map((pane) => {
      const glare = (pane as Mesh).clone("glare", pane.parent);
      glare.material = mat;
      glare.position.z -= OFF;
      glare.isPickable = false;
      return glare;
    });
}
