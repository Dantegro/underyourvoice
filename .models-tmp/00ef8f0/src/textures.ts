import { CELL, landscape, portrait, print } from "./paintings";
import { bare, patch, torn } from "./wallpaper";

type Ctx = CanvasRenderingContext2D;
export type Draw = (c: Ctx, w: number, h: number) => void;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

/** Multiplies a "#rrggbb" colour's brightness. */
export function shade(hex: string, by: number) {
  const part = (i: number) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * by)));
  return `#${[1, 3, 5].map((i) => part(i).toString(16).padStart(2, "0")).join("")}`;
}

/** A flashlight's beam as it falls on a wall: a hot middle, a ring where the reflector doubles up, and spill with flaws in it. */
export function drawBeam(c: Ctx, w: number, h: number) {
  c.fillStyle = "#000";
  c.fillRect(0, 0, w, h);
  const ring = (stops: [number, string][]) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    for (const [at, color] of stops) g.addColorStop(at, color);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  };
  c.globalCompositeOperation = "lighter";
  ring([[0, "#6e6d68"], [0.1, "#646259"], [0.24, "#5e5a50"], [0.45, "#403b32"], [0.72, "#231f19"], [0.9, "#0a0907"], [1, "#000"]]);
  ring([[0, "#8c8b88"], [0.09, "#75736d"], [0.17, "#35332e"], [0.27, "#0c0b0a"], [0.4, "#000"], [1, "#000"]]);
  ring([[0, "#000"], [0.2, "#000"], [0.255, "#17150f"], [0.3, "#000"], [0.66, "#000"], [0.75, "#0a0907"], [0.8, "#000"], [1, "#000"]]);
  c.globalCompositeOperation = "source-over";
  // Dust on the glass, and a scratch.
  for (let i = 0; i < 46; i++) blotch(c, w * 9, rand(0, w), rand(0, h), rand(3, 26), rand(3, 26), "0,0,0", rand(0.05, 0.22));
  for (let i = 0; i < 3; i++) crack(c, rand(w * 0.3, w * 0.7), rand(h * 0.3, h * 0.7), rand(0, 6), rand(20, 70), 1.2, "rgba(0,0,0,0.25)");
}

/** A soft round patch. Drawn again past the side edges, so the texture still tiles sideways. */
export function blotch(c: Ctx, w: number, x: number, y: number, rx: number, ry: number, rgb: string, strength: number) {
  for (const dx of [-w, 0, w]) {
    c.save();
    c.translate(x + dx, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${rgb},${strength})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
}

export function speckle(c: Ctx, w: number, h: number, count: number, strength: number, size = 2) {
  for (let i = 0; i < count; i++) {
    c.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${rand(0, strength)})` : `rgba(255,255,255,${rand(0, strength * 0.7)})`;
    c.fillRect(rand(0, w), rand(0, h), rand(1, size), rand(1, size));
  }
}

export function crack(c: Ctx, x: number, y: number, angle: number, length: number, width: number, color: string) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  const step = 9;
  for (let gone = 0; gone < length; gone += step) {
    angle += rand(-0.5, 0.5);
    x += Math.cos(angle) * step;
    y += Math.sin(angle) * step;
    c.lineTo(x, y);
    if (width > 0.8 && Math.random() < 0.09) {
      c.stroke();
      crack(c, x, y, angle + rand(-1.1, 1.1), (length - gone) * 0.5, width * 0.6, color);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(x, y);
    }
  }
  c.stroke();
}

/** 2 m square. */
export function drawPlanks(base: string): Draw {
  return (c, w, h) => {
    const rows = 14;
    const size = h / rows;
    for (let row = 0; row < rows; row++) {
      let x = -rand(0, w * 0.5);
      const start = x;
      const top = row * size;
      while (x < start + w) {
        const length = Math.min(rand(0.35, 0.6) * w, start + w - x);
        const tone = shade(base, rand(0.83, 1.08));
        // Its grain: lines that bend around a knot, if there is one.
        const knots = Math.random() < 0.45 ? [[rand(0.15, 0.85) * length, rand(0.25, 0.75) * size, rand(5, 11)]] : [];
        const lines = Array.from({ length: 15 }, (_, i) => ({ y: ((i + rand(0.1, 0.9)) / 15) * size, color: `rgba(${pick(["0,0,0", "0,0,0", "255,214,160"])},${rand(0.03, 0.13)})`, thick: rand(0.6, 2.2), sway: rand(-3, 3), turn: rand(0, 6) }));
        for (const dx of [0, w]) {
          c.save();
          c.beginPath();
          c.rect(x + dx, top, length, size);
          c.clip();
          const g = c.createLinearGradient(0, top, 0, top + size);
          g.addColorStop(0, shade(tone, 0.86));
          g.addColorStop(0.2, tone);
          g.addColorStop(0.85, shade(tone, 1.04));
          g.addColorStop(1, shade(tone, 0.78));
          c.fillStyle = g;
          c.fillRect(x + dx, top, length, size);
          for (const { y, color, thick, sway, turn } of lines) {
            c.strokeStyle = color;
            c.lineWidth = thick;
            c.beginPath();
            for (let p = 0; p <= length; p += 14) {
              let off = Math.sin(p * 0.012 + turn) * sway;
              for (const [kx, ky, r] of knots) off += Math.sign(y - ky || 1) * r * 1.5 * Math.exp(-(((p - kx) / (r * 3.4)) ** 2)) * Math.exp(-Math.abs(y - ky) / (r * 2));
              c.lineTo(x + dx + p, top + y + off);
            }
            c.stroke();
          }
          for (const [kx, ky, r] of knots) for (let k = 4; k > 0; k--) blotch(c, w * 9, x + dx + kx, top + ky, r * 0.42 * k, r * 0.3 * k, "12,7,4", 0.4);
          c.fillStyle = "rgba(0,0,0,0.75)";
          c.fillRect(x + dx, top, 2.5, size);
          c.restore();
          // Nails, and what they've bled.
          for (const end of [9, length - 11]) {
            for (const side of [0.24, 0.76]) {
              blotch(c, w * 9, x + dx + end + 1.5, top + side * size + 1.5, 7, 5, "20,10,6", 0.28);
              c.fillStyle = "rgba(6,5,4,0.9)";
              c.fillRect(x + dx + end, top + side * size, 3, 3);
            }
          }
        }
        x += length;
      }
      c.fillStyle = "rgba(0,0,0,0.8)";
      c.fillRect(0, top, w, 2.5);
      c.fillStyle = "rgba(255,225,180,0.07)";
      c.fillRect(0, top + 2.5, w, 1.5);
    }
    for (let i = 0; i < 11; i++) blotch(c, w, rand(0, w), rand(0, h), rand(50, 200), rand(50, 200), "10,7,4", rand(0.1, 0.35));
    // Scuffed.
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(${pick(["210,190,150", "12,8,5"])},${rand(0.03, 0.14)})`;
      c.lineWidth = rand(0.6, 1.8);
      const [x, y] = [rand(0, w), rand(0, h)];
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + rand(-30, 30), y + rand(-30, 30), x + rand(-90, 90), y + rand(-60, 60));
      c.stroke();
    }
    speckle(c, w, h, 3000, 0.14);
  };
}

