import { Color3, Constants, DynamicTexture, Effect, Matrix, Mesh, ShaderMaterial, SpotLight, Texture, Vector3, VertexData, type Scene } from "./babylon";
import { UNDER_DOOR, type Door } from "./door";
import type { Ghost } from "./ghost";
import { DOOR_HEIGHT, lampAttenuation, type Link, type Room } from "./house";
import type { World } from "./world";

/**
 * Walls don't stop a lamp here, so each lights only its own room, and a lit room used to end at its doorway as if cut with a
 * knife: the floor a hand past the threshold was black. Now each room has one more light, the lamp of the room next door that
 * reaches it best, shining through the opening between them and shaped by it, as a lamp shines through a doorway: a lit shape
 * across the floor and up the far wall, soft at its edges since a bulb isn't a point, with a little of what the lit room's
 * floor and walls throw back around it. Only through as much of the opening as the door leaves: a door ajar lays a slit of
 * light across the dark, and a shut one only a line under it (below).
 */

/** Pixels across the picture of the opening. */
const SIZE = 128;
/** How wide a lamp's glass is, which softens the edges of what it throws. */
const GLOBE = 0.12;
/** How far past the opening it reaches, in metres. */
const REACH = 4;
/** What comes through besides the lamp's own light: what the lit room's floor and walls throw back, more of it near the opening. */
const BOUNCED = 1.6;
/**
 * The halo is of the whole opening, whatever the door leaves, since what the lit room throws back gets through the narrowest
 * gap at every angle: it thins as the root of how open it is. So a room goes dark gradually as its door swings to, not all in
 * the last few degrees.
 */
const HALO = 0.32;
/** Seconds the light takes to follow, so a door latching or a lamp going doesn't pop it off in one frame. */
const FOLLOWS = 0.12;
/** Light gets past a door at a slant, so a little more of the opening is lit than the gap the leaf leaves square on. */
const WIDENS = 1.15;
/** As in `door.ts`: radians all the way open. */
const OPEN_ANGLE = 1.75;
/** Less than this is dark. */
const DIM = 0.003;

interface Spill {
  into: Room;
  light: SpotLight;
  texture: DynamicTexture;
  /** What it was last drawn for, so it's drawn again only when that changes. */
  link: Link | null;
  share: number;
  from: Vector3;
  /** How bright it is, following what it should be (`FOLLOWS`). */
  level: number;
}

