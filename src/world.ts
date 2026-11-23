import { Observable, type AbstractMesh, type Scene, type Vector3 } from "@babylonjs/core";
import type { GameAudio } from "./audio";
import type { Clock } from "./clock";
import type { Door } from "./door";
import type { House, Room } from "./house";
import type { Player } from "./player";
import type { Item, LightSwitch, Radio } from "./props";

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

  /** Noise the player causes, loudness 0..1. The ghost listens to this. */
  readonly onNoise = new Observable<{ at: Vector3; loudness: number }>();

  constructor(
    readonly scene: Scene,
    readonly clock: Clock,
    readonly audio: GameAudio,
    readonly house: House,
  ) {}

  get rooms(): Room[] {
    return Object.values(this.house.rooms);
  }

  get interactables(): Interactable[] {
    return [...this.doors, ...this.switches, ...this.items, this.radio];
  }

  roomAt(p: Vector3) {
    return this.rooms.find((r) => r.contains(p)) ?? this.house.rooms.hallway;
  }

  makeNoise(at: Vector3, loudness: number) {
    this.onNoise.notifyObservers({ at: at.clone(), loudness });
  }
}
