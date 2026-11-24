import type { Ghost } from "./ghost";
import type { ActionName } from "./ghostActions";
import type { Room } from "./house";
import type { Entry, EntryKind } from "./notebook";
import { vary } from "./vary";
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
/** Seconds dispatch remembers what they last heard, to compare. */
const COMPARE_WITHIN = 180;
const COMPARE_CHANCE = 0.6;

const OPENINGS = [
  "neighbors say there's noise in that house and nobody's answering. Take a look around. I'm here if you need me.",
  "got a noise complaint for that address. Nobody's supposed to be living there. Have a look, and call me if you need me.",
  "third call tonight about that house. Caller hung up each time. See what's going on. I'll be on this channel.",
  "someone reported lights on in there, and the place is empty. Walk it through for me. I'm here if you need anything.",
];

/** Asked out of the blue, so being asked gives nothing away about what's real. */
const QUESTIONS = [
  "Anything to report?",
  "It's gone quiet. What's happening in there?",
  "Talk to me. What have you got?",
  "Checking in. Seen anything?",
  "How's it looking in there?",
  "You've been quiet a while. Anything?",
  "Need something for the log. What have you got?",
  "Still with me? What's going on?",
];

/** Reactions to what the player chooses to tell. They never explain it away. */
const REACTIONS: Partial<Record<EntryKind, string[]>> = {
  footsteps: [
    "Copy. You're the only unit on scene.",
    "Copy. There's nobody else on that call, officer.",
    "Footsteps. Copy. Don't follow them.",
    "Copy. Were they coming or going? No, never mind.",
  ],
  knock: ["Copy knocking. Don't answer it.", "Copy. The last caller said the same.", "Copy. How many knocks? ...All right.", "Don't knock back. Copy?"],
  door: [
    "Copy. Keep a clear path to the exit.",
    "Doors. That's in the old reports too.",
    "Copy. Don't let one close behind you.",
    "Copy that. Which ones did you leave open?",
  ],
  lights: [
    "Copy. Power company shows no faults on that street.",
    "Copy. Keep that flashlight close.",
    "Power to that house was cut off in spring, officer.",
    "Copy. If they go out, stay where you are.",
  ],
  radio: ["That's not us, officer.", "Copy. Nothing's broadcasting on that band.", "Copy. Don't listen to it.", "A voice. Copy. Did it know your name?"],
  throw: [
    "Copy. Keep moving, don't stand in one place.",
    "Things don't move on their own, officer.",
    "Copy. Was it thrown at you, or near you?",
    "Copy. Keep something solid at your back.",
  ],
  flashlight: [
    "That's a new flashlight, officer.",
    "Copy. If you can't see, don't move.",
    "Copy. Find a light switch, just in case.",
    "Copy. Same thing happened to the last unit.",
  ],
  window: [
    "That house was locked up, officer.",
    "Copy. Shut it, and stay away from the glass.",
    "Copy. Nothing should be able to open those.",
    "Windows. Copy. Was anything outside?",
  ],
  curtain: ["Copy. Don't look behind it.", "Curtains. Copy.", "Copy. Leave it alone.", "Copy. There's no draft tonight, officer."],
  figure: [
    "Say again? That house is supposed to be empty.",
    "Copy. Don't go near it.",
    "...Copy. What did it look like? Actually, don't tell me.",
    "Copy. If you want out, the door's your call.",
  ],
  exit: [
    "Stay calm. Wait, then try it again.",
    "Copy. Don't stop trying that door.",
    "Copy. Give it a few seconds. Don't turn your back.",
    "It opened fine for you on the way in. Try again.",
  ],
};
const OTHER_REACTIONS = ["Copy that.", "Copy. Stay sharp in there."];

const TEMPERAMENT_CLUES: Record<Ghost["temperament"]["name"], string[]> = {
  shy: ["Neighbors say whatever's in there keeps away from people.", "One note here just says: it hides.", "Every caller said the same. It's gone when you get there."],
  playful: [
    "Old reports say things got moved around in there, like a game.",
    "One kid told an officer it wanted to play.",
    "Caller last year said it felt like being teased.",
  ],
  hostile: [
    "The last officer out there wouldn't go back in. Said it was angry.",
    "Two people have been hurt at that address.",
    "There's a warning on this file. Doesn't say what for. Just: don't go alone.",
  ],
};

