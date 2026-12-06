/**
 * The little of glTF that models made for the house need (`models.ts`): one mesh, a part for each finish it's drawn in, each
 * with its points, normals, texture places, colours and triangles. Written as a binary .glb that any tool can open, so that
 * models from elsewhere can come in the same way later. glTF is right-handed and Babylon left: z and the turn of each triangle
 * are flipped going out and back.
 */
export interface Part {
  finish: string;
  positions: number[];
  normals: number[];
  uvs: number[];
  /** Four to a point. */
  colors: number[];
  indices: number[];
}

const GLB = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const [FLOAT, UINT, UBYTE] = [5126, 5125, 5121];

const flipZ = (values: number[]) => values.map((v, i) => (i % 3 === 2 ? -v : v));
const turnOver = (indices: number[]) => indices.map((_, i) => indices[i - (i % 3) + [0, 2, 1][i % 3]]);

export function writeGlb(name: string, parts: Part[]) {
  const chunks: ArrayBuffer[] = [];
  const views: object[] = [];
  const accessors: object[] = [];
  let length = 0;
  const add = (data: Float32Array | Uint32Array | Uint8Array, type: string, count: number, bounds?: { min: number[]; max: number[] }) => {
    views.push({ buffer: 0, byteOffset: length, byteLength: data.byteLength });
    chunks.push(data.buffer as ArrayBuffer);
    length += data.byteLength;
    const componentType = data instanceof Float32Array ? FLOAT : data instanceof Uint32Array ? UINT : UBYTE;
    accessors.push({ bufferView: views.length - 1, componentType, count, type, ...(componentType === UBYTE ? { normalized: true } : {}), ...bounds });
    return accessors.length - 1;
  };
  const primitives = parts.map((part, material) => {
    const positions = flipZ(part.positions);
    const [min, max] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    positions.forEach((v, i) => {
      min[i % 3] = Math.min(min[i % 3], v);
      max[i % 3] = Math.max(max[i % 3], v);
    });
    const count = positions.length / 3;
    return {
      attributes: {
        POSITION: add(new Float32Array(positions), "VEC3", count, { min, max }),
        NORMAL: add(new Float32Array(flipZ(part.normals)), "VEC3", count),
        TEXCOORD_0: add(new Float32Array(part.uvs), "VEC2", count),
        // A byte each is as fine as shading needs, and a quarter of the size.
        COLOR_0: add(new Uint8Array(part.colors.map((c) => Math.round(Math.max(0, Math.min(1, c)) * 255))), "VEC4", count),
      },
      indices: add(new Uint32Array(turnOver(part.indices)), "SCALAR", part.indices.length),
      material,
    };
  });
  const json = {
    asset: { version: "2.0", generator: "ghost models.ts" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives }],
    materials: parts.map((p) => ({ name: p.finish, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.9 } })),
    buffers: [{ byteLength: length }],
    bufferViews: views,
    accessors,
  };
  let text = new TextEncoder().encode(JSON.stringify(json));
  if (text.length % 4) text = new Uint8Array([...text, ...new Array(4 - (text.length % 4)).fill(0x20)]);
  const out = new Uint8Array(12 + 8 + text.length + 8 + length);
  const view = new DataView(out.buffer);
  view.setUint32(0, GLB, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, out.length, true);
  view.setUint32(12, text.length, true);
  view.setUint32(16, JSON_CHUNK, true);
  out.set(text, 20);
  view.setUint32(20 + text.length, length, true);
  view.setUint32(24 + text.length, BIN_CHUNK, true);
  let at = 28 + text.length;
  for (const chunk of chunks) {
    out.set(new Uint8Array(chunk), at);
    at += chunk.byteLength;
  }
  return out;
}

/** Only what `writeGlb` writes. */
export function readGlb(bytes: ArrayBuffer): Part[] {
  const view = new DataView(bytes);
  if (view.getUint32(0, true) !== GLB) throw new Error("Not a .glb");
  const textLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, textLength)));
  const bin = 28 + textLength;
  const read = (index: number) => {
    const { bufferView, componentType, count, type } = json.accessors[index];
    const { byteOffset } = json.bufferViews[bufferView];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type as string]!;
    const at = bin + byteOffset;
    if (componentType === UBYTE) return Array.from(new Uint8Array(bytes, at, count * size), (b) => b / 255);
    return Array.from(componentType === FLOAT ? new Float32Array(bytes, at, count * size) : new Uint32Array(bytes, at, count * size));
  };
  return json.meshes[0].primitives.map((p: { attributes: Record<string, number>; indices: number; material: number }) => ({
    finish: json.materials[p.material].name,
    positions: flipZ(read(p.attributes.POSITION)),
    normals: flipZ(read(p.attributes.NORMAL)),
    uvs: read(p.attributes.TEXCOORD_0),
    colors: read(p.attributes.COLOR_0),
    indices: turnOver(read(p.indices)),
  }));
}
