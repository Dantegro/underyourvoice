import { Color3, MeshBuilder, StandardMaterial, Vector3, type Mesh } from "./babylon";
import { drawTexture } from "./drawn";
import type { Ghost } from "./ghost";
import type { ActionName } from "./ghostActions";
import type { Room } from "./house";
import { happened, may } from "./gags";
import { isMotel, isRoadside, isStation } from "./site";
import { PHONE_AT } from "./stationSpots";
import { vary } from "./vary";
import type { Interactable, World } from "./world";

/** On the chest in the hallway, off the hook. */
// On the hall table, the motel's counter in the same place, or the garage's counter.
const AT = isStation ? new Vector3(...PHONE_AT) : new Vector3(0.8, 0.98, 3.86);
const RING_GAP = 2.6;
const RINGS_FOR = [17, 25];
/** Minutes from now that what it says hasn't happened yet, and seconds it goes on trying to make it true. */
const AHEAD = [2, 4];
const TRIES_FOR = 70;
/** How often it says what's going to happen, rather than something of its own. */
const FORETELLS = 0.65;
const LOUD = 0.6;
/**
 * The motel's switchboard, on the wall behind the telephone: a lamp for each room, which lights for the room a call is from
 * while it rings. The middle of its face, and how far apart its lamps are.
 */
const BOARD: [number, number, number] = [0.85, 1.17, 4.6];
const LAMPS_APART = 0.06;
const LAMPS_IN_ROW = 6;

/** Things it could do, as they'd write them down. */
const TO_COME: Partial<Record<ActionName, string[]>> = {
  knock: isRoadside ? ["Something's knocking.", "Heard knocking. Inside the building."] : ["Something's knocking.", "Heard knocking. Inside the house."],
  door: ["A door, by itself.", "Heard a door. I didn't touch it."],
  footsteps: ["Somebody's walking about. It isn't me.", "Footsteps. Not mine."],
  lights: ["The light's going.", "The lights are stuttering."],
  window: ["One of the windows is open.", "Heard a window go up."],
  ring: isRoadside ? ["One of the keys. For nobody.", "Somebody's at the keys."] : ["A bell. For nobody.", "Somebody rang one of the bells."],
  scratch: ["There's scratching in the wall."],
  flashlight: ["My flashlight's gone out.", "I've lost my light."],
};
const ITS_OWN = [
  isMotel ? "I'd like to report somebody in my room. They've got a flashlight." : isStation ? "I'd like to report somebody in my shop. They've got a flashlight." : "I'd like to report somebody in my house. They've got a flashlight.",
  "It's for you. ...It's always for you.",
  "There's a police officer in here. I can see the light moving about. Please send somebody.",
  "Don't hang up. They go away when I hang up.",
  "I can hear you in both ears.",
];

/**
 * Now and then (`gags.ts`) a person, ordinary and alive, who has the wrong number, on a line that's been cut for years. Never
 * explained: the next time it rings, it could be either.
 */
