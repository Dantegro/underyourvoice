import { Color3, Constants, DynamicTexture, Effect, Matrix, Mesh, ShaderMaterial, SpotLight, Texture, Vector3, VertexData, type Scene } from "./babylon";
import { UNDER_DOOR, type Door } from "./door";
import type { Caster } from "./cast";
import type { Ghost } from "./ghost";
import { DOOR_HEIGHT, lampAttenuation, type Link, type Room } from "./house";
import type { World } from "./world";

/** Scratch: from a lamp toward something. */
const toward = new Vector3();

/**
 * Walls don't stop a lamp here, so each lights only its own room, and a lit room used to end at its doorway as if cut with a
 * knife: the floor a hand past the threshold was black. Now each room has one more light, the lamp of the room next door that
 * reaches it best, shining through the opening between them and shaped by it, as a lamp shines through a doorway: a lit shape
 * across the floor and up the far wall, soft at its edges since a bulb isn't a point, with a little of what the lit room's
 * floor and walls throw back around it. Only through as much of the opening as the door leaves: a door ajar lays a slit of
 * light across the dark, and a shut one only a line under it (below).
 *
 * Two of them a room (2026-11-29): with one, a hall between two lit rooms took the light of only the one that reached it
 * best, and the other's doorway was cut with a knife again, or the light jumped from one doorway to the other as a lamp
 * stuttered. The second also carries light on: what came through one doorway lands on a floor and walls and goes on, softer
 * and warmer, through the next, so the room beyond isn't black at its threshold while the one before it is dimly lit.
 */
const SLOTS = 2;
/** How much of the light at the next doorway goes on through it, and how far past it that reaches, in metres. */
const ONWARD = 0.85;
const REACH_ONWARD = 2.6;
/** Where light that came through a doorway seems to come from, going on: this far into the room past it, and this high. */
const INTO = 1;
const ONWARD_HEIGHT = 1;
/** Seconds a lamp counts for choosing which light comes through after it goes, so a stuttering lamp doesn't move it from doorway to doorway. */
const HOLDS = 1.5;
/** Light that's come off floors and walls is warmer than the lamp's own: what the halo is, and what goes on. */
const BOUNCED_TINT = "255,214,172";
const ONWARD_TINT = "255,204,156";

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
  /** What it was last drawn for, so it's drawn again only when that changes: the doorway, whose lamp, and whether it came on through the room next door. */
  link: Link | null;
  lamp: Room | null;
  isOnward: boolean;
  share: number;
  from: Vector3;
  /** How bright it is, following what it should be (`FOLLOWS`). */
  level: number;
  /** Straight from a lamp: how much of it reaches each other doorway of the room, as drawn, and where it seems to come from going on. */
  reaches: Map<Link, number>;
  glow: Vector3;
  /** Its last picture had the ghost's shadow in it, so it's drawn again until it hasn't. */
  hasCaster: boolean;
  /** Just given a way in that it wasn't showing, so it comes up over `FOLLOWS` instead of all at once. */
  isRising: boolean;
}

/** A way light could come in: through `link`, from `from`, as bright as `lit` at the threshold. */
interface Way {
  link: Link;
  lamp: Room;
  isOnward: boolean;
  from: Vector3;
  open: number;
  lit: number;
  held: number;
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

  const spills: Spill[] = world.rooms.flatMap((into) => Array.from({ length: SLOTS }, (_, slot) => {
    const light = new SpotLight(`${into.name}-spill${slot ? ` ${slot + 1}` : ""}`, into.light.position.clone(), Vector3.Down(), 1, 0, scene);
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
    return { into, light, texture, link: null, lamp: null, isOnward: false, share: -1, from: new Vector3(), level: 0, reaches: new Map(), glow: new Vector3(), hasCaster: false, isRising: false };
  }));
  const spillsOf = new Map(world.rooms.map((room) => [room, spills.filter((s) => s.into === room)]));
  const linksOf = new Map(world.rooms.map((room) => [room, links.filter((l) => l.rooms.includes(room))]));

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

