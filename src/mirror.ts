import { Effect, Matrix, MeshBuilder, Quaternion, ShaderMaterial, Vector3, type Mesh } from "./babylon";
import type { Glimpse } from "./glimpse";
import type { Room } from "./house";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** How near the player has to be to one, and cosines of how squarely they look at it, and stand before it. */
const WITHIN = [0.55, 2.6];
const FACING = 0.86;
const SQUARE_ON = 0.45;
/** How far behind them it stands, how far to one side, and how near the ghost has to be for that. */
const BEHIND = [0.6, 0.8, 1.1, 1.5];
const ASIDE = [0.36, 0.28, 0.48, 0.18];
const SPACE = 0.18;
const IN_REACH = 7;
/** How much of it has to be inside the frame, below its eyes. */
const SHOWS = 0.12;
const EYES = 1.66;

/** Seconds to be all there, of being looked at before it goes, and altogether. */
const COMES = 0.5;
const SEEN_FOR = [0.9, 1.7];
const STAYS = 9;
/** How long before its eyes open, and how far it comes closer meanwhile. */
const OPENS_AFTER = 0.35;
const OPENS = 0.4;
const NEARER = 0.3;
const GOES = 0.09;
/** Cosine past which they've turned from the mirror, and how often it's heard where it stood if they turn around. */
const TURNED = 0.45;
const BREATHES = 0.55;
/** Off the glass. */
const OFF = 0.02;

Effect.ShadersStore.reflectionVertexShader = `
  precision highp float;
  attribute vec3 position;
  uniform mat4 world;
  uniform mat4 viewProjection;
  varying vec3 vPosition;
  void main() {
    vec4 p = world * vec4(position, 1.0);
    vPosition = p.xyz;
    gl_Position = viewProjection * p;
  }`;

// Somebody the shape of the figure, standing behind the glass where what's in front of it would be seen.
Effect.ShadersStore.reflectionFragmentShader = `
  precision highp float;
  uniform vec3 eye;
  // Where its feet would be, through the glass.
  uniform vec3 feet;
  uniform float fade;
  uniform float eyes;
  uniform float lean;
  uniform float time;
  uniform vec3 eyeColor;
  varying vec3 vPosition;
  float oval(vec2 p, vec2 at, vec2 r) { return (length((p - at) / r) - 1.0) * min(r.x, r.y); }
  float bar(vec2 p, vec2 a, vec2 b, float r) {
    vec2 ab = b - a;
    return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0)) - r;
  }
  float joined(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h * h * k * 0.25;
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    vec3 ray = normalize(vPosition - eye);
    vec3 ahead = normalize(vec3(feet.x - eye.x, 0.0, feet.z - eye.z));
    vec3 right = vec3(ahead.z, 0.0, -ahead.x);
    vec3 hit = eye + ray * (dot(feet - eye, ahead) / dot(ray, ahead));
    vec2 p = vec2(dot(hit - feet, right), hit.y - feet.y);
    // Its head is over to one side.
    vec2 q = vec2(p.x - lean * smoothstep(1.36, 1.7, p.y), p.y);
    float n = noise(p * 11.0 + vec2(0.0, -time * 0.6)) - 0.5;
    // Head and neck, a chest under sloping shoulders, and arms that hang too far.
    float d = oval(q, vec2(0.0, 1.67), vec2(0.088, 0.138));
    d = joined(d, bar(q, vec2(0.0, 1.56), vec2(0.0, 1.38), 0.038), 0.06);
    d = joined(d, bar(p, vec2(-0.165, 1.31), vec2(0.17, 1.285), 0.06), 0.13);
    d = joined(d, bar(p, vec2(0.0, 1.22), vec2(0.0, 0.0), 0.14), 0.1);
    float arms = min(bar(p, vec2(-0.19, 1.27), vec2(-0.225, 0.5), 0.042), bar(p, vec2(0.2, 1.24), vec2(0.215, 0.44), 0.042));
    d = joined(d, arms, 0.045) + 0.03 * n;
    float edge = 0.026;
    float solid = smoothstep(edge, -0.018, d) * fade;
    float e = 0.0;
    for (float s = -1.0; s < 2.0; s += 2.0) e += smoothstep(0.011, 0.004, length(q - vec2(s * 0.036, 1.69 + s * 0.005)));
    e *= eyes * fade;
    gl_FragColor = vec4(eyeColor * e, max(0.94 * solid, e));
  }`;

