import { Vector3, type Scene } from "./babylon";
import type { Clock } from "./clock";
import { DOOR_HEIGHT, Room, type DoorSpec, type Outline, type Plan, type RoomName, type Rooms } from "./house";
import { furnishStation } from "./stationFurnish";
import { buildStationOutside } from "./stationOutside";
import { BACK, CORRIDOR, FLAT, FRONT_DOOR, PARTS_EDGE, SHOP, STOCK, WORKSHOP } from "./stationSpots";

const THICK = 0.2;

/** Which of the three that are only in some it has: the cold room, the lodger's room and the parts room. Mostly one or two. */
type Extra = "cold room" | "spare room" | "parts room";
const LAYOUTS: { odds: number; extras: Extra[] }[] = [
  { odds: 12, extras: [] },
  { odds: 22, extras: ["cold room"] },
  { odds: 9, extras: ["spare room"] },
  { odds: 8, extras: ["parts room"] },
  { odds: 16, extras: ["cold room", "spare room"] },
  { odds: 13, extras: ["cold room", "parts room"] },
  { odds: 7, extras: ["spare room", "parts room"] },
  { odds: 13, extras: ["cold room", "spare room", "parts room"] },
];
/** The nine it always has. */
const ALWAYS = 9;

/** Dev only: ?rooms=9 to 12. */
function rollExtras() {
  const wanted = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get("rooms")) : 0;
  const some = LAYOUTS.filter((l) => l.extras.length + ALWAYS === wanted);
  const options = some.length > 0 ? some : LAYOUTS;
  let left = Math.random() * options.reduce((sum, l) => sum + l.odds, 0);
  return (options.find((l) => (left -= l.odds) <= 0) ?? options[0]).extras;
}

/**
 * Lane's Garage, closed (notes/maps.md): a filling station on the highway, its workshop beside the shop, and the owner's flat
 * behind and east of them. Seen from above, +z up (away from the road) and +x right; "d" is a door, "o" a doorway with none:
 *
 *                            +--------+---------+-----------+-------------+-------------+
 *                            |restroom|stockroom| cold room |             |             |
 *     +----------------------+---d----+----d----+-----d-----+   kitchen   d spare room  |
 *     |  parts  |            d        back corridor         d             |             |
 *     |  room   d  workshop  +----d------------+------------+------o------+-------------+
 *     |         |  (pit)     d       shop      d   office   d living room d   bedroom   |
 *     |         |            |                 |            |             |             |
 *     +---------+===roller===+----glass front--+------------+-------------+-------------+
 *                  forecourt, the canopy over the pumps, and the highway
 *
 * The cold room, the parts room and the lodger's are only in some: without the cold room the stockroom runs on to the flat,
 * without the parts room the workshop is the whole west end, and without the lodger the kitchen runs on east. So its outline
 * is always the same three blocks, which is what the rain and the roof go by. The way in is the shop's door, which shuts
 * behind them as the house's front door does; the ways round are the workshop and the back corridor, and the office and the
 * flat.
 */
