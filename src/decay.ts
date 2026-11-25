import type { Room, RoomName, Rooms } from "./house";
import type { Kit, Vec } from "./kit";
import { MARK, shade } from "./textures";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

const HEIGHT = 2.7;
const DOOR_TOP = 2.22;
const DARK = "#2a1d14";
const BONE = "#8d8672";
/** The back of each room's wallpaper, where it has any. */
const PAPERS: Partial<Record<RoomName, string>> = {
  hallway: "#6f6c58",
  "back hall": "#57534a",
  passage: "#565344",
  "living room": "#74604a",
  "dining room": "#5c3a34",
  bedroom: "#7c6e68",
  "spare room": "#616a6b",
  "sewing room": "#6a6956",
};

/** What years of nobody have done to every room. It's the house's, and says nothing about the ghost. Nothing here is in the way. */
export function decay(rooms: Rooms, kits: Map<Room, Kit>) {
  for (const room of Object.values(rooms)) {
    const k = kits.get(room)!;
    if (room.name in PAPERS) peel(k, room, 7, PAPERS[room.name]!);
    for (let i = 0; i < 3; i++) k.place([rand(room.minX + 0.6, room.maxX - 0.6), HEIGHT - 0.003 - i * 0.0006, rand(room.minZ + 0.6, room.maxZ - 0.6)], 0, () => k.picture("mark", pick([MARK.crack, MARK.mold, MARK.ring]), [0, 0, 0], 1.1, 1.1), Math.PI / 2);
  }

  hole(kits.get(rooms["back hall"])!, -3.9, 6.1, 0.42);
  hole(kits.get(rooms["living room"])!, 5.5, 4.0, 0.5);
  hole(kits.get(rooms.study)!, -2.0, 1.3, 0.45);
  hole(kits.get(rooms.bedroom)!, -6.1, 9.3, 0.5);
  if (rooms["spare room"]) hole(kits.get(rooms["spare room"])!, -2.1, 14, 0.4);
  if (rooms["dining room"]) hole(kits.get(rooms["dining room"])!, 3.9, 11, 0.34);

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
  for (const [x, z, drop] of [[2.65, 8.6, 0.62], [3.05, 8.85, 0.5], [2.75, 9.25, 0.7]]) hook(kitchen, x, z, drop);
  // Flies, where there was something.
  for (let i = 0; i < 40; i++) kitchen.place([6.1 + rand(-0.25, 0.2), 0.901, 7.2 + rand(-1, 1)], rand(0, 3), () => kitchen.box("matte", [-0.0035, 0, -0.0025], [0.0035, 0.004, 0.0025], "#0a0908"));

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

  if (rooms["utility room"]) {
    const utility = kits.get(rooms["utility room"])!;
    hole(utility, 2, 11.5, 0.28);
    for (let i = 0; i < 4; i++) {
      let from: Vec = [1.9 + i * 0.07, HEIGHT, 11.5 + rand(-0.1, 0.1)];
      for (let y = HEIGHT - 0.15; y > 2.0 + i * 0.1; y -= 0.15) {
        const to: Vec = [from[0] + rand(-0.04, 0.04), y, from[2] + rand(-0.04, 0.04)];
        utility.rod("shiny", from, to, 0.009, pick(["#1a1a1c", "#3a1512", "#22262b"]), 0.009, 4);
        from = to;
      }
    }
  }

  const living = kits.get(rooms["living room"])!;
  candles(living, [3.95, 0.45, 2.55]);
  // The sofa's been slit, and the horsehair is coming out.
  for (let i = 0; i < 46; i++) {
    const [x, z, a] = [5.75 + rand(-0.14, 0.14), 1.85 + rand(-0.2, 0.2), rand(0, 6.3)];
    living.rod("cloth", [x, 0.43, z], [x + Math.sin(a) * 0.07, 0.44 + rand(0, 0.05), z + Math.cos(a) * 0.07], 0.007, pick(["#3a3024", "#4a3f30", "#2a231a"]), 0.003, 4);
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

/** China head, stuffed body. The hair's coming out, and one of them may have lost an eye. */
export function doll(k: Kit, u: number, dress = pick(["#2d3340", "#40302f", "#3a3a2c", "#4a4438"])) {
  const china = "#a89c8a";
  k.drape([[u * 0.6, u * 0.07, u * 0.055, 0], [u * 0.52, u * 0.12, u * 0.085, 0.001], [u * 0.36, u * 0.1, u * 0.085, 0.002], [u * 0.16, u * 0.2, u * 0.17, u * 0.02], [0.002, u * 0.27, u * 0.23, u * 0.03]], dress, 9);
  k.drape([[u * 0.61, u * 0.055, u * 0.05, 0], [u * 0.57, u * 0.1, u * 0.08, u * 0.012]], "#8d8676", 13);
  for (const side of [-1, 1]) {
    k.rod("cloth", [side * u * 0.1, u * 0.55, 0], [side * u * 0.2, u * 0.36, u * 0.05], u * 0.085, dress, u * 0.07, 8);
    k.rod("matte", [side * u * 0.2, u * 0.37, u * 0.05], [side * u * 0.19, u * 0.24, u * 0.13], u * 0.05, china, u * 0.04, 8);
    k.ball("matte", [side * u * 0.19, u * 0.22, u * 0.14], u * 0.06, china);
  }
  k.place([0, u * 0.61, 0], 0, () => {
    k.cylinder("matte", [0, -0.01, 0], u * 0.07, u * 0.075, china);
    k.ball("matte", [0, u * 0.17, 0], [u * 0.235, u * 0.275, u * 0.25], china);
    k.ball("matte", [0, u * 0.095, u * 0.06], [u * 0.13, u * 0.11, u * 0.12], china);
    for (const side of [-1, 1]) {
      k.ball("matte", [side * u * 0.052, u * 0.175, u * 0.098], [u * 0.066, u * 0.05, u * 0.04], "#231913");
      if (side > 0 || Math.random() < 0.5) k.ball("shiny", [side * u * 0.052, u * 0.175, u * 0.106], [u * 0.042, u * 0.036, u * 0.034], "#0a0808");
      k.ball("matte", [side * u * 0.075, u * 0.12, u * 0.085], [u * 0.05, u * 0.035, u * 0.03], "#8a6a5c");
    }
    k.ball("matte", [0, u * 0.145, u * 0.122], [u * 0.026, u * 0.04, u * 0.03], china);
    k.ball("matte", [0, u * 0.09, u * 0.117], [u * 0.045, u * 0.018, u * 0.015], "#4a2420");
    // A crack across the face.
    k.rod("matte", [-u * 0.05, u * 0.26, u * 0.07], [-u * 0.015, u * 0.2, u * 0.114], u * 0.007, "#1a1410", u * 0.005, 4);
    k.rod("matte", [-u * 0.015, u * 0.2, u * 0.114], [-u * 0.06, u * 0.13, u * 0.1], u * 0.006, "#1a1410", u * 0.003, 4);
    const hair = pick(["#17110c", "#2d2013", "#4a3b24"]);
    for (let i = 0; i < 40; i++) {
      const a = rand(0.75, 5.5);
      const [sx, sz] = [Math.sin(a) * u * 0.115, Math.cos(a) * u * 0.12];
      k.rod("cloth", [sx * 0.45, u * 0.3, sz * 0.45], [sx * 1.1, u * rand(0.17, 0.23), sz * 1.1], u * 0.035, hair, u * 0.025, 5);
      if (Math.random() < 0.7) k.rod("cloth", [sx * 1.1, u * 0.2, sz * 1.1], [sx * 1.25 + rand(-0.01, 0.01), u * rand(-0.08, 0.08), sz * 1.2], u * 0.028, hair, u * 0.012, 5);
    }
  }, rand(-0.1, 0.15), rand(-0.3, 0.3));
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
