import { Vector3 } from "@babylonjs/core";
import type { Ghost, Omen } from "./ghost";
import type { Room } from "./house";

export type ActionName = "footsteps" | "knock" | "door" | "lights" | "radio" | "throw" | "flashlight" | "window" | "curtain" | "appear" | "watch";

export interface Action {
  name: ActionName;
  /** Added to pressure; a full burst is 1. */
  cost: number;
  /** Seconds before it can be chosen again. */
  cooldown: number;
  /** How fitting it is right now. 0 means impossible. */
  score(g: Ghost): number;
  /** Does it, and reports what there was to notice. Null when there's nothing, or it's reported later. */
  run(g: Ghost): Omen | null;
}

const between = (min: number, max: number) => min + Math.random() * (max - min);

function nearestDoor(g: Ghost) {
  return g.world.doors
    .filter((d) => d.rooms.includes(g.room) && !d.isMoving)
    .map((door) => ({ door, distance: Math.hypot(door.center.x - g.position.x, door.center.z - g.position.z) }))
    .filter(({ distance }) => distance < 3.5)
    .sort((a, b) => a.distance - b.distance)[0]?.door;
}

/** The nearest spot on the room's walls, at knocking height. */
function nearestWall(room: Room, p: Vector3) {
  const spots = [
    new Vector3(room.minX, 1.4, p.z),
    new Vector3(room.maxX, 1.4, p.z),
    new Vector3(p.x, 1.4, room.minZ),
    new Vector3(p.x, 1.4, room.maxZ),
  ];
  return spots.sort((a, b) => Vector3.DistanceSquared(a, p) - Vector3.DistanceSquared(b, p))[0];
}

function nearestWindow(g: Ghost) {
  return g.world.windows
    .filter((w) => w.spec.room === g.room)
    .map((window) => ({ window, distance: Math.hypot(window.center.x - g.position.x, window.center.z - g.position.z) }))
    .filter(({ distance }) => distance < 3.5)
    .sort((a, b) => a.distance - b.distance)[0]?.window;
}

const itemsHere = (g: Ghost) => g.world.items.filter((i) => i.isResting && g.world.roomAt(i.mesh.position) === g.room);

