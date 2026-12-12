import { Color3, MeshBuilder, StandardMaterial, Vector3, type Mesh, type Texture } from "./babylon";
import { drawTexture } from "./drawn";
import { PASSAGES, type Room } from "./house";
import type { World } from "./world";

/**
 * Somebody's shadow on the floor ahead of them, from behind (2026-11-29). In a lit passage with their flashlight off, walking
 * away from its lamp, it's a step behind them, and the lamp throws its shadow forward along the floor past their feet. They have
 * no shadow of their own, so at first it can pass for theirs; then it moves when they don't, stopping a beat after they stop and
 * coming one step nearer. Turned round to, there's nothing, and the shadow's gone. It's really there.
 */

/** Metres behind them, and to one side, and how near it comes once they've stopped. */
const BEHIND = 1.05;
const ASIDE = 0.3;
const CLOSES_TO = 0.6;
/** Seconds it takes to catch up with where it's going: what makes it stop a beat after them. */
const LAGS = 0.35;
/** Seconds still before it comes the one step nearer. */
const THEN_NEARER = 0.6;
/** How tall what casts it is, the longest the shadow gets, how wide, and how dark. */
const TALL = 1.9;
const LONGEST = 5;
const WIDE = 0.8;
const DARKNESS = 0.75;
/** Metres from the lamp they may be (what's behind them has to be past it too), and how squarely they have to be walking away from it (cosine). */
const FROM_LAMP = [1.9, 3.9];
const AWAY = 0.55;
/** Seconds it lasts, and to come and go. */
const LASTS = [5, 9];
const COMES = 0.6;
const GOES = 0.8;
/** Cosine: looking this far round toward it, it isn't there. */
const LOOKS_BACK = -0.15;
/** Cosine: the floor ahead is low in what they see, so this far off straight ahead counts as looking at it. */
const SEES = 0.45;
/** Metres up, for whether a wall is in its way along the floor: clear of what lies on the floor. */
const LOW = 0.6;

/** Metres it keeps from the passage's walls. */
const IN_ROOM = 0.3;
/** Less than this and it hasn't moved: setting a mesh's place redraws the shadows it's in, even to the same value. */
const MOVED = 1e-4;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** Puts it there, turned and sized so, only where that's a change. */
function moveTo(mesh: Mesh, x: number, y: number, z: number, turn: number, wide: number, tall: number) {
  if (Vector3.DistanceSquared(mesh.position, new Vector3(x, y, z)) > MOVED * MOVED) mesh.position.set(x, y, z);
  if (Math.abs(mesh.rotation.y - turn) > MOVED) mesh.rotation.y = turn;
  if (Math.abs(mesh.scaling.x - wide) > MOVED || Math.abs(mesh.scaling.y - tall) > MOVED) mesh.scaling.set(wide, tall, 1);
}

export class Trail {
  readonly mesh: Mesh;
  /** What of it climbs the wall ahead. */
  readonly wall: Mesh;
  private readonly floorPicture: Texture;
  private readonly wallPicture: Texture;
  seenFor = 0;
  /** Where it stands, which is really where it is. */
  readonly at = new Vector3();
  /** It came the one step nearer once they'd stopped, for the step to be heard. */
  onNearer: ((at: Vector3) => void) | null = null;
  private room: Room | null = null;
  private side = 1;
  private age = 0;
  private lasts = 0;
  private goes = 0;
  private still = 0;
  private hasNeared = false;
  private readonly target = new Vector3();
  private readonly mid = new Vector3();
  private readonly head = new Vector3();