/** One room's light through to the next, and under the doors between. */
export function buildSpills(scene: Scene, world: World, ghost: Ghost) {
  const doorOf = new Map<Link, Door>(world.doors.map((d) => [d.spec, d]));
  const links = world.house.links;
  /** How much of the opening light gets through: all of an arch or a door well open, a slit for one ajar. */
  const share = (link: Link) => {
    const door = doorOf.get(link);
    return door ? Math.min(1, WIDENS * Math.sin(Math.min(Math.PI / 2, door.gap * OPEN_ANGLE))) : 1;
  };

  const spills: Spill[] = world.rooms.map((into) => {
    const light = new SpotLight(`${into.name}-spill`, into.light.position.clone(), Vector3.Down(), 1, 0, scene);
    light.specular = Color3.Black();
    light.intensity = 0;
    // The same list as the room's own lamp, kept by `lightIn`, so whatever its lamp lights, this does.
    light.includedOnlyMeshes = into.light.includedOnlyMeshes;
    const texture = new DynamicTexture(`${into.name}-spill`, { width: SIZE, height: SIZE }, scene, false);
    texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    // Until it's been drawn once it isn't ready, and nothing that it may light is either.
    texture.getContext().fillStyle = "#000";
    texture.getContext().fillRect(0, 0, SIZE, SIZE);
    texture.update();
    light.projectionTexture = texture;
    light.projectionTextureLightNear = 0.05;
    light.projectionTextureLightFar = 30;
    return { into, light, texture, link: null, share: -1, from: new Vector3(), level: 0 };
  });

  const [across, along, aim, local, toCorner, target] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const corners = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const whole = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const view = new Matrix();

  /** The four corners of what's open of it, in the middle of the wall, low to high. */
  const opening = (link: Link, open: number, out = corners) => {
    const [a, b] = link.rooms;
    if (a.maxX <= b.minX + 0.01 || b.maxX <= a.minX + 0.01) across.set(1, 0, 0);
    else across.set(0, 0, 1);
    along.set(across.z, 0, across.x);
    const half = link.width / 2;
    let [from, to] = [-half, half];
    const door = doorOf.get(link);
    // A door swings away from its hinge, so what's open is at the far end.
    if (door) {
      const hinge = (door.spec.x - link.point.x) * along.x + (door.spec.z - link.point.z) * along.z;
      if (hinge < 0) from = half - link.width * open;
      else to = -half + link.width * open;
    }
    const at = (t: number, y: number, out: Vector3) => out.set(link.point.x + along.x * t, y, link.point.z + along.z * t);
    at(from, 0, out[0]);
    at(to, 0, out[1]);
    at(to, DOOR_HEIGHT, out[2]);
    at(from, DOOR_HEIGHT, out[3]);
    return out;
  };

  /** Draws the opening as the lamp sees it, and aims the light so it's well inside its cone. */
  const draw = (spill: Spill, from: Vector3, points: Vector3[], full: Vector3[], open: number) => {
    const { light, texture } = spill;
    // Aimed at the whole opening, so it stays put as the door swings.
    aim.set(0, 0, 0);
    for (const p of full) aim.addInPlace(p);
    aim.scaleInPlace(1 / full.length).subtractInPlace(from).normalize();
    let widest = 0;
    for (const p of full) {
      p.subtractToRef(from, toCorner).normalize();
      widest = Math.max(widest, Math.acos(Math.min(1, Vector3.Dot(toCorner, aim))));
    }
    // Room round it for the halo, so the cone's own edge is never seen.
    light.angle = Math.min(2.8, 2 * widest * 1.6 + 0.2);
    // Through the setters, or the picture stays aimed where it first was.
    light.position = light.position.copyFrom(from);
    light.direction = light.direction.copyFrom(aim);
    Matrix.LookAtLHToRef(from, from.addToRef(aim, target), Vector3.Up(), view);
    const scale = 1 / Math.tan(light.angle / 2);
    const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
    const path = (shape: Vector3[], grow: number) => {
      ctx.beginPath();
      shape.forEach((p, i) => {
        Vector3.TransformCoordinatesToRef(p, view, local);
        const x = (0.5 + (0.5 * scale * local.x) / local.z) * SIZE;
        const y = (0.5 - (0.5 * scale * local.y) / local.z) * SIZE;
        const [cx, cy] = [SIZE / 2, SIZE / 2];
        if (i === 0) ctx.moveTo(cx + (x - cx) * grow, cy + (y - cy) * grow);
        else ctx.lineTo(cx + (x - cx) * grow, cy + (y - cy) * grow);
      });
      ctx.closePath();
    };
    const distance = Vector3.Distance(from, points[0]);
    const soft = Math.max(1.5, ((GLOBE / distance) * SIZE * scale) / 2);
    ctx.filter = "none";
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, SIZE, SIZE);
    // What the lit room throws back comes through the whole opening every way, so it spreads round the lamp's own shape.
    ctx.filter = `blur(${(SIZE / 9).toFixed(1)}px)`;
    ctx.fillStyle = `rgba(255,255,255,${(HALO * Math.sqrt(open)).toFixed(3)})`;
    path(full, 1.5);
    ctx.fill();
    ctx.filter = `blur(${soft.toFixed(1)}px)`;
    ctx.fillStyle = "#fff";
    path(points, 1);
    ctx.fill();
    ctx.filter = "none";
    texture.update();
  };

  const under = buildUnderDoors(scene, world, ghost);

  scene.onBeforeRenderObservable.add(() => {
    const follow = 1 - Math.exp(-Math.min(0.1, scene.getEngine().getDeltaTime() / 1000) / FOLLOWS);
    for (const spill of spills) {
      const { into, light } = spill;
      let [best, bestScore, bestShare] = [null as Link | null, DIM, 0];
      for (const link of links) {
        if (link.rooms[0] !== into && link.rooms[1] !== into) continue;
        const lamp = (link.rooms[0] === into ? link.rooms[1] : link.rooms[0]).light;
        if (lamp.intensity <= DIM) continue;
        const open = share(link);
        const score = lamp.intensity * open * lampAttenuation(Vector3.Distance(lamp.position, link.point));
        if (score > bestScore) [best, bestScore, bestShare] = [link, score, open];
      }
      if (!best) {
        // Fading out in what it last showed.
        spill.level -= spill.level * follow;
        if (spill.level < DIM) spill.level = 0;
        if (light.intensity !== spill.level) light.intensity = spill.level;
        continue;
      }
      const lamp = (best.rooms[0] === into ? best.rooms[1] : best.rooms[0]).light;
      if (best !== spill.link || Math.abs(bestShare - spill.share) > 0.004 || !spill.from.equalsWithEpsilon(lamp.position, 0.003)) {
        draw(spill, lamp.position, opening(best, bestShare), opening(best, 1, whole), bestShare);
        spill.link = best;
        spill.share = bestShare;
        spill.from.copyFrom(lamp.position);
      }
      // As bright at the threshold as the lamp is there, and from there in a straight line to nothing.
      const atDoor = Vector3.Distance(lamp.position, best.point);
      light.range = atDoor + REACH;
      const target = (BOUNCED * lamp.intensity * lampAttenuation(atDoor)) / (1 - atDoor / light.range);
      // A lamp that comes on or goes off is quick already; this only takes the edge off a door's last few degrees.
      spill.level += (target - spill.level) * (target < spill.level ? follow : 1);
      light.intensity = spill.level;
      light.diffuse.copyFrom(lamp.diffuse);
    }
    under();
  });
}

