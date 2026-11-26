import { blotch, crack, shade, speckle, type Draw } from "./textures";

// What's on the walls of each room, under everything else.

type Ctx = CanvasRenderingContext2D;
type Point = [number, number];

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

export type WallStyle = "stripes" | "damask" | "floral" | "paint" | "plaster" | "tile";

/** How much of the top is a border of its own, on papered walls. */
const FRIEZE = 0.092;
/** Pixels a stamp of a pattern is drawn at, whatever size it's put on at. */
const STAMP = 256;

/** Draws something once, to be put down many times. */
function stamp(draw: (c: Ctx) => void, width = STAMP, height = STAMP) {
  const c = new OffscreenCanvas(width, height).getContext("2d") as unknown as Ctx;
  c.lineCap = c.lineJoin = "round";
  draw(c);
  return c.canvas;
}

/** The same on both sides of the middle. */
function mirrored(c: Ctx, middle: number, draw: () => void) {
  draw();
  c.save();
  c.translate(middle * 2, 0);
  c.scale(-1, 1);
  draw();
  c.restore();
}

/** A leaf with a fold down it, half of it in the light. */
function leaf(c: Ctx, x: number, y: number, angle: number, length: number, width: number, dark: string, light: string) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  for (const [side, color] of [[1, dark], [-1, light]] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(side * width, -length * 0.25, side * width * 0.8, -length * 0.7, 0, -length);
    c.quadraticCurveTo(side * width * 0.12, -length * 0.5, 0, 0);
    c.fill();
  }
  c.restore();
}

/** An urn of leaves in a frame of stems, with two buds in it. `isOpen` is how they're not supposed to be. */
function damask(base: string, isOpen = false) {
  const [dark, mid, light] = [shade(base, 0.84), shade(base, 0.91), shade(base, 1.07)];
  const [w, h] = [STAMP, STAMP * 1.5];
  return stamp((c) => {
    mirrored(c, w / 2, () => {
      c.strokeStyle = dark;
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(w / 2, h * 0.985);
      c.bezierCurveTo(w * 0.94, h * 0.84, w * 1.0, h * 0.62, w * 0.86, h * 0.5);
      c.bezierCurveTo(w * 0.72, h * 0.36, w * 0.66, h * 0.14, w / 2, h * 0.015);
      c.stroke();
      for (const [x, y, a, l] of [[0.9, 0.73, 0.5, 0.15], [0.86, 0.5, 0.9, 0.14], [0.72, 0.27, 0.5, 0.12]]) leaf(c, x * w, y * h, a, l * h, 0.05 * w, dark, mid);
      // What grows up inside it.
      for (const [a, l, width] of [[0.16, 0.3, 0.08], [0.62, 0.25, 0.085], [1.08, 0.2, 0.08]]) leaf(c, w / 2, h * 0.5, a, l * h, width * w, mid, dark);
      leaf(c, w * 0.53, h * 0.72, 2.2, h * 0.16, w * 0.07, dark, mid);
      leaf(c, w / 2, h * 0.8, 2.8, h * 0.12, w * 0.06, mid, dark);
      c.fillStyle = dark;
      c.beginPath();
      c.ellipse(w * 0.625, h * 0.425, w * 0.07, h * 0.026, 0.22, 0, 7);
      c.fill();
      if (!isOpen) return;
      c.fillStyle = shade(base, 1.12);
      c.beginPath();
      c.ellipse(w * 0.625, h * 0.425, w * 0.05, h * 0.017, 0.22, 0, 7);
      c.fill();
      c.fillStyle = shade(base, 0.62);
      c.beginPath();
      c.arc(w * 0.62, h * 0.425, w * 0.022, 0, 7);
      c.fill();
      c.beginPath();
      c.moveTo(w / 2, h * 0.55);
      c.quadraticCurveTo(w * 0.57, h * 0.545, w * 0.62, h * 0.572);
      c.quadraticCurveTo(w * 0.56, h * 0.578, w / 2, h * 0.572);
      c.fill();
    });
    leaf(c, w / 2, h * 0.52, 0, h * 0.36, w * 0.05, mid, light);
    for (let i = -2; i <= 2; i++) leaf(c, w / 2, h * 0.17, i * 0.42, h * (0.11 - Math.abs(i) * 0.014), w * 0.035, dark, mid);
  }, w, h);
}