const HABIT_CLUES: Record<ActionName, string[]> = {
  footsteps: ["One caller only ever complained about someone walking.", "Old complaint here about pacing, all night."],
  knock: ["One caller kept asking who was knocking.", "There's a list here of times. All of them say: knocked again."],
  door: ["Last tenants took half the doors off before they left.", "Landlord replaced the hinges in there twice."],
  lights: ["Power company's been out there nine times. Never found a fault.", "Every electrician that went out there refused to go back."],
  radio: ["There's a complaint here about a radio. Says it talked back.", "One tenant threw out four radios in a month."],
  throw: ["Last tenant had stitches. Said something was thrown.", "One report's just a list of broken dishes."],
  flashlight: ["An officer lost their light in there once. Batteries were fine.", "Last unit's report says: bring spare batteries. Underlined."],
  window: ["Every caller mentioned the windows. Always open, whatever the weather.", "The windows were painted shut. Didn't help, it says."],
  curtain: ["One tenant nailed the curtains shut.", "Neighbor says the curtains move. Place has been empty for months."],
  watch: ["A neighbor reported a face at the glass. From the outside.", "Someone out there keeps reporting a prowler. Never any footprints."],
  appear: ["Two people have reported seeing someone in there. Same description.", "There's a sketch in this file. I'd rather not describe it."],
};

const ROOM_CLUES = (room: string) => [
  `The last call from there was about the ${room}.`,
  `One of these reports only talks about the ${room}.`,
  `Previous owners kept the ${room} locked. Doesn't say why.`,
];

const COMPANY = [
  "Still with you.",
  "Breathe. You're all right.",
  "I'm right here.",
  "Take your time.",
  "Nice and slow.",
  "You're doing fine.",
  "I've got all night.",
  "I'm not going anywhere.",
];

/** Added when dispatch heard it recently enough to compare. */
const CLOSER = ["It's closer than before.", "That's nearer than last time.", "Whatever that was, it's come closer."];
const FURTHER = ["It's further off than before.", "That's fainter than last time.", "It's moved away from you."];
const SAME = ["Same as before.", "It hasn't gone anywhere.", "Still there."];

/** The other end of the walkie-talkie. Knows things the player can't: the house's history, and what it hears. */
export class Dispatch {
  private told = 0;
  /** True things about this visit's ghost, in the order they'll come up. */
  private clues: string[];
  /** Seconds spent in each room, to send the player where they haven't been. */
  private visited = new Map<Room, number>();
  private lastHeard: { distance: number; at: number } | null = null;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    const { temperament, favorite } = ghost;
    const likes = Object.entries(temperament.likes) as [ActionName, number][];
    const habit = likes.sort((a, b) => b[1] - a[1])[0][0];
    this.clues = [pick(ROOM_CLUES(favorite.name)), pick(TEMPERAMENT_CLUES[temperament.name]), pick(HABIT_CLUES[habit])];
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

  opening() {
    return pick(OPENINGS);
  }

  question() {
    return vary("question", QUESTIONS);
  }

  reactTo(entry: Entry) {
    this.told++;
    return vary(`react ${entry.kind}`, REACTIONS[entry.kind] ?? OTHER_REACTIONS);
  }

  reactToNothing() {
    return vary("react nothing", ["Copy. Keep looking.", "Copy that. Stay sharp.", "All right. Don't get comfortable.", "Copy. Quiet's good. Usually."]);
  }

  lookingInto() {
    return vary("looking into", ["I'll see what else is on file.", "Let me dig through the old reports.", "Give me a minute, I'll pull the file again."]);
  }

  company() {
    const { heart, player } = this.world;
    if (heart.intensity > 0.6) return vary("company scared", ["I can hear your breathing. Slow it down.", "In through the nose. That's it.", "Easy. Just stand still a moment."]);
    if (!player.flashlightOn) return vary("company dark", ["Get a light on if you can.", "It'll feel better with a light on."]);
    return vary("company", COMPANY);
  }

  quiet() {
    return vary("quiet", ["Quiet a second. I'm listening.", "Hold still, and hold the button down.", "Okay. Don't move. Listening.", "Turning you up. Not a sound."]);
  }

  onlyYou() {
    return vary("only you", ["All I can hear is you. Stand still and ask me again.", "That's just your boots. Stop moving and try again.", "Can't hear past you. Keep still next time."]);
  }

