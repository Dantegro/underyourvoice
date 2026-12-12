import type { Mesh } from "./babylon";
import { rollOf, seedOf } from "./caseNumber";
import type { Link, Room } from "./house";
import type { Kit } from "./kit";
import { floorAt } from "./rugs";
import { isMotel, isStation } from "./site";
import { ART, shade } from "./textures";

/** Its own stream of the case, so that how much lies about moves nothing else that's built after it (`flaws.ts` does the same). */
const BASE_PART = 941;
/** Out from the wall to the back of anything: past the skirting. Nothing reaches further out than `DEEP`, inside where the
 * player's body (0.3 m round) ever comes, so none of it needs to be solid, and none is in anybody's way. */
const OFF = 0.03;
const DEEP = 0.25;
/** Clear of each side of a doorway, for its leaf swung back against the wall and for the way through. */
const DOOR_CLEAR = 1.1;
const UNITS = Array.from({ length: 9 }, (_, i) => `room ${i + 1}`);

let rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

/** Something left on the floor against a wall: its width along it and depth out from it, drawn with the wall at local z = 0. */
interface Thing {
  w: number;
  d: number;
  draw: (k: Kit) => void;
  /** Only in rooms of these names (what they're called in this place). */
  rooms?: string[];
  weight?: number;
}

const bottle = (k: Kit, x: number, z: number, lying: boolean, color = pick(["#2c3a26", "#3a2a1c", "#4a4a3a", "#26322e"])) => {
  const profile: [number, number][] = [[0, 0.06], [0.004, 0.065], [0.15, 0.065], [0.19, 0.04], [0.21, 0.025], [0.27, 0.024], [0.275, 0.028], [0.28, 0.001]];
  if (!lying) return k.lathe("shiny", [x, 0, z], profile, color, 12);
  k.place([x, 0.033, z], rand(-0.5, 0.5), () => k.lathe("shiny", [0, -0.14, 0], profile, color, 12), 0, Math.PI / 2);
};

const papers = (k: Kit, w: number) => {
  for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) k.flat("art", pick(ART.papers), [rand(-w / 2 + 0.15, w / 2 - 0.15), 0.0015 + i * 0.0012, rand(0.15, 0.17)], 0.2, 0.28, rand(-0.6, 0.6), "#bdb7a8");
};

/** A bundle of newspapers tied with string, the top ones slid. */
const bundle = (k: Kit) => {
  const count = 6 + Math.floor(Math.random() * 10);
  for (let i = 0; i < count; i++) {
    const y = i * 0.012;
    k.place([rand(-0.01, 0.01), y, 0.14], rand(-0.08, 0.08) + (i > count - 3 ? rand(-0.3, 0.3) : 0), () => k.box("matte", [-0.16, 0, -0.11], [0.16, 0.0115, 0.11], shade("#a39c86", rand(0.75, 1.05))));
  }
  const top = count * 0.012;
  for (const x of [-0.07, 0.07]) k.box("matte", [x - 0.004, 0, 0.025], [x + 0.004, top + 0.003, 0.255], "#5a4c34");
};

const books = (k: Kit) => {
  let y = 0;
  for (let i = 0; i < 2 + Math.floor(Math.random() * 4); i++) {
    const [w, d, h] = [rand(0.13, 0.2), rand(0.17, 0.22), rand(0.025, 0.05)];
    k.place([rand(-0.02, 0.02), y, 0.14], rand(-0.25, 0.25), () => {
      k.box("wood", [-w / 2, 0, -d / 2], [w / 2, h, d / 2], pick(["#4a2a22", "#2a3a30", "#3a3328", "#5a4a30", "#2c2c3a"]));
      k.box("matte", [-w / 2 + 0.006, 0.003, -d / 2 - 0.001], [w / 2 - 0.004, h - 0.003, d / 2 - 0.006], "#9a927a");
    });
    y += h;
  }
};