  /** Level, across the opening and into `room`. */
  const inward = (link: Link, room: Room, out: Vector3) => {
    const [a, b] = link.rooms;
    if (a.maxX <= b.minX + 0.01 || b.maxX <= a.minX + 0.01) out.set(1, 0, 0);
    else out.set(0, 0, 1);
    if ((room.minX + room.maxX) / 2 - link.point.x < 0 && out.x) out.x = -1;
    if ((room.minZ + room.maxZ) / 2 - link.point.z < 0 && out.z) out.z = -1;
    return out;
  };
  const [into2, probe] = [new Vector3(), new Vector3()];

  /** Draws the opening as the lamp sees it, and aims the light so it's well inside its cone. */
  const draw = (spill: Spill, from: Vector3, points: Vector3[], full: Vector3[], open: number) => {
    const { light, texture, isOnward } = spill;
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
    /** Where a point is in the picture, or null behind the lamp. */
    const project = (p: Vector3) => {
      Vector3.TransformCoordinatesToRef(p, view, local);
      if (local.z < 0.01) return null;
      return [(0.5 + (0.5 * scale * local.x) / local.z) * SIZE, (0.5 - (0.5 * scale * local.y) / local.z) * SIZE];
    };
    const path = (shape: Vector3[], grow: number) => {
      ctx.beginPath();
      shape.forEach((p, i) => {
        const [x, y] = project(p) ?? [SIZE / 2, SIZE / 2];
        const [cx, cy] = [SIZE / 2, SIZE / 2];
        if (i === 0) ctx.moveTo(cx + (x - cx) * grow, cy + (y - cy) * grow);
        else ctx.lineTo(cx + (x - cx) * grow, cy + (y - cy) * grow);
      });
      ctx.closePath();
    };
    const distance = Vector3.Distance(from, points[0]);
    // Going on, it's come off a whole lit floor and walls, not a bulb: no hard edge anywhere.
    const soft = isOnward ? SIZE / 14 : Math.max(1.5, ((GLOBE / distance) * SIZE * scale) / 2);
    const halo = HALO * Math.sqrt(open) * (isOnward ? 1.4 : 1);
    ctx.filter = "none";
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, SIZE, SIZE);
    // What the lit room throws back comes through the whole opening every way, so it spreads round the lamp's own shape.
    ctx.filter = `blur(${(SIZE / (isOnward ? 6 : 9)).toFixed(1)}px)`;
    ctx.fillStyle = `rgba(${BOUNCED_TINT},${halo.toFixed(3)})`;
    path(full, 1.5);
    ctx.fill();
    ctx.filter = `blur(${soft.toFixed(1)}px)`;
    ctx.fillStyle = isOnward ? `rgb(${ONWARD_TINT})` : "#fff";
    path(points, 1);
    ctx.fill();
    const caster = castBy(spill);
    spill.hasCaster = caster !== null;
    if (caster) throwShadow(ctx, caster, from, project, soft);
    ctx.filter = "none";
    texture.update();
    if (isOnward) return;
    // How much of it falls at each other doorway of the room, for the light that goes on through it, and where that seems to come from.
    spill.reaches.clear();
    for (const other of linksOf.get(spill.into)!) {
      if (other === spill.link) continue;
      inward(other, spill.into, into2);
      probe.set(other.point.x + into2.x * 0.25, 0.3, other.point.z + into2.z * 0.25);
      const at = project(probe);
      let reach = 0;
      if (at && at[0] >= 0 && at[0] <= SIZE && at[1] >= 0 && at[1] <= SIZE) {
        path(points, 1);
        if (ctx.isPointInPath(at[0], at[1])) reach = 1;
        else {
          path(full, 1.5);
          reach = halo * (ctx.isPointInPath(at[0], at[1]) ? 0.7 : 0.2);
        }
      }
      spill.reaches.set(other, reach);
    }
    inward(spill.link!, spill.into, into2);
    const depth = into2.x ? spill.into.maxX - spill.into.minX : spill.into.maxZ - spill.into.minZ;
    const push = Math.min(INTO, depth * 0.45);
    spill.glow.set(spill.link!.point.x + into2.x * push, ONWARD_HEIGHT, spill.link!.point.z + into2.z * push);
  };

  /** The ghost, walking in front of the lamp whose light this is, straight through. */
  const castBy = (spill: Spill) => {
    const caster = ghost.cast.caster;
    return caster && !spill.isOnward && spill.lamp === caster.lamp && caster.strength > 0 ? caster : null;
  };
  ghost.cast.patches = (into) =>
    spillsOf.get(into)!.filter((s) => !s.isOnward && s.link && s.lamp && s.level > DIM).map((s) => ({ link: s.link!, lamp: s.lamp!, level: s.level }));

  const under = buildUnderDoors(scene, world, ghost);

  /** How bright each way in has lately been, so that choosing between them doesn't follow a stuttering lamp. */
  const held = new Map<string, number>();
  const linkIndex = new Map(links.map((l, i) => [l, i]));
  const ways: Way[] = [];
  const waiting: Way[] = [];
  const taken = new Set<Spill>();
  const isShowing = (s: Spill, way: Way) => s.link === way.link && s.lamp === way.lamp && s.isOnward === way.isOnward;

  /** Fading out in what it last showed: quickly if something else is waiting for it. */
  const fade = (spill: Spill, rate: number) => {
    spill.level -= spill.level * rate;
    if (spill.level < DIM) spill.level = 0;
    if (spill.light.intensity !== spill.level) spill.light.intensity = spill.level;
  };

  const show = (spill: Spill, way: Way, follow: number) => {
    const { light } = spill;
    const { link, lamp, from, open } = way;
    if (!isShowing(spill, way)) spill.isRising = true;
    if (!isShowing(spill, way) || Math.abs(open - spill.share) > 0.004 || !spill.from.equalsWithEpsilon(from, 0.003) || spill.hasCaster || (!way.isOnward && ghost.cast.caster?.lamp === lamp)) {
      spill.link = link;
      spill.lamp = lamp;
      spill.isOnward = way.isOnward;
      spill.share = open;
      spill.from.copyFrom(from);
      draw(spill, from, opening(link, open), opening(link, 1, whole), open);
    }
    // As bright at the threshold as the light is there, and from there in a straight line to nothing.
    const atDoor = Vector3.Distance(from, link.point);
    light.range = atDoor + (way.isOnward ? REACH_ONWARD : REACH);
    const target = way.lit / (1 - atDoor / light.range);
    // A lamp that comes on or goes off is quick already; this only takes the edge off a door's last few degrees. Light
    // newly through a doorway comes up as quickly: it used to be all there in a frame, where a door had just shut on
    // another and this was waiting for its place (2026-12-08).
    spill.level += (target - spill.level) * (target < spill.level || spill.isRising ? follow : 1);
    if (spill.level >= target * 0.98) spill.isRising = false;
    light.intensity = spill.level;
    light.diffuse.copyFrom(lamp.light.diffuse);
  };

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    const follow = 1 - Math.exp(-dt / FOLLOWS);
    const forget = Math.exp(-dt / HOLDS);
    // All of them, those not looked at this frame too, or one that comes back would come back as bright as it was long ago.
    for (const [key, was] of held) {
      if (was * forget <= DIM) held.delete(key);
      else held.set(key, was * forget);
    }
    const consider = (into: Room, link: Link, lamp: Room, isOnward: boolean, from: Vector3, open: number, lit: number) => {
      const key = `${into.name}|${linkIndex.get(link)}|${lamp.name}|${isOnward ? 2 : 1}`;
      // Shut, it's let go of at once, and what it last showed, the slit of the last few degrees, fades as the line under
      // the door comes up. Held as a lamp is, its place went dark for a second and a half and then whatever was waiting
      // for it came on there (2026-12-08).
      if (open <= 0) return void held.delete(key);
      const score = lit * open;
      const kept = Math.max(score, held.get(key) ?? 0);
      if (kept <= DIM) return void held.delete(key);
      held.set(key, kept);
      ways.push({ link, lamp, isOnward, from, open, lit, held: kept });
    };
    for (const [into, mine] of spillsOf) {
      ways.length = 0;
      for (const link of linksOf.get(into)!) {
        const next = link.rooms[0] === into ? link.rooms[1] : link.rooms[0];
        const open = share(link);
        // Its lamp, straight through.
        const { light: lamp } = next;
        consider(into, link, next, false, lamp.position, open, BOUNCED * lamp.intensity * lampAttenuation(Vector3.Distance(lamp.position, link.point)) * next.gives(link.point.subtractToRef(lamp.position, toward).addInPlaceFromFloats(0, 1, 0)));
        // What came into it through another doorway, going on through this one. Light from here coming back isn't worth a light.
        for (const s of spillsOf.get(next)!) {
          if (s.isOnward || !s.link || !s.lamp || s.link === link || s.lamp === into || s.level <= DIM) continue;
          const there = s.level * Math.max(0, 1 - Vector3.Distance(s.from, link.point) / s.light.range) * (s.reaches.get(link) ?? 0);
          consider(into, link, s.lamp, true, s.glow, open, ONWARD * there);
        }
      }
      ways.sort((a, b) => b.held - a.held);
      if (ways.length > SLOTS) ways.length = SLOTS;
      // What's already showing one of them goes on showing it; the rest go to what's free once it's dark.
      taken.clear();
      waiting.length = 0;
      for (const way of ways) {
        const s = mine.find((s) => !taken.has(s) && isShowing(s, way));
        if (s) {
          taken.add(s);
          show(s, way, follow);
        } else waiting.push(way);
      }
      for (const s of mine) {
        if (taken.has(s)) continue;
        if (waiting.length && s.level === 0) show(s, waiting.shift()!, follow);
        else fade(s, waiting.length ? Math.min(1, follow * 3) : follow);
      }
    }
    under(follow);
  });
}