/**
 * A shut door lets light under it, from whichever side is lit: a thin bright line, and a little on the floor in front. What
 * stands just the other side of it breaks the line, as feet do. That's the ghost, which has a real place even when it isn't
 * seen, so a shadow can pass along under a door with nobody to cast it.
 */
/** How far the glow reaches across the floor in front, and how bright the line and glow are for how lit the floor behind is. */
const GLOW_DEPTH = 0.4;
const LINE = 0.85;
const GLOW = 0.3;
/** Feet: how far from the door they block it, and how far apart and wide they are, along a 1 m door. */
const FEET_NEAR = 0.75;
const FEET_APART = 0.15;
const FOOT = 0.06;
/** Shut enough for the line, as a share of all the way open. */
const SHUT = 0.03;

Effect.ShadersStore.underDoorVertexShader = `
  precision highp float;
  attribute vec3 position;
  // How far along the door, and how far out across the floor (0 is the gap itself).
  attribute vec2 uv;
  // Which door and side.
  attribute vec2 uv2;
  uniform mat4 viewProjection;
  uniform vec4 glow[${2 * 24}];
  uniform vec4 feet[${2 * 24}];
  varying vec2 vUv;
  varying vec3 vGlow;
  varying vec3 vFeet;
  varying float vDoor;
  void main() {
    int i = int(uv2.x * 2.0 + uv2.y + 0.5);
    vec4 g = glow[i];
    vUv = uv;
    vGlow = g.rgb;
    vFeet = feet[i].xyz;
    vDoor = uv2.x;
    gl_Position = g.a < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : viewProjection * vec4(position, 1.0);
  }`;
Effect.ShadersStore.underDoorFragmentShader = `
  precision highp float;
  varying vec2 vUv;
  varying vec3 vGlow;
  varying vec3 vFeet;
  varying float vDoor;
  void main() {
    // A worn threshold: the gap isn't even.
    float worn = 0.72 + 0.28 * sin(vUv.x * 23.0 + 1.7) * sin(vUv.x * 9.0 + vDoor * 2.3);
    float foot = smoothstep(${FOOT.toFixed(3)}, ${(FOOT * 0.4).toFixed(3)}, abs(vUv.x - vFeet.x + ${(FEET_APART / 2).toFixed(3)}));
    foot = max(foot, smoothstep(${FOOT.toFixed(3)}, ${(FOOT * 0.4).toFixed(3)}, abs(vUv.x - vFeet.x - ${(FEET_APART / 2).toFixed(3)})));
    float edge = smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x);
    float amount = vUv.y < 0.0 ? ${LINE.toFixed(2)} : ${GLOW.toFixed(2)} * exp(-vUv.y * 9.0) * (1.0 - vUv.y);
    vec3 c = vGlow * worn * edge * amount * (1.0 - vFeet.y * foot);
    gl_FragColor = vec4(c, 1.0);
  }`;