export function stationPlan(scene: Scene, clock: Clock): Plan {
  const extras = rollExtras();
  const has = (e: Extra) => extras.includes(e);
  const room = (name: RoomName, minX: number, maxX: number, minZ: number, maxZ: number) => new Room(scene, clock, name, minX, maxX, minZ, maxZ);
  const shop = room("shop", SHOP.minX, SHOP.maxX, 0, SHOP.maxZ);
  const office = room("office", SHOP.maxX + THICK, FLAT.minX - THICK, 0, SHOP.maxZ);
  const workshop = room("workshop", has("parts room") ? PARTS_EDGE + THICK : WORKSHOP.minX, SHOP.minX - THICK, 0, CORRIDOR.maxZ);
  const parts = has("parts room") ? room("parts room", WORKSHOP.minX, PARTS_EDGE, 0, CORRIDOR.maxZ) : undefined;
  const corridor = room("back corridor", SHOP.minX, FLAT.minX - THICK, CORRIDOR.minZ, CORRIDOR.maxZ);
  const restroom = room("restroom", SHOP.minX, STOCK.minX - THICK, BACK.minZ, BACK.maxZ);
  const cold = has("cold room") ? room("cold room", STOCK.maxX + THICK, FLAT.minX - THICK, BACK.minZ, BACK.maxZ) : undefined;
  const stock = room("stockroom", STOCK.minX, cold ? STOCK.maxX : FLAT.minX - THICK, BACK.minZ, BACK.maxZ);
  const living = room("living room", FLAT.minX, FLAT.split, 0, SHOP.maxZ);
  const bedroom = room("bedroom", FLAT.split + THICK, FLAT.maxX, 0, SHOP.maxZ);
  const spare = has("spare room") ? room("spare room", FLAT.split + THICK, FLAT.maxX, CORRIDOR.minZ, BACK.maxZ) : undefined;
  const kitchen = room("kitchen", FLAT.minX, spare ? FLAT.split : FLAT.maxX, CORRIDOR.minZ, BACK.maxZ);
  // The shop's tubes hang over the middle of it, between the shelves and the counter.
  const rooms: Rooms = {
    hallway: shop,
    study: office,
    passage: corridor,
    "back hall": workshop,
    "living room": living,
    kitchen,
    bathroom: restroom,
    bedroom,
    "utility room": stock,
    ...(cold && { "dining room": cold }),
    ...(spare && { "spare room": spare }),
    ...(parts && { "sewing room": parts }),
  };
  const outline: Outline = {
    main: { minX: WORKSHOP.minX - THICK, maxX: FLAT.minX, minZ: -THICK, maxZ: CORRIDOR.maxZ + THICK },
    rear: { minX: SHOP.minX - THICK, maxX: FLAT.minX, minZ: CORRIDOR.maxZ, maxZ: BACK.maxZ + THICK },
    wing: { minX: FLAT.minX - THICK, maxX: FLAT.maxX + THICK, minZ: -THICK, maxZ: BACK.maxZ + THICK },
  };

  return {
    rooms,
    outline,
    build({ wall, divider, outer, casing, kits, outdoors, trimOf, grounds }) {
      // Along x, a door opens into the room to the north with -1; along z, into the room to the east with 1 (`Door.outline`).
      const into = (along: "x" | "z", isHigh: boolean): 1 | -1 => (along === "z" ? (isHigh ? 1 : -1) : isHigh ? -1 : 1);
      const [x0, x1] = [SHOP.minX, SHOP.maxX];

      // The shop's front: a window either side of the door, all of it glass once, and the door in the middle.
      outer("x", -THICK, x0 - 0.1, FRONT_DOOR.from, shop, { from: x0 + 0.25, to: FRONT_DOOR.from - 0.25, sill: 0.55 });
      wall("x", -THICK, FRONT_DOOR.from, FRONT_DOOR.to, [shop], DOOR_HEIGHT);
      casing(kits.get(shop)!, "x", 0, 1, FRONT_DOOR.from, FRONT_DOOR.to, 0, trimOf(shop));
      casing(outdoors, "x", -THICK, -1, FRONT_DOOR.from, FRONT_DOOR.to, 0, grounds.trim);
      outer("x", -THICK, FRONT_DOOR.to, x1 + 0.1, shop, { from: FRONT_DOOR.to + 0.25, to: x1 - 0.25, sill: 0.55 });
      outer("x", -THICK, office.minX - 0.1, office.maxX + 0.1, office, { from: office.minX + 1.1, to: office.minX + 2.3 });
      // The workshop's front is its roller door, shut, and drawn outside (`stationOutside.ts`); the parts room has a window.
      wall("x", -THICK, workshop.minX - 0.1, workshop.maxX + 0.1, [workshop]);
      if (parts) outer("x", -THICK, WORKSHOP.minX - THICK, parts.maxX + 0.1, parts, { from: parts.minX + 0.7, to: parts.minX + 1.7 });
      outer("z", WORKSHOP.minX - THICK, -THICK, CORRIDOR.maxZ + THICK, parts ?? workshop, { from: 3.2, to: 4.4 });
      if (parts) divider("z", PARTS_EDGE, -0.1, CORRIDOR.maxZ + 0.1, [parts, workshop], { from: 4.4, to: 5.3, door: { name: "parts room door", turn: into("z", true) } });
      // Behind the workshop is outside: a window high up, over the bench.
      outer("x", CORRIDOR.maxZ, workshop.minX - 0.1, workshop.maxX + 0.1, workshop, { from: workshop.minX + 1.2, to: workshop.minX + 2.4, sill: 1.3 });
      if (parts) outer("x", CORRIDOR.maxZ, WORKSHOP.minX - THICK, parts.maxX + 0.1, parts);

      // The workshop opens into the shop and onto the back corridor.
      divider("z", x0 - THICK, -0.1, SHOP.maxZ + 0.1, [workshop, shop], { from: 1.0, to: 2.0, door: { name: "workshop door", turn: into("z", true) } });
      divider("z", x0 - THICK, CORRIDOR.minZ - 0.1, CORRIDOR.maxZ + 0.1, [workshop, corridor], { from: 5.4, to: 6.4, door: { name: "door from the workshop", turn: into("z", true) } });
      divider("x", SHOP.maxZ, x0 - 0.1, x1 + 0.1, [shop, corridor], { from: 0.1, to: 1.0, door: { name: "door to the back", turn: into("x", true) } });
      divider("z", x1, -0.1, SHOP.maxZ + 0.1, [shop, office], { from: 3.6, to: 4.5, door: { name: "office door", turn: into("z", true) } });
      divider("x", SHOP.maxZ, office.minX - 0.1, office.maxX + 0.1, [office, corridor]);

      // The back row off the corridor.
      divider("x", CORRIDOR.maxZ, x0 - 0.1, restroom.maxX + 0.1, [corridor, restroom], { from: 0.0, to: 0.8, door: { name: "restroom door", turn: into("x", true) } });
      divider("x", CORRIDOR.maxZ, stock.minX - 0.1, stock.maxX + 0.1, [corridor, stock], { from: 2.6, to: 3.5, door: { name: "stockroom door", turn: into("x", true) } });
      if (cold) {
        divider("x", CORRIDOR.maxZ, cold.minX - 0.1, cold.maxX + 0.1, [corridor, cold], { from: 6.6, to: 7.5, door: { name: "cold room door", turn: into("x", true) } });
        divider("z", STOCK.maxX, BACK.minZ - 0.1, BACK.maxZ + 0.1, [stock, cold]);
      }
      divider("z", STOCK.minX - THICK, BACK.minZ - 0.1, BACK.maxZ + 0.1, [restroom, stock]);
      outer("z", x0 - THICK, CORRIDOR.maxZ, BACK.maxZ + THICK, restroom, { from: 8.4, to: 9.1, sill: 1.6 });
      outer("x", BACK.maxZ, x0 - THICK, restroom.maxX + 0.1, restroom);
      outer("x", BACK.maxZ, stock.minX - 0.1, stock.maxX + 0.1, stock, { from: stock.minX + 0.6, to: stock.minX + 1.4, sill: 1.5 });
      if (cold) outer("x", BACK.maxZ, cold.minX - 0.1, cold.maxX + 0.1, cold);

      // Into the flat: from the office, and from the end of the corridor into the kitchen.
      divider("z", FLAT.minX - THICK, -0.1, SHOP.maxZ + 0.1, [office, living], { from: 3.4, to: 4.3, door: { name: "door to the flat", turn: into("z", true) } });
      divider("z", FLAT.minX - THICK, CORRIDOR.minZ - 0.1, CORRIDOR.maxZ + 0.1, [corridor, kitchen], { from: 5.4, to: 6.3, door: { name: "kitchen door", turn: into("z", true) } });
      divider("z", FLAT.minX - THICK, BACK.minZ - 0.1, BACK.maxZ + 0.1, [stock.maxX > STOCK.maxX ? stock : cold!, kitchen]);
      divider("x", SHOP.maxZ, living.minX - 0.1, living.maxX + 0.1, [living, kitchen], { from: FLAT.minX + 1.0, to: FLAT.minX + 2.1 });
      // Toward the front, clear of the piano's corner: at 3.7 to 4.6 there was 0.76 m between them.
      divider("z", FLAT.split, -0.1, SHOP.maxZ + 0.1, [living, bedroom], { from: 2.9, to: 3.8, door: { name: "bedroom door", turn: into("z", true) } });
      divider("x", SHOP.maxZ, bedroom.minX - 0.1, bedroom.maxX + 0.1, [bedroom, spare ?? kitchen]);
      if (spare) divider("z", FLAT.split, CORRIDOR.minZ - 0.1, BACK.maxZ + 0.1, [kitchen, spare], { from: 8.0, to: 8.9, door: { name: "spare room door", turn: into("z", true) } });
      outer("x", -THICK, living.minX - 0.1, living.maxX + 0.1, living, { from: living.minX + 1.3, to: living.minX + 2.7 });
      outer("x", -THICK, bedroom.minX - THICK, FLAT.maxX + THICK, bedroom, { from: bedroom.minX + 1.1, to: bedroom.minX + 2.3 });
      outer("z", FLAT.maxX, -THICK, SHOP.maxZ + 0.1, bedroom, { from: 2.0, to: 3.1 });
      outer("z", FLAT.maxX, CORRIDOR.minZ - 0.1, BACK.maxZ + THICK, spare ?? kitchen, { from: 7.4, to: 8.6 });
      outer("x", BACK.maxZ, kitchen.minX - 0.1, kitchen.maxX + 0.1, kitchen, { from: kitchen.minX + 1.4, to: kitchen.minX + 2.6 });
      if (spare) outer("x", BACK.maxZ, spare.minX - 0.1, FLAT.maxX + THICK, spare, { from: spare.minX + 1.2, to: spare.minX + 2.2 });

      const doorway = new Vector3((FRONT_DOOR.from + FRONT_DOOR.to) / 2, 0, -THICK / 2);
      const frontDoor: DoorSpec = { name: "front door", rooms: [shop, shop], point: doorway, width: 1, x: FRONT_DOOR.from, z: doorway.z, shutAngle: Math.PI / 2, turn: -1 };
      return frontDoor;
    },
    dress(shell, fence, windows, frontDoor) {
      furnishStation(rooms, shell.kits);
      buildStationOutside(shell, fence, outline, windows, frontDoor, workshop);
    },
  };
}
