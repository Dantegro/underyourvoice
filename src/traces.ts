import { Color3, MeshBuilder, StandardMaterial, Vector3 } from "@babylonjs/core";
import type { Room } from "./house";
import type { Kit } from "./kit";
import type { Happening, Household, Past } from "./past";
import { Scene, shards } from "./signs";
import { ART, drawTexture, MARK, shade } from "./textures";
import type { World } from "./world";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

const METAL = "#6d7073";
const WHITE = "#a8a597";
const DARK = "#3a281c";

/** Puts what's left of the past in the house: who lived there, what happened and where, and something written about it. */
export function leaveTraces(world: World, past: Past) {
  const s = new Scene(world);
  HOMES[past.household](s);
  EVENTS[past.happening](s, past.place);
  hangCalendar(s, past);

  // Never where it happened, so that they don't point to it.
  const elsewhere = world.rooms.filter((r) => r !== past.place).sort(() => Math.random() - 0.5);
  const hang = (draw: (c: CanvasRenderingContext2D) => void) => elsewhere.some((room, i) => pinUp(s, room, draw) && elsewhere.splice(i, 1));
  hang((c) => drawCutting(c, past));
  hang((c) => drawPage(c, past));
}

// ---- Written things ----

const SHEET = { width: 512, height: 640 };

/** A sheet of its own, stuck to a wall at reading height. */
function pinUp(s: Scene, room: Room, draw: (c: CanvasRenderingContext2D) => void) {
  return s.onWall(room, 0.4, 0.5, 1.5, (k) => {
    k.place([0, 1.5, 0], 0, () => addSheet(s, room, k, 0.32, 0.4, draw), 0, rand(-0.06, 0.06));
  }, { inReach: true });
}

function addSheet(s: Scene, room: Room, k: Kit, width: number, height: number, draw: (c: CanvasRenderingContext2D) => void, out = 0.004) {
  const { scene } = s.world;
  const mat = new StandardMaterial("sheet", scene);
  mat.diffuseTexture = drawTexture(scene, "sheet", SHEET.width, SHEET.height, (c) => draw(c));
  mat.specularColor = Color3.Black();
  const mesh = MeshBuilder.CreatePlane("sheet", { width, height }, scene);
  mesh.material = mat;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  room.light.includedOnlyMeshes.push(mesh);
  // Planes face -z.
  k.place([0, 0, out + 0.002], Math.PI, () => k.pose(mesh));
  k.box("matte", [-width / 2, -height / 2, out - 0.003], [width / 2, height / 2, out], "#8a836f");
}