/** One that isn't covered. */
interface Glass {
  room: Room;
  mesh: Mesh;
  center: Vector3;
  normal: Vector3;
  /** Into its own upright plane, around its middle. */
  toLocal: Matrix;
  halfWidth: number;
  halfHeight: number;
}

export interface ReflectionPlan {
  glass: Glass;
  /** Where it stands, behind them. */
  at: Vector3;
  worth: number;
}

/** The mirrors in the house, and what can be seen in them. */
export class Mirrors {
  private all: Glass[] = [];
  private material: ShaderMaterial;

  constructor(private world: World) {
    const { scene, clock, house } = world;
    this.material = new ShaderMaterial("reflection", scene, "reflection", {
      attributes: ["position"],
      uniforms: ["world", "viewProjection", "eye", "feet", "fade", "eyes", "lean", "time", "eyeColor"],
      needAlphaBlending: true,
    });
    this.material.backFaceCulling = false;
    this.material.onBindObservable.add(() => {
      // Straight to the shader, since by now the material's own values for this frame have already gone.
      const effect = this.material.getEffect()!;
      effect.setVector3("eye", scene.activeCamera!.globalPosition);
      effect.setFloat("time", clock.time);
    });
    this.show(Vector3.Zero(), 0, 0, 0);
    this.material.setVector3("eyeColor", new Vector3(0.6, 0.62, 0.58));
    for (const [room, kit] of house.kits) {
      for (const { at, finish, width, height, isSign } of kit.pictures) {
        if (finish !== "mirror" || isSign) continue;
        const mesh = MeshBuilder.CreatePlane("reflection", { width, height }, scene);
        mesh.material = this.material;
        mesh.isPickable = false;
        mesh.rotationQuaternion = new Quaternion();
        at.decompose(undefined, mesh.rotationQuaternion, mesh.position);
        const normal = Vector3.TransformNormal(Vector3.Forward(), at).normalize();
        mesh.position.addInPlace(normal.scale(OFF));
        const center = mesh.position.clone();
        mesh.setEnabled(false);
        this.all.push({ room, mesh, center, normal, toLocal: Matrix.Invert(at), halfWidth: width / 2, halfHeight: height / 2 });
      }
    }
  }

  get meshes() {
    return this.all.map((g) => g.mesh);
  }

  /** In a mirror they're looking into, with room for it behind them. */
  plan(ghost: Vector3): ReflectionPlan | null {
    const { player } = this.world;
    if (!this.world.isIndoors(player.position)) return null;
    for (const glass of this.all) {
      const { room, center, normal } = glass;
      const from = player.position.subtract(center);
      const distance = from.length();
      if (room !== player.room || distance < WITHIN[0] || distance > WITHIN[1] || Vector3.Distance(center, ghost) > IN_REACH) continue;
      if (!player.isFacing(center, FACING) || Vector3.Dot(from.normalize(), normal) < SQUARE_ON) continue;
      if (!(room.shining > 0 || player.isLighting(center)) || !player.canSee(center)) continue;
      const at = this.behind(glass);
      if (at) return { glass, at, worth: 0.7 };
    }
    return null;
  }

  private behind(glass: Glass) {
    const { player } = this.world;
    const back = new Vector3(player.position.x - glass.center.x, 0, player.position.z - glass.center.z).normalize();
    const side = new Vector3(back.z, 0, -back.x);
    const first = Math.random() < 0.5 ? 1 : -1;
    for (const far of BEHIND) {
      for (const aside of ASIDE) {
        for (const sign of [first, -first]) {
          const at = new Vector3(player.position.x, 0, player.position.z).addInPlace(back.scale(far)).addInPlace(side.scale(sign * aside));
          if (glass.room.isClear(at, SPACE) && this.isFramed(glass, at)) return at;
        }
      }
    }
    return null;
  }

