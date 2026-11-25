// What hangs on the walls. Each is worked out as a picture first, and then painted over it in strokes, large ones before small,
// as somebody would have.

type Ctx = CanvasRenderingContext2D;
type Vec3 = [number, number, number];

/** Pixels each is across. */
export const CELL = 448;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];
const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const rgb = ([r, g, b]: Vec3, a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;

function sheet(size = CELL) {
  return new OffscreenCanvas(size, size).getContext("2d", { willReadFrequently: true }) as unknown as Ctx;
}

/** Soft, round, and gone at its edges. In shares of the picture. */
function soft(c: Ctx, x: number, y: number, rx: number, ry: number, color: Vec3, strength: number) {
  c.save();
  c.translate(x * CELL, y * CELL);
  c.scale(rx * CELL, ry * CELL);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, rgb(color, strength));
  g.addColorStop(1, rgb(color, 0));
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

/** Smooth noise, 0..1, the same every time it's asked. */
function noise() {
  const table = Float32Array.from({ length: 256 }, () => Math.random());
  const at = (x: number, y: number) => table[(Math.imul(x, 73) + Math.imul(y, 151)) & 255];
  const single = (x: number, y: number) => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - ix, y - iy];
    const [ux, uy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
    return mix(mix(at(ix, iy), at(ix + 1, iy), ux), mix(at(ix, iy + 1), at(ix + 1, iy + 1), ux), uy);
  };
  return (x: number, y: number, octaves = 4) => {
    let [sum, size, total] = [0, 0.5, 0];
    for (let i = 0; i < octaves; i++) {
      sum += single(x, y) * size;
      total += size;
      size /= 2;
      x = x * 2.03 + 17;
      y = y * 2.03 + 9;
    }
    return sum / total;
  };
}

interface Strokes {
  /** Pixels. */
  width: number;
  /** How many times over the picture they go. */
  cover: number;
  /** They're only put where the picture changes this much from one side of them to the other. */
  where?: number;
}
const BROAD: Strokes[] = [{ width: 24, cover: 2.6 }, { width: 11, cover: 2 }];
const FINE: Strokes[] = [{ width: 5.5, cover: 1.9, where: 5 }, { width: 2.6, cover: 1.5, where: 13 }];

/** Paints what's on `base` onto something, along the edges in it. Nothing's painted where it's see-through. */
function paint(base: Ctx, onto: Ctx, layers: Strokes[], flow: (x: number, y: number) => number) {
  const n = CELL;
  const { data } = base.getImageData(0, 0, n, n);
  const light = (x: number, y: number) => {
    const i = (clamp(Math.floor(y), 0, n - 1) * n + clamp(Math.floor(x), 0, n - 1)) * 4;
    return data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
  };
  onto.lineCap = "round";
  for (const { width, cover, where = 0 } of layers) {
    const count = (cover * n * n) / (width * width * 2.2);
    for (let i = 0; i < count; i++) {
      const [x, y] = [rand(0, n - 1), rand(0, n - 1)];
      const at = ((y | 0) * n + (x | 0)) * 4;
      if (data[at + 3] < 140) continue;
      const near = Math.max(1, width * 0.6);
      const [gx, gy] = [light(x + near, y) - light(x - near, y), light(x, y + near) - light(x, y - near)];
      const change = Math.hypot(gx, gy);
      if (change < where && Math.random() > 0.07) continue;
      const angle = (change > 6 ? Math.atan2(gx, -gy) : flow(x / n, y / n)) + rand(-0.25, 0.25);
      let half = width * rand(0.5, 1.5);
      const isIn = (way: number) => data[(clamp(Math.round(y + Math.sin(angle) * half * way), 0, n - 1) * n + clamp(Math.round(x + Math.cos(angle) * half * way), 0, n - 1)) * 4 + 3] > 140;
      // Not out past the edge of them.
      if (!isIn(1) || !isIn(-1)) half = width * 0.1;
      const tone = rand(0.92, 1.08);
      onto.strokeStyle = `rgba(${(data[at] * tone + rand(-3, 3)) | 0},${(data[at + 1] * tone + rand(-3, 3)) | 0},${(data[at + 2] * tone + rand(-3, 3)) | 0},${rand(0.7, 0.96)})`;
      onto.lineWidth = width * (half < width * 0.2 ? 0.4 : rand(0.6, 1.05));
      const [dx, dy] = [Math.cos(angle) * half, Math.sin(angle) * half];
      const bend = rand(-0.25, 0.25);
      onto.beginPath();
      onto.moveTo(x - dx, y - dy);
      onto.quadraticCurveTo(x - dy * bend, y + dx * bend, x + dx, y + dy);
      onto.stroke();
    }
  }
}

