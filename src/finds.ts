import { Color3, MeshBuilder, StandardMaterial, Vector3, type DynamicTexture, type Mesh } from "./babylon";
import { drawTexture } from "./drawn";
import type { Ghost } from "./ghost";
import type { Room } from "./house";
import { isMotel } from "./site";
import { unitOf } from "./channel";
import { together } from "./together";
import { ADDED, drawPaper, SHEET, writePapers, type Paper } from "./papers";
import { Scene } from "./signs";
import { shuffled, vary, the } from "./vary";
import type { Interactable, World } from "./world";

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/** What something can be put away in. */
const KEEPS = ["drawer", "cupboard"];
/** Drawn half as finely as it's shown when read. */
const COARSE = 2;
/** Metres from something for it to be put down again. */
const PUT_DOWN = 2.6;
/** How often something they've read has more on it, once the house is working against them, and how many may altogether. */
const ADDS = 0.45;
const MOST_ADDED = 3;

/** Something lying about, to be read. */
export class Find implements Interactable {
  /** Times it's been read. */
  looks = 0;
  added?: string;

  constructor(
    private finds: Finds,
    readonly mesh: Mesh,
    readonly paper: Paper,
    readonly room: Room,
    private texture: DynamicTexture | null,
  ) {}

  label() {
    if (this.finds.isReading) return "Put it back";
    return `${this.paper.hand === "photograph" ? "Look at" : "Read"} ${the(this.paper.name)}`;
  }

  interact() {
    this.finds.read(this);
  }

  /** Where it lies, as it is now. */
  redraw() {
    if (!this.texture) return;
    drawSmall(this.texture.getContext() as CanvasRenderingContext2D, this);
    this.texture.update();
  }
}

function drawSmall(c: CanvasRenderingContext2D, { paper, looks, added }: Pick<Find, "paper" | "looks" | "added">) {
  // Whatever size it was made: the wall sheets in traces.ts are full size.
  c.setTransform(c.canvas.width / SHEET.width, 0, 0, c.canvas.height / SHEET.height, 0, 0);
  drawPaper(c, paper, looks, added);
}

/** What's been left in drawers, behind cupboard doors and on the walls, and the player reading it. */
export class Finds {
  readonly all: Find[] = [];
  /** In the order they were found. */
  readonly found: Find[] = [];
  private reading: Find | null = null;
  private readonly page: CanvasRenderingContext2D;
  private changes = 0;

  constructor(
    private world: World,
    private ghost: Ghost,
    private element: HTMLElement,
  ) {
    this.page = element.querySelector("canvas")!.getContext("2d")!;
  }

  /** Two or three to a room, none of them where it says by rule. */
  leave() {
    const { world } = this;
    const { past, statement, rooms } = world;
    const s = new Scene(world);
    const papers = writePapers(past, past.third, statement.asBuilt, this.ghost.haunting.name === "spiteful");
    const used = new Set<unknown>();
    const count = new Map<Room, number>(rooms.map((r) => [r, 0]));
    for (const paper of papers) {
      const order = shuffled(rooms).sort((a, b) => count.get(a)! - count.get(b)!);
      for (const room of order) {
        const [keeps] = shuffled(world.openables.filter((o) => o.room === room && KEEPS.includes(o.name) && !used.has(o)));
        // Out of sight where it can be, though not always.
        if (keeps && Math.random() < 0.75) {
          used.add(keeps);
          const sheet = this.sheet(room, paper);
          keeps.hold(sheet.mesh);
          this.add(sheet.mesh, paper, room, sheet.texture);
        } else if (!this.pin(s, room, paper)) continue;
        count.set(room, count.get(room)! + 1);
        break;
      }
    }
  }

