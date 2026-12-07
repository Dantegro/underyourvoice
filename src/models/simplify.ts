/**
 * Fewer triangles for the same shape (Garland and Heckbert's quadric error): the edge whose two ends can be made one with the
 * least change to the surface goes first, again and again, until the least change would be more than `within` metres. Flat
 * and gently curved parts end up in a few large triangles, and what's fine, a button or a crease, keeps its own. Only where
 * the points are: everything else about them is worked out again afterwards. Keeps the mesh in one closed piece.
 */
export function simplify(positions: number[], indices: number[], within: number) {
  const count = positions.length / 3;
  const at = Float64Array.from(positions);
  const tris = Int32Array.from(indices);
  const triCount = tris.length / 3;
  const deadTri = new Uint8Array(triCount);
  const deadVertex = new Uint8Array(count);
  const stamp = new Uint32Array(count);
  const quadric = new Float64Array(count * 10);
  const around: number[][] = Array.from({ length: count }, () => []);

  const plane = (t: number) => {
    const [a, b, c] = [tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2]];
    const [ux, uy, uz] = [at[b * 3] - at[a * 3], at[b * 3 + 1] - at[a * 3 + 1], at[b * 3 + 2] - at[a * 3 + 2]];
    const [vx, vy, vz] = [at[c * 3] - at[a * 3], at[c * 3 + 1] - at[a * 3 + 1], at[c * 3 + 2] - at[a * 3 + 2]];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(nx, ny, nz);
    return { nx, ny, nz, length, a };
  };
  for (let t = 0; t < triCount; t++) {
    const { nx, ny, nz, length, a } = plane(t);
    if (length === 0) continue;
    // Weighted by area, so a sliver says little.
    const [x, y, z] = [nx / length, ny / length, nz / length];
    const d = -(x * at[a * 3] + y * at[a * 3 + 1] + z * at[a * 3 + 2]);
    const q = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d].map((v) => (v * length) / 2);
    for (let k = 0; k < 3; k++) {
      const v = tris[t * 3 + k];
      for (let i = 0; i < 10; i++) quadric[v * 10 + i] += q[i];
      around[v].push(t);
    }
  }
  const error = (q: Float64Array | number[], o: number, x: number, y: number, z: number) =>
    q[o] * x * x + 2 * q[o + 1] * x * y + 2 * q[o + 2] * x * z + 2 * q[o + 3] * x + q[o + 4] * y * y + 2 * q[o + 5] * y * z + 2 * q[o + 6] * y + q[o + 7] * z * z + 2 * q[o + 8] * z + q[o + 9];

  // The cheapest place to put the two ends, of where each is and halfway: the error is in square metres times area, so it's
  // held to `within` by the area around them.
  const sum = new Float64Array(10);
  const best = (a: number, b: number) => {
    for (let i = 0; i < 10; i++) sum[i] = quadric[a * 10 + i] + quadric[b * 10 + i];
    let cheapest = Infinity;
    let where = [0, 0, 0];
    for (const s of [0, 0.5, 1]) {
      const x = at[a * 3] + (at[b * 3] - at[a * 3]) * s;
      const y = at[a * 3 + 1] + (at[b * 3 + 1] - at[a * 3 + 1]) * s;
      const z = at[a * 3 + 2] + (at[b * 3 + 2] - at[a * 3 + 2]) * s;
      const e = error(sum, 0, x, y, z);
      if (e < cheapest) [cheapest, where] = [e, [x, y, z]];
    }
    const area = sum[0] + sum[4] + sum[7];
    return { cost: Math.max(0, cheapest) / Math.max(1e-12, area), where };
  };

  // A heap of edges by cost. One gone stale (either end changed since) is passed over when it comes up.
  const heap: { cost: number; a: number; b: number; sa: number; sb: number }[] = [];
  const push = (a: number, b: number) => {
    const { cost } = best(a, b);
    if (cost > within * within) return;
    heap.push({ cost, a, b, sa: stamp[a], sb: stamp[b] });
    let i = heap.length - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up].cost <= heap[i].cost) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const [l, r] = [i * 2 + 1, i * 2 + 2];
        let m = i;
        if (l < heap.length && heap[l].cost < heap[m].cost) m = l;
        if (r < heap.length && heap[r].cost < heap[m].cost) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const neighbours = (v: number) => {
    const set = new Set<number>();
    for (const t of around[v]) if (!deadTri[t]) for (let k = 0; k < 3; k++) if (tris[t * 3 + k] !== v) set.add(tris[t * 3 + k]);
    return set;
  };
  for (let t = 0; t < triCount; t++) for (let k = 0; k < 3; k++) {
    const [a, b] = [tris[t * 3 + k], tris[t * 3 + ((k + 1) % 3)]];
    if (a < b) push(a, b);
  }

  const facing = (t: number) => {
    const { nx, ny, nz, length } = plane(t);
    return length === 0 ? null : [nx / length, ny / length, nz / length];
  };
  while (heap.length > 0) {
    const { a, b, sa, sb } = pop();
    if (deadVertex[a] || deadVertex[b] || stamp[a] !== sa || stamp[b] !== sb) continue;
    // Only where it stays one surface: the two ends share exactly the two points either side of the edge.
    const [na, nb] = [neighbours(a), neighbours(b)];
    if (!na.has(b)) continue;
    let shared = 0;
    for (const n of na) if (nb.has(n)) shared++;
    if (shared !== 2) continue;
    const { where } = best(a, b);
    // And no triangle turns over.
    const was = [at[a * 3], at[a * 3 + 1], at[a * 3 + 2], at[b * 3], at[b * 3 + 1], at[b * 3 + 2]];
    const kept = [...around[a], ...around[b]].filter((t) => !deadTri[t] && !(tris.subarray(t * 3, t * 3 + 3).includes(a) && tris.subarray(t * 3, t * 3 + 3).includes(b)));
    const before = kept.map(facing);
    at.set(where, a * 3);
    at.set(where, b * 3);
    const turns = kept.some((t, i) => {
      const now = facing(t);
      const then = before[i];
      return !now || !then || now[0] * then[0] + now[1] * then[1] + now[2] * then[2] < 0.3;
    });
    if (turns) {
      at.set(was.slice(0, 3), a * 3);
      at.set(was.slice(3), b * 3);
      continue;
    }
    // b goes into a.
    for (const t of around[b]) {
      if (deadTri[t]) continue;
      const tri = tris.subarray(t * 3, t * 3 + 3);
      if (tri.includes(a)) deadTri[t] = 1;
      else tri[tri.indexOf(b)] = a;
    }
    around[a] = [...around[a], ...around[b]].filter((t, i, all) => !deadTri[t] && all.indexOf(t) === i);
    around[b] = [];
    deadVertex[b] = 1;
    for (let i = 0; i < 10; i++) quadric[a * 10 + i] += quadric[b * 10 + i];
    stamp[a]++;
    for (const n of neighbours(a)) push(Math.min(a, n), Math.max(a, n));
  }

  // Every point a triangle that's left still uses: going by `around`, a thin part (the television's bezel) lost one that was
  // still in use, and its triangles reached out to the far end of the world.
  const used = new Uint8Array(count);
  for (let t = 0; t < triCount; t++) if (!deadTri[t]) for (let k = 0; k < 3; k++) used[tris[t * 3 + k]] = 1;
  const renumber = new Int32Array(count).fill(-1);
  const out: number[] = [];
  for (let v = 0; v < count; v++) {
    if (!used[v]) continue;
    renumber[v] = out.length / 3;
    out.push(at[v * 3], at[v * 3 + 1], at[v * 3 + 2]);
  }
  const triangles: number[] = [];
  for (let t = 0; t < triCount; t++) if (!deadTri[t]) for (let k = 0; k < 3; k++) triangles.push(renumber[tris[t * 3 + k]]);
  return { positions: out, indices: triangles };
}
