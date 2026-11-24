import type { Room, RoomName } from "./house";
import type { Kit, Vec } from "./kit";
import { MARK, shade } from "./textures";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

const HEIGHT = 2.7;
const DOOR_TOP = 2.22;
const DARK = "#2a1d14";
const BONE = "#8d8672";

/** What years of nobody have done to every room. It's the house's, and says nothing about the ghost. Nothing here is in the way. */
export function decay(rooms: Record<RoomName, Room>, kits: Map<Room, Kit>) {
  for (const room of Object.values(rooms)) {
    const k = kits.get(room)!;
    strands(k, room, 9);
    if (["hallway", "back hall", "living room", "bedroom"].includes(room.name)) peel(k, room, 7, { hallway: "#6f6c58", "back hall": "#57534a", "living room": "#74604a", bedroom: "#7c6e68" }[room.name as string]!);
    for (let i = 0; i < 3; i++) k.place([rand(room.minX + 0.6, room.maxX - 0.6), HEIGHT - 0.003 - i * 0.0006, rand(room.minZ + 0.6, room.maxZ - 0.6)], 0, () => k.picture("mark", pick([MARK.crack, MARK.mold, MARK.ring]), [0, 0, 0], 1.1, 1.1), Math.PI / 2);
  }

  hole(kits.get(rooms["back hall"])!, -3.9, 6.1, 0.42);
  hole(kits.get(rooms["living room"])!, 5.5, 4.0, 0.5);
  hole(kits.get(rooms.study)!, -2.0, 1.3, 0.45);
  hole(kits.get(rooms.bedroom)!, -6.1, 9.3, 0.5);
  hole(kits.get(rooms["utility room"])!, -0.3, 7.7, 0.28);

  // Leaves blown in under the front door.
  const hall = kits.get(rooms.hallway)!;
  for (let i = 0; i < 46; i++) leaf(hall, rand(-0.9, 0.9), 0.1 + Math.abs(rand(-1, 1) * rand(0, 1)) * 2);
  candles(hall, [0.8, 0.9, 4.62]);

  // A stag, in the study. It's been there longer than anyone.
  const study = kits.get(rooms.study)!;
  study.place([-2.35, 1.95, rooms.study.maxZ], Math.PI, () => stag(study));

  const bedroom = kits.get(rooms.bedroom)!;
  // Above the bed. It's slipped.
  bedroom.place([rooms.bedroom.minX, 1.72, 7.4], Math.PI / 2, () => {
    bedroom.box("wood", [-0.025, -0.24, 0], [0.025, 0.2, 0.02], DARK);
    bedroom.box("wood", [-0.14, 0.04, 0.001], [0.14, 0.09, 0.021], DARK);
  }, 0, rand(0.1, 0.35));
  // Three on the dresser, looking at the pillow.
  for (const [x, tall] of [[-7.5, 0.26], [-7.33, 0.2], [-7.05, 0.23]]) bedroom.place([x, 0.9, 9.86], Math.PI + rand(0.2, 0.5), () => doll(bedroom, tall));

  const kitchen = kits.get(rooms.kitchen)!;
  for (const [x, z, drop] of [[1.75, 8.35, 0.62], [2.05, 8.75, 0.5], [1.65, 9.05, 0.7]]) hook(kitchen, x, z, drop);
  // Flies, where there was something.
  for (let i = 0; i < 40; i++) kitchen.ball("matte", [6.1 + rand(-0.25, 0.2), 0.903, 7.2 + rand(-1, 1)], [0.007, 0.004, 0.005], "#0a0908");

  // Over the side of the tub, and long.
  const bath = kits.get(rooms.bathroom)!;
  for (let i = 0; i < 34; i++) {
    const [x, end] = [-3.45 + rand(-0.13, 0.13), rand(0.03, 0.34)];
    let from: Vec = [x, 0.35, 9.62];
    for (const [y, z, sway] of [[0.6, 9.5, 0.01], [0.628, 9.39, 0.015], [0.5, 9.375, 0.02], [end, 9.36, 0.045]]) {
      const to: Vec = [x + rand(-sway, sway), y, z];
      bath.rod("shiny", from, to, 0.0045, "#070605", 0.004, 4);
      from = to;
    }
  }

  const utility = kits.get(rooms["utility room"])!;
  for (let i = 0; i < 4; i++) {
    let from: Vec = [-0.35 + i * 0.07, HEIGHT, 7.7 + rand(-0.1, 0.1)];
    for (let y = HEIGHT - 0.15; y > 2.0 + i * 0.1; y -= 0.15) {
      const to: Vec = [from[0] + rand(-0.04, 0.04), y, from[2] + rand(-0.04, 0.04)];
      utility.rod("shiny", from, to, 0.009, pick(["#1a1a1c", "#3a1512", "#22262b"]), 0.009, 4);
      from = to;
    }
  }

  const living = kits.get(rooms["living room"])!;
  candles(living, [3.95, 0.45, 2.55]);
  // Pulled out of the sofa.
  for (let i = 0; i < 9; i++) living.ball("cloth", [5.75 + rand(-0.12, 0.12), 0.44 + rand(0, 0.04), 1.85 + rand(-0.16, 0.16)], [rand(0.06, 0.13), rand(0.04, 0.07), rand(0.06, 0.13)], "#85806f");
}