function buildUnderDoors(scene: Scene, world: World, ghost: Ghost) {
  const doors = world.doors.slice(0, 24);
  const [positions, uvs, uvs2, indices]: number[][] = [[], [], [], []];
  /** For each door, its two sides: the room each faces, and the room whose light comes under to it. */
  const sides: { door: Door; facing: Room; lit: Room; normal: Vector3 }[] = [];
  const quad = (corners: number[][], uv: number[][], own: number[]) => {
    const base = positions.length / 3;
    corners.forEach((c, k) => {
      positions.push(...c);
      uvs.push(...uv[k]);
      uvs2.push(...own);
    });
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  doors.forEach((door, d) => {
    const { x, z, shutAngle, rooms, point } = door.spec;
    const leaf = new Vector3(Math.sin(shutAngle), 0, Math.cos(shutAngle));
    const flat = new Vector3(Math.cos(shutAngle), 0, -Math.sin(shutAngle));
    for (const side of [0, 1]) {
      const normal = flat.scale(side === 0 ? 1 : -1);
      const [a, b] = rooms;
      const towardA = ((a.minX + a.maxX) / 2 - point.x) * normal.x + ((a.minZ + a.maxZ) / 2 - point.z) * normal.z > 0;
      const [facing, lit] = towardA ? [a, b] : [b, a];
      sides.push({ door, facing, lit, normal });
      const at = (t: number, out: number, y: number) => [x + leaf.x * t + normal.x * out, y, z + leaf.z * t + normal.z * out];
      // Wound so it faces `normal`: the gap, then the floor in front.
      const wind = (cs: number[][], uv: number[][]) => (side === 0 ? quad(cs, uv, [d, side]) : quad([cs[1], cs[0], cs[3], cs[2]], [uv[1], uv[0], uv[3], uv[2]], [d, side]));
      wind([at(0, 0.004, 0), at(1, 0.004, 0), at(1, 0.004, UNDER_DOOR), at(0, 0.004, UNDER_DOOR)], [[0, -1], [1, -1], [1, -1], [0, -1]]);
      wind([at(0, GLOW_DEPTH, 0.003), at(1, GLOW_DEPTH, 0.003), at(1, 0.03, 0.003), at(0, 0.03, 0.003)], [[0, 1], [1, 1], [1, 0], [0, 0]]);
    }
  });
  const mesh = new Mesh("under-doors", scene);
  Object.assign(new VertexData(), { positions, uvs, uvs2, indices }).applyToMesh(mesh);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.alphaIndex = Infinity;
  const mat = new ShaderMaterial("under-doors", scene, "underDoor", {
    attributes: ["position", "uv", "uv2"],
    uniforms: ["viewProjection", "glow", "feet"],
    needAlphaBlending: true,
  });
  mat.alphaMode = Constants.ALPHA_ONEONE;
  mat.disableDepthWrite = true;
  mesh.material = mat;
  const [glow, feet] = [new Float32Array(4 * 2 * 24), new Float32Array(4 * 2 * 24)];
  const toGhost = new Vector3();
  const hinges = doors.map((d) => new Vector3(d.spec.x, 0, d.spec.z));
  const update = () => {
    sides.forEach(({ door, lit, normal }, i) => {
      const shut = 1 - Math.min(1, door.gap / SHUT);
      const lamp = lit.light;
      // How lit the floor is just the other side, and its colour.
      const behind = shut <= 0 || lamp.intensity <= DIM ? 0 : lamp.intensity * lampAttenuation(Vector3.Distance(lamp.position, door.spec.point)) * shut;
      glow[4 * i] = lamp.diffuse.r * behind;
      glow[4 * i + 1] = lamp.diffuse.g * behind;
      glow[4 * i + 2] = lamp.diffuse.b * behind;
      glow[4 * i + 3] = behind > DIM ? 1 : 0;
      feet[4 * i + 1] = 0;
      if (behind <= DIM || ghost.isAtRest) return;
      // Standing just the other side, on the lit side, within the door's width.
      ghost.position.subtractToRef(hinges[i >> 1], toGhost);
      const out = -(toGhost.x * normal.x + toGhost.z * normal.z);
      const t = toGhost.x * Math.sin(door.spec.shutAngle) + toGhost.z * Math.cos(door.spec.shutAngle);
      if (out < 0.05 || out > FEET_NEAR || t < -0.1 || t > 1.1) return;
      feet[4 * i] = t;
      feet[4 * i + 1] = 1 - Math.max(0, (out - 0.25) / (FEET_NEAR - 0.25));
    });
  };
  mat.onBindObservable.add(() => {
    const effect = mat.getEffect()!;
    effect.setFloatArray4("glow", glow);
    effect.setFloatArray4("feet", feet);
  });
  return update;
}

/** Every material may be lit by a room's lamp and the light through from next door, two of each for a door, the flashlight, the moon and the bounce. */
const MOST_LIGHTS = 7;
/** Materials made later set their own limit after they're made, so it's raised once they have. */
export function allowEveryLight(scene: Scene) {
  const raise = () => {
    for (const material of scene.materials) {
      const m = material as { maxSimultaneousLights?: number };
      if (m.maxSimultaneousLights !== undefined && m.maxSimultaneousLights < MOST_LIGHTS) m.maxSimultaneousLights = MOST_LIGHTS;
    }
  };
  raise();
  scene.onNewMaterialAddedObservable.add(() => void Promise.resolve().then(raise));
}
