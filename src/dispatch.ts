import type { Ghost } from "./ghost";
import type { ActionName } from "./ghostActions";
import type { Room } from "./house";
import type { Entry, EntryKind } from "./notebook";
import type { World } from "./world";

/** Something dispatch has asked for. Optional, and noticed without reporting back. */
export interface Order {
  /** As dispatch says it. */
  line: string;
  /** What the officer says once it's done. */
  report: string;
  /** Called every frame; true once it's been carried out. */
  check(dt: number): boolean;
}

const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

const NEXT_TO_YOU = 2.5;
const NEARBY = 5.5;
const FAINT = 9;
const CANT_TELL_CHANCE = 0.12;

/** Asked out of the blue, so being asked gives nothing away about what's real. */
const QUESTIONS = ["Anything to report?", "It's gone quiet. What's happening in there?", "Talk to me. What have you got?"];

/** Reactions to what the player chooses to tell. They never explain it away. */
const REACTIONS: Partial<Record<EntryKind, string[]>> = {
  footsteps: ["Copy. You're the only unit on scene.", "Copy. There's nobody else on that call, officer."],
  knock: ["Copy knocking. Don't answer it.", "Copy. The last caller said the same."],
  door: ["Copy. Keep a clear path to the exit.", "Doors. That's in the old reports too."],
  lights: ["Copy. Power company shows no faults on that street.", "Copy. Keep that flashlight close."],
  radio: ["That's not us, officer.", "Copy. Nothing's broadcasting on that band."],
  throw: ["Copy. Keep moving, don't stand in one place.", "Things don't move on their own, officer."],
  flashlight: ["That's a new flashlight, officer.", "Copy. If you can't see, don't move."],
  window: ["That house was locked up, officer.", "Copy. Shut it, and stay away from the glass."],
  curtain: ["Copy. Don't look behind it.", "Curtains. Copy."],
  figure: ["Say again? That house is supposed to be empty.", "Copy. Don't go near it."],
  exit: ["Stay calm. Wait, then try it again.", "Copy. Don't stop trying that door."],
};
const OTHER_REACTIONS = ["Copy that.", "Copy. Stay sharp in there."];

const TEMPERAMENT_CLUES: Record<Ghost["temperament"]["name"], string> = {
  shy: "Neighbors say whatever's in there keeps away from people.",
  playful: "Old reports say things got moved around in there, like a game.",
  hostile: "The last officer out there wouldn't go back in. Said it was angry.",
};

const HABIT_CLUES: Record<ActionName, string> = {
  footsteps: "One caller only ever complained about someone walking.",
  knock: "One caller kept asking who was knocking.",
  door: "Last tenants took half the doors off before they left.",
  lights: "Power company's been out there nine times. Never found a fault.",
  radio: "There's a complaint here about a radio. Says it talked back.",
  throw: "Last tenant had stitches. Said something was thrown.",
  flashlight: "An officer lost their light in there once. Batteries were fine.",
  window: "Every caller mentioned the windows. Always open, whatever the weather.",
  curtain: "One tenant nailed the curtains shut.",
  watch: "A neighbor reported a face at the glass. From the outside.",
  appear: "Two people have reported seeing someone in there. Same description.",
};

const COMPANY = ["Still with you.", "Breathe. You're all right.", "I'm right here.", "Take your time."];

/** The other end of the walkie-talkie. Knows things the player can't: the house's history, and what it hears. */
export class Dispatch {
  private told = 0;
  /** True things about this visit's ghost, in the order they'll come up. */
  private clues: string[];
  /** Seconds spent in each room, to send the player where they haven't been. */
  private visited = new Map<Room, number>();

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    const { temperament, favorite } = ghost;
    const likes = Object.entries(temperament.likes) as [ActionName, number][];
    const habit = likes.sort((a, b) => b[1] - a[1])[0][0];
    this.clues = [`The last call from there was about the ${favorite.name}.`, TEMPERAMENT_CLUES[temperament.name], HABIT_CLUES[habit]];
    this.clues.sort(() => Math.random() - 0.5);
  }

  update(dt: number) {
    const room = this.world.player.room;
    this.visited.set(room, (this.visited.get(room) ?? 0) + dt);
  }

  get clueCount() {
    return this.clues.length;
  }

  clue(index: number) {
    return this.clues[index];
  }

  question() {
    return pick(QUESTIONS);
  }

  reactTo(entry: Entry) {
    this.told++;
    return pick(REACTIONS[entry.kind] ?? OTHER_REACTIONS);
  }

  reactToNothing() {
    return pick(["Copy. Keep looking.", "Copy that. Stay sharp."]);
  }

  company() {
    return pick(COMPANY);
  }

  /** What comes through an open mic. True, but never says where. */
  hear() {
    const { ghost, world } = this;
    if (ghost.manifested) return "Officer... there's someone in there with you.";
    if (Math.random() < CANT_TELL_CHANCE) return "Too much noise on the line. I can't tell.";
    const { distance } = world.audio.tracePath(ghost.head);
    if (distance < NEXT_TO_YOU) return pick(["...Who's that breathing next to you?", "Don't move. It's right there."]);
    if (distance < NEARBY) return ghost.isMoving ? "Footsteps. Close, and they're not yours." : "Something's near you. It's not moving.";
    if (distance < FAINT) return ghost.isMoving ? "Something's moving. Not close." : "Maybe something, further in. Can't be sure.";
    return "Just you.";
  }

  order(): Order {
    const { player, rooms, doors } = this.world;
    const elsewhere = rooms.filter((r) => r !== player.room);

    const options: Order[] = [];
    const least = elsewhere.sort((a, b) => (this.visited.get(a) ?? 0) - (this.visited.get(b) ?? 0))[0];
    options.push({ line: `When you can, check the ${least.name}.`, report: `Checked the ${least.name}`, check: this.spend(least, 4) });

    const dark = elsewhere.filter((r) => !r.lit);
    if (dark.length > 0) {
      const room = pick(dark);
      options.push({ line: `See if you can get a light on in the ${room.name}.`, report: `Light's on in the ${room.name}`, check: () => room.lit });
    }
    const open = doors.filter((d) => d.isOpen);
    if (open.length > 0) {
      const door = pick(open);
      const { name } = door.spec;
      options.push({ line: `Do me a favor and shut the ${name}.`, report: `Shut the ${name}`, check: () => !door.isOpen && !door.isMoving });
    }
    const ajar = this.world.windows.filter((w) => w.isOpen).map((w) => w.spec.room);
    if (ajar.length > 0) {
      const room = pick(ajar);
      options.push({
        line: `Shut that ${room.name} window if you pass it.`,
        report: `Shut the ${room.name} window`,
        check: () => this.world.windows.every((w) => w.spec.room !== room || (!w.isOpen && !w.isMoving)),
      });
    }
    if (this.told >= 2) {
      const room = pick(elsewhere);
      options.push({
        line: `If you're up to it, wait in the ${room.name} for twenty seconds. Just listen.`,
        report: `Waited in the ${room.name}`,
        check: this.spend(room, 20),
      });
    }
    return pick(options);
  }

  /** True after the player has spent this long in the room in one go. */
  private spend(room: Room, seconds: number) {
    let spent = 0;
    return (dt: number) => {
      spent = this.world.player.room === room ? spent + dt : 0;
      return spent >= seconds;
    };
  }
}
