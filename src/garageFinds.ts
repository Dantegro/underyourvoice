import { Color3, MeshBuilder, StandardMaterial, Vector3, type Mesh } from "./babylon";
import { rollOf, seedOf } from "./caseNumber";
import { drawTexture } from "./drawn";
import type { Room } from "./house";
import { drawPaper, SHEET, type Paper } from "./papers";
import type { Household, Past } from "./past";
import { isInPit } from "./rim";
import { CAR, PIT, SAFE_X } from "./stationSpots";
import type { Interactable, World } from "./world";

/** The parts of the case number the garage's own finds are picked from: whose stock is kept back, and what's under the drain. */
const STOCK_PART = 921;
/** Where the drain is in the pit's floor, and how big its cover. */
export const DRAIN = { x: CAR.x, z: 1.73, size: 0.26 };
/** How long after the cover's lifted it counts as just now, for what stands at the rim (`rim.ts`). */
const JUST_LIFTED = 25;

/** What each household brought in, in the garage's own words. */
const WORK: Record<Household, string> = {
  family: "Estate car. Brakes.",
  elderly: "Saloon. Won't start.",
  lodger: "Motorcycle. Chain.",
  nurse: "Small car. Tyres.",
};

/**
 * The owner's work book (2026-12-11), open on the office desk: every car in, and whose, a line a job. All three households are
 * in it, with their years, so it pairs each surname with its year the way the notices do, and every name in it can be run.
 * The two that something happened to never came back for theirs. And the leaf after one of them is torn out: the year that's
 * still going on, for whoever reads it with the pump's dial and the key book, though it says nothing of what happened.
 */
function workBook(past: Past): Paper {
  const rows = [
    { household: past.household, year: past.year, collected: false, torn: past.happening !== "left" },
    { household: past.other.household, year: past.other.year, collected: false, torn: false },
    { household: past.third.household, year: past.third.year, collected: true, torn: false },
  ].sort((a, b) => a.year - b.year);
  const lines = ["LANE'S GARAGE. WORK BOOK.", ""];
  for (const r of rows) {
    lines.push(`${r.year}  ${past.surnames[r.household].toUpperCase()}`, `  ${WORK[r.household]}`, r.collected ? "  Collected. Paid." : "  NOT COLLECTED.");
    if (r.torn) lines.push("  [next leaf torn out]");
    lines.push("");
  }
  const torn = rows.find((r) => r.torn);
  return {
    name: "work book",
    hand: "written",
    lines,
    gist: `The garage's work book: ${rows.map((r) => `${past.surnames[r.household]}, ${r.year}${r.collected ? "" : ", never collected"}`).join("; ")}.${torn ? ` A leaf torn out after ${torn.year}.` : ""}`,
    names: rows.map((r) => r.household),
  };
}

/**
 * Down the drain in the pit's floor, under its cover (2026-12-11): the pit was filled in twice, and something went down before
 * it was. A key's tag, with a name, from whoever's hand it was in: one of the key book's, never given back. If nobody did
 * anything, the tag of whoever left, dropped there in the dark.
 */
function tag(past: Past): Paper {
  const keyed = past.happening !== "left";
  const whose = keyed ? past.by : past.household;
  return {
    name: "key tag",
    hand: "typed",
    lines: ["LANE'S GARAGE", "KEY 4. WORKSHOP.", "", "Signed out to", `${past.surnames[whose]}.`, "", "Not to be copied."],
    gist: `A key tag from down the drain in the pit: the workshop key, signed out to ${past.surnames[whose]}.`,
    of: keyed ? { keys: true } : { household: whose },
  };
}

/** Kept back in the cold room for one of the two: called for by nobody since. */
function stock(past: Past, household: Household, year: number): Paper {
  return {
    name: "stock card",
    hand: "written",
    lines: ["COLD ROOM.", "", `Kept back for ${past.surnames[household]}.`, String(year), "", "Not called for.", "Not to be sold.", "Not to be thrown out."],
    gist: `A card on a crate in the cold room: kept back for ${past.surnames[household]}, ${year}, and never called for.`,
    of: { household },
  };
}

/** A sheet to read, lying where it's put. */
function sheet(world: World, room: Room, paper: Paper, width: number, height: number, at: Vector3, yaw = 0): Mesh {
  const { scene } = world;
  const mat = new StandardMaterial("find", scene);
  const texture = drawTexture(scene, "find", SHEET.width / 2, SHEET.height / 2, (c) => {
    c.setTransform(c.canvas.width / SHEET.width, 0, 0, c.canvas.height / SHEET.height, 0, 0);
    drawPaper(c, paper);
  }, false, true);
  mat.diffuseTexture = texture;
  mat.specularColor = Color3.Black();
  const mesh = MeshBuilder.CreatePlane("find", { width, height }, scene);
  mesh.material = mat;
  mesh.receiveShadows = true;
  room.light.includedOnlyMeshes.push(mesh);
  // Planes face -z: laid face up, its top away from the reader.
  mesh.position.copyFrom(at);
  mesh.rotation.set(Math.PI / 2, yaw, 0);
  // The tag's is made hidden, and what isn't drawn may never have its place worked out for aiming at.
  mesh.computeWorldMatrix(true);
  world.finds.add(mesh, paper, room, texture);
  return mesh;
}

/**
 * The drain's cover in the pit's floor, lifted by hand from down there, kneeling to it: the only way to it. Under it, the tag. Whether it's
 * up is where the cover is, so a guest's game is sent it, and the tag shows with it.
 */
export class Drain {
  private cover: Mesh;
  private tag: Mesh;
  private pick!: Mesh;
  liftedAt = -Infinity;