const WRONG_NUMBER = [
  "Hi, yeah. Is this Rosa's? ...Do you still deliver out this way? ...Hello?",
  "Oh. Sorry, I think I've got the wrong number. ...Is Dennis there? ...Okay. Sorry.",
  "Yeah, hi. I'm calling about the car? The blue one, in the paper? ...Is it still for sale?",
];

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** The line was cut off years ago, and it's off the hook. It rings for the ghost. */
export class Telephone implements Interactable {
  readonly mesh: Mesh;
  readonly room: Room;
  private until = 0;
  private nextRing = 0;
  private stopRing = () => {};
  private promise: { action: ActionName; said: string; from: number; until: number } | null = null;
  /** The switchboard's lamps, by room, and the one that's lit. */
  private readonly lamps = new Map<Room, Mesh>();
  private lit: Mesh | null = null;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    this.room = world.house.rooms.hallway;
    this.mesh = MeshBuilder.CreateBox("telephone", { width: 0.34, height: 0.3, depth: 0.5 }, world.scene);
    this.mesh.position.copyFrom(AT);
    this.mesh.visibility = 0;
    // Never drawn, so nothing else works out where it is, and aiming skips what isn't near the ray.
    this.mesh.computeWorldMatrix(true);
    world.player.knowOf(this);
    if (isMotel) this.switchboard();
  }

  /** In order as the keys are: the units by number, then the rest. */
  private switchboard() {
    const { scene, house, rooms } = this.world;
    const reception = this.room;
    const units = rooms.filter((r) => r.name.startsWith("room ")).sort((a, b) => a.name.localeCompare(b.name));
    const named = [...units, ...rooms.filter((r) => r !== reception && !units.includes(r))];
    const [mx, my, wall] = BOARD;
    const [width, height] = [LAMPS_IN_ROW * LAMPS_APART + 0.06, Math.ceil(named.length / LAMPS_IN_ROW) * 0.11 + 0.04];
    // Seen from reception, left to right and then down.
    const place = (i: number) => [mx + ((i % LAMPS_IN_ROW) - (LAMPS_IN_ROW - 1) / 2) * LAMPS_APART, my + height / 2 - 0.05 - Math.floor(i / LAMPS_IN_ROW) * 0.11];
    const k = house.kits.get(reception)!;
    // Local x runs the other way along the wall.
    k.place([mx, my, wall], Math.PI, () => {
      k.box("shiny", [-width / 2 - 0.02, -height / 2 - 0.02, 0], [width / 2 + 0.02, height / 2 + 0.02, 0.035], "#3a3a36");
      named.forEach((_, i) => {
        const [x, y] = place(i);
        k.box("shiny", [mx - x - 0.016, y - my - 0.016, 0.035], [mx - x + 0.016, y - my + 0.016, 0.038], "#2c2a26");
        k.box("shiny", [mx - x - 0.009, y - my - 0.009, 0.034], [mx - x + 0.009, y - my + 0.009, 0.041], "#4a3218");
      });
    });
    const face = MeshBuilder.CreatePlane("switchboard", { width, height }, scene);
    const mat = new StandardMaterial("switchboard", scene);
    mat.diffuseTexture = drawTexture(scene, "switchboard", 512, Math.round((512 * height) / width), (c, w, h) => {
      c.fillStyle = "#56544c";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#c9c0a4";
      c.textAlign = "center";
      named.forEach((room, i) => {
        const [x, y] = place(i);
        const unit = room.name.startsWith("room ");
        c.font = unit ? "bold 24px Georgia, serif" : "bold 12px Georgia, serif";
        // The room at the end has a line, and nothing written under its lamp.
        if (room !== house.rooms["end room"]) c.fillText(unit ? room.name.slice(5) : room.name.toUpperCase(), ((x - mx + width / 2) / width) * w, ((my + height / 2 - y + 0.042) / height) * h, (LAMPS_APART / width) * w - 4);
      });
    });
    mat.specularColor = Color3.Black();
    face.material = mat;
    face.receiveShadows = true;
    face.isPickable = false;
    reception.light.includedOnlyMeshes.push(face);
    face.position.set(mx, my, wall - 0.036);
    // Lit, a lamp is a disc of light over its glass, as bright whatever the room's lamp is doing.
    const glow = new StandardMaterial("switchboard-lit", scene);
    glow.disableLighting = true;
    glow.emissiveColor = new Color3(1, 0.5, 0.12);
    named.forEach((room, i) => {
      const [x, y] = place(i);
      const lamp = MeshBuilder.CreateDisc("switchboard-lamp", { radius: 0.013, tessellation: 12 }, scene);
      lamp.material = glow;
      lamp.isPickable = false;
      lamp.position.set(x, y, wall - 0.0425);
      lamp.setEnabled(false);
      this.lamps.set(room, lamp);
    });
  }

  /** The lamp for where it's calling from, while it rings. */
  private light(room: Room | null) {
    const lamp = room ? (this.lamps.get(room) ?? null) : null;
    if (lamp === this.lit) return;
    this.lit?.setEnabled(false);
    lamp?.setEnabled(true);
    this.lit = lamp;
  }

  get at() {
    return AT;
  }

  /** Used by a guest, it's answered in the host's game, as them (`mirror.ts`). */
  readonly shared = true;
  /** In a guest's game: it's ringing in the host's (`Mirror.extras`). */
  heardRinging = false;

  get isRinging() {
    return this.world.clock.time < this.until || this.heardRinging;
  }

  label() {
    // It won't cut into the radio, so nothing is offered that a press couldn't do.
    if (this.isRinging) return this.world.walkie.isFree ? "Answer it" : "";
    return "Listen to the telephone";
  }

  interact() {
    const { audio, player, walkie } = this.world;
    this.world.makeNoise(player.position, 0.1);
    if (this.isRinging) return this.answer();
    audio.deadClick(AT);
    if (walkie.isFree) walkie.overPhone("...", false);
  }

  /**
   * For as long as it's let ring, or `seconds`. `from`: the room it's calling from, lit on the switchboard. None when it isn't
   * the ghost calling (a search's call), or the board would say where it's searching.
   */
  ring(seconds = between(RINGS_FOR), from: Room | null = null) {
    this.until = this.world.clock.time + seconds;
    this.nextRing = 0;
    if (isMotel) this.light(from);
  }

  /** Picked up by somebody who isn't them. */
  pickUp() {
    this.until = 0;
    this.stopRing();
    this.world.audio.deadClick(AT);
  }

  /** Whoever was calling gives up. */
  stopRinging() {
    this.until = 0;
    this.stopRing();
  }

  /** And put down again. */
  hangUp() {
    this.world.audio.deadClick(AT);
  }

  private answer() {
    const { audio, clock, heart, hold, walkie } = this.world;
    // It would cut off whoever's on the radio, so it rings on.
    if (!walkie.isFree) return audio.deadClick(AT);
    this.until = 0;
    this.stopRing();
    audio.deadClick(AT);
    heart.frighten(0.25);
    hold.add("noticed");
    if (may("wrong number")) {
      happened("wrong number");
      return walkie.overPhone(vary("wrong number", WRONG_NUMBER), false, true);
    }
    const options = (Object.keys(TO_COME) as ActionName[]).filter((a) => a !== "flashlight" || this.world.player.flashlightOn);
    const action = options[Math.floor(Math.random() * options.length)];
    const { welfare } = this.world;
    const asking = welfare ? [`Is ${welfare.subject.name} there? ...I'll hold.`, `I rang about ${welfare.subject.name}. Did somebody come?`] : [];
    if (Math.random() > FORETELLS) return walkie.overPhone(vary(welfare ? "phone own welfare" : "phone own", [...ITS_OWN, ...asking]), true);
    const ahead = between(AHEAD) * 60;
    const said = clock.timeOfNight(clock.time + ahead);
    this.promise = { action, said, from: clock.time + ahead, until: clock.time + ahead + TRIES_FOR };
    walkie.overPhone(`${said}. ${vary(`phone ${action}`, TO_COME[action]!)}`, true);
  }

  update() {
    const { audio, clock } = this.world;
    if (this.lit && !this.isRinging) this.light(null);
    if (this.isRinging && clock.time >= this.nextRing) {
      this.nextRing = clock.time + RING_GAP;
      this.stopRing = audio.telephone(AT);
      this.world.audio.onLoud(AT, LOUD, 1);
    }
    // What it said would happen does, if it can manage it.
    const { promise } = this;
    if (!promise || clock.time < promise.from) return;
    // They may have lost the time it was to be at.
    if (clock.time > promise.until || clock.timeOfNight(promise.from) !== promise.said || this.ghost.tryTo(promise.action, true)) this.promise = null;
  }
}