/** A rose, a few petals short. */
function rose(c: Ctx, x: number, y: number, r: number, color: string) {
  for (let ring = 4; ring >= 0; ring--) {
    const count = 5 + ring;
    for (let i = 0; i < count; i++) {
      if (ring === 4 && Math.random() < 0.18) continue;
      const a = (i / count) * Math.PI * 2 + ring * 0.7;
      const [px, py] = [x + Math.cos(a) * r * 0.17 * ring, y + Math.sin(a) * r * 0.17 * ring];
      c.fillStyle = shade(color, 0.62 + ring * 0.09 + rand(-0.05, 0.05));
      c.beginPath();
      c.ellipse(px, py, r * (0.2 + ring * 0.035), r * (0.15 + ring * 0.025), a, 0, 7);
      c.fill();
      c.strokeStyle = shade(color, 0.6);
      c.lineWidth = 0.7;
      c.stroke();
    }
  }
}

/** Roses on a stem, and more thorns than they need. */
function roses(base: string) {
  const [w, h] = [STAMP, STAMP * 2];
  const petal = mix(base, pick(["#7d4a44", "#86584c", "#6e4850"]), 0.5);
  const [green, under] = [mix(base, "#4c5139", 0.5), mix(base, "#383d2c", 0.5)];
  return stamp((c) => {
    const spine: Point[] = [];
    for (let i = 0; i <= 40; i++) spine.push([w * (0.5 + 0.2 * Math.sin((i / 40) * Math.PI * 2)), (i / 40) * h]);
    for (const [color, thick] of [[under, 3.4], [green, 2]] as const) {
      c.strokeStyle = color;
      c.lineWidth = thick;
      c.beginPath();
      for (const [x, y] of spine) c.lineTo(x, y);
      c.stroke();
    }
    spine.forEach(([x, y], i) => {
      if (i % 2) {
        const side = i % 4 === 1 ? 1 : -1;
        c.fillStyle = under;
        c.beginPath();
        c.moveTo(x, y - 3);
        c.lineTo(x + side * 9, y - 5);
        c.lineTo(x, y + 3);
        c.fill();
      }
      if (i % 8 === 2) leaf(c, x, y, (i % 8 === 2 ? 1 : -1) * rand(0.9, 1.5), rand(34, 46), 15, green, under);
    });
    rose(c, w * 0.71, h * 0.25, 40, petal);
    rose(c, w * 0.3, h * 0.75, 32, petal);
    // Some have dropped.
    for (let i = 0; i < 2; i++) {
      c.fillStyle = shade(petal, rand(0.7, 0.9));
      c.beginPath();
      c.ellipse(rand(0.1, 0.9) * w, rand(0.1, 0.9) * h, 7, 4, rand(0, 3), 0, 7);
      c.fill();
    }
  }, w, h);
}

/** Ribbon and thorn, climbing. */
function climber(base: string, height: number) {
  const [w, h] = [STAMP / 2, height];
  const [dark, light] = [shade(base, 0.82), shade(base, 1.04)];
  return stamp((c) => {
    for (const way of [1, -1]) {
      c.strokeStyle = way > 0 ? dark : shade(base, 0.88);
      c.lineWidth = 3;
      c.beginPath();
      for (let y = 0; y <= h; y += 4) c.lineTo(w / 2 + way * w * 0.2 * Math.sin((y / h) * Math.PI * 2), y);
      c.stroke();
    }
    for (const [t, side] of [[0.25, 1], [0.75, -1], [0.25, -1], [0.75, 1]]) leaf(c, w / 2 + side * w * 0.2, h * t, side * 0.8, h * 0.2, w * 0.1, dark, light);
    for (const y of [0, h / 2, h]) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        c.fillStyle = i % 2 ? light : dark;
        c.beginPath();
        c.ellipse(w / 2 + Math.cos(a) * 9, y + Math.sin(a) * 9, 8, 5, a, 0, 7);
        c.fill();
      }
    }
  }, w, h);
}