/** What the years do to one: the varnish browns, cracks all over, and what was on the air sticks to it. */
function age(c: Ctx, varnish = 0.2, edges = 1) {
  c.save();
  c.globalCompositeOperation = "multiply";
  c.fillStyle = `rgba(150,112,58,${varnish})`;
  c.fillRect(0, 0, CELL, CELL);
  const edge = c.createRadialGradient(CELL * 0.46, CELL * 0.42, CELL * 0.22, CELL / 2, CELL / 2, CELL * 0.74);
  edge.addColorStop(0, "#fff");
  edge.addColorStop(0.6, "#b9ad98");
  edge.addColorStop(1, "#3b3126");
  c.fillStyle = edge;
  c.globalAlpha = edges;
  c.fillRect(0, 0, CELL, CELL);
  c.restore();
  for (let i = 0; i < 12; i++) soft(c, rand(0, 1), rand(0, 1), rand(0.04, 0.2), rand(0.04, 0.2), [22, 14, 6], rand(0.05, 0.2));
  // Cracks, in a net that's finer in some places than others.
  for (let i = 0; i < 210; i++) {
    let [x, y, a] = [rand(0, CELL), rand(0, CELL), rand(0, 6.3)];
    const isRaised = Math.random() < 0.3;
    c.strokeStyle = isRaised ? `rgba(190,170,130,${rand(0.04, 0.12)})` : `rgba(8,6,4,${rand(0.1, 0.32)})`;
    c.lineWidth = rand(0.4, 0.9);
    c.beginPath();
    c.moveTo(x, y);
    for (let j = 0; j < rand(2, 9); j++) {
      a += pick([0, 0.2, -0.2, 1.4, -1.4]) + rand(-0.2, 0.2);
      x += Math.cos(a) * 7;
      y += Math.sin(a) * 7;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  // The weave of the canvas shows through it.
  for (let i = 0; i < CELL; i += 3) {
    c.fillStyle = `rgba(0,0,0,${rand(0.015, 0.05)})`;
    c.fillRect(0, i, CELL, 1);
    c.fillRect(i, 0, 1, CELL);
  }
}

// ---- Portraits ----

/** How a head is shaped, and what's on it. */
interface Sitter {
  skin: Vec3;
  hair: Vec3;
  clothes: Vec3;
  ground: Vec3;
  style: "short" | "up" | "bald" | "veil" | "bob" | "loose";
  /** How wide the jaw is, and how sunken the cheeks and eyes are. */
  jaw: number;
  gaunt: number;
  shoulders: number;
  beard?: number;
  collar: "cravat" | "pearls" | "lace" | "clerical" | "none";
  mouth?: number;
  isShut?: boolean;
  isSpoiled?: boolean;
  isChild?: boolean;
}

/** Those who sat for the portraits. One's was spoiled by damp, and one didn't live to sit for it. */
const SITTERS: Sitter[] = [
  { skin: [198, 158, 122], hair: [34, 26, 20], clothes: [34, 30, 27], ground: [62, 50, 34], style: "short", jaw: 1.05, gaunt: 0.5, shoulders: 1.08, beard: 0.6, collar: "cravat", mouth: -0.3 },
  { skin: [206, 170, 138], hair: [46, 32, 22], clothes: [52, 28, 34], ground: [44, 48, 38], style: "up", jaw: 0.9, gaunt: 0.35, shoulders: 0.9, collar: "pearls", mouth: 0.5 },
  { skin: [190, 152, 120], hair: [150, 144, 132], clothes: [30, 28, 28], ground: [60, 44, 34], style: "bald", jaw: 0.98, gaunt: 1, shoulders: 1, beard: 1, collar: "cravat", mouth: -0.4 },
  { skin: [188, 168, 146], hair: [20, 18, 18], clothes: [20, 19, 20], ground: [48, 44, 42], style: "veil", jaw: 0.9, gaunt: 0.8, shoulders: 0.92, collar: "none", mouth: -0.2 },
  { skin: [196, 156, 120], hair: [40, 30, 22], clothes: [40, 34, 28], ground: [58, 46, 34], style: "short", jaw: 1.02, gaunt: 0.4, shoulders: 1.05, collar: "cravat", isSpoiled: true },
  { skin: [212, 178, 148], hair: [84, 58, 34], clothes: [74, 70, 66], ground: [52, 46, 36], style: "bob", jaw: 0.94, gaunt: 0.1, shoulders: 0.72, collar: "lace", mouth: 0.35, isChild: true },
  { skin: [192, 160, 132], hair: [30, 27, 25], clothes: [18, 18, 19], ground: [66, 42, 34], style: "short", jaw: 0.9, gaunt: 1.25, shoulders: 0.94, collar: "clerical", mouth: 0.9 },
  { skin: [176, 172, 158], hair: [58, 42, 30], clothes: [128, 122, 110], ground: [40, 44, 46], style: "loose", jaw: 0.88, gaunt: 0.75, shoulders: 0.84, collar: "lace", mouth: 0.15, isShut: true },
];
export const PORTRAITS = SITTERS.length;

/** Pixels across that they're worked out at, before they're painted. */
const ROUGH = 128;
/** Where the light is: high, to the left of them. */
const LIGHT: Vec3 = [-0.56, 0.6, 0.57];
/** The middle of the head, up from the middle of the picture, and how much larger than worked out they're painted. */
const HEAD = 0.03;
const LARGE = 1.3;
/** Where their eyes are, from the middle of the picture. */
export const EYES = { x: 0.052 * LARGE, y: HEAD + 0.009 * LARGE };

const length3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
const ball = (x: number, y: number, z: number, r: number) => length3(x, y, z) - r;
/** Near enough to how far off it is. */
const egg = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
  const k = length3(x / rx, y / ry, z / rz);
  return (k - 1) * Math.min(rx, ry, rz);
};
const rod = (px: number, py: number, pz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number) => {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  const t = clamp(((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / (dx * dx + dy * dy + dz * dz));
  return length3(px - ax - dx * t, py - ay - dy * t, pz - az - dz * t) - r;
};
const join = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const carve = (a: number, b: number, k: number) => -join(-a, b, k);

const SKIN = 0;
const HAIR = 1;
const CLOTH = 2;
const EYE = 3;

/** How far a point is from them, and from what. Everything's the same on both sides but the light. */
function bust({ jaw, gaunt, shoulders, style, mouth = 0, isShut, isChild }: Sitter) {
  const young = isChild ? 1 : 0;
  return (px: number, y: number, z: number, found: { what: number }) => {
    const x = Math.abs(px);
    // Far from all of it, there's no need to know exactly.
    const rough = Math.min(egg(x, y - 0.01, z + 0.01, 0.21, 0.25, 0.25), egg(x, y + 0.52, z + 0.05, 0.52, 0.4, 0.28));
    if (rough > 0.09) return rough - 0.03;

    let d = egg(x, y - 0.062, z + 0.022, 0.116, 0.132, 0.134);
    d = join(d, egg(x, y + 0.05, z - 0.008, 0.087 * jaw, 0.122 - 0.012 * young, 0.098), 0.05);
    d = join(d, ball(x, y + 0.148 - 0.02 * young, z - 0.05, 0.03), 0.04);
    d = join(d, ball(x - 0.064 * jaw, y + 0.105, z - 0.012, 0.026), 0.05);
    d = join(d, ball(x - 0.06, y + 0.02, z - 0.062, 0.034 + 0.01 * young), 0.04);
    d = join(d, rod(x, y, z, 0.018, 0.045, 0.102, 0.072, 0.038, 0.076, 0.013), 0.025);
    d = carve(d, ball(x - 0.053, y - 0.008, z - 0.122, 0.036 + 0.006 * gaunt), 0.03);
    d = carve(d, ball(x - 0.082, y + 0.07, z - 0.085, 0.012 + 0.016 * gaunt), 0.07);
    d = carve(d, ball(x - 0.115, y - 0.02, z - 0.07, 0.022), 0.04);
    // Nose, and the groove beside it.
    d = join(d, rod(x, y, z, 0, 0.03, 0.104, 0, -0.04, 0.138 - 0.012 * young, 0.0115), 0.022);
    d = join(d, ball(x, y + 0.047, z - 0.138 + 0.012 * young, 0.017), 0.016);
    d = join(d, ball(x - 0.017, y + 0.052, z - 0.122, 0.0115), 0.012);
    d = carve(d, ball(x - 0.009, y + 0.063, z - 0.137, 0.005), 0.008);
    d = carve(d, rod(x, y, z, 0.026, -0.052, 0.126, 0.046, -0.09, 0.108, 0.003 + 0.004 * gaunt), 0.02);
    // Lips.
    const curl = 0.012 * mouth;
    d = join(d, rod(x, y, z, 0.004, -0.09, 0.115, 0.034, -0.096 + curl, 0.094, 0.0075), 0.014);
    d = join(d, rod(x, y, z, 0, -0.107, 0.112, 0.026, -0.102 + curl, 0.096, 0.0095), 0.014);
    d = carve(d, rod(x, y, z, 0, -0.0985, 0.1245, 0.037, -0.0985 + curl, 0.102, 0.0026), 0.007);
    d = join(d, egg(x - 0.12, y + 0.002, z + 0.02, 0.016, 0.04, 0.027), 0.02);
    d = join(d, rod(x, y, z, 0, -0.12, -0.025, 0, -0.32, -0.045, 0.058 - 0.012 * young), 0.04);
    // Lids over the eyes.
    const eye = ball(x - 0.052, y - 0.008, z - 0.077, 0.0255);
    const lid = ball(x - 0.052, y - 0.008, z - 0.0765, 0.0288);
    const open = isShut ? -1 : 0.0065 - 0.002 * gaunt;
    d = join(d, Math.max(lid, isShut ? -(y + 0.012) : open + 0.008 - y), 0.008);
    d = join(d, Math.max(lid, y - 0.008 + 0.009), 0.008);
    found.what = SKIN;
    if (!isShut && eye < d) {
      d = eye;
      found.what = EYE;
    }

    // Shoulders, and what's worn over them.
    let cloth = rod(x, y, z, 0, -0.39, -0.06, 0.235 * shoulders, -0.425, -0.075, 0.105);
    cloth = join(cloth, egg(x, y + 0.62, z + 0.02, 0.31 * shoulders, 0.3, 0.17), 0.08);
    cloth = join(cloth, rod(x, y, z, 0, -0.25, -0.05, 0.12 * shoulders, -0.35, -0.07, 0.07), 0.06);
    cloth = carve(cloth, rod(x, y, z, 0, -0.16, 0.02, 0, -0.29, 0.06, 0.06), 0.03);
    if (cloth < d) {
      d = cloth;
      found.what = CLOTH;
    }

    let hair = 1;
    const forehead = (y - 0.118) * -0.5 + (z - 0.06) * 0.87;
    if (style === "short" || style === "up" || style === "loose") hair = Math.max(egg(x, y - 0.07, z + 0.028, 0.129, 0.142, 0.145), forehead, -y - 0.02 - (style === "short" ? 0 : 0.05));
    if (style === "short") hair = Math.min(hair, rod(x, y, z, 0.119, 0.03, 0, 0.116, -0.03, 0.01, 0.012));
    if (style === "up") hair = join(hair, egg(x, y - 0.195, z + 0.05, 0.085, 0.058, 0.08), 0.03);
    if (style === "bald") hair = rod(x, y, z, 0.118, 0.03, -0.03, 0.116, -0.04, -0.01, 0.026);
    if (style === "bob") hair = Math.max(egg(x, y - 0.03, z + 0.02, 0.15, 0.188, 0.152), Math.min(forehead - 0.004, Math.max(0.098 - x, z - 0.085)), -y - 0.15);
    if (style === "loose") hair = join(hair, rod(x, y, z, 0.125, 0.04, -0.02, 0.15, -0.34, 0.02, 0.04), 0.04);
    if (hair < d) {
      d = hair;
      found.what = HAIR;
    }
    if (style === "veil") {
      const shell = Math.max(join(egg(x, y - 0.05, z + 0.03, 0.158, 0.19, 0.17), rod(x, y, z, 0.13, -0.05, -0.04, 0.24, -0.46, -0.02, 0.06), 0.08), -(egg(x, y + 0.02, z - 0.1, 0.112, 0.19, 0.2)));
      if (shell < d) {
        d = shell;
        found.what = CLOTH;
      }
    }
    return d;
  };
}

/** Works out how the light falls on them. See-through where they aren't. */
function model(sitter: Sitter): Ctx {
  const n = ROUGH;
  const shape = bust(sitter);
  const found = { what: SKIN };
  const depth = new Float32Array(n * n).fill(NaN);
  const kinds = new Uint8Array(n * n);
  const X = (i: number) => ((i + 0.5) / n - 0.5) / LARGE;
  const Y = (j: number) => (0.5 - (j + 0.5) / n - HEAD) / LARGE;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [x, y] = [X(i), Y(j)];
      let z = 0.24;
      for (let s = 0; s < 44; s++) {
        const d = shape(x, y, z, found);
        if (d < 0.0012) {
          depth[j * n + i] = z;
          kinds[j * n + i] = found.what;
          break;
        }
        z -= d * 0.85;
        if (z < -0.3) break;
      }
    }
  }
  const out = sheet(n);
  const image = out.createImageData(n, n);
  const wear = noise();
  const { skin, hair, clothes, gaunt, isShut } = sitter;
  const base: Vec3[] = [skin, hair, clothes, [150, 140, 122]];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const at = j * n + i;
      const z = depth[at];
      if (Number.isNaN(z)) continue;
      const [x, y] = [X(i), Y(j)];
      const other = (k: number) => (k >= 0 && k < n * n && !Number.isNaN(depth[k]) ? depth[k] : z);
      const slope = (a: number, b: number) => clamp((other(a) - other(b)) * n * LARGE * 0.5, -3, 3);
      let [nx, ny] = [-slope(at + 1, at - 1), slope(at + n, at - n)];
      const kind = kinds[at];
      if (kind === CLOTH) {
        // Folds.
        nx += (wear(x * 16 + y * 3, y * 7, 3) - 0.5) * 1.5;
        ny += (wear(x * 14 + 40, y * 9, 3) - 0.5) * 0.7;
      }
      const size = length3(nx, ny, 1);
      const [ux, uy, uz] = [nx / size, ny / size, 1 / size];
      let lit = clamp(ux * LIGHT[0] + uy * LIGHT[1] + uz * LIGHT[2]);
      if (lit > 0) {
        let open = 1;
        for (let t = 0.016; t < 0.34; t *= 1.45) {
          const d = shape(x + ux * 0.006 + LIGHT[0] * t, y + uy * 0.006 + LIGHT[1] * t, z + uz * 0.006 + LIGHT[2] * t, found);
          open = Math.min(open, clamp((9 * d) / t + 0.1));
          if (open < 0.03) break;
        }
        lit *= open;
      }
      // How shut in it is.
      let shut = 0;
      for (const t of [0.018, 0.045, 0.09]) shut += Math.max(0, t - shape(x + ux * t, y + uy * t, z + uz * t, found)) * (0.06 / t);
      const around = clamp(1 - shut * 22 * 0.55);
      const behind = Math.pow(clamp(1 - uz), 2.5) * clamp(ux) * 0.16;
      const level = 0.15 * around + lit * 1.06 * (0.45 + 0.55 * around) + behind * 1.6;
      let [r, g, b] = base[kind];
      if (kind === SKIN) {
        const flush = Math.exp(-(((Math.abs(x) - 0.062) / 0.034) ** 2) - ((y + 0.032) / 0.03) ** 2) * 0.3 + Math.exp(-((x / 0.02) ** 2) - ((y + 0.045) / 0.02) ** 2) * 0.25;
        const lips = step(0.0135, 0.006, Math.abs(y + 0.099)) * step(0.037, 0.026, Math.abs(x)) * (z > 0.06 ? 1 : 0);
        const sunk = Math.exp(-(((Math.abs(x) - 0.053) / 0.034) ** 2) - ((y - 0.002) / 0.026) ** 2) * (0.3 + 0.32 * gaunt);
        const warm = isShut ? 0.2 : 1;
        r += (14 * flush - 34 * lips) * warm;
        g += -34 * flush * warm - 62 * lips;
        b += -30 * flush * warm - 48 * lips;
        const mottled = 0.9 + 0.2 * wear(x * 30, y * 30, 3);
        [r, g, b] = [r * mottled * (1 - sunk), g * mottled * (1 - sunk * 1.1), b * mottled * (1 - sunk)];
      } else if (kind === EYE) {
        const white = 0.5 + 0.2 * step(0, 0.02, 0.07 - Math.abs(x));
        [r, g, b] = [r * white, g * white, b * white];
      } else if (kind === HAIR) {
        const strand = 0.72 + 0.6 * wear(x * 90 + y * 20, y * 12, 2);
        [r, g, b] = [r * strand, g * strand, b * strand];
      }
      // Warm in the light, cold and a little green out of it.
      const shown = Math.pow(level, 0.74);
      image.data[at * 4] = r * shown * 1.06 + 5;
      image.data[at * 4 + 1] = g * shown * 0.99 + 4;
      image.data[at * 4 + 2] = b * shown * 0.9 + 5;
      image.data[at * 4 + 3] = 255;
    }
  }
  out.putImageData(image, 0, 0);
  return out;
}