  constructor(
    private world: World,
    workshop: Room,
    past: Past,
  ) {
    const { scene } = world;
    const { x, z, size } = DRAIN;
    const floor = -PIT.deep;
    // The hole under it, black, and the tag lying in it.
    const hole = MeshBuilder.CreateGround("drain-hole", { width: size - 0.02, height: size - 0.02 }, scene);
    hole.position.set(x, floor + 0.001, z);
    const black = new StandardMaterial("drain-hole", scene);
    black.diffuseColor = new Color3(0.01, 0.01, 0.01);
    black.specularColor = Color3.Black();
    hole.material = black;
    hole.isPickable = false;
    workshop.light.includedOnlyMeshes.push(hole);
    this.tag = sheet(world, workshop, tag(past), 0.09, 0.11, new Vector3(x + 0.02, floor + 0.003, z), 0.5);
    this.tag.setEnabled(false);
    // The grating, iron, rusted to the frame.
    this.cover = MeshBuilder.CreateBox("drain-cover", { width: size, height: 0.014, depth: size }, scene);
    const iron = new StandardMaterial("drain-cover", scene);
    iron.diffuseColor = Color3.FromHexString("#1d1b18");
    iron.specularColor = new Color3(0.05, 0.05, 0.05);
    this.cover.material = iron;
    this.cover.position.set(x, floor + 0.007, z);
    this.cover.receiveShadows = true;
    this.cover.isPickable = false;
    workshop.light.includedOnlyMeshes.push(this.cover);
    // What it's lifted by: bigger than it, since it's reached for from crouching beside it.
    const pick = MeshBuilder.CreateBox("drain-pick", { width: 0.5, height: 0.3, depth: 0.5 }, scene);
    pick.position.set(x, floor + 0.15, z);
    pick.visibility = 0;
    pick.computeWorldMatrix(true);
    const lift: Interactable = {
      mesh: pick,
      shared: true,
      label: () => (!this.isUp && isInPit(world) ? "Lift the drain cover" : ""),
      interact: () => this.lift(),
    };
    world.player.knowOf(lift);
    this.pick = pick;
  }

  get isUp() {
    // With room for the rounding a guest's game is sent it with.
    return Math.abs(this.cover.position.x - DRAIN.x) > 0.05;
  }

  /** Lifted just now: what's down there with them knows. */
  get isJustLifted() {
    return this.world.clock.time - this.liftedAt < JUST_LIFTED;
  }

  private lift(quiet = false) {
    if (this.isUp) return;
    // Off to the side, leaning on the pit's wall.
    this.cover.position.set(DRAIN.x + 0.28, -PIT.deep + 0.13, DRAIN.z + 0.05);
    this.cover.rotation.z = 1.2;
    this.tag.setEnabled(true);
    // Out of the way of the tag, which is aimed at under it: by being off, which a guest's game is sent, as it is the cover's place.
    this.pick.setEnabled(false);
    if (quiet) return;
    // Knelt to, and they stay down there, low, with their back to the rim. Only the officer at it: a guest's lifting it is done
    // by the host's game, whose officer may be anywhere.
    const { player } = this.world;
    if (isInPit(this.world) && Math.hypot(player.position.x - DRAIN.x, player.position.z - DRAIN.z) < 1) player.isCrouched = true;
    this.liftedAt = this.world.clock.time;
    this.world.audio.slide(this.cover.position);
    this.world.makeNoise(this.cover.position, 0.4);
  }

  keep() {
    return this.isUp;
  }

  restore(up: boolean) {
    if (up) this.lift(true);
  }
}

/** Builds what the garage has to be read that the house hasn't: the work book, the stock card, and the drain and its tag. */
export function leaveGarageFinds(world: World) {
  const { house, past } = world;
  const { rooms } = house;
  const roll = rollOf(seedOf(STOCK_PART));
  // The work book open on top of the safe, in the office's corner, read from the room.
  const office = rooms.study;
  const top = new Vector3(SAFE_X, 0.75, office.minZ + 0.27);
  const kit = house.kits.get(office)!;
  kit.box("cloth", [top.x - 0.27, top.y, top.z - 0.18], [top.x + 0.27, top.y + 0.012, top.z + 0.18], "#2a2f3a");
  kit.box("matte", [top.x - 0.26, top.y + 0.012, top.z - 0.17], [top.x - 0.005, top.y + 0.02, top.z + 0.17], "#a39a80");
  kit.box("matte", [top.x + 0.005, top.y + 0.012, top.z - 0.17], [top.x + 0.26, top.y + 0.022, top.z + 0.17], "#a39a80");
  sheet(world, office, workBook(past), 0.24, 0.3, new Vector3(top.x + 0.13, top.y + 0.0225, top.z), Math.PI);
  // The cold room's crate, with its card: for one of the two.
  const cold = rooms["dining room"];
  if (cold) {
    const ofIt = roll() < 0.5;
    const household = ofIt ? past.household : past.other.household;
    const year = ofIt ? past.year : past.other.year;
    const ck = house.kits.get(cold)!;
    const at = new Vector3((cold.minX + cold.maxX) / 2, 0, cold.maxZ - 1.15);
    ck.solid("crate", [at.x - 0.3, 0, at.z - 0.22], [at.x + 0.3, 0.42, at.z + 0.22]);
    ck.box("wood", [at.x - 0.3, 0, at.z - 0.22], [at.x + 0.3, 0.42, at.z + 0.22], "#5a4a34");
    for (const y of [0.1, 0.3]) ck.box("wood", [at.x - 0.305, y, at.z - 0.225], [at.x + 0.305, y + 0.05, at.z + 0.225], "#4a3c2a");
    sheet(world, cold, stock(past, household, year), 0.15, 0.19, new Vector3(at.x + 0.05, 0.425, at.z), Math.PI + 0.25);
  }
  world.drain = new Drain(world, rooms["back hall"], past);
}
