import { Mesh, Vector3, VertexBuffer, VertexData, type Scene } from "./babylon";
import { lumps, type Field } from "./sculpt";

/** A point, and whatever goes with it, as plain numbers. */
export type Along = number[];

const share = (n: number) => Math.max(0, Math.min(1, n));

/** A curve through all of them, in this many steps from each to the next. */
export function smooth(points: Along[], steps: number): Along[] {
  const last = points.length - 1;
  return Array.from({ length: last * steps + 1 }, (_, i) => {
    const n = Math.min(last - 1, Math.floor(i / steps));
    const t = i / steps - n;
    const [a, b, c, d] = [Math.max(0, n - 1), n, n + 1, Math.min(last, n + 2)].map((k) => points[k]);
    return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
  });
}

/** A limb through these points, so thick at each, and quick enough to be asked about a million times. */
export function bone(points: Along[]): Field {
  const parts = points.slice(1).map(([x, y, z, r], i) => {
    const [ax, ay, az, from] = points[i];
    const [dx, dy, dz] = [x - ax, y - ay, z - az];
    return { ax, ay, az, dx, dy, dz, from, wider: r - from, over: 1 / (dx * dx + dy * dy + dz * dz) };
  });
  return (p) => {
    let nearest = Infinity;
    for (let i = 0; i < parts.length; i++) {
      const { ax, ay, az, dx, dy, dz, from, wider, over } = parts[i];
      const [x, y, z] = [p.x - ax, p.y - ay, p.z - az];
      const t = Math.max(0, Math.min(1, (x * dx + y * dy + z * dz) * over));
      const [ox, oy, oz] = [x - dx * t, y - dy * t, z - dz * t];
      nearest = Math.min(nearest, Math.sqrt(ox * ox + oy * oy + oz * oz) - from - wider * t);
    }
    return nearest;
  };
}

