// Every room of a place photographed the same way, for a pass over how things look: from one corner with its lamp lit, from
// the opposite one by flashlight alone, and the ceiling from the middle; then the outside from each side. Frames in out/tour/,
// and sheets of six (sheet-N.jpg) to look through. Needs the dev server.
//   node scripts/tour.mjs [--port 5174] [--site motel] [--weather clear] [--case 12345] [--rooms 12] [--only study,bedroom] [--overlaps] [--title]
// `--only` photographs only those rooms, and not the outside, into out/tour/<site>-only/.
// `--moon`: each room with a window by the moon alone, no lamp and no flashlight, from across the room looking at its
// window and the floor under it, and how bright each frame is, into out/tour/<site>-moon/.
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { open } from "./drive.mjs";

const arg = (name, otherwise) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? otherwise : process.argv[i + 1];
};
const site = arg("site", "house");
const out = `out/tour/${site}${process.argv.includes("--moon") ? "-moon" : arg("only", null) ? "-only" : ""}`;

// `--title`: the title after it walked out as them, their flashlight still going about in the house: twelve frames of it,
// to see that its light comes out at the windows and nowhere else. In out/tour/title/.
if (process.argv.includes("--title")) {
  const { browse } = await import("./launch.mjs");
  const dir = "out/tour/title";
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const { page, ...browser } = await browse({ args: ["--mute-audio", "--force_high_performance_gpu"], viewport: { width: 960, height: 540 } });
  await page.addInitScript(() => localStorage.setItem("under-your-voice.cases", JSON.stringify([{ number: 11111, ending: "taken", minutes: 12, calls: 2, caught: 0, found: 1, of: 3 }])));
  await page.goto(`http://localhost:5173/?case=${arg("case", 12345)}&site=${site}&weather=clear`, { waitUntil: "commit" });
  await page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 180000 });
  await page.evaluate(() => (document.getElementById("menu").style.opacity = "0"));
  const files = [];
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(2200);
    files.push(`${dir}/${String(i + 1).padStart(2, "0")}.jpg`);
    await page.screenshot({ path: files.at(-1), type: "jpeg" });
  }
  const sheet = await page.context().newPage();
  await sheet.setViewportSize({ width: 1920, height: 1120 });
  for (let i = 0; i < files.length; i += 6) {
    const cells = files.slice(i, i + 6).map((f) => `<img src="data:image/jpeg;base64,${readFileSync(f).toString("base64")}">`);
    await sheet.setContent(`<body style="margin:0;background:#000;display:grid;align-content:start;grid-template-columns:repeat(3,640px)">${cells.join("")}<style>img{width:640px;height:360px;display:block}</style></body>`);
    await sheet.screenshot({ path: `${dir}/sheet-${i / 6 + 1}.jpg`, type: "jpeg", quality: 85, clip: { x: 0, y: 0, width: 1920, height: 720 } });
  }
  await (browser.close ?? browser.browser?.close)?.call(browser.browser ?? browser);
  process.exit(0);
}
const game = await open({ port: Number(arg("port", 5173)), query: `site=${site}&weather=${arg("weather", "clear")}&rooms=${arg("rooms", "12")}`, caseNumber: Number(arg("case", 12345)), width: 960, height: 540 });
// `--overlaps`: no frames. Flat faces of drawn things that lie in one another, the same way up at the same height, which
// flicker as the eye moves: where, how much, and which meshes.
if (process.argv.includes("--overlaps")) {
  const found = await game.run(() => {
    const CELL = 0.1;
    const seen = new Map();
    const hits = new Map();
    for (const mesh of window.scene.meshes) {
      if (!mesh.isEnabled() || !mesh.isVisible || mesh.visibility === 0 || !mesh.getTotalVertices() || !mesh.material) continue;
      if (mesh.material.alpha < 1 || mesh.material.opacityTexture || mesh.material.alphaMode === 1 || mesh.material.diffuseTexture?.hasAlpha) continue;
      const data = mesh.getVerticesData("position");
      const indices = mesh.getIndices();
      if (!data || !indices) continue;
      const m = mesh.computeWorldMatrix(true).m;
      const at = (i) => [data[3 * i] * m[0] + data[3 * i + 1] * m[4] + data[3 * i + 2] * m[8] + m[12], data[3 * i] * m[1] + data[3 * i + 1] * m[5] + data[3 * i + 2] * m[9] + m[13], data[3 * i] * m[2] + data[3 * i + 1] * m[6] + data[3 * i + 2] * m[10] + m[14]];
      for (let t = 0; t < indices.length; t += 3) {
        const [a, b, c] = [at(indices[t]), at(indices[t + 1]), at(indices[t + 2])];
        if (Math.abs(a[1] - b[1]) > 2e-4 || Math.abs(a[1] - c[1]) > 2e-4) continue;
        const up = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]) > 0 ? 1 : -1;
        const level = `${Math.round(a[1] * 2000)}:${up}`;
        const [x1, x2, z1, z2] = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0]), Math.min(a[2], b[2], c[2]), Math.max(a[2], b[2], c[2])];
        if (Math.abs(x1) > 60 || Math.abs(z1) > 60) continue;
        const side = (p, q, x, z) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]);
        for (let i = Math.ceil(x1 / CELL - 0.5); (i + 0.5) * CELL < x2; i++)
          for (let j = Math.ceil(z1 / CELL - 0.5); (j + 0.5) * CELL < z2; j++) {
            const [x, z] = [(i + 0.5) * CELL + 0.013, (j + 0.5) * CELL + 0.017];
            const [d1, d2, d3] = [side(a, b, x, z), side(b, c, x, z), side(c, a, x, z)];
            if (!((d1 > 0 && d2 > 0 && d3 > 0) || (d1 < 0 && d2 < 0 && d3 < 0))) continue;
            const key = `${level}:${i}:${j}`;
            const first = seen.get(key);
            if (first === undefined) seen.set(key, mesh.name);
            else {
              const pair = `y ${(a[1]).toFixed(3)} ${up > 0 ? "up" : "down"}: ${[first, mesh.name].sort().join(" + ")}`;
              const h = hits.get(pair) ?? { cells: 0, x1: Infinity, x2: -Infinity, z1: Infinity, z2: -Infinity };
              h.cells++;
              [h.x1, h.x2, h.z1, h.z2] = [Math.min(h.x1, x), Math.max(h.x2, x), Math.min(h.z1, z), Math.max(h.z2, z)];
              hits.set(pair, h);
            }
          }
      }
    }
    return [...hits].sort((p, q) => q[1].cells - p[1].cells).map(([pair, h]) => `${(h.cells * CELL * CELL).toFixed(2)} m2  ${pair}  x ${h.x1.toFixed(1)}..${h.x2.toFixed(1)} z ${h.z1.toFixed(1)}..${h.z2.toFixed(1)}`);
  });
  console.log(found.length ? found.join(String.fromCharCode(10)) : "no flat faces lie in one another");
  await game.close();
  process.exit(0);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const only = arg("only", null)?.split(",");