/** Square tiles, `count` across 2 m, alternating between two colours. */
export function drawFloorTiles(count: number, a: string, b: string): Draw {
  return (c, w, h) => {
    const size = w / count;
    c.fillStyle = "#1f1d19";
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        const [left, top] = [x * size, y * size];
        c.save();
        c.beginPath();
        c.rect(left + 1.5, top + 1.5, size - 3, size - 3);
        c.clip();
        c.fillStyle = Math.random() < 0.02 ? "#2b2822" : shade((x + y) % 2 ? a : b, rand(0.85, 1.08));
        c.fillRect(left, top, size, size);
        // Marbled, in places, and worn pale in the middle.
        for (let i = 0; i < 3; i++) crack(c, left + rand(0, size), top + rand(0, size), rand(0, 6), size * rand(0.5, 1.2), rand(0.5, 0.8), `rgba(${pick(["0,0,0", "235,225,200"])},${rand(0.04, 0.16)})`);
        blotch(c, w * 9, left + size / 2, top + size / 2, size * 0.5, size * 0.5, "220,210,185", 0.07);
        for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) blotch(c, w * 9, left + cx * size, top + cy * size, size * 0.4, size * 0.4, "14,11,7", 0.2);
        c.restore();
        c.fillStyle = "rgba(255,250,235,0.1)";
        c.fillRect(left + 2, top + 2, size - 4, 1.4);
        c.fillStyle = "rgba(0,0,0,0.3)";
        c.fillRect(left + 2, top + size - 4, size - 4, 1.6);
        // A corner gone.
        if (Math.random() < 0.025) {
          c.fillStyle = "#1a1814";
          c.beginPath();
          c.moveTo(left, top);
          c.lineTo(left + size * rand(0.15, 0.4), top);
          c.lineTo(left + size * rand(0.05, 0.15), top + size * rand(0.05, 0.15));
          c.lineTo(left, top + size * rand(0.15, 0.4));
          c.fill();
        }
      }
    }
    for (let i = 0; i < 5; i++) crack(c, rand(0, w), rand(0, h), rand(0, 6), rand(60, 260), 1.6, "rgba(10,8,6,0.7)");
    for (let i = 0; i < 14; i++) blotch(c, w, rand(0, w), rand(0, h), rand(40, 190), rand(40, 190), "20,15,8", rand(0.1, 0.4));
    speckle(c, w, h, 4000, 0.18);
  };
}

export function drawConcrete(base: string): Draw {
  return (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) blotch(c, w, rand(0, w), rand(0, h), rand(40, 220), rand(40, 220), pick(["0,0,0", "160,150,130"]), rand(0.04, 0.2));
    for (let i = 0; i < 5; i++) crack(c, rand(0, w), rand(0, h), rand(0, 6), rand(120, 420), 2, "rgba(0,0,0,0.6)");
    speckle(c, w, h, 12000, 0.22);
  };
}

/** Boards that overlap downwards, 12 to the height of the texture. */
export function drawSiding(base: string): Draw {
  return (c, w, h) => {
    const rows = 12;
    const size = h / rows;
    for (let row = 0; row < rows; row++) {
      const g = c.createLinearGradient(0, row * size, 0, (row + 1) * size);
      g.addColorStop(0, shade(base, 0.45));
      g.addColorStop(0.12, shade(base, 0.9));
      g.addColorStop(1, shade(base, rand(1, 1.1)));
      c.fillStyle = g;
      c.fillRect(0, row * size, w, size);
      // Flaked paint, and the wood under it.
      for (let i = 0; i < 6; i++) {
        const [x, y, rx, ry] = [rand(0, w), (row + rand(0.2, 1)) * size, rand(3, 34), rand(1.5, 7)];
        c.fillStyle = `rgba(62,54,44,${rand(0.2, 0.6)})`;
        c.beginPath();
        c.ellipse(x, y, rx, ry, 0, 0, 7);
        c.fill();
        c.fillStyle = "rgba(96,84,66,0.5)";
        for (let k = 0; k < 3; k++) c.fillRect(x - rx * rand(0.2, 0.7), y + rand(-ry, ry) * 0.6, rx * rand(0.4, 1), 1);
      }
      for (let i = 0; i < 26; i++) {
        c.fillStyle = `rgba(0,0,0,${rand(0.03, 0.1)})`;
        c.fillRect(rand(0, w), row * size + rand(0, size), rand(20, 160), rand(0.6, 1.4));
      }
      // Where each length of board ends, and its nails, weeping.
      const joint = rand(0, w);
      c.fillStyle = "rgba(0,0,0,0.6)";
      c.fillRect(joint, row * size, 2, size);
      for (const x of [joint - 7, joint + 7, joint + w / 2]) {
        const at = ((x % w) + w) % w;
        const g = c.createLinearGradient(0, (row + 0.7) * size, 0, (row + 2) * size);
        g.addColorStop(0, "rgba(74,38,18,0.6)");
        g.addColorStop(1, "rgba(74,38,18,0)");
        c.fillStyle = g;
        c.fillRect(at, (row + 0.7) * size, 3, size * 1.2);
      }
    }
    for (let i = 0; i < 12; i++) blotch(c, w, rand(0, w), rand(0.2, 0.8) * h, rand(60, 200), rand(30, 130), "30,32,26", rand(0.06, 0.16));
    speckle(c, w, h, 4000, 0.16);
  };
}

/** Unmown, with bare patches. Tiles both ways. */
export function drawGrass(base: string): Draw {
  return (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const [y, ry] = [rand(0, h), rand(40, 170)];
      const [x, rx, rgb, strength] = [rand(0, w), rand(40, 170), pick(["12,16,8", "12,16,8", "110,104,78"]), rand(0.08, 0.3)];
      for (const dy of [-h, 0, h]) blotch(c, w, x, y + dy, rx, ry, rgb, strength);
    }
    for (let i = 0; i < 9000; i++) {
      const [x, y, lean, length] = [rand(0, w), rand(0, h), rand(-5, 5), rand(5, 14)];
      c.strokeStyle = shade(base, rand(0.5, 1.45));
      for (const dy of y < length ? [0, h] : [0]) {
        c.beginPath();
        c.moveTo(x, y + dy);
        c.lineTo(x + lean, y + dy - length);
        c.stroke();
      }
    }
    speckle(c, w, h, 4000, 0.2);
  };
}

export function drawShingles(c: Ctx, w: number, h: number) {
  c.fillStyle = "#15161a";
  c.fillRect(0, 0, w, h);
  const rows = 16;
  for (let row = 0; row < rows; row++) {
    for (let i = -1; i < 12; i++) {
      const [x, y, tall] = [(i + (row % 2 ? 0.5 : 0)) * (w / 12) + 1, (row * h) / rows + 2, h / rows - 2 + rand(-3, 2)];
      c.fillStyle = shade("#3c3d42", rand(0.55, 1.15));
      c.fillRect(x, y, w / 12 - 2, tall);
      c.fillStyle = "rgba(255,255,255,0.06)";
      c.fillRect(x, y + tall - 3, w / 12 - 2, 1.5);
      c.fillStyle = "rgba(0,0,0,0.3)";
      c.fillRect(x, y, w / 12 - 2, 4);
      if (Math.random() < 0.05) {
        c.fillStyle = "#0b0b0d";
        c.fillRect(x, y, w / 12 - 2, tall);
      }
    }
  }
  // Moss, where the water sits.
  for (let i = 0; i < 20; i++) blotch(c, w, rand(0, w), rand(0, h), rand(8, 40), rand(5, 18), pick(["38,46,24", "28,34,20", "14,14,16"]), rand(0.3, 0.7));
  speckle(c, w, h, 4000, 0.25);
}