/** Cobweb hung between high places, sagging. */
function strands(k: Kit, room: Room, count: number) {
  for (let i = 0; i < count; i++) {
    const alongX = Math.random() < 0.5;
    const corner = Math.random() < 0.6;
    const edge = (min: number, max: number) => (Math.random() < 0.5 ? min + 0.01 : max - 0.01);
    const x = corner ? edge(room.minX, room.maxX) : rand(room.minX, room.maxX);
    const z = corner ? edge(room.minZ, room.maxZ) : rand(room.minZ, room.maxZ);
    const span = rand(0.4, 1.1);
    const [x2, z2] = alongX ? [x + (x > (room.minX + room.maxX) / 2 ? -span : span), z] : [x, z + (z > (room.minZ + room.maxZ) / 2 ? -span : span)];
    const [y1, y2, sag] = [rand(2.3, HEIGHT), HEIGHT - 0.01, rand(0.05, 0.22)];
    let from: Vec = [x, y1, z];
    for (let t = 0.2; t <= 1.001; t += 0.2) {
      const to: Vec = [x + (x2 - x) * t, y1 + (y2 - y1) * t - sag * Math.sin(Math.PI * t), z + (z2 - z) * t];
      k.rod("matte", from, to, 0.004, "#6a6963", 0.004, 3);
      from = to;
    }
    // A thread come loose, with dust on it.
    const loose = rand(0.1, 0.4);
    k.rod("matte", [from[0], HEIGHT, from[2]], [from[0] + rand(-0.03, 0.03), HEIGHT - loose, from[2] + rand(-0.03, 0.03)], 0.004, "#6a6963", 0.006, 3);
  }
}

/** Strips of wallpaper come away from the top, and curling. Above the doors and most of the furniture. */
function peel(k: Kit, room: Room, count: number, color: string) {
  for (let i = 0; i < count; i++) {
    const side = pick(["south", "north", "west", "east"] as const);
    const alongX = side === "south" || side === "north";
    const at = alongX ? rand(room.minX + 0.3, room.maxX - 0.3) : rand(room.minZ + 0.3, room.maxZ - 0.3);
    const face = { south: room.minZ, north: room.maxZ, west: room.minX, east: room.maxX }[side];
    const yaw = { south: 0, north: Math.PI, west: Math.PI / 2, east: -Math.PI / 2 }[side];
    const [w, length, curl] = [rand(0.08, 0.22), rand(0.16, HEIGHT - 0.1 - DOOR_TOP), rand(0.06, 0.16)];
    k.place(alongX ? [at, 0, face] : [face, 0, at], yaw, () => {
      const rows = Array.from({ length: 7 }, (_, r) => {
        const t = r / 6;
        const out = 0.012 + curl * t * t;
        const y = HEIGHT - 0.1 - length * t + curl * 0.5 * t * t * t;
        return Array.from({ length: 4 }, (_, j): Vec => [(j / 3 - 0.5) * w * (1 - 0.35 * t), y + rand(-0.006, 0.006), out + (j === 1 || j === 2 ? 0.006 : 0)]);
      });
      k.surface("cloth", rows, shade(color, rand(0.7, 1)));
    });
  }
}

