import { DynamicTexture, Scene, Texture, type StandardMaterial } from "./babylon";

type Ctx = CanvasRenderingContext2D;
type Draw = (c: Ctx, w: number, h: number) => void;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

/** Multiplies a "#rrggbb" colour's brightness. */
export function shade(hex: string, by: number) {
  const part = (i: number) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * by)));
  return `#${[1, 3, 5].map((i) => part(i).toString(16).padStart(2, "0")).join("")}`;
}

export function drawTexture(scene: Scene, name: string, width: number, height: number, draw: Draw, alpha = false) {
  const texture = new DynamicTexture(name, { width, height }, scene, true);
  draw(texture.getContext() as Ctx, width, height);
  texture.update();
  texture.hasAlpha = alpha;
  texture.wrapU = texture.wrapV = alpha ? Texture.CLAMP_ADDRESSMODE : Texture.WRAP_ADDRESSMODE;
  texture.anisotropicFilteringLevel = 8;
  return texture;
}

const BUMP_SIZE = 512;
const SMALL_BUMP = 256;

/** Gives a material's surface the relief its picture suggests: dark is low. */
export function emboss(material: StandardMaterial, strength: number, n = BUMP_SIZE) {
  const flat = material.diffuseTexture as DynamicTexture;
  const source = flat.getContext().canvas as HTMLCanvasElement;
  const scratch = new OffscreenCanvas(n, n).getContext("2d", { willReadFrequently: true })!;
  scratch.drawImage(source, 0, 0, n, n);
  const pixels = scratch.getImageData(0, 0, n, n);
  const heights = new Float32Array(n * n);
  for (let i = 0; i < heights.length; i++) heights[i] = (pixels.data[i * 4] * 0.3 + pixels.data[i * 4 + 1] * 0.6 + pixels.data[i * 4 + 2] * 0.1) / 255;
  for (let y = 0; y < n; y++) {
    const [row, above, below] = [y * n, ((y + n - 1) % n) * n, ((y + 1) % n) * n];
    for (let x = 0; x < n; x++) {
      const dx = (heights[row + ((x + 1) % n)] - heights[row + ((x + n - 1) % n)]) * strength;
      const dy = (heights[below + x] - heights[above + x]) * strength;
      const size = Math.sqrt(dx * dx + dy * dy + 1);
      const i = (row + x) * 4;
      pixels.data[i] = 127.5 - (dx / size) * 127.5;
      pixels.data[i + 1] = 127.5 + (dy / size) * 127.5;
      pixels.data[i + 2] = 127.5 + 127.5 / size;
      pixels.data[i + 3] = 255;
    }
  }
  const bump = new DynamicTexture(`${material.name}-bump`, { width: n, height: n }, material.getScene(), true);
  (bump.getContext() as Ctx).putImageData(pixels, 0, 0);
  bump.update();
  bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE;
  bump.uScale = flat.uScale;
  bump.vScale = flat.vScale;
  bump.anisotropicFilteringLevel = 8;
  material.bumpTexture = bump;
}