/** The picture as it was with nobody in it, and with them. */
export function portrait(n: number): { empty: Ctx; full: Ctx } {
  const sitter = SITTERS[n];
  const { ground, hair, style, collar, beard, isChild, isShut, isSpoiled } = sitter;
  const drift = noise();
  const flow = (x: number, y: number) => drift(x * 3, y * 3, 2) * 6.3;

  const back = sheet();
  back.fillStyle = rgb([ground[0] * 0.34, ground[1] * 0.34, ground[2] * 0.34]);
  back.fillRect(0, 0, CELL, CELL);
  soft(back, 0.28, 0.34, 0.7, 0.7, [ground[0] * 1.35, ground[1] * 1.35, ground[2] * 1.35], 1);
  soft(back, 0.72, 0.8, 0.5, 0.5, [4, 3, 3], 0.75);
  for (let i = 0; i < 70; i++) soft(back, rand(0, 1), rand(0, 1), rand(0.04, 0.16), rand(0.03, 0.12), pick<Vec3>([[0, 0, 0], ground]), rand(0.06, 0.2));
  const empty = sheet();
  empty.drawImage(back.canvas, 0, 0);
  paint(back, empty, BROAD, flow);
  const full = sheet();
  full.drawImage(empty.canvas, 0, 0);

  const base = sheet();
  base.imageSmoothingQuality = "high";
  base.drawImage(model(sitter).canvas, 0, 0, CELL, CELL);
  const X = (x: number) => 0.5 + x * LARGE;
  const Y = (y: number) => 0.5 - HEAD - y * LARGE;
  const px = (x: number) => X(x) * CELL;
  const py = (y: number) => Y(y) * CELL;
  const dab = (c: Ctx, x: number, y: number, rx: number, ry: number, color: Vec3, strength: number) => soft(c, X(x), Y(y), rx * LARGE, ry * LARGE, color, strength);
  /** Kept to where there's somebody. */
  const over = (draw: () => void, only = true) => {
    base.save();
    if (only) base.globalCompositeOperation = "source-atop";
    draw();
    base.restore();
  };
  const shape = (c: Ctx, points: [number, number][], color: string) => {
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(px(x), py(y)) : c.moveTo(px(x), py(y))));
    c.fill();
  };
  /** Dimmer to the right, as the light is. */
  const dim = (x: number) => clamp(0.78 - x * 3.1, 0.2, 1);
  over(() => {
    if (collar === "cravat") {
      for (const side of [-1, 1]) shape(base, [[side * 0.01, -0.2], [side * 0.085, -0.17], [side * 0.1, -0.235], [side * 0.03, -0.285]], rgb([176 * dim(side * 0.06), 166 * dim(side * 0.06), 144 * dim(side * 0.06)]));
      shape(base, [[-0.03, -0.215], [0.03, -0.215], [0.06, -0.29], [0.045, -0.42], [-0.045, -0.42], [-0.06, -0.29]], "#1c1a1c");
      dab(base, -0.03, -0.28, 0.04, 0.06, [96, 84, 70], 0.6);
      for (const side of [-1, 1]) shape(base, [[side * 0.06, -0.24], [side * 0.15, -0.28], [side * 0.11, -0.5], [side * 0.04, -0.5]], `rgba(8,7,7,${side < 0 ? 0.35 : 0.6})`);
    }
    if (collar === "clerical") {
      shape(base, [[-0.075, -0.175], [0.075, -0.175], [0.078, -0.235], [-0.078, -0.235]], "#121213");
      shape(base, [[-0.026, -0.188], [0.026, -0.188], [0.028, -0.232], [-0.028, -0.232]], "#a89f8c");
      // What's on the chain isn't quite a cross.
      for (const [x, y, w, h] of [[-0.004, -0.36, 0.008, 0.1], [-0.026, -0.415, 0.052, 0.009], [-0.018, -0.442, 0.036, 0.007]]) shape(base, [[x, y], [x + w, y], [x + w, y - h], [x, y - h]], "#8a6f3a");
    }
    if (collar === "lace") {
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 24; i++) {
          const t = (i / 23) * 2 - 1;
          const [x, y] = [t * (0.1 + 0.035 * row), -0.215 - 0.028 * row - 0.05 * Math.sqrt(1 - t * t)];
          dab(base, x, y, 0.017, 0.021, [192 * dim(x), 184 * dim(x), 166 * dim(x)], 0.85);
          dab(base, x, y, 0.005, 0.006, [40, 34, 28], 0.6);
        }
      }
    }
    if (collar === "pearls") {
      dab(base, 0, -0.36, 0.2, 0.06, [10, 4, 6], 0.5);
      for (let i = 0; i < 19; i++) {
        const t = (i / 18) * 2 - 1;
        const [x, y] = [t * 0.082, -0.19 - 0.06 * Math.sqrt(1 - t * t)];
        dab(base, x, y, 0.011, 0.011, [12, 8, 6], 0.7);
        dab(base, x - 0.002, y - 0.002, 0.009, 0.009, [214 * dim(x), 204 * dim(x), 180 * dim(x)], 0.95);
      }
      dab(base, 0, -0.31, 0.02, 0.026, [90, 12, 14], 0.95);
      dab(base, -0.004, -0.304, 0.006, 0.008, [226, 150, 130], 0.8);
    }
  });
  /** A hair, from one place to another. */
  const lock = (c: Ctx, x1: number, y1: number, x2: number, y2: number, bend: number, width = rand(0.8, 2.4)) => {
    const tone = rand(0.5, 1.5) * (0.55 + 0.75 * dim((x1 + x2) / 2));
    c.strokeStyle = rgb([hair[0] * tone + 3, hair[1] * tone + 2, hair[2] * tone + 2], rand(0.6, 0.95));
    c.lineWidth = width;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(px(x1), py(y1));
    c.quadraticCurveTo(px((x1 + x2) / 2 + bend), py((y1 + y2) / 2 + Math.abs(bend) * 0.5), px(x2), py(y2));
    c.stroke();
  };
  const heads = (c: Ctx, count: number) => {
    for (let i = 0; i < count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const t = Math.random();
      if (style === "short") lock(c, side * rand(0, 0.06), 0.185 + rand(-0.012, 0.02), side * (0.1 + 0.028 * t), 0.13 - 0.13 * t, side * 0.03);
      if (style === "up") lock(c, side * rand(0, 0.03), 0.15 + rand(-0.012, 0.03), side * (0.1 + 0.03 * t), 0.12 - 0.15 * t, side * 0.035);
      if (style === "bald") lock(c, side * 0.118, rand(-0.05, 0.05), side * rand(0.125, 0.152), rand(-0.07, 0.03), side * 0.012);
      if (style === "bob") lock(c, side * rand(0, 0.05), 0.2, side * rand(0.112, 0.148), rand(-0.13, 0.05), side * 0.06);
      if (style === "bob" && i % 3 === 0) lock(c, rand(-0.1, 0.1), 0.17, rand(-0.095, 0.095), rand(0.07, 0.085), 0);
      if (style === "loose") lock(c, side * rand(0.01, 0.05), 0.18 - 0.1 * t, side * rand(0.13, 0.19), rand(-0.36, -0.05), side * 0.05);
    }
  };
  const beards = (c: Ctx, count: number) => {
    for (let i = 0; i < count; i++) {
      const x = rand(-0.105, 0.105);
      const at = -0.148 + 6.4 * x * x;
      lock(c, x, at + rand(0, 0.035), x * 0.8, at - rand(0.02, 0.03 + 0.11 * beard!), rand(-0.01, 0.01), rand(0.7, 1.8));
      if (i % 5 === 0) lock(c, rand(-0.008, 0.008), -0.075, (i % 2 ? 1 : -1) * rand(0.03, 0.055), rand(-0.1, -0.084), 0, 1.2);
    }
  };
  over(() => heads(base, 260), false);
  if (beard) over(() => beards(base, 260), false);
  full.drawImage(base.canvas, 0, 0);
  paint(base, full, [{ width: 10, cover: 1.6 }, { width: 5, cover: 2.2 }, { width: 2.6, cover: 2.2, where: 5 }], (x, y) => Math.PI / 2 + (x - 0.5) * 2 + drift(x * 5, y * 5, 2));

  // Last, what they were painted for.
  heads(full, 60);
  if (beard) beards(full, 70);
  for (const side of [-1, 1]) {
    const x = side * 0.052;
    const bright = side < 0 ? 1 : 0.5;
    if (isShut) {
      full.strokeStyle = "rgba(24,14,12,0.9)";
      full.lineWidth = 1.9;
      full.beginPath();
      full.moveTo(px(x - 0.024), py(-0.001));
      full.quadraticCurveTo(px(x), py(-0.02), px(x + 0.024), py(-0.001));
      full.stroke();
      dab(full, x, -0.02, 0.03, 0.014, [50, 34, 48], 0.5);
      continue;
    }
    // Too large, and too dark.
    dab(full, x, 0.009, 0.0165, 0.0135, [10, 7, 5], 0.98);
    dab(full, x, 0.009, 0.0085, 0.0095, [2, 1, 1], 1);
    dab(full, x - 0.0045, 0.0135, 0.0034, 0.003, [226, 216, 194], 0.95 * bright);
    full.strokeStyle = `rgba(10,6,5,${0.9})`;
    full.lineWidth = 2.1;
    full.beginPath();
    full.moveTo(px(x - 0.026), py(0.004));
    full.quadraticCurveTo(px(x), py(0.03), px(x + 0.026), py(0.004));
    full.stroke();
    full.strokeStyle = `rgba(90,40,30,${0.45 * bright + 0.15})`;
    full.lineWidth = 1.2;
    full.beginPath();
    full.moveTo(px(x - 0.023), py(0.002));
    full.quadraticCurveTo(px(x), py(-0.013), px(x + 0.023), py(0.002));
    full.stroke();
    if (style !== "veil") {
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        lock(full, side * (0.022 + 0.056 * t), 0.037 + 0.014 * Math.sin(t * 2.6), side * (0.03 + 0.06 * t), 0.041 + 0.012 * Math.sin(t * 2.6) + rand(0, 0.004), 0, isChild ? 0.8 : 1.5);
      }
    }
  }
  if (style === "veil") {
    // Down over her face: a net, with what's behind it hardly there.
    full.save();
    full.beginPath();
    full.ellipse(px(0), py(-0.03), 0.13 * LARGE * CELL, 0.225 * LARGE * CELL, 0, 0, 7);
    full.clip();
    full.fillStyle = "rgba(8,7,8,0.5)";
    full.fillRect(0, 0, CELL, CELL);
    full.strokeStyle = "rgba(2,2,2,0.55)";
    full.lineWidth = 0.8;
    for (let i = -CELL; i < CELL * 2; i += 6) {
      for (const way of [1, -1]) {
        full.beginPath();
        full.moveTo(i, 0);
        full.quadraticCurveTo(i + way * 60, CELL * 0.5, i + way * CELL * 0.5, CELL);
        full.stroke();
      }
    }
    full.restore();
  }
  // The damp took the face.
  if (isSpoiled) {
    for (let i = 0; i < 26; i++) soft(full, 0.5 + rand(-0.12, 0.12), rand(0.3, 0.6), rand(0.03, 0.12), rand(0.05, 0.16), pick<Vec3>([[74, 62, 46], [50, 42, 32], [92, 80, 60]]), rand(0.3, 0.6));
    for (let i = 0; i < 34; i++) {
      const [x, from] = [0.5 + rand(-0.16, 0.16), rand(0.25, 0.55)];
      full.strokeStyle = rgb(pick<Vec3>([[30, 24, 18], [84, 72, 54]]), rand(0.1, 0.4));
      full.lineWidth = rand(1, 6);
      full.beginPath();
      full.moveTo(x * CELL, from * CELL);
      full.lineTo((x + rand(-0.01, 0.01)) * CELL, (from + rand(0.1, 0.5)) * CELL);
      full.stroke();
    }
  }
  age(empty, 0.12, 0.6);
  age(full, 0.12, 0.6);
  return { empty, full };
}

