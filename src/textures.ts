import { CELL, landscape, portrait, print } from "./paintings";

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
  // A wider soft spill and a gentler hot middle than it had (2026-11-28): pointed down a hall, the walls beside them were
  // only at the very edge of it and went dark, and what the middle fell on glared. Wider again on 2026-12-06 (spill 0.43 to
  // 0.5, middle 0.31 to 0.26, so the middle is as bright as it was). Later that day gone by 0.8 of the cone, not 1: spread
  // to the very edge it filled a hall wall to wall and floor to ceiling, and read as the hall's rectangle more than a beam.
  // Worked out pixel by pixel since 2026-12-04, every part dying away to nothing without a corner. Drawn as gradients they
  // came down to black in straight lines, and on a pale wall, with the eyes used to the dark, where each one stopped showed
  // as a drawn circle: the edge of the hot middle and of the spill. Each pixel is nudged by under a step of the picture's
  // 256, or the faint edge of the spill comes in rings.
  const image = c.createImageData(w, h);
  const { data } = image;
  const smooth = (from: number, to: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const r = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2));
      // Falling all the way out, as much at the middle as the side as it was, with no flat top to it: a flat top with the
      // eyes used to the dark looked a disc, wherever it began to fall.
      const spill = 0.5 * (1 - smooth(0.08, 0.8, r)) ** 1.3;
      const middle = 0.26 * Math.exp(-((r / 0.15) ** 2));
      // Where the reflector doubles up, faintly. A second ring near the edge drew a line round the beam.
      const rings = 0.05 * Math.exp(-(((r - 0.26) / 0.05) ** 2));
      const light = spill + middle + rings;
      // Warmer toward the edge, as a real one is.
      const nudge = (((x * 73856093) ^ (y * 19349663)) & 1023) / 1023 - 0.5;
      const i = (y * w + x) * 4;
      data[i] = light * 255 + nudge;
      data[i + 1] = light * (1 - 0.12 * r * r) * 255 + nudge;
      data[i + 2] = light * (1 - 0.3 * r * r) * 255 + nudge;
      data[i + 3] = 255;
    }
  c.putImageData(image, 0, 0);
  // Dust on the glass, and a scratch.
  for (let i = 0; i < 46; i++) blotch(c, w * 9, rand(0, w), rand(0, h), rand(3, 26), rand(3, 26), "0,0,0", rand(0.05, 0.22));
  for (let i = 0; i < 3; i++) crack(c, rand(w * 0.3, w * 0.7), rand(h * 0.3, h * 0.7), rand(0, 6), rand(20, 70), 1.2, "rgba(0,0,0,0.1)");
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

/** The same, where what's drawn repeats up and down as well. */
function mottle(c: Ctx, w: number, h: number, x: number, y: number, rx: number, ry: number, rgb: string, strength: number) {
  for (const dy of [-h, 0, h]) blotch(c, w, x, y + dy, rx, ry, rgb, strength);
}