  constructor(private world: World) {
    const { scene } = world;
    // Its feet at the near end and its head at the far one, softer and fainter the further from its feet. Two of it: what lies
    // on the floor, and what of it climbs the wall the floor runs into, each showing its own part of the picture.
    const make = (name: string) => {
      const texture = drawTexture(
        scene,
        name,
        128,
        384,
        (c, w, h) => {
          c.clearRect(0, 0, w, h);
          const blob = (x: number, y: number, rx: number, ry: number, blur: number) => {
            c.filter = `blur(${blur}px)`;
            c.beginPath();
            c.ellipse(x * w, y * h, rx * w, ry * h, 0, 0, Math.PI * 2);
            c.fill();
          };
          const fade = (y: number) => `rgba(0,0,0,${(0.35 + 0.65 * y).toFixed(3)})`;
          // Top of the picture is the far end: the head, with one shoulder higher.
          c.fillStyle = fade(0.1);
          blob(0.5, 0.08, 0.13, 0.055, 9);
          c.fillStyle = fade(0.2);
          blob(0.5, 0.14, 0.07, 0.03, 8);
          blob(0.47, 0.19, 0.32, 0.04, 8);
          blob(0.14, 0.33, 0.06, 0.13, 7);
          blob(0.86, 0.31, 0.06, 0.13, 7);
          c.fillStyle = fade(0.45);
          blob(0.5, 0.33, 0.25, 0.14, 7);
          c.fillStyle = fade(0.7);
          blob(0.5, 0.58, 0.24, 0.16, 6);
          c.fillStyle = fade(0.95);
          blob(0.43, 0.83, 0.08, 0.15, 4);
          blob(0.57, 0.83, 0.08, 0.15, 4);
        },
        true,
      );
      const mat = new StandardMaterial(name, scene);
      mat.diffuseColor = Color3.Black();
      mat.specularColor = Color3.Black();
      mat.emissiveColor = Color3.Black();
      mat.disableLighting = true;
      mat.opacityTexture = texture;
      mat.backFaceCulling = false;
      const mesh = MeshBuilder.CreatePlane(name, { width: 1, height: 1 }, scene);
      mesh.material = mat;
      mesh.isPickable = false;
      mesh.setEnabled(false);
      return { mesh, texture };
    };
    ({ mesh: this.mesh, texture: this.floorPicture } = make("trail"));
    ({ mesh: this.wall, texture: this.wallPicture } = make("trail-wall"));
    this.mesh.rotation.x = Math.PI / 2;
  }

  get isShowing() {
    return this.room !== null;
  }

  /** Where to look to see it. */
  get center() {
    return this.mid;
  }

  get roomName() {
    return this.room?.name;
  }

  /** A lit passage, the flashlight off, walking away from its lamp. */
  canStart() {
    const { player, heart } = this.world;
    if (!this.world.isIndoors(player.position) || player.flashlightOn || heart.isStill || heart.isRunning) return false;
    const room = player.room;
    // Thrown along the floor by a lamp above its head: one standing lower throws it up the walls instead.
    if (!PASSAGES.includes(room.name) || room.shining < 0.7 || room.light.position.y < TALL + 0.3) return false;
    const bulb = room.light.position;
    const away = new Vector3(player.position.x - bulb.x, 0, player.position.z - bulb.z);
    const distance = away.length();
    if (distance < FROM_LAMP[0] || distance > FROM_LAMP[1]) return false;
    const forward = this.flatForward();
    return Vector3.Dot(forward, away.scaleInPlace(1 / distance)) > AWAY;
  }

  show() {
    this.room = this.world.player.room;
    this.side = Math.random() < 0.5 ? 1 : -1;
    this.age = this.goes = this.still = 0;
    this.seenFor = 0;
    this.hasNeared = false;
    this.lasts = between(LASTS);
    this.aim(BEHIND);
    this.at.copyFrom(this.target);
    this.mesh.setEnabled(true);
    this.place();
  }

  hide() {
    this.room = null;
    this.mesh.setEnabled(false);
    this.wall.setEnabled(false);
  }