/** A pair of shoes, one fallen on its side. */
const shoes = (k: Kit, color = pick(["#2a1e16", "#1c1a18", "#3a2a1e"])) => {
  [-0.07, 0.07].forEach((x, i) => {
    const fallen = i === 1 && Math.random() < 0.5;
    k.place([x + rand(-0.02, 0.02), fallen ? 0.045 : 0, 0.14], rand(-0.4, 0.4), () => {
      k.box("matte", [-0.045, 0, -0.12], [0.045, 0.02, 0.12], "#141210");
      k.ball("cloth", [0, 0.04, 0.035], [0.085, 0.07, 0.17], color);
      k.box("cloth", [-0.042, 0.02, -0.12], [0.042, 0.08, -0.06], color);
    }, 0, fallen ? Math.PI / 2 : 0);
  });
};

/** A picture taken down and left facing the wall, leaning on it. */
const frame = (k: Kit) => {
  const [w, h] = [rand(0.3, 0.55), rand(0.35, 0.6)];
  k.place([0, 0, 0.05 + h * 0.18], 0, () => {
    k.box("wood", [-w / 2, 0, -0.02], [w / 2, h, 0], pick(["#3b2a18", "#2a2018", "#5a4430"]));
    k.box("matte", [-w / 2 + 0.03, 0.03, -0.024], [w / 2 - 0.03, h - 0.03, -0.02], "#6a604c");
  }, -0.18);
};

/** A carton, its flaps open, something in it. */
const carton = (k: Kit) => {
  const [w, d, h] = [rand(0.26, 0.36), rand(0.18, 0.21), rand(0.14, 0.24)];
  const color = shade("#7a6646", rand(0.7, 1.05));
  k.place([0, 0, OFF + d / 2 + 0.01], rand(-0.15, 0.15), () => {
    k.box("matte", [-w / 2, 0, -d / 2], [w / 2, h, d / 2], color);
    for (const s of [-1, 1]) k.place([s * w / 2, h, 0], 0, () => k.box("matte", [s > 0 ? 0 : -0.1, -0.003, -d / 2], [s > 0 ? 0.1 : 0, 0.003, d / 2], shade(color, 0.9)), 0, s * rand(0.3, 1.1));
    k.box("matte", [-w / 2 + 0.02, h - 0.02, -d / 2 + 0.02], [w / 2 - 0.02, h - 0.004, d / 2 - 0.02], "#1a1612");
  });
};

const bucket = (k: Kit) => {
  k.lathe("shiny", [0, 0, 0.14], [[0, 0.2], [0.005, 0.21], [0.24, 0.25], [0.245, 0.262], [0.25, 0.25]], pick(["#5a5c58", "#4a4c4a", "#5a4a3a"]), 18);
  k.lathe("matte", [0, 0.004, 0.14], [[0, 0.001], [0.001, 0.2]], "#16130f", 18);
  k.rod("shiny", [-0.12, 0.23, 0.14], [0, 0.33, 0.12], 0.006, "#3a3a38", 0.006, 4);
  k.rod("shiny", [0, 0.33, 0.12], [0.12, 0.23, 0.14], 0.006, "#3a3a38", 0.006, 4);
};

/** A rug rolled up and left along the wall. */
const rolled = (k: Kit) => {
  const [long, d] = [rand(0.8, 1.2), rand(0.13, 0.17)];
  k.place([0, d / 2, OFF + d / 2], 0, () => {
    k.rod("cloth", [-long / 2, 0, 0], [long / 2, 0, 0], d, pick(["#4a2a24", "#3a3428", "#2a3038"]), d, 14);
    for (const x of [-long / 2, long / 2]) k.rod("cloth", [x, 0, 0], [x + Math.sign(x) * 0.002, 0, 0], d * 0.8, "#1c1814", d * 0.8, 12);
  });
};

/** Plaster down off the wall, in lumps and dust. */
const plaster = (k: Kit) => {
  for (let i = 0; i < 4 + Math.floor(Math.random() * 6); i++) {
    const s = rand(0.02, 0.07);
    k.place([rand(-0.18, 0.18), 0, rand(0.05, 0.2)], rand(0, 3), () => k.box("matte", [-s, 0, -s * 0.7], [s, s * rand(0.3, 0.6), s * 0.7], shade("#8a8678", rand(0.8, 1.1))));
  }
  k.flat("mark", 5, [0, 0.0025, 0.13], 0.5, 0.22, 0, "#ffffff");
};