export function drawBricks(c: Ctx, w: number, h: number) {
  c.fillStyle = "#3a342e";
  c.fillRect(0, 0, w, h);
  const rows = 14;
  for (let row = 0; row < rows; row++) {
    for (let i = -1; i < 5; i++) {
      const [x, y, bw, bh] = [(i + (row % 2 ? 0.5 : 0)) * (w / 5) + 3, (row * h) / rows + 3, w / 5 - 6, h / rows - 6];
      const tone = shade(pick(["#6b4236", "#6b4236", "#5a3a34", "#74503e"]), rand(0.55, 1.1));
      const g = c.createLinearGradient(0, y, 0, y + bh);
      g.addColorStop(0, shade(tone, 1.14));
      g.addColorStop(0.7, tone);
      g.addColorStop(1, shade(tone, 0.7));
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(x, y, bw, bh, 4);
      c.fill();
      for (let k = 0; k < 7; k++) {
        c.fillStyle = `rgba(${pick(["0,0,0", "190,150,120"])},${rand(0.06, 0.25)})`;
        c.fillRect(x + rand(0, bw - 6), y + rand(0, bh - 4), rand(2, 12), rand(1, 5));
      }
      if (Math.random() < 0.12) crack(c, x + rand(0, bw), y + rand(0, bh), rand(0, 6), rand(20, 60), 1, "rgba(10,8,6,0.8)");
    }
  }
  for (let i = 0; i < 6; i++) blotch(c, w, rand(0, w), rand(0, h), rand(40, 140), rand(40, 140), "0,0,0", 0.4);
  speckle(c, w, h, 5000, 0.25);
}

/** Pale streaks along x, tinted by the colour of whatever it's put on. */
export function drawGrain(c: Ctx, w: number, h: number) {
  c.fillStyle = "#e2e2e2";
  c.fillRect(0, 0, w, h);
  /** Along the board, and again on either side so that it tiles. */
  const along = (x: number, y: number, length: number, sway: number) => {
    for (const dx of [-w, 0]) {
      c.beginPath();
      c.moveTo(x + dx, y);
      c.bezierCurveTo(x + dx + length * 0.3, y + sway, x + dx + length * 0.7, y - sway, x + dx + length, y);
      c.stroke();
    }
  };
  // Rings, where the saw ran through them.
  for (let i = 0; i < 7; i++) {
    const [x, y] = [rand(0, w), rand(0, h)];
    for (let r = 0; r < 9; r++) {
      c.strokeStyle = `rgba(0,0,0,${rand(0.04, 0.13)})`;
      c.lineWidth = rand(1, 3.5);
      for (const dx of [-w, 0, w]) {
        c.beginPath();
        c.ellipse(x + dx, y, 60 + r * rand(24, 34), 5 + r * rand(3.4, 5), rand(-0.02, 0.02), 0, 7);
        c.stroke();
      }
    }
  }
  for (let i = 0; i < 1700; i++) {
    c.strokeStyle = `rgba(${pick(["0,0,0", "0,0,0", "255,255,255"])},${rand(0.02, 0.14)})`;
    c.lineWidth = rand(0.6, 3);
    along(rand(0, w), rand(0, h), rand(w * 0.08, w * 0.7), rand(-5, 5));
  }
  // Knots.
  for (let i = 0; i < 3; i++) {
    const [x, y] = [rand(0, w), rand(40, h - 40)];
    for (let r = 5; r > 0; r--) blotch(c, w, x, y, r * rand(5, 8), r * rand(3, 4.5), "0,0,0", 0.16);
  }
  for (let i = 0; i < 10; i++) blotch(c, w, rand(0, w), rand(0, h), rand(40, 180), rand(16, 80), "0,0,0", rand(0.08, 0.3));
  // Pores.
  for (let i = 0; i < 5200; i++) {
    c.fillStyle = `rgba(0,0,0,${rand(0.08, 0.3)})`;
    c.fillRect(rand(0, w), rand(0, h), rand(3, 16), rand(0.6, 1.3));
  }
  speckle(c, w, h, 3000, 0.16);
}

/** Mottled wear, tinted the same way. */
export function drawWear(c: Ctx, w: number, h: number) {
  c.fillStyle = "#e6e6e6";
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) blotch(c, w, rand(0, w), rand(0, h), rand(15, 90), rand(15, 90), "0,0,0", rand(0.03, 0.2));
  speckle(c, w, h, 6000, 0.22);
}

/** Pictures and printed things. Cells are numbered across, then down. */
export const ART_GRID = { columns: 8, rows: 6 };
export const ART = {
  portraits: [0, 1, 2, 3, 4, 5, 28, 29],
  landscapes: [6, 7, 30, 31, 32, 33],
  drawings: [8, 9, 10, 11],
  papers: [12, 13],
  map: 14,
  clock: 15,
  mirror: 16,
  crackedMirror: 17,
  calendar: 18,
  dial: 19,
  typed: 20,
  ash: 21,
  /** Each portrait with nobody in it. */
  empties: [22, 23, 24, 25, 26, 27, 34, 35],
  /** Prints, and what's kept under glass. */
  prints: [36, 37, 38, 39, 40, 41, 42, 43],
};

/** What a cell is drawn in, however large it's shown. */
const DRAWN = 256;

/** What's in the papers, and in letters. None of it says who, what or where. */
const COLUMNS = "in the matter of the lane the council has nothing to add and will not be drawn further a correspondent writes that the lamps were lit again though none had been paid for the weather is expected to hold the weather did not hold it was said to have been heard as far as the road and by those who were asleep nobody has come forward nobody was asked the usual service will be held on the usual day for the usual reasons".split(" ");
const HEADLINES = ["NO CHANGE AT THE LANE", "LAMPS SEEN AGAIN", "COUNCIL SAYS NOTHING", "ROAD TO STAY SHUT"];
const TYPED = ["Sir,", "I write again about the noise.", "You say there can be none.", "I have moved my bed.", "It has been moved back.", "I enclose the last of it.", "Please do not send anyone", "after dark. They are let in,", "and then we have to", "explain. I have not slept", "and am told that I have.", "I remain", "I remain", "I remain"];

