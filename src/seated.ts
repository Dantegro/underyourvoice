import { Mesh, Vector3, VertexBuffer } from "./babylon";
import { blend, sculpt, type Field } from "./sculpt";

type Vec = [number, number, number];
type Scene = Mesh["_scene"];
type Part = { field: Field; color: Vec };

const SHIRT: Vec = [0.11, 0.12, 0.17];
const TROUSERS: Vec = [0.07, 0.075, 0.1];
const LEATHER: Vec = [0.06, 0.045, 0.035];
const BRASS: Vec = [0.3, 0.24, 0.11];
const HAIR: Vec = [0.07, 0.055, 0.045];
const SKIN: Vec = [0.36, 0.25, 0.19];
const SHADOWED: Vec = [0.13, 0.085, 0.065];
/** A beard going grey, so it's told from the dark round it. */
const BEARD: Vec = [0.19, 0.155, 0.13];
/** A shut lid in the brow's shade: darker, the eyes were two holes from the seat. */
const LID: Vec = [0.23, 0.155, 0.12];
const LIPS: Vec = [0.29, 0.185, 0.15];

/** Egg-shaped: near enough to how far off it is, close to. */
const egg = (c: Vec, r: Vec): Field => {
  const least = Math.min(...r);
  return (p) => (Math.hypot((p.x - c[0]) / r[0], (p.y - c[1]) / r[1], (p.z - c[2]) / r[2]) - 1) * least;
};
/** A limb: round, from one end to the other, this thick at each. */
const limb = (a: Vec, b: Vec, thick: number, thin = thick): Field => {
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = bx * bx + by * by + bz * bz;
  return (p) => {
    const [ax, ay, az] = [p.x - a[0], p.y - a[1], p.z - a[2]];
    const t = Math.min(1, Math.max(0, (ax * bx + ay * by + az * bz) / long));
    return Math.hypot(ax - bx * t, ay - by * t, az - bz * t) - (thick + (thin - thick) * t);
  };
};
/** Hollowed where `hole` is, with a soft lip. */
const hollowed = (field: Field, hole: Field, over: number): Field => (p) => {
  const [a, b] = [field(p), -hole(p)];
  const near = Math.max(0, over - Math.abs(a - b)) / over;
  return Math.max(a, b) + (near * near * over) / 4;
};
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

interface Shape {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: number[];
}
const made = new Map<string, Shape>();

function shaped(scene: Scene, key: string, parts: Part[], over: number, from: Vec, to: Vec, cell: number, holes: Field[] = []): Shape {
  const kept = made.get(key);
  if (kept) return kept;
  let field = blend(parts.map((part) => part.field), over);
  for (const hole of holes) field = hollowed(field, hole, over);
  // Each place is the colour of whatever part it's nearest, and dark down in a hollow.
  const paint = (p: Vector3): Vec => {
    if (holes.some((hole) => hole(p) < 0.004)) return SHADOWED;
    let [best, color] = [Infinity, parts[0].color];
    for (const part of parts) {
      const d = part.field(p);
      if (d < best) [best, color] = [d, part.color];
    }
    return color;
  };
  const mesh = sculpt(scene, key, field, new Vector3(...from), new Vector3(...to), cell, paint);
  const shape = {
    positions: new Float32Array(mesh.getVerticesData(VertexBuffer.PositionKind)!),
    normals: new Float32Array(mesh.getVerticesData(VertexBuffer.NormalKind)!),
    colors: new Float32Array(mesh.getVerticesData(VertexBuffer.ColorKind)!),
    indices: [...mesh.getIndices()!],
  };
  mesh.dispose();
  made.set(key, shape);
  return shape;
}

/**
 * An officer sat in a car seat, facing +z, the seat's middle at nothing across and along and the car's floor at 0.3 up
 * (`cabin.ts`): a shirt belted over trousers, shoulders, arms to the wheel or hands on their knees. One skin, sculpted
 * (`sculpt.ts`), where it was balls and tubes that read as a sack. Made once, and the same for everybody sat in one.
 */