export function speckle(c: Ctx, w: number, h: number, count: number, strength: number, size = 2) {
  for (let i = 0; i < count; i++) {
    c.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${rand(0, strength)})` : `rgba(255,255,255,${rand(0, strength * 0.7)})`;
    c.fillRect(rand(0, w), rand(0, h), rand(1, size), rand(1, size));
  }
}

/**
 * Drawn once with its random rolls and again a whole tile up, down and across: a texture that repeats has no seam where a long
 * stroke ran off its edge (2026-12-08: cracks stopped in a straight cut at every tile of a concrete floor). What it draws is
 * taken down and played back at each offset, so the rolls aren't made twice.
 */
export function tiled(c: Ctx, w: number, h: number, draw: (c: Ctx) => void) {
  const steps: [string | symbol, unknown, boolean][] = [];
  const recorder = new Proxy(c, {
    get(target, key) {
      const value = Reflect.get(target, key);
      if (typeof value !== "function") return value;
      // A gradient is made at once, and only placed when it's used, so it can be made on the real one.
      if (key === "createLinearGradient" || key === "createRadialGradient" || key === "measureText") return value.bind(target);
      return (...args: unknown[]) => void steps.push([key, args, true]);
    },
    set(_, key, value) {
      steps.push([key, value, false]);
      return true;
    },
  });
  draw(recorder);
  for (const dy of [-h, 0, h])
    for (const dx of [-w, 0, w]) {
      c.save();
      c.translate(dx, dy);
      for (const [key, value, isCall] of steps) {
        if (isCall) (c as unknown as Record<string | symbol, (...a: unknown[]) => void>)[key](...(value as unknown[]));
        else (c as unknown as Record<string | symbol, unknown>)[key] = value;
      }
      c.restore();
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

/** From 0 to 1, eased, as `v` goes between two values. */
function fade(from: number, to: number, v: number) {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Smooth noise, 0..1, the same every time it's asked. */
function noise() {
  const table = Float32Array.from({ length: 256 }, () => Math.random());
  return (x: number, y: number, octaves = 3) => {
    let sum = 0;
    let size = 1;
    for (let i = 0; i < octaves; i++) {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const ux = (x - ix) * (x - ix) * (3 - 2 * (x - ix));
      const uy = (y - iy) * (y - iy) * (3 - 2 * (y - iy));
      const at = ix * 73 + iy * 151;
      const top = table[at & 255] * (1 - ux) + table[(at + 73) & 255] * ux;
      const bottom = table[(at + 151) & 255] * (1 - ux) + table[(at + 224) & 255] * ux;
      size /= 2;
      sum += (top * (1 - uy) + bottom * uy) * size;
      x = x * 2.03 + 17;
      y = y * 2.03 + 9;
    }
    return sum / (1 - size);
  };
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
    for (let i = 0; i < 11; i++) mottle(c, w, h, rand(0, w), rand(0, h), rand(50, 200), rand(50, 200), "10,7,4", rand(0.1, 0.35));
    // Scuffed.
    tiled(c, w, h, (c) => {
      for (let i = 0; i < 26; i++) {
        c.strokeStyle = `rgba(${pick(["210,190,150", "12,8,5"])},${rand(0.03, 0.14)})`;
        c.lineWidth = rand(0.6, 1.8);
        const [x, y] = [rand(0, w), rand(0, h)];
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + rand(-30, 30), y + rand(-30, 30), x + rand(-90, 90), y + rand(-60, 60));
        c.stroke();
      }
    });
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
    tiled(c, w, h, (c) => {
      for (let i = 0; i < 5; i++) crack(c, rand(0, w), rand(0, h), rand(0, 6), rand(60, 260), 1.6, "rgba(10,8,6,0.7)");
    });
    for (let i = 0; i < 14; i++) mottle(c, w, h, rand(0, w), rand(0, h), rand(40, 190), rand(40, 190), "20,15,8", rand(0.1, 0.4));
    speckle(c, w, h, 4000, 0.18);
  };
}

export function drawConcrete(base: string): Draw {
  return (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) mottle(c, w, h, rand(0, w), rand(0, h), rand(40, 220), rand(40, 220), pick(["0,0,0", "160,150,130"]), rand(0.04, 0.2));
    tiled(c, w, h, (c) => {
      for (let i = 0; i < 5; i++) crack(c, rand(0, w), rand(0, h), rand(0, 6), rand(120, 420), 2, "rgba(0,0,0,0.6)");
    });
    speckle(c, w, h, 12000, 0.22);
  };
}

/**
 * Motel carpet, 2 m square: a short pile in `base`, a small repeating lozenge in `pattern` over it, worn flat and paler in
 * patches and stained dark in others. Tiles both ways.
 */
export function drawCarpet(base: string, pattern: string): Draw {
  return (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    // Eight to the 2 m, so a lozenge is a hand and a half across.
    const step = w / 8;
    c.strokeStyle = pattern;
    c.lineWidth = step * 0.06;
    for (let i = 0; i <= 8; i++) {
      for (let j = 0; j <= 8; j++) {
        const [x, y] = [i * step, j * step];
        c.beginPath();
        c.moveTo(x, y - step * 0.32);
        c.lineTo(x + step * 0.32, y);
        c.lineTo(x, y + step * 0.32);
        c.lineTo(x - step * 0.32, y);
        c.closePath();
        c.stroke();
        c.fillStyle = pattern;
        c.fillRect(x + step / 2 - step * 0.04, y + step / 2 - step * 0.04, step * 0.08, step * 0.08);
      }
    }
    for (let i = 0; i < 18; i++) mottle(c, w, h, rand(0, w), rand(0, h), rand(60, 260), rand(60, 260), "150,140,120", rand(0.04, 0.12));
    for (let i = 0; i < 10; i++) mottle(c, w, h, rand(0, w), rand(0, h), rand(15, 70), rand(15, 60), "20,12,8", rand(0.15, 0.4));
    // The pile: fine flecks, lighter and darker.
    speckle(c, w, h, 60000, 0.25, 2);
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
      // The bottom row's run past the foot of the board, and come in again at the top of the next repeat.
      tiled(c, w, h, (c) => {
        for (const x of [joint - 7, joint + 7, joint + w / 2]) {
          const at = ((x % w) + w) % w;
          const g = c.createLinearGradient(0, (row + 0.7) * size, 0, (row + 2) * size);
          g.addColorStop(0, "rgba(74,38,18,0.6)");
          g.addColorStop(1, "rgba(74,38,18,0)");
          c.fillStyle = g;
          c.fillRect(at, (row + 0.7) * size, 3, size * 1.2);
        }
      });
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
      mottle(c, w, h, x, y, rx, ry, rgb, strength);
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
    for (let i = 0; i < 12; i++) {
      const [x, y, tall] = [(i + (row % 2 ? 0.5 : 0)) * (w / 12) + 1, (row * h) / rows + 2, h / rows - 2 + rand(-3, 2)];
      const [tone, isGone] = [shade("#3c3d42", rand(0.55, 1.15)), Math.random() < 0.05];
      // What goes past one end comes in at the other.
      for (const dx of x + w / 12 > w ? [0, -w] : [0]) {
        c.fillStyle = tone;
        c.fillRect(x + dx, y, w / 12 - 2, tall);
        c.fillStyle = "rgba(255,255,255,0.06)";
        c.fillRect(x + dx, y + tall - 3, w / 12 - 2, 1.5);
        c.fillStyle = "rgba(0,0,0,0.3)";
        c.fillRect(x + dx, y, w / 12 - 2, 4);
        if (!isGone) continue;
        c.fillStyle = "#0b0b0d";
        c.fillRect(x + dx, y, w / 12 - 2, tall);
      }
    }
  }
  // Moss, where the water sits.
  for (let i = 0; i < 20; i++) mottle(c, w, h, rand(0, w), rand(0, h), rand(8, 40), rand(5, 18), pick(["38,46,24", "28,34,20", "14,14,16"]), rand(0.3, 0.7));
  speckle(c, w, h, 4000, 0.25);
}

export function drawBricks(c: Ctx, w: number, h: number) {
  c.fillStyle = "#3a342e";
  c.fillRect(0, 0, w, h);
  const rows = 14;
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < 5; i++) {
      const [x, y, bw, bh] = [(i + (row % 2 ? 0.5 : 0)) * (w / 5) + 3, (row * h) / rows + 3, w / 5 - 6, h / rows - 6];
      // What goes past one end comes in at the other.
      const places = x + bw > w ? [0, -w] : [0];
      const tone = shade(pick(["#6b4236", "#6b4236", "#5a3a34", "#74503e"]), rand(0.55, 1.1));
      const g = c.createLinearGradient(0, y, 0, y + bh);
      g.addColorStop(0, shade(tone, 1.14));
      g.addColorStop(0.7, tone);
      g.addColorStop(1, shade(tone, 0.7));
      c.fillStyle = g;
      for (const dx of places) {
        c.beginPath();
        c.roundRect(x + dx, y, bw, bh, 4);
        c.fill();
      }
      for (let k = 0; k < 7; k++) {
        c.fillStyle = `rgba(${pick(["0,0,0", "190,150,120"])},${rand(0.06, 0.25)})`;
        const [px, py, pw, ph] = [x + rand(0, bw - 6), y + rand(0, bh - 4), rand(2, 12), rand(1, 5)];
        for (const dx of places) c.fillRect(px + dx, py, pw, ph);
      }
      if (Math.random() < 0.12) crack(c, x + rand(0, bw), y + rand(0, bh), rand(0, 6), rand(20, 60), 1, "rgba(10,8,6,0.8)");
    }
  }
  for (let i = 0; i < 6; i++) mottle(c, w, h, rand(0, w), rand(0, h), rand(40, 140), rand(40, 140), "0,0,0", 0.4);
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
  for (let i = 0; i < 10; i++) mottle(c, w, h, rand(0, w), rand(0, h), rand(40, 180), rand(16, 80), "0,0,0", rand(0.08, 0.3));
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
  for (let i = 0; i < 40; i++) mottle(c, w, h, rand(0, w), rand(0, h), rand(15, 90), rand(15, 90), "0,0,0", rand(0.03, 0.2));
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

/**
 * One part of so many: its cells, one at a time, each drawn where `c` begins, which is a cell's size, and handed to `take`
 * before the next. `stopped` is the minutes past midnight that the clocks say.
 */
export function drawArt(c: Ctx, part: number, of: number, stopped: number, take: (index: number) => void) {
  let count = 0;
  const isMine = () => count++ % of === part;
  const size = DRAWN;
  const cell = (index: number, draw: () => void) => {
    if (!isMine()) return;
    c.save();
    c.beginPath();
    c.rect(0, 0, CELL, CELL);
    c.clip();
    c.scale(CELL / size, CELL / size);
    draw();
    c.restore();
    take(index);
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
    c.drawImage(full.canvas, 0, 0);
    take(index);
    c.drawImage(empty.canvas, 0, 0);
    take(ART.empties[n]);
  });
  for (const [cells, painted] of [[ART.landscapes, landscape], [ART.prints, print]] as const) {
    cells.forEach((index, n) => {
      if (!isMine()) return;
      c.drawImage(painted(n).canvas, 0, 0);
      take(index);
    });
  }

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
    // Rolled still, so that what comes after it is drawn the same.
    rand(0, Math.PI * 2);
    const hour = (((stopped / 60) % 12) / 12) * Math.PI * 2;
    const minute = ((stopped % 60) / 60) * Math.PI * 2;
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
export const MARK = { hand: 0, smear: 1, scratches: 2, tally: 3, ring: 4, stain: 5, drips: 6, web: 7, crack: 8, soot: 9, mold: 10, drag: 11, dent: 12, split: 13, foot: 14, scribble: 15, puddle: 16, thread: 17, bare: 18, tide: 19, gone: 20, fallen: 21, torn: 22, boot: 23 };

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
  /** Works a cell out pixel by pixel, for what can't be drawn in strokes: red, green, blue and how solid, by how far across and down it is. */
  const pixels = (index: number, at: (x: number, y: number) => number[]) => {
    const image = c.createImageData(size, size);
    for (let y = 2; y < size - 2; y++) {
      for (let x = 2; x < size - 2; x++) {
        const color = at(x / size, y / size);
        const i = (y * size + x) * 4;
        for (let k = 0; k < 3; k++) image.data[i + k] = color[k];
        image.data[i + 3] = color[3] * 255;
      }
    }
    c.putImageData(image, (index % MARK_GRID.columns) * size, Math.floor(index / MARK_GRID.columns) * size);
  };
  /** Something that got as far as it got, never round: 1 at its edge, less inside. */
  const spread = (reach: number, ragged = 0.22) => {
    const n = noise();
    return (x: number, y: number) => {
      const wx = x - 0.5 + (n(x * 2.6, y * 2.6, 2) - 0.5) * 0.3;
      const wy = y - 0.5 + (n(x * 2.6 + 40, y * 2.6, 2) - 0.5) * 0.3;
      return Math.sqrt(wx * wx + wy * wy) / reach + (n(x * 9 + 7, y * 9 + 3) - 0.5) * ragged;
    };
  };
  /** Where something wet stopped and dried: sharp outside, and fading in. */
  const dried = (d: number, at: number, inward: number, outward = 70) => Math.exp(d < at ? (d - at) * inward : (at - d) * outward);
  /** Laths, and the dark between them. */
  const laths = () => {
    const n = noise();
    const rows = Array.from({ length: 40 }, () => [rand(0.7, 1.05), rand(-0.006, 0.006)]);
    return (x: number, y: number) => {
      const row = Math.floor(y / 0.068);
      const [tone, slip] = rows[row];
      const at = y - row * 0.068 + slip * (1 + x);
      // Plaster was pushed through between them, and some of it's still there.
      if (at < 0.013 - 0.02 * Math.max(0, n(x * 11, row * 5) - 0.45)) return [9, 7, 5];
      const light = tone * (0.62 + 0.5 * n(x * 5 + row * 9, y * 90, 2)) * (0.7 + 0.3 * fade(0.013, 0.026, at)) * (1 - 0.35 * fade(0.058, 0.068, at));
      return [88 * light, 72 * light, 52 * light];
    };
  };
  /**
   * A flat hand put against the wall, in old grime: what pressed hardest came out, the heel of the hand, the ridge under the
   * fingers and the fingertips, with the hollow of the palm and the creases of the fingers faint. It slid a little as it came
   * away. The fingers are a little long, which isn't seen so much as felt.
   */
  const hand = (index: number, strength: number) => {
    const n = noise();
    const FINGERS = [[0.335, 0.7, 0.2, 0.5, 0.037], [0.405, 0.52, 0.365, 0.15, 0.033], [0.48, 0.5, 0.47, 0.09, 0.035], [0.555, 0.51, 0.585, 0.13, 0.032], [0.625, 0.55, 0.685, 0.26, 0.027]];
    const join = (a: number, b: number, k: number) => {
      const h = Math.max(0, Math.min(1, 0.5 + (b - a) / (2 * k)));
      return b + (a - b) * h - k * h * (1 - h);
    };
    const print = (x: number, y: number) => {
      const rough = (n(x * 18, y * 18, 2) - 0.5) * 0.02;
      // The palm, squarer than round.
      const [px, py] = [Math.max(0, Math.abs(x - 0.505) - 0.085), Math.max(0, Math.abs(y - 0.655) - 0.065)];
      let d = Math.hypot(px, py) - 0.05;
      const hollow = 1 - 0.65 * Math.exp(-((x - 0.52) ** 2 + (y - 0.64) ** 2) / 0.003);
      let pressed = (0.25 + 0.75 * Math.max(fade(0.7, 0.8, y), 0.6 * Math.exp(-(((y - 0.56) / 0.05) ** 2)))) * hollow;
      let nearest = d;
      FINGERS.forEach(([bx, by, tx, ty, r], i) => {
        const [dx, dy] = [tx - bx, ty - by];
        const t = Math.max(0, Math.min(1, ((x - bx) * dx + (y - by) * dy) / (dx * dx + dy * dy)));
        const f = Math.hypot(x - bx - dx * t, y - by - dy * t) - r * (1 - 0.15 * t);
        d = join(d, f, i === 0 ? 0.045 : 0.03);
        if (f < nearest) {
          nearest = f;
          // The tip pressed hardest, the creases hardly; the thumb lay mostly flat.
          const creases = i === 0 ? 1 : 1 - 0.7 * Math.exp(-(((t - 0.4) / 0.045) ** 2)) - 0.6 * Math.exp(-(((t - 0.7) / 0.04) ** 2));
          pressed = (0.35 + 0.65 * fade(0.6, 0.85, t)) * creases;
        }
      });
      const inside = -(d + rough);
      if (inside < -0.01) return 0;
      const fill = (0.18 + 0.5 * pressed * (0.5 + 0.5 * n(x * 9 + 40, y * 9, 2))) * fade(-0.004, 0.006, inside);
      const rim = 0.22 * Math.exp(-Math.max(0, inside) / 0.008) * fade(-0.008, 0, inside);
      return (fill + rim) * (0.7 + 0.6 * n(x * 70, y * 70, 1));
    };
    pixels(index, (x, y) => {
      // And the drag where it came away, down and fainter.
      const a = Math.max(print(x, y), 0.25 * (print(x + 0.003, y - 0.025) + print(x + 0.006, y - 0.05)) / 2);
      return [30, 21, 16, Math.min(0.75, a * strength)];
    });
  };

  hand(MARK.hand, 0.85);
  hand(MARK.smear, 0.6);
  cell(MARK.smear, () => {
    // Dragged down, thinner as it goes.
    for (let i = 0; i < 40; i++) {
      const [x, start, end, sway] = [rand(0.39, 0.62), rand(0.58, 0.74), rand(0.8, 0.98), rand(-0.03, 0.03)];
      const g = c.createLinearGradient(0, start, 0, end);
      g.addColorStop(0, "rgba(30,21,16,0)");
      g.addColorStop(0.2, `rgba(30,21,16,${rand(0.05, 0.16)})`);
      g.addColorStop(1, "rgba(30,21,16,0)");
      c.strokeStyle = g;
      c.lineWidth = rand(0.003, 0.016);
      c.beginPath();
      c.moveTo(x, start);
      c.quadraticCurveTo(x, (start + end) / 2, x + sway, end);
      c.stroke();
    }
  });
  cell(MARK.scratches, () => {
    for (let set = 0; set < 3; set++) {
      const x = 0.2 + set * 0.25;
      const top = rand(0.05, 0.25);
      for (let i = 0; i < 4; i++) {
        const [from, to, bend] = [top + rand(-0.03, 0.03), rand(0.75, 0.95), rand(-0.01, 0.01)];
        // Deepest in the middle, and skipping a little.
        for (let n = 0; n <= 90; n++) {
          const t = n / 90;
          const y = from + (to - from) * t;
          const at = x + i * 0.045 * (1 - 0.35 * t) - 0.12 * t * t + bend * Math.sin(t * 9);
          const width = 0.0115 * Math.sin(Math.PI * Math.min(0.99, 0.08 + 0.9 * t)) ** 0.6 * rand(0.75, 1.1);
          c.fillStyle = "rgba(196,178,148,0.35)";
          c.fillRect(at + width * 0.5, y, width * 0.35, 0.011);
          c.fillStyle = "rgba(10,7,5,0.8)";
          c.fillRect(at - width * 0.5, y, width, 0.011);
        }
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
  {
    // Tea-coloured, with a dark edge where it stopped, and a fainter one where it had before that.
    const [edge, before, n] = [spread(0.34), spread(0.23), noise()];
    pixels(MARK.ring, (x, y) => {
      const [d, e] = [edge(x, y), before(x, y)];
      const uneven = n(x * 5, y * 5);
      const line = dried(d, 1, 11) * (0.15 + 0.95 * n(x * 6 + 50, y * 6)) + 0.4 * dried(e, 1, 9) * n(x * 5 + 90, y * 5);
      const a = (1 - fade(0.98, 1.03, d)) * (0.07 + 0.2 * uneven + 0.1 * (1 - fade(0.2, 0.8, d))) + 0.34 * line;
      return [84 - 26 * line, 55 - 20 * line, 24 - 10 * line, Math.min(0.75, a)];
    });
  }
  cell(MARK.ring, () => {
    c.scale(1 / size, 1 / size);
    // The paint's begun to let go in the middle of it.
    for (let i = 0; i < 7; i++) crack(c, size * rand(0.4, 0.6), size * rand(0.4, 0.6), rand(0, 6), rand(30, 80), 0.9, "rgba(26,18,10,0.4)");
  });
  {
    // Soaked in and dried, long ago.
    const [edge, n] = [spread(0.27, 0.55), noise()];
    pixels(MARK.stain, (x, y) => {
      const d = edge(x, y);
      const line = dried(d, 1, 9, 45);
      const a = (1 - fade(0.88, 1.06, d)) * (0.16 + 0.8 * n(x * 7, y * 7)) * (0.7 + 0.3 * (1 - fade(0.1, 0.9, d))) + 0.3 * line * n(x * 9 + 30, y * 9);
      return [34, 15, 9, Math.min(0.85, a)];
    });
  }
  cell(MARK.stain, () => {
    for (let i = 0; i < 34; i++) {
      const [a, r, s] = [rand(0, 6.3), rand(0.25, 0.46), rand(0.001, 0.007)];
      c.fillStyle = `rgba(30,13,8,${rand(0.2, 0.7)})`;
      c.beginPath();
      c.ellipse(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, s * rand(1, 2.2), s, a, 0, 7);
      c.fill();
    }
  });
  cell(MARK.drips, () => {
    const n = noise();
    for (let i = 0; i < 30; i++) {
      const [x, width, strength] = [0.5 + rand(-0.42, 0.42), rand(0.004, 0.012), rand(0.25, 0.65)];
      const end = rand(0.12, 0.92) * (1 - Math.abs(x - 0.5));
      const path = (t: number) => x + (n(i * 7, t * 5, 2) - 0.5) * 0.02 * t;
      c.fillStyle = `rgba(30,13,8,${strength})`;
      c.beginPath();
      for (let k = 0; k <= 24; k++) c.lineTo(path(k / 24) - width * (0.45 + 0.3 * n(k * 0.5, i)), (k / 24) * end);
      // It gathers at the end of each before it dries.
      c.ellipse(path(1), end, width * 0.8, width * 1.6, 0, Math.PI, 0, true);
      for (let k = 24; k >= 0; k--) c.lineTo(path(k / 24) + width * (0.45 + 0.3 * n(k * 0.5, i + 50)), (k / 24) * end);
      c.fill();
    }
    for (let x = 0.04; x < 0.96; x += 1 / size) {
      const deep = (0.03 + 0.12 * n(x * 8, 9)) * Math.sin(x * Math.PI);
      const g = c.createLinearGradient(0, 0, 0, deep);
      g.addColorStop(0, `rgba(30,13,8,${0.6 * Math.sin(x * Math.PI)})`);
      g.addColorStop(1, "rgba(30,13,8,0)");
      c.fillStyle = g;
      c.fillRect(x, 0, 1.2 / size, deep);
    }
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
  {
    // Widest at the bottom, where it burned, and thinning in tongues as it climbs.
    const n = noise();
    pixels(MARK.soot, (x, y) => {
      const up = 1 - y;
      const off = (x - 0.5 + (n(x * 3, y * 2.5) - 0.5) * 0.3 * up) / (0.36 * (1 - 0.4 * up));
      const climbs = 1 - fade(0.2, 0.92, up + (n(x * 15, y * 1.2) - 0.5) * 0.75);
      const body = Math.exp(-(off ** 4)) * climbs * fade(0, 0.5, up + 0.25 * n(x * 6, y * 6));
      const grain = 0.35 + 0.75 * n(x * 16, y * 4) + 0.35 * (n(x * 95, y * 95, 1) - 0.5);
      const a = Math.min(0.62, 0.85 * body * grain) * fade(0, 0.1, x) * fade(1, 0.9, x) * fade(0, 0.1, y) * fade(1, 0.94, y);
      return [17 - 9 * a, 14 - 7 * a, 11 - 5 * a, a];
    });
  }
  cell(MARK.soot, () => {
    // What settled around it.
    for (let i = 0; i < 260; i++) {
      const [a, r] = [rand(0, 6.3), rand(0.1, 0.46)];
      c.fillStyle = `rgba(10,8,6,${rand(0.1, 0.5) * (1 - r)})`;
      c.fillRect(0.5 + Math.cos(a) * r * 0.85, 0.58 + Math.sin(a) * r * 0.85, rand(0.002, 0.005), rand(0.002, 0.005));
    }
  });
  {
    // Colonies, thickest along the veins of the damp, each one specks.
    const n = noise();
    const thick = (x: number, y: number) => fade(0.5, 0.97, 1 - Math.abs(n(x * 3.4, y * 3.4, 4) - 0.5) * 3.2) * (1 - fade(0.1, 0.46, Math.hypot(x - 0.5, y - 0.48) + (n(x * 4 + 60, y * 4) - 0.5) * 0.3));
    pixels(MARK.mold, (x, y) => {
      const t = thick(x, y);
      return [44, 46, 30, 0.3 * t * (0.4 + 0.9 * n(x * 40, y * 40, 2))];
    });
    cell(MARK.mold, () => {
      const speck = (x: number, y: number, r: number) => {
        c.fillStyle = `rgba(${pick(["17,20,14", "17,20,14", "24,26,17", "30,27,17"])},${rand(0.35, 0.85)})`;
        c.beginPath();
        c.ellipse(x, y, r, r * rand(0.7, 1), rand(0, 3), 0, 7);
        c.fill();
      };
      for (let i = 0; i < 9000; i++) {
        const [x, y] = [rand(0.02, 0.98), rand(0.02, 0.98)];
        const t = thick(x, y);
        if (Math.random() > t * 0.75 + 0.012 * (1 - fade(0.3, 0.46, Math.hypot(x - 0.5, y - 0.5)))) continue;
        speck(x, y, 0.0012 + 0.0016 * t + 0.004 * Math.random() ** 6);
        // Some have had longer.
        if (Math.random() < 0.02) for (let k = 0; k < 26; k++) {
          const [a, r] = [rand(0, 6.3), 0.02 * Math.random() ** 0.8];
          speck(x + Math.cos(a) * r, y + Math.sin(a) * r, rand(0.001, 0.0034));
        }
      }
    });
  }
  {
    // Broken through in the middle, and crushed around it.
    const [wide, n] = [spread(0.19, 0.5), noise()];
    const edge = (x: number, y: number) => wide(x, y) + (n(x * 26, y * 26, 2) - 0.5) * 0.3;
    pixels(MARK.dent, (x, y) => {
      const d = edge(x, y);
      if (d < 0.42) return [8, 6, 5, 0.93];
      // The far lip of it catches the light, and the near one's in its own shadow.
      const slope = edge(x, y + 0.012) - edge(x, y - 0.012);
      const light = (0.55 + 0.4 * n(x * 22, y * 22)) * (1 + Math.max(-0.5, Math.min(0.45, slope * 2.4)));
      const crushed = 1 - fade(0.86, 0.98, d);
      const shadow = 0.28 * Math.exp(-Math.max(0, d - 0.95) * 3.2) * (1 - fade(0.4, 0.49, Math.hypot(x - 0.5, y - 0.5)));
      const a = crushed * 0.75 + (1 - crushed) * shadow;
      return [88 * light * crushed + 14 * (1 - crushed), 79 * light * crushed + 11 * (1 - crushed), 65 * light * crushed + 8 * (1 - crushed), a];
    });
  }
  cell(MARK.dent, () => {
    c.scale(1 / size, 1 / size);
    for (let i = 0; i < 8; i++) {
      const a = i * 0.8 + rand(-0.3, 0.3);
      crack(c, size * (0.5 + Math.cos(a) * 0.17), size * (0.5 + Math.sin(a) * 0.17), a, size * rand(0.06, 0.2), 1.1, "rgba(12,9,7,0.7)");
    }
  });
  cell(MARK.split, () => {
    // Along the grain.
    for (let i = 0; i < 3; i++) {
      const [from, to] = [rand(0.02, 0.3), rand(0.7, 0.98)];
      let [x, lean] = [0.5 + (i - 1) * 0.2, 0];
      for (let y = from; y < to; y += 0.004) {
        lean = lean * 0.96 + rand(-0.0016, 0.0016);
        x += lean + (Math.random() < 0.03 ? rand(-0.03, 0.03) : 0);
        const width = (0.06 - i * 0.015) * Math.sin((Math.PI * (y - from)) / (to - from)) ** 0.7;
        c.fillStyle = "rgba(170,135,90,0.35)";
        c.fillRect(x + width * 0.5, y, 0.022, 0.006);
        c.fillStyle = "rgba(6,4,3,0.95)";
        c.fillRect(x - width * 0.5, y, width, 0.006);
      }
    }
  });
  {
    // A bare foot, damp: worked out in metres across the 0.17 by 0.34 it's laid down at, toes up. Only what pressed the floor
    // came out, the heel, the outside of the arch, the ball and the tips of the toes, and it dried darkest at its edge.
    const n = noise();
    const blob = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);
    const join = (a: number, b: number, k: number) => {
      const h = Math.max(0, Math.min(1, 0.5 + (b - a) / (2 * k)));
      return b + (a - b) * h - k * h * (1 - h);
    };
    const TOES = [[-0.029, -0.094, 0.014, 0.017], [-0.008, -0.106, 0.0085, 0.01], [0.009, -0.102, 0.0078, 0.0095], [0.024, -0.094, 0.0072, 0.0088], [0.037, -0.082, 0.0066, 0.0078]];
    pixels(MARK.foot, (u, v) => {
      const [x, y] = [(u - 0.5) * 0.17, (v - 0.5) * 0.34];
      // Its edge isn't clean: the floor took it unevenly.
      const rough = (n(u * 30, v * 15, 2) - 0.5) * 0.005;
      let d = blob(x, y, 0.004, 0.083, 0.029, 0.037);
      // The outside of the arch, thinning toward the heel.
      const t = Math.max(0, Math.min(1, (y + 0.03) / 0.1));
      d = join(d, Math.hypot(x - (0.026 - 0.008 * t), y - (-0.03 + 0.1 * t)) - (0.017 - 0.006 * t), 0.012);
      d = join(d, blob(x, y, -0.002, -0.044, 0.044, 0.026), 0.012);
      for (const [cx, cy, rx, ry] of TOES) d = Math.min(d, blob(x, y, cx, cy, rx, ry));
      const inside = -(d + rough);
      if (inside < -0.003) return [0, 0, 0, 0];
      // Where it pressed harder, and where hardly at all.
      const pressed = 0.45 + 0.55 * n(u * 7 + 20, v * 4, 2);
      const fill = (0.15 + 0.2 * pressed) * fade(-0.001, 0.002, inside);
      const rim = 0.3 * Math.exp(-Math.max(0, inside) / 0.0025) * fade(-0.0022, 0, inside);
      const grit = 0.75 + 0.5 * n(u * 50, v * 100, 1);
      return [22, 17, 13, Math.min(0.6, (fill + rim) * grit)];
    });
  }
  {
    // A muddy boot, worked out in metres across the 0.12 by 0.3 it's laid down at, toe up: the sole and the heel apart, where
    // the instep didn't touch, in lugs, and the mud going on as it can, thick in the middle of the tread and broken at its edge.
    const n = noise();
    const blob = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);
    pixels(MARK.boot, (u, v) => {
      const [x, y] = [(u - 0.5) * 0.12, (v - 0.5) * 0.3];
      const rough = (n(u * 24, v * 12, 2) - 0.5) * 0.006;
      // The sole: wide at the ball, narrowing to the waist; and the heel, a squarer block behind it.
      const sole = Math.max(blob(x, y, 0.002, -0.052, 0.048, 0.095), y - 0.035);
      const heel = Math.max(Math.abs(x) - 0.04, Math.abs(y - 0.105) - 0.035) + 0.004;
      const inside = -(Math.min(sole, heel) + rough);
      if (inside < -0.002) return [0, 0, 0, 0];
      // Chevron lugs, a centimetre apart, and the ones at the edge are the ones that print.
      const lug = (((y * 55 + Math.abs(x) * 35) % 1) + 1) % 1;
      const pressed = fade(0.62, 0.5, lug) * (0.45 + 0.55 * fade(0.25, 0.65, n(u * 4 + 9, v * 2.5, 2)));
      const fill = (0.18 + 0.75 * pressed) * fade(-0.002, 0.003, inside);
      const grit = 0.75 + 0.4 * n(u * 60, v * 120, 1);
      return [92, 80, 62, Math.min(0.92, fill * grit)];
    });
  }
  cell(MARK.scribble, () => {
    for (let i = 0; i < 46; i++) line([[rand(0.28, 0.5), rand(0.15, 0.7)], [rand(0.5, 0.72), rand(0.15, 0.7)]], "rgba(196,182,150,0.85)", rand(0.004, 0.01));
  });
  {
    const [edge, n] = [spread(0.3, 0.16), noise()];
    pixels(MARK.puddle, (x, y) => {
      const d = edge(x, y);
      // What's up there, in it.
      const shine = fade(0.55, 0.75, n(x * 3, y * 11, 2)) * (1 - fade(0.4, 0.9, d)) * 0.45;
      const a = (1 - fade(0.97, 1.02, d)) * (0.56 + 0.22 * (1 - fade(0.2, 1, d))) + 0.3 * Math.exp(-Math.max(0, d - 1) * 7) * fade(0.99, 1.02, d) * (1 - fade(0.4, 0.48, Math.hypot(x - 0.5, y - 0.5)));
      return [8 + 110 * shine, 14 + 125 * shine, 18 + 130 * shine, a];
    });
  }
  // The paper's come away, and in one of them the plaster with it, down to the laths.
  for (const [index, hole] of [[MARK.bare, spread(0.13, 0.95)], [MARK.torn, null]] as const) {
    const [paper, lath, n] = [spread(0.31, 0.5), laths(), noise()];
    const broken = (x: number, y: number) => (hole ? hole(x * 1.05 - 0.05, y * 0.85 + 0.09) : 9);
    pixels(index, (x, y) => {
      const d = paper(x, y);
      const rag = 1.01 + 0.09 * fade(0.35, 0.75, n(x * 13, y * 13, 2));
      // A torn edge shows the back of it.
      if (d > 1) return d < rag ? [122, 112, 92, 0.75] : [20, 16, 11, 0.3 * Math.exp((rag - d) * 22)];
      const within = broken(x, y);
      if (within < 1) {
        // Deeper in, and the edge above it keeps the light off.
        const shade = 0.4 + 0.6 * fade(1.02, 0.75, broken(x, y - 0.03));
        const [r, g, b] = lath(x, y);
        return [r * shade, g * shade, b * shade, 1];
      }
      const pit = fade(0.62, 0.8, n(x * 48, y * 48, 2));
      let light = (0.68 + 0.46 * n(x * 6, y * 6)) * (1 - 0.16 * pit) * (0.97 + 0.06 * Math.random());
      // Thick where it broke: bright along the bottom of the hole, dark at the top.
      if (within < 1.16) light *= broken(x, y - 0.02) < within ? 1.2 : 0.72;
      light *= 1 - 0.4 * fade(0.95, 1.05, paper(x, y - 0.012));
      return [93 * light, 86 * light, 72 * light, 1];
    });
    cell(index, () => {
      c.scale(1 / size, 1 / size);
      for (let i = 0; i < 4; i++) crack(c, size * rand(0.4, 0.6), size * rand(0.56, 0.66), rand(0.2, 2.9), rand(20, 50), 0.9, "rgba(24,20,15,0.5)");
    });
  }
  {
    // Down, with the laths left up there. Damp around it.
    const [edge, gone, lath, n] = [spread(0.3, 0.45), spread(0.11, 0.6), laths(), noise()];
    pixels(MARK.fallen, (x, y) => {
      const d = edge(x, y);
      if (d < 1) {
        const shade = 0.3 + 0.7 * fade(1.03, 0.82, edge(x, y - 0.03));
        // Some of them have snapped, at different lengths.
        const row = Math.floor(y / 0.068);
        const [r, g, b] = gone(x + (n(row * 3.7, 2, 1) - 0.5) * 0.25 + (n(row * 9, y * 60, 1) - 0.5) * 0.05, row * 0.068 + 0.034) < 1 ? [8, 6, 5] : lath(x, y);
        return [r * shade, g * shade, b * shade, 1];
      }
      const thick = 1.01 + 0.16 * fade(0.3, 0.8, n(x * 9, y * 9, 2));
      if (d < thick) {
        const light = (0.8 + 0.4 * n(x * 18, y * 18)) * (edge(x, y - 0.02) < d ? 1.02 : 0.7);
        return [104 * light, 98 * light, 84 * light, 1];
      }
      const damp = Math.exp((thick - d) * 4.5) * (1 - fade(0.4, 0.48, Math.hypot(x - 0.5, y - 0.5)));
      return [52, 34, 16, 0.42 * damp * (0.4 + 0.9 * n(x * 6, y * 6))];
    });
  }
  cell(MARK.fallen, () => {
    c.scale(1 / size, 1 / size);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + rand(-0.3, 0.3);
      crack(c, size * (0.5 + Math.cos(a) * 0.36), size * (0.5 + Math.sin(a) * 0.36), a, size * rand(0.04, 0.1), 1, "rgba(14,11,8,0.6)");
    }
  });
  {
    // Come in at the top and down, and dried. The line's where it stopped, and there's another where it did before.
    const n = noise();
    const reach = (x: number) => Math.max(0, 1 - ((x - 0.5) / 0.46) ** 2) ** 0.8 * (0.2 + 0.46 * fade(0.2, 0.8, n(x * 4.6, 3, 1)) + 0.3 * n(x * 13, 8, 2) ** 2);
    pixels(MARK.tide, (x, y) => {
      const at = x + (n(x * 7, y * 7) - 0.5) * 0.05;
      const deep = reach(at);
      if (y > deep + 0.05) return [0, 0, 0, 0];
      const square = Math.hypot(1, (reach(at + 0.01) - reach(at - 0.01)) / 0.02);
      const inside = (deep - y + (n(x * 22, y * 22) - 0.5) * 0.02) / square;
      const dry = (within: number, inward: number) => Math.exp(within > 0 ? -within * inward : within * 260);
      const line = dry(inside, 34) * (0.2 + 0.9 * n(x * 8 + 50, y * 8)) + 0.4 * dry(inside - 0.07 - 0.12 * deep * n(x * 3, 20, 1), 30) * n(x * 6 + 80, y * 6);
      const ran = n(x * 34, y * 1.2, 2) * (1 - fade(0, 1, y / Math.max(0.01, deep)));
      const a = fade(-0.004, 0.012, inside) * (0.08 + 0.17 * n(x * 5, y * 5) + 0.2 * ran) + 0.36 * line;
      return [66 - 18 * line, 46 - 16 * line, 22 - 8 * line, Math.min(0.7, a)];
    });
  }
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
    for (let i = 0; i < 60; i++) {
      const [y, from, to] = [rand(0.34, 0.66), rand(0.02, 0.25), rand(0.6, 0.98)];
      const g = c.createLinearGradient(from, 0, to, 0);
      for (const [at, strength] of [[0, 0], [0.12, rand(0.08, 0.3)], [0.5, rand(0.04, 0.24)], [1, 0]]) g.addColorStop(at, `rgba(26,11,7,${strength})`);
      c.strokeStyle = g;
      c.lineWidth = rand(0.004, 0.03);
      c.beginPath();
      c.moveTo(from, y);
      c.quadraticCurveTo(0.5, y + rand(-0.05, 0.05), to, y + rand(-0.08, 0.08));
      c.stroke();
    }
  });
}