/** One part of so many. Nothing is drawn where the others' are. */
export function drawArt(c: Ctx, w: number, h: number, part: number, of: number) {
  let count = 0;
  const isMine = () => count++ % of === part;
  const size = DRAWN;
  const place = (index: number): [number, number] => [(index % ART_GRID.columns) * (w / ART_GRID.columns), Math.floor(index / ART_GRID.columns) * (h / ART_GRID.rows)];
  const cell = (index: number, draw: () => void) => {
    if (!isMine()) return;
    c.save();
    c.translate(...place(index));
    c.beginPath();
    c.rect(0, 0, CELL, CELL);
    c.clip();
    c.scale(CELL / size, CELL / size);
    draw();
    c.restore();
  };
  const fill = (color: string) => {
    c.fillStyle = color;
    c.fillRect(0, 0, size, size);
  };
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x * size, y * size, rx * size, ry * size, 0, 0, 7);
    c.fill();
  };
  const line = (points: [number, number][], color: string, width: number) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x * size, y * size) : c.moveTo(x * size, y * size)));
    c.stroke();
  };
  const soft = (x: number, y: number, rx: number, ry: number, rgb: string, strength: number) => blotch(c, size * 9, x * size, y * size, rx * size, ry * size, rgb, strength);
  const age = () => {
    for (let i = 0; i < 6; i++) blotch(c, size * 4, rand(0, size), rand(0, size), rand(20, 90), rand(20, 90), "30,20,8", rand(0.1, 0.35));
    speckle(c, size, size, 500, 0.2);
  };
  /** Folded once, and browned at the edges. */
  const worn = () => {
    for (const [x, y] of [[0, 0.5], [1, 0.5], [0.5, 0], [0.5, 1]]) soft(x, y, x % 1 ? 0.6 : 0.14, y % 1 ? 0.6 : 0.14, "70,46,18", 0.35);
    c.fillStyle = "rgba(60,44,24,0.28)";
    c.fillRect(0, size * 0.5, size, 1.2);
    c.fillStyle = "rgba(255,245,215,0.16)";
    c.fillRect(0, size * 0.5 + 1.2, size, 1);
    age();
  };
  /** A wax crayon, pressed hard. */
  const crayon = (points: [number, number][], color: string, width: number) => {
    c.lineCap = "round";
    for (let pass = 0; pass < 4; pass++) {
      c.globalAlpha = rand(0.35, 0.7);
      line(points.map(([x, y]): [number, number] => [x + rand(-0.007, 0.007), y + rand(-0.007, 0.007)]), color, width * rand(0.3, 0.7));
    }
    c.globalAlpha = 1;
  };

  ART.portraits.forEach((index, n) => {
    if (!isMine()) return;
    const { empty, full } = portrait(n);
    c.drawImage(full.canvas, ...place(index));
    c.drawImage(empty.canvas, ...place(ART.empties[n]));
  });
  ART.landscapes.forEach((index, n) => isMine() && c.drawImage(landscape(n).canvas, ...place(index)));
  ART.prints.forEach((index, n) => isMine() && c.drawImage(print(n).canvas, ...place(index)));

  ART.drawings.forEach((index, n) =>
    cell(index, () => {
      fill("#b5ab94");
      const person = (x: number, top: number, color: string, width = 5, face = true) => {
        crayon(Array.from({ length: 11 }, (_, i): [number, number] => [x + Math.cos(i * 0.63) * 0.045, top + Math.sin(i * 0.63) * 0.05]), color, width);
        if (face) for (const side of [-1, 1]) oval(x + side * 0.016, top - 0.006, 0.006, 0.008, "#17130f");
        crayon([[x, top + 0.05], [x, 0.72]], color, width);
        crayon([[x - 0.1, top + 0.28], [x, top + 0.12], [x + 0.1, top + 0.28]], color, width);
        crayon([[x - 0.07, 0.9], [x, 0.72], [x + 0.07, 0.9]], color, width);
      };
      for (let i = 0; i < 30; i++) crayon([[i / 30, 0.93], [i / 30 + rand(-0.02, 0.02), rand(0.87, 0.9)]], "#4c6b3c", 5);
      if (n !== 3) {
        crayon(Array.from({ length: 12 }, (_, i): [number, number] => [0.87 + Math.cos(i * 0.58) * 0.06, 0.12 + Math.sin(i * 0.58) * 0.06]), n === 2 ? "#151310" : "#a67c2a", 6);
        for (let i = 0; i < 8; i++) crayon([[0.87 + Math.cos(i * 0.79) * 0.08, 0.12 + Math.sin(i * 0.79) * 0.08], [0.87 + Math.cos(i * 0.79) * 0.12, 0.12 + Math.sin(i * 0.79) * 0.12]], n === 2 ? "#151310" : "#a67c2a", 4);
      }
      if (n === 0) {
        crayon([[0.2, 0.9], [0.2, 0.5], [0.5, 0.25], [0.8, 0.5], [0.8, 0.9]], "#7a3128", 6);
        crayon([[0.2, 0.5], [0.8, 0.5]], "#7a3128", 6);
        for (const x of [0.28, 0.6]) crayon([[x, 0.58], [x + 0.13, 0.58], [x + 0.13, 0.71], [x, 0.71], [x, 0.58]], "#34507a", 4);
        crayon([[0.45, 0.9], [0.45, 0.72], [0.55, 0.72], [0.55, 0.9]], "#3a2a1c", 5);
        for (let i = 0; i < 40; i++) crayon([[0.665 + rand(-0.04, 0.04), 0.645 + rand(-0.05, 0.05)], [0.665 + rand(-0.04, 0.04), 0.645 + rand(-0.05, 0.05)]], "#111111", 3);
        for (const side of [-1, 1]) oval(0.665 + side * 0.014, 0.635, 0.008, 0.01, "#b5ab94");
      }
      if (n === 1) [0.2, 0.42, 0.62].forEach((x, i) => person(x, 0.5 + i * 0.06, ["#34507a", "#7a3128", "#57703c"][i]));
      if (n === 2) {
        person(0.3, 0.62, "#34507a");
        for (let i = 0; i < 5; i++) person(0.68 + rand(-0.015, 0.015), 0.16, "#141210", 9, false);
        crayon([[0.4, 0.76], [0.58, 0.55]], "#141210", 7);
      }
      if (n === 3) {
        for (let i = 0; i < 130; i++) crayon([[rand(0.1, 0.9), rand(0.08, 0.86)], [rand(0.1, 0.9), rand(0.08, 0.86)]], "#151310", 3);
        for (const x of [0.4, 0.58]) oval(x, 0.42, 0.045, 0.045, "#b5ab94");
        for (const x of [0.4, 0.58]) oval(x + 0.006, 0.425, 0.014, 0.014, "#151310");
      }
      worn();
    }),
  );
  ART.papers.forEach((index, n) =>
    cell(index, () => {
      fill("#a89f88");
      c.fillStyle = "#1e1b17";
      c.textAlign = "center";
      c.font = "bold 22px 'Old English Text MT', Georgia, serif";
      c.fillText("The County Record", size / 2, 24, size * 0.9);
      for (const y of [30, 32.5, 42]) c.fillRect(size * 0.06, y, size * 0.88, 0.9);
      c.font = "6px Georgia, serif";
      c.fillText("LATE EDITION                     TWO PENCE                     No. 4,112", size / 2, 39.5, size * 0.84);
      c.font = "bold 17px Georgia, serif";
      c.fillText(HEADLINES[n % HEADLINES.length], size / 2, 60, size * 0.88);
      // A photograph of the road, at night, with a lamp at the end of it.
      const [x, y, pw, ph] = [size * 0.37, size * 0.28, size * 0.57, size * 0.33];
      const sky = c.createLinearGradient(0, y, 0, y + ph);
      sky.addColorStop(0, "#1b1a18");
      sky.addColorStop(0.6, "#4a473f");
      sky.addColorStop(1, "#24221e");
      c.fillStyle = sky;
      c.fillRect(x, y, pw, ph);
      c.save();
      c.beginPath();
      c.rect(x, y, pw, ph);
      c.clip();
      c.fillStyle = "#58544a";
      c.beginPath();
      c.moveTo(x + pw * 0.47, y + ph * 0.55);
      c.lineTo(x + pw * 0.2, y + ph);
      c.lineTo(x + pw * 0.8, y + ph);
      c.lineTo(x + pw * 0.53, y + ph * 0.55);
      c.fill();
      for (let i = 0; i < 12; i++) line([[(x + rand(0, pw)) / size, (y + ph * 0.6) / size], [(x + rand(0, pw)) / size, (y + rand(0, ph * 0.3)) / size]], "#100f0e", rand(0.8, 2.6));
      blotch(c, size * 9, x + pw * 0.5, y + ph * 0.5, 13, 13, "230,224,200", 0.95);
      for (let px = 0; px < pw; px += 2) for (let py = 0; py < ph; py += 2) if ((px + py) % 4) {
        c.fillStyle = "rgba(0,0,0,0.13)";
        c.fillRect(x + px, y + py, 1, 1);
      }
      c.restore();
      c.textAlign = "left";
      c.fillStyle = "#39352d";
      c.font = "5.4px Georgia, serif";
      let word = Math.floor(rand(0, COLUMNS.length));
      for (const left of [0.06, 0.37, 0.67]) {
        for (let at = left > 0.3 ? 0.67 : 0.28; at < 0.965; at += 0.0262) {
          let text = "";
          while (text.length < 24) text += `${COLUMNS[word++ % COLUMNS.length]} `;
          c.fillText(text, left * size, at * size, 0.28 * size);
        }
      }
      for (const left of [0.355, 0.658]) c.fillRect(left * size, size * (left > 0.5 ? 0.65 : 0.27), 0.5, size * (left > 0.5 ? 0.32 : 0.7));
      worn();
    }),
  );
  cell(ART.map, () => {
    fill("#9a8f70");
    for (let i = 0; i < 12; i++) {
      const [x, y, reach] = [rand(0, 1), rand(0, 1), rand(0.06, 0.2)];
      for (let ring = 1; ring < 5; ring++) line(Array.from({ length: 31 }, (_, j): [number, number] => {
        const a = (j / 30) * Math.PI * 2;
        const r = reach * (ring / 4) * (1 + 0.2 * Math.sin(a * 3 + i));
        return [x + Math.cos(a) * r, y + Math.sin(a) * r];
      }), "rgba(96,78,44,0.45)", 0.9);
    }
    for (let i = 0; i < 4; i++) line(Array.from({ length: 12 }, (_, j): [number, number] => [j / 11, (i + 0.5) / 4 + 0.07 * Math.sin(j * 0.9 + i * 2)]), "#5c5138", 1.6);
    line([[0.1, 1], [0.24, 0.72], [0.42, 0.6], [0.6, 0.5], [0.66, 0.25], [0.7, 0]], "#4c5d66", 8);
    line([[0.1, 1], [0.24, 0.72], [0.42, 0.6], [0.6, 0.5], [0.66, 0.25], [0.7, 0]], "#6d808a", 4);
    for (let i = 0; i < 70; i++) {
      const [x, y] = [rand(0.02, 0.4), rand(0.06, 0.42)];
      line([[x, y], [x + 0.008, y - 0.02], [x + 0.016, y]], "#3f4a2e", 1.1);
    }
    for (let i = 0; i < 22; i++) {
      c.fillStyle = "#3a3226";
      c.fillRect(rand(0.5, 0.95) * size, rand(0.55, 0.95) * size, rand(2, 5), rand(2, 5));
    }
    c.fillStyle = "#2c261c";
    c.font = "italic 9px Georgia, serif";
    for (const [text, x, y] of [["Lane Wood", 0.08, 0.28], ["Mere End", 0.6, 0.72], ["the Hollow", 0.34, 0.5]] as const) c.fillText(text, x * size, y * size);
    // Gone around so many times that it's nearly through.
    for (let i = 0; i < 7; i++) {
      c.strokeStyle = "rgba(120,30,20,0.6)";
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(0.47 * size + rand(-2, 2), 0.36 * size + rand(-2, 2), 13 + rand(-2, 2), 11 + rand(-2, 2), rand(0, 3), 0, 6.5);
      c.stroke();
    }
    for (let i = 0; i < 8; i++) oval(rand(0.1, 0.9), rand(0.1, 0.9), 0.012, 0.012, "#7a2a20");
    worn();
  });
  cell(ART.clock, () => {
    fill("#2c2018");
    oval(0.5, 0.5, 0.485, 0.485, "#5f4d28");
    oval(0.5, 0.5, 0.47, 0.47, "#2a2015");
    oval(0.5, 0.5, 0.455, 0.455, "#a69b80");
    oval(0.5, 0.5, 0.24, 0.24, "#988d72");
    c.strokeStyle = "rgba(40,30,16,0.8)";
    for (const [r, width] of [[0.44, 1], [0.32, 0.8], [0.24, 1]]) {
      c.lineWidth = width;
      c.beginPath();
      c.arc(size / 2, size / 2, r * size, 0, 7);
      c.stroke();
    }
    c.fillStyle = "#191510";
    c.textAlign = "center";
    c.textBaseline = "middle";
    ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"].forEach((text, i) => {
      c.save();
      c.translate(size / 2, size / 2);
      c.rotate((i / 12) * Math.PI * 2);
      c.font = "bold 21px Georgia, 'Times New Roman', serif";
      c.fillText(text, 0, -0.38 * size);
      c.restore();
    });
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      line([[0.5 + Math.sin(a) * 0.425, 0.5 - Math.cos(a) * 0.425], [0.5 + Math.sin(a) * 0.44, 0.5 - Math.cos(a) * 0.44]], "#191510", i % 5 ? 1 : 3);
    }
    c.textBaseline = "alphabetic";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.strokeStyle = "rgba(60,46,22,0.5)";
      c.lineWidth = 1.3;
      c.beginPath();
      c.ellipse(size / 2 + Math.cos(a) * 34, size / 2 + Math.sin(a) * 34, 17, 7, a, 0, 7);
      c.stroke();
    }
    const hour = rand(0, Math.PI * 2);
    const minute = (hour * 12) % (Math.PI * 2);
    const hand = (a: number, length: number, width: number) => {
      c.save();
      c.translate(size / 2, size / 2);
      c.rotate(a);
      c.fillStyle = c.strokeStyle = "#0e0c0a";
      c.fillRect(-width / 2, -length * size * 0.7, width, length * size * 0.78);
      c.lineWidth = width * 0.7;
      c.beginPath();
      c.arc(0, -length * size * 0.72, width * 1.7, 0, 7);
      c.stroke();
      c.beginPath();
      c.moveTo(-width, -length * size * 0.8);
      c.lineTo(0, -length * size);
      c.lineTo(width, -length * size * 0.8);
      c.fill();
      c.restore();
    };
    hand(hour, 0.23, 6);
    hand(minute, 0.36, 4);
    oval(0.5, 0.5, 0.026, 0.026, "#3f3218");
    crack(c, size * 0.3, size * 0.16, 1.1, 150, 1, "rgba(30,22,12,0.6)");
    age();
  });
  for (const index of [ART.mirror, ART.crackedMirror]) {
    cell(index, () => {
      const g = c.createLinearGradient(0, 0, size, size);
      g.addColorStop(0, "#3d4644");
      g.addColorStop(0.45, "#1b2120");
      g.addColorStop(0.55, "#222928");
      g.addColorStop(1, "#303836");
      c.fillStyle = g;
      c.fillRect(0, 0, size, size);
      // The silver's going, from the edges in.
      for (let i = 0; i < 46; i++) {
        const a = rand(0, 6.3);
        const r = rand(0.42, 0.62);
        blotch(c, size * 4, size * (0.5 + Math.cos(a) * r), size * (0.5 + Math.sin(a) * r), rand(8, 46), rand(8, 46), pick(["8,6,4", "8,6,4", "96,88,70"]), rand(0.2, 0.6));
      }
      for (let i = 0; i < 160; i++) {
        const a = rand(0, 6.3);
        const r = Math.max(rand(0.15, 0.7), rand(0.15, 0.7));
        oval(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, rand(0.002, 0.009), rand(0.002, 0.009), pick(["rgba(6,5,4,0.75)", "rgba(92,74,48,0.5)"]));
      }
      for (let i = 0; i < 14; i++) {
        const x = rand(0.05, 0.95);
        line([[x, rand(0, 0.3)], [x + rand(-0.01, 0.01), rand(0.4, 1)]], "rgba(150,150,138,0.06)", rand(1, 5));
      }
      if (index === ART.crackedMirror) {
        for (let i = 0; i < 15; i++) {
          const a = (i / 15) * 6.3;
          crack(c, size * 0.6, size * 0.4, a, rand(90, 220), 1.6, "rgba(6,6,6,0.85)");
          crack(c, size * 0.603, size * 0.403, a, rand(90, 220), 1.1, "rgba(200,210,206,0.7)");
        }
        for (const r of [0.06, 0.13, 0.2]) line(Array.from({ length: 16 }, (_, i): [number, number] => [0.6 + Math.cos(i * 0.42) * r * rand(0.8, 1.2), 0.4 + Math.sin(i * 0.42) * r * rand(0.8, 1.2)]), "rgba(190,200,196,0.4)", 1);
        oval(0.6, 0.4, 0.018, 0.02, "#050505");
      }
      speckle(c, size, size, 600, 0.16);
    });
  }
  cell(ART.calendar, () => {
    fill("#a8a08c");
    c.fillStyle = "#5a2a24";
    c.fillRect(0, 0, size, size * 0.2);
    c.fillStyle = "rgba(0,0,0,0.2)";
    for (let i = 0; i < 60; i++) c.fillRect(rand(0, size), rand(0, size * 0.2), rand(4, 30), 1);
    c.font = "6px Georgia, serif";
    c.textAlign = "left";
    for (let i = 0; i < 35; i++) {
      const x = 0.06 + (i % 7) * 0.13;
      const y = 0.28 + Math.floor(i / 7) * 0.14;
      c.strokeStyle = "#5c5546";
      c.lineWidth = 1;
      c.strokeRect(x * size, y * size, 0.12 * size, 0.12 * size);
      if (i < 30) {
        c.fillStyle = "#3a342a";
        c.fillText(String(i + 1), (x + 0.012) * size, (y + 0.032) * size);
      }
      if (i < 24) for (const [a, b] of [[0.01, 0.11], [0.11, 0.01]]) line([[x + a, y + 0.01], [x + b, y + 0.11]], "rgba(109,33,26,0.8)", rand(1.6, 2.6));
    }
    worn();
  });
  cell(ART.dial, () => {
    fill("#14100c");
    oval(0.5, 0.5, 0.47, 0.42, "#3a2f1c");
    oval(0.5, 0.5, 0.45, 0.4, "#6b5c3c");
    soft(0.4, 0.4, 0.3, 0.26, "190,168,110", 0.35);
    for (let i = 0; i < 20; i++) line([[0.12 + i * 0.04, 0.45], [0.12 + i * 0.04, i % 5 ? 0.52 : 0.58]], "#15110c", 3);
    c.fillStyle = "#15110c";
    c.font = "bold 17px Georgia, serif";
    c.textAlign = "center";
    ["55", "70", "90", "120"].forEach((text, i) => c.fillText(text, (0.2 + i * 0.2) * size, 0.4 * size));
    line([[0.62, 0.2], [0.62, 0.8]], "#8a2a1c", 4);
  });
  cell(ART.typed, () => {
    fill("#b3ab97");
    c.fillStyle = "#2c2822";
    c.textAlign = "left";
    c.font = "bold 10.5px 'Courier New', monospace";
    TYPED.forEach((text, i) => {
      [...text].forEach((letter, j) => {
        c.globalAlpha = rand(0.6, 1);
        c.fillText(letter, 0.1 * size + j * 6.6 + rand(-0.2, 0.2), (0.12 + i * 0.058) * size + rand(-0.4, 0.4));
      });
    });
    c.globalAlpha = 1;
    c.fillRect(0.1 * size, 0.955 * size, 0.2 * size, 1);
    worn();
  });
  cell(ART.ash, () => {
    fill("#0b0a09");
    for (let i = 0; i < 60; i++) soft(rand(0, 1), rand(0, 1), rand(0.03, 0.14), rand(0.02, 0.08), pick(["70,66,60", "30,28,26", "6,5,5"]), rand(0.2, 0.6));
    speckle(c, size, size, 3000, 0.35, 5);
    // What the papers in it said has gone.
    for (let i = 0; i < 9; i++) {
      c.save();
      c.translate(rand(0.1, 0.9) * size, rand(0.1, 0.9) * size);
      c.rotate(rand(0, 6));
      c.fillStyle = pick(["#1b1815", "#26211c", "#3a3026"]);
      c.beginPath();
      for (let k = 0; k < 9; k++) c.lineTo(Math.cos(k * 0.7) * rand(8, 22), Math.sin(k * 0.7) * rand(6, 15));
      c.fill();
      c.restore();
    }
  });
}