const rooms = (await game.run(() => window.world.rooms.map((r) => r.name))).filter((r) => !only || only.includes(r));
let n = 0;
// A frame that comes out all black was taken before the picture had settled (a lamp still warming, the exposure still
// opening): it's taken again once, after a wait, and named if it's still black.
const BLACK = 0.002;
const shot = async (what) => {
  const path = `${out}/${String(++n).padStart(2, "0")}-${what.replace(/\W+/g, "-")}.jpg`;
  if ((await game.sample()).brightness < BLACK) {
    await game.page.waitForTimeout(3000);
    if ((await game.sample()).brightness < BLACK) console.log(`black: ${what}`);
  }
  await game.shot(path);
};
const lamp = (room, on) => game.run(({ room, on }) => window.world.rooms.find((r) => r.name === room).setLit(on), { room, on });
// By the key, as a player does: the light itself follows the switch only through that.
const torch = async (on) => {
  if ((await game.run(() => window.world.player.flashlightOn)) !== on) await game.press("f");
};
if (process.argv.includes("--moon")) {
  await torch(false);
  const windows = await game.run(() => window.world.house.windows.map((w) => ({ room: w.room.name, x: w.x, z: w.z })));
  const done = new Set();
  for (const w of windows) {
    if (done.has(w.room) || !rooms.includes(w.room)) continue;
    done.add(w.room);
    const r = await game.room(w.room);
    const [cx, cz] = [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];
    const [x, z] = [cx - (w.x - cx) * 0.6, cz - (w.z - cz) * 0.6];
    await game.place({ x, z, yaw: Math.atan2(w.x - x, w.z - z), pitch: 0.3 });
    await game.page.waitForTimeout(5000);
    const { brightness, exposure } = await game.sample();
    console.log(`${w.room.padEnd(14)} brightness ${brightness.toFixed(4)}  exposure ${exposure.toFixed(2)}`);
    await shot(`${w.room}-moon`);
  }
  rooms.length = 0;
}
// A corner's spot moved toward the middle until nothing solid is within a body's width of it: put at a fixed share of the
// room, one frame in six was from inside a wardrobe or with a rack against the lens.
const clear = (room, at) =>
  game.run(({ room, at }) => {
    const r = window.world.rooms.find((r) => r.name === room);
    const solids = window.world.house.solids;
    for (let t = 0; t <= 1; t += 0.05) {
      const [u, v] = [at[0] + (0.5 - at[0]) * t, at[1] + (0.5 - at[1]) * t];
      const [x, z] = [r.minX + (r.maxX - r.minX) * u, r.minZ + (r.maxZ - r.minZ) * v];
      const near = solids.some((m) => {
        const { minimumWorld: lo, maximumWorld: hi } = m.getBoundingInfo().boundingBox;
        return hi.y > 0.3 && lo.y < 1.7 && x > lo.x - 0.4 && x < hi.x + 0.4 && z > lo.z - 0.4 && z < hi.z + 0.4;
      });
      if (!near) return [u, v];
    }
    return at;
  }, { room, at });
