import { Mesh, Vector3, VertexData, type Scene } from "./babylon";

/** Points a side of each block the grid is looked at in first (`sculpt`), and how much steeper than a distance a field may be. */
const BLOCK = 4;
const FAR = 1.6;

/** How far a point is from something's surface, in metres. Less than nothing inside it. */
export type Field = (p: Vector3) => number;

/** One out of several, with no seam: each is run into the next over this far. */
export function blend(fields: Field[], over: number): Field {
  return (p) =>
    fields.reduce((sum, field) => {
      const distance = field(p);
      if (sum === Infinity) return distance;
      const near = Math.max(0, over - Math.abs(sum - distance)) / over;
      return Math.min(sum, distance) - (near * near * over) / 4;
    }, Infinity);
}

/** Smooth and uneven, about -1 to 1, with lumps about this big. */
export function lumps({ x, y, z }: Vector3, size: number) {
  const [a, b, c] = [x / size, y / size, z / size];
  return (Math.sin(a * 2.1 + Math.sin(b * 1.7 + 4)) + Math.sin(b * 2.6 + Math.sin(c * 1.9 + 1)) + Math.sin(c * 2.3 + Math.sin(a * 2.2 + 2))) / 3;
}

/** A skin over it, in one piece (naive surface nets), painted by where it is. */
export function sculpt(scene: Scene, name: string, field: Field, from: Vector3, to: Vector3, cell: number, paint: (p: Vector3) => [number, number, number]) {
  const size = [to.x - from.x, to.y - from.y, to.z - from.z].map((length) => Math.ceil(length / cell) + 1);
  const [nx, ny, nz] = size;
  const index = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  const values = new Float32Array(nx * ny * nz);
  const p = new Vector3();
  // Only which side of the surface a point is on matters away from it, so a block of points whose middle is further from the
  // surface than any of them is from it all takes the middle's value. A field is never steeper than one metre a metre (each
  // part a distance, blended), and `FAR` is slack for the lumps on some. The same skin, made in far less time: sculpting
  // was two seconds of loading.
  const half = ((BLOCK - 1) / 2) * cell;
  const reach = half * Math.sqrt(3) * FAR + 2 * cell;
  for (let bz = 0; bz < nz; bz += BLOCK) {
    for (let by = 0; by < ny; by += BLOCK) {
      for (let bx = 0; bx < nx; bx += BLOCK) {
        const [ex, ey, ez] = [Math.min(nx, bx + BLOCK), Math.min(ny, by + BLOCK), Math.min(nz, bz + BLOCK)];
        const middle = field(p.set(from.x + (bx + (ex - bx - 1) / 2) * cell, from.y + (by + (ey - by - 1) / 2) * cell, from.z + (bz + (ez - bz - 1) / 2) * cell));
        const isFar = Math.abs(middle) > reach;
        for (let z = bz; z < ez; z++) for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) values[index(x, y, z)] = isFar ? middle : field(p.set(from.x + x * cell, from.y + y * cell, from.z + z * cell));
      }
    }
  }

  // A vertex in each cell the surface goes through, in the middle of where it does.
  const vertexAt = new Int32Array(nx * ny * nz).fill(-1);
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1, (i >> 1) & 1, i >> 2]);
  const edges = corners.flatMap((_, i) => [1, 2, 4].filter((bit) => !(i & bit)).map((bit) => [i, i | bit]));
  for (let z = 0; z + 1 < nz; z++) {
    for (let y = 0; y + 1 < ny; y++) {
      for (let x = 0; x + 1 < nx; x++) {
        const at = corners.map(([a, b, c]) => values[index(x + a, y + b, z + c)]);
        let count = 0;
        const sum = [0, 0, 0];
        for (const [i, j] of edges) {
          if (at[i] < 0 === at[j] < 0) continue;
          const t = at[i] / (at[i] - at[j]);
          for (let n = 0; n < 3; n++) sum[n] += corners[i][n] + (corners[j][n] - corners[i][n]) * t;
          count++;
        }
        if (count === 0) continue;
        vertexAt[index(x, y, z)] = positions.length / 3;
        const v = new Vector3(from.x + (x + sum[0] / count) * cell, from.y + (y + sum[1] / count) * cell, from.z + (z + sum[2] / count) * cell);
        positions.push(v.x, v.y, v.z);
        const step = cell * 0.5;
        const slope = (dx: number, dy: number, dz: number) => field(p.set(v.x + dx, v.y + dy, v.z + dz)) - field(p.set(v.x - dx, v.y - dy, v.z - dz));
        const normal = new Vector3(slope(step, 0, 0), slope(0, step, 0), slope(0, 0, step)).normalize();
        normals.push(normal.x, normal.y, normal.z);
        colors.push(...paint(v), 1);
      }
    }
  }

  // Joined across every edge of the grid it passes through.
  const indices: number[] = [];
  const stride = [1, nx, nx * ny];
  for (let z = 1; z + 1 < nz; z++) {
    for (let y = 1; y + 1 < ny; y++) {
      for (let x = 1; x + 1 < nx; x++) {
        const i = index(x, y, z);
        for (let axis = 0; axis < 3; axis++) {
          const isIn = values[i] < 0;
          if (isIn === values[i + stride[axis]] < 0) continue;
          const [u, v] = [stride[(axis + 1) % 3], stride[(axis + 2) % 3]];
          const [a, b, c, d] = [i, i - u, i - u - v, i - v].map((n) => vertexAt[n]);
          if (isIn) indices.push(a, c, b, a, d, c);
          else indices.push(a, b, c, a, c, d);
        }
      }
    }
  }
  const mesh = new Mesh(name, scene);
  Object.assign(new VertexData(), { positions, normals, colors, indices }).applyToMesh(mesh, true);
  return mesh;
}
