import { Observable, type AbstractMesh, type Scene, type Vector3 } from "@babylonjs/core";
import type { GameAudio } from "./audio";
import type { Clock } from "./clock";
import type { Door } from "./door";
import type { House, Link, Room } from "./house";
import type { Notebook } from "./notebook";
import type { Player } from "./player";
import type { FrontDoor, Item, LightSwitch, Radio } from "./props";

const OPEN_DOOR_LOSS = 0.25;
const SHUT_DOOR_LOSS = 1;
const ARCHWAY_LOSS = 0.15;
const WALL_LOSS = 1.3;
const MAX_LOSS = 2.2;

/** Something the player can use with E. */
export interface Interactable {
  readonly mesh: AbstractMesh;
  label(): string;
  /** `hard` is true while sprinting. */
  interact(hard: boolean): void;
}

/** Everything the player and the ghost share. */
export class World {
  player!: Player;
  doors: Door[] = [];
  switches: LightSwitch[] = [];
  items: Item[] = [];
  radio!: Radio;
  frontDoor!: FrontDoor;

  /** Noise the player causes, loudness 0..1. The ghost listens to this. */
  readonly onNoise = new Observable<{ at: Vector3; loudness: number }>();

  constructor(
    readonly scene: Scene,
    readonly clock: Clock,
    readonly audio: GameAudio,
    readonly house: House,
    readonly notebook: Notebook,
  ) {
    audio.soundLoss = (at) => this.soundLoss(at);
  }

  get rooms(): Room[] {
    return Object.values(this.house.rooms);
  }

  get interactables(): Interactable[] {
    return [...this.doors, ...this.switches, ...this.items, this.radio, this.frontDoor];
  }

  roomAt(p: Vector3) {
    return this.rooms.find((r) => r.contains(p)) ?? this.house.rooms.hallway;
  }

  /**
   * How much the house blocks sound between a point and the player. Sound takes the easiest route through doorways,
   * or goes straight through a shared wall.
   */
  soundLoss(at: Vector3) {
    if (!this.player) return 0;
    // Things in a doorway or against a wall count as being on both sides of it.
    const near = (p: Vector3) => this.rooms.filter((r) => r.contains(p, 0.3));
    const loss = new Map<Room, number>(near(at).map((r) => [r, 0]));
    const edges: [Room, Room, number][] = this.house.links.map((l) => [...l.rooms, this.linkLoss(l)]);
    const { bathroom, bedroom } = this.house.rooms;
    edges.push([bathroom, bedroom, WALL_LOSS]);
    for (let pass = 0; pass < this.rooms.length; pass++) {
      for (const [a, b, cost] of edges) {
        loss.set(b, Math.min(loss.get(b) ?? MAX_LOSS, (loss.get(a) ?? MAX_LOSS) + cost));
        loss.set(a, Math.min(loss.get(a) ?? MAX_LOSS, (loss.get(b) ?? MAX_LOSS) + cost));
      }
    }
    return Math.min(MAX_LOSS, ...near(this.player.position).map((r) => loss.get(r) ?? MAX_LOSS));
  }

  /** The player could plausibly hear something happen here. */
  canHear(at: Vector3) {
    const distance = Math.hypot(at.x - this.player.position.x, at.z - this.player.position.z);
    return Math.exp(-0.45 * this.soundLoss(at)) * Math.min(1, 2 / distance) > 0.15;
  }

  private linkLoss(link: Link) {
    const door = this.doors.find((d) => d.spec === link);
    if (!door) return ARCHWAY_LOSS;
    return door.isOpen || door.isMoving ? OPEN_DOOR_LOSS : SHUT_DOOR_LOSS;
  }

  makeNoise(at: Vector3, loudness: number) {
    this.onNoise.notifyObservers({ at: at.clone(), loudness });
  }
}