/** A plain band along the top of the paper, with a line under it. */
function frieze(c: Ctx, w: number, h: number, base: string) {
  const high = h * FRIEZE;
  c.fillStyle = shade(base, 0.8);
  c.fillRect(0, 0, w, high);
  for (const [y, tone, thick] of [[high - 4, 0.58, 4], [high - 13, 0.68, 3]]) {
    c.fillStyle = shade(base, tone);
    c.fillRect(0, y, w, thick);
  }
}

/** Part of the way from one "#rrggbb" to another. */
function mix(from: string, to: string, t: number) {
  const part = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(part(from, i) + (part(to, i) - part(from, i)) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** Somewhere what's on top has come away, by its outline: ragged, with an edge that catches the light and a shadow under it. */
export function torn(c: Ctx, outline: Point[], under: () => void) {
  const path = () => {
    c.beginPath();
    outline.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  };
  c.save();
  path();
  c.clip();
  under();
  c.restore();
  c.lineJoin = "round";
  for (const [dx, dy, color, width] of [[1, 1.8, "rgba(0,0,0,0.4)", 2.2], [-0.8, -0.8, "rgba(222,212,188,0.28)", 1.2]] as const) {
    c.save();
    c.translate(dx, dy);
    path();
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
    c.restore();
  }
}

/** A ragged patch around a point. */
export function patch(x: number, y: number, rx: number, ry: number, ragged = 0.022): Point[] {
  const lobes = [rand(0, 6), rand(0, 6), rand(0, 6)];
  return Array.from({ length: 90 }, (_, i): Point => {
    const a = (i / 90) * Math.PI * 2;
    const r = 1 + 0.26 * Math.sin(a * 2 + lobes[0]) + 0.15 * Math.sin(a * 3 + lobes[1]) + 0.08 * Math.sin(a * 7 + lobes[2]) + rand(-ragged, ragged);
    return [x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r];
  });
}

/** Bare plaster, and the laths behind it where that has gone as well. */
export function bare(c: Ctx, x: number, y: number, rx: number, ry: number) {
  c.fillStyle = "#6d6656";
  c.fillRect(x - rx * 2, y - ry * 2, rx * 4, ry * 4);
  for (let i = 0; i < 24; i++) {
    c.fillStyle = `rgba(${pick(["30,26,20", "150,142,122"])},${rand(0.05, 0.2)})`;
    c.beginPath();
    c.ellipse(x + rand(-rx, rx) * 1.3, y + rand(-ry, ry) * 1.3, rand(4, 30), rand(3, 18), rand(0, 3), 0, 7);
    c.fill();
  }
  if (Math.min(rx, ry) < 26) return;
  // Off to one side, and not all of it broken through.
  torn(c, patch(x + rx * 0.14, y - ry * 0.1, rx * 0.4, ry * 0.46, 0.07), () => {
    c.fillStyle = "#0d0b09";
    c.fillRect(x - rx, y - ry, rx * 2, ry * 2);
    for (let row = y - ry; row < y + ry; row += 15) {
      // Some of the laths have snapped.
      const [from, to] = [Math.random() < 0.25 ? rand(0.1, 0.5) : -1, Math.random() < 0.2 ? rand(-0.1, 0.3) : 1];
      c.fillStyle = shade("#463826", rand(0.5, 0.9));
      c.fillRect(x + from * rx, row + rand(-1, 1), Math.max(0, to - from) * rx, 11);
      c.fillStyle = "rgba(0,0,0,0.5)";
      c.fillRect(x - rx, row + 9, rx * 2, 3);
    }
  });
}

/**
 * Covers 3 m along the wall and its whole height. It comes around again every 3 m, so there's nothing in it that would be noticed
 * twice: only the pattern, and how the years have darkened it. What's gone wrong with a wall is put on it once, in `flaws.ts`.
 */
export function drawWall(style: WallStyle, base: string): Draw {
  const isPaper = style === "stripes" || style === "damask" || style === "floral";
  return (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    if (style === "stripes") {
      const count = 12;
      const step = w / count;
      const rise = h / 6;
      const vine = climber(base, STAMP);
      for (let i = 0; i < count; i++) {
        c.fillStyle = shade(base, i % 2 ? 0.86 : 1.02);
        c.fillRect(i * step, 0, step + 1, h);
        c.fillStyle = shade(base, 0.72);
        c.fillRect(i * step, 0, 1.5, h);
        if (i % 2 === 0) for (let y = 0; y < h; y += rise) c.drawImage(vine, i * step + step * 0.2, y, step * 0.6, rise);
      }
    }
    if (style === "damask") {
      const size = w / 5;
      const motif = damask(base);
      const open = damask(base, true);
      // One of them, at about the height of a face.
      for (let row = -1; row < 5; row++) for (let col = -1; col <= 5; col++) c.drawImage(row === 1 && col === 3 ? open : motif, (col + (row % 2 ? 0.5 : 0)) * size, row * size * 1.12 - size * 0.2, size, size * 1.5);
    }
    if (style === "floral") {
      const size = w / 6;
      const motif = roses(base);
      for (let i = 0; i < 6; i++) for (let y = -2; y < h / size / 2 + 1; y++) c.drawImage(motif, i * size + size * 0.12, (y + (i % 2 ? 0.5 : 0)) * size * 2, size * 0.76, size * 2);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = shade(base, 0.93);
        c.fillRect((i * w) / 6, 0, 1.5, h);
      }
    }
    if (style === "paint") {
      // Two coats, the darker and glossier of them where hands and chairs would be.
      for (let i = 0; i < 260; i++) {
        c.fillStyle = `rgba(${pick(["0,0,0", "255,250,230"])},${rand(0.006, 0.02)})`;
        c.fillRect(rand(0, w), rand(-80, h), rand(1, 5), rand(60, 320));
      }
      const line = h * 0.56;
      c.fillStyle = shade(base, 0.82);
      c.fillRect(0, line, w, h - line);
      c.fillStyle = shade(base, 0.58);
      c.fillRect(0, line - 8, w, 7);
    }
    if (style === "plaster") for (let i = 0; i < 140; i++) blotch(c, w, rand(0, w), rand(0, h), rand(20, 90), rand(16, 60), pick(["0,0,0", "210,200,180"]), rand(0.015, 0.05));
    if (style === "tile") {
      const top = h * 0.46;
      const size = w / 20;
      c.fillStyle = "#46453d";
      c.fillRect(0, top, w, h);
      for (let y = top; y < h; y += size) {
        for (let x = 0; x < w; x += size) {
          const tone = shade("#959d93", rand(0.93, 1.03));
          const g = c.createLinearGradient(x, y, x + size, y + size);
          g.addColorStop(0, shade(tone, 1.06));
          g.addColorStop(1, shade(tone, 0.94));
          c.fillStyle = g;
          c.fillRect(x + 1.5, y + 1.5, size - 3, size - 3);
          c.fillStyle = "rgba(255,255,245,0.14)";
          c.fillRect(x + 2, y + 2, size - 4, 1.4);
          if (Math.random() < 0.03) crack(c, x + rand(4, size - 4), y + rand(4, size - 4), rand(0, 6), rand(10, 34), 0.6, "rgba(50,40,28,0.4)");
        }
      }
      // A dark course along the top.
      for (const [y, tone, tall] of [[top - 26, "#37423c", 24], [top - 30, "#5d675f", 4], [top - 2, "#5d675f", 4]] as const) {
        c.fillStyle = tone;
        c.fillRect(0, y, w, tall);
      }
      for (let x = 0; x < w; x += size) {
        c.fillStyle = "rgba(0,0,0,0.3)";
        c.fillRect(x, top - 26, 2, 24);
      }
    }
    if (isPaper) {
      frieze(c, w, h, base);
      for (let x = w / 6; x <= w; x += w / 6) {
        c.fillStyle = "rgba(20,16,12,0.16)";
        c.fillRect(x - 1, 0, 1.5, h);
      }
    }

    // Darker toward the ceiling and the floor, unevenly, and a little where hands would be.
    for (const [from, to, strength] of [[0, 0.34, 0.34], [1, 0.72, 0.36]]) {
      const g = c.createLinearGradient(0, from * h, 0, to * h);
      g.addColorStop(0, `rgba(20,16,10,${strength})`);
      g.addColorStop(1, "rgba(20,16,10,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 7; i++) blotch(c, w, rand(0, w), pick([rand(-0.04, 0.1), rand(0.9, 1.04)]) * h, rand(140, 320), rand(60, 190), "20,17,10", rand(0.1, 0.22));
    for (let i = 0; i < 5; i++) blotch(c, w, rand(0, w), rand(0.2, 0.8) * h, rand(160, 340), rand(120, 280), "22,18,12", rand(0.03, 0.07));
    for (let i = 0; i < 7; i++) blotch(c, w, rand(0, w), rand(0.5, 0.6) * h, rand(30, 90), rand(8, 22), "20,14,8", rand(0.03, 0.07));
    // Water's come down it here and there, a long time ago.
    for (let i = 0; i < 7; i++) {
      const [x, width, length] = [rand(0, w), rand(4, 16), rand(0.06, 0.3) * h];
      const g = c.createLinearGradient(0, 0, 0, length);
      g.addColorStop(0, `rgba(34,24,12,${rand(0.08, 0.2)})`);
      g.addColorStop(1, "rgba(34,24,12,0)");
      c.fillStyle = g;
      c.fillRect(x, 0, width, length);
    }
    speckle(c, w, h, 3000, 0.06);
  };
}

/** Plaster, put on in sweeps. It's gone dark in places, and there's nothing else to see. 3 m square. */
export function drawCeiling(base: string): Draw {
  return (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) {
      const [x, y, r, from] = [rand(0, w), rand(0, h), rand(30, 110), rand(0, 6.3)];
      c.strokeStyle = `rgba(${pick(["0,0,0", "255,250,235"])},${rand(0.01, 0.03)})`;
      c.lineWidth = rand(1, 4);
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        if (x + dx < -r || x + dx > w + r || y + dy < -r || y + dy > h + r) continue;
        c.beginPath();
        c.arc(x + dx, y + dy, r, from, from + rand(0.7, 1.8));
        c.stroke();
      }
    }
    for (let i = 0; i < 8; i++) {
      const [x, y, r, strength] = [rand(0, w), rand(0, h), rand(120, 300), rand(0.06, 0.14)];
      for (const dy of [-h, 0, h]) blotch(c, w, x, y + dy, r, r, "20,16,10", strength);
    }
    for (let i = 0; i < 3; i++) crack(c, rand(0.1, 0.9) * w, rand(0.1, 0.9) * h, rand(0, 6), rand(140, 360), 0.7, "rgba(14,11,8,0.28)");
    speckle(c, w, h, 3500, 0.07);
  };
}

/** Curtains: woven, faded where the sun got at them, and eaten. Their hem's along the top of it. */
export function drawBrocade(c: Ctx, w: number, h: number) {
  const base = "#6b5549";
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  const motif = damask(base);
  const size = w / 6;
  for (let row = -1; row < 6; row++) for (let col = -1; col <= 6; col++) c.drawImage(motif, (col + (row % 2 ? 0.5 : 0)) * size, row * size * 1.12, size, size * 1.5);
  for (let i = 0; i < w; i += 2) {
    c.fillStyle = `rgba(0,0,0,${rand(0.02, 0.12)})`;
    c.fillRect(i, 0, 1, h);
  }
  // Faded along each fold.
  for (let i = 0; i < 9; i++) {
    const x = ((i + 0.5) / 9) * w;
    const g = c.createLinearGradient(x - w / 18, 0, x + w / 18, 0);
    g.addColorStop(0, "rgba(20,14,10,0.3)");
    g.addColorStop(0.5, "rgba(206,186,150,0.14)");
    g.addColorStop(1, "rgba(20,14,10,0.3)");
    c.fillStyle = g;
    c.fillRect(x - w / 18, 0, w / 9, h);
  }
  for (let i = 0; i < 10; i++) blotch(c, w, rand(0, w), rand(0, h), rand(20, 110), rand(20, 110), "16,12,8", rand(0.1, 0.35));
  blotch(c, w, w / 2, 0, w, h * 0.3, "16,14,10", 0.6);
  for (const [y, tone, thick] of [[14, 0.5, 26], [18, 1.2, 4], [34, 1.2, 4]]) {
    c.fillStyle = shade(base, tone);
    c.fillRect(0, y, w, thick);
  }
  for (let i = 0; i < 7; i++) {
    c.fillStyle = "rgba(8,6,5,0.9)";
    c.beginPath();
    c.ellipse(rand(0, w), rand(0, h), rand(1, 4), rand(1.5, 6), rand(-0.4, 0.4), 0, 7);
    c.fill();
  }
}