export const ACTIONS: Action[] = [
  {
    name: "footsteps",
    cost: 0.12,
    cooldown: 25,
    score: (g) => (g.isMoving ? 0 : 1),
    run: (g) => {
      g.walkTo(g.pickDestination(), true);
      return { at: g.head, heard: "Heard footsteps that weren't mine", ending: { done: () => !g.isWalkingAloud, after: 0.3 } };
    },
  },
  {
    name: "knock",
    cost: 0.18,
    cooldown: 30,
    score: (g) => (g.isMoving || g.playerInRoom ? 0.3 : 1),
    run: (g) => {
      const window = Math.random() < 0.5 ? nearestWindow(g) : undefined;
      const at = window?.center ?? nearestWall(g.room, g.head);
      const count = Math.floor(between(2, 5));
      const gap = between(0.25, 0.8);
      for (let i = 0; i < count; i++) g.world.clock.after(i * gap, () => (window ? g.world.audio.tap(at) : g.world.audio.knock(at)));
      return { at, heard: window ? "Heard tapping on glass" : "Heard knocking", ending: { after: (count - 1) * gap + 0.4 } };
    },
  },
  {
    name: "door",
    cost: 0.25,
    cooldown: 20,
    score: (g) => {
      const door = nearestDoor(g);
      if (!door) return 0;
      return g.world.player.canSee(door.center) ? 0.5 : 1.5;
    },
    run: (g) => {
      const door = nearestDoor(g);
      if (!door) return null;
      const { name } = door.spec;
      const at = door.center;
      const ending = { done: () => !door.isMoving, after: 0.4 };
      if (!door.isOpen) {
        door.open();
        return { at, seen: `Saw the ${name} open by itself`, heard: "Heard a door creak open", ending };
      }
      const nastiness = 0.5 * g.temperament.aggression + 0.5 * g.agitation;
      if (Math.random() > nastiness) {
        door.close();
        return { at, seen: `Saw the ${name} close by itself`, heard: "Heard a door creak shut", ending };
      }
      door.slam();
      if (door.rooms.includes(g.world.player.room) && Math.random() < g.temperament.aggression) door.holdShut(between(3, 7));
      return { at, seen: `Saw the ${name} slam`, heard: "Heard a door slam", ending };
    },
  },
  {
    name: "lights",
    cost: 0.2,
    cooldown: 25,
    score: (g) => (g.room.lit ? 1.8 : 0.4),
    run: (g) => {
      const { room, world } = g;
      // Anyone in the room notices; from outside you have to be looking in.
      const at = world.player.room === room ? world.player.position.add(world.player.forward.scale(0.2)) : room.light.position;
      if (!room.lit) {
        room.setLit(true);
        room.flicker.start(0.6);
        world.audio.click(room.light.position);
        return { at, seen: `The ${room.name} light came on by itself`, ending: { after: 0.8 } };
      }
      room.flicker.start(1.5);
      if (Math.random() < 0.6) {
        world.clock.after(1.5, () => {
          room.setLit(false);
          world.audio.click(room.light.position);
        });
      }
      return { at, seen: `The ${room.name} light flickered`, ending: { after: 1.8 } };
    },
  },
  {
    name: "radio",
    cost: 0.25,
    cooldown: 40,
    score: (g) => (g.world.roomAt(g.world.radio.mesh.position) === g.room ? 1.5 : 0),
    run: (g) => {
      const { radio } = g.world;
      if (radio.on && Math.random() < 0.3) radio.setOn(false);
      else {
        if (!radio.on) radio.setOn(true);
        const duration = radio.voice();
        return { at: radio.mesh.position, heard: "Heard a voice on the radio", ending: { after: duration + 0.2 } };
      }
      return {
        at: radio.mesh.position,
        seen: "Saw the radio switch itself off",
        heard: "Heard the radio cut out",
        ending: { after: 0.5 },
      };
    },
  },
  {
    name: "throw",
    cost: 0.3,
    cooldown: 35,
    score: (g) => (itemsHere(g).length > 0 ? 0.6 + g.agitation : 0),
    run: (g) => {
      const items = itemsHere(g);
      const item = items[Math.floor(Math.random() * items.length)];
      const angle = between(0, Math.PI * 2);
      let direction = new Vector3(Math.sin(angle), 0, Math.cos(angle));
      // A nasty one throws toward the player.
      if (g.playerInRoom && Math.random() < g.temperament.aggression) {
        direction = g.world.player.position.subtract(item.mesh.position);
        direction.y = 0;
        direction.normalize();
      }
      const velocity = direction.scale(between(1.5, 3 + 3 * g.agitation));
      velocity.y = between(1, 2.5);
      item.launch(velocity, false);
      return {
        at: item.mesh.position,
        seen: `Saw the ${item.mesh.name} fly across the ${g.room.name}`,
        heard: "Heard something fall",
        ending: { done: () => item.isResting || item.held, after: 0.3 },
      };
    },
  },
  {
    name: "flashlight",
    cost: 0.35,
    cooldown: 45,
    score: (g) => (g.world.player.flashlightOn && g.playerDistance < 4.5 ? 0.5 + g.agitation : 0),
    run: (g) => {
      const blackout = Math.random() < g.agitation ? between(2, 5) : 0;
      const stutter = between(0.6, 1.4);
      g.world.player.flicker.start(stutter, blackout);
      return {
        at: g.world.player.position,
        heard: blackout > 0 ? "My flashlight died" : "My flashlight flickered",
        // A blackout is noted once it's fully dark, not after the light has come back.
        ending: { after: stutter + 0.3 },
      };
    },
  },
  {
    name: "window",
    cost: 0.25,
    cooldown: 30,
    score: (g) => {
      const window = nearestWindow(g);
      if (!window || window.isMoving) return 0;
      return window.isOpen ? 1 : 0.6;
    },
    run: (g) => {
      const window = nearestWindow(g);
      if (!window) return null;
      const name = `${window.spec.room.name} window`;
      const at = window.center;
      const ending = { done: () => !window.isMoving, after: 0.4 };
      if (!window.isOpen) {
        window.open();
        return { at, seen: `Saw the ${name} open by itself`, heard: "Heard a window slide open", ending };
      }
      if (Math.random() > 0.5 * g.temperament.aggression + 0.5 * g.agitation) {
        window.close();
        return { at, seen: `Saw the ${name} close by itself`, heard: "Heard a window slide shut", ending };
      }
      window.slam();
      return { at, seen: `Saw the ${name} slam shut`, heard: "Heard a window slam", ending };
    },
  },
  {
    name: "curtain",
    cost: 0.15,
    cooldown: 35,
    score: (g) => {
      const curtain = nearestWindow(g)?.curtain;
      if (!curtain || curtain.isMoving) return 0;
      // Mostly worth doing for an audience.
      return g.world.player.canSee(curtain.center) ? 0.8 : 0.15;
    },
    run: (g) => {
      const window = nearestWindow(g);
      if (!window) return null;
      const { curtain } = window;
      const verb = curtain.isOpen ? "close" : "open";
      curtain.toggle();
      return {
        at: curtain.center,
        seen: `Saw the ${window.spec.room.name} curtain ${verb} by itself`,
        ending: { done: () => !curtain.isMoving, after: 0.3 },
      };
    },
  },
  {
    name: "watch",
    cost: 0.8,
    cooldown: 90,
    score: (g) => {
      const window = nearestWindow(g);
      if (!window || g.agitation < 0.2 || !g.canWatchThrough(window)) return 0;
      return g.world.player.canSee(window.outside) ? 0.4 : 1.6;
    },
    run: (g) => {
      const window = nearestWindow(g);
      if (window) g.manifest(window); // noted if and when the player sees it
      return null;
    },
  },
  {
    name: "appear",
    cost: 0.9,
    cooldown: 90,
    score: (g) => {
      const d = g.playerDistance;
      if (g.agitation < 0.35 || d < 2.5 || d > 9 || !g.room.isClear(g.position)) return 0;
      if (!g.world.player.hasLineOfSight(g.head)) return 0;
      // Better to be found than to pop into view.
      return g.world.player.canSee(g.head) ? 0.6 : 2;
    },
    run: (g) => {
      g.manifest(); // noted if and when the player sees it
      return null;
    },
  },
];