// ---- Landscapes ----

/** Branches, and branches of those. */
function tree(c: Ctx, x: number, y: number, size: number, color: string, lean = 0) {
  c.strokeStyle = color;
  c.lineCap = "round";
  const limb = (x: number, y: number, a: number, reach: number, width: number) => {
    const bend = rand(-0.3, 0.3);
    const [ex, ey] = [x + Math.sin(a + bend) * reach, y - Math.cos(a + bend) * reach];
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.sin(a) * reach * 0.5, y - Math.cos(a) * reach * 0.5, ex, ey);
    c.stroke();
    if (width < 0.7 || reach < 3) return;
    for (let i = width > 5 ? 3 : 2; i > 0; i--) limb(ex, ey, a + bend + rand(-0.95, 0.95), reach * rand(0.6, 0.84), width * rand(0.5, 0.68));
  };
  limb(x * CELL, y * CELL, lean, size * CELL * 0.26, size * CELL * 0.045);
}

/** Fills it in with something worked out for each point, at half its size. */
function wash(c: Ctx, color: (x: number, y: number) => Vec3) {
  const n = CELL / 2;
  const small = sheet(n);
  const image = small.createImageData(n, n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [r, g, b] = color(i / n, j / n);
      image.data.set([r, g, b, 255], (j * n + i) * 4);
    }
  }
  small.putImageData(image, 0, 0);
  c.imageSmoothingQuality = "high";
  c.drawImage(small.canvas, 0, 0, CELL, CELL);
}

const blend = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Somebody, a long way off. */
function figure(c: Ctx, x: number, y: number, size: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x * CELL, (y - size * 0.9) * CELL, size * 0.085 * CELL, size * 0.11 * CELL, 0, 0, 7);
  c.fill();
  c.beginPath();
  c.moveTo((x - size * 0.06) * CELL, (y - size * 0.8) * CELL);
  c.quadraticCurveTo((x - size * 0.18) * CELL, (y - size * 0.72) * CELL, (x - size * 0.15) * CELL, y * CELL);
  c.lineTo((x + size * 0.15) * CELL, y * CELL);
  c.quadraticCurveTo((x + size * 0.18) * CELL, (y - size * 0.72) * CELL, (x + size * 0.06) * CELL, (y - size * 0.8) * CELL);
  c.fill();
}