const jars = (k: Kit) => {
  for (let i = 0; i < 1 + Math.floor(Math.random() * 3); i++) {
    const [x, d, h] = [-0.1 + i * 0.1 + rand(-0.02, 0.02), rand(0.07, 0.09), rand(0.09, 0.15)];
    k.lathe("shiny", [x, 0, rand(0.1, 0.18)], [[0, d * 0.9], [0.005, d], [h * 0.85, d], [h * 0.9, d * 0.8], [h, d * 0.8], [h, 0.001]], pick(["#4a5248", "#5a5a4a", "#3e4a40"]), 12);
  }
};

const trap = (k: Kit) => {
  k.place([rand(-0.1, 0.1), 0, 0.12], rand(-0.5, 0.5), () => {
    k.box("wood", [-0.05, 0, -0.1], [0.05, 0.012, 0.1], "#8a7650");
    k.rod("shiny", [-0.04, 0.016, -0.02], [0.04, 0.016, -0.02], 0.004, "#5a5a54", 0.004, 4);
    k.rod("shiny", [-0.04, 0.016, -0.02], [-0.04, 0.016, -0.09], 0.004, "#5a5a54", 0.004, 4);
    k.rod("shiny", [0.04, 0.016, -0.02], [0.04, 0.016, -0.09], 0.004, "#5a5a54", 0.004, 4);
  });
};

const dustpan = (k: Kit) => {
  k.place([-0.08, 0, 0.14], rand(-0.4, 0.4), () => {
    k.box("shiny", [-0.11, 0, -0.1], [0.11, 0.004, 0.08], "#3a3a36");
    k.box("shiny", [-0.11, 0, 0.076], [0.11, 0.05, 0.08], "#3a3a36");
    k.rod("shiny", [0, 0.03, 0.08], [0, 0.03, 0.18], 0.025, "#3a3a36", 0.025, 8);
  });
  k.place([0.12, 0.02, 0.15], rand(-0.6, 0.6), () => {
    k.box("wood", [-0.12, -0.02, -0.025], [0.12, 0.02, 0.025], "#6a5030");
    k.box("cloth", [-0.11, -0.02, -0.02], [0.11, -0.0, 0.02], "#2a2620");
  });
};

/** Beer cans, some upright, some crushed and kicked over. */
const cans = (k: Kit) => {
  for (let i = 0; i < 2 + Math.floor(Math.random() * 4); i++) {
    const color = pick(["#8a3a2a", "#2a4a6a", "#b0a890", "#3a5a3a", "#9a8a40"]);
    const [x, z] = [rand(-0.2, 0.2), rand(0.08, 0.2)];
    if (Math.random() < 0.45) k.cylinder("shiny", [x, 0, z], 0.12, 0.066, color);
    else k.place([x, 0.03, z], rand(0, 6.3), () => k.cylinder("shiny", [0, -0.05, 0], Math.random() < 0.5 ? 0.12 : 0.07, 0.062, color), 0, Math.PI / 2);
  }
};

const cup = (k: Kit) => {
  const lying = Math.random() < 0.6;
  k.place([rand(-0.1, 0.1), lying ? 0.04 : 0, 0.13], rand(0, 6.3), () => k.lathe("matte", [0, lying ? -0.06 : 0, 0], [[0, 0.055], [0.005, 0.058], [0.12, 0.08], [0.122, 0.084]], "#c8c0aa", 14), 0, lying ? Math.PI / 2 : 0);
};

/** A suitcase stood on its edge against the wall, and left. */
const suitcase = (k: Kit) => {
  const color = pick(["#3a2a20", "#2a3038", "#4a3a28", "#5a2e28"]);
  k.box("cloth", [-0.3, 0, 0.04], [0.3, 0.42, 0.21], color);
  k.box("shiny", [-0.31, 0.2, 0.035], [0.31, 0.215, 0.215], shade(color, 0.7));
  k.place([0, 0.42, 0.125], 0, () => {
    k.rod("shiny", [-0.07, 0, 0], [-0.07, 0.03, 0], 0.012, "#2a2620");
    k.rod("shiny", [0.07, 0, 0], [0.07, 0.03, 0], 0.012, "#2a2620");
    k.rod("shiny", [-0.07, 0.035, 0], [0.07, 0.035, 0], 0.022, "#2a2620");
  });
};

