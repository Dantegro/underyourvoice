// What's drawn against what's in the way (2026-12-09): everything that shows at the height of a body, set beside what stops
// the player, on a grid over the whole place. Prints what can be walked through (drawn, with nothing solid there) and what
// stops them with nothing to see (solid, with nothing drawn), each as a patch with where it is and which mesh it's of.
//   node scripts/solids.mjs [--site motel] [--rooms 12] [--case 12345] [--cell 0.05] [--all] [--wide 0.8] [--map workshop]
// Then, room by room, floor a person fits on that can't be got to from the front door (2026-12-11), and any doorway that
// can't be reached: what would stop a player walking where they should. `--wide 0.8` asks it of ways that wide instead of a
// body's (0.56): floor and doorways only got to through something narrower, which a player feels as cramped.
// Doors, curtains, loose things and whatever's hidden are left out, and whatever they can't get to from where they stand. A patch smaller than `--least` cells (4) isn't printed
// unless `--all`. Not a pass or fail: what it prints is read, and what's meant (a hedge to push through) left.
import { open } from "./drive.mjs";

const args = process.argv.slice(2);
const arg = (name, otherwise) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : otherwise);
const site = arg("site", "house");
const query = `site=${site}&weather=clear${args.includes("--rooms") ? `&rooms=${arg("rooms")}` : ""}`;
const game = await open({ query, caseNumber: Number(arg("case", 12345)), lights: "keep" });
try {
  const found = await game.run(
    ({ cell, least, half, mapOf }) => {
      const { world } = window;
      const { scene } = world;
      // The body's height, in the one level it walks on, and what's drawn of that.
      const [LOW, HIGH] = [0.12, 1.7];
      const outline = Object.values(world.house.outline);
      const reach = 14;
      const [minX, maxX] = [Math.min(...outline.map((r) => r.minX)) - reach, Math.max(...outline.map((r) => r.maxX)) + reach];
      const [minZ, maxZ] = [Math.min(...outline.map((r) => r.minZ)) - reach, Math.max(...outline.map((r) => r.maxZ)) + reach];
      const [w, h] = [Math.ceil((maxX - minX) / cell), Math.ceil((maxZ - minZ) / cell)];
      const at = (x, z) => {
        const [i, j] = [Math.floor((x - minX) / cell), Math.floor((z - minZ) / cell)];
        return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i;
      };
      // Left out: what moves or is taken up, what's theirs, and what's only light or sky.
      const skip = new Set();
      const whole = (node) => node && [node, ...(node.getChildMeshes?.() ?? [])].forEach((m) => skip.add(m));
      for (const item of world.items) whole(item.mesh);
      for (const door of [...world.doors, world.frontDoor, ...(world.unitDoors ?? [])]) {
        whole(door.mesh);
        whole(door.hinge);
      }
      for (const window of world.windows) whole(window.curtain?.mesh);
      whole(world.player.camera);
      for (const m of scene.meshes) if (m.parent === world.player.camera || /sky|backdrop|moon|star|rain|dust|fog|mist|tuft|glow|shaft|beam|figure|ghost|shade|mark|print/i.test(m.name)) whole(m);
      const shows = (m) => m.isEnabled() && m.isVisible && m.visibility > 0 && m.getTotalVertices() > 0 && !skip.has(m);

      const drawn = new Int32Array(w * h).fill(-1);
      const top = new Float32Array(w * h);
      const names = [];
      for (const m of scene.meshes) {
        if (!shows(m)) continue;
        const box = m.getBoundingInfo().boundingBox;
        const isMany = m.thinInstanceCount > 0;
        if (!isMany && (box.maximumWorld.y < LOW || box.minimumWorld.y > HIGH || box.maximumWorld.x < minX || box.minimumWorld.x > maxX || box.maximumWorld.z < minZ || box.minimumWorld.z > maxZ)) continue;
        const positions = m.getVerticesData("position");
        const indices = m.getIndices();
        if (!positions || !indices) continue;
        const n = positions.length / 3;
        const world3 = new Float32Array(n * 3);
        const id = names.push(m.name) - 1;
        // Trees are one mesh drawn in many places: each of those, not the one at the middle of everything that isn't drawn.
        const places = isMany ? m.thinInstanceGetWorldMatrices().map((each) => each.multiply(m.computeWorldMatrix(true)).m) : [m.computeWorldMatrix(true).m];
        for (const matrix of places) {
        if (isMany && (matrix[12] < minX - 6 || matrix[12] > maxX + 6 || matrix[14] < minZ - 6 || matrix[14] > maxZ + 6)) continue;
        for (let v = 0; v < n; v++) {
          const [x, y, z] = [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
          world3[v * 3] = x * matrix[0] + y * matrix[4] + z * matrix[8] + matrix[12];
          world3[v * 3 + 1] = x * matrix[1] + y * matrix[5] + z * matrix[9] + matrix[13];
          world3[v * 3 + 2] = x * matrix[2] + y * matrix[6] + z * matrix[10] + matrix[14];
        }
        // Every triangle, at points no further apart than half a cell.
        for (let t = 0; t < indices.length; t += 3) {
          const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3];
          const [ax, ay, az, bx, by, bz, cx, cy, cz] = [world3[a], world3[a + 1], world3[a + 2], world3[b], world3[b + 1], world3[b + 2], world3[c], world3[c + 1], world3[c + 2]];
          if (Math.max(ay, by, cy) < LOW || Math.min(ay, by, cy) > HIGH) continue;
          const longest = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - ax, cy - ay, cz - az), Math.hypot(cx - bx, cy - by, cz - bz));
          const steps = Math.min(400, Math.max(1, Math.ceil(longest / (cell / 2))));
          for (let i = 0; i <= steps; i++) {
            for (let j = 0; j <= steps - i; j++) {
              const [u, v] = [i / steps, j / steps];
              const y = ay + (by - ay) * u + (cy - ay) * v;
              if (y < LOW || y > HIGH) continue;
              const k = at(ax + (bx - ax) * u + (cx - ax) * v, az + (bz - az) * u + (cz - az) * v);
              if (k < 0) continue;
              if (drawn[k] < 0 || y > top[k]) [drawn[k], top[k]] = [id, y];
            }
          }
        }
        }
      }

      // What stops them: every box that's solid to the player, where it's as high as a body.
      const solid = new Int32Array(w * h).fill(-1);
      const solidNames = [];
      for (const m of scene.meshes) {
        if (!m.checkCollisions || !m.isEnabled() || skip.has(m)) continue;
        m.computeWorldMatrix(true);
        const { minimumWorld: lo, maximumWorld: hi } = m.getBoundingInfo().boundingBox;
        if (hi.y < LOW || lo.y > HIGH) continue;
        const id = solidNames.push(m.name) - 1;
        for (let x = Math.max(minX, lo.x); x <= Math.min(maxX, hi.x) + cell / 2; x += cell / 2) for (let z = Math.max(minZ, lo.z); z <= Math.min(maxZ, hi.z) + cell / 2; z += cell / 2) {
          const k = at(Math.min(x, hi.x), Math.min(z, hi.z));
          if (k >= 0) solid[k] = id;
        }
      }
      // Within the body's own width of the other: what's drawn that near something solid can't be walked into, and something
      // solid that near what's drawn has something to show for it.
      const near = (grid, by) => {
        const out = new Uint8Array(w * h);
        const r = Math.round(by / cell);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          if (grid[j * w + i] < 0) continue;
          for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
            if (di * di + dj * dj > r * r) continue;
            const [x, z] = [i + di, j + dj];
            if (x >= 0 && z >= 0 && x < w && z < h) out[z * w + x] = 1;
          }
        }
        return out;
      };
      // Where their feet can get to from where they stand: nowhere within their own half width of anything solid.
      const shut = near(solid, half);
      const reached = new Int8Array(w * h);
      const edge = { cells: 0, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
      {
        const from = at(world.player.position.x, world.player.position.z);
        const stack = [from];
        reached[from] = 1;
        while (stack.length) {
          const k = stack.pop();
          const [i, j] = [k % w, Math.floor(k / w)];
          if (i === 0 || j === 0 || i === w - 1 || j === h - 1) {
            edge.cells++;
            [edge.minX, edge.maxX, edge.minZ, edge.maxZ] = [Math.min(edge.minX, i), Math.max(edge.maxX, i), Math.min(edge.minZ, j), Math.max(edge.maxZ, j)];
            continue;
          }
          for (const next of [k + 1, k - 1, k + w, k - w]) {
            if (reached[next] || shut[next]) continue;
            reached[next] = 1;
            stack.push(next);
          }
        }
      }
      const walked = near(reached.map((r) => r - 1), 0.3);
      const patches = (grid, other, label) => {
        const seen = new Uint8Array(w * h);
        const list = [];
        for (let start = 0; start < w * h; start++) {
          if (grid[start] < 0 || other[start] || seen[start]) continue;
          const stack = [start];
          seen[start] = 1;
          const patch = { cells: 0, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, top: 0, of: {}, isReached: false };
          while (stack.length) {
            const k = stack.pop();
            const [i, j] = [k % w, Math.floor(k / w)];
            patch.cells++;
            if (walked[k]) patch.isReached = true;
            patch.minX = Math.min(patch.minX, i);
            patch.maxX = Math.max(patch.maxX, i);
            patch.minZ = Math.min(patch.minZ, j);
            patch.maxZ = Math.max(patch.maxZ, j);
            patch.top = Math.max(patch.top, top[k]);
            const name = label[grid[k]];
            patch.of[name] = (patch.of[name] ?? 0) + 1;
            for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
              const [x, z] = [i + di, j + dj];
              if (x < 0 || z < 0 || x >= w || z >= h) continue;
              const next = z * w + x;
              if (grid[next] < 0 || other[next] || seen[next]) continue;
              seen[next] = 1;
              stack.push(next);
            }
          }
          if (patch.cells < least || !patch.isReached) continue;
          const mid = new window.world.player.position.constructor(minX + ((patch.minX + patch.maxX + 1) / 2) * cell, 0.5, minZ + ((patch.minZ + patch.maxZ + 1) / 2) * cell);
          list.push({
            cells: patch.cells,
            x: [+(minX + patch.minX * cell).toFixed(2), +(minX + (patch.maxX + 1) * cell).toFixed(2)],
            z: [+(minZ + patch.minZ * cell).toFixed(2), +(minZ + (patch.maxZ + 1) * cell).toFixed(2)],
            top: +patch.top.toFixed(2),
            where: world.isIndoors(mid) ? world.roomAt(mid).name : "outside",
            of: Object.entries(patch.of).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, count]) => `${name} ${count}`).join(", "),
          });
        }
        return list.sort((a, b) => b.cells - a.cells);
      };
      const open = edge.cells ? { x: [minX + edge.minX * cell, minX + edge.maxX * cell], z: [minZ + edge.minZ * cell, minZ + edge.maxZ * cell], cells: edge.cells } : null;
      // Whether they can get everywhere they should: in each room, floor a person fits on that they can't get to from the
      // door (a pocket at least `POCKET` square metres, behind furniture or shut in by it), and each doorway reached or not.
      const POCKET = 0.5;
      const rooms = world.rooms.map((room) => {
        const seen = new Uint8Array(w * h);
        const pockets = [];
        let free = 0;
        let got = 0;
        const [i0, i1, j0, j1] = [Math.ceil((room.minX - minX) / cell), Math.floor((room.maxX - minX) / cell), Math.ceil((room.minZ - minZ) / cell), Math.floor((room.maxZ - minZ) / cell)];
        const inside = (i, j) => i >= i0 && i < i1 && j >= j0 && j < j1;
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
          const k = j * w + i;
          if (shut[k]) continue;
          free++;
          if (reached[k]) got++;
          if (reached[k] || seen[k]) continue;
          const stack = [k];
          seen[k] = 1;
          const pocket = { cells: 0, minX: i, maxX: i, minZ: j, maxZ: j };
          while (stack.length) {
            const c = stack.pop();
            const [ci, cj] = [c % w, Math.floor(c / w)];
            pocket.cells++;
            [pocket.minX, pocket.maxX, pocket.minZ, pocket.maxZ] = [Math.min(pocket.minX, ci), Math.max(pocket.maxX, ci), Math.min(pocket.minZ, cj), Math.max(pocket.maxZ, cj)];
            for (const [ni, nj] of [[ci + 1, cj], [ci - 1, cj], [ci, cj + 1], [ci, cj - 1]]) {
              const n = nj * w + ni;
              if (!inside(ni, nj) || shut[n] || reached[n] || seen[n]) continue;
              seen[n] = 1;
              stack.push(n);
            }
          }
          const area = pocket.cells * cell * cell;
          if (area >= POCKET) pockets.push({ area: +area.toFixed(2), x: [+(minX + pocket.minX * cell).toFixed(2), +(minX + (pocket.maxX + 1) * cell).toFixed(2)], z: [+(minZ + pocket.minZ * cell).toFixed(2), +(minZ + (pocket.maxZ + 1) * cell).toFixed(2)] });
        }
        return { name: room.name, free: +(free * cell * cell).toFixed(1), share: free ? got / free : 1, pockets };
      });
      const nearReached = (x, z, by) => {
        const r = Math.round(by / cell);
        const [ci, cj] = [Math.floor((x - minX) / cell), Math.floor((z - minZ) / cell)];
        for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
          const [i, j] = [ci + di, cj + dj];
          if (i >= 0 && i < w && j >= 0 && j < h && reached[j * w + i]) return true;
        }
        return false;
      };
      const doorways = world.house.links.map((l) => ({ between: l.rooms.map((r) => r.name).join(" / "), reached: nearReached(l.point.x, l.point.z, 0.3) }));
      // A room drawn as text, a character per 0.1 m: # solid, . reached, space shut off by being too near what's solid, o floor
      // that's free but not reached.
      let map = null;
      const mapped = mapOf && world.roomNamed(mapOf);
      if (mapped) {
        map = [];
        const step = Math.max(1, Math.round(0.1 / cell));
        for (let j = Math.floor((mapped.maxZ - minZ) / cell); j >= Math.floor((mapped.minZ - minZ) / cell); j -= step) {
          let line = "";
          for (let i = Math.floor((mapped.minX - minX) / cell); i <= Math.floor((mapped.maxX - minX) / cell); i += step) {
            const c = j * w + i;
            line += solid[c] >= 0 ? "#" : reached[c] ? "." : shut[c] ? " " : "o";
          }
          map.push(line);
        }
        map.push(`(x ${mapped.minX} to ${mapped.maxX} left to right, z ${mapped.maxZ} at the top)`);
      }
      return { through: patches(drawn, near(solid, 0.25), names), unseen: patches(solid, near(drawn, 0.3), solidNames), open, rooms, doorways, map };
    },
    { cell: Number(arg("cell", 0.05)), least: args.includes("--all") ? 1 : Number(arg("least", 4)), half: Number(arg("wide", 0.56)) / 2, mapOf: arg("map", null) },
  );
  const print = (title, list, tall) => {
    console.log(`\n${title}: ${list.length}`);
    for (const p of list) console.log(`  ${p.where.padEnd(16)} x ${p.x[0]}..${p.x[1]}  z ${p.z[0]}..${p.z[1]}${tall ? `  top ${p.top}` : ""}  (${p.cells} cells)  ${p.of}`);
  };
  print("drawn, and walked through", found.through, true);
  print("solid, with nothing to see", found.unseen, false);
  // Floor they can't get to, room by room: not a fail by itself (a gap behind a bed is meant), but anything the size of a
  // person standing, or a doorway never reached, is to be looked at.
  const cut = found.rooms.filter((r) => r.pockets.length || r.share < 0.75);
  console.log(`
floor they can't get to (pockets of ${0.5} m2 or more): ${cut.length} of ${found.rooms.length} rooms`);
  for (const r of cut) console.log(`  ${r.name.padEnd(16)} ${(r.share * 100).toFixed(0)}% of ${r.free} m2 reached${r.pockets.map((p) => `; ${p.area} m2 at x ${p.x[0]}..${p.x[1]} z ${p.z[0]}..${p.z[1]}`).join("")}`);
  const missed = found.doorways.filter((d) => !d.reached);
  console.log(missed.length ? `doorways never reached: ${missed.map((d) => d.between).join("; ")}` : `every doorway reached (${found.doorways.length})`);
  if (found.map) console.log(`\n${found.map.join("\n")}`);
  console.log("");
  console.log(found.open ? `Nothing stops them walking out to the edge of what was looked at: x ${found.open.x.map((v) => v.toFixed(1))}, z ${found.open.z.map((v) => v.toFixed(1))} (${found.open.cells} cells)` : "Shut in on every side.");
} finally {
  await game.close();
}