const SCENES: ((c: Ctx, n: ReturnType<typeof noise>) => void)[] = [
  // This house. There's a light in it, and somebody in front of the light.
  (c, n) => {
    wash(c, (x, y) => {
      const cloud = n(x * 4, y * 9 + 3);
      const sky = blend([34, 38, 48], [146, 104, 62], step(0.05, 0.66, y + (cloud - 0.5) * 0.3));
      if (y < 0.62 + 0.02 * n(x * 6, 1)) return blend(sky, [20, 20, 26], step(0.5, 0.75, cloud) * 0.7);
      return blend([64, 54, 30], [16, 15, 10], clamp((y - 0.62) * 3 + (n(x * 30, y * 30) - 0.5) * 0.9));
    });
    c.fillStyle = "#12100e";
    c.beginPath();
    for (const [x, y] of [[0.24, 0.66], [0.24, 0.5], [0.3, 0.37], [0.42, 0.37], [0.48, 0.28], [0.54, 0.37], [0.6, 0.37], [0.6, 0.26], [0.64, 0.26], [0.64, 0.37], [0.72, 0.37], [0.79, 0.5], [0.79, 0.66]]) c.lineTo(x * CELL, y * CELL);
    c.fill();
    c.fillStyle = "#1d1a17";
    c.fillRect(0.24 * CELL, 0.5 * CELL, 0.55 * CELL, 0.16 * CELL);
    for (const x of [0.29, 0.64, 0.71]) {
      c.fillStyle = "#08080a";
      c.fillRect(x * CELL, 0.54 * CELL, 0.04 * CELL, 0.07 * CELL);
    }
    c.fillStyle = "#e0a548";
    c.fillRect(0.464 * CELL, 0.325 * CELL, 0.034 * CELL, 0.05 * CELL);
    soft(c, 0.481, 0.35, 0.12, 0.12, [226, 158, 64], 0.4);
    figure(c, 0.483, 0.376, 0.045, "#0a0706");
    tree(c, 0.12, 0.72, 0.95, "#0d0b0a", 0.12);
    tree(c, 0.9, 0.7, 0.6, "#100e0c", -0.1);
    c.strokeStyle = "rgba(150,128,88,0.5)";
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(0.42 * CELL, CELL);
    c.quadraticCurveTo(0.6 * CELL, 0.82 * CELL, 0.49 * CELL, 0.66 * CELL);
    c.stroke();
  },
  // A lake, with the moon in it, an empty boat, and whoever was in the boat.
  (c, n) => {
    const moon: [number, number] = [0.66, 0.2];
    wash(c, (x, y) => {
      const cloud = n(x * 5, y * 12);
      const near = Math.hypot(x - moon[0], (y < 0.5 ? y : 1 - y) - moon[1]);
      const sky = blend(blend([30, 44, 52], [104, 112, 104], step(0.75, 0, near)), [14, 20, 26], step(0.45, 0.72, cloud) * 0.75);
      if (y < 0.5) return sky;
      const ripple = n(x * 5, y * 70, 2);
      const path = Math.exp(-(((x - moon[0]) / (0.03 + (y - 0.5) * 0.22)) ** 2)) * step(0.42, 0.62, ripple);
      return blend(blend([12, 19, 22], sky, 0.35 * ripple + 0.1), [196, 192, 162], path * 0.75);
    });
    soft(c, moon[0], moon[1], 0.16, 0.16, [206, 204, 178], 0.5);
    c.fillStyle = "#e2dcc0";
    c.beginPath();
    // Round once it's in its frame, which is wider.
    c.ellipse(moon[0] * CELL, moon[1] * CELL, 0.03 * CELL, 0.042 * CELL, 0, 0, 7);
    c.fill();
    c.fillStyle = "#0b100f";
    c.beginPath();
    c.moveTo(0, 0.5 * CELL);
    for (let x = 0; x <= 1; x += 0.02) c.lineTo(x * CELL, (0.47 - 0.07 * n(x * 9, 4) * step(0.9, 0.2, x)) * CELL);
    c.lineTo(CELL, 0.5 * CELL);
    c.fill();
    // Only up to the waist.
    c.save();
    c.beginPath();
    c.rect(0, 0, CELL, 0.636 * CELL);
    c.clip();
    figure(c, 0.36, 0.69, 0.14, "#a9ab9a");
    c.restore();
    soft(c, 0.36, 0.638, 0.05, 0.008, [190, 190, 170], 0.6);
    soft(c, 0.36, 0.675, 0.02, 0.05, [120, 122, 108], 0.3);
    c.fillStyle = "#0a0908";
    c.beginPath();
    c.moveTo(0.56 * CELL, 0.74 * CELL);
    c.quadraticCurveTo(0.68 * CELL, 0.82 * CELL, 0.82 * CELL, 0.73 * CELL);
    c.quadraticCurveTo(0.7 * CELL, 0.765 * CELL, 0.56 * CELL, 0.74 * CELL);
    c.fill();
    tree(c, 0.03, 0.98, 0.9, "#060707", 0.35);
    for (let i = 0; i < 30; i++) {
      c.strokeStyle = "#070908";
      c.lineWidth = rand(1, 2.4);
      const x = rand(0, 0.3);
      c.beginPath();
      c.moveTo(x * CELL, CELL);
      c.quadraticCurveTo(x * CELL, rand(0.9, 0.95) * CELL, (x + rand(-0.03, 0.05)) * CELL, rand(0.8, 0.92) * CELL);
      c.stroke();
    }
  },
  // What's left of an abbey, in the snow, and a procession into it.
  (c, n) => {
    wash(c, (x, y) => {
      const cloud = n(x * 4, y * 6, 5);
      const sky = blend([86, 80, 70], [162, 136, 92], step(0.1, 0.56, y) * (0.6 + 0.6 * cloud));
      if (y < 0.64) return blend(sky, [44, 44, 46], step(0.35, 0.02, y) * 0.8);
      return blend([128, 122, 108], [52, 52, 54], clamp((y - 0.64) * 2.4 + (n(x * 8, y * 16) - 0.5)));
    });
    const stone = "#1f1c1a";
    c.fillStyle = stone;
    c.fillRect(0.39 * CELL, 0.2 * CELL, 0.05 * CELL, 0.46 * CELL);
    c.fillRect(0.58 * CELL, 0.24 * CELL, 0.05 * CELL, 0.42 * CELL);
    c.lineWidth = 0.03 * CELL;
    c.strokeStyle = stone;
    c.beginPath();
    c.moveTo(0.41 * CELL, 0.4 * CELL);
    c.quadraticCurveTo(0.42 * CELL, 0.2 * CELL, 0.51 * CELL, 0.13 * CELL);
    c.quadraticCurveTo(0.6 * CELL, 0.2 * CELL, 0.61 * CELL, 0.4 * CELL);
    c.stroke();
    c.lineWidth = 2.4;
    for (const x of [0.47, 0.51, 0.55]) {
      c.beginPath();
      c.moveTo(x * CELL, 0.24 * CELL);
      c.lineTo(x * CELL, 0.5 * CELL);
      c.stroke();
    }
    c.beginPath();
    c.arc(0.51 * CELL, 0.24 * CELL, 0.045 * CELL, 0, 7);
    c.stroke();
    for (const [x, size, lean] of [[0.1, 0.8, 0.1], [0.24, 0.56, -0.14], [0.78, 0.66, 0.12], [0.93, 0.86, -0.1]]) tree(c, x, 0.7, size, "#1a1715", lean);
    for (const [x, tilt] of [[0.18, 0.1], [0.33, -0.18], [0.7, 0.2], [0.85, -0.06], [0.06, -0.1]]) {
      c.save();
      c.translate(x * CELL, rand(0.69, 0.82) * CELL);
      c.rotate(tilt);
      c.fillStyle = "#23201d";
      c.fillRect(-2, -20, 4, 20);
      c.fillRect(-8, -15, 16, 3.5);
      c.restore();
    }
    // Four of them carry something. One of them is facing this way.
    for (let i = 0; i < 9; i++) figure(c, 0.3 + i * 0.024 + rand(-0.004, 0.004), 0.755 - i * 0.008, 0.05, "#0f0d0c");
    c.fillStyle = "#0b0908";
    c.fillRect(0.38 * CELL, 0.688 * CELL, 0.06 * CELL, 0.014 * CELL);
    figure(c, 0.27, 0.775, 0.055, "#0f0d0c");
    c.fillStyle = "#b9ad97";
    c.fillRect(0.2675 * CELL, 0.7215 * CELL, 2.6, 3.4);
  },
  // A wreck, and the sea still at it.
  (c, n) => {
    wash(c, (x, y) => {
      const storm = n(x * 4 + y * 2, y * 5, 5);
      const sky = blend([22, 27, 30], [112, 112, 94], step(0.42, 0.78, storm) * step(0.55, 0.1, Math.abs(y - 0.3)));
      if (y < 0.48 + 0.03 * n(x * 5, 2)) return sky;
      const wave = n(x * 6 + y * 3, y * 18 - x * 5, 4);
      return blend([14, 22, 22], [126, 134, 118], step(0.56, 0.82, wave));
    });
    c.strokeStyle = "#0b0a09";
    c.lineCap = "round";
    const beam = (x1: number, y1: number, x2: number, y2: number, width: number) => {
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(x1 * CELL, y1 * CELL);
      c.lineTo(x2 * CELL, y2 * CELL);
      c.stroke();
    };
    c.fillStyle = "#0b0a09";
    c.beginPath();
    for (const [x, y] of [[0.36, 0.5], [0.46, 0.66], [0.76, 0.6], [0.83, 0.46], [0.7, 0.53], [0.5, 0.55]]) c.lineTo(x * CELL, y * CELL);
    c.fill();
    beam(0.52, 0.58, 0.44, 0.17, 7);
    beam(0.68, 0.56, 0.64, 0.26, 6);
    beam(0.36, 0.27, 0.56, 0.2, 3);
    beam(0.56, 0.34, 0.74, 0.28, 3);
    for (const [x, y] of [[0.37, 0.27], [0.55, 0.21], [0.46, 0.24]]) beam(x, y, x + rand(0.05, 0.16), 0.55, 0.9);
    c.fillStyle = "rgba(112,104,84,0.8)";
    c.beginPath();
    for (const [x, y] of [[0.38, 0.28], [0.53, 0.22], [0.57, 0.4], [0.5, 0.36], [0.47, 0.46], [0.43, 0.38]]) c.lineTo(x * CELL, y * CELL);
    c.fill();
    for (let i = 0; i < 46; i++) soft(c, rand(0.25, 0.95), rand(0.56, 0.72), rand(0.02, 0.07), rand(0.008, 0.026), [172, 176, 160], rand(0.15, 0.5));
    // Hands, a long way from it.
    for (const [x, y] of [[0.14, 0.78], [0.21, 0.84], [0.17, 0.87], [0.09, 0.86], [0.26, 0.79]]) {
      beam(x, y, x + rand(-0.012, 0.012), y - 0.045, 2.6);
      for (const a of [-0.012, 0, 0.012]) beam(x, y - 0.045, x + a, y - 0.064, 1.3);
    }
  },
  // A wood. It's the trunks that are looked at first.
  (c, n) => {
    wash(c, (x, y) => {
      const mist = n(x * 4, y * 3 + 7);
      const deep = Math.exp(-(((x - 0.52) / 0.24) ** 2) - ((y - 0.42) / 0.36) ** 2);
      const air = blend([20, 25, 20], [142, 140, 106], deep * (0.45 + 0.6 * mist));
      return y < 0.72 ? air : blend(blend([36, 30, 18], air, 0.25), [12, 11, 8], clamp((y - 0.72) * 3 + (n(x * 24, y * 40) - 0.5)));
    });
    const trunk = (x: number, width: number, tone: number) => {
      const foot = 0.7 + 0.28 * tone;
      c.fillStyle = rgb([mix(92, 8, tone), mix(92, 8, tone), mix(70, 6, tone)]);
      c.beginPath();
      c.moveTo((x - width * 0.4) * CELL, 0);
      c.lineTo((x - width * 0.5 + rand(-0.01, 0.01)) * CELL, foot * 0.6 * CELL);
      c.lineTo((x - width) * CELL, foot * CELL);
      c.lineTo((x + width) * CELL, foot * CELL);
      c.lineTo((x + width * 0.5) * CELL, foot * 0.6 * CELL);
      c.lineTo((x + width * 0.4) * CELL, 0);
      c.fill();
      for (let i = 0; i < 4; i++) tree(c, x, rand(0.05, 0.5), rand(0.1, 0.22), c.fillStyle as string, rand(0.7, 1.4) * pick([-1, 1]));
    };
    for (let i = 0; i < 18; i++) trunk(rand(0, 1), rand(0.006, 0.014), 0.12 + rand(0, 0.18));
    // There are more of them than there were.
    for (const [x, size, shade] of [[0.53, 0.14, 160], [0.63, 0.1, 124], [0.42, 0.085, 116], [0.72, 0.07, 104], [0.335, 0.065, 98]]) figure(c, x, 0.7, size, rgb([shade, shade * 0.98, shade * 0.82], 0.85));
    for (const x of [0.53]) for (const side of [-1, 1]) soft(c, x + side * 0.0045, 0.573, 0.0035, 0.005, [10, 10, 8], 0.95);
    for (const [x, w, tone] of [[0.22, 0.026, 0.55], [0.8, 0.024, 0.6], [0.06, 0.06, 1], [0.95, 0.05, 0.95], [0.31, 0.016, 0.4]]) trunk(x, w, tone);
  },
  // A field, and what's in the tree.
  (c, n) => {
    wash(c, (x, y) => {
      const cloud = n(x * 5, y * 11, 5);
      if (y < 0.6 + 0.02 * n(x * 4, 5)) return blend(blend([58, 60, 62], [176, 132, 72], step(0.15, 0.62, y)), [34, 32, 36], step(0.42, 0.7, cloud) * 0.85);
      return blend([126, 96, 42], [38, 28, 14], clamp((y - 0.58) * 1.9 + (n(x * 40, y * 14) - 0.5) * 1.2));
    });
    for (let i = 0; i < 700; i++) {
      const [x, y] = [rand(0, 1), rand(0.64, 1)];
      c.strokeStyle = rgb(pick<Vec3>([[168, 130, 62], [98, 72, 32], [52, 38, 18]]), 0.7);
      c.lineWidth = rand(0.7, 1.8);
      c.beginPath();
      c.moveTo(x * CELL, y * CELL);
      c.lineTo((x + rand(-0.01, 0.02)) * CELL, (y - 0.03 - 0.07 * (y - 0.6)) * CELL);
      c.stroke();
    }
    tree(c, 0.6, 0.7, 1.35, "#0e0b09", -0.06);
    c.strokeStyle = "#0e0b09";
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(0.6 * CELL, 0.42 * CELL);
    c.quadraticCurveTo(0.44 * CELL, 0.36 * CELL, 0.32 * CELL, 0.38 * CELL);
    c.stroke();
    // Three ropes. Two of them are cut.
    c.lineWidth = 1.5;
    for (const [x, end] of [[0.35, 0.45], [0.42, 0.47], [0.49, 0.5]]) {
      c.beginPath();
      c.moveTo(x * CELL, 0.375 * CELL);
      c.lineTo(x * CELL, end * CELL);
      c.stroke();
    }
    figure(c, 0.49, 0.61, 0.11, "#0c0a09");
    for (let i = 0; i < 13; i++) {
      const [x, y, s] = [rand(0.1, 0.95), rand(0.08, 0.4), rand(3, 7)];
      c.strokeStyle = "#0d0b0b";
      c.lineWidth = 1.7;
      c.beginPath();
      c.moveTo(x * CELL - s, y * CELL - s * 0.5);
      c.quadraticCurveTo(x * CELL - s * 0.3, y * CELL - s * 0.5, x * CELL, y * CELL);
      c.quadraticCurveTo(x * CELL + s * 0.3, y * CELL - s * 0.6, x * CELL + s, y * CELL - s * 0.4);
      c.stroke();
    }
  },
];
export const LANDSCAPES = SCENES.length;