/** Marks with see-through backgrounds. */
export const MARK_GRID = { columns: 4, rows: 6 };
export const MARK = { hand: 0, smear: 1, scratches: 2, tally: 3, ring: 4, stain: 5, drips: 6, web: 7, crack: 8, soot: 9, mold: 10, drag: 11, dent: 12, split: 13, foot: 14, scribble: 15, puddle: 16, thread: 17, bare: 18, tide: 19, gone: 20 };

export function drawMarks(c: Ctx, w: number, h: number) {
  const size = w / MARK_GRID.columns;
  c.clearRect(0, 0, w, h);
  const cell = (index: number, draw: () => void) => {
    c.save();
    c.translate((index % MARK_GRID.columns) * size, Math.floor(index / MARK_GRID.columns) * (h / MARK_GRID.rows));
    c.beginPath();
    c.rect(2, 2, size - 4, size - 4);
    c.clip();
    c.scale(size, size);
    draw();
    c.restore();
  };
  const soft = (x: number, y: number, rx: number, ry: number, rgb: string, strength: number) => blotch(c, 9, x, y, rx, ry, rgb, strength);
  const line = (points: [number, number][], color: string, width: number) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = "round";
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  };
  /** Fingers are longer than they should be. Only what would have touched: the pads, the heel, and each joint of them. */
  const hand = (fade: number) => {
    const dab = (x: number, y: number, rx: number, ry: number, turn: number, strength = 1) => {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.fillStyle = `rgba(24,10,8,${fade * strength})`;
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, 0, 7);
      c.fill();
      // Wet at the edges, and thin in the middle.
      c.strokeStyle = `rgba(10,3,2,${fade * 0.5 * strength})`;
      c.lineWidth = 0.008;
      c.stroke();
      c.restore();
    };
    dab(0.46, 0.8, 0.06, 0.085, 0.2);
    dab(0.565, 0.79, 0.05, 0.095, -0.35);
    dab(0.43, 0.66, 0.045, 0.04, 0.2, 0.9);
    dab(0.5, 0.635, 0.045, 0.036, 0, 0.9);
    dab(0.57, 0.65, 0.04, 0.036, -0.2, 0.9);
    dab(0.5, 0.73, 0.08, 0.05, 0, 0.5);
    for (const [x, y, dx, reach] of [[0.395, 0.6, -0.11, 0.36], [0.465, 0.575, -0.04, 0.45], [0.545, 0.575, 0.035, 0.44], [0.615, 0.61, 0.1, 0.34]]) {
      const turn = Math.atan2(dx, reach);
      for (const [t, length, width] of [[0.14, 0.055, 0.024], [0.42, 0.06, 0.022], [0.7, 0.06, 0.021], [0.96, 0.045, 0.023]]) dab(x + dx * t, y - reach * t, width, length * (reach / 0.42), turn, rand(0.75, 1));
    }
    for (const [t, length] of [[0.1, 0.06], [0.5, 0.06], [0.95, 0.05]]) dab(0.625 + 0.15 * t, 0.74 - 0.16 * t, 0.026, length, 0.75, rand(0.75, 1));
    for (let i = 0; i < 46; i++) dab(rand(0.36, 0.64), rand(0.2, 0.9), rand(0.002, 0.007), rand(0.002, 0.007), 0, rand(0.2, 0.6));
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 240; i++) {
      c.fillStyle = `rgba(0,0,0,${rand(0.1, 0.6)})`;
      c.fillRect(rand(0.25, 0.8), rand(0.1, 0.95), rand(0.004, 0.02), 0.004);
    }
    c.globalCompositeOperation = "source-over";
  };

  cell(MARK.hand, () => hand(0.8));
  cell(MARK.smear, () => {
    hand(0.6);
    for (let i = 0; i < 14; i++) line([[rand(0.36, 0.64), 0.5], [rand(0.36, 0.64), rand(0.7, 0.97)]], "rgba(24,10,8,0.35)", 0.015);
  });
  cell(MARK.scratches, () => {
    for (let set = 0; set < 3; set++) {
      const x = 0.2 + set * 0.25;
      const top = rand(0.05, 0.25);
      for (let i = 0; i < 4; i++) {
        const points: [number, number][] = [[x + i * 0.045, top], [x + i * 0.04 - 0.05, 0.5], [x + i * 0.03 - 0.12, rand(0.75, 0.95)]];
        line(points, "rgba(10,7,5,0.9)", 0.013);
        line(points.map(([px, py]) => [px + 0.008, py]), "rgba(180,160,130,0.4)", 0.005);
      }
    }
  });
  cell(MARK.tally, () => {
    for (let i = 0; i < 12; i++) {
      const x = 0.08 + (i % 4) * 0.23;
      const y = 0.1 + Math.floor(i / 4) * 0.3;
      for (let j = 0; j < 4; j++) line([[x + j * 0.035, y], [x + j * 0.035 + rand(-0.01, 0.01), y + 0.2]], "rgba(12,9,7,0.85)", 0.012);
      line([[x - 0.02, y + 0.16], [x + 0.13, y + 0.04]], "rgba(12,9,7,0.85)", 0.012);
    }
  });
  cell(MARK.ring, () => {
    // Tide lines, where a leak spread, dried, and spread again. Never round.
    for (let i = 0; i < 4; i++) {
      const [cx, cy, reach, turn] = [0.5 + rand(-0.09, 0.09), 0.5 + rand(-0.09, 0.09), 0.14 + i * 0.065, rand(0, 6)];
      const lobes = [rand(0.1, 0.26), rand(0.06, 0.18), rand(0.03, 0.09)];
      c.beginPath();
      for (let n = 0; n < 60; n++) {
        const a = (n / 60) * Math.PI * 2;
        const r = reach * (1 + lobes[0] * Math.sin(a * 2 + turn) + lobes[1] * Math.sin(a * 3 + turn * 2) + lobes[2] * Math.sin(a * 7 + turn * 3));
        if (n) c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        else c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      c.closePath();
      c.fillStyle = `rgba(64,42,18,${rand(0.08, 0.16)})`;
      c.fill();
      for (const [width, strength] of [[0.028, 0.1], [0.013, 0.18], [0.005, 0.3]]) {
        c.strokeStyle = `rgba(52,33,13,${strength})`;
        c.lineWidth = width;
        c.stroke();
      }
    }
    soft(0.5, 0.5, 0.3, 0.3, "60,40,18", 0.3);
  });
  cell(MARK.stain, () => {
    for (let i = 0; i < 16; i++) soft(rand(0.3, 0.7), rand(0.3, 0.7), rand(0.08, 0.3), rand(0.08, 0.3), "26,9,6", rand(0.3, 0.6));
  });
  cell(MARK.drips, () => {
    for (let i = 0; i < 22; i++) {
      const [x, end, width, strength] = [rand(0.1, 0.9), rand(0.2, 0.92), rand(0.007, 0.02), rand(0.3, 0.7)];
      line([[x, 0], [x + rand(-0.012, 0.012), end * 0.5], [x + rand(-0.016, 0.016), end]], `rgba(30,12,8,${strength})`, width);
      // It gathers at the end of each before it dries.
      soft(x, end, width * 1.5, width * 2.6, "24,9,6", strength);
      line([[x - width * 0.3, 0.02], [x - width * 0.3, end * 0.9]], `rgba(70,30,20,${strength * 0.3})`, width * 0.2);
    }
    soft(0.5, 0, 0.5, 0.2, "30,12,8", 0.8);
  });
  cell(MARK.web, () => {
    // Anchored along the top, sagging to a point.
    const strand = (a: number, r: number): [number, number] => [0.5 + Math.sin(a) * r, 0.02 + Math.cos(a) * r * 0.9];
    const angles = [-1.5, -1.22, -0.95, -0.66, -0.36, -0.06, 0.24, 0.52, 0.84, 1.14, 1.5];
    const reach = angles.map((a) => rand(0.5, 0.95) * (1 - Math.abs(a) * 0.3));
    angles.forEach((a, i) => line([strand(a, 0), strand(a + rand(-0.02, 0.02), reach[i] * 0.5), strand(a, reach[i])], "rgba(186,184,172,0.34)", 0.0032));
    for (let r = 0.05; r < 0.62; r += 0.034) {
      for (let i = 0; i < angles.length - 1; i++) {
        // Each sags between the two it's hung from, and some have gone.
        if (Math.random() < 0.12 + r * 0.4) continue;
        const [a, b] = [strand(angles[i], r * (1 - Math.abs(angles[i]) * 0.15)), strand(angles[i + 1], r * (1 - Math.abs(angles[i + 1]) * 0.15))];
        c.strokeStyle = "rgba(186,184,172,0.24)";
        c.lineWidth = 0.0024;
        c.beginPath();
        c.moveTo(...a);
        c.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.014 + r * 0.05, ...b);
        c.stroke();
      }
    }
    // Dust on it, what's been caught, and what's hanging off it.
    for (let i = 0; i < 24; i++) soft(0.5 + rand(-0.35, 0.35) * Math.random(), rand(0.02, 0.4), rand(0.004, 0.012), rand(0.004, 0.012), "170,166,150", rand(0.2, 0.6));
    for (let i = 0; i < 4; i++) soft(rand(0.35, 0.65), rand(0.12, 0.4), 0.016, 0.026, "26,22,18", 0.9);
    for (let i = 0; i < 7; i++) {
      const [x, y] = [rand(0.25, 0.75), rand(0.1, 0.4)];
      line([[x, y], [x + rand(-0.02, 0.02), y + rand(0.1, 0.3)]], "rgba(180,178,166,0.35)", 0.003);
    }
    soft(0.5, 0.05, 0.4, 0.3, "160,160,150", 0.1);
  });
  cell(MARK.crack, () => {
    c.scale(1 / size, 1 / size);
    // From the middle out, so that it's never cut off in a straight line.
    const [x, y, along] = [size * rand(0.45, 0.55), size * rand(0.45, 0.55), rand(0, 6)];
    for (const [turn, reach] of [[0, 0.4], [Math.PI, 0.4], [1.8, 0.25]]) crack(c, x, y, along + turn, size * reach, 2.6, "rgba(8,6,5,0.8)");
  });
  cell(MARK.soot, () => {
    // Widest at the bottom, where it burned, and thinning as it climbs.
    soft(0.5, 0.72, 0.4, 0.26, "4,4,4", 0.85);
    soft(0.5, 0.55, 0.3, 0.4, "4,4,4", 0.7);
    for (let i = 0; i < 60; i++) {
      const up = rand(0, 1);
      const reach = 0.28 * (1 - 0.6 * up);
      soft(0.5 + rand(-reach, reach), 0.8 - up * 0.6, rand(0.05, 0.17), rand(0.08, 0.19), "4,4,4", rand(0.08, 0.25) * (1 - 0.4 * up));
    }
  });
  cell(MARK.mold, () => {
    for (let i = 0; i < 120; i++) soft(0.5 + rand(-0.4, 0.4) * Math.random(), 0.5 + rand(-0.4, 0.4) * Math.random(), rand(0.01, 0.06), rand(0.01, 0.06), "14,18,10", rand(0.4, 0.9));
  });
  cell(MARK.dent, () => {
    for (let i = 0; i < 5; i++) soft(0.5 + rand(-0.06, 0.06), 0.5 + rand(-0.06, 0.06), rand(0.15, 0.28), rand(0.12, 0.24), "8,6,5", 0.8);
    for (let i = 0; i < 9; i++) {
      const a = rand(0, 6.3);
      const r = rand(0.16, 0.34);
      line([[0.5, 0.5], [0.5 + Math.cos(a + 0.2) * r * 0.5, 0.5 + Math.sin(a + 0.2) * r * 0.5], [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r]], "rgba(10,8,6,0.6)", 0.008);
    }
  });
  cell(MARK.split, () => {
    for (let i = 0; i < 3; i++) {
      const points = Array.from({ length: 9 }, (_, j): [number, number] => [0.5 + (i - 1) * 0.14 + rand(-0.22, 0.22), 0.03 + (j / 8) * 0.94]);
      line(points, "rgba(6,4,3,0.95)", 0.05 - i * 0.01);
      line(points.map(([x, y]): [number, number] => [x + 0.05, y]), "rgba(170,135,90,0.35)", 0.02);
    }
  });
  cell(MARK.foot, () => {
    c.fillStyle = "rgba(16,12,9,0.75)";
    for (const [x, y, rx, ry] of [[0.5, 0.8, 0.13, 0.13], [0.54, 0.58, 0.09, 0.16], [0.5, 0.38, 0.18, 0.13], [0.36, 0.19, 0.06, 0.07], [0.47, 0.15, 0.045, 0.06], [0.56, 0.17, 0.04, 0.055], [0.63, 0.21, 0.035, 0.05], [0.69, 0.27, 0.03, 0.045]]) {
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, 7);
      c.fill();
    }
  });
  cell(MARK.scribble, () => {
    for (let i = 0; i < 46; i++) line([[rand(0.28, 0.5), rand(0.15, 0.7)], [rand(0.5, 0.72), rand(0.15, 0.7)]], "rgba(196,182,150,0.85)", rand(0.004, 0.01));
  });
  cell(MARK.puddle, () => {
    for (let i = 0; i < 9; i++) {
      const [x, y, r] = [rand(0.34, 0.66), rand(0.34, 0.66), rand(0.12, 0.26)];
      soft(x, y, r * 1.15, r, "8,14,18", 0.75);
      soft(x, y, r * 0.8, r * 0.7, "8,14,18", 0.6);
    }
    for (let i = 0; i < 4; i++) soft(rand(0.4, 0.6), rand(0.4, 0.6), rand(0.05, 0.12), 0.02, "150,170,180", 0.35);
  });
  cell(MARK.bare, () => {
    // The paper's come away, and the plaster with it.
    c.scale(1 / size, 1 / size);
    const at = size / 2;
    torn(c, patch(at, at, size * 0.32, size * 0.34, 0.05), () => bare(c, at, at, size * 0.36, size * 0.36));
  });
  cell(MARK.tide, () => {
    // Come through and dried, once. The line's where it stopped.
    c.scale(1 / size, 1 / size);
    const outline = patch(size / 2, size / 2, size * 0.33, size * 0.3);
    const path = () => {
      c.beginPath();
      outline.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
    };
    path();
    c.fillStyle = "rgba(48,33,15,0.2)";
    c.fill();
    for (const [width, strength] of [[16, 0.05], [8, 0.08], [3, 0.16]]) {
      path();
      c.lineWidth = width;
      c.strokeStyle = `rgba(44,28,12,${strength})`;
      c.stroke();
    }
    blotch(c, size * 9, size * 0.5, size * 0.46, size * 0.26, size * 0.2, "40,27,12", 0.2);
  });
  cell(MARK.gone, () => {
    // Where one hung for years: the paper under it never faded.
    c.fillStyle = "rgba(226,214,184,0.13)";
    c.fillRect(0.16, 0.1, 0.68, 0.84);
    for (const [x, y, w, h] of [[0.15, 0.09, 0.7, 0.012], [0.15, 0.938, 0.7, 0.012], [0.15, 0.09, 0.012, 0.86], [0.838, 0.09, 0.012, 0.86]]) {
      c.fillStyle = "rgba(18,13,8,0.38)";
      c.fillRect(x, y, w, h);
    }
    c.fillStyle = "rgba(8,6,5,0.95)";
    c.fillRect(0.492, 0.035, 0.016, 0.02);
    c.fillStyle = "rgba(70,36,16,0.4)";
    c.fillRect(0.497, 0.055, 0.006, 0.05);
  });
  cell(MARK.thread, () => {
    c.fillStyle = "#4a1414";
    c.fillRect(0, 0, 1, 1);
  });
  cell(MARK.drag, () => {
    for (let i = 0; i < 26; i++) {
      const y = rand(0.3, 0.7);
      line([[rand(0, 0.2), y], [0.5, y + rand(-0.05, 0.05)], [rand(0.6, 1), y + rand(-0.1, 0.1)]], `rgba(26,9,6,${rand(0.1, 0.4)})`, rand(0.01, 0.04));
    }
  });
}