export function seatedBody(scene: Scene, isDriving: boolean) {
  // Gloved, as a deputy on nights often is: bare, the hands were what the terminal lit most, and the least like hands of
  // anything in the car.
  const HAND = LEATHER;
  const parts: Part[] = [
    { field: egg([0, 0.66, -0.15], [0.175, 0.1, 0.14]), color: TROUSERS },
    { field: egg([0, 0.725, -0.16], [0.176, 0.026, 0.128]), color: LEATHER },
    { field: egg([0, 0.82, -0.17], [0.16, 0.15, 0.112]), color: SHIRT },
    { field: egg([0, 0.99, -0.185], [0.182, 0.15, 0.118]), color: SHIRT },
    { field: limb([-0.165, 1.1, -0.19], [0.165, 1.1, -0.19], 0.06), color: SHIRT },
    { field: limb([0, 1.12, -0.185], [0, 1.165, -0.18], 0.064, 0.058), color: SHIRT },
    { field: limb([0, 1.14, -0.185], [0, 1.23, -0.172], 0.046), color: SKIN },
    // A tie, a badge on the left of the chest, and a pocket's flap on the right.
    { field: limb([0, 1.11, -0.072], [0, 0.86, -0.056], 0.017, 0.022), color: TROUSERS },
    { field: egg([-0.092, 1.02, -0.072], [0.015, 0.019, 0.008]), color: BRASS },
    { field: egg([0.092, 1.03, -0.074], [0.04, 0.012, 0.01]), color: TROUSERS },
  ];
  for (const side of [-1, 1]) {
    const elbow: Vec = isDriving ? [side * 0.265, 0.85, 0.02] : [side * 0.25, 0.86, -0.04];
    const wrist: Vec = isDriving ? [side * 0.165, 1.03, 0.42] : [side * 0.135, 0.74, 0.16];
    const hand: Vec = isDriving ? [side * 0.152, 1.068, 0.495] : [side * 0.12, 0.73, 0.23];
    parts.push(
      { field: limb([side * 0.205, 1.085, -0.19], elbow, 0.06, 0.047), color: SHIRT },
      { field: limb(elbow, wrist, 0.047, 0.034), color: SHIRT },
      { field: limb(wrist, hand, 0.03, 0.034), color: HAND },
      // Fingers, closed over the wheel's rim or lying on a knee, and the thumb.
      { field: limb(add(hand, [side * -0.02, 0.012, 0.02]), add(hand, [side * 0.03, 0.012, 0.022]), 0.021), color: HAND },
      { field: limb(hand, add(hand, [side * -0.035, 0.01, -0.012]), 0.014, 0.011), color: HAND },
      { field: limb([side * 0.095, 0.64, -0.12], [side * 0.11, 0.665, 0.3], 0.084, 0.064), color: TROUSERS },
      { field: limb([side * 0.11, 0.665, 0.3], [side * 0.1, 0.4, 0.55], 0.062, 0.048), color: TROUSERS },
      { field: egg([side * 0.1, 0.37, 0.6], [0.05, 0.045, 0.1]), color: LEATHER },
    );
  }
  return shaped(scene, `seated-${isDriving}`, parts, 0.03, [-0.36, 0.3, -0.36], [0.36, 1.26, 0.74], 0.013);
}

/** Where the middle of their head is from the seat's, and where it turns about. */
const HEAD: Vec = [0, 1.275, -0.16];
export const NECK: Vec = [0, 1.2, -0.18];

/**
 * Their head, on its own so it can turn: a brow and eyebrows over lidded eyes, a short nose, full cheeks, a shut mouth and an ordinary jaw, ears, hair cut short
 * at the back, and a peaked cap whose peak keeps the eyes in its shadow. Features enough to be somebody in the light of a
 * dashboard, and none that would stand being looked at in daylight.
 */