export function landscape(which: number): Ctx {
  const n = noise();
  const base = sheet();
  SCENES[which](base, n);
  const out = sheet();
  out.drawImage(base.canvas, 0, 0);
  paint(base, out, [BROAD[1], ...FINE.map((f) => ({ ...f, where: f.where! * 0.8 }))], (x, y) => (n(x * 3, y * 5, 2) - 0.5) * 1.4);
  // The small dark things in it, once more, so that they aren't lost.
  out.globalAlpha = 0.35;
  out.drawImage(base.canvas, 0, 0);
  out.globalAlpha = 1;
  age(out, 0.14);
  return out;
}

// ---- Prints, and other things under glass ----

const PAPER = "#b3a581";
const INK = "rgba(36,28,20,0.9)";

/** Old paper, browned from its edges in, and spotted. */
function paper(c: Ctx, color = PAPER) {
  c.fillStyle = color;
  c.fillRect(0, 0, CELL, CELL);
  for (let i = 0; i < 18; i++) soft(c, rand(0, 1), rand(0, 1), rand(0.05, 0.3), rand(0.05, 0.3), [84, 58, 24], rand(0.04, 0.16));
  for (let i = 0; i < 130; i++) soft(c, rand(0, 1), rand(0, 1), rand(0.002, 0.009), rand(0.002, 0.009), [96, 58, 22], rand(0.15, 0.5));
  const edge = c.createRadialGradient(CELL / 2, CELL / 2, CELL * 0.35, CELL / 2, CELL / 2, CELL * 0.75);
  edge.addColorStop(0, "rgba(58,36,12,0)");
  edge.addColorStop(1, "rgba(58,36,12,0.6)");
  c.fillStyle = edge;
  c.fillRect(0, 0, CELL, CELL);
}

/** Behind the glass, which is dirty. */
function glazed(c: Ctx) {
  for (let i = 0; i < 10; i++) soft(c, rand(0, 1), rand(0, 1), rand(0.1, 0.4), rand(0.1, 0.3), [12, 10, 8], rand(0.06, 0.2));
  const g = c.createLinearGradient(0, 0, CELL, CELL * 0.8);
  g.addColorStop(0.28, "rgba(220,225,220,0)");
  g.addColorStop(0.36, "rgba(220,225,220,0.07)");
  g.addColorStop(0.44, "rgba(220,225,220,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, CELL, CELL);
  for (let i = 0; i < 900; i++) {
    c.fillStyle = `rgba(200,195,180,${rand(0.02, 0.09)})`;
    c.fillRect(rand(0, CELL), rand(0, CELL), rand(0.6, 1.8), rand(0.6, 1.8));
  }
}

/** Through points, as a pen would. */
function pen(c: Ctx, points: [number, number][], width = 1.4, color = INK, isShut = false) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = "round";
  c.beginPath();
  points.forEach(([x, y], i) => {
    if (i === 0) return c.moveTo(x * CELL, y * CELL);
    const [px, py] = points[i - 1];
    c.quadraticCurveTo(px * CELL, py * CELL, ((px + x) / 2) * CELL, ((py + y) / 2) * CELL);
  });
  if (isShut) c.closePath();
  c.stroke();
}

function write(c: Ctx, text: string, y: number, size: number, style = "italic", color = INK) {
  c.fillStyle = color;
  c.textAlign = "center";
  c.font = `${style} ${size}px Georgia, 'Times New Roman', serif`;
  c.fillText(text, CELL / 2, y * CELL);
}

/** For cross-stitch: five across, a row at a time. */
const LETTERS: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], G: [14, 17, 16, 23, 17, 17, 14], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], M: [17, 27, 21, 21, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14], W: [17, 17, 17, 21, 21, 27, 17], Y: [17, 17, 10, 4, 4, 4, 4],
};

/** A moth, with eyes on its wings. */
function moth(c: Ctx, x: number, y: number, size: number, dark: Vec3, light: Vec3) {
  for (const side of [-1, 1]) {
    const at = (u: number, v: number): [number, number] => [(x + side * u * size) * CELL, (y + v * size) * CELL];
    const wing = (points: [number, number][], color: Vec3) => {
      c.fillStyle = rgb(color);
      c.beginPath();
      c.moveTo(...at(0.02, 0));
      for (let i = 0; i < points.length; i += 2) c.quadraticCurveTo(...at(...points[i]), ...at(...points[i + 1]));
      c.fill();
    };
    wing([[0.1, 0.5], [0.34, 0.46], [0.56, 0.36], [0.42, 0.06], [0.2, -0.04], [0.02, 0]], blend(dark, light, 0.35));
    wing([[0.2, -0.42], [0.62, -0.44], [0.74, -0.32], [0.6, -0.04], [0.42, 0.18], [0.02, 0.06]], dark);
    for (let i = 0; i < 90; i++) {
      const a = rand(-1.1, 0.95);
      const from = rand(0.06, 0.5);
      const reach = from + rand(0.04, 0.12);
      c.strokeStyle = rgb(Math.random() < 0.5 ? light : [20, 14, 10], rand(0.1, 0.4));
      c.lineWidth = rand(0.5, 1.3);
      c.beginPath();
      c.moveTo(...at(Math.cos(a) * from, Math.sin(a) * from * 0.8));
      c.lineTo(...at(Math.cos(a) * reach, Math.sin(a) * reach * 0.8));
      c.stroke();
    }
    for (const [u, v, r] of [[0.42, -0.2, 0.085], [0.3, 0.22, 0.07]]) {
      soft(c, at(u, v)[0] / CELL, at(u, v)[1] / CELL, r * size * 1.3, r * size * 1.3, light, 0.9);
      soft(c, at(u, v)[0] / CELL, at(u, v)[1] / CELL, r * size, r * size, [10, 7, 6], 1);
      soft(c, at(u, v)[0] / CELL - 0.004, at(u, v)[1] / CELL - 0.005, r * size * 0.3, r * size * 0.3, [210, 200, 176], 0.9);
    }
    pen(c, [[x, y - 0.14 * size], [x + side * 0.06 * size, y - 0.28 * size], [x + side * 0.16 * size, y - 0.34 * size]], 1, rgb([30, 22, 16]));
  }
  soft(c, x, y + 0.06 * size, 0.055 * size, 0.28 * size, [34, 26, 20], 1);
  soft(c, x, y + 0.03 * size, 0.035 * size, 0.2 * size, light, 0.45);
  soft(c, x, y - 0.02 * size, 0.02 * size, 0.02 * size, [150, 148, 140], 1);
}

function skull(c: Ctx, x: number, y: number, s: number) {
  const bone: Vec3 = [186, 166, 124];
  const at = (u: number, v: number, rx: number, ry: number, color: Vec3, a: number) => soft(c, x + u * s, y + v * s, rx * s, ry * s, color, a);
  const solid = (u: number, v: number, rx: number, ry: number, color: Vec3) => {
    c.fillStyle = rgb(color);
    c.beginPath();
    c.ellipse((x + u * s) * CELL, (y + v * s) * CELL, rx * s * CELL, ry * s * CELL, 0, 0, 7);
    c.fill();
  };
  solid(0, 0.5, 0.25, 0.14, [104, 88, 58]);
  solid(0, 0, 0.42, 0.4, bone);
  solid(0, 0.28, 0.29, 0.22, bone);
  at(-0.16, -0.16, 0.3, 0.28, [240, 224, 178], 0.7);
  at(0.3, 0.08, 0.34, 0.5, [22, 14, 8], 0.9);
  at(0, 0.46, 0.34, 0.16, [26, 16, 8], 0.6);
  for (const side of [-1, 1]) {
    solid(side * 0.165, 0.1, 0.115, 0.105, [14, 9, 6]);
    at(side * 0.165, 0.06, 0.16, 0.14, [10, 6, 4], 0.7);
    at(side * 0.3, 0.26, 0.09, 0.14, [20, 13, 8], 0.75);
  }
  c.fillStyle = "#0e0906";
  c.beginPath();
  c.moveTo(x * CELL, (y + 0.17 * s) * CELL);
  c.lineTo((x - 0.06 * s) * CELL, (y + 0.31 * s) * CELL);
  c.lineTo((x + 0.06 * s) * CELL, (y + 0.31 * s) * CELL);
  c.fill();
  for (let i = -4; i <= 4; i++) {
    c.fillStyle = rgb([176 - 14 * Math.max(0, i), 154 - 14 * Math.max(0, i), 108 - 12 * Math.max(0, i)]);
    c.fillRect((x + (i * 0.048 - 0.02) * s) * CELL, (y + 0.38 * s) * CELL, 0.04 * s * CELL, 0.085 * s * CELL);
    if (i !== 2) c.fillRect((x + (i * 0.046 - 0.018) * s) * CELL, (y + 0.475 * s) * CELL, 0.036 * s * CELL, 0.06 * s * CELL);
  }
  pen(c, [[x - 0.05 * s, y - 0.38 * s], [x + 0.02 * s, y - 0.25 * s], [x - 0.02 * s, y - 0.18 * s], [x + 0.06 * s, y - 0.08 * s]], 1.2, "rgba(30,20,10,0.7)");
}

