import type { Room } from "./house";
import type { Entry, EntryKind } from "./notebook";
import type { World } from "./world";

/** Something dispatch has asked for. */
export interface Order {
  /** As dispatch says it. */
  line: string;
  /** As the player reports it done. */
  report: string;
  /** Called every frame; true once it's been carried out. */
  check(dt: number): boolean;
}

const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

/** Replies to each kind of report, before and after dispatch starts taking it seriously. */
const REPLIES: Record<EntryKind, { calm: string[]; uneasy: string[] }> = {
  footsteps: {
    calm: ["Copy. Could be squatters. Stay sharp.", "Copy footsteps. Anyone with you in there?"],
    uneasy: ["Copy. You're the only unit on scene, officer.", "Footsteps again? Keep your back to a wall."],
  },
  knock: {
    calm: ["Copy knocking. Old pipes, probably.", "Copy. Try announcing yourself."],
    uneasy: ["Copy knocking. Nobody should be in there to knock.", "Copy. Don't answer it."],
  },
  door: {
    calm: ["Copy. Probably a draft.", "Copy that. Check for open windows."],
    uneasy: ["Doors again. Copy.", "Copy. Keep a clear path to the exit."],
  },
  lights: {
    calm: ["Copy. The wiring's old out there.", "Copy, we'll let the power company know."],
    uneasy: ["Copy. Power company shows no faults on that street.", "Copy. Keep that flashlight close."],
  },
  radio: {
    calm: ["Copy. Probably picking up a trucker.", "Copy. Sure it's not our channel?"],
    uneasy: ["That's not us, officer.", "Copy. What was it saying? Never mind, don't answer that."],
  },
  throw: {
    calm: ["Copy. Something knocked over? Check for animals.", "Copy that. Watch your step."],
    uneasy: ["Things don't move on their own, officer.", "Copy. Keep moving, don't stand in one place."],
  },
  flashlight: {
    calm: ["Copy. Check your batteries when you're back.", "Copy. Use the house lights if you can."],
    uneasy: ["That's a new flashlight, officer.", "Copy. If you can't see, don't move."],
  },
  figure: {
    calm: ["Say again? You saw someone? Records show that house is empty.", "Copy. Did they say anything?"],
    uneasy: ["Officer, listen to me. Don't go near it.", "Copy. If you want out, get out. Nobody will hold it against you."],
  },
  exit: {
    calm: ["Copy. Doors stick in this weather. Try it again.", "Copy. Put your shoulder into it."],
    uneasy: ["Copy. Keep trying that door. Don't stop trying.", "Stay calm. Wait, then try it again."],
  },
};

/** Odd reports before dispatch stops explaining them away. */
const UNEASY_AFTER = 4;

/** The other end of the walkie-talkie. Decides what to say, and what to ask for, from what's actually going on. */
export class Dispatch {
  private oddReports = 0;
  private sawFigure = false;
  /** Seconds spent in each room, to send the player where they haven't been. */
  private visited = new Map<Room, number>();

  constructor(private world: World) {}

  get uneasy() {
    return this.sawFigure || this.oddReports >= UNEASY_AFTER;
  }

  update(dt: number) {
    const room = this.world.player.room;
    this.visited.set(room, (this.visited.get(room) ?? 0) + dt);
  }

  replyTo(entry: Entry) {
    // Judged before counting this one, so the first sighting still gets disbelief.
    const line = pick(REPLIES[entry.kind][this.uneasy ? "uneasy" : "calm"]);
    this.oddReports++;
    if (entry.kind === "figure") this.sawFigure = true;
    return line;
  }

  replyToAllClear() {
    return this.uneasy ? pick(["Copy all clear. If you say so.", "All clear? Copy."]) : pick(["Copy, all clear.", "Copy that. Keep looking."]);
  }

  replyToDone() {
    return pick(["Copy, good work.", "Copy that.", "Good. Thanks, officer."]);
  }

  advice(order: Order | null) {
    const { player, heart, rooms } = this.world;
    if (!player.flashlightOn || player.flicker.level === 0) return "Get some light on before you go any further.";
    if (heart.intensity > 0.5) return "You sound out of breath. Stand still a minute.";
    if (order) return `Same as before. ${order.line}`;
    if (this.sawFigure) return "You've seen enough. The front door's your call.";
    if (rooms.every((r) => !r.lit)) return "Find some light switches. No sense doing this in the dark.";
    return this.uneasy ? "Don't stay anywhere too long." : "Keep looking around. Call in anything odd.";
  }

  /** Something worth asking for right now, given what was just reported, or null. */
  order(about?: Entry): Order | null {
    const { player, rooms, doors, radio } = this.world;
    const elsewhere = rooms.filter((r) => r !== player.room);

    // Dispatch can't know where a noise came from, but the player can go and find out.
    const source = about && SOUNDS.includes(about.kind) ? elsewhere.find((r) => r.name === about.room) : undefined;
    if (source && Math.random() < 0.6) {
      return { line: "See if you can find where that came from.", report: "Found where it came from", check: () => player.room === source };
    }
    if (about?.kind === "radio" && radio.on) {
      return { line: "Go and turn that thing off.", report: "Radio's off", check: () => !radio.on };
    }

    const options: Order[] = [];
    const least = elsewhere.sort((a, b) => (this.visited.get(a) ?? 0) - (this.visited.get(b) ?? 0))[0];
    options.push({ line: `Check the ${least.name}.`, report: `Checked the ${least.name}`, check: this.spend(least, 4) });

    const dark = elsewhere.filter((r) => !r.lit);
    if (dark.length > 0) {
      const room = pick(dark);
      options.push({ line: `Get the light on in the ${room.name}.`, report: `Light's on in the ${room.name}`, check: () => room.lit });
    }
    const open = doors.filter((d) => d.isOpen);
    if (open.length > 0) {
      const door = pick(open);
      const name = door.rooms[1].name;
      options.push({ line: `Shut the ${name} door.`, report: `Shut the ${name} door`, check: () => !door.isOpen && !door.isMoving });
    }
    if (this.uneasy) {
      const room = pick(elsewhere);
      options.push({
        line: `Hold position in the ${room.name} for twenty seconds. Just listen.`,
        report: `Held position in the ${room.name}`,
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

/** Reports of noises that came from somewhere in particular. */
const SOUNDS: EntryKind[] = ["footsteps", "knock", "door", "throw"];