const ashtray = (k: Kit) => {
  k.lathe("shiny", [0, 0, 0.13], [[0, 0.11], [0.005, 0.12], [0.022, 0.13], [0.025, 0.115], [0.01, 0.1], [0.01, 0.001]], pick(["#5a6a6a", "#7a6a50", "#3a3a40"]), 16);
  for (let i = 0; i < 5; i++) k.place([rand(-0.03, 0.03), 0.018, 0.13 + rand(-0.03, 0.03)], rand(0, 6.3), () => k.rod("matte", [0, 0, 0], [0.035, 0, 0], 0.008, "#b8b0a0", 0.008, 5));
  k.flat("mark", 9, [0.12, 0.0025, 0.16], 0.18, 0.14, rand(0, 6));
};

/** A towel dropped in a heap. */
const towel = (k: Kit) => {
  const color = pick(["#9a948a", "#7a8a8a", "#a8a090"]);
  for (let i = 0; i < 4; i++) k.place([rand(-0.08, 0.08), i * 0.025, 0.14 + rand(-0.03, 0.03)], rand(0, 3), () => k.box("cloth", [-0.12 + i * 0.02, 0, -0.08], [0.12 - i * 0.02, 0.05, 0.08], shade(color, rand(0.85, 1.05))));
};

const hanger = (k: Kit) => {
  k.place([rand(-0.1, 0.1), 0.004, 0.14], rand(-0.5, 0.5), () => {
    k.rod("shiny", [-0.2, 0, 0.04], [0.2, 0, 0.04], 0.005, "#6a6a66", 0.005, 4);
    k.rod("shiny", [-0.2, 0, 0.04], [0, 0, -0.06], 0.005, "#6a6a66", 0.005, 4);
    k.rod("shiny", [0.2, 0, 0.04], [0, 0, -0.06], 0.005, "#6a6a66", 0.005, 4);
    k.rod("shiny", [0, 0, -0.06], [0.02, 0, -0.1], 0.005, "#6a6a66", 0.005, 4);
  });
};

/** Quart tins of oil, one on its side and run out. */
const tins = (k: Kit) => {
  for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) {
    const color = pick(["#6e2a22", "#3a4a3a", "#2a3a5a", "#7a6a30"]);
    const [x, z] = [-0.15 + i * 0.1 + rand(-0.02, 0.02), rand(0.1, 0.18)];
    if (Math.random() < 0.7) k.cylinder("shiny", [x, 0, z], 0.16, 0.1, color);
    else {
      k.place([x, 0.05, z], rand(0, 6.3), () => k.cylinder("shiny", [0, -0.08, 0], 0.16, 0.1, color), 0, Math.PI / 2);
      k.flat("mark", 5, [x, 0.0025, z + 0.06], 0.25, 0.2, rand(0, 6));
    }
  }
};

const rags = (k: Kit) => {
  const color = pick(["#5a4a3a", "#3a3a40", "#6a3a30", "#4a4a3e"]);
  for (let i = 0; i < 3; i++) k.place([rand(-0.1, 0.1), i * 0.018, 0.13 + rand(-0.03, 0.03)], rand(0, 3), () => k.box("cloth", [-0.1, 0, -0.07], [0.1, 0.035, 0.07], shade(color, rand(0.6, 1))));
};

const jerrycan = (k: Kit) => {
  const color = pick(["#3a4a34", "#6e2a22", "#5a5030"]);
  k.box("shiny", [-0.17, 0, 0.05], [0.17, 0.44, 0.22], color);
  for (const y of [0.15, 0.3]) k.box("shiny", [-0.172, y, 0.08], [0.172, y + 0.04, 0.19], shade(color, 0.85));
  k.box("shiny", [-0.12, 0.44, 0.1], [0.04, 0.47, 0.17], shade(color, 0.85));
  k.rod("shiny", [0.1, 0.44, 0.135], [0.12, 0.5, 0.135], 0.04, "#3a3a36");
};

const battery = (k: Kit) => {
  k.place([0, 0, 0.13], rand(-0.2, 0.2), () => {
    k.box("shiny", [-0.15, 0, -0.09], [0.15, 0.2, 0.09], "#1c1c1a");
    for (const x of [-0.1, 0.1]) k.cylinder("shiny", [x, 0.2, 0], 0.025, 0.03, "#6a6450");
    k.box("matte", [-0.14, 0.2, -0.08], [0.14, 0.203, 0.08], "#2a2a26");
  });
};