const PRINTS: ((c: Ctx) => void)[] = [
  // A skull, a candle just gone out, and fruit left too long.
  (c) => {
    const base = sheet();
    const n = noise();
    wash(base, (x, y) => (y < 0.66 ? blend([38, 30, 22], [9, 7, 6], clamp(Math.hypot(x - 0.3, y - 0.3) * 1.5 + (n(x * 6, y * 6) - 0.5) * 0.3)) : blend([62, 40, 24], [12, 8, 6], clamp((y - 0.66) * 2.2 + x * 0.5))));
    base.fillStyle = "#3d241c";
    base.beginPath();
    for (const [x, y] of [[0.06, 0.78], [0.5, 0.74], [0.58, 0.84], [0.1, 0.9]]) base.lineTo(x * CELL, y * CELL);
    base.fill();
    base.fillStyle = "#9a8658";
    base.fillRect(0.09 * CELL, 0.84 * CELL, 0.46 * CELL, 0.035 * CELL);
    skull(base, 0.36, 0.55, 0.4);
    base.fillStyle = "#b3a06c";
    base.fillRect(0.69 * CELL, 0.4 * CELL, 0.05 * CELL, 0.34 * CELL);
    soft(base, 0.74, 0.58, 0.03, 0.2, [20, 12, 6], 0.8);
    soft(base, 0.715, 0.74, 0.1, 0.03, [120, 92, 44], 0.95);
    for (let i = 0; i < 6; i++) pen(base, [[0.695 + i * 0.008, 0.4], [0.69 + i * 0.009, rand(0.46, 0.6)]], rand(2, 5), "#beac78");
    pen(base, [[0.714, 0.4], [0.712, 0.372]], 2, "#0a0806");
    soft(base, 0.712, 0.372, 0.008, 0.008, [226, 92, 30], 1);
    pen(base, [[0.712, 0.365], [0.73, 0.3], [0.69, 0.22], [0.74, 0.14], [0.71, 0.04]], 5, "rgba(150,144,130,0.22)");
    for (const [x, y, r, color] of [[0.84, 0.76, 0.06, [92, 40, 24]], [0.92, 0.79, 0.05, [104, 92, 34]], [0.6, 0.83, 0.045, [70, 26, 34]]] as [number, number, number, Vec3][]) {
      soft(base, x + 0.01, y + r, r * 1.5, r * 0.4, [4, 2, 2], 0.8);
      base.fillStyle = rgb(color);
      base.beginPath();
      base.arc(x * CELL, y * CELL, r * CELL, 0, 7);
      base.fill();
      soft(base, x - r * 0.35, y - r * 0.4, r * 0.6, r * 0.6, [226, 176, 110], 0.5);
      soft(base, x + r * 0.5, y + r * 0.3, r, r, [6, 4, 3], 0.85);
      soft(base, x, y + r * 0.2, r * 0.3, r * 0.22, [20, 14, 8], 0.9);
    }
    c.drawImage(base.canvas, 0, 0);
    paint(base, c, [BROAD[1], ...FINE], (x, y) => n(x * 4, y * 4, 2) * 6);
    age(c, 0.15);
  },
  // Moths, pinned.
  (c) => {
    paper(c, "#c0b48e");
    moth(c, 0.5, 0.31, 0.46, [78, 56, 34], [156, 120, 72]);
    moth(c, 0.25, 0.69, 0.28, [52, 48, 44], [124, 116, 100]);
    moth(c, 0.75, 0.69, 0.28, [92, 44, 30], [168, 108, 62]);
    c.textAlign = "center";
    for (const [x, y, text] of [[0.5, 0.56, "Acherontia atropos"], [0.25, 0.9, "A. vigilans"], [0.75, 0.9, "found indoors"]] as const) {
      c.fillStyle = "#cfc4a0";
      c.fillRect((x - 0.15) * CELL, (y - 0.03) * CELL, 0.3 * CELL, 0.042 * CELL);
      c.fillStyle = INK;
      c.font = "italic 13px Georgia, serif";
      c.fillText(text, x * CELL, y * CELL);
    }
    glazed(c);
  },
  // A heart, from a book about them.
  (c) => {
    paper(c);
    const outline: [number, number][] = [[0.44, 0.3], [0.33, 0.33], [0.28, 0.45], [0.33, 0.6], [0.47, 0.76], [0.58, 0.7], [0.68, 0.55], [0.68, 0.42], [0.6, 0.33], [0.5, 0.31], [0.44, 0.3]];
    c.save();
    c.beginPath();
    outline.forEach(([x, y], i) => {
      if (i === 0) return c.moveTo(x * CELL, y * CELL);
      const [px, py] = outline[i - 1];
      c.quadraticCurveTo(px * CELL, py * CELL, ((px + x) / 2) * CELL, ((py + y) / 2) * CELL);
    });
    c.clip();
    soft(c, 0.46, 0.5, 0.3, 0.34, [112, 34, 26], 0.75);
    soft(c, 0.62, 0.6, 0.2, 0.26, [44, 12, 10], 0.75);
    for (let i = 0; i < 210; i++) {
      const t = i / 210;
      pen(c, [[0.24 + t * 0.2, 0.28 + t * 0.4], [0.4 + t * 0.15, 0.34 + t * 0.36], [0.5 + t * 0.25, 0.26 + t * 0.5]].map(([x, y]): [number, number] => [x + rand(-0.004, 0.004), y + rand(-0.004, 0.004)]), 0.5, `rgba(36,14,10,${rand(0.2, 0.6)})`);
    }
    c.restore();
    pen(c, outline, 2.2);
    for (const [points, width] of [
      [[[0.43, 0.31], [0.41, 0.2], [0.47, 0.13], [0.58, 0.14], [0.62, 0.22], [0.6, 0.3]], 17], [[[0.5, 0.3], [0.5, 0.2], [0.62, 0.17], [0.72, 0.2]], 13], [[[0.37, 0.33], [0.34, 0.22], [0.35, 0.14]], 12],
    ] as [[number, number][], number][]) {
      pen(c, points, width + 4);
      pen(c, points, width, "#8d5a44");
      pen(c, points.map(([x, y]): [number, number] => [x - 0.008, y]), width * 0.3, "rgba(206,160,122,0.7)");
    }
    for (const points of [[[0.44, 0.36], [0.42, 0.48], [0.47, 0.6], [0.48, 0.72]], [[0.43, 0.46], [0.36, 0.52], [0.35, 0.6]], [[0.46, 0.56], [0.55, 0.6], [0.58, 0.68]], [[0.52, 0.36], [0.6, 0.44], [0.64, 0.56]]] as [number, number][][]) pen(c, points, 2.4, "rgba(60,16,14,0.8)");
    c.font = "italic 13px Georgia, serif";
    c.fillStyle = INK;
    for (const [x, y, tx, ty, letter] of [[0.4, 0.42, 0.14, 0.38, "a"], [0.62, 0.5, 0.86, 0.46, "b"], [0.48, 0.7, 0.2, 0.74, "c"], [0.6, 0.2, 0.86, 0.16, "d"]] as const) {
      pen(c, [[x, y], [tx, ty]], 0.8);
      c.fillText(letter, (tx < 0.5 ? tx - 0.03 : tx + 0.015) * CELL, ty * CELL + 4);
    }
    write(c, "The Heart, as it is after Fright", 0.88, 18);
    write(c, "Plate XII", 0.94, 13, "");
    glazed(c);
  },
  // Nightshade.
  (c) => {
    paper(c, "#b9ad88");
    const green: Vec3[] = [[54, 62, 36], [70, 74, 42], [44, 50, 32]];
    const leafAt = (x: number, y: number, a: number, s: number) => {
      c.save();
      c.translate(x * CELL, y * CELL);
      c.rotate(a);
      c.fillStyle = rgb(pick(green), 0.9);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(s * 0.5 * CELL, -s * 0.3 * CELL, s * 0.45 * CELL, -s * 0.9 * CELL, 0, -s * 1.2 * CELL);
      c.bezierCurveTo(-s * 0.45 * CELL, -s * 0.9 * CELL, -s * 0.5 * CELL, -s * 0.3 * CELL, 0, 0);
      c.fill();
      c.strokeStyle = "rgba(20,24,12,0.6)";
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -s * 1.15 * CELL);
      for (let i = 1; i < 7; i++) for (const side of [-1, 1]) {
        c.moveTo(0, -s * 0.15 * i * CELL);
        c.lineTo(side * s * 0.3 * CELL * Math.sin((i / 7) * Math.PI), -s * (0.15 * i + 0.14) * CELL);
      }
      c.stroke();
      c.restore();
    };
    const stem: [number, number][] = [[0.5, 0.82], [0.48, 0.66], [0.52, 0.5], [0.47, 0.34], [0.5, 0.18]];
    pen(c, stem, 5, rgb([62, 60, 36]));
    for (let i = 0; i < 5; i++) pen(c, [[0.5, 0.81], [0.5 + rand(-0.12, 0.12), 0.84], [0.5 + rand(-0.2, 0.2), rand(0.85, 0.89)]], rand(1, 2.4), rgb([84, 66, 40]));
    for (const [x, y, a, s] of [[0.48, 0.66, -1.2, 0.19], [0.5, 0.58, 1.1, 0.2], [0.51, 0.48, -0.95, 0.16], [0.5, 0.42, 1.25, 0.15], [0.47, 0.34, -1, 0.13], [0.48, 0.3, 0.8, 0.12], [0.5, 0.19, -0.2, 0.1]]) leafAt(x, y, a, s);
    for (const [x, y, tx, ty] of [[0.49, 0.62, 0.36, 0.5], [0.51, 0.52, 0.66, 0.44], [0.48, 0.36, 0.38, 0.26], [0.49, 0.28, 0.6, 0.2]]) {
      pen(c, [[x, y], [(x + tx) / 2, y - 0.02], [tx, ty]], 1.6, rgb([62, 60, 36]));
      soft(c, tx, ty + 0.02, 0.026, 0.026, [12, 8, 16], 1);
      soft(c, tx, ty + 0.02, 0.022, 0.022, [18, 12, 24], 1);
      soft(c, tx - 0.007, ty + 0.012, 0.007, 0.007, [190, 184, 200], 0.9);
    }
    write(c, "Atropa belladonna", 0.94, 18);
    glazed(c);
  },
  // Cross-stitch, done by a child.
  (c) => {
    c.fillStyle = "#a69a78";
    c.fillRect(0, 0, CELL, CELL);
    const n = 76;
    const s = CELL / n;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const tone = rand(0.86, 1.06);
        c.fillStyle = rgb([158 * tone, 146 * tone, 112 * tone]);
        c.fillRect(i * s, j * s, s - 1, s - 1);
      }
    }
    const stitch = (i: number, j: number, color: Vec3) => {
      c.strokeStyle = rgb(blend(color, [0, 0, 0], rand(0, 0.25)));
      c.lineWidth = s * 0.34;
      c.lineCap = "round";
      for (const way of [0, 1]) {
        c.beginPath();
        c.moveTo((i + (way ? 0.1 : 0.9)) * s, (j + 0.1) * s);
        c.lineTo((i + (way ? 0.9 : 0.1)) * s, (j + 0.9) * s);
        c.stroke();
      }
    };
    const red: Vec3 = [104, 30, 26];
    const blue: Vec3 = [40, 48, 64];
    const black: Vec3 = [26, 22, 20];
    for (let i = 3; i < n - 3; i++) for (const j of [3, n - 4]) {
      stitch(i, j, i % 4 < 2 ? red : blue);
      stitch(j, i, i % 4 < 2 ? red : blue);
      if (i % 4 === 0) {
        stitch(i, j + (j < 9 ? 1 : -1), red);
        stitch(j + (j < 9 ? 1 : -1), i, red);
      }
    }
    for (const [text, y] of [["I AM GOOD", 10], ["I AM QUIET", 20], ["I STAY", 30], ["WHERE I AM", 40]] as const) {
      let at = Math.round((n - (text.length * 6 - 1)) / 2);
      for (const letter of text) {
        (LETTERS[letter] ?? []).forEach((row, j) => {
          for (let i = 0; i < 5; i++) if (row & (16 >> i)) stitch(at + i, y + j, black);
        });
        at += 6;
      }
    }
    // A house, a tree, and a family. The last of them wasn't finished.
    for (let j = 0; j < 8; j++) for (let i = 0; i < 11; i++) if (j > 3 || Math.abs(i - 5) <= j + 1) stitch(12 + i, 58 + j, j > 3 ? red : black);
    for (const [i, j] of [[15, 63], [19, 63], [17, 64], [17, 65]]) stitch(i, j, black);
    for (const [k, tall] of [[0, 8], [1, 7], [2, 5], [3, 9]]) {
      for (let j = 0; j < tall; j++) {
        if (k === 3 && j > 4) continue;
        stitch(36 + k * 8, 65 - j, k === 3 ? black : blue);
        if (j > 0 && j < tall - 2) for (const d of [-1, 1]) if (j < tall - 3 || k === 3) stitch(36 + k * 8 + d, 65 - j, k === 3 ? black : blue);
      }
    }
    pen(c, [[0.8, 0.81], [0.83, 0.86], [0.79, 0.9], [0.83, 0.94]], 1.4, "#1a1614");
    glazed(c);
  },
  // Cut from black paper, facing each other. There's a third, behind.
  (c) => {
    paper(c, "#c2b696");
    const cut = (x: number, way: number, s: number, hair: boolean, color: string) => {
      const points: [number, number][] = [[-0.02, -0.42], [0.1, -0.4], [0.17, -0.3], [0.18, -0.2], [0.2, -0.13], [0.265, -0.045], [0.215, -0.03], [0.22, 0.005], [0.205, 0.025], [0.225, 0.05], [0.19, 0.085], [0.2, 0.13], [0.15, 0.165], [0.06, 0.15], [0.03, 0.24], [0.12, 0.3], [0.26, 0.38], [0.3, 0.5], [-0.34, 0.5], [-0.26, 0.36], [-0.1, 0.28], [-0.13, 0.12], [-0.2, 0], [-0.22, -0.18], [-0.17, -0.33]];
      c.fillStyle = color;
      c.beginPath();
      const at = ([u, v]: [number, number]): [number, number] => [(x + way * u * s) * CELL, (0.5 + v * s) * CELL];
      points.forEach((p, i) => {
        const [ax, ay] = at(p);
        const [bx, by] = at(points[(i + 1) % points.length]);
        if (i === 0) c.moveTo((ax + bx) / 2, (ay + by) / 2);
        else c.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
      });
      c.fill();
      if (hair) {
        c.beginPath();
        c.ellipse((x - way * 0.19 * s) * CELL, (0.5 - 0.2 * s) * CELL, 0.13 * s * CELL, 0.12 * s * CELL, 0, 0, 7);
        c.fill();
      }
    };
    c.strokeStyle = "rgba(60,44,22,0.6)";
    c.lineWidth = 1.4;
    for (const x of [0.28, 0.72]) {
      c.beginPath();
      c.ellipse(x * CELL, 0.5 * CELL, 0.2 * CELL, 0.33 * CELL, 0, 0, 7);
      c.stroke();
    }
    c.save();
    c.beginPath();
    c.ellipse(0.28 * CELL, 0.5 * CELL, 0.195 * CELL, 0.325 * CELL, 0, 0, 7);
    c.ellipse(0.72 * CELL, 0.5 * CELL, 0.195 * CELL, 0.325 * CELL, 0, 0, 7);
    c.clip();
    cut(0.66, -1, 0.74, false, "rgba(60,48,32,0.35)");
    cut(0.26, 1, 0.62, false, "#14110f");
    cut(0.74, -1, 0.62, true, "#14110f");
    c.restore();
    glazed(c);
  },
  // Everybody who worked here, outside, and they all kept still but one.
  (c) => {
    wash(c, (x, y) => {
      const v = 0.45 + 0.3 * Math.exp(-(((x - 0.5) / 0.5) ** 2) - ((y - 0.4) / 0.5) ** 2) - (y > 0.8 ? 0.12 : 0);
      return [196 * v, 168 * v, 122 * v];
    });
    c.fillStyle = "rgba(48,36,22,0.6)";
    c.fillRect(0.06 * CELL, 0.06 * CELL, 0.88 * CELL, 0.56 * CELL);
    c.fillStyle = "rgba(16,11,7,0.85)";
    for (const x of [0.14, 0.34, 0.6, 0.78]) c.fillRect(x * CELL, 0.12 * CELL, 0.1 * CELL, 0.2 * CELL);
    c.fillRect(0.45 * CELL, 0.14 * CELL, 0.12 * CELL, 0.48 * CELL);
    // At one of the windows.
    soft(c, 0.655, 0.2, 0.022, 0.034, [168, 148, 112], 0.75);
    soft(c, 0.647, 0.198, 0.006, 0.006, [12, 8, 5], 1);
    soft(c, 0.663, 0.198, 0.006, 0.006, [12, 8, 5], 1);
    c.filter = "blur(0.8px)";
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 6 - row; i++) {
        const [x, y] = [0.15 + (i + row * 0.5) * 0.14 + rand(-0.01, 0.01), 0.44 + row * 0.14 + rand(-0.012, 0.012)];
        const dark = rand(18, 48);
        c.fillStyle = rgb([dark, dark * 0.8, dark * 0.6]);
        c.beginPath();
        c.moveTo(x * CELL, (y + 0.03) * CELL);
        c.bezierCurveTo((x + 0.075) * CELL, (y + 0.05) * CELL, (x + 0.075) * CELL, (y + 0.14) * CELL, (x + 0.06) * CELL, (y + 0.24) * CELL);
        c.lineTo((x + 0.085) * CELL, (y + 0.4) * CELL);
        c.lineTo((x - 0.085) * CELL, (y + 0.4) * CELL);
        c.lineTo((x - 0.06) * CELL, (y + 0.24) * CELL);
        c.bezierCurveTo((x - 0.075) * CELL, (y + 0.14) * CELL, (x - 0.075) * CELL, (y + 0.05) * CELL, x * CELL, (y + 0.03) * CELL);
        c.fill();
        const face = rand(150, 182);
        c.fillStyle = rgb([face, face * 0.86, face * 0.64]);
        const moved = row === 1 && i === 3;
        for (let k = 0; k < (moved ? 9 : 1); k++) {
          c.globalAlpha = moved ? 0.2 : 1;
          c.beginPath();
          c.ellipse((x + (moved ? (k - 4) * 0.008 : 0)) * CELL, y * CELL, 0.032 * CELL, 0.043 * CELL, 0, 0, 7);
          c.fill();
        }
        c.globalAlpha = 1;
        if (moved) continue;
        for (const side of [-1, 1]) soft(c, x + side * 0.012, y - 0.004, 0.009, 0.008, [20, 13, 8], 0.95);
        soft(c, x, y + 0.021, 0.013, 0.004, [40, 24, 14], 0.8);
        soft(c, x, y - 0.034, 0.036, 0.022, [24, 17, 11], 0.95);
        if (i % 2) {
          c.fillStyle = "rgba(190,172,136,0.9)";
          c.fillRect((x - 0.028) * CELL, (y + 0.1) * CELL, 0.056 * CELL, 0.2 * CELL);
        }
      }
    }
    c.filter = "none";
    for (let i = 0; i < 5000; i++) {
      c.fillStyle = `rgba(${pick(["20,12,6", "214,190,146"])},${rand(0.02, 0.12)})`;
      c.fillRect(rand(0, CELL), rand(0, CELL), 1.4, 1.4);
    }
    age(c, 0.1);
    // Scratched off the plate.
    for (let i = 0; i < 26; i++) pen(c, [[0.57 + rand(-0.035, 0.035), 0.58 + rand(-0.045, 0.045)], [0.57 + rand(-0.035, 0.035), 0.58 + rand(-0.045, 0.045)]], rand(0.8, 1.8), "rgba(206,188,150,0.7)");
  },
  // A wreath. It's made of hair, as they were.
  (c) => {
    c.fillStyle = "#2b2420";
    c.fillRect(0, 0, CELL, CELL);
    soft(c, 0.5, 0.5, 0.6, 0.6, [74, 62, 50], 0.8);
    const tones: Vec3[] = [[52, 34, 20], [92, 64, 34], [30, 22, 16], [120, 104, 78], [150, 144, 132]];
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 1.82 + Math.PI * 0.59;
      const [x, y] = [0.5 + Math.cos(a) * 0.29, 0.5 + Math.sin(a) * 0.32];
      const tone = pick(tones);
      for (let p = 0; p < 6; p++) {
        const b = (p / 6) * 6.28 + a;
        for (let k = 0; k < 5; k++) {
          const r = 0.03 + k * 0.007;
          pen(c, [[x, y], [x + Math.cos(b - 0.5) * r, y + Math.sin(b - 0.5) * r], [x + Math.cos(b) * r * 1.5, y + Math.sin(b) * r * 1.5], [x + Math.cos(b + 0.5) * r, y + Math.sin(b + 0.5) * r], [x, y]], 0.8, rgb(blend(tone, [0, 0, 0], rand(0, 0.4)), 0.9));
        }
      }
      soft(c, x, y, 0.009, 0.009, i % 5 ? [170, 152, 108] : [104, 22, 20], 1);
    }
    for (let i = 0; i < 60; i++) pen(c, [[0.5 + rand(-0.1, 0.1), 0.82], [0.5 + rand(-0.14, 0.14), 0.88], [0.5 + rand(-0.06, 0.06), rand(0.9, 0.97)]], 0.8, rgb(pick(tones), 0.8));
    c.textAlign = "center";
    c.fillStyle = "rgba(190,176,140,0.85)";
    c.font = "italic 24px Georgia, serif";
    c.fillText("All of us", CELL / 2, CELL * 0.5);
    c.font = "italic 15px Georgia, serif";
    c.fillText("and room for more", CELL / 2, CELL * 0.56);
    glazed(c);
  },
];
export const PRINT_COUNT = PRINTS.length;

export function print(which: number): Ctx {
  const c = sheet();
  PRINTS[which](c);
  return c;
}
