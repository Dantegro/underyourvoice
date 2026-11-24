import { Observable, type AbstractMesh, type Scene, type Vector3 } from "@babylonjs/core";
import { Acoustics } from "./acoustics";
import type { GameAudio } from "./audio";
import type { Clock } from "./clock";
import type { Door } from "./door";
import type { Heart } from "./heart";
import type { House, Room } from "./house";
import type { Notebook } from "./notebook";
import type { Player } from "./player";
import type { FrontDoor, Item, LightSwitch, Radio } from "./props";
import type { HouseWindow } from "./window";

/** Something the player can use with E. */
export interface Interactable {
  readonly mesh: AbstractMesh;
  label(): string;
  interact(): void;
}

/** Everything the player and the ghost share. */
export class World {
  player!: Player;
  heart!: Heart;
  doors: Door[] = [];
  windows: HouseWindow[] = [];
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
    const acoustics = new Acoustics(this);
    // The radio is built before the player.
    audio.tracePath = (at) => (this.player ? acoustics.pathFrom(at) : { from: at, distance: 1, loss: 0 });
  }

  get rooms(): Room[] {
    return Object.values(this.house.rooms);
  }

  get interactables(): Interactable[] {
    const windows = this.windows.flatMap((w) => [w, w.curtain]);
    return [...this.doors, ...windows, ...this.switches, ...this.items, this.radio, this.frontDoor];
  }

  roomAt(p: Vector3) {
    return this.rooms.find((r) => r.contains(p)) ?? this.house.rooms.hallway;
  }

  isIndoors(p: Vector3) {
    return this.rooms.some((r) => r.contains(p));
  }

  /** The player could plausibly hear something happen here. */
  canHear(at: Vector3) {
    const { distance, loss } = this.audio.tracePath(at);
    return Math.exp(-0.45 * loss) * Math.min(1, 2 / distance) > 0.15;
  }

  makeNoise(at: Vector3, loudness: number) {
    this.onNoise.notifyObservers({ at: at.clone(), loudness });
  }
}