/** A hubcap leaning on the wall. */
const hubcap = (k: Kit) => {
  k.place([0, 0.19, 0.085], 0, () => k.lathe("shiny", [0, 0, 0], [[0, 0.38], [0.01, 0.37], [0.03, 0.3], [0.05, 0.12], [0.055, 0.001]], "#8a8c88", 22), Math.PI / 2 - 0.25);
};

const hose = (k: Kit) => {
  for (let ring = 0; ring < 3; ring++) {
    const r = 0.15 - ring * 0.012;
    for (let i = 0; i < 14; i++) {
      const [a, b] = [(i / 14) * Math.PI * 2, ((i + 1) / 14) * Math.PI * 2];
      const y = 0.012 + ring * 0.022;
      k.rod("matte", [Math.cos(a) * r, y, 0.16 + Math.sin(a) * r * 0.55], [Math.cos(b) * r, y, 0.16 + Math.sin(b) * r * 0.55], 0.024, "#1a1a18", 0.024, 6);
    }
  }
};

const boltCan = (k: Kit) => {
  k.cylinder("shiny", [0, 0, 0.14], 0.16, 0.15, pick(["#5a4a30", "#4a5a5a", "#6a3a2a"]));
  k.cylinder("matte", [0, 0.155, 0.14], 0.004, 0.14, "#2a2826");
  for (let i = 0; i < 4; i++) k.cylinder("shiny", [rand(-0.04, 0.04), 0.159, 0.14 + rand(-0.04, 0.04)], 0.01, 0.022, "#6a6a60");
};