interface Data {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

/** Everything here has the same four things at each point, so that any of it can be merged. */
function made(scene: Scene, name: string, data: Data) {
  const { positions, normals, indices } = data;
  // Turned the way their normals say.
  const faces: number[] = [];
  VertexData.ComputeNormals(positions, indices, faces);
  if (normals.reduce((sum, n, i) => sum + n * faces[i], 0) < 0) indices.reverse();
  const mesh = new Mesh(name, scene);
  Object.assign(new VertexData(), data).applyToMesh(mesh, true);
  return mesh;
}

const empty = (): Data => ({ positions: [], normals: [], uvs: [], colors: [], indices: [] });

/** Rows of points next to each other, joined up. */
function weave(rows: number, across: number) {
  const indices: number[] = [];
  for (let r = 0; r + 1 < rows; r++) {
    for (let i = 0; i + 1 < across; i++) {
      const a = r * across + i;
      indices.push(a, a + 1, a + across, a + 1, a + across + 1, a + across);
    }
  }
  return indices;
}

export interface Sweep {
  around?: number;
  /** How often its texture repeats, in a metre. All of it just once if it's left out. */
  density?: number;
  /** In how many steps its end is rounded off. */
  round?: number;
  /** A share more or less at each place: 0..1 along, and an angle around. */
  swell?: (along: number, around: number) => number;
  tint?: (along: number, around: number) => number;
}

/** A tube, round or flattened: each ring is a point, and how wide and deep it is there. `reference` is where angles are measured from, and never along it. */
export function sweep(scene: Scene, name: string, rings: Along[], reference: Vector3, { around = 16, density, round = 0, swell = () => 0, tint = () => 1 }: Sweep = {}) {
  const all = [...rings];
  const point = ([x, y, z]: Along) => new Vector3(x, y, z);
  const [, , , wide, deep] = rings[rings.length - 1];
  const end = point(rings[rings.length - 1]);
  const on = end.subtract(point(rings[rings.length - 2])).normalize();
  for (let k = 1; k <= round; k++) {
    const a = ((k / round) * Math.PI) / 2;
    const p = end.add(on.scale(Math.min(wide, deep) * Math.sin(a)));
    all.push([p.x, p.y, p.z, Math.max(0.00005, wide * Math.cos(a)), Math.max(0.00005, deep * Math.cos(a))]);
  }
  const at = all.map(point);
  const lengths = at.map(() => 0);
  for (let i = 1; i < at.length; i++) lengths[i] = lengths[i - 1] + Vector3.Distance(at[i], at[i - 1]);
  const total = lengths[at.length - 1];
  const times = density ? Math.max(1, Math.round(2 * Math.PI * wide * density)) : 1;
  const data = { ...empty(), indices: weave(at.length, around + 1) };
  for (const [i, [, , , wide, deep]] of all.entries()) {
    const on = at[Math.min(at.length - 1, i + 1)].subtract(at[Math.max(0, i - 1)]).normalize();
    const side = reference.subtract(on.scale(Vector3.Dot(reference, on))).normalize();
    const other = Vector3.Cross(on, side);
    const along = lengths[i] / total;
    for (let k = 0; k <= around; k++) {
      const angle = (k / around) * Math.PI * 2;
      const by = 1 + swell(along, angle);
      const p = at[i].add(side.scale(Math.cos(angle) * wide * by)).add(other.scale(Math.sin(angle) * deep * by));
      data.positions.push(p.x, p.y, p.z);
      data.uvs.push((times * k) / around, density ? lengths[i] * density : along);
      const shade = tint(along, angle);
      data.colors.push(shade, shade, shade, 1);
    }
  }
  const n = data.normals;
  VertexData.ComputeNormals(data.positions, data.indices, n);
  // All the way around, across where it's joined.
  for (let r = 0; r < at.length; r++) {
    const [a, b] = [r * (around + 1) * 3, (r * (around + 1) + around) * 3];
    const sum = new Vector3(n[a] + n[b], n[a + 1] + n[b + 1], n[a + 2] + n[b + 2]).normalize();
    sum.toArray(n, a);
    sum.toArray(n, b);
  }
  // Outward, whichever way that came out: the same for all of it.
  let outward = 0;
  for (let i = 0; i < n.length; i += 3) outward += Vector3.Dot(Vector3.FromArray(data.positions, i).subtract(at[Math.floor(i / 3 / (around + 1))]), Vector3.FromArray(n, i));
  if (outward < 0) for (let i = 0; i < n.length; i++) n[i] *= -1;
  return made(scene, name, data);
}

export interface Slab {
  size: [number, number, number];
  /** How round its corners are, at the top and the bottom, and its edges, all but those at the back. */
  corner: number | [number, number];
  edge: number;
  at?: [number, number, number];
  /** How much paler its edges are worn. */
  worn?: number;
  /** How much narrower it is at the bottom. */
  taper?: number;
}

/** A block with rounded corners and edges, its front on the -z side. Its picture is laid over the front. */
export function slab(scene: Scene, name: string, { size: [w, h, d], corner, edge, at: [ox, oy, oz] = [0, 0, 0], worn = 0, taper = 0 }: Slab) {
  const [high, low] = typeof corner === "number" ? [corner, corner] : corner;
  const bends = Math.min(5, Math.max(2, Math.ceil(high / 0.0012)));
  const outline: [number, number, number][] = [];
  for (const [n, [sx, sy]] of [[1, 1], [-1, 1], [-1, -1], [1, -1]].entries()) {
    for (let k = 0; k <= bends; k++) outline.push([((n + k / bends) * Math.PI) / 2, sx, sy]);
  }
  outline.push(outline[0]);
  const steps = edge > 0.0012 ? 4 : 2;
  // How far in it is, how far back, and which way it faces.
  const profile: [number, number, number][] = Array.from({ length: steps + 1 }, (_, k) => {
    const a = ((k / steps) * Math.PI) / 2;
    return [edge * (1 - Math.sin(a)), -d / 2 + edge * (1 - Math.cos(a)), a];
  });
  profile.push([0, d / 2, Math.PI / 2]);
  const data = { ...empty(), indices: weave(profile.length, outline.length) };
  const point = (x: number, y: number, z: number, normal: number[], shade: number) => {
    data.positions.push(ox + x * (1 - taper * (0.5 - y / h)), oy + y, oz + z);
    data.normals.push(...normal);
    data.uvs.push(x / w + 0.5, y / h + 0.5);
    data.colors.push(shade, shade, shade, 1);
  };
  for (const [inset, z, a] of profile) {
    for (const [angle, sx, sy] of outline) {
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const own = sy > 0 ? high : low;
      const r = Math.max(0, own - inset);
      const [x, y] = [sx * (w / 2 - Math.max(own, inset)) + c * r, sy * (h / 2 - Math.max(own, inset)) + s * r];
      const rubbed = worn * Math.max(0, Math.sin(2 * a)) * share(0.55 + 0.9 * lumps(new Vector3(x, y, z), 0.012));
      point(x, y, z, [c * Math.sin(a), s * Math.sin(a), -Math.cos(a)], 1 + rubbed);
    }
  }
  const middle = data.positions.length / 3;
  point(0, 0, -d / 2, [0, 0, -1], 1);
  for (let i = 0; i + 1 < outline.length; i++) data.indices.push(middle, i + 1, i);
  return made(scene, name, data);
}

/** Something turned on a lathe: heights, and how wide it is at each. `flutes` is how deep its sides are cut. */
export function turned(scene: Scene, name: string, profile: [number, number][], [ox, oy, oz]: [number, number, number], { around = 14, flutes = 0, lean = 0 } = {}) {
  const data = { ...empty(), indices: weave(profile.length, around + 1) };
  for (const [i, [y, r]] of profile.entries()) {
    const [[ya, ra], [yb, rb]] = [profile[Math.max(0, i - 1)], profile[Math.min(profile.length - 1, i + 1)]];
    for (let k = 0; k <= around; k++) {
      const a = (k / around) * Math.PI * 2;
      const isCut = flutes > 0 && k % 2 === 1;
      const out = r * (isCut ? 1 - flutes : 1);
      data.positions.push(ox + Math.cos(a) * out + lean * y * y, oy + y, oz + Math.sin(a) * out);
      const normal = new Vector3(Math.cos(a) * (yb - ya), ra - rb, Math.sin(a) * (yb - ya)).normalize();
      data.normals.push(normal.x, normal.y, normal.z);
      data.uvs.push(k / around, i / (profile.length - 1));
      const shade = isCut ? 0.4 : 1;
      data.colors.push(shade, shade, shade, 1);
    }
  }
  return made(scene, name, data);
}

/** Lays a texture that repeats over something sculpted, from whichever side each piece of it faces most. Leaves out what isn't kept. */
export function wrapped(mesh: Mesh, density: number, keep: (normal: Vector3, p: Vector3) => boolean = () => true) {
  const from = VertexData.ExtractFromMesh(mesh);
  const [p, n, c] = [from.positions!, from.normals!, from.colors!];
  const data = empty();
  const seen = new Map<number, number>();
  for (let t = 0; t < from.indices!.length; t += 3) {
    const corners = [0, 1, 2].map((k) => from.indices![t + k]);
    const normal = corners.reduce((sum, i) => sum.addInPlaceFromFloats(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]), new Vector3()).normalize();
    if (!keep(normal, Vector3.FromArray(p, corners[0] * 3))) continue;
    const [x, y, z] = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)];
    const axis = x > y && x > z ? 0 : y > z ? 1 : 2;
    for (const i of corners) {
      let to = seen.get(i * 3 + axis);
      if (to === undefined) {
        to = data.positions.length / 3;
        seen.set(i * 3 + axis, to);
        data.positions.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
        data.normals.push(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]);
        data.uvs.push(p[i * 3 + (axis === 0 ? 2 : 0)] * density, p[i * 3 + (axis === 1 ? 2 : 1)] * density);
        data.colors.push(c[i * 4], c[i * 4 + 1], c[i * 4 + 2], 1);
      }
      data.indices.push(to);
    }
  }
  Object.assign(new VertexData(), data).applyToMesh(mesh, true);
  return mesh;
}