  /** What comes through an open mic. True, but never says where. */
  hear() {
    const { ghost, world } = this;
    if (ghost.manifested) return vary("hear visible", ["Officer... there's someone in there with you.", "That's not you. Who is that?", "Somebody just breathed into the mic."]);
    if (Math.random() < CANT_TELL_CHANCE) return vary("hear unsure", ["Too much noise on the line. I can't tell.", "Lost it. Couldn't make anything out.", "Something, but the line's bad. Sorry."]);

    const { distance } = world.audio.tracePath(ghost.head);
    const line = this.describe(distance, ghost.isMoving);
    const before = this.lastHeard;
    this.lastHeard = { distance, at: world.clock.time };
    if (!before || world.clock.time - before.at > COMPARE_WITHIN || distance > FAINT || before.distance > FAINT) return line;
    if (Math.random() > COMPARE_CHANCE) return line;
    const change = distance - before.distance;
    const compared = change < -1.5 ? vary("closer", CLOSER) : change > 1.5 ? vary("further", FURTHER) : vary("same", SAME);
    return `${line} ${compared}`;
  }

  private describe(distance: number, moving: boolean) {
    if (distance < NEXT_TO_YOU) {
      return vary("hear next to", ["...Who's that breathing next to you?", "Don't move. It's right there.", "Someone's standing with you. Aren't they?", "That's close. That's really close."]);
    }
    if (distance < NEARBY) {
      return moving
        ? vary("hear near moving", ["Footsteps. Close, and they're not yours.", "Something's walking. Near you.", "I hear steps. You're standing still, right?"])
        : vary("hear near", ["Something's near you. It's not moving.", "There's something there. It's waiting.", "I can hear something close by. Just... there."]);
    }
    if (distance < FAINT) {
      return moving
        ? vary("hear far moving", ["Something's moving. Not close.", "Steps, I think. A long way in.", "Something's on the move in there. Not near you."])
        : vary("hear far", ["Maybe something, further in. Can't be sure.", "Faint. Could be something, could be the house.", "There's a sound, but it's a ways off."]);
    }
    return vary("hear nothing", ["Just you.", "Nothing. Only you.", "Dead quiet on this end.", "I've got nothing but you breathing."]);
  }

  order(): Order {
    const { player, rooms, doors } = this.world;
    const elsewhere = rooms.filter((r) => r !== player.room);

    const options: Order[] = [];
    const least = elsewhere.sort((a, b) => (this.visited.get(a) ?? 0) - (this.visited.get(b) ?? 0))[0];
    options.push({
      line: vary("order check", [`When you can, check the ${least.name}.`, `Have you been through the ${least.name} yet? Take a look.`, `Do me a walk-through of the ${least.name}.`]),
      report: `Checked the ${least.name}`,
      check: this.spend(least, 4),
    });

    const dark = elsewhere.filter((r) => !r.lit);
    if (dark.length > 0) {
      const room = pick(dark);
      options.push({
        line: vary("order light", [`See if you can get a light on in the ${room.name}.`, `I'd feel better with a light on in the ${room.name}.`]),
        report: `Light's on in the ${room.name}`,
        check: () => room.lit,
      });
    }
    const open = doors.filter((d) => d.isOpen);
    if (open.length > 0) {
      const door = pick(open);
      const { name } = door.spec;
      options.push({
        line: vary("order door", [`Do me a favor and shut the ${name}.`, `Don't leave the ${name} open.`]),
        report: `Shut the ${name}`,
        check: () => !door.isOpen && !door.isMoving,
      });
    }
    const ajar = this.world.windows.filter((w) => w.isOpen).map((w) => w.spec.room);
    if (ajar.length > 0) {
      const room = pick(ajar);
      options.push({
        line: vary("order window", [`Shut that ${room.name} window if you pass it.`, `Get the ${room.name} window closed, would you?`]),
        report: `Shut the ${room.name} window`,
        check: () => this.world.windows.every((w) => w.spec.room !== room || (!w.isOpen && !w.isMoving)),
      });
    }
    if (this.told >= 2) {
      const room = pick(elsewhere);
      options.push({
        line: vary("order wait", [`If you're up to it, wait in the ${room.name} for twenty seconds. Just listen.`, `Try something for me. Twenty seconds in the ${room.name}. Don't do anything.`]),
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