/** What's left against the walls, by place: the house's from a family, the motel's from passing guests, the garage's from work. */
const THINGS: Thing[] = isStation
  ? [
      { w: 0.4, d: 0.2, draw: tins, weight: 3, rooms: ["workshop", "parts room", "stockroom", "shop", "back corridor"] },
      { w: 0.3, d: 0.15, draw: rags, weight: 2, rooms: ["workshop", "parts room", "stockroom", "back corridor"] },
      { w: 0.36, d: 0.22, draw: jerrycan, rooms: ["workshop", "parts room", "stockroom", "back corridor"] },
      { w: 0.32, d: 0.2, draw: battery, rooms: ["workshop", "parts room", "stockroom"] },
      { w: 0.4, d: 0.15, draw: hubcap, rooms: ["workshop", "parts room", "back corridor"] },
      { w: 0.34, d: 0.25, draw: hose, rooms: ["workshop", "parts room"] },
      { w: 0.2, d: 0.2, draw: boltCan, rooms: ["workshop", "parts room", "stockroom", "office"] },
      { w: 0.36, d: 0.25, draw: carton, weight: 2 },
      { w: 0.4, d: 0.22, draw: (k) => papers(k, 0.4), weight: 1 },
      { w: 0.36, d: 0.25, draw: bundle, rooms: ["shop", "office", "back corridor", "stockroom", "living room"] },
      { w: 0.4, d: 0.22, draw: cans, rooms: ["living room", "kitchen", "spare room", "bedroom", "workshop"] },
      { w: 0.3, d: 0.22, draw: (k) => { bottle(k, -0.05, 0.12, false); bottle(k, 0.07, 0.15, Math.random() < 0.5); }, rooms: ["living room", "kitchen", "spare room", "bedroom", "office"] },
      { w: 0.3, d: 0.25, draw: (k) => shoes(k, pick(["#2a1e16", "#1c1a18"])), rooms: ["bedroom", "spare room", "living room", "workshop"] },
      { w: 0.26, d: 0.25, draw: bucket, rooms: ["workshop", "restroom", "stockroom", "kitchen", "cold room"] },
      { w: 0.4, d: 0.22, draw: plaster, rooms: ["cold room", "restroom", "stockroom", "back corridor", "spare room"] },
    ]
  : isMotel
    ? [
        { w: 0.4, d: 0.22, draw: cans, weight: 2 },
        { w: 0.3, d: 0.22, draw: (k) => { bottle(k, -0.05, 0.13, Math.random() < 0.4); bottle(k, 0.07, 0.15, Math.random() < 0.6); } },
        { w: 0.4, d: 0.22, draw: (k) => papers(k, 0.4) },
        { w: 0.24, d: 0.2, draw: cup },
        { w: 0.3, d: 0.25, draw: shoes, rooms: [...UNITS, "corridor", "laundry"] },
        { w: 0.62, d: 0.2, draw: suitcase, weight: 0.6, rooms: [...UNITS, "reception", "corridor"] },
        { w: 0.3, d: 0.22, draw: ashtray, weight: 1.5 },
        { w: 0.3, d: 0.22, draw: towel, rooms: [...UNITS, "laundry", "washroom"] },
        { w: 0.44, d: 0.22, draw: hanger, rooms: [...UNITS, "laundry"] },
        { w: 0.36, d: 0.25, draw: carton, rooms: ["reception", "laundry", "kitchen", "lounge", "corridor"] },
        { w: 0.36, d: 0.25, draw: bundle, rooms: ["reception", "lounge", "corridor"] },
        { w: 0.26, d: 0.25, draw: bucket, rooms: ["laundry", "washroom", "kitchen", "corridor"] },
        { w: 0.4, d: 0.22, draw: plaster, weight: 0.8 },
      ]
    : [
        { w: 0.4, d: 0.22, draw: (k) => papers(k, 0.4) },
        { w: 0.36, d: 0.25, draw: bundle, rooms: ["hallway", "living room", "study", "passage", "back hall", "utility room", "dining room"] },
        { w: 0.3, d: 0.22, draw: (k) => { bottle(k, -0.05, 0.12, false); if (Math.random() < 0.7) bottle(k, 0.07, 0.15, Math.random() < 0.5); }, rooms: ["kitchen", "utility room", "back hall", "dining room", "living room", "spare room"] },
        { w: 0.3, d: 0.25, draw: shoes, rooms: ["bedroom", "spare room", "hallway", "back hall", "passage"] },
        { w: 0.26, d: 0.25, draw: books, weight: 1.5, rooms: ["study", "living room", "bedroom", "spare room", "sewing room", "dining room"] },
        { w: 0.6, d: 0.16, draw: frame, rooms: ["living room", "dining room", "study", "bedroom", "hallway", "spare room", "passage"] },
        { w: 0.36, d: 0.25, draw: carton, weight: 1.5 },
        { w: 0.26, d: 0.25, draw: bucket, rooms: ["kitchen", "utility room", "back hall", "bathroom"] },
        { w: 1.25, d: 0.2, draw: rolled, weight: 0.6, rooms: ["living room", "dining room", "hallway", "spare room", "bedroom", "sewing room"] },
        { w: 0.4, d: 0.22, draw: plaster, weight: 1.5 },
        { w: 0.3, d: 0.22, draw: jars, rooms: ["kitchen", "utility room", "back hall", "dining room"] },
        { w: 0.24, d: 0.22, draw: trap, rooms: ["kitchen", "utility room", "back hall", "passage", "dining room"] },
        { w: 0.44, d: 0.25, draw: dustpan, rooms: ["kitchen", "utility room", "back hall", "hallway", "passage"] },
      ];

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

/**
 * Small things along the foot of the walls, as an empty place gathers them: papers, bottles, a carton, plaster down off the
 * wall. A room of furniture alone with its floor swept was a set. None of it is solid, since none of it comes out from the
 * wall as far as anybody can stand; clear of doorways and what's already there.
 */
export function alongWalls(rooms: Room[], kits: Map<Room, Kit>, links: Link[], solids: Mesh[]) {
  const caseRoll = Math.random;
  const roll = (Math.random = rollOf(seedOf(BASE_PART)));
  rand = (min, max) => min + roll() * (max - min);
  try {
    const blocks: Rect[] = solids.map((m) => {
      const { minimumWorld: lo, maximumWorld: hi } = m.getBoundingInfo().boundingBox;
      return { minX: lo.x, maxX: hi.x, minZ: lo.z, maxZ: hi.z, low: lo.y };
    }).filter((r) => r.low < 0.6);
    for (const room of rooms) along(room, kits.get(room)!, links.filter((l) => l.rooms.includes(room)), blocks);
  } finally {
    Math.random = caseRoll;
    rand = (min, max) => min + Math.random() * (max - min);
  }
}