  update(dt: number) {
    const { room } = this;
    if (!room) return;
    const { player, heart } = this.world;
    this.age += dt;
    const back = this.at.subtract(player.position);
    back.y = 0;
    // Turned round to, it isn't there: not fading, just not.
    if (Vector3.Dot(this.flatForward(), back.normalize()) > LOOKS_BACK) return this.hide();
    // On into the next passage it keeps up, by this one's lamp, for as long as that lasts.
    if (!PASSAGES.includes(player.room.name) || room.shining < 0.4) return this.hide();
    // A light of their own on, and it fades into it.
    if (player.flashlightOn || this.age > this.lasts) this.goes += dt;
    if (this.goes >= GOES) return this.hide();
    this.still = heart.isStill ? this.still + dt : 0;
    if (this.still > THEN_NEARER && !this.hasNeared) {
      this.hasNeared = true;
      this.onNearer?.(this.at);
    }
    this.aim(this.hasNeared && this.still > 0 ? CLOSES_TO : BEHIND);
    // It follows where it's going a little late, so it goes on a beat after they stop.
    Vector3.LerpToRef(this.at, this.target, 1 - Math.exp(-dt / LAGS), this.at);
    // Its far end, the head, is what's ahead of them on the floor.
    if (player.canSee(this.head) && player.isFacing(this.head, SEES)) this.seenFor += dt;
    this.place();
  }

  private flatForward() {
    const f = this.world.player.forward;
    return new Vector3(f.x, 0, f.z).normalize();
  }

  private aim(behind: number) {
    const { position } = this.world.player;
    const f = this.flatForward();
    // Kept inside the passage they're in, so it's never left standing in a wall or the room past it.
    const { minX, maxX, minZ, maxZ } = this.world.player.room;
    const x = position.x - f.x * behind - f.z * ASIDE * this.side;
    const z = position.z - f.z * behind + f.x * ASIDE * this.side;
    this.target.set(Math.min(maxX - IN_ROOM, Math.max(minX + IN_ROOM, x)), 0, Math.min(maxZ - IN_ROOM, Math.max(minZ + IN_ROOM, z)));
  }

  private place() {
    const room = this.room!;
    const bulb = room.light.position;
    const dir = new Vector3(this.at.x - bulb.x, 0, this.at.z - bulb.z);
    const out = Math.max(0.2, dir.length());
    dir.scaleInPlace(1 / out);
    // As a lamp above head height throws it: the further out from under the lamp, the longer.
    const drop = Math.max(0.3, bulb.y - TALL);
    const length = Math.min(LONGEST, (out * TALL) / drop);
    // Up to whatever wall is in the way: a doorway it lies on through.
    const low = new Vector3(this.at.x, LOW, this.at.z);
    const blocker = this.world.player.blockerTo(new Vector3(this.at.x + dir.x * (length + 0.1), LOW, this.at.z + dir.z * (length + 0.1)), low);
    const reach = blocker ? Math.max(0.3, length + 0.1 - blocker.gap - 0.05) : length;
    // Where the floor runs into a wall, the rest of it goes up the wall: as high as the line from the lamp over its head meets it.
    const onWall = reach < length - 0.05 ? Math.max(0, bulb.y - (drop * (out + reach)) / out) : 0;
    const share = reach / length;
    this.mid.set(this.at.x + dir.x * reach * 0.5, 0, this.at.z + dir.z * reach * 0.5);
    if (onWall > 0.2) this.head.set(this.at.x + dir.x * (reach - 0.05), onWall * 0.8, this.at.z + dir.z * (reach - 0.05));
    else this.head.set(this.at.x + dir.x * reach * 0.85, 0.05, this.at.z + dir.z * reach * 0.85);
    const turn = Math.atan2(dir.x, dir.z);
    const wide = WIDE * (1 + 0.08 * length);
    const fade = Math.max(0, Math.min(1, this.age / COMES, 1 - this.goes / GOES)) * DARKNESS * room.flicker.shown;
    const { mesh, wall } = this;
    moveTo(mesh, this.mid.x, 0.012, this.mid.z, turn, wide, reach);
    // The feet's end of the picture on the floor, the head's up the wall.
    this.floorPicture.vScale = share;
    this.floorPicture.vOffset = 0;
    mesh.visibility = fade;
    wall.setEnabled(onWall > 0.2);
    if (onWall > 0.2) {
      moveTo(wall, this.at.x + dir.x * (reach - 0.03), onWall / 2, this.at.z + dir.z * (reach - 0.03), turn, wide, onWall);
      this.wallPicture.vScale = 1 - share;
      this.wallPicture.vOffset = share;
      wall.visibility = fade;
    }
  }
}