for (const room of rooms) {
  await lamp(room, true);
  await torch(false);
  await game.place({ room, at: await clear(room, [0.12, 0.12]), face: [0.8, 0.8], pitch: 0.12 });
  await game.page.waitForTimeout(2200);
  await shot(`${room}-lamp`);
  await lamp(room, false);
  await torch(true);
  await game.place({ room, at: await clear(room, [0.88, 0.88]), face: [0.2, 0.2], pitch: 0.12 });
  await game.page.waitForTimeout(2500);
  await shot(`${room}-torch`);
  await game.place({ room, at: [0.5, 0.5], face: [0.9, 0.6], pitch: -1.05 });
  await game.page.waitForTimeout(1200);
  await shot(`${room}-ceiling`);
}
// The outside, from each side, by the moon and then with their light on it.
const box = await game.run(() => {
  const r = window.world.rooms;
  return { x1: Math.min(...r.map((q) => q.minX)), x2: Math.max(...r.map((q) => q.maxX)), z1: Math.min(...r.map((q) => q.minZ)), z2: Math.max(...r.map((q) => q.maxZ)) };
});
const [cx, cz] = [(box.x1 + box.x2) / 2, (box.z1 + box.z2) / 2];
await torch(false);
// Each outside spot moved further out, away from the middle, until nothing solid is within a body's width of the lens: a fixed
// spot 9 m out can fall in whatever stands in the yard.
const outFrom = (x, z) =>
  game.run(({ x, z, cx, cz }) => {
    const solids = window.world.house.solids;
    const [dx, dz] = [x - cx, z - cz].map((v) => v / Math.hypot(x - cx, z - cz));
    for (let d = 0; d <= 8; d += 0.5) {
      const [px, pz] = [x + dx * d, z + dz * d];
      const near = solids.some((m) => {
        const { minimumWorld: lo, maximumWorld: hi } = m.getBoundingInfo().boundingBox;
        return hi.y > 0.3 && lo.y < 1.9 && px > lo.x - 0.6 && px < hi.x + 0.6 && pz > lo.z - 0.6 && pz < hi.z + 0.6;
      });
      if (!near) return [px, pz];
    }
    return [x, z];
  }, { x, z, cx, cz });
for (const [name, x0, z0] of only || process.argv.includes("--moon") ? [] : [["front", cx, box.z1 - 9], ["back", cx, box.z2 + 9], ["west", box.x1 - 9, cz], ["east", box.x2 + 9, cz], ["front-near", cx - 3, box.z1 - 3.5]]) {
  const [x, z] = await outFrom(x0, z0);
  await game.place({ x, z, yaw: Math.atan2(cx - x, cz - z), pitch: -0.08 });
  await game.page.waitForTimeout(2500);
  await shot(`outside-${name}`);
}
const problems = await game.problems();

// Sheets of six, to be looked through.
const files = readdirSync(out).filter((f) => /^\d/.test(f)).sort();
const sheet = await game.page.context().newPage();
for (let i = 0; i < files.length; i += 6) {
  const cells = files.slice(i, i + 6).map((f) => `<figure><img src="data:image/jpeg;base64,${readFileSync(resolve(out, f)).toString("base64")}"><figcaption>${f}</figcaption></figure>`);
  await sheet.setViewportSize({ width: 1920, height: 1120 });
  await sheet.setContent(`<body style="margin:0;background:#000;display:grid;align-content:start;grid-template-columns:repeat(3,640px);font:14px monospace;color:#cc8">${cells.join("")}<style>figure{margin:0}img{width:640px;height:360px;display:block}figcaption{height:20px}</style></body>`);
  await sheet.waitForLoadState("load");
  await sheet.screenshot({ path: `${out}/sheet-${String(i / 6 + 1).padStart(2, "0")}.jpg`, type: "jpeg", quality: 82, clip: { x: 0, y: 0, width: 1920, height: 760 } });
}
await game.close();
console.log(`${files.length} frames of ${rooms.length} rooms in ${out}/${problems.length ? `\n  ${problems.join("\n  ")}` : ""}`);