function along(room: Room, k: Kit, links: Link[], blocks: Rect[]) {
  const things = THINGS.filter((t) => !t.rooms || t.rooms.includes(room.name));
  if (things.length === 0) return;
  // What's drawn low in the room already, other than what lies flat on the floor.
  const drawn: Rect[] = k.shapes.filter((s) => s.max[1] > 0.04 && s.min[1] < 0.6).map((s) => ({ minX: s.min[0], maxX: s.max[0], minZ: s.min[2], maxZ: s.max[2] }));
  const taken = [...blocks, ...room.obstacles, ...drawn];
  // Its standing lamp's foot, which is drawn apart from the kit.
  const lamp = room.light.position;
  const isClear = (r: Rect) => !taken.some((o) => o.minX < r.maxX + 0.04 && o.maxX > r.minX - 0.04 && o.minZ < r.maxZ + 0.04 && o.maxZ > r.minZ - 0.04) && Math.hypot((r.minX + r.maxX) / 2 - lamp.x, (r.minZ + r.maxZ) / 2 - lamp.z) > 0.6;
  // The four walls, each as where along it starts and ends, and how a point along it and out from it is in the room.
  const walls = [
    { from: room.minX, to: room.maxX, at: (p: number, out: number): [number, number] => [p, room.minZ + out], yaw: 0, fixed: room.minZ, axis: "z" as const },
    { from: room.minX, to: room.maxX, at: (p: number, out: number): [number, number] => [p, room.maxZ - out], yaw: Math.PI, fixed: room.maxZ, axis: "z" as const },
    { from: room.minZ, to: room.maxZ, at: (p: number, out: number): [number, number] => [room.minX + out, p], yaw: Math.PI / 2, fixed: room.minX, axis: "x" as const },
    { from: room.minZ, to: room.maxZ, at: (p: number, out: number): [number, number] => [room.maxX - out, p], yaw: -Math.PI / 2, fixed: room.maxX, axis: "x" as const },
  ];
  // Doorways: each link's middle is in the wall it goes through. The motel's units have their sealed door to the walkway too.
  const doorways = links.map((l) => ({ x: l.point.x, z: l.point.z, half: l.width / 2 }));
  if (isMotel && room.name.startsWith("room ")) doorways.push({ x: room.minX + 0.8, z: room.minZ, half: 0.5 });
  const most = Math.min(6, Math.round(((room.maxX - room.minX) * 2 + (room.maxZ - room.minZ) * 2) / 4.5));
  let placed = 0;
  for (const wall of walls.sort(() => rand(-1, 1))) {
    const near = doorways.filter((d) => Math.abs((wall.axis === "z" ? d.z : d.x) - wall.fixed) < 0.35).map((d) => [(wall.axis === "z" ? d.x : d.z) - d.half - DOOR_CLEAR, (wall.axis === "z" ? d.x : d.z) + d.half + DOOR_CLEAR]);
    for (let p = wall.from + rand(0.12, 0.8); p < wall.to - 0.15 && placed < most; ) {
      const thing = choose(things);
      const [a, b] = [p, p + thing.w];
      if (b > wall.to - 0.06) break;
      const [x1, z1] = wall.at(a, OFF);
      const [x2, z2] = wall.at(b, OFF + Math.min(thing.d, DEEP - OFF));
      const rect = { minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2) };
      const inDoor = near.some(([lo, hi]) => b > lo && a < hi);
      if (!inDoor && isClear(rect) && roll35()) {
        const [x, z] = wall.at((a + b) / 2, 0);
        // Turned so that +x runs along the wall, whichever wall it is, and +z out from it.
        const facing = wall.yaw;
        k.place([x, floorAt(x, z), z], facing, () => thing.draw(k));
        taken.push(rect);
        placed++;
        p = b + rand(0.4, 2.2);
      } else p += rand(0.25, 0.7);
    }
  }
}

const roll35 = () => Math.random() < 0.4;

function choose(things: Thing[]) {
  const total = things.reduce((sum, t) => sum + (t.weight ?? 1), 0);
  let left = Math.random() * total;
  return things.find((t) => (left -= t.weight ?? 1) <= 0) ?? things[0];
}