export function seatedHead(scene: Scene) {
  const at = (x: number, y: number, z: number) => add(HEAD, [x, y, z]);
  const parts: Part[] = [
    // The skull, the face under it filled out to the cheeks, and a jaw no longer than a jaw is.
    { field: egg(at(0, 0.02, -0.005), [0.079, 0.094, 0.096]), color: SKIN },
    { field: egg(at(0, -0.032, 0.022), [0.07, 0.07, 0.076]), color: SKIN },
    { field: egg(at(0, -0.078, 0.046), [0.036, 0.024, 0.03]), color: SKIN },
    // A low brow and a short straight nose: heavier, either was a mask's.
    { field: limb(at(-0.036, 0.016, 0.076), at(0.036, 0.016, 0.076), 0.014), color: SKIN },
    { field: limb(at(0, 0.008, 0.088), at(0, -0.026, 0.106), 0.009, 0.013), color: SKIN },
    // The mouth is two lips a little darker than the skin, met, and a chin under them. Cut in, it was a hole.
    { field: egg(at(0, -0.053, 0.083), [0.017, 0.005, 0.009]), color: LIPS },
    { field: egg(at(0, -0.062, 0.081), [0.015, 0.005, 0.009]), color: LIPS },
    { field: egg(at(0, -0.084, 0.07), [0.02, 0.016, 0.016]), color: SKIN },
    // A full beard, short: bare, the face was a mask's, and more frightening than what's in the house (2026-12-09).
    { field: egg(at(0, -0.104, 0.062), [0.046, 0.042, 0.04]), color: BEARD },
    { field: egg(at(0, -0.074, 0.086), [0.019, 0.01, 0.011]), color: BEARD },
    // Hair at the back and over the ears, clear of the cheeks.
    { field: egg(at(0, 0.02, -0.05), [0.082, 0.062, 0.062]), color: HAIR },
    // The cap: its band, the crown wider than the band and higher in front, the peak, and the county's badge.
    { field: egg(at(0, 0.082, -0.005), [0.089, 0.03, 0.104]), color: LEATHER },
    { field: egg(at(0, 0.124, -0.014), [0.116, 0.033, 0.126]), color: SHIRT },
    { field: egg(at(0, 0.134, 0.05), [0.088, 0.036, 0.068]), color: SHIRT },
    { field: egg(at(0, 0.066, 0.112), [0.08, 0.009, 0.056]), color: LEATHER },
    { field: egg(at(0, 0.128, 0.112), [0.016, 0.02, 0.009]), color: BRASS },
  ];
  // Tufts along the beard's edge, from the sideburn round under the chin: smooth, it was a bib (2026-12-09).
  const TUFTS: Vec[] = [[0.08, -0.03, 0.016], [0.078, -0.062, 0.026], [0.066, -0.09, 0.038], [0.048, -0.114, 0.05], [0.026, -0.134, 0.058], [0.04, -0.1, 0.082], [0.058, -0.074, 0.06]];
  for (const side of [-1, 1]) {
    TUFTS.forEach(([x, y, z], i) => parts.push({ field: egg(at(side * x, y, z), [0.014 + (i % 3) * 0.002, 0.013 + ((i + 1) % 2) * 0.003, 0.014]), color: BEARD }));
  }
  parts.push({ field: egg(at(0, -0.142, 0.058), [0.018, 0.016, 0.016]), color: BEARD });
  const holes: Field[] = [];
  for (const side of [-1, 1]) {
    parts.push(
      { field: egg(at(side * 0.081, -0.012, -0.004), [0.012, 0.03, 0.02]), color: SKIN },
      // Eyebrows, and the eyes under them as a dark lid each: hollows there were a skull's.
      { field: limb(at(side * 0.018, 0.022, 0.088), at(side * 0.048, 0.02, 0.078), 0.004), color: BEARD },
      { field: egg(at(side * 0.033, 0.0, 0.08), [0.01, 0.0035, 0.006]), color: LID },
      // Down from the hair in front of the ear, along the jaw to the chin, and half a moustache.
      { field: limb(at(side * 0.074, 0.0, 0.012), at(side * 0.07, -0.048, 0.02), 0.017, 0.027), color: BEARD },
      { field: limb(at(side * 0.068, -0.054, 0.022), at(side * 0.022, -0.098, 0.064), 0.032, 0.036), color: BEARD },
      { field: limb(at(side * 0.004, -0.042, 0.093), at(side * 0.03, -0.054, 0.08), 0.0095, 0.0085), color: BEARD },
    );
  }
  return shaped(scene, "seated-head", parts, 0.012, add(HEAD, [-0.14, -0.14, -0.16]), add(HEAD, [0.14, 0.19, 0.19]), 0.005, holes);
}

const BLANKET: Vec = [0.21, 0.19, 0.15];

/**
 * Somebody small in the back as they're driven off (`Ride.leave`), under a blanket to the chin and asleep against the seat:
 * who was brought out, or what came out holding their coat. Never more than a shape: nobody that size is ever drawn in there.
 */
export function seatedSmall(scene: Scene) {
  const parts: Part[] = [
    { field: egg([0, 0.74, -0.14], [0.15, 0.2, 0.12]), color: BLANKET },
    { field: egg([0, 0.62, 0.02], [0.15, 0.085, 0.2]), color: BLANKET },
    { field: egg([0.025, 0.985, -0.16], [0.07, 0.08, 0.078]), color: SKIN },
    { field: egg([0.03, 1.005, -0.185], [0.077, 0.078, 0.072]), color: HAIR },
  ];
  return shaped(scene, "seated-small", parts, 0.03, [-0.3, 0.4, -0.36], [0.3, 1.2, 0.36], 0.013);
}

/** A mesh of one of them, moved to its seat: its colours are what each place is made of, for whoever lights it. */
export function seatedMesh(scene: Scene, name: string, shape: Shape, x: number, z: number) {
  const positions = new Float32Array(shape.positions);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] += x;
    positions[i + 2] += z;
  }
  const mesh = new Mesh(name, scene);
  mesh.setVerticesData(VertexBuffer.PositionKind, positions);
  mesh.setVerticesData(VertexBuffer.NormalKind, new Float32Array(shape.normals));
  mesh.setVerticesData(VertexBuffer.ColorKind, new Float32Array(shape.colors));
  mesh.setIndices(shape.indices);
  return mesh;
}
