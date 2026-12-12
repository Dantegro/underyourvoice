import { Constants, Effect, MaterialPluginBase, PointLight, RawTexture3D, Ray, Texture, Vector3, type AbstractMesh, type MaterialDefines, type Scene, type StandardMaterial, type UniformBuffer } from "./babylon";
import { landingOn, PLAIN_SURFACE, surfaceColor, type Landing } from "./bounce";
import { BARRIER, HEIGHT, lampAttenuation, type Room } from "./house";
import { addLightFields } from "./lightFields";

/**
 * A lamp's light after it has landed: off the floor, walls, ceiling and what's in the room, onto everything else in it, in
 * their colours, and less where it can't get (under a table, behind a wardrobe, in a corner). Worked out once the house is
 * built, for each lamp at full and white, into a grid of points through its room (`CELL` apart). Each point keeps what
 * comes to it from six ways: what a surface there facing each way would get. A surface then takes its share by the way it
 * faces, between the points round it, times what its lamp is giving out just now, so it warms, flickers and goes out with
 * the lamp. It took the place of `LAMP_FILL` in `house.ts`, the lamp's light spread evenly round it, the same in every
 * direction and through furniture.
 *
 * What's in the way is the room's solids, and the room's own floor, walls and ceiling. Doors, curtains and what's carried
 * about are where they were when it was worked out. Light from next door isn't in it: that's `spill.ts`.
 */
const CELL = 0.45;
/** Lines out from each point, and how many times the light goes round again after the first time it lands. */
const RAYS = 48;
const AGAIN = 2;
/** What a surface is taken to be, for how much light it gets and its colour, is the same within this many metres. */
const PATCH = 0.35;
/** And its colour within this many: finding it is most of the work. */
const COLOUR = 0.7;
/** How much of it, against what it works out to. */
const STRENGTH = 1;

const FIELDS = ["vProbesAt", "vProbesCell", "vProbesCount"];
interface Region {
  /** The room's low corner, and where its points start in the picture, in depth. */
  at: [number, number, number, number];
  cell: [number, number, number];
  count: [number, number, number];
}
const regions = new Map<PointLight, Region>();

/** The fields are in the light blocks and the shader reads them. Without it, `LAMPBOUNCE` would only switch off `LAMP_FILL`. */
let isWorked = false;
const isLaid = addLightFields(PointLight, "POINTLIGHT", FIELDS, (light, ubo, index) => {
  const region = regions.get(light);
  if (!region) return;
  ubo.updateFloat4("vProbesAt", ...region.at, index);
  ubo.updateFloat4("vProbesCell", ...region.cell, 1, index);
  ubo.updateFloat4("vProbesCount", ...region.count, 0, index);
});
{
  const { IncludesShadersStore: includes } = Effect;
  const fragment = includes.lightFragment;
  const end = fragment.trimEnd().lastIndexOf("#endif");
  isWorked = isLaid && end > 0;
  if (isWorked) {
    includes.lightFragment =
      fragment.slice(0, end) +
      "#if defined(POINTLIGHT{X}) && defined(LAMPBOUNCE) && !defined(SHADOWONLY)\n" +
      "if(light{X}.vProbesCell.w>0.)diffuseBase+=light{X}.vLightDiffuse.rgb*lampProbes(light{X}.vProbesAt,light{X}.vProbesCell,light{X}.vProbesCount,vPositionW,normalW);\n" +
      "#endif\n" +
      fragment.slice(end);
  } else console.warn("Babylon's shader has changed, so lamps' light doesn't go round their rooms");
}

/** The six ways, in the order they're kept: +x, -x, +y, -y, +z, -z. */
const WAYS = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, -1, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)];
/** Evenly round a sphere. */
const LINES = Array.from({ length: RAYS }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / RAYS;
  const r = Math.sqrt(1 - y * y);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
});
/** How much each line counts toward each way. */
const SHARES = LINES.map((d) => WAYS.map((w) => Math.max(0, Vector3.Dot(d, w))));

class LampProbes extends MaterialPluginBase {
  constructor(
    material: StandardMaterial,
    private readonly probes: Texture,
  ) {
    super(material, "LampProbes", 210, { LAMPBOUNCE: false });
    this._enable(true);
  }

  override getClassName() {
    return "LampProbes";
  }

  override prepareDefines(defines: MaterialDefines) {
    defines.LAMPBOUNCE = true;
  }