  private pin(s: Scene, room: Room, paper: Paper) {
    return s.onWall(
      room,
      0.34,
      0.42,
      1.45,
      (k) =>
        k.place([0, 1.45, 0], 0, () => {
          const sheet = this.sheet(room, paper, 0.26, 0.325);
          k.box("matte", [-0.13, -0.1625, 0.001], [0.13, 0.1625, 0.004], "#8a836f");
          k.place([0, 0, 0.006], Math.PI, () => k.pose(sheet.mesh));
          this.add(sheet.mesh, paper, room, sheet.texture);
        }, 0, rand(-0.06, 0.06)),
      { inReach: true },
    );
  }

  /** Something that's in its place. */
  add(mesh: Mesh, paper: Paper, room: Room, texture: DynamicTexture | null = null) {
    mesh.isPickable = true;
    const find = new Find(this, mesh, paper, room, texture);
    this.all.push(find);
    this.world.player.knowOf(find);
    return find;
  }

  private sheet(room: Room, paper: Paper, width = 0.2, height = 0.25) {
    const { scene } = this.world;
    const mat = new StandardMaterial("find", scene);
    const texture = drawTexture(scene, "find", SHEET.width / COARSE, SHEET.height / COARSE, (c) => drawSmall(c, { paper, looks: 0 }), false, true);
    mat.diffuseTexture = texture;
    mat.specularColor = Color3.Black();
    mat.backFaceCulling = false;
    mat.twoSidedLighting = true;
    const mesh = MeshBuilder.CreatePlane("find", { width, height }, scene);
    mesh.material = mat;
    mesh.receiveShadows = true;
    room.light.includedOnlyMeshes.push(mesh);
    return { mesh, texture };
  }

  /** Holds it up to read. Reading it again puts it down. */
  read(find: Find) {
    const { audio, player } = this.world;
    if (this.reading === find) return this.putDown();
    this.reading = find;
    audio.paper(find.mesh.getAbsolutePosition());
    this.world.makeNoise(player.position, 0.05);
    if (!this.found.includes(find)) this.found.push(find);
    else this.reread(find);
    const c = this.page;
    c.canvas.width = SHEET.width;
    c.canvas.height = SHEET.height;
    drawPaper(c, find.paper, find.looks, find.added);
    find.redraw();
    // It's the ghost that comes nearer.
    find.looks++;
    this.element.hidden = false;
  }

  /** There may be more on it than there was. */
  private reread(find: Find) {
    const { hold, heart, clock } = this.world;
    // In the motel, once it's got hold of them, it has signed them in: the last line of the register is theirs.
    const checksIn = isMotel && find.paper.name === "register";
    if (find.added || find.paper.hand === "photograph" || hold.stage < 2 || this.changes >= MOST_ADDED || (!checksIn && Math.random() > ADDS)) return;
    this.changes++;
    // Whoever's reading it: a guest's game reads its own finds, and the line is about them.
    const sign = unitOf(together.seat);
    find.added = checksIn ? vary("checked in", [`${sign}. In ${clock.timeOfNight()}. Staying on.`, `${sign}. No room written. Never out.`, `${sign}. One night. Then another.`]) : vary("added", ADDED);
    heart.frighten(0.25);
    hold.add("noticed");
  }

  /** What's been found added to papers on reading them again, by each paper's place in `all`, for a visit left in the middle. */
  keepAdded(): [number, string][] {
    return this.all.flatMap((f, i): [number, string][] => (f.added ? [[i, f.added]] : []));
  }

  restoreAdded(added: [number, string][]) {
    for (const [i, text] of added) {
      const find = this.all[i];
      if (!find || typeof text !== "string" || find.added) continue;
      find.added = text;
      this.changes++;
      find.redraw();
    }
  }

  putDown() {
    if (!this.reading) return;
    this.reading = null;
    this.element.hidden = true;
  }

  get isReading() {
    return this.reading !== null;
  }

  update() {
    const { reading } = this;
    if (!reading) return;
    const { player } = this.world;
    const away = Vector3.Distance(player.position, reading.mesh.getAbsolutePosition()) > PUT_DOWN;
    // Nobody goes on reading with it in front of them.
    if (away || player.isOut || player.hiding || this.ghost.isInTheirFace) this.putDown();
  }
}