  /** Its eyes, and a little above and below them, would be seen in the glass. */
  isFramed(glass: Glass, at: Vector3) {
    return [EYES + SHOWS * 0.5, EYES - SHOWS].every((y) => {
      const { x, y: up } = Vector3.TransformCoordinates(this.onGlass(glass, at, y), glass.toLocal);
      return Math.abs(x) < glass.halfWidth - 0.06 && Math.abs(up) < glass.halfHeight - 0.02;
    });
  }

  /** The same place, through the glass. */
  through({ center, normal }: Glass, at: Vector3) {
    return at.subtract(normal.scale(2 * Vector3.Dot(at.subtract(center), normal)));
  }

  /** Where on the glass a height above there is seen. */
  onGlass(glass: Glass, at: Vector3, height: number) {
    const eye = this.world.player.position;
    const image = this.through(glass, at.add(new Vector3(0, height, 0)));
    const ray = image.subtract(eye);
    const t = Vector3.Dot(glass.center.subtract(eye), glass.normal) / Vector3.Dot(ray, glass.normal);
    return eye.add(ray.scale(t));
  }

  show(feet: Vector3, fade: number, eyes: number, lean: number) {
    this.material.setVector3("feet", feet);
    this.material.setFloat("fade", fade);
    this.material.setFloat("eyes", eyes);
    this.material.setFloat("lean", lean);
  }
}

/** Standing behind them, and only to be seen in the mirror. There's nothing there when they turn around. */
export class Reflection implements Glimpse {
  readonly kind = "mirror";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private gone = 0;
  private isLeaving = false;
  private readonly lean = (Math.random() < 0.5 ? 1 : -1) * (0.02 + 0.05 * Math.random());
  private readonly seenAtMost = between(SEEN_FOR);

  constructor(
    private world: World,
    private plan: ReflectionPlan,
  ) {
    this.room = plan.glass.room;
    this.draw();
    plan.glass.mesh.setEnabled(true);
  }

  get head() {
    return this.world.mirrors.onGlass(this.plan.glass, this.plan.at, EYES);
  }

  update(dt: number, looking: boolean) {
    const { world, plan, room } = this;
    const { player, audio } = world;
    this.age += dt;
    if (looking && this.age > COMES / 2 && world.mirrors.isFramed(plan.glass, plan.at)) this.seenFor += dt;
    const hasTurned = !player.isFacing(plan.glass.center, TURNED);
    if (hasTurned) {
      // Only its breath is.
      if (this.seenFor > 0.2 && Math.random() < BREATHES) audio.breath(plan.at.add(new Vector3(0, EYES, 0)), true);
      return this.end();
    }
    const isDark = room.shining === 0 && player.flashlight.intensity === 0;
    const distance = Vector3.Distance(player.position, plan.glass.center);
    this.isLeaving ||= this.seenFor > this.seenAtMost || this.age > STAYS || isDark || distance > WITHIN[1] + 0.8 || player.room !== room;
    if (this.isLeaving) this.gone += dt;
    if (this.gone > GOES) return this.end();
    this.draw();
    return true;
  }

  stop() {
    this.plan.glass.mesh.setEnabled(false);
  }

  private end() {
    this.stop();
    return false;
  }

  private draw() {
    const { glass, at } = this.plan;
    const { player, mirrors } = this.world;
    const opened = Math.min(1, Math.max(0, (this.seenFor - OPENS_AFTER) / OPENS));
    const toward = new Vector3(player.position.x - at.x, 0, player.position.z - at.z).normalize();
    const feet = mirrors.through(glass, at.add(toward.scale(NEARER * opened)));
    mirrors.show(feet, Math.min(1, this.age / COMES) * (1 - this.gone / GOES), opened, this.lean);
  }
}