  override getSamplers(samplers: string[]) {
    samplers.push("lampProbeMap");
  }

  override bindForSubMesh(ubo: UniformBuffer) {
    ubo.setTexture("lampProbeMap", this.probes);
  }

  override getCustomCode(shaderType: string) {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef LAMPBOUNCE
        uniform highp sampler3D lampProbeMap;
        // Six slabs side by side, one for each way, and each room's points at its own depth.
        vec3 lampProbes(vec4 at, vec4 cell, vec4 count, vec3 p, vec3 n) {
          vec3 lo = at.xyz;
          vec3 hi = at.xyz + cell.xyz * count.xyz;
          if (any(lessThan(p, lo - 0.12)) || any(greaterThan(p, hi + 0.12))) return vec3(0.0);
          // At the room's edge, only what faces into it: a door is lit by the rooms on both sides.
          bool atEdge = p.x < lo.x + 0.06 || p.x > hi.x - 0.06 || p.z < lo.z + 0.06 || p.z > hi.z - 0.06;
          if (atEdge && dot(n, (lo + hi) * 0.5 - p) <= 0.0) return vec3(0.0);
          vec3 size = vec3(textureSize(lampProbeMap, 0));
          float slab = size.x / 6.0;
          vec3 q = clamp((p - lo) / cell.xyz - 0.5, vec3(0.0), count.xyz - 1.0) + 0.5;
          q.z += at.w;
          vec3 n2 = n * n;
          vec3 got = n2.x * texture(lampProbeMap, (q + vec3(n.x > 0.0 ? 0.0 : slab, 0.0, 0.0)) / size).rgb;
          got += n2.y * texture(lampProbeMap, (q + vec3(n.y > 0.0 ? 2.0 * slab : 3.0 * slab, 0.0, 0.0)) / size).rgb;
          got += n2.z * texture(lampProbeMap, (q + vec3(n.z > 0.0 ? 4.0 * slab : 5.0 * slab, 0.0, 0.0)) / size).rgb;
          return got;
        }
        #endif`,
    };
  }
}

interface Grid {
  room: Room;
  lo: Vector3;
  cell: Vector3;
  n: [number, number, number];
  /** Six colours for each point, in x, then y, then z order. */
  ways: Float32Array;
  /** Works it out again with each surface's colour as it is now: the pictures are painted after the light is. */
  recolour: () => void;
}

/** Once the pictures are painted: every room again in their colours, into the same map. */
let recolourAll: (() => void) | null = null;

/** Works out every lamp's light going round its room, and has every material take it. */
export function bakeLampBounce(scene: Scene, rooms: Room[]) {
  if (!isWorked) return;
  const solids = scene.meshes.filter((m) => m.checkCollisions && m.name !== BARRIER && m.isEnabled());
  const grids = rooms.map((room) => bakeRoom(room, solids));
  const across = Math.max(...grids.map((g) => g.n[0]));
  const up = Math.max(...grids.map((g) => g.n[1]));
  const deep = grids.reduce((sum, g) => sum + g.n[2], 0);
  const [w, h, d] = [across * 6, up, deep];
  const data = new Uint16Array(w * h * d * 4);
  const fill = () => {
    let z0 = 0;
    for (const grid of grids) {
      const [nx, ny, nz] = grid.n;
      for (let k = 0; k < nz; k++)
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++) {
            const from = ((k * ny + j) * nx + i) * 18;
            for (let way = 0; way < 6; way++) {
              const to = (((z0 + k) * h + j) * w + way * across + i) * 4;
              for (let c = 0; c < 3; c++) data[to + c] = toHalf(grid.ways[from + way * 3 + c] * STRENGTH);
              data[to + 3] = toHalf(1);
            }
          }
      regions.set(grid.room.light, { at: [grid.lo.x, grid.lo.y, grid.lo.z, z0], cell: [grid.cell.x, grid.cell.y, grid.cell.z], count: grid.n });
      z0 += nz;
    }
  };
  fill();
  const map = new RawTexture3D(data, w, h, d, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Texture.BILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_HALF_FLOAT);
  map.name = "lamp probes";
  map.wrapU = map.wrapV = map.wrapR = Texture.CLAMP_ADDRESSMODE;
  const give = (m: unknown) => {
    const material = m as StandardMaterial;
    if (material.getClassName?.() === "StandardMaterial" && !material.pluginManager?.getPlugin("LampProbes")) new LampProbes(material, map);
  };
  scene.materials.forEach(give);
  scene.onNewMaterialAddedObservable.add(give);
  recolourAll = () => {
    for (const grid of grids) grid.recolour();
    fill();
    map.update(data);
  };
}