/** The same for what's only seen small, or has little to it. */
export const embossLightly = (material: StandardMaterial, strength: number) => emboss(material, strength, SMALL_BUMP);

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
function blotch(c: Ctx, w: number, x: number, y: number, rx: number, ry: number, rgb: string, strength: number) {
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

function speckle(c: Ctx, w: number, h: number, count: number, strength: number, size = 2) {
  for (let i = 0; i < count; i++) {
    c.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${rand(0, strength)})` : `rgba(255,255,255,${rand(0, strength * 0.7)})`;
    c.fillRect(rand(0, w), rand(0, h), rand(1, size), rand(1, size));
  }
}

function crack(c: Ctx, x: number, y: number, angle: number, length: number, width: number, color: string) {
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

/** One motif of an old woven paper: an urn of leaves inside a frame of stems, around the origin. */
function damask(c: Ctx, w: number, h: number, dark: string, light: string) {
  const leaf = (x: number, y: number, angle: number, length: number, width: number, color: string) => {
    c.save();
    c.translate(x * w, y * h);
    c.rotate(angle);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(width * w, -length * h * 0.45, 0, -length * h);
    c.quadraticCurveTo(-width * w, -length * h * 0.45, 0, 0);
    c.fill();
    c.restore();
  };
  c.strokeStyle = dark;
  c.lineWidth = Math.max(1.5, w * 0.022);
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, h * 0.62);
    c.bezierCurveTo(side * w * 0.52, h * 0.4, side * w * 0.5, -h * 0.34, 0, -h * 0.62);
    c.stroke();
    for (const [y, x] of [[0.34, 0.31], [0, 0.39], [-0.34, 0.31]]) {
      leaf(side * x, y, side * 0.7, 0.17, 0.07, dark);
      leaf(side * x, y, side * 2.3, 0.13, 0.055, dark);
    }
    leaf(0, 0.2, side * 1.15, 0.32, 0.1, dark);
    leaf(0, 0.12, side * 0.62, 0.36, 0.09, dark);
    leaf(0, 0.26, side * 1.95, 0.2, 0.08, dark);
  }
  leaf(0, 0.14, 0, 0.5, 0.13, dark);
  leaf(0, 0.06, 0, 0.3, 0.06, light);
  leaf(0, 0.3, Math.PI, 0.18, 0.08, dark);
}

export type WallStyle = "stripes" | "damask" | "floral" | "paint" | "plaster" | "tile";

/** Covers 3 m along the wall and its whole height, so damp can rise from the floor and run down from the ceiling. */
export function drawWall(style: WallStyle, base: string): Draw {
  return (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    if (style === "stripes") {
      const step = w / 24;
      for (let i = 0; i < 24; i++) {
        c.fillStyle = shade(base, i % 2 ? 0.8 : 1.04);
        c.fillRect(i * step, 0, step, h);
        c.fillStyle = shade(base, 0.62);
        c.fillRect(i * step, 0, 2, h);
      }
    }
    if (style === "damask" || style === "floral") {
      const [cols, rows] = style === "damask" ? [9, 6] : [12, 12];
      const size = w / cols;
      for (let row = -1; row <= rows; row++) {
        for (let col = -1; col <= cols; col++) {
          c.save();
          c.translate((col + 0.5 + (row % 2 ? 0.5 : 0)) * size, (row + 0.5) * (h / rows));
          if (style === "damask") {
            damask(c, size, h / rows, shade(base, 0.8), shade(base, 1.08));
          } else {
            const petal = pick([shade(base, 0.72), "#7a5a56", "#66604c"]);
            for (let i = 0; i < 5; i++) {
              c.rotate((Math.PI * 2) / 5);
              c.fillStyle = petal;
              c.globalAlpha = 0.6;
              c.beginPath();
              c.ellipse(0, size * 0.1, size * 0.06, size * 0.1, 0, 0, 7);
              c.fill();
            }
            c.globalAlpha = 0.5;
            c.strokeStyle = "#4d5442";
            c.lineWidth = 2;
            c.beginPath();
            c.moveTo(0, 0);
            c.quadraticCurveTo(size * 0.2, size * 0.2, size * 0.1, size * 0.45);
            c.stroke();
          }
          c.restore();
        }
      }
    }
    if (style === "tile") {
      const top = h * 0.46;
      const size = w / 20;
      c.fillStyle = "#4b4a42";
      c.fillRect(0, top, w, h);
      for (let y = top; y < h; y += size) {
        for (let x = 0; x < w; x += size) {
          c.fillStyle = Math.random() < 0.03 ? "#3f3d36" : shade("#98a096", rand(0.84, 1.04));
          c.fillRect(x + 1.5, y + 1.5, size - 3, size - 3);
        }
      }
      c.fillStyle = "#3d4c48";
      c.fillRect(0, top - 14, w, 14);
    }
    if (style === "plaster" || style === "paint" || style === "tile") {
      for (let i = 0; i < 4; i++) crack(c, rand(0, w), rand(0, h * 0.4), rand(0.6, 2.5), rand(120, 380), 1.8, "rgba(25,22,18,0.6)");
    }

    // Seams and lifted strips of paper.
    if (style === "stripes" || style === "damask" || style === "floral") {
      for (let x = w / 6; x <= w; x += w / 6) {
        c.fillStyle = "rgba(20,16,12,0.25)";
        c.fillRect(x - 1, 0, 2, h);
      }
      for (let i = 0; i < 3; i++) {
        const x = (Math.floor(rand(0, 6)) * w) / 6;
        const y = pick([0, rand(h * 0.1, h * 0.5)]);
        const length = rand(60, 260);
        const width = rand(14, 46);
        c.fillStyle = "#5d574c";
        c.beginPath();
        c.moveTo(x, y);
        for (let t = 0; t <= 1; t += 0.12) c.lineTo(x + width * (1 - t) + rand(-6, 6), y + t * length);
        c.lineTo(x, y + length);
        c.fill();
        c.strokeStyle = "rgba(230,220,200,0.3)";
        c.stroke();
      }
    }

    for (let i = 0; i < 14; i++) blotch(c, w, rand(0, w), rand(0, h), rand(60, 240), rand(60, 240), "22,18,12", rand(0.04, 0.16));
    // Runs from the ceiling.
    for (let i = 0; i < 16; i++) {
      const x = rand(0, w);
      const length = rand(0.08, 0.5) * h;
      const g = c.createLinearGradient(0, 0, 0, length);
      g.addColorStop(0, `rgba(34,24,12,${rand(0.15, 0.45)})`);
      g.addColorStop(1, "rgba(34,24,12,0)");
      c.fillStyle = g;
      c.fillRect(x, 0, rand(3, 26), length);
    }
    // Damp at the bottom, grime at the top.
    for (let i = 0; i < 12; i++) blotch(c, w, rand(0, w), h, rand(80, 200), rand(40, 190), "16,18,12", rand(0.2, 0.5));
    for (let i = 0; i < 8; i++) blotch(c, w, rand(0, w), 0, rand(80, 260), rand(20, 100), "18,14,8", rand(0.2, 0.5));
    speckle(c, w, h, 5000, 0.12);
  };
}

/** 2 m square. */
export function drawPlanks(base: string): Draw {
  return (c, w, h) => {
    const rows = 16;
    const size = h / rows;
    for (let row = 0; row < rows; row++) {
      let x = -rand(0, w * 0.5);
      const start = x;
      while (x < start + w) {
        const length = Math.min(rand(0.35, 0.6) * w, start + w - x);
        const tone = shade(base, rand(0.74, 1.12));
        for (const dx of [0, w]) {
          c.fillStyle = tone;
          c.fillRect(x + dx, row * size, length, size);
          c.fillStyle = "rgba(0,0,0,0.65)";
          c.fillRect(x + dx, row * size, 2, size);
          for (const end of [8, length - 8]) {
            for (const side of [0.25, 0.75]) c.fillRect(x + dx + end, (row + side) * size, 3, 3);
          }
        }
        x += length;
      }
      for (let i = 0; i < 22; i++) {
        c.fillStyle = `rgba(${pick(["0,0,0", "255,220,170"])},${rand(0.02, 0.12)})`;
        c.fillRect(rand(-100, w), (row + rand(0.05, 0.9)) * size, rand(80, 420), rand(1, 2));
      }
      c.fillStyle = "rgba(0,0,0,0.7)";
      c.fillRect(0, row * size, w, 2);
    }
    for (let i = 0; i < 9; i++) blotch(c, w, rand(0, w), rand(0, h), rand(50, 200), rand(50, 200), "10,7,4", rand(0.1, 0.35));
    speckle(c, w, h, 3000, 0.16);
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
        c.fillStyle = Math.random() < 0.02 ? "#2b2822" : shade((x + y) % 2 ? a : b, rand(0.85, 1.08));
        c.fillRect(x * size + 1.5, y * size + 1.5, size - 3, size - 3);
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
      // Flaked paint.
      for (let i = 0; i < 10; i++) {
        c.fillStyle = `rgba(60,48,36,${rand(0.2, 0.7)})`;
        c.beginPath();
        c.ellipse(rand(0, w), (row + rand(0.2, 1)) * size, rand(3, 40), rand(1, 6), 0, 0, 7);
        c.fill();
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
      c.fillStyle = shade("#3c3d42", rand(0.6, 1.1));
      c.fillRect((i + (row % 2 ? 0.5 : 0)) * (w / 12) + 1, (row * h) / rows + 2, w / 12 - 2, h / rows - 2);
    }
  }
  speckle(c, w, h, 4000, 0.25);
}

export function drawBricks(c: Ctx, w: number, h: number) {
  c.fillStyle = "#3a342e";
  c.fillRect(0, 0, w, h);
  const rows = 14;
  for (let row = 0; row < rows; row++) {
    for (let i = -1; i < 5; i++) {
      c.fillStyle = shade("#6b4236", rand(0.55, 1.1));
      c.fillRect((i + (row % 2 ? 0.5 : 0)) * (w / 5) + 3, (row * h) / rows + 3, w / 5 - 6, h / rows - 6);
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
export const ART_GRID = { columns: 8, rows: 4 };
export const ART = {
  portraits: [0, 1, 2, 3, 4, 5],
  landscapes: [6, 7],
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
  empties: [22, 23, 24, 25, 26, 27],
};

/** Those who sat for the portraits. One's was spoiled by damp. */
const SITTERS = [
  { kind: "man", skin: "#8d7a62", hair: "#1d1712", clothes: "#14120f" },
  { kind: "woman", skin: "#97866f", hair: "#241a12", clothes: "#1b1620" },
  { kind: "old", skin: "#8a7a68", hair: "#6a665c", clothes: "#17130f" },
  { kind: "widow", skin: "#8f8474", hair: "#141210", clothes: "#0d0c0c" },
  { kind: "spoiled", skin: "#8d7a62", hair: "#2a2118", clothes: "#1a140f" },
  { kind: "child", skin: "#9a8a74", hair: "#3a2a1a", clothes: "#2a2320" },
] as const;

/** One of them, lit from the left. */
function sitter(c: Ctx, size: number, n: number) {
  const { kind, skin, hair, clothes } = SITTERS[n];
  const at = (x: number, y: number, rx: number, ry: number, rgb: string, strength: number) => blotch(c, size * 4, x * size, y * size, rx * size, ry * size, rgb, strength);
  const shape = (points: [number, number][], color: string) => {
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([x, y], i) => {
      if (i === 0) return c.moveTo(x * size, y * size);
      const [px, py] = points[i - 1];
      c.quadraticCurveTo(px * size, py * size, ((px + x) / 2) * size, ((py + y) / 2) * size);
    });
    c.closePath();
    c.fill();
  };
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x * size, y * size, rx * size, ry * size, 0, 0, 7);
    c.fill();
  };
  const isChild = kind === "child";
  const isMan = kind === "man" || kind === "old" || kind === "spoiled";
  const scale = isChild ? 0.86 : 1;
  const [x0, y0] = [0.5 + rand(-0.012, 0.012), isChild ? 0.53 : 0.45];
  /** Around the middle of the face. */
  const X = (x: number) => x0 + x * scale;
  const Y = (y: number) => y0 + y * scale;

  const wide = kind === "woman" || isChild ? 0.3 : 0.37;
  shape([[X(-0.08), Y(0.2)], [X(-0.2), Y(0.28)], [X(-wide), Y(0.36)], [X(-wide - 0.06), 1.1], [X(wide + 0.06), 1.1], [X(wide + 0.02), Y(0.4)], [X(0.22), Y(0.29)], [X(0.08), Y(0.2)], [X(-0.08), Y(0.2)]], clothes);
  at(X(-0.2), Y(0.46), 0.14, 0.2, "150,130,100", 0.16);
  at(X(0.25), Y(0.5), 0.2, 0.3, "0,0,0", 0.5);
  if (kind === "woman" || kind === "widow") oval(X(0), Y(0.04), 0.168 * scale, 0.2 * scale, hair);
  oval(X(0), Y(0.18), 0.062 * scale, 0.12 * scale, shade(skin, 0.5));

  // Head, then its planes.
  shape([[X(0), Y(-0.21)], [X(-0.11), Y(-0.19)], [X(-0.135), Y(-0.06)], [X(-0.125), Y(0.06)], [X(-0.085), Y(0.155)], [X(0), Y(0.205)], [X(0.085), Y(0.155)], [X(0.125), Y(0.06)], [X(0.135), Y(-0.06)], [X(0.11), Y(-0.19)], [X(0), Y(-0.21)]], skin);
  at(X(0.1), Y(0.02), 0.11, 0.24, "14,9,6", 0.75);
  at(X(-0.055), Y(-0.1), 0.06, 0.06, "236,216,178", 0.3);
  at(X(-0.07), Y(0.06), 0.045, 0.05, "226,196,156", 0.24);
  at(X(0), Y(0.2), 0.11, 0.05, "12,8,5", 0.6);
  for (const side of [-1, 1]) {
    // Sunk, with hardly an eye in it.
    at(X(side * 0.052), Y(-0.012), 0.048, 0.04, "12,8,6", 0.85);
    at(X(side * 0.052), Y(-0.008), 0.034, 0.026, "8,5,4", 0.6);
    oval(X(side * 0.052), Y(-0.006), 0.021 * scale, 0.0105 * scale, shade(skin, side < 0 ? 0.62 : 0.36));
    oval(X(side * 0.051), Y(-0.006), 0.0105 * scale, 0.0105 * scale, "#070504");
    at(X(side * 0.055), Y(-0.048), 0.045, 0.014, "16,11,7", 0.7);
    at(X(side * 0.075), Y(0.085), 0.03, 0.06, "16,10,7", isChild ? 0.15 : 0.4);
  }
  oval(X(-0.0485), Y(-0.0095), 0.0024, 0.0024, "#8d8676");
  at(X(0.018), Y(0.035), 0.02, 0.065, "14,9,6", 0.5);
  at(X(-0.008), Y(0.03), 0.009, 0.05, "230,206,166", 0.3);
  at(X(0.004), Y(0.074), 0.032, 0.014, "14,8,6", 0.6);
  c.strokeStyle = "rgba(34,16,12,0.85)";
  c.lineWidth = 0.008 * size * scale;
  c.beginPath();
  c.moveTo(X(-0.047) * size, Y(0.122) * size);
  c.quadraticCurveTo(X(0) * size, Y(0.112) * size, X(0.047) * size, Y(isChild ? 0.114 : 0.128) * size);
  c.stroke();
  at(X(0), Y(0.136), 0.034, 0.013, "20,10,8", 0.5);

  const lock = (x1: number, y1: number, x2: number, y2: number) => {
    c.strokeStyle = shade(hair, rand(0.55, 1.5));
    c.lineWidth = rand(0.8, 2.2);
    c.beginPath();
    c.moveTo(X(x1) * size, Y(y1) * size);
    c.quadraticCurveTo(X((x1 + x2) / 2 + 0.02 * Math.sign(x2)) * size, Y(Math.min(y1, y2) - 0.01) * size, X(x2) * size, Y(y2) * size);
    c.stroke();
  };
  const top = kind === "old" ? -0.17 : -0.2;
  for (let i = 0; i < 90; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const t = Math.random();
    // Gone thin on top.
    if (kind === "old" && t < 0.45) continue;
    lock(side * rand(0, 0.05), top + rand(-0.03, 0.02), side * (0.09 + 0.055 * t), top + 0.04 + 0.2 * t);
  }
  if (kind === "woman") oval(X(0.01), Y(-0.235), 0.075, 0.05, hair);
  if (isMan) {
    // A beard, from the jaw down, and a moustache. The mouth's left clear.
    for (let i = 0; i < 150; i++) {
      const x = rand(-0.11, 0.11);
      const jaw = 0.175 - 5 * x * x;
      lock(x, jaw - 0.02, x * 0.72, jaw + rand(0.03, kind === "old" ? 0.13 : 0.08));
    }
    for (let i = 0; i < 24; i++) lock(rand(-0.01, 0.01), 0.1, (i % 2 ? 1 : -1) * rand(0.03, 0.06), rand(0.108, 0.13));
    shape([[X(-0.06), Y(0.22)], [X(-0.11), Y(0.27)], [X(-0.02), Y(0.36)], [X(0), Y(0.28)], [X(0.02), Y(0.36)], [X(0.11), Y(0.27)], [X(0.06), Y(0.22)], [X(-0.06), Y(0.22)]], "#7a7464");
    at(X(0.06), Y(0.28), 0.08, 0.08, "0,0,0", 0.6);
  } else if (kind === "widow") {
    // A veil, put back. There's no hair to see, and not much face.
    for (const side of [-1, 1]) {
      shape([[X(0), Y(-0.28)], [X(side * 0.2), Y(-0.22)], [X(side * 0.23), Y(0.1)], [X(side * 0.3), Y(0.4)], [X(side * 0.12), Y(0.3)], [X(side * 0.135), Y(0)], [X(side * 0.1), Y(-0.17)], [X(0), Y(-0.2)], [X(0), Y(-0.28)]], "#0b0a0a");
      at(X(side * 0.052), Y(-0.005), 0.05, 0.044, "3,2,2", 0.95);
    }
  } else {
    for (let i = 0; i < 9; i++) oval(X(-0.08 + i * 0.02), Y(0.235 + 0.018 * Math.sin((i / 8) * Math.PI)), 0.013, 0.017, shade("#7d7665", rand(0.7, 1.1)));
  }
  // The damp took the face.
  if (kind === "spoiled") for (let i = 0; i < 16; i++) at(rand(0.4, 0.6), rand(0.3, 0.6), rand(0.04, 0.16), rand(0.06, 0.2), "58,48,38", 0.55);
}

export function drawArt(c: Ctx, w: number, h: number) {
  const size = w / ART_GRID.columns;
  const cell = (index: number, draw: () => void) => {
    c.save();
    c.translate((index % ART_GRID.columns) * size, Math.floor(index / ART_GRID.columns) * (h / ART_GRID.rows));
    c.beginPath();
    c.rect(0, 0, size, size);
    c.clip();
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
  const age = () => {
    for (let i = 0; i < 6; i++) blotch(c, size * 4, rand(0, size), rand(0, size), rand(20, 90), rand(20, 90), "30,20,8", rand(0.1, 0.35));
    speckle(c, size, size, 500, 0.2);
  };

  ART.portraits.forEach((index, n) => {
    const ground = pick(["#241d15", "#1d211a", "#2a1c18"]);
    const back = () => {
      fill(ground);
      blotch(c, size * 4, size * 0.36, size * 0.36, size * 0.55, size * 0.55, "112,92,62", 0.4);
      for (let i = 0; i < 120; i++) blotch(c, size * 4, rand(0, size), rand(0, size), rand(6, 34), rand(3, 14), pick(["0,0,0", "120,100,70"]), rand(0.02, 0.08));
    };
    // Varnish gone brown, and cracked all over.
    const varnish = () => {
      blotch(c, size * 4, size / 2, size / 2, size * 0.75, size * 0.75, "60,40,12", 0.14);
      for (let i = 0; i < 26; i++) crack(c, rand(0, size), rand(0, size), rand(0, 6.3), rand(14, 60), 0.5, `rgba(${pick(["10,8,5", "150,130,95"])},${rand(0.12, 0.3)})`);
      age();
    };
    cell(ART.empties[n], () => {
      back();
      varnish();
    });
    cell(index, () => {
      back();
      sitter(c, size, n);
      varnish();
    });
  });
  ART.landscapes.forEach((index) =>
    cell(index, () => {
      const sky = c.createLinearGradient(0, 0, 0, size);
      sky.addColorStop(0, "#3c4044");
      sky.addColorStop(0.6, "#7d7560");
      c.fillStyle = sky;
      c.fillRect(0, 0, size, size);
      c.fillStyle = "#2a2c22";
      c.fillRect(0, size * 0.62, size, size);
      for (let i = 0; i < 8; i++) oval(rand(0, 1), 0.62, rand(0.05, 0.16), rand(0.05, 0.2), "#1d2119");
      c.fillStyle = "#14120f";
      c.fillRect(size * 0.4, size * 0.48, size * 0.2, size * 0.15);
      line([[0.37, 0.49], [0.5, 0.36], [0.63, 0.49]], "#14120f", 12);
      oval(0.5, 0.55, 0.012, 0.018, "#b08d4c");
      age();
    }),
  );
  ART.drawings.forEach((index, n) =>
    cell(index, () => {
      fill("#b5ab94");
      const person = (x: number, top: number, color: string, width = 4) => {
        oval(x, top, 0.045, 0.05, color);
        line([[x, top], [x, 0.72]], color, width);
        line([[x - 0.1, top + 0.28], [x, top + 0.12], [x + 0.1, top + 0.28]], color, width);
        line([[x - 0.07, 0.9], [x, 0.72], [x + 0.07, 0.9]], color, width);
      };
      line([[0, 0.91], [1, 0.9]], "#4c6b3c", 6);
      if (n === 0) {
        line([[0.2, 0.9], [0.2, 0.5], [0.5, 0.25], [0.8, 0.5], [0.8, 0.9]], "#7a3128", 5);
        for (const x of [0.3, 0.6]) c.strokeRect(x * size, 0.58 * size, 0.12 * size, 0.12 * size);
        oval(0.66, 0.64, 0.03, 0.045, "#111111");
      }
      if (n === 1) [0.2, 0.42, 0.62].forEach((x, i) => person(x, 0.5 + i * 0.06, ["#34507a", "#7a3128", "#57703c"][i]));
      if (n === 2) {
        person(0.3, 0.62, "#34507a");
        for (let i = 0; i < 5; i++) person(0.68 + rand(-0.015, 0.015), 0.16, "#141210", 7);
      }
      if (n === 3) {
        for (let i = 0; i < 160; i++) line([[rand(0.1, 0.9), rand(0.1, 0.85)], [rand(0.1, 0.9), rand(0.1, 0.85)]], "#151310", 2);
        for (const x of [0.4, 0.58]) oval(x, 0.42, 0.045, 0.045, "#b5ab94");
      }
      age();
    }),
  );
  ART.papers.forEach((index) =>
    cell(index, () => {
      fill("#a89f88");
      c.fillStyle = "#1e1b17";
      c.fillRect(size * 0.08, size * 0.06, size * 0.84, size * 0.08);
      c.fillStyle = "#3b372f";
      c.fillRect(size * 0.56, size * 0.22, size * 0.36, size * 0.3);
      c.fillStyle = "#4f4a40";
      for (const x of [0.08, 0.32, 0.56]) {
        for (let y = x > 0.5 ? 0.56 : 0.22; y < 0.94; y += 0.035) c.fillRect(x * size, y * size, rand(0.16, 0.2) * size, 3);
      }
      age();
    }),
  );
  cell(ART.map, () => {
    fill("#9a8f70");
    for (let i = 0; i < 9; i++) line(Array.from({ length: 9 }, (_, j): [number, number] => [j / 8, i / 9 + rand(-0.06, 0.06)]), "#6d6246", 2);
    line([[0.1, 1], [0.3, 0.6], [0.6, 0.5], [0.7, 0]], "#4c5d66", 9);
    for (let i = 0; i < 9; i++) oval(rand(0.1, 0.9), rand(0.1, 0.9), 0.014, 0.014, "#7a2a20");
    age();
  });
  cell(ART.clock, () => {
    fill("#2c2018");
    oval(0.5, 0.5, 0.47, 0.47, "#a69b80");
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      line([[0.5 + Math.sin(a) * 0.36, 0.5 - Math.cos(a) * 0.36], [0.5 + Math.sin(a) * 0.43, 0.5 - Math.cos(a) * 0.43]], "#191510", i % 3 ? 4 : 9);
    }
    const hour = rand(0, Math.PI * 2);
    const minute = (hour * 12) % (Math.PI * 2);
    line([[0.5, 0.5], [0.5 + Math.sin(hour) * 0.22, 0.5 - Math.cos(hour) * 0.22]], "#0e0c0a", 9);
    line([[0.5, 0.5], [0.5 + Math.sin(minute) * 0.34, 0.5 - Math.cos(minute) * 0.34]], "#0e0c0a", 5);
    age();
  });
  for (const index of [ART.mirror, ART.crackedMirror]) {
    cell(index, () => {
      const g = c.createLinearGradient(0, 0, size, size);
      g.addColorStop(0, "#39413f");
      g.addColorStop(0.5, "#1e2423");
      g.addColorStop(1, "#2d3432");
      c.fillStyle = g;
      c.fillRect(0, 0, size, size);
      for (let i = 0; i < 26; i++) {
        const a = rand(0, 6.3);
        blotch(c, size * 4, size * (0.5 + Math.cos(a) * 0.5), size * (0.5 + Math.sin(a) * 0.5), rand(10, 60), rand(10, 60), pick(["8,6,4", "90,88,76"]), rand(0.2, 0.6));
      }
      if (index === ART.crackedMirror) {
        for (let i = 0; i < 13; i++) crack(c, size * 0.6, size * 0.4, (i / 13) * 6.3, rand(90, 220), 1.6, "rgba(190,200,196,0.75)");
      }
      speckle(c, size, size, 600, 0.2);
    });
  }
  cell(ART.calendar, () => {
    fill("#a8a08c");
    c.fillStyle = "#5a2a24";
    c.fillRect(0, 0, size, size * 0.2);
    for (let i = 0; i < 35; i++) {
      const x = 0.06 + (i % 7) * 0.13;
      const y = 0.28 + Math.floor(i / 7) * 0.14;
      c.strokeStyle = "#5c5546";
      c.lineWidth = 1;
      c.strokeRect(x * size, y * size, 0.12 * size, 0.12 * size);
      if (i < 24) line([[x, y], [x + 0.12, y + 0.12]], "#6d211a", 3);
    }
    age();
  });
  cell(ART.dial, () => {
    fill("#14100c");
    oval(0.5, 0.5, 0.45, 0.4, "#6b5c3c");
    for (let i = 0; i < 20; i++) line([[0.12 + i * 0.04, 0.45], [0.12 + i * 0.04, i % 5 ? 0.52 : 0.58]], "#15110c", 3);
    line([[0.62, 0.2], [0.62, 0.8]], "#8a2a1c", 4);
  });
  cell(ART.typed, () => {
    fill("#b3ab97");
    c.fillStyle = "#2c2822";
    for (let y = 0.08; y < 0.95; y += 0.05) c.fillRect(0.1 * size, y * size, rand(0.3, 0.8) * size, 3);
    age();
  });
  cell(ART.ash, () => {
    fill("#0b0a09");
    speckle(c, size, size, 3000, 0.35, 5);
  });
}

/** Marks with see-through backgrounds. */
export const MARK_GRID = { columns: 4, rows: 5 };
export const MARK = { hand: 0, smear: 1, scratches: 2, tally: 3, ring: 4, stain: 5, drips: 6, web: 7, crack: 8, soot: 9, mold: 10, drag: 11, dent: 12, split: 13, foot: 14, scribble: 15, puddle: 16, thread: 17 };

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
  /** Fingers are longer than they should be. */
  const hand = (fade: number) => {
    const color = `rgba(24,10,8,${fade})`;
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(0.5, 0.72, 0.13, 0.15, 0, 0, 7);
    c.fill();
    for (const [x, y, dx] of [[0.4, 0.62, -0.1], [0.47, 0.58, -0.035], [0.54, 0.58, 0.035], [0.6, 0.63, 0.1]]) line([[x, y], [x + dx * 0.6, 0.35], [x + dx, 0.16]], color, 0.04);
    line([[0.6, 0.78], [0.78, 0.6]], color, 0.05);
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
    for (let i = 0; i < 18; i++) {
      const x = rand(0.1, 0.9);
      line([[x, 0], [x + rand(-0.02, 0.02), rand(0.2, 0.9)]], `rgba(30,12,8,${rand(0.3, 0.7)})`, rand(0.008, 0.026));
    }
    soft(0.5, 0, 0.5, 0.2, "30,12,8", 0.8);
  });
  cell(MARK.web, () => {
    // Anchored along the top, sagging to a point.
    const strand = (a: number, r: number): [number, number] => [0.5 + Math.sin(a) * r, 0.02 + Math.cos(a) * r * 0.9];
    const angles = [-1.5, -1.1, -0.7, -0.3, 0.1, 0.5, 0.9, 1.5];
    for (const a of angles) line([strand(a, 0), strand(a, rand(0.4, 0.95) * (1 - Math.abs(a) * 0.3))], "rgba(190,190,180,0.5)", 0.004);
    for (let r = 0.08; r < 0.5; r += 0.06) line(angles.map((a) => strand(a, r * (1 - Math.abs(a) * 0.15) + rand(-0.015, 0.015))), "rgba(190,190,180,0.35)", 0.003);
    soft(0.5, 0.05, 0.4, 0.3, "160,160,150", 0.2);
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