function paper(c: CanvasRenderingContext2D, color: string) {
  c.fillStyle = color;
  c.fillRect(0, 0, SHEET.width, SHEET.height);
  for (let i = 0; i < 26; i++) {
    const [x, y, r] = [rand(0, SHEET.width), rand(0, SHEET.height), rand(30, 150)];
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(58,40,16,${rand(0.05, 0.2)})`);
    g.addColorStop(1, "rgba(58,40,16,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, SHEET.width, SHEET.height);
  }
}

function drawCutting(c: CanvasRenderingContext2D, past: Past) {
  paper(c, "#b5ab92");
  c.fillStyle = "#1c1814";
  c.textAlign = "center";
  c.font = "italic 28px Georgia, serif";
  c.fillText(String(past.year), SHEET.width / 2, 48);
  c.fillRect(30, 62, SHEET.width - 60, 3);
  c.font = "bold 52px Georgia, serif";
  // Headlines wrap to the width.
  let line = "";
  let y = 122;
  for (const word of [...past.headline.split(" "), ""]) {
    const longer = line ? `${line} ${word}` : word;
    if (word && c.measureText(longer).width < SHEET.width - 60) {
      line = longer;
      continue;
    }
    c.fillText(line, SHEET.width / 2, y);
    line = word;
    y += 56;
  }
  c.fillStyle = "#3b352c";
  c.fillRect(40, y - 20, 200, 180);
  c.fillStyle = "#57503f";
  for (const x of [40, 272]) for (let row = y - 20 + (x < 100 ? 200 : 0); row < SHEET.height - 30; row += 20) c.fillRect(x, row, rand(150, 200), 8);
}

function drawPage(c: CanvasRenderingContext2D, past: Past) {
  paper(c, "#b8b09c");
  c.fillStyle = "rgba(70,90,110,0.4)";
  for (let y = 80; y < SHEET.height; y += 56) c.fillRect(0, y, SHEET.width, 2);
  c.fillStyle = "#1d2230";
  c.textAlign = "left";
  c.font = "italic 38px 'Segoe Script', 'Brush Script MT', cursive";
  past.page.forEach((line, i) => {
    c.save();
    c.translate(36, 128 + i * 56);
    c.rotate(rand(-0.012, 0.012));
    c.fillText(line, 0, 0, SHEET.width - 60);
    c.restore();
  });
}

/** Over the one in the kitchen, stopped at the year it happened. */
function hangCalendar(s: Scene, past: Past) {
  const room = s.world.house.rooms.kitchen;
  const k = s.kit(room);
  const month = pick(["JANUARY", "MARCH", "MAY", "JULY", "AUGUST", "OCTOBER", "DECEMBER"]);
  const last = Math.round(rand(6, 27));
  k.place([2.4, 1.55, room.minZ], 0, () =>
    addSheet(s, room, k, 0.36, 0.46, (c) => {
      paper(c, "#aca48f");
      c.fillStyle = "#5a2a24";
      c.fillRect(0, 0, SHEET.width, 130);
      c.fillStyle = "#c9c0a8";
      c.textAlign = "center";
      c.font = "bold 54px Georgia, serif";
      c.fillText(`${month} ${past.year}`, SHEET.width / 2, 84, SHEET.width - 40);
      c.font = "30px Georgia, serif";
      for (let day = 0; day < 31; day++) {
        const x = 56 + (day % 7) * 67;
        const y = 210 + Math.floor(day / 7) * 88;
        c.fillStyle = "#2c271f";
        c.fillText(String(day + 1), x, y);
        if (day + 1 > last) continue;
        c.strokeStyle = "#7a231a";
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(x - 24, y + 8);
        c.lineTo(x + 24, y - 30);
        c.stroke();
      }
    }, 0.008),
  );
}

// ---- Who lived there ----

/** Along the hall under the coats. Sizes are 1 for a grown-up's. */
function shoes(s: Scene, pairs: [size: number, color: string][]) {
  const k = s.kit(s.world.house.rooms.hallway);
  pairs.forEach(([size, color], i) => {
    for (const side of [0, 0.13]) {
      k.place([-0.84, 0, 3.15 + i * 0.36 + side * size], Math.PI / 2 + rand(-0.15, 0.15), () => {
        k.box("shiny", [-0.045 * size, 0, -0.13 * size], [0.045 * size, 0.06 * size, 0.13 * size], color);
        k.box("shiny", [-0.042 * size, 0.05 * size, -0.12 * size], [0.042 * size, 0.12 * size, 0], color);
      });
    }
  });
}

/** The corner of the bedroom past the bed. Everything put there takes up the same space. */
function bedroomCorner(s: Scene, name: string, height: number, draw: (k: Kit) => void) {
  const k = s.kit(s.world.house.rooms.bedroom);
  k.place([-8.75, 0, 9.65], 0, () => {
    k.solid(name, [-0.55, 0, -0.35], [0.55, height, 0.35]);
    draw(k);
  });
}

function onFridge(s: Scene, draw: (k: Kit) => void) {
  const { kitchen } = s.world.house.rooms;
  const k = s.kit(kitchen);
  k.place([kitchen.maxX - 0.694, 0, 9.45], -Math.PI / 2, () => draw(k));
}

/** On the shelf of the nightstand, beside the music box. */
function nightstand(s: Scene, draw: (k: Kit) => void) {
  const { bedroom } = s.world.house.rooms;
  const k = s.kit(bedroom);
  k.place([bedroom.minX, 0.55, 8.65], Math.PI / 2, () => draw(k));
}

const pills = (k: Kit, x: number, y: number, z: number) => {
  k.cylinder("shiny", [x, y, z], 0.07, 0.035, "#7a4a22");
  k.cylinder("shiny", [x, y + 0.07, z], 0.018, 0.038, WHITE);
};

const HOMES: Record<Household, (s: Scene) => void> = {
  family: (s) => {
    shoes(s, [[1, "#1d1714"], [0.9, "#33251b"], [0.55, "#4a2620"]]);
    const drawings = [...ART.drawings].sort(() => Math.random() - 0.5);
    onFridge(s, (k) => {
      k.picture("art", drawings[0], [-0.1, 1.5, 0], 0.26, 0.22, 0.06);
      k.picture("art", drawings[1], [0.02, 0.98, 0], 0.24, 0.24, -0.1);
    });
    const { bedroom } = s.world.house.rooms;
    const k = s.kit(bedroom);
    k.place([-8.8, 0, bedroom.maxZ], Math.PI, () => {
      k.picture("art", drawings[2], [-0.3, 1.75, 0.004], 0.34, 0.34, 0.07);
      k.picture("art", drawings[3], [0.2, 1.65, 0.005], 0.3, 0.3, -0.1);
    });
    bedroomCorner(s, "crib", 0.95, crib);
  },
  elderly: (s) => {
    shoes(s, [[1, "#5a4a3a"], [0.9, "#6b5a56"]]);
    bedroomCorner(s, "wheelchair", 0.92, wheelchair);
    nightstand(s, (k) => {
      for (const x of [-0.2, -0.15, 0.2]) pills(k, x, 0, rand(0.1, 0.16));
      // Teeth in a glass.
      k.cylinder("shiny", [0.16, 0, 0.32], 0.09, 0.06, "#8f9a98", 0.07);
      k.box("shiny", [0.14, 0.09, 0.305], [0.18, 0.1, 0.335], "#b5aa96");
    });
    onFridge(s, (k) => k.picture("art", ART.typed, [0, 1.5, 0], 0.18, 0.24, 0.05));
    const hall = s.kit(s.world.house.rooms.hallway);
    hall.rod("wood", [0.76, 0.1, 0.32], [0.72, 0.9, 0.2], 0.025, DARK);
    hall.rod("wood", [0.72, 0.9, 0.2], [0.74, 0.93, 0.12], 0.03, DARK);
  },
  lodger: (s) => {
    shoes(s, [[1.05, "#17130f"]]);
    bedroomCorner(s, "cases", 0.75, (k) => {
      suitcase(k, 0, 0, 0, 0.95, 0.28, "#4a3220");
      suitcase(k, 0.04, 0.28, 0.02, 0.8, 0.24, "#33302a");
      suitcase(k, -0.06, 0.52, -0.02, 0.6, 0.2, "#5a4026");
    });
    const k = s.kit(s.world.house.rooms.bedroom);
    for (let i = 0; i < 6; i++) {
      const at = [rand(-8.6, -7.9), rand(8.95, 9.2)];
      k.cylinder("shiny", [at[0], 0, at[1]], 0.16, 0.07, "#3c4a2c");
      k.cylinder("shiny", [at[0], 0.16, at[1]], 0.09, 0.05, "#3c4a2c", 0.025);
    }
    nightstand(s, (k) => k.flat("art", ART.typed, [-0.12, 0.004, 0.36], 0.14, 0.18, 0.3));
    onFridge(s, (k) => k.picture("art", pick(ART.papers), [0, 1.5, 0], 0.2, 0.26, -0.05));
  },
  nurse: (s) => {
    shoes(s, [[0.9, "#8f8b7e"], [0.95, "#3a322c"]]);
    bedroomCorner(s, "trolley", 0.85, trolley);
    nightstand(s, (k) => {
      for (const x of [-0.2, -0.16, -0.11, 0.19]) pills(k, x, 0, rand(0.1, 0.2));
    });
    // Charts of something, kept daily.
    const { bedroom } = s.world.house.rooms;
    const k = s.kit(bedroom);
    k.place([-8.8, 0, bedroom.maxZ], Math.PI, () => {
      for (const x of [-0.3, 0, 0.3]) k.picture("art", ART.typed, [x, 1.7, 0.004], 0.2, 0.28, rand(-0.05, 0.05));
    });
    onFridge(s, (k) => k.picture("art", ART.typed, [0, 1.5, 0], 0.2, 0.26, 0.03));
  },
};

/** With the covers still in it and a bar gone. */
function crib(k: Kit) {
  const rail = "#8b8573";
  for (const z of [-0.35, 0.325]) {
    for (const y of [0.3, 0.92]) k.box("wood", [-0.55, y, z], [0.55, y + 0.035, z + 0.025], rail);
    for (let x = -0.5; x < 0.52; x += 0.083) if (z > 0 || Math.abs(x) > 0.05) k.box("wood", [x, 0.3, z + 0.004], [x + 0.016, 0.93, z + 0.02], rail);
  }
  for (const x of [-0.55, 0.525]) {
    for (const y of [0.3, 0.92]) k.box("wood", [x, y, -0.35], [x + 0.025, y + 0.035, 0.35], rail);
    for (let z = -0.28; z < 0.3; z += 0.083) k.box("wood", [x + 0.004, 0.3, z], [x + 0.02, 0.93, z + 0.016], rail);
    for (const z of [-0.35, 0.31]) k.box("wood", [x - 0.008, 0, z], [x + 0.032, 1, z + 0.04], rail);
  }
  k.box("cloth", [-0.52, 0.32, -0.32], [0.52, 0.42, 0.32], "#8f8873");
  k.ball("cloth", [-0.1, 0.44, 0.02], [0.6, 0.18, 0.4], "#6b6470");
  k.flat("mark", MARK.stain, [0.3, 0.424, 0], 0.35, 0.35);
  // Mobile.
  k.rod("wood", [-0.5, 0.95, -0.33], [-0.5, 1.7, -0.33], 0.02, rail);
  k.rod("wood", [-0.5, 1.7, -0.33], [0, 1.75, 0], 0.016, rail);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.4;
    const [x, z] = [Math.sin(a) * 0.17, Math.cos(a) * 0.17];
    k.rod("wood", [0, 1.75, 0], [x, 1.73, z], 0.008, rail);
    k.rod("matte", [x, 1.73, z], [x, 1.45, z], 0.004, "#8a8676");
    k.ball("cloth", [x, 1.42, z], [0.08, 0.08, 0.03], pick(["#6b4a3a", "#4a5a6b", "#7a6f4a"]));
  }
}

function wheelchair(k: Kit) {
  const leather = "#3a2a24";
  // Faces the room, not the wall.
  k.place([0, 0, 0], 2.6, () => {
    k.box("cloth", [-0.22, 0.45, -0.2], [0.22, 0.5, 0.22], leather);
    k.box("cloth", [-0.22, 0.5, -0.22], [0.22, 0.9, -0.18], leather);
    for (const x of [-0.26, 0.26]) {
      const rim = (r: number, y: number, z: number, w: number) => {
        for (let i = 0; i < 16; i++) {
          const [a, b] = [(i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2];
          k.rod("shiny", [x, y + Math.sin(a) * r, z + Math.cos(a) * r], [x, y + Math.sin(b) * r, z + Math.cos(b) * r], w, "#1c1b1a", w, 5);
        }
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI;
          k.rod("shiny", [x, y + Math.sin(a) * r, z + Math.cos(a) * r], [x, y - Math.sin(a) * r, z - Math.cos(a) * r], 0.007, METAL, 0.007, 4);
        }
      };
      rim(0.29, 0.29, -0.06, 0.03);
      rim(0.08, 0.08, 0.28, 0.025);
      k.rod("shiny", [x, 0.28, 0.28], [x, 0.16, 0.28], 0.02, METAL);
      k.rod("shiny", [x, 0.45, -0.2], [x, 0.45, 0.28], 0.025, METAL);
      k.rod("shiny", [x, 0.7, -0.2], [x, 0.7, 0.16], 0.035, "#26201c");
      k.rod("shiny", [x, 0.45, -0.2], [x, 0.92, -0.22], 0.025, METAL);
    }
    // Blanket still over the arm.
    k.place([0.27, 0, 0.02], Math.PI / 2, () => k.pleats(-0.14, 0.14, 0.73, 0.32, "#5a4a4c", 0.012));
  });
}

function suitcase(k: Kit, x: number, y: number, z: number, width: number, height: number, color: string) {
  k.place([x, y, z], rand(-0.08, 0.08), () => {
    k.box("wood", [-width / 2, 0, -0.26], [width / 2, height, 0.26], color);
    for (const at of [-0.3, 0.3]) k.box("matte", [at * width - 0.02, -0.001, -0.263], [at * width + 0.02, height + 0.002, 0.263], shade(color, 0.6));
    k.box("shiny", [-0.06, height * 0.5, 0.26], [0.06, height * 0.5 + 0.03, 0.29], "#1c1612");
    for (const at of [-0.18, 0.18]) k.box("shiny", [at * width - 0.02, height * 0.62, 0.26], [at * width + 0.02, height * 0.74, 0.27], "#6f5c33");
  });
}

function trolley(k: Kit) {
  for (const y of [0.18, 0.78]) {
    k.box("shiny", [-0.3, y, -0.22], [0.3, y + 0.03, 0.22], "#83857f");
    k.box("shiny", [-0.3, y + 0.03, -0.22], [0.3, y + 0.06, -0.2], "#83857f");
  }
  for (const x of [-0.28, 0.28]) for (const z of [-0.2, 0.2]) k.rod("shiny", [x, 0.04, z], [x, 0.82, z], 0.022, METAL);
  for (let i = 0; i < 5; i++) pills(k, -0.22 + i * 0.07, 0.81, rand(-0.12, 0.02));
  k.box("cloth", [0.08, 0.81, -0.14], [0.26, 0.815, 0.14], "#9a9484");
  for (let i = 0; i < 4; i++) k.rod("shiny", [0.11 + i * 0.035, 0.822, -0.1], [0.11 + i * 0.035, 0.822, 0.09], 0.009, "#9a9c9c");
  k.flat("mark", MARK.stain, [0.17, 0.818, 0], 0.16, 0.2);
  for (let i = 0; i < 3; i++) k.box("cloth", [-0.25, 0.21 + i * 0.05, -0.16], [0.2, 0.255 + i * 0.05, 0.16], "#8f8a7a");
  // Drip stand.
  k.rod("shiny", [0.45, 0, -0.1], [0.45, 1.85, -0.1], 0.02, METAL);
  for (const a of [0, 1.57, 3.14, 4.71]) k.rod("shiny", [0.45, 0.03, -0.1], [0.45 + Math.sin(a) * 0.16, 0.03, -0.1 + Math.cos(a) * 0.16], 0.018, METAL);
  k.rod("shiny", [0.45, 1.85, -0.1], [0.38, 1.82, -0.1], 0.014, METAL);
  k.ball("shiny", [0.38, 1.68, -0.1], [0.13, 0.26, 0.06], "#6b6a5c");
  k.rod("matte", [0.38, 1.55, -0.1], [0.34, 0.9, 0.05], 0.008, "#6b5a50");
}

// ---- What happened ----

const wallMark = (s: Scene, room: Room, mark: number, size: number, y: number, spin = 0) =>
  s.onWall(room, size, size, y, (k) => k.picture("mark", mark, [0, y, 0.004], size, size, spin));

const floorMark = (s: Scene, room: Room, mark: number, size: number, space = 0.3) =>
  s.onFloor(room, space, (k, p) => k.flat("mark", mark, [p.x, 0.018, p.z], size, size, rand(0, 6)));

const overhead = (s: Scene, room: Room, mark: number, size: number) => {
  const p = room.randomPoint();
  const k = s.kit(room);
  const inside = (v: number, min: number, max: number) => Math.max(min + size / 2, Math.min(max - size / 2, v));
  k.place([inside(p.x, room.minX, room.maxX), 2.692, inside(p.z, room.minZ, room.maxZ)], 0, () => k.picture("mark", mark, [0, 0, 0], size, size), Math.PI / 2);
};

/** Something thrown down, in folds. */
function rumpled(k: Kit, x: number, z: number, size: number, color: string) {
  for (let i = 0; i < 6; i++) {
    const away = size * 0.32;
    k.place([x + rand(-away, away), rand(0.012, 0.03), z + rand(-away, away)], rand(0, 6), () =>
      k.ball("cloth", [0, 0, 0], [size * rand(0.5, 0.85), rand(0.05, 0.09), size * rand(0.18, 0.35)], shade(color, rand(0.8, 1.1))), rand(-0.2, 0.2), rand(-0.2, 0.2));
  }
}

const footprints = (s: Scene, room: Room) =>
  s.onFloor(room, 0.35, (k, start) => {
    const heading = rand(0, Math.PI * 2);
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 0.1 : -0.1;
      const [x, z] = [start.x + Math.sin(heading) * i * 0.42 + Math.cos(heading) * side, start.z + Math.cos(heading) * i * 0.42 - Math.sin(heading) * side];
      if (!room.isClear(start.clone().set(x, 0, z), 0.12)) break;
      k.place([x, 0.019, z], heading, () => k.flat("mark", MARK.foot, [0, 0, 0], i % 2 ? -0.17 : 0.17, 0.34));
    }
  });

const EVENTS: Record<Happening, (s: Scene, room: Room) => void> = {
  fire: (s, room) => {
    for (let i = 0; i < 6; i++) {
      const size = rand(0.6, 1.1);
      const y = rand(1.6, 1.8);
      s.onWall(room, size, size, y, (k) => {
        for (let layer = 0; layer < 2; layer++) k.picture("mark", MARK.soot, [rand(-0.05, 0.05), y, 0.004 + layer * 0.001], size, size, rand(-0.3, 0.3));
      });
    }
    for (let i = 0; i < 3; i++) overhead(s, room, MARK.soot, rand(1.4, 2));
    s.onFloor(room, 0.4, (k, p) => {
      k.flat("mark", MARK.soot, [p.x, 0.018, p.z], 1.4, 1.4, rand(0, 6));
      k.flat("mark", MARK.soot, [p.x + 0.1, 0.019, p.z], 1.1, 1.1, rand(0, 6));
      for (let i = 0; i < 9; i++) {
        const a = rand(0, 6.3);
        const x = p.x + Math.sin(a) * rand(0, 0.25);
        const z = p.z + Math.cos(a) * rand(0, 0.25);
        k.rod("wood", [x, 0.02, z], [x + rand(-0.15, 0.15), rand(0.04, 0.09), z + rand(-0.15, 0.15)], rand(0.02, 0.05), "#0d0b09");
      }
    });
  },
  drowned: (s, room) => {
    // Down from the ceiling, just below its moulding.
    for (let i = 0; i < 4; i++) {
      const size = rand(0.8, 1.2);
      wallMark(s, room, MARK.drips, size, 2.61 - size / 2);
    }
    for (let i = 0; i < 2; i++) overhead(s, room, MARK.ring, rand(1, 1.5));
    for (let i = 0; i < 3; i++) floorMark(s, room, MARK.puddle, rand(0.8, 1.2), 0.25);
    footprints(s, room);
    // Some of it got out of the room.
    const next = s.world.house.links.find((l) => l.rooms.includes(room))!.rooms.find((r) => r !== room)!;
    footprints(s, next);
  },
  "shut away": (s, room) => {
    for (const door of s.world.doors.filter((d) => d.rooms.includes(room))) {
      const a = door.spec.shutAngle;
      const toward = ((room.minX + room.maxX) / 2 - door.center.x) * Math.cos(a) - ((room.minZ + room.maxZ) / 2 - door.center.z) * Math.sin(a);
      const inner = Math.sign(toward);
      s.onDoor(door, (k) => {
        // Clawed from in here, bolted from out there.
        for (const y of [-0.35, 0.05]) k.place([inner * 0.036, y, rand(0, 0.2)], (inner * Math.PI) / 2, () => k.picture("mark", MARK.scratches, [0, 0, 0], 0.5, 0.6, rand(-0.3, 0.3)));
        for (const y of [-0.5, 0.25, 0.7]) {
          const [x1, x2] = [inner * -0.032, inner * -0.06].sort((p, q) => p - q);
          k.box("shiny", [x1, y, 0.2], [x2, y + 0.07, 0.49], "#3c3a36");
          k.rod("shiny", [inner * -0.07, y + 0.035, 0.22], [inner * -0.07, y + 0.035, 0.49], 0.022, METAL);
          k.ball("shiny", [inner * -0.09, y + 0.035, 0.3], 0.035, METAL);
        }
      });
    }
    for (let i = 0; i < 4; i++) wallMark(s, room, MARK.tally, rand(0.4, 0.6), rand(0.5, 1.3));
    wallMark(s, room, MARK.scratches, 0.6, 1.1);
    s.onFloor(room, 0.45, (k, p) => {
      // Bedding on the floor, and a plate.
      for (let i = 0; i < 3; i++) rumpled(k, p.x + rand(-0.25, 0.25), p.z, 0.6, "#57504a");
      k.ball("cloth", [p.x - 0.3, 0.08, p.z], [0.35, 0.14, 0.4], "#6b655a");
      k.cylinder("shiny", [p.x + 0.3, 0.018, p.z + 0.36], 0.015, 0.14, WHITE, 0.2);
      k.cylinder("shiny", [p.x + 0.12, 0.018, p.z + 0.4], 0.08, 0.06, "#7d6f52", 0.07);
    });
  },
  vanished: (s, room) => {
    s.onFloor(room, 0.4, (k, p) => {
      // Clothes, lying as if someone had been in them.
      k.ball("cloth", [p.x, 0.03, p.z], [0.46, 0.05, 0.6], "#3c4650");
      for (const side of [-1, 1]) {
        k.rod("cloth", [p.x + side * 0.18, 0.04, p.z + 0.2], [p.x + side * 0.46, 0.03, p.z + 0.05], 0.1, "#3c4650", 0.08);
        k.rod("cloth", [p.x + side * 0.1, 0.04, p.z - 0.25], [p.x + side * 0.16, 0.03, p.z - 0.75], 0.13, "#2a2622", 0.1);
        k.place([p.x + side * 0.17, 0.018, p.z - 0.9], Math.PI + side * 0.2, () => {
          k.box("shiny", [-0.045, 0, -0.13], [0.045, 0.06, 0.13], "#1d1714");
          k.box("shiny", [-0.042, 0.05, -0.12], [0.042, 0.12, 0], "#1d1714");
        });
      }
    }, (p) => [0.45, 0.8].every((legs) => room.isClear(p.add(new Vector3(0, 0, -legs)), 0.25)));
    footprints(s, room);
    // All along the wall, getting higher.
    for (const y of [0.6, 1.2, 1.7, 2.2]) wallMark(s, room, y > 1.5 ? MARK.smear : MARK.hand, 0.26, y, rand(-0.4, 0.4));
    overhead(s, room, MARK.smear, 0.3);
    wallMark(s, room, MARK.crack, 1, 1.6);
  },
  killed: (s, room) => {
    s.onFloor(room, 0.4, (k, p) => {
      for (let i = 0; i < 3; i++) k.flat("mark", MARK.stain, [p.x + rand(-0.12, 0.12), 0.018 + i * 0.0006, p.z + rand(-0.12, 0.12)], rand(0.9, 1.2), rand(0.9, 1.2), rand(0, 6));
      k.flat("mark", MARK.drag, [p.x + 0.5, 0.0205, p.z], 1.3, 0.7, rand(-0.3, 0.3));
    }, (p) => p.x + 1.15 < room.maxX);
    floorMark(s, room, MARK.stain, 0.5);
    for (let i = 0; i < 3; i++) wallMark(s, room, MARK.smear, 0.3, rand(0.9, 1.5), rand(-0.6, 0.6));
    wallMark(s, room, MARK.stain, 0.6, 1.2);
    for (let i = 0; i < 2; i++) {
      s.onWall(room, 0.4, 0.4, 1.4, (k) => {
        k.picture("mark", MARK.dent, [0, 1.4, 0.004], 0.4, 0.4, rand(0, 6));
        shards(k, 0.08, 0.5, 0.3);
      });
    }
  },
  left: (s, room) => {
    const packed = s.onFloor(room, 1.1, (k, p) => {
      k.place([p.x, 0, p.z], pick([0, 1, 2, 3]) * (Math.PI / 2), () => {
        suitcase(k, 0, 0, 0, 0.8, 0.24, "#4a3220");
        k.solid("case", [-0.4, 0, -0.26], [0.4, 0.24, 0.26]);
        // Lid up, half packed.
        k.place([0, 0.24, -0.26], 0, () => k.box("wood", [-0.4, 0, -0.02], [0.4, 0.5, 0.02], "#4a3220"), -0.25);
        for (let i = 0; i < 5; i++) k.ball("cloth", [rand(-0.28, 0.28), 0.25, rand(-0.12, 0.16)], [rand(0.2, 0.3), 0.1, rand(0.16, 0.24)], pick(["#4a3a3c", "#3c4650", "#6b655a", "#54402c"]));
      });
    });
    // Nowhere to put that without it being in the way.
    if (!packed) s.onFloor(room, 0.3, (k, p) => k.place([p.x, 0, p.z], rand(0, 6), () => suitcase(k, 0, 0, 0, 0.5, 0.16, "#4a3220")));
    // What they dropped on the way out.
    for (let i = 0; i < 4; i++) {
      s.onFloor(room, 0.25, (k, p) => rumpled(k, p.x, p.z, rand(0.3, 0.5), pick(["#4a3a3c", "#3c4650", "#6b655a"])));
    }
    const hall = s.world.house.rooms.hallway;
    s.onFloor(hall, 0.25, (k, p) => rumpled(k, p.x, p.z, 0.4, "#3c4650"));
    // Salt, all the way around the edge of the room. It didn't help.
    const k = s.kit(room);
    for (let x = room.minX + 0.2; x < room.maxX - 0.2; x += 0.14) for (const z of [room.minZ + 0.14, room.maxZ - 0.14]) if (Math.random() < 0.7) k.ball("matte", [x, 0.012, z], [rand(0.08, 0.16), 0.012, rand(0.03, 0.06)], "#b5b2a8");
    for (let z = room.minZ + 0.2; z < room.maxZ - 0.2; z += 0.14) for (const x of [room.minX + 0.14, room.maxX - 0.14]) if (Math.random() < 0.7) k.ball("matte", [x, 0.012, z], [rand(0.03, 0.06), 0.012, rand(0.08, 0.16)], "#b5b2a8");
  },
};