/**
 * The light round each room again, now that what's painted on its walls and floors has a colour: worked out before, every
 * papered or textured surface was taken for plain, and no wallpaper's colour got into its room. Only the colours change:
 * what each line meets is kept from the first time.
 */
export function recolourLampBounce() {
  recolourAll?.();
  recolourAll = null;
}

function bakeRoom(room: Room, all: AbstractMesh[]): Grid {
  const lo = new Vector3(room.minX, 0, room.minZ);
  const hi = new Vector3(room.maxX, HEIGHT, room.maxZ);
  const n: [number, number, number] = [0, 1, 2].map((a) => Math.max(2, Math.round((hi.asArray()[a] - lo.asArray()[a]) / CELL))) as [number, number, number];
  const cell = new Vector3((hi.x - lo.x) / n[0], (hi.y - lo.y) / n[1], (hi.z - lo.z) / n[2]);
  const lamp = room.light.position.clone();

  // What's in the way, as boxes.
  const near = all.filter((m) => {
    const b = m.getBoundingInfo().boundingBox;
    return b.maximumWorld.x > lo.x - 0.3 && b.minimumWorld.x < hi.x + 0.3 && b.maximumWorld.z > lo.z - 0.3 && b.minimumWorld.z < hi.z + 0.3;
  });
  const boxes = new Float64Array(near.length * 6);
  near.forEach((m, i) => {
    const { minimumWorld: a, maximumWorld: b } = m.getBoundingInfo().boundingBox;
    boxes.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
  });
  const shown = room.light.includedOnlyMeshes.filter((m) => m.isVisible && m.isEnabled() && m.visibility > 0 && !!m.material && !m.material.needAlphaBlending());

  /** How far along a line the first thing is, and which way the side it meets faces (`WAYS`), or none. */
  let way = -1;
  const trace = (o: Vector3, dir: Vector3, most: number) => {
    const { x: ox, y: oy, z: oz } = o;
    const ix = 1 / (dir.x || 1e-9);
    const iy = 1 / (dir.y || 1e-9);
    const iz = 1 / (dir.z || 1e-9);
    let best = most;
    way = -1;
    for (let b = 0; b < boxes.length; b += 6) {
      const x0 = boxes[b], y0 = boxes[b + 1], z0 = boxes[b + 2], x1 = boxes[b + 3], y1 = boxes[b + 4], z1 = boxes[b + 5];
      // Starting inside it: it's what the point is in, not in the way.
      if (ox > x0 && ox < x1 && oy > y0 && oy < y1 && oz > z0 && oz < z1) continue;
      const tx = ix > 0 ? (x0 - ox) * ix : (x1 - ox) * ix;
      const ty = iy > 0 ? (y0 - oy) * iy : (y1 - oy) * iy;
      const tz = iz > 0 ? (z0 - oz) * iz : (z1 - oz) * iz;
      const ux = ix > 0 ? (x1 - ox) * ix : (x0 - ox) * ix;
      const uy = iy > 0 ? (y1 - oy) * iy : (y0 - oy) * iy;
      const uz = iz > 0 ? (z1 - oz) * iz : (z0 - oz) * iz;
      const enters = Math.max(tx, ty, tz);
      if (enters < 0 || enters >= best || enters > Math.min(ux, uy, uz)) continue;
      best = enters;
      // Met on the side facing back along the line.
      way = enters === tx ? (ix > 0 ? 1 : 0) : enters === ty ? (iy > 0 ? 3 : 2) : iz > 0 ? 5 : 4;
    }
    // The room's own floor, walls and ceiling, if nothing's nearer.
    const wx = (ix > 0 ? hi.x - ox : lo.x - ox) * ix;
    const wy = (iy > 0 ? hi.y - oy : lo.y - oy) * iy;
    const wz = (iz > 0 ? hi.z - oz : lo.z - oz) * iz;
    const wall = Math.min(wx, wy, wz);
    if (wall > 0 && wall < best) {
      best = wall;
      way = wall === wx ? (ix > 0 ? 1 : 0) : wall === wy ? (iy > 0 ? 3 : 2) : iz > 0 ? 5 : 4;
    }
    return best;
  };

  // What each patch of surface sends out: its colour, times what it gets.
  const patches = new Map<number, number>();
  const colours = new Map<number, { colour: [number, number, number]; hit: Landing | null }>();
  /** Which of `colours` each patch is, to colour it again. */
  const colourOf: { colour: [number, number, number] }[] = [];
  const at: number[] = [];
  const albedo: number[] = [];
  const direct: number[] = [];
  const facing: number[] = [];
  const out: number[] = [];
  const probe = new Ray(Vector3.Zero(), Vector3.Zero(), 1);
  const point = new Vector3();
  const toLamp = new Vector3();
  const patchOf = (p: Vector3, side: number) => {
    const key = ((Math.floor(p.x / PATCH) + 4000) * 8000 + Math.floor(p.y / PATCH) + 4000) * 8000 * 6 + (Math.floor(p.z / PATCH) + 4000) * 6 + side;
    const known = patches.get(key);
    if (known !== undefined) return known;
    const index = facing.length;
    patches.set(key, index);
    const normal = WAYS[side];
    at.push(p.x, p.y, p.z);
    facing.push(side);
    // Its colour is that of what's shown there, not the plain box.
    probe.origin.copyFrom(p).addInPlace(normal.scale(0.3));
    probe.direction.copyFrom(normal).negateInPlace();
    const colourKey = ((Math.floor(p.x / COLOUR) + 4000) * 8000 + Math.floor(p.y / COLOUR) + 4000) * 8000 * 6 + (Math.floor(p.z / COLOUR) + 4000) * 6 + side;
    let seen = colours.get(colourKey);
    if (!seen) {
      const hit = landingOn(probe, 0, 0.6, shown, () => true);
      seen = { colour: hit ? surfaceColor(hit) : [PLAIN_SURFACE[0], PLAIN_SURFACE[1], PLAIN_SURFACE[2]], hit };
      colours.set(colourKey, seen);
    }
    colourOf.push(seen);
    albedo.push(...seen.colour);
    // From the lamp, if nothing's in the way.
    lamp.subtractToRef(p, toLamp);
    const far = toLamp.length();
    toLamp.scaleInPlace(1 / far);
    const facingLamp = Vector3.Dot(normal, toLamp);
    let got = 0;
    if (facingLamp > 0) {
      point.copyFrom(p).addInPlace(normal.scale(0.02));
      if (trace(point, toLamp, far - 0.15) >= far - 0.15) got = lampAttenuation(far) * facingLamp * room.gives(toLamp.negate());
    }
    direct.push(got);
    out.push(albedo[index * 3] * got, albedo[index * 3 + 1] * got, albedo[index * 3 + 2] * got);
    return index;
  };

  // From each point, what each line meets.
  const [nx, ny, nz] = n;
  const count = nx * ny * nz;
  const met = new Int32Array(count * RAYS).fill(-1);
  const inside = new Uint8Array(count);
  const p = new Vector3();
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const index = (k * ny + j) * nx + i;
        p.set(lo.x + (i + 0.5) * cell.x, lo.y + (j + 0.5) * cell.y, lo.z + (k + 0.5) * cell.z);
        for (let b = 0; b < boxes.length; b += 6)
          if (p.x > boxes[b] && p.x < boxes[b + 3] && p.y > boxes[b + 1] && p.y < boxes[b + 4] && p.z > boxes[b + 2] && p.z < boxes[b + 5]) inside[index] = 1;
        if (inside[index]) continue;
        for (let r = 0; r < RAYS; r++) {
          const t = trace(p, LINES[r], 30);
          if (way < 0) continue;
          point.copyFrom(LINES[r]).scaleInPlace(t).addInPlace(p);
          met[index * RAYS + r] = patchOf(point, way);
        }
      }

  const ways = new Float32Array(count * 18);
  const gather = () => {
    ways.fill(0);
    for (let index = 0; index < count; index++) {
      if (inside[index]) continue;
      for (let r = 0; r < RAYS; r++) {
        const patch = met[index * RAYS + r];
        if (patch < 0) continue;
        const shares = SHARES[r];
        for (let w = 0; w < 6; w++) {
          if (!shares[w]) continue;
          for (let c = 0; c < 3; c++) ways[index * 18 + w * 3 + c] += (4 / RAYS) * shares[w] * out[patch * 3 + c];
        }
      }
    }
    // Points inside furniture take what's round them, or they'd darken what's near.
    for (let pass = 0; pass < 3; pass++)
      for (let index = 0; index < count; index++) {
        if (!inside[index]) continue;
        const i = index % nx;
        const j = Math.floor(index / nx) % ny;
        const k = Math.floor(index / (nx * ny));
        let found = 0;
        const sum = new Float32Array(18);
        for (const [di, dj, dk] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          const [a, b, c] = [i + di, j + dj, k + dk];
          if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
          const other = (c * ny + b) * nx + a;
          if (inside[other] === 1) continue;
          found++;
          for (let v = 0; v < 18; v++) sum[v] += ways[other * 18 + v];
        }
        if (!found) continue;
        for (let v = 0; v < 18; v++) ways[index * 18 + v] = sum[v] / found;
        inside[index] = 2;
      }
    for (let index = 0; index < count; index++) if (inside[index] === 2) inside[index] = 1;
  };
  const solve = () => {
    gather();
    // Round again: what each patch gets back from the room adds to what it sends.
    for (let again = 0; again < AGAIN; again++) {
      for (let patch = 0; patch < facing.length; patch++) {
        const normal = WAYS[facing[patch]];
        p.set(at[patch * 3], at[patch * 3 + 1], at[patch * 3 + 2]).addInPlace(normal.scale(0.1));
        const got = sample({ lo, cell, n, ways }, p, normal);
        for (let c = 0; c < 3; c++) out[patch * 3 + c] = albedo[patch * 3 + c] * (direct[patch] + got[c]);
      }
      gather();
    }
  };
  solve();
  const total = () => ways.reduce((sum, v) => sum + v, 0);
  const recolour = () => {
    const was = total();
    for (const known of colours.values()) if (known.hit) known.colour = surfaceColor(known.hit);
    for (let patch = 0; patch < facing.length; patch++)
      for (let c = 0; c < 3; c++) {
        albedo[patch * 3 + c] = colourOf[patch].colour[c];
        out[patch * 3 + c] = albedo[patch * 3 + c] * direct[patch];
      }
    solve();
    // The pictures give the light its colour, not less of it: how bright each room is was set with every surface taken for
    // plain, and the darker papers took a quarter off it, the living room down to black.
    const now = total();
    if (now > 0 && was > 0) for (let i = 0; i < ways.length; i++) ways[i] *= was / now;
  };
  return { room, lo, cell, n, ways, recolour };
}