/** Its parts, as seen from the lamp: height of the middle, how far to its right, half as wide, half as tall. */
const BODY: [number, number, number, number][] = [
  [1.72, 0, 0.1, 0.12],
  [1.55, 0, 0.06, 0.07],
  [1.44, 0.02, 0.21, 0.07],
  [1.12, 0, 0.18, 0.3],
  [1.08, -0.25, 0.045, 0.36],
  [1.1, 0.26, 0.045, 0.36],
  [0.72, 0, 0.19, 0.3],
  [0.25, -0.08, 0.06, 0.26],
  [0.25, 0.08, 0.06, 0.26],
];
/** Only something dark going past the lamp: one blur, about as big as somebody. */
const BLOB: [number, number, number, number][] = [[1.05, 0, 0.32, 0.75]];
/** How dark its shadow is, as somebody and as only something going past. */
const SHAPE_DARK = 0.92;
const BLOB_DARK = 0.5;

/** The ghost in the light's way, drawn into its picture of the opening as the lamp would throw it. */
function throwShadow(ctx: CanvasRenderingContext2D, caster: Caster, from: Vector3, project: (p: Vector3) => number[] | null, soft: number) {
  const right = new Vector3(caster.at.z - from.z, 0, from.x - caster.at.x).normalize();
  const up = Vector3.Up();
  const c = new Vector3();
  const edge = new Vector3();
  ctx.fillStyle = "#000";
  ctx.globalAlpha = caster.strength * (caster.isShape ? SHAPE_DARK : BLOB_DARK);
  ctx.filter = `blur(${Math.max(2, soft * (caster.isShape ? 1 : 4)).toFixed(1)}px)`;
  for (const [height, aside, halfWide, halfTall] of caster.isShape ? BODY : BLOB) {
    c.copyFrom(caster.at).addInPlace(right.scale(aside)).addInPlaceFromFloats(0, height, 0);
    const middle = project(c);
    if (!middle) continue;
    const across = project(edge.copyFrom(c).addInPlace(right.scale(halfWide)));
    const tall = project(edge.copyFrom(c).addInPlace(up.scale(halfTall)));
    if (!across || !tall) continue;
    const rx = Math.hypot(across[0] - middle[0], across[1] - middle[1]);
    const ry = Math.hypot(tall[0] - middle[0], tall[1] - middle[1]);
    const turn = Math.atan2(tall[1] - middle[1], tall[0] - middle[0]) + Math.PI / 2;
    ctx.beginPath();
    ctx.ellipse(middle[0], middle[1], Math.max(0.5, rx), Math.max(0.5, ry), turn, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * A shut door lets light under it, from whichever side is lit: a thin bright line, and a little on the floor in front. What
 * stands just the other side of it breaks the line, as feet do. That's the ghost, which has a real place even when it isn't
 * seen, so a shadow can pass along under a door with nobody to cast it.
 */
/** How far the glow reaches across the floor in front, and how bright the line and glow are for how lit the floor behind is. */
const GLOW_DEPTH = 0.4;
// Both were the lamp's own colour, and the line as bright as a lamp: under a door it burned a white bar into the dark
// (2026-11-28). What's seen through the gap is the lit floor behind it, so it's as warm and as dim as that floor looks:
// `FLOOR` is about what a lit wooden floor gives back. The glow in front is what of that gets through 12 mm, less again.
const LINE = 1;
const GLOW = 0.16;
const FLOOR = [0.5, 0.34, 0.2];
/** Feet: how far from the door they block it, and how far apart and wide they are, along a 1 m door. */
const FEET_NEAR = 0.75;
const FEET_APART = 0.15;
const FOOT = 0.06;
/**
 * Shut enough for the line, as a share of all the way open: it comes in over the last of the swing, as the slit of light
 * through the gap narrows to it, and not all at once as the latch goes.
 */
const SHUT = 0.08;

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
  /**
   * How shut each door is as far as its line goes, following it as the spill through the doorway does: the last few degrees
   * go by in a frame or two. Only that: a stuttering lamp shows under the door as quickly as it does anywhere.
   */
  const shuts = doors.map(() => 0);
  const update = (follow: number) => {
    doors.forEach((door, d) => {
      const closed = 1 - Math.min(1, door.gap / SHUT);
      shuts[d] += (closed * closed * (3 - 2 * closed) - shuts[d]) * follow;
      if (shuts[d] < 0.002) shuts[d] = 0;
    });
    sides.forEach(({ door, lit, normal }, i) => {
      const shut = shuts[i >> 1];
      const lamp = lit.light;
      // How lit the floor is just the other side, and its colour.
      const behind = shut <= 0 || lamp.intensity <= DIM ? 0 : lamp.intensity * lampAttenuation(Vector3.Distance(lamp.position, door.spec.point)) * lit.gives(door.spec.point.subtractToRef(lamp.position, toward)) * shut;
      glow[4 * i] = lamp.diffuse.r * FLOOR[0] * behind;
      glow[4 * i + 1] = lamp.diffuse.g * FLOOR[1] * behind;
      glow[4 * i + 2] = lamp.diffuse.b * FLOOR[2] * behind;
      glow[4 * i + 3] = behind > 0 ? 1 : 0;
      feet[4 * i + 1] = 0;
      const stands = behind <= DIM ? null : ghost.feet();
      if (!stands) return;
      // Standing just the other side, on the lit side, within the door's width.
      stands.subtractToRef(hinges[i >> 1], toGhost);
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

/**
 * Every material may be lit by a room's lamp and the two lights through from next door, twice that for a door, the flashlight,
 * the moon and the ambient: nine. And another officer's flashlight, when there is one (`officer.ts`).
 */
export const MOST_LIGHTS = 10;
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
