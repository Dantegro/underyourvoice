// What's wrong with how a place is built, that no other check looks at (2026-12-11):
//   overlap   two surfaces drawn in the same place, facing the same way: they flicker as the view moves (z-fighting)
//   doors     the same for each door, shut and at a quarter, half, three quarters and all the way open
//   handles   a door's knob inside what's drawn round it when it's shut
//   floating  a piece drawn with nothing under it or beside it to hold it up
//   covers    a surface drawn over the garage's pit or the motel's pool, which can be walked down into
//   thrown    what stops the player but not what's thrown: a loose thing goes through it
//   node scripts/integrity.mjs [--site motel] [--rooms 12] [--case 12345] [--only overlap,floating] [--all]
// Only surfaces someone could see: a face against a wall or under a floor is met first by something else from in front of it.
// Prints each kind grouped by room, the largest first, and writes everything to out/integrity/<site>-<rooms>.json. Read, not
// pass or fail; --all lists the small ones too.
import { mkdirSync, writeFileSync } from "node:fs";
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, otherwise) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : otherwise);
const site = arg("site", "house");
const rooms = arg("rooms", null);
const only = arg("only", "overlap,doors,handles,floating,covers,thrown").split(",");
const query = `site=${site}&weather=clear${rooms ? `&rooms=${rooms}` : ""}`;
const game = await open({ query, caseNumber: Number(arg("case", 12345)), lights: "keep" });
try {
  const found = await game.run(
    async ({ only }) => {
      const { world, scene } = window;
      const out = {};
      /** A point in a mesh's own space, in the world. */
      const tf = (matrix, x, y, z) => {
        const m = matrix.m;
        return { x: x * m[0] + y * m[4] + z * m[8] + m[12], y: x * m[1] + y * m[5] + z * m[9] + m[13], z: x * m[2] + y * m[6] + z * m[10] + m[14] };
      };
      const where = (x, y, z) => {
        const at = { x, y, z };
        const inside = Object.values(world.house.outline).some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ);
        return inside ? world.roomAt(at).name : "outside";
      };
      // Left out: what moves or is carried, the figure and what it wears, what's held, sky and weather, and what isn't drawn.
      const skip = new Set();
      const whole = (node) => node && [node, ...(node.getChildMeshes?.() ?? [])].forEach((m) => skip.add(m));
      for (const item of world.items) whole(item.mesh);
      for (const door of [...world.doors, world.frontDoor, ...(world.unitDoors ?? [])]) whole(door.mesh), whole(door.hinge);
      for (const o of world.openables ?? []) whole(o.mesh);
      if (window.figure?.root) whole(window.figure.root);
      const SKIP_NAMES = /car-lamp|sky|star|moon|rain|snow|fog|mist|cloud|particle|handset|grip|beam|flare|figure|ghost|dust|glow|halo/i;
      const drawn = scene.meshes.filter((m) => !skip.has(m) && m.isEnabled() && m.isVisible && m.visibility > 0 && !SKIP_NAMES.test(m.name) && !m.hasThinInstances && m.getTotalIndices?.() > 0);

      /** Every triangle of these meshes, in the world: corners, unit normal, plane offset, area. */
      const trianglesOf = (meshes) => {
        const list = [];
        for (const mesh of meshes) {
          const source = mesh.sourceMesh ?? mesh;
          const positions = source.getVerticesData("position");
          const normals = source.getVerticesData("normal");
          const indices = source.getIndices();
          if (!positions || !indices) continue;
          mesh.computeWorldMatrix(true);
          const m = mesh.getWorldMatrix().m;
          const at = (i) => {
            const [x, y, z] = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
            return [x * m[0] + y * m[4] + z * m[8] + m[12], x * m[1] + y * m[5] + z * m[9] + m[13], x * m[2] + y * m[6] + z * m[10] + m[14]];
          };
          const cache = new Map();
          const corner = (i) => cache.get(i) ?? (cache.set(i, at(i)), cache.get(i));
          for (let t = 0; t < indices.length; t += 3) {
            const [a, b, c] = [corner(indices[t]), corner(indices[t + 1]), corner(indices[t + 2])];
            const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
            const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
            const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            const length = Math.hypot(...n);
            if (length < 2e-5) continue;
            n[0] /= length;
            n[1] /= length;
            n[2] /= length;
            // Turned to face the way its own normals say, which is the side it's seen from.
            if (normals) {
              const i = indices[t] * 3;
              const [x, y, z] = [normals[i], normals[i + 1], normals[i + 2]];
              const w = [x * m[0] + y * m[4] + z * m[8], x * m[1] + y * m[5] + z * m[9], x * m[2] + y * m[6] + z * m[10]];
              if (w[0] * n[0] + w[1] * n[1] + w[2] * n[2] < 0) (n[0] = -n[0]), (n[1] = -n[1]), (n[2] = -n[2]);
            }
            list.push({ mesh, a, b, c, n, d: n[0] * a[0] + n[1] * a[1] + n[2] * a[2], area: length / 2, ids: [indices[t], indices[t + 1], indices[t + 2]] });
          }
        }
        return list;
      };

      /** The area two coplanar triangles share, by clipping one with the other in their plane. */
      const shared = (p, q) => {
        const n = p.n;
        const ax = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
        const e1 = [ax[1] * n[2] - ax[2] * n[1], ax[2] * n[0] - ax[0] * n[2], ax[0] * n[1] - ax[1] * n[0]];
        const l = Math.hypot(...e1);
        e1[0] /= l, e1[1] /= l, e1[2] /= l;
        const e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
        const flat = (t) => [t.a, t.b, t.c].map((s) => [s[0] * e1[0] + s[1] * e1[1] + s[2] * e1[2], s[0] * e2[0] + s[1] * e2[1] + s[2] * e2[2]]);
        const area2 = (poly) => poly.reduce((sum, s, i) => sum + s[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * s[1], 0) / 2;
        let subject = flat(p);
        let clip = flat(q);
        if (area2(subject) < 0) subject.reverse();
        if (area2(clip) < 0) clip.reverse();
        for (let i = 0; i < 3 && subject.length; i++) {
          const [c1, c2] = [clip[i], clip[(i + 1) % 3]];
          const side = (s) => (c2[0] - c1[0]) * (s[1] - c1[1]) - (c2[1] - c1[1]) * (s[0] - c1[0]);
          const input = subject;
          subject = [];
          for (let j = 0; j < input.length; j++) {
            const [s, e] = [input[j], input[(j + 1) % input.length]];
            const [ss, se] = [side(s), side(e)];
            if (se >= 0) {
              if (ss < 0) subject.push([s[0] + ((e[0] - s[0]) * ss) / (ss - se), s[1] + ((e[1] - s[1]) * ss) / (ss - se)]);
              subject.push(e);
            } else if (ss >= 0) subject.push([s[0] + ((e[0] - s[0]) * ss) / (ss - se), s[1] + ((e[1] - s[1]) * ss) / (ss - se)]);
          }
        }
        if (subject.length < 3) return { area: 0 };
        const [u, v] = [subject.reduce((a, s) => a + s[0], 0) / subject.length, subject.reduce((a, s) => a + s[1], 0) / subject.length];
        return { area: Math.abs(area2(subject)), at: [0, 1, 2].map((i) => u * e1[i] + v * e2[i] + p.d * n[i]) };
      };

      /** Pairs of triangles from `a` and `b` (or within `a`) in the same plane, facing the same way, sharing more than `least` m². */
      const overlaps = (a, b, { gap = 0.003, least = 0.0004 } = {}) => {
        // By plane, and within a plane by the metre squares each triangle's box covers: by plane alone, the ground's and the
        // floors' thousands of pieces were each tried against each other, and the garage ran out of memory before it finished.
        const plane = (t, dd) => `${Math.round(t.n[0] * 40)},${Math.round(t.n[1] * 40)},${Math.round(t.n[2] * 40)},${Math.round(t.d / gap) + dd}`;
        const cellsOf = (t) => {
          const lo = [0, 1, 2].map((i) => Math.floor(Math.min(t.a[i], t.b[i], t.c[i])));
          const hi = [0, 1, 2].map((i) => Math.floor(Math.max(t.a[i], t.b[i], t.c[i])));
          const out = [];
          for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) out.push(`${x},${y},${z}`);
          return out;
        };
        const buckets = new Map();
        for (const t of b) {
          const k = plane(t, 0);
          const cells = buckets.get(k) ?? buckets.set(k, new Map()).get(k);
          for (const c of cellsOf(t)) (cells.get(c) ?? cells.set(c, []).get(c)).push(t);
        }
        const near = (p, dd) => {
          const cells = buckets.get(plane(p, dd));
          if (!cells) return [];
          const found = new Set();
          for (const c of cellsOf(p)) for (const q of cells.get(c) ?? []) found.add(q);
          return found;
        };
        const pairs = [];
        const self = a === b;
        for (const p of a) {
          for (const dd of [-1, 0, 1]) {
            for (const q of near(p, dd)) {
              if (self && q === p) continue;
              if (self && p.mesh === q.mesh && (p.ids.some((i) => q.ids.includes(i)) || q.area > p.area || (q.area === p.area && q.d < p.d))) {
                // Each pair once, and not the two halves of one face.
                if (p.ids.some((i) => q.ids.includes(i))) continue;
              }
              if (self && (p.mesh.uniqueId > q.mesh.uniqueId || (p.mesh === q.mesh && p.area < q.area))) continue;
              if (p.n[0] * q.n[0] + p.n[1] * q.n[1] + p.n[2] * q.n[2] < 0.9995 || Math.abs(p.d - q.d) > gap) continue;
              const box = (t, i) => [Math.min(t.a[i], t.b[i], t.c[i]), Math.max(t.a[i], t.b[i], t.c[i])];
              if ([0, 1, 2].some((i) => box(p, i)[1] < box(q, i)[0] - 1e-4 || box(q, i)[1] < box(p, i)[0] - 1e-4)) continue;
              const { area, at } = shared(p, q);
              if (area > least) pairs.push({ p, q, area, at, apart: Math.abs(p.d - q.d) });
            }
          }
        }
        return pairs;
      };
      // Seen: from somewhere in front of it, along its normal and at a slant, the first thing a ray toward the spot meets is
      // the spot. A face against a wall, under the floor or inside something is met by something else first.
      const Ray = scene.activeCamera.getForwardRay().constructor;
      const V3 = scene.activeCamera.position.constructor;
      const pickable = new Set(drawn);
      const isSeen = (n, at) => {
        const side = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        for (const far of [0.4, 1.2, 2.5])
          for (const slant of [0, 0.6, -0.6]) {
            const eye = [0, 1, 2].map((i) => at[i] + n[i] * far + side[i] * slant * far);
            // Under the ground or a floor nobody stands, but for down in the pit.
            if (eye[1] < -0.1 && !(pit && eye[1] > -pit.deep && eye[0] > pit.minX && eye[0] < pit.maxX && eye[2] > pit.minZ && eye[2] < pit.maxZ)) continue;
            const dir = [0, 1, 2].map((i) => at[i] - eye[i]);
            const length = Math.hypot(...dir);
            const hit = scene.pickWithRay(new Ray(new V3(...eye), new V3(...dir.map((x) => x / length)), length + 0.05), (m) => pickable.has(m), false);
            if (hit?.hit && hit.distance > length - 0.008) return true;
          }
        return false;
      };
      const pit = (await import("/src/site.ts")).isStation ? (await import("/src/stationSpots.ts")).PIT : null;
      const groupPairs = (pairs) => {
        const groups = new Map();
        for (const { p, q, area, apart, at } of pairs) {
          const c = [(p.a[0] + p.b[0] + p.c[0]) / 3, (p.a[1] + p.b[1] + p.c[1]) / 3, (p.a[2] + p.b[2] + p.c[2]) / 3];
          const room = where(...c);
          const k = `${room} | ${p.mesh.name} / ${q.mesh.name} | facing ${p.n.map((v) => Math.round(v)).join(",")}`;
          const g = groups.get(k) ?? groups.set(k, { room, what: `${p.mesh.name} / ${q.mesh.name}`, facing: p.n.map((v) => Math.round(v)), area: 0, count: 0, apart: 0, at: [] }).get(k);
          g.pairs ??= [];
          if (g.pairs.length < 6) g.pairs.push({ n: p.n, at });
          g.area += area;
          g.count++;
          g.apart = Math.max(g.apart, apart);
          if (g.at.length < 4) g.at.push(c.map((v) => +v.toFixed(2)));
        }
        // A face is seen from one side only: if from either side the sample points are all inside or right against something, the
        // two faces can't be seen there.
        // Picking skips what isn't pickable, which is most of what's drawn: made so for the test, then put back.
        const was = drawn.map((m) => m.isPickable);
        drawn.forEach((m) => (m.isPickable = true));
        const shown = [];
        for (const g of groups.values()) {
          const seen = g.pairs.filter(({ n, at }) => isSeen(n, at)).length;
          g.hidden = seen ? `seen ${seen}/${g.pairs.length}` : "hidden";
          delete g.pairs;
          shown.push({ ...g, area: +g.area.toFixed(3), apart: +g.apart.toFixed(4) });
        }
        drawn.forEach((m, i) => (m.isPickable = was[i]));
        return shown.sort((x, y) => y.area - x.area);
      };

      const statics = only.some((o) => ["overlap", "doors", "handles", "floating"].includes(o)) ? trianglesOf(drawn) : [];
      if (only.includes("overlap")) out.overlap = groupPairs(overlaps(statics, statics));

      // Doors: shut and as they swing. The leaf's top goes into the wall over the doorway on purpose, so only below that.
      const doors = [...world.doors, world.frontDoor, ...(world.unitDoors ?? [])].filter((d) => d?.hinge && d?.mesh);
      if (only.includes("doors") || only.includes("handles")) {
        out.doors = [];
        out.handles = [];
        for (const door of doors) {
          const hinge = door.hinge;
          const was = hinge.rotation.y;
          const shut = door.spec?.shutAngle ?? was;
          const turn = door.spec?.turn ?? 1;
          const name = door.spec?.name ?? door.mesh.name;
          const parts = [door.mesh, ...door.mesh.getChildMeshes()];
          const near = (t) => {
            const p = door.mesh.getAbsolutePosition();
            return [t.a, t.b, t.c].some((s) => Math.hypot(s[0] - p.x, s[2] - p.z) < 1.4);
          };
          const around = statics.filter(near);
          for (const share of [0, 0.25, 0.5, 0.75, 1]) {
            hinge.rotation.y = shut + turn * share * (Math.PI / 2) * 0.95;
            hinge.computeWorldMatrix(true);
            for (const p of parts) p.computeWorldMatrix(true);
            const leaf = trianglesOf(parts).filter((t) => Math.max(t.a[1], t.b[1], t.c[1]) < 2.05);
            const flicker = overlaps(leaf, around).reduce((s, x) => s + x.area, 0);
            const m = door.mesh.getWorldMatrix();
            if (flicker > 0.002) out.doors.push({ name, open: share, flicker: +flicker.toFixed(3) });
            if (share === 0) {
              // Shut: is the knob, either side, inside something drawn?
              for (const side of [1, -1]) {
                const knob = tf(m, side * 0.075, -0.01, 0.445);
                const hits = around.filter((t) => {
                  const dist = t.n[0] * knob.x + t.n[1] * knob.y + t.n[2] * knob.z - t.d;
                  if (Math.abs(dist) > 0.028) return false;
                  const box = (i) => [Math.min(t.a[i], t.b[i], t.c[i]) - 0.03, Math.max(t.a[i], t.b[i], t.c[i]) + 0.03];
                  return [0, 1, 2].every((i) => { const [lo, hi] = box(i); const v = [knob.x, knob.y, knob.z][i]; return v >= lo && v <= hi; });
                });
                if (hits.length) out.handles.push({ name, side, at: [knob.x, knob.y, knob.z].map((v) => +v.toFixed(2)), in: [...new Set(hits.map((t) => t.mesh.name))] });
              }
            }
          }
          hinge.rotation.y = was;
          hinge.computeWorldMatrix(true);
          for (const p of parts) p.computeWorldMatrix(true);
        }
      }

      // Floating: each piece (vertices joined by position) whose box, a centimetre and a half bigger, meets no other's and isn't on the floor.
      if (only.includes("floating")) {
        const pieces = [];
        for (const mesh of drawn) {
          const source = mesh.sourceMesh ?? mesh;
          const positions = source.getVerticesData("position");
          const indices = source.getIndices();
          if (!positions || !indices) continue;
          const m = mesh.getWorldMatrix().m;
          const count = positions.length / 3;
          const parent = new Int32Array(count).map((_, i) => i);
          const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
          const join = (i, j) => (parent[find(i)] = find(j));
          const weld = new Map();
          for (let i = 0; i < count; i++) {
            const k = `${Math.round(positions[i * 3] * 1000)},${Math.round(positions[i * 3 + 1] * 1000)},${Math.round(positions[i * 3 + 2] * 1000)}`;
            if (weld.has(k)) join(i, weld.get(k));
            else weld.set(k, i);
          }
          for (let t = 0; t < indices.length; t += 3) join(indices[t], indices[t + 1]), join(indices[t], indices[t + 2]);
          const boxes = new Map();
          for (let i = 0; i < count; i++) {
            const [x, y, z] = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
            const w = [x * m[0] + y * m[4] + z * m[8] + m[12], x * m[1] + y * m[5] + z * m[9] + m[13], x * m[2] + y * m[6] + z * m[10] + m[14]];
            const r = find(i);
            const b = boxes.get(r) ?? boxes.set(r, { min: [...w], max: [...w], mesh }).get(r);
            for (let k = 0; k < 3; k++) (b.min[k] = Math.min(b.min[k], w[k])), (b.max[k] = Math.max(b.max[k], w[k]));
          }
          pieces.push(...boxes.values());
        }
        const CELL = 1;
        const grid = new Map();
        const cells = (b, f) => {
          for (let i = Math.floor(b.min[0] / CELL); i <= Math.floor(b.max[0] / CELL); i++)
            for (let j = Math.floor(b.min[2] / CELL); j <= Math.floor(b.max[2] / CELL); j++) f(`${i},${j}`);
        };
        for (const b of pieces) cells(b, (k) => (grid.get(k) ?? grid.set(k, []).get(k)).push(b));
        const pad = 0.015;
        out.floating = [];
        for (const b of pieces) {
          if (b.min[1] < 0.03 && b.min[1] > -3) continue;
          const size = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
          if (size < 0.03 || size > 30) continue;
          let touches = false;
          cells(b, (k) => {
            if (touches) return;
            for (const o of grid.get(k)) {
              if (o === b) continue;
              if ([0, 1, 2].every((i) => o.min[i] <= b.max[i] + pad && o.max[i] >= b.min[i] - pad)) return void (touches = true);
            }
          });
          if (touches) continue;
          const c = [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2);
          out.floating.push({ room: where(...c), mesh: b.mesh.name, at: c.map((v) => +v.toFixed(2)), size: [0, 1, 2].map((i) => +(b.max[i] - b.min[i]).toFixed(2)), above: +b.min[1].toFixed(2) });
        }
        out.floating.sort((x, y) => x.room.localeCompare(y.room) || y.size[1] - x.size[1]);
      }

      // Covers: anything facing up near floor level, drawn over the pit or the pool.
      if (only.includes("covers")) {
        out.covers = [];
        const { isStation, isMotel } = await import("/src/site.ts");
        const holes = [];
        if (isStation) holes.push({ name: "pit", ...(await import("/src/stationSpots.ts")).PIT });
        if (isMotel) holes.push({ name: "pool", ...(await import("/src/motelSpots.ts")).POOL });
        // Points over each hole, a grid of them: a triangle bigger than the hole (a ground drawn under everything) has its middle
        // far away.
        const inTri = (t, x, z) => {
          const [a, b, c] = [t.a, t.b, t.c];
          const s1 = (x - b[0]) * (a[2] - b[2]) - (a[0] - b[0]) * (z - b[2]);
          const s2 = (x - c[0]) * (b[2] - c[2]) - (b[0] - c[0]) * (z - c[2]);
          const s3 = (x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2]);
          return !((s1 < 0 || s2 < 0 || s3 < 0) && (s1 > 0 || s2 > 0 || s3 > 0));
        };
        const tris = trianglesOf(drawn).filter((t) => Math.abs(t.n[1]) > 0.9);
        for (const h of holes) {
          const hits = new Map();
          for (let i = 1; i < 8; i++)
            for (let j = 1; j < 8; j++) {
              const [x, z] = [h.minX + ((h.maxX - h.minX) * i) / 8, h.minZ + ((h.maxZ - h.minZ) * j) / 8];
              for (const t of tris) {
                if (!inTri(t, x, z)) continue;
                const y = (t.d - t.n[0] * x - t.n[2] * z) / t.n[1];
                // From just over the floor down to a hand above the bottom: a "floor" a hand below the floor is still a lid.
                if (y < -(h.deep ?? 1.5) + 0.15 || y > 0.1) continue;
                const k = `${t.mesh.name} at y ${y.toFixed(3)} facing ${t.n[1] > 0 ? "up" : "down"}`;
                hits.set(k, (hits.get(k) ?? 0) + 1);
              }
            }
          for (const [what, points] of hits) out.covers.push({ over: h.name, what, points, of: 49 });
        }
      }

      // Thrown: what stops the player (checkCollisions) but isn't in what's thrown meets.
      if (only.includes("thrown")) {
        const { physicsOf } = await import("/src/props.ts");
        const { solids } = physicsOf(world);
        const inSolid = (x, y, z) => solids.some(({ min, max }) => x >= min.x - 0.05 && x <= max.x + 0.05 && y >= min.y - 0.05 && y <= max.y + 0.05 && z >= min.z - 0.05 && z <= max.z + 0.05);
        out.thrown = [];
        for (const mesh of scene.meshes) {
          // Not the yard's edge, which only keeps the player in: what's thrown over it lands in the road.
          if (!mesh.checkCollisions || !mesh.isEnabled() || skip.has(mesh) || /barrier|floor|ground|yard-edge/i.test(mesh.name)) continue;
          mesh.computeWorldMatrix(true);
          const { minimumWorld: lo, maximumWorld: hi } = mesh.getBoundingInfo().boundingBox;
          if (hi.y < 0.1) continue;
          const c = { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2, z: (lo.z + hi.z) / 2 };
          const samples = [c, { ...c, x: lo.x + 0.05 }, { ...c, x: hi.x - 0.05 }, { ...c, z: lo.z + 0.05 }, { ...c, z: hi.z - 0.05 }];
          const missed = samples.filter((s) => !inSolid(s.x, s.y, s.z)).length;
          if (missed >= 3) out.thrown.push({ mesh: mesh.name, room: where(c.x, c.y, c.z), at: [c.x, c.y, c.z].map((v) => +v.toFixed(2)), size: [hi.x - lo.x, hi.y - lo.y, hi.z - lo.z].map((v) => +v.toFixed(2)) });
        }
      }
      return out;
    },
    { only },
  );
  mkdirSync("out/integrity", { recursive: true });
  const file = `out/integrity/${site}-${rooms ?? "default"}.json`;
  writeFileSync(file, JSON.stringify(found, null, 1));
  const all = args.includes("--all");
  if (found.overlap) {
    const shown = found.overlap.filter((g) => all || (g.area >= 0.01 && g.hidden !== "hidden"));
    console.log(`\noverlapping surfaces (flicker), ${found.overlap.length} groups, ${shown.length} of 0.01 m² or more:`);
    for (const g of shown.slice(0, 60)) console.log(`  ${g.room.padEnd(14)} ${g.area.toFixed(3)} m²  ${g.count} tris  ${g.apart * 1000} mm apart  ${g.what}  facing ${g.facing}  ${g.hidden}  at ${g.at.map((a) => a.join(",")).join(" ")}`);
  }
  if (found.doors) {
    console.log(`\ndoors flickering against what's round them as they swing: ${new Set(found.doors.map((d) => d.name)).size}`);
    for (const d of found.doors) console.log(`  ${d.name.padEnd(24)} ${Math.round(d.open * 100)}% open  flicker ${d.flicker} m²`);
  }
  if (found.handles) {
    console.log(`\nknobs inside what's round them, shut: ${found.handles.length}`);
    for (const h of found.handles) console.log(`  ${h.name.padEnd(24)} side ${h.side}  at ${h.at}  in ${h.in.join(", ")}`);
  }
  if (found.floating) {
    console.log(`\npieces with nothing holding them up: ${found.floating.length}`);
    for (const f of found.floating.slice(0, all ? Infinity : 60)) console.log(`  ${f.room.padEnd(14)} ${f.mesh.padEnd(22)} at ${f.at}  ${f.size.join(" x ")} m, ${f.above} m up`);
  }
  if (found.covers) {
    console.log(`\ndrawn across a hole that's walked into: ${found.covers.length}`);
    for (const c of found.covers) console.log(`  ${c.over}: ${c.what}, over ${c.points} of ${c.of} points`);
  }
  if (found.thrown) {
    console.log(`\nstops the player, not what's thrown: ${found.thrown.length}`);
    for (const t of found.thrown) console.log(`  ${t.room.padEnd(14)} ${t.mesh.padEnd(22)} at ${t.at}  ${t.size.join(" x ")} m`);
  }
  console.log(`\nAll of it: ${file}`);
} finally {
  await game.close();
}
