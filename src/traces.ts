import { Color3, MeshBuilder, StandardMaterial, Vector3 } from "./babylon";
import { isMotel, isRoadside, isStation } from "./site";
import { PLAN_X as STATION_PLAN_X, SHOP } from "./stationSpots";
import { PLAN_X, REGISTER } from "./motelSpots";
import { drawTexture } from "./drawn";
import { APART, type Room } from "./house";
import { Kit, type Vec } from "./kit";
import type { Happening, Household, Past } from "./past";
import { keepIn, Scene, shards } from "./signs";
import { drawPaper, paper, SHEET, wrap, type Paper } from "./papers";
import { floorAt } from "./rugs";
import { ART, MARK, shade } from "./textures";
import { shuffled } from "./vary";
import type { World } from "./world";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

const METAL = "#6d7073";
const WHITE = "#a8a597";
const DARK = "#3a281c";

/** Puts what's left of the past in the house: who lived there, what happened and where, and something written about it. */
export function leaveTraces(world: World, past: Past) {
  const s = new Scene(world);
  // The two it happened to left as much behind as each other, and neither where they did by rule.
  const events = shuffled([past, past.other]);
  shoes(s, events.flatMap((e) => SHOES[e.household]));
  ([world.house.rooms.bedroom, world.house.rooms["spare room"] ?? world.house.rooms["living room"]] as const).forEach((room, i) => HOMES[events[i].household](s, room));
  ON_FRIDGE[pick(events).household](s);
  for (const { happening, place, household } of events) {
    EVENTS[happening](s, place);
    LEFT_THERE[household](s, place);
  }
  if (isMotel) signRegister(s, past.stopped);
  else hangCalendar(s, past.stopped);
  hangPlan(s, past);

  // Never where either happened, so that they don't point to it, nor where nothing to find is put.
  const elsewhere = shuffled(world.rooms.filter((r) => r !== past.place && r !== past.other.place && !APART.includes(r.name)));
  const hang = (paper: Paper) => elsewhere.some((room, i) => pinUp(s, room, paper) && elsewhere.splice(i, 1));
  for (const cutting of past.cuttings) {
    const { year, headline } = cutting;
    hang({ name: "cutting", hand: "printed", lines: [String(year), "", ...wrap(headline, 20)], gist: `From a newspaper, ${year}. "${headline}."`, draw: (c) => drawCutting(c, cutting) });
  }
  const [page] = past.pages;
  hang({ name: "page", hand: "written", lines: page, gist: `A page. "${page.filter(Boolean).join(" ")}"`, draw: (c) => drawPage(c, page) });
}

// ---- Written things ----

/** A sheet of its own, stuck to a wall at reading height. */
function pinUp(s: Scene, room: Room, paper: Paper) {
  return s.onWall(room, 0.4, 0.5, 1.5, (k) => {
    k.place([0, 1.5, 0], 0, () => {
      // Kept, so that what's added to it on rereading shows on the wall too.
      const { mesh, texture } = addSheet(s, room, k, 0.32, 0.4, (c) => drawPaper(c, paper), undefined, true);
      s.world.finds.add(mesh, paper, room, texture);
    }, 0, rand(-0.06, 0.06));
  }, { inReach: true });
}

function addSheet(s: Scene, room: Room, k: Kit, width: number, height: number, draw: (c: CanvasRenderingContext2D) => void, out = 0.004, isKept = false) {
  const { scene } = s.world;
  const mat = new StandardMaterial("sheet", scene);
  const texture = drawTexture(scene, "sheet", SHEET.width, SHEET.height, (c) => draw(c), false, isKept);
  mat.diffuseTexture = texture;
  mat.specularColor = Color3.Black();
  const mesh = MeshBuilder.CreatePlane("sheet", { width, height }, scene);
  mesh.material = mat;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  room.light.includedOnlyMeshes.push(mesh);
  // Planes face -z.
  k.place([0, 0, out + 0.002], Math.PI, () => k.pose(mesh));
  k.box("matte", [-width / 2, -height / 2, out - 0.003], [width / 2, height / 2, out], "#8a836f");
  return { mesh, texture };
}