/** Where the ceiling has come down: laths behind it, and the plaster on the floor. */
function hole(k: Kit, x: number, z: number, size: number) {
  const edge = Array.from({ length: 13 }, (_, i): [number, number] => {
    const a = (i / 13) * Math.PI * 2;
    const r = size * rand(0.6, 1.1);
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
  k.place([x, HEIGHT - 0.004, z], 0, () => k.polygon("matte", edge, "#050403"), Math.PI / 2);
  for (let i = -2; i <= 2; i++) {
    const half = Math.sqrt(Math.max(0, 1 - (i / 2.8) ** 2)) * size * 0.75;
    if (Math.random() < 0.8) k.place([x, HEIGHT - 0.02, z + (i / 2.8) * size], rand(-0.05, 0.05), () => k.box("wood", [-half, 0, -0.018], [half * rand(0.3, 1), 0.01, 0.018], "#3a3024"), 0, rand(-0.08, 0.08));
  }
  for (const [ex, ez] of edge) if (Math.random() < 0.5) k.place([x + ex * 0.95, HEIGHT - 0.03, z + ez * 0.95], rand(0, 6), () => k.box("matte", [-0.07, 0, -0.05], [0.07, 0.02, 0.05], "#7c786d"), rand(0.1, 0.5));
  for (let i = 0; i < 18; i++) {
    const [a, r, s] = [rand(0, 6.3), size * 1.1 * Math.sqrt(Math.random()), rand(0.015, 0.07)];
    k.place([x + Math.sin(a) * r, 0.012, z + Math.cos(a) * r], rand(0, 6), () => k.box("matte", [-s, 0, -s * 0.7], [s, s * rand(0.2, 0.5), s * 0.7], shade("#7c786d", rand(0.7, 1))), rand(-0.3, 0.3), rand(-0.3, 0.3));
  }
}

function leaf(k: Kit, x: number, z: number) {
  const s = rand(0.015, 0.035);
  k.place([x, rand(0.014, 0.022), z], rand(0, 6), () => k.polygon("cloth", [[-s, 0], [0, -s * 0.6], [s * 1.3, 0], [0, s * 0.6]], pick(["#3a2c18", "#2d2415", "#4a3519"])), Math.PI / 2 + rand(-0.4, 0.4), rand(-0.3, 0.3));
}

/** Burnt down, in their own wax. */
function candles(k: Kit, [x, y, z]: Vec) {
  for (let i = 0; i < 4; i++) {
    const [cx, cz, tall] = [x + rand(-0.07, 0.07), z + rand(-0.07, 0.07), rand(0.02, 0.11)];
    k.cylinder("matte", [cx, y, cz], 0.006, rand(0.06, 0.09), "#8d8468", 0.04);
    k.cylinder("matte", [cx, y, cz], tall, 0.032, "#948b70", 0.026);
    k.rod("matte", [cx, y + tall, cz], [cx + 0.003, y + tall + 0.012, cz], 0.003, "#0b0a09", 0.003, 4);
  }
}

/** Looking down into the room, along +z. */
function stag(k: Kit) {
  const hide = "#4a3a2a";
  k.box("wood", [-0.16, -0.24, 0], [0.16, 0.16, 0.03], DARK);
  k.rod("cloth", [0, -0.12, 0.02], [0, 0.06, 0.2], 0.2, hide, 0.13);
  k.place([0, 0.1, 0.22], 0, () => {
    k.ball("cloth", [0, 0, 0.02], [0.14, 0.15, 0.2], hide);
    k.rod("cloth", [0, -0.01, 0.06], [0, -0.08, 0.26], 0.11, hide, 0.06);
    k.ball("shiny", [0, -0.085, 0.275], [0.055, 0.04, 0.03], "#0c0a09");
    for (const side of [-1, 1]) {
      k.ball("shiny", [side * 0.062, 0.02, 0.07], 0.03, "#050404");
      k.ball("cloth", [side * 0.12, 0.05, -0.03], [0.12, 0.05, 0.03], hide);
      let from: Vec = [side * 0.04, 0.07, 0];
      for (let i = 0; i < 5; i++) {
        const to: Vec = [side * (0.1 + i * 0.075), 0.16 + i * 0.085, -0.04 + i * 0.012];
        k.rod("matte", from, to, 0.026 - i * 0.003, BONE, 0.023 - i * 0.003, 6);
        if (i > 0 && !(side > 0 && i === 3)) k.rod("matte", to, [to[0] - side * 0.015, to[1] + 0.13 - i * 0.012, to[2] + 0.09], 0.017, BONE, 0.004, 6);
        from = to;
      }
    }
  }, 0.25);
}

function doll(k: Kit, tall: number) {
  k.cylinder("cloth", [0, 0, 0], tall * 0.6, tall * 0.55, pick(["#2d3340", "#40302f", "#3a3a2c"]), tall * 0.18);
  k.ball("matte", [0, tall * 0.76, 0], [tall * 0.32, tall * 0.38, tall * 0.32], "#a39786");
  k.ball("cloth", [0, tall * 0.84, -tall * 0.05], [tall * 0.37, tall * 0.34, tall * 0.34], pick(["#17110c", "#2d2013", "#4a3b24"]));
  for (const x of [-1, 1]) {
    k.ball("shiny", [x * tall * 0.07, tall * 0.78, tall * 0.148], [tall * 0.07, tall * 0.07, tall * 0.03], "#030303");
    k.rod("matte", [x * tall * 0.1, tall * 0.55, 0], [x * tall * 0.3, tall * 0.28, tall * 0.1], tall * 0.08, "#a39786", tall * 0.06, 6);
  }
}

/** A chain with a hook on the end. */
function hook(k: Kit, x: number, z: number, drop: number) {
  for (let y = HEIGHT; y > HEIGHT - drop; y -= 0.045) {
    const turned = Math.round((HEIGHT - y) / 0.045) % 2;
    for (const side of [-0.009, 0.009]) k.rod("shiny", [x + (turned ? side : 0), y, z + (turned ? 0 : side)], [x + (turned ? side : 0), y - 0.05, z + (turned ? 0 : side)], 0.006, "#3a3432", 0.006, 4);
  }
  const base = HEIGHT - drop;
  let from: Vec = [x, base, z];
  for (let i = 1; i <= 7; i++) {
    const a = (i / 7) * Math.PI * 1.35;
    const to: Vec = [x + 0.05 - Math.cos(a) * 0.05, base - 0.07 - Math.sin(a) * 0.05, z];
    k.rod("shiny", from, to, 0.014, "#4a4340", 0.013 - i * 0.0012, 5);
    from = to;
  }
}