/** What a surface at `p` facing `normal` gets, between the points round it, as the shader has it. */
function sample({ lo, cell, n, ways }: Pick<Grid, "lo" | "cell" | "n" | "ways">, p: Vector3, normal: Vector3) {
  const q = [0, 1, 2].map((a) => Math.min(n[a] - 1, Math.max(0, (p.asArray()[a] - lo.asArray()[a]) / cell.asArray()[a] - 0.5)));
  const base = q.map(Math.floor);
  const f = q.map((v, a) => v - base[a]);
  const got = [0, 0, 0];
  const w2 = [normal.x * normal.x, normal.y * normal.y, normal.z * normal.z];
  const sides = [normal.x > 0 ? 0 : 1, normal.y > 0 ? 2 : 3, normal.z > 0 ? 4 : 5];
  for (let corner = 0; corner < 8; corner++) {
    const c = [corner & 1, (corner >> 1) & 1, (corner >> 2) & 1];
    const at = c.map((d, a) => Math.min(n[a] - 1, base[a] + d));
    const weight = c.reduce((m, d, a) => m * (d ? f[a] : 1 - f[a]), 1);
    if (!weight) continue;
    const index = ((at[2] * n[1] + at[1]) * n[0] + at[0]) * 18;
    for (let a = 0; a < 3; a++) for (let ch = 0; ch < 3; ch++) got[ch] += weight * w2[a] * ways[index + sides[a] * 3 + ch];
  }
  return got;
}

/** A float as a half float's bits. */
function toHalf(value: number) {
  const f = new Float32Array([value]);
  const bits = new Uint32Array(f.buffer)[0];
  const sign = (bits >> 16) & 0x8000;
  const exponent = ((bits >> 23) & 0xff) - 127 + 15;
  if (exponent <= 0) return sign;
  if (exponent >= 31) return sign | 0x7bff;
  return sign | (exponent << 10) | ((bits >> 13) & 0x3ff);
}