function drawCutting(c: CanvasRenderingContext2D, { year, headline }: Past["cuttings"][number]) {
  paper(c, "#b5ab92");
  c.fillStyle = "#1c1814";
  c.textAlign = "center";
  c.font = "italic 28px Georgia, serif";
  c.fillText(String(year), SHEET.width / 2, 48);
  c.fillRect(30, 62, SHEET.width - 60, 3);
  c.font = "bold 52px Georgia, serif";
  // Headlines wrap to the width.
  let line = "";
  let y = 122;
  for (const word of [...headline.split(" "), ""]) {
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

function drawPage(c: CanvasRenderingContext2D, page: string[]) {
  paper(c, "#b8b09c");
  c.fillStyle = "rgba(70,90,110,0.4)";
  for (let y = 80; y < SHEET.height; y += 56) c.fillRect(0, y, SHEET.width, 2);
  c.fillStyle = "#1d2230";
  c.textAlign = "left";
  c.font = "italic 38px 'Segoe Script', 'Brush Script MT', cursive";
  page.forEach((line, i) => {
    c.save();
    c.translate(36, 128 + i * 56);
    c.rotate(rand(-0.012, 0.012));
    c.fillText(line, 0, 0, SHEET.width - 60);
    c.restore();
  });
}

/** In the kitchen, stopped when one of the three households was gone. */
function hangCalendar(s: Scene, year: number) {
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
      c.fillText(`${month} ${year}`, SHEET.width / 2, 84, SHEET.width - 40);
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

/** Passing through, in the register: none of them anybody. */
const GUESTS = ["J. Moss", "Mr & Mrs Kowalski", "T. Reyes", "D. Haig", "A. Lund", "W. Farrow", "M. Ostrow", "R. & J. Pike", "C. Dunmore", "Mr & Mrs Vail", "H. Brandt", "S. Okafor"];
const ordinal = (n: number) => `${n}${(Math.floor(n / 10) !== 1 && ["th", "st", "nd", "rd"][n % 10]) || "th"}`;
const MONTHS = ["JANUARY", "MARCH", "MAY", "JULY", "AUGUST", "OCTOBER", "DECEMBER"];

/**
 * The motel's calendar: the register, open on the counter at the month it stopped, when one of the three households was gone.
 * Guests passing through, signed in and out, and the last signed in and never out. Nothing after.
 */
function signRegister(s: Scene, year: number) {
  const room = s.world.house.rooms.hallway;
  const k = s.kit(room);
  const month = pick(MONTHS);
  // Only the units it has: two to five.
  const units = s.world.rooms.filter((r) => r.name.startsWith("room ")).length;
  const guests = shuffled(GUESTS).slice(0, 4 + Math.floor(rand(0, 3)));
  let day = Math.round(rand(1, 4));
  const rows = guests.map((name, i) => {
    const rolled = 1 + Math.floor(rand(0, units));
    // The last of them was put in the room that has no number, so none was written.
    const unit = i === guests.length - 1 ? null : rolled;
    const row = { day, name, unit, out: i === guests.length - 1 ? null : day + Math.round(rand(1, 3)) };
    day += Math.round(rand(1, 5));
    return row;
  });
  const lines = ["THE LANE MOTEL", `${month} ${year}`, "", ...rows.map((r) => `${r.day}. ${r.name}, ${r.unit === null ? "no room written" : `room ${r.unit}`}. ${r.out === null ? "" : `Out the ${r.out}.`}`.trim())];
  const last = rows.at(-1)!;
  const register: Paper = {
    name: "register",
    hand: "written",
    lines,
    gist: `The motel's register, open at ${month.toLowerCase().replace(/^./, (l) => l.toUpperCase())} ${year}. The last guest signed in on the ${ordinal(last.day)}, and never out. No room number is written for them. Nothing after it.`,
    draw: (c) => {
      paper(c, "#b4ac96");
      c.fillStyle = "#2a2620";
      c.textAlign = "center";
      c.font = "bold 30px Georgia, serif";
      c.fillText(`${month} ${year}`, SHEET.width / 2, 52);
      // Ruled for the date, the name, the room and when they left.
      c.fillStyle = "rgba(90,40,30,0.55)";
      for (const x of [70, 360, 420]) c.fillRect(x, 70, 2, SHEET.height - 90);
      c.fillStyle = "rgba(70,90,110,0.4)";
      for (let y = 112; y < SHEET.height - 20; y += 46) c.fillRect(20, y, SHEET.width - 40, 2);
      c.fillStyle = "#1d2230";
      rows.forEach((r, i) => {
        const y = 104 + i * 46;
        c.font = "italic 26px 'Segoe Script', 'Brush Script MT', cursive";
        c.textAlign = "center";
        c.fillText(String(r.day), 45, y);
        c.fillText(r.unit === null ? "—" : String(r.unit), 390, y);
        if (r.out !== null) c.fillText(String(r.out), 466, y);
        c.textAlign = "left";
        c.fillText(r.name, 82, y + rand(-2, 2), 270);
      });
    },
  };
  // Open on the counter, the left page full and the right one this month, turned to whoever's in front of it.
  const [x, y, z] = REGISTER;
  k.box("cloth", [x - 0.3, y, z - 0.19], [x + 0.3, y + 0.014, z + 0.19], "#2c3a34");
  k.box("matte", [x - 0.285, y + 0.014, z - 0.175], [x - 0.006, y + 0.024, z + 0.175], "#a39a80");
  k.box("matte", [x + 0.006, y + 0.014, z - 0.175], [x + 0.285, y + 0.022, z + 0.175], "#a39a80");
  k.flat("art", ART.typed, [x - 0.145, y + 0.0245, z], 0.24, 0.32, 0);
  const mat = new StandardMaterial("register", s.world.scene);
  const texture = drawTexture(s.world.scene, "register", SHEET.width, SHEET.height, (c) => drawPaper(c, register), false, true);
  mat.diffuseTexture = texture;
  mat.specularColor = Color3.Black();
  const mesh = MeshBuilder.CreatePlane("register", { width: 0.27, height: 0.34 }, s.world.scene);
  mesh.material = mat;
  mesh.receiveShadows = true;
  room.light.includedOnlyMeshes.push(mesh);
  // Planes face -z: laid face up, its top away from the reader.
  mesh.position.set(x + 0.145, y + 0.0235, z);
  mesh.rotation.x = Math.PI / 2;
  s.world.finds.add(mesh, register, room, texture);
}

/** How often the plan leaves out the room it happened in, rather than the other. */
const LEFT_OUT = 1 / 2;

/** The builder's drawing of the house, in the study. One room isn't on it: one of the two that something happened in. */
function hangPlan(s: Scene, past: Past) {
  const { rooms } = s.world.house;
  const { study } = rooms;
  const missing = Math.random() < LEFT_OUT ? past.place : past.other.place;
  const k = s.kit(study);
  k.place([isMotel ? PLAN_X : isStation ? STATION_PLAN_X : -4.2, 1.5, study.minZ], 0, () => {
    for (const x of [-0.3, 0.27]) k.box("wood", [x, -0.37, 0], [x + 0.03, 0.37, 0.02], DARK);
    // Between the uprights, not across them, so no two faces are drawn in the same place.
    for (const y of [-0.37, 0.34]) k.box("wood", [-0.27, y, 0], [0.27, y + 0.03, 0.02], DARK);
    addSheet(s, study, k, 0.54, 0.68, (c) => {
      paper(c, "#8f9088");
      // The motel and the garage are longer: fitted across the sheet.
      const east = Math.max(...s.world.rooms.map((r) => r.maxX)) + 0.2;
      const scale = isRoadside ? (SHEET.width - 50) / (east - s.world.rooms.reduce((west, r) => Math.min(west, r.minX), 0) + 0.2) : 28;
      // Looking down, with the front door at the bottom.
      const [left, bottom] = isRoadside ? [SHEET.width - 25 - east * scale, 360] : [SHEET.width / 2 + 1.45 * scale, 500];
      c.strokeStyle = c.fillStyle = "#1f2a3a";
      c.textAlign = "center";
      for (const room of s.world.rooms) {
        if (room === missing) continue;
        const [x, y] = [left + room.minX * scale, bottom - room.maxZ * scale];
        const [w, h] = [(room.maxX - room.minX) * scale, (room.maxZ - room.minZ) * scale];
        c.lineWidth = 4;
        c.strokeRect(x, y, w, h);
        c.font = "italic 14px Georgia, serif";
        room.name.split(" ").forEach((word, i, words) => c.fillText(word, x + w / 2, y + h / 2 + 5 + (i - (words.length - 1) / 2) * 16, w - 6));
      }
      c.lineWidth = 2;
      if (isMotel) {
        c.font = "bold 24px Georgia, serif";
        c.fillText("PLAN OF THE MOTOR COURT", SHEET.width / 2, 562);
        c.font = "italic 17px Georgia, serif";
        c.fillText("as built, 1957. Units numbered from the office.", SHEET.width / 2, 590);
        c.fillText("A key for every room, and one spare. Keys behind the desk.", SHEET.width / 2, 614, SHEET.width - 40);
        return;
      }
      if (isStation) {
        c.font = "bold 24px Georgia, serif";
        c.fillText("PLAN OF THE GARAGE AND FLAT", SHEET.width / 2, 562);
        c.font = "italic 17px Georgia, serif";
        c.fillText("as built, 1951. Pit five feet, boarded when not in use.", SHEET.width / 2, 590);
        c.fillText("Cold room door to be kept shut. It does not open from inside.", SHEET.width / 2, 614, SHEET.width - 40);
        return;
      }
      const { passage } = rooms;
      for (let i = 0; i < 9; i++) c.strokeRect(left + passage.maxX * scale - 26, bottom - 9 * scale - i * 9 - 9, 26, 9);
      c.font = "italic 13px Georgia, serif";
      c.fillText("attic", left + passage.maxX * scale - 13, bottom - 12.3 * scale);
      c.font = "bold 24px Georgia, serif";
      c.fillText("PLAN OF THE HOUSE", SHEET.width / 2, 562);
      c.font = "italic 17px Georgia, serif";
      c.fillText("as built, 1907. Attic not surveyed.", SHEET.width / 2, 590);
      c.fillText("The bells are to be wired before the walls are closed.", SHEET.width / 2, 614, SHEET.width - 40);
    }, 0.006);
  });
}

// ---- Who lived there ----

/** Along the hall under the coats. Sizes are 1 for a grown-up's. */
function shoes(s: Scene, pairs: [size: number, color: string][]) {
  const hall = s.world.house.rooms.hallway;
  const k = s.kit(hall);
  // Closer together where the hall's short (the motel's reception ends at its corridor's doorway), never past its end.
  const apart = Math.min(0.36, (hall.maxZ - 0.35 - 3.15 - 0.13) / Math.max(1, pairs.length - 1));
  pairs.forEach(([size, color], i) => {
    for (const side of [0, 0.13]) {
      k.place([-0.84, 0, 3.15 + i * apart + side * size], Math.PI / 2 + rand(-0.15, 0.15), () => {
        k.box("shiny", [-0.045 * size, 0, -0.13 * size], [0.045 * size, 0.06 * size, 0.13 * size], color);
        k.box("shiny", [-0.042 * size, 0.05 * size, -0.12 * size], [0.042 * size, 0.12 * size, 0], color);
      });
    }
  });
}

/**
 * Past the bed in the bedroom, or between the trunk and the door in the spare room. Everything put there takes up the same
 * space. In a house without a spare room they had to make do with a corner of the living room, wherever there's space. Each
 * makes itself solid as it's shaped: one box at its full height left a lid in the air over a crib and a wheelchair's seat.
 */
function corner(s: Scene, room: Room, draw: (k: Kit) => void) {
  const put = (k: Kit, at: Vec, yaw: number) => k.place(at, yaw, () => draw(k));
  // The house's are by hand; the garage's go wherever there's room, as the other rooms' do.
  if (isStation) s.onFloor(room, 0.75, (k, p) => put(k, [p.x, 0, p.z], pick([0, 1, 2, 3]) * (Math.PI / 2)), (p) => s.clearOfDoors(p, 0.65));
  else if (room.name === "bedroom") put(s.kit(room), [-8.75, 0, 9.65], 0);
  else if (room.name === "spare room") put(s.kit(room), [-4.62, 0, 12.42], Math.PI / 2);
  else s.onFloor(room, 0.75, (k, p) => put(k, [p.x, 0, p.z], pick([0, 1, 2, 3]) * (Math.PI / 2)), (p) => s.clearOfDoors(p, 0.65));
}

/** On the wall over that. */
function overCorner(s: Scene, room: Room, draw: (k: Kit) => void) {
  const k = s.kit(room);
  if (isStation) s.onWall(room, 0.9, 0.6, 1.7, draw);
  else if (room.name === "bedroom") k.place([-8.8, 0, room.maxZ], Math.PI, () => draw(k));
  else if (room.name === "spare room") k.place([room.minX, 0, 12.42], Math.PI / 2, () => draw(k));
  else s.onWall(room, 0.9, 0.6, 1.7, draw);
}

/** On one of its doors, whose lower left corner is the origin. */
function onFridge(s: Scene, door: "fridge" | "freezer", draw: (k: Kit) => void) {
  const { house, openables } = s.world;
  const k = new Kit(s.world.scene, house.finishes);
  k.place([0, 0, 0.005], 0, () => draw(k));
  openables.find((o) => o.name === door)?.attach(k);
}

/** On the nightstand, beside the music box, for whoever had the bedroom. */
function nightstand(s: Scene, room: Room, draw: (k: Kit) => void) {
  if (room.name !== "bedroom") return;
  const k = s.kit(room);
  // The garage's stands against the bedroom's front wall, by the bed (`stationFurnish.ts`), its lamp at the back of it.
  if (isStation) k.place([16.0, 0.6, SHOP.maxZ], Math.PI, () => draw(k));
  else k.place([room.minX, 0.55, 8.65], Math.PI / 2, () => draw(k));
}

const pills = (k: Kit, x: number, y: number, z: number) => {
  k.cylinder("shiny", [x, y, z], 0.07, 0.035, "#7a4a22");
  k.cylinder("shiny", [x, y + 0.07, z], 0.018, 0.038, WHITE);
};

/** Along the hall: size and colour of each pair. */
const SHOES: Record<Household, [number, string][]> = {
  family: [[1, "#1d1714"], [0.9, "#33251b"], [0.55, "#4a2620"]],
  elderly: [[1, "#5a4a3a"], [0.9, "#6b5a56"]],
  lodger: [[1.05, "#17130f"]],
  nurse: [[0.9, "#8f8b7e"], [0.95, "#3a322c"]],
};

const HOMES: Record<Household, (s: Scene, where: Room) => void> = {
  family: (s, where) => {
    const drawings = shuffled(ART.drawings);
    overCorner(s, where, (k) => {
      k.picture("art", drawings[0], [-0.3, 1.75, 0.004], 0.34, 0.34, 0.07);
      k.picture("art", drawings[1], [0.2, 1.65, 0.005], 0.3, 0.3, -0.1);
    });
    corner(s, where, crib);
  },
  elderly: (s, where) => {
    corner(s, where, wheelchair);
    nightstand(s, where, (k) => {
      // Clear of the lamp, at the corner toward the bed.
      for (const [x, z] of [[-0.2, rand(0.1, 0.16)], [-0.15, rand(0.1, 0.16)], [-0.21, rand(0.3, 0.38)]]) pills(k, x, 0, z);
      // Teeth in a glass.
      k.cylinder("shiny", [0.16, 0, 0.32], 0.09, 0.06, "#8f9a98", 0.07);
      k.box("shiny", [0.14, 0.09, 0.305], [0.18, 0.1, 0.335], "#b5aa96");
    });
    const hall = s.kit(s.world.house.rooms.hallway);
    hall.rod("wood", [0.76, 0.1, 0.32], [0.72, 0.9, 0.2], 0.025, DARK);
    hall.rod("wood", [0.72, 0.9, 0.2], [0.74, 0.93, 0.12], 0.03, DARK);
  },
  lodger: (s, where) => {
    corner(s, where, (k) => {
      suitcase(k, 0, 0, 0, 0.95, 0.28, "#4a3220");
      suitcase(k, 0.04, 0.28, 0.02, 0.8, 0.24, "#33302a");
      suitcase(k, -0.06, 0.52, -0.02, 0.6, 0.2, "#5a4026");
    });
    if (where.name === "living room" || isRoadside) s.onFloor(where, 0.3, (k, p) => bottles(k, 6, [p.x, p.z], 0.2));
    else bottles(s.kit(where), 6, where.name === "bedroom" ? [-8.25, 9.08] : [-3.9, 12.75], 0.2);
    nightstand(s, where, (k) => k.flat("art", ART.typed, [-0.12, 0.004, 0.36], 0.14, 0.18, 0.3));
  },
  nurse: (s, where) => {
    corner(s, where, trolley);
    nightstand(s, where, (k) => {
      for (const [x, z] of [[-0.2, rand(0.1, 0.2)], [-0.16, rand(0.1, 0.2)], [-0.11, rand(0.1, 0.2)], [0.19, rand(0.32, 0.4)]]) pills(k, x, 0, z);
    });
    // Charts of something, kept daily.
    overCorner(s, where, (k) => {
      for (const x of [-0.3, 0, 0.3]) k.picture("art", ART.typed, [x, 1.7, 0.004], 0.2, 0.28, rand(-0.05, 0.05));
    });
  },
};

const ON_FRIDGE: Record<Household, (s: Scene) => void> = {
  family: (s) => {
    onFridge(s, "freezer", (k) => k.picture("art", ART.drawings[2], [0.24, 0.26, 0], 0.26, 0.22, 0.06));
    onFridge(s, "fridge", (k) => k.picture("art", ART.drawings[1], [0.36, 0.92, 0], 0.24, 0.24, -0.1));
  },
  elderly: (s) => onFridge(s, "freezer", (k) => k.picture("art", ART.typed, [0.34, 0.26, 0], 0.18, 0.24, 0.05)),
  lodger: (s) => onFridge(s, "freezer", (k) => k.picture("art", pick(ART.papers), [0.34, 0.26, 0], 0.2, 0.26, -0.05)),
  nurse: (s) => onFridge(s, "freezer", (k) => k.picture("art", ART.typed, [0.34, 0.26, 0], 0.2, 0.26, 0.03)),
};

/** Something of theirs, in the room it happened in. It's all there is to say whose room that was. */
const LEFT_THERE: Record<Household, (s: Scene, room: Room) => void> = {
  // One small shoe, and blocks.
  family: (s, room) => {
    s.onFloor(room, 0.25, (k, p) => {
      k.place([p.x, floorAt(p.x, p.z), p.z], rand(0, 6), () => {
        k.box("shiny", [-0.026, 0, -0.072], [0.026, 0.034, 0.072], "#4a2620");
        k.box("shiny", [-0.024, 0.03, -0.066], [0.024, 0.068, 0], "#4a2620");
      });
      // Stacked, three high, by somebody small, and nothing in years has knocked them down. Scattered, they were only toys.
      const [bx, bz] = [p.x + rand(0.14, 0.22) * pick([-1, 1]), p.z + rand(0.14, 0.22) * pick([-1, 1])];
      const colors = shuffled(["#7a4a3a", "#4a5a6b", "#7a6f4a"]);
      for (let i = 0; i < 3; i++) k.place([bx + rand(-0.006, 0.006), floorAt(bx, bz) + i * 0.05, bz + rand(-0.006, 0.006)], rand(0, 6), () => k.box("wood", [-0.025, 0, -0.025], [0.025, 0.05, 0.025], colors[i]));
      const [a, r] = [rand(0, 6.3), rand(0.07, 0.14)];
      k.place([bx + Math.cos(a) * r, floorAt(bx, bz), bz + Math.sin(a) * r], rand(0, 6), () => k.box("wood", [-0.025, 0, -0.025], [0.025, 0.05, 0.025], pick(colors)));
    });
  },
  // Glasses, trodden on, and a stick.
  elderly: (s, room) => {
    s.onFloor(room, 0.45, (k, p) => {
      k.rod("wood", [p.x - 0.4, 0.03, p.z + 0.1], [p.x + 0.38, 0.03, p.z - 0.05], 0.026, DARK);
      k.rod("wood", [p.x + 0.38, 0.03, p.z - 0.05], [p.x + 0.44, 0.03, p.z + 0.06], 0.03, DARK);
      for (const side of [-1, 1]) {
        k.rod("shiny", [p.x + side * 0.032, 0.024, p.z + 0.25], [p.x + side * 0.032, 0.028, p.z + 0.25], 0.044, "#8d9492", 0.044, 14);
        k.rod("shiny", [p.x + side * 0.055, 0.026, p.z + 0.25], [p.x + side * 0.05, 0.024, p.z + 0.37], 0.004, "#17171a", 0.004, 4);
      }
      k.rod("shiny", [p.x - 0.012, 0.028, p.z + 0.25], [p.x + 0.012, 0.028, p.z + 0.25], 0.004, "#17171a", 0.004, 4);
    });
  },
  // A razor and strop, a hat, and what was drunk.
  lodger: (s, room) => {
    s.onFloor(room, 0.35, (k, p) => {
      bottles(k, 3, [p.x, p.z], 0.16);
      k.ball("cloth", [p.x + 0.2, 0.06, p.z - 0.2], [0.3, 0.04, 0.3], "#1c1a18");
      k.ball("cloth", [p.x + 0.2, 0.09, p.z - 0.2], [0.18, 0.13, 0.2], "#211e1b");
    });
  },
  // Pills, all over the floor, and the dish they came in.
  nurse: (s, room) => {
    s.onFloor(room, 0.3, (k, p) => {
      k.ball("shiny", [p.x, 0.03, p.z], [0.22, 0.04, 0.12], "#8f918c");
      for (let i = 0; i < 22; i++) k.ball("matte", [p.x + rand(-0.3, 0.3), 0.02, p.z + rand(-0.3, 0.3)], [0.014, 0.008, 0.014], pick(["#b5ab96", "#9a5a4a", "#8a8676"]));
      k.place([p.x + 0.14, 0.032, p.z + 0.16], rand(0, 6), () => k.rod("shiny", [-0.04, 0, 0], [0.04, 0, 0], 0.035, "#7a4a22"));
    });
  },
};

function bottles(k: Kit, count: number, [x, z]: [number, number], spread: number) {
  for (let i = 0; i < count; i++) {
    const [bx, bz] = [x + rand(-spread, spread), z + rand(-spread * 0.6, spread * 0.6)];
    const floor = floorAt(bx, bz);
    k.cylinder("shiny", [bx, floor, bz], 0.16, 0.07, "#3c4a2c");
    k.cylinder("shiny", [bx, floor + 0.16, bz], 0.09, 0.05, "#3c4a2c", 0.025);
  }
}

/** With the covers still in it and a bar gone. */
function crib(k: Kit) {
  const rail = "#8b8573";
  // Open at the top: the mattress, the covers heaped on it, and the four sides.
  k.solid("crib", [-0.55, 0, -0.35], [0.55, 0.42, 0.35]);
  k.solid("crib", [-0.4, 0.42, -0.18], [0.2, 0.5, 0.22]);
  for (const z of [-0.36, 0.32]) k.solid("crib", [-0.56, 0.42, z], [0.56, 0.955, z + 0.04]);
  for (const x of [-0.56, 0.52]) k.solid("crib", [x, 0.42, -0.32], [x + 0.04, 0.955, 0.32]);
  for (const z of [-0.35, 0.325]) {
    for (const y of [0.3, 0.92]) k.box("wood", [-0.55, y, z], [0.55, y + 0.035, z + 0.025], rail);
    for (let x = -0.5; x < 0.52; x += 0.083) if (z > 0 || Math.abs(x) > 0.05) k.box("wood", [x, 0.3005, z + 0.004], [x + 0.016, 0.93, z + 0.02], rail);
  }
  for (const x of [-0.55, 0.525]) {
    // A hair inside the sides' rails where they cross them, so no two faces are drawn in the same place.
    for (const y of [0.3, 0.92]) k.box("wood", [x + 0.0005, y + 0.0005, -0.3495], [x + 0.0245, y + 0.0345, 0.3495], rail);
    for (let z = -0.28; z < 0.3; z += 0.083) k.box("wood", [x + 0.004, 0.301, z], [x + 0.02, 0.93, z + 0.016], rail);
    for (const z of [-0.35, 0.31]) k.box("wood", [x - 0.008, 0, z - 0.001], [x + 0.032, 1, z + 0.041], rail);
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
  // Faces the room, not the wall: straight out, so that what's solid of it can be square to the house.
  k.place([0, 0, 0], Math.PI, () => {
    k.solid("wheelchair", [-0.29, 0, -0.36], [0.29, 0.5, 0.37]);
    k.solid("wheelchair", [-0.22, 0.5, -0.24], [0.22, 0.92, -0.17]);
    for (const x of [-0.26, 0.26]) {
      // The wheel, the arm over it, then the handle.
      k.solid("wheelchair", [x - 0.025, 0.5, -0.36], [x + 0.025, 0.58, 0.23]);
      k.solid("wheelchair", [x - 0.025, 0.58, -0.24], [x + 0.025, 0.72, 0.17]);
      k.solid("wheelchair", [x - 0.02, 0.72, -0.24], [x + 0.02, 0.93, -0.18]);
    }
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
    k.solid("cases", [-width / 2, 0, -0.26], [width / 2, height, 0.26]);
    k.box("wood", [-width / 2, 0, -0.26], [width / 2, height, 0.26], color);
    for (const at of [-0.3, 0.3]) k.box("matte", [at * width - 0.02, -0.001, -0.263], [at * width + 0.02, height + 0.002, 0.263], shade(color, 0.6));
    k.box("shiny", [-0.06, height * 0.5, 0.26], [0.06, height * 0.5 + 0.03, 0.29], "#1c1612");
    for (const at of [-0.18, 0.18]) k.box("shiny", [at * width - 0.02, height * 0.62, 0.26], [at * width + 0.02, height * 0.74, 0.27], "#6f5c33");
  });
}

function trolley(k: Kit) {
  // To the top shelf, and the drip stand's foot and pole beside it.
  k.solid("trolley", [-0.3, 0, -0.22], [0.3, 0.81, 0.22]);
  k.solid("trolley", [0.29, 0, -0.26], [0.61, 0.05, 0.06]);
  k.solid("trolley", [0.43, 0.05, -0.12], [0.47, 1.85, -0.08]);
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
  s.onFloor(room, space, (k, found) => {
    const p = keepIn(room, found, size);
    k.flat("mark", mark, [p.x, 0.018, p.z], size, size, rand(0, 6));
  });

const overhead = (s: Scene, room: Room, mark: number, size: number) => {
  const p = keepIn(room, room.randomPoint(), size);
  const k = s.kit(room);
  k.place([p.x, 2.692, p.z], 0, () => k.picture("mark", mark, [0, 0, 0], size, size), Math.PI / 2);
};

/**
 * Something let fall, lying nearly flat: a layer of cloth, folded over on itself along one side, and a ridge where it
 * bunched. Kept low and dark, so it's noticed underfoot more than from across the room. Each layer a little higher and
 * tilted, so that none of them lies in the same plane as another.
 */
function dropped(k: Kit, x: number, z: number, size: number, color: string) {
  const [w, l] = [size * rand(0.5, 0.65), size * rand(0.65, 0.85)];
  // On a rug, or partly on one, it lies on top of it.
  const floor = Math.max(...[[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dz]) => floorAt(x + (dx * size) / 2, z + (dz * size) / 2)));
  k.place([x, floor, z], rand(0, 6), () => {
    k.place([0, 0.004, 0], 0, () => k.box("cloth", [-w / 2, 0, -l / 2], [w / 2, 0.008, l / 2], shade(color, rand(0.85, 1))), rand(-0.02, 0.02), rand(-0.02, 0.02));
    // Folded back over itself.
    k.place([w * 0.2, 0.013, rand(-0.1, 0.1) * l], rand(-0.4, 0.4), () => k.box("cloth", [-w * 0.3, 0, -l * 0.35], [w * 0.3, 0.007, l * 0.35], shade(color, rand(0.75, 0.9))), rand(-0.04, 0.04), rand(0.03, 0.06));
    // Where it bunched up.
    k.place([-w * 0.25, 0.012, rand(-0.25, 0.25) * l], rand(-0.5, 0.5), () => k.rod("cloth", [0, 0, -l * 0.3], [0, 0, l * 0.3], rand(0.022, 0.032), shade(color, rand(0.7, 0.85))));
    // A sleeve, or a corner, off to one side.
    if (Math.random() < 0.6) k.place([w * 0.45, 0.006, -l * 0.3], rand(0.6, 1.4), () => k.box("cloth", [0, 0, -0.04], [size * rand(0.3, 0.45), 0.006, 0.04], shade(color, rand(0.8, 0.95))), 0, rand(-0.03, 0.03));
  });
}

/**
 * Cloth pressed flat as a plate, in an outline across the floor (x across, z along), with its thin edge darker. Stiff and flat is
 * what makes clothes on the floor wrong: dropped ones heap, and these lie as if nobody's body had ever been in them, or still is.
 */
function slab(k: Kit, outline: [number, number][], thick: number, color: string) {
  const area = outline.reduce((sum, [x, z], i) => {
    const [nx, nz] = outline[(i + 1) % outline.length];
    return sum + x * nz - nx * z;
  }, 0);
  const points = area < 0 ? outline.slice().reverse() : outline;
  k.place([0, thick, 0], 0, () => k.polygon("cloth", points, color), Math.PI / 2);
  const ring = [...points, points[0]];
  k.surface("cloth", [ring.map(([x, z]): Vec => [x, thick, z]), ring.map(([x, z]): Vec => [x, 0, z])], shade(color, 0.6));
}

/** Pressed flat, sleeves straight down its sides, collar up the way it would be worn: laid out for whoever's coming back for it. */
function garment(k: Kit, x: number, z: number, color: string) {
  const kind = pick(["coat", "dress", "trousers"] as const);
  const floor = Math.max(...[[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dz]) => floorAt(x + dx * 0.35, z + dz * 0.35)));
  k.place([x, floor + 0.002, z], rand(0, 6), () => {
    const tone = shade(color, rand(0.85, 1));
    if (kind === "trousers") {
      slab(k, [[-0.19, 0.34], [0.19, 0.34], [0.2, 0.1], [0.17, -0.38], [0.04, -0.38], [0.01, 0.06], [-0.01, 0.06], [-0.04, -0.38], [-0.17, -0.38], [-0.2, 0.1]], 0.006, tone);
      // A turn-up gone back on itself.
      if (Math.random() < 0.5) k.place([0.105, 0.006, -0.36], 0, () => slab(k, [[-0.065, 0], [0.065, 0], [0.063, 0.05], [-0.063, 0.05]], 0.004, shade(color, 0.75)));
      return;
    }
    slab(k, kind === "coat"
      ? [[-0.24, -0.4], [0.24, -0.4], [0.2, 0.05], [0.21, 0.2], [0.24, 0.3], [0.07, 0.35], [0, 0.27], [-0.07, 0.35], [-0.24, 0.3], [-0.21, 0.2], [-0.2, 0.05]]
      : [[-0.32, -0.45], [0.32, -0.45], [0.14, 0.02], [0.16, 0.2], [0.18, 0.3], [0.06, 0.34], [0, 0.29], [-0.06, 0.34], [-0.18, 0.3], [-0.16, 0.2], [-0.14, 0.02]], 0.006, tone);
    for (const side of [-1, 1]) {
      // Coat sleeves to the hips, a dress's short. Lying on the body, so a little higher, and turned only a little out.
      const [length, wide] = kind === "coat" ? [0.5, 0.075] : [0.14, 0.07];
      k.place([side * 0.215, 0.006, 0.27], -side * rand(0.04, 0.12), () => slab(k, [[-wide, 0], [wide, 0], [wide * 0.85, -length], [-wide * 0.85, -length]], 0.005, shade(tone, 0.92)));
    }
    if (kind === "coat") for (let i = 0; i < 3; i++) k.cylinder("shiny", [0, 0.006, 0.14 - i * 0.14], 0.004, 0.022, "#191614");
    // A corner of the hem folded back, crisp, showing its lining.
    if (Math.random() < 0.5) k.place([kind === "coat" ? 0.24 : 0.32, 0.006, kind === "coat" ? -0.4 : -0.45], 0, () => slab(k, [[0, 0], [-0.15, 0], [0, 0.13]], 0.004, shade(color, 0.7)));
  });
}

const footprints = (s: Scene, room: Room) =>
  s.onFloor(room, 0.35, (k, start) => {
    const heading = rand(0, Math.PI * 2);
    for (let i = 0, count = Math.random() < 0.35 ? 1 : 2; i < count; i++) {
      const side = i % 2 ? 0.1 : -0.1;
      const [x, z] = [start.x + Math.sin(heading) * i * 0.42 + Math.cos(heading) * side, start.z + Math.cos(heading) * i * 0.42 - Math.sin(heading) * side];
      if (!room.isClear(start.clone().set(x, 0, z), 0.12)) break;
      k.place([x, 0.019, z], heading, () => k.flat("mark", MARK.foot, [0, 0, 0], i % 2 ? -0.17 : 0.17, 0.34));
    }
  });

const EVENTS: Record<Happening, (s: Scene, room: Room) => void> = {
  fire: (s, room) => {
    for (let i = rand(2, 4.9) | 0; i > 0; i--) {
      const size = rand(0.6, 1.1);
      const y = rand(1.6, 1.8);
      s.onWall(room, size, size, y, (k) => {
        for (let layer = 0; layer < 2; layer++) k.picture("mark", MARK.soot, [rand(-0.05, 0.05), y, 0.004 + layer * 0.001], size, size, rand(-0.3, 0.3));
      });
    }
    for (let i = rand(1, 2.9) | 0; i > 0; i--) overhead(s, room, MARK.soot, rand(1.4, 2));
    s.onFloor(room, 0.4, (k, found) => {
      const p = keepIn(room, found, 1.4);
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
    for (let i = rand(1, 3.9) | 0; i > 0; i--) {
      const size = rand(0.8, 1.2);
      wallMark(s, room, MARK.drips, size, 2.61 - size / 2);
    }
    for (let i = 0; i < 2; i++) overhead(s, room, MARK.ring, rand(1, 1.5));
    for (let i = rand(1, 3.9) | 0; i > 0; i--) floorMark(s, room, MARK.puddle, rand(0.8, 1.2), 0.25);
    if (Math.random() < 0.5) footprints(s, room);
    // Some of it got out of the room.
    const ways = s.world.house.links.filter((l) => l.rooms.includes(room));
    footprints(s, pick(ways).rooms.find((r) => r !== room)!);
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
    for (let i = rand(1, 3.9) | 0; i > 0; i--) wallMark(s, room, MARK.tally, rand(0.4, 0.6), rand(0.5, 1.3));
    if (Math.random() < 0.5) wallMark(s, room, MARK.scratches, 0.6, 1.1);
    s.onFloor(room, 0.45, (k, p) => {
      // Bedding on the floor, and a plate.
      dropped(k, p.x - 0.3, p.z - 0.05, 0.8, "#57504a");
      k.ball("cloth", [p.x - 0.42, 0.03, p.z + 0.2], [0.34, 0.06, 0.24], "#6b655a");
      k.cylinder("shiny", [p.x + 0.3, floorAt(p.x + 0.3, p.z + 0.36), p.z + 0.36], 0.015, 0.14, WHITE, 0.2);
      k.cylinder("shiny", [p.x + 0.12, floorAt(p.x + 0.12, p.z + 0.4), p.z + 0.4], 0.08, 0.06, "#7d6f52", 0.07);
    }, (p) => s.clearOfDoors(p, 0.75));
  },
  vanished: (s, room) => {
    s.onFloor(room, 0.4, (k, p) => {
      // Clothes, lying as someone lay in them, and flat: nobody in them now. Rounded, they were a figure drawn on the floor. The
      // shoes still stand where the feet were.
      const floor = Math.max(...[[0, 0.2], [-0.3, 0], [0.3, 0], [0, -0.5], [0, -0.85]].map(([dx, dz]) => floorAt(p.x + dx, p.z + dz)));
      k.place([p.x, floor + 0.002, p.z], 0, () => {
        slab(k, [[-0.17, -0.05], [0.17, -0.05], [0.16, -0.3], [0.15, -0.8], [0.03, -0.8], [0.01, -0.36], [-0.01, -0.36], [-0.03, -0.8], [-0.15, -0.8], [-0.16, -0.3]], 0.005, "#2a2622");
        k.place([0, 0.005, 0], 0, () => {
          slab(k, [[-0.21, -0.3], [0.21, -0.3], [0.19, -0.02], [0.21, 0.16], [0.24, 0.26], [0.08, 0.32], [0, 0.24], [-0.08, 0.32], [-0.24, 0.26], [-0.21, 0.16], [-0.19, -0.02]], 0.007, "#3c4650");
          slab(k, [[-0.08, 0.32], [0, 0.24], [0.08, 0.32], [0.04, 0.36], [-0.04, 0.36]], 0.009, "#2f3840");
          for (let i = 0; i < 3; i++) k.cylinder("shiny", [0, 0.007, 0.12 - i * 0.13], 0.004, 0.02, "#191614");
          // Out from the sides a little, the way arms lie, and one bent at the elbow, back across the body.
          k.place([0.22, 0.007, 0.24], -0.35, () => slab(k, [[-0.065, 0], [0.065, 0], [0.058, -0.5], [-0.058, -0.5]], 0.005, "#36404a"));
          k.place([-0.22, 0.007, 0.24], 0.45, () => {
            slab(k, [[-0.065, 0], [0.065, 0], [0.06, -0.27], [-0.06, -0.27]], 0.005, "#36404a");
            k.place([0, 0.001, -0.25], -1.2, () => slab(k, [[-0.06, 0.02], [0.06, 0.02], [0.055, -0.26], [-0.055, -0.26]], 0.005, "#36404a"));
          });
        });
      });
      for (const side of [-1, 1]) {
        k.place([p.x + side * 0.17, floorAt(p.x + side * 0.17, p.z - 0.9), p.z - 0.9], Math.PI + side * 0.2, () => {
          k.box("shiny", [-0.045, 0, -0.13], [0.045, 0.06, 0.13], "#1d1714");
          k.box("shiny", [-0.042, 0.05, -0.12], [0.042, 0.12, 0], "#1d1714");
        });
      }
    }, (p) => [0.45, 0.8].every((legs) => room.isClear(p.add(new Vector3(0, 0, -legs)), 0.25)) && [0, 0.9].every((legs) => s.clearOfDoors(p.add(new Vector3(0, 0, -legs)), 0.5)));
    footprints(s, room);
    // All along the wall, getting higher.
    for (const y of [0.6, 1.2, 1.7, 2.2]) if (Math.random() < 0.6) wallMark(s, room, y > 1.5 ? MARK.smear : MARK.hand, 0.26, y, rand(-0.4, 0.4));
    overhead(s, room, MARK.smear, 0.3);
    wallMark(s, room, MARK.crack, 1, 1.6);
  },
  killed: (s, room) => {
    s.onFloor(room, 0.4, (k, p) => {
      for (let i = 0; i < 3; i++) k.flat("mark", MARK.stain, [p.x + rand(-0.12, 0.12), 0.018 + i * 0.0006, p.z + rand(-0.12, 0.12)], rand(0.9, 1.2), rand(0.9, 1.2), rand(0, 6));
      k.flat("mark", MARK.drag, [p.x + 0.5, 0.0205, p.z], 1.3, 0.7, rand(-0.3, 0.3));
    }, (p) => p.x + 1.15 < room.maxX);
    floorMark(s, room, MARK.stain, 0.5);
    for (let i = rand(1, 2.9) | 0; i > 0; i--) wallMark(s, room, MARK.smear, 0.3, rand(0.9, 1.5), rand(-0.6, 0.6));
    wallMark(s, room, MARK.stain, 0.6, 1.2);
    for (let i = 0; i < 2; i++) {
      s.onWall(room, 0.4, 0.4, 1.4, (k) => {
        k.picture("mark", MARK.dent, [0, 1.4, 0.004], 0.4, 0.4, rand(0, 6));
        shards(k, room, 0.08, 0.5, 0.3);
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
    }, (p) => s.clearOfDoors(p, 0.48));
    // Nowhere to put that without it being in the way.
    if (!packed) s.onFloor(room, 0.3, (k, p) => k.place([p.x, 0, p.z], rand(0, 6), () => suitcase(k, 0, 0, 0, 0.5, 0.16, "#4a3220")));
    // What they dropped on the way out.
    for (let i = rand(1, 2.99) | 0; i > 0; i--) s.onFloor(room, 0.45, (k, p) => garment(k, p.x, p.z, pick(["#3a3034", "#333b42", "#55503f"])));
    if (Math.random() < 0.5) s.onFloor(s.world.house.rooms.hallway, 0.45, (k, p) => garment(k, p.x, p.z, "#333b42"));
  },
};