/** Darker where something is close over it. */
export function shaded(mesh: Mesh, others: Field, far: number, most: number) {
  const { positions, normals, colors } = VertexData.ExtractFromMesh(mesh);
  const c = [...colors!];
  for (let i = 0; i < c.length / 4; i++) {
    const p = Vector3.FromArray(positions!, i * 3);
    const n = Vector3.FromArray(normals!, i * 3);
    let hidden = 0;
    for (const [out, weight] of [[0.25, 0.45], [0.55, 0.33], [1, 0.22]]) hidden += weight * share(1 - others(p.add(n.scale(far * out))) / (far * out));
    for (let k = 0; k < 3; k++) c[i * 4 + k] *= 1 - most * hidden;
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, c, true);
  return mesh;
}

/** Turns a drawing of heights, dark being low, into the relief a material wants. It repeats. */
export function relief(c: CanvasRenderingContext2D, w: number, h: number, strength: number) {
  const image = c.getImageData(0, 0, w, h);
  const { data } = image;
  const heights = Float32Array.from({ length: w * h }, (_, i) => data[i * 4] / 255);
  const height = (x: number, y: number) => heights[((x + w) % w) + ((y + h) % h) * w];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [dx, dy] = [(height(x + 1, y) - height(x - 1, y)) * strength, (height(x, y - 1) - height(x, y + 1)) * strength];
      const length = Math.hypot(dx, dy, 1);
      const i = (x + y * w) * 4;
      data[i] = 127.5 + (127.5 * dx) / length;
      data[i + 1] = 127.5 + (127.5 * dy) / length;
      data[i + 2] = 127.5 + 127.5 / length;
      data[i + 3] = 255;
    }
  }
  c.putImageData(image, 0, 0);
}

/** Cloth, close up: a twill. */
export function drawWeave(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = "#777";
  c.fillRect(0, 0, w, h);
  const step = w / 16;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const shade = (x + y) % 4 < 2 ? 190 : 60;
      c.fillStyle = `rgba(${shade},${shade},${shade},${0.35 + 0.3 * Math.random()})`;
      c.fillRect(x * step, y * step, step, step * 0.85);
    }
  }
  relief(c, w, h, 0.6);
}
