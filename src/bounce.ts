import { Color3, Effect, Matrix, Ray, SpotLight, Vector3, VertexBuffer, type AbstractMesh, type UniformBuffer } from "./babylon";

/**
 * Light the flashlight sends back off what it's on. The spot where the beam lands becomes a dim, matt source of the colour of
 * what it landed on: a red rug throws red onto the walls round it, the wall behind them catches some of a wall in front, and
 * nothing is lit from the far side of the surface or outside its room. It used to be the scene's ambient light turned up, the
 * same everywhere in the house however near or far the beam was.
 *
 * It isn't a light of its own. A door is already lit by nine, ten with another officer, and with Babylon's two blocks of its
 * own that's every one a shader is promised (12). So it rides on the flashlight's own block: four more values, which every
 * spot light carries and only the flashlight sets.
 */
/** How far from the spot it reaches, and how near it stays soft rather than climbing. In metres. */
const REACH = 6;
const SOFT = 1.5;
/**
 * What has come back goes on off the room's other surfaces and lights all of it a little, the wall round the spot too, which
 * the first bounce can't: it's flat. How much of the first, and how far it stays even. Only indoors: outside it has nowhere
 * to go.
 */
const AGAIN = 0.14;
const AGAIN_REACH = 3;
const FIELDS =["vBounceAt", "vBounceColor", "vBounceLow", "vBounceHigh"];

{
  const { IncludesShadersStore: includes } = Effect;
  const END = "vec4 shadowsInfo;vec2 depthValues;} light{X};";
  const FALLOFF = "uniform vec4 vLightDirection{X};uniform vec4 vLightFalloff{X};";
  const blocks = ["lightUboDeclaration", "lightVxUboDeclaration"];
  const loose = ["lightFragmentDeclaration", "lightVxFragmentDeclaration"];
  const fragment = includes.lightFragment;
  const end = fragment.trimEnd().lastIndexOf("#endif");
  if (blocks.every((n) => includes[n]?.includes(END)) && loose.every((n) => includes[n]?.includes(FALLOFF)) && end > 0 && fragment.includes("diffuseBase+=")) {
    // In the same place in the vertex and the fragment shader: a block declared two ways doesn't link.
    for (const n of blocks)
      includes[n] = includes[n].replace(END, `vec4 shadowsInfo;vec2 depthValues;\n#ifdef SPOTLIGHT{X}\n${FIELDS.map((f) => `vec4 ${f};`).join("")}\n#endif\n} light{X};`);
    for (const n of loose) includes[n] = includes[n].replace(FALLOFF, FALLOFF + FIELDS.map((f) => `uniform vec4 ${f}{X};`).join(""));
    const f = (n: number) => n.toFixed(4);
    includes.lightFragment =
      fragment.slice(0, end) +
      "#if defined(SPOTLIGHT{X}) && !defined(PBR) && !defined(SHADOWONLY)\n" +
      `{vec4 bounced=light{X}.vBounceColor;if(bounced.a>0.&&all(greaterThan(vPositionW,light{X}.vBounceLow.xyz))&&all(lessThan(vPositionW,light{X}.vBounceHigh.xyz))){` +
      `vec3 toSpot=light{X}.vBounceAt.xyz-vPositionW;float far2=dot(toSpot,toSpot);vec3 l=toSpot*inversesqrt(max(far2,0.0001));` +
      `vec3 facing=vec3(light{X}.vBounceAt.w,light{X}.vBounceLow.w,light{X}.vBounceHigh.w);float edge=max(0.,1.-far2/${f(REACH ** 2)});` +
      // Leaving the surface as a matt one does, most straight out of it and none along it, so not onto itself.
      `diffuseBase+=bounced.rgb*max(0.,-dot(facing,l))*max(0.,dot(normalW,l))*edge*edge/(1.+far2/${f(SOFT ** 2)});` +
      // And on again, off the rest of a room, onto everything in it: the spot's own wall included, more toward it.
      `if(bounced.a>0.75)diffuseBase+=bounced.rgb*${f(AGAIN)}*edge*(0.5+0.5*max(0.,dot(normalW,l)))/(1.+far2/${f(AGAIN_REACH ** 2)});}}\n` +
      "#endif\n" +
      fragment.slice(end);

    type Laid = { _uniformBuffer: UniformBuffer; _buildUniformLayout(): void; transferToEffect(effect: unknown, index: string): unknown };
    const spot = SpotLight.prototype as unknown as Laid;
    const lay = spot._buildUniformLayout;
    // Added last, as they're declared, just before Babylon makes the block.
    spot._buildUniformLayout = function (this: Laid) {
      const ubo = this._uniformBuffer;
      const create = ubo.create;
      ubo.create = () => {
        for (const field of FIELDS) ubo.addUniform(field, 4);
        ubo.create = create;
        create.call(ubo);
      };
      lay.call(this);
    };
    const transfer = spot.transferToEffect;
    spot.transferToEffect = function (this: Laid, effect: unknown, index: string) {
      transfer.call(this, effect, index);
      const bounce = bounces.get(this as unknown as SpotLight);
      if (bounce) {
        const { at, facing, low, high, isIndoors, power } = bounce;
        const color = bounce.color.scale(power);
        const ubo = this._uniformBuffer;
        ubo.updateFloat4("vBounceAt", at.x, at.y, at.z, facing.x, index);
        ubo.updateFloat4("vBounceColor", color.r, color.g, color.b, color.r + color.g + color.b > 0.0005 ? (isIndoors ? 1 : 0.5) : 0, index);
        ubo.updateFloat4("vBounceLow", low.x, low.y, low.z, facing.y, index);
        ubo.updateFloat4("vBounceHigh", high.x, high.y, high.z, facing.z, index);
      }
      return this;
    };
  } else console.warn("Babylon's shader has changed, so the flashlight's light doesn't come back off what it's on");
}

/** Where its light comes back from, what colour and how much, and the space it's in. */
export class Bounce {
  readonly at = new Vector3();
  /** The way the surface faces, toward whoever lit it. */
  readonly facing = new Vector3(0, 1, 0);
  readonly color = new Color3();
  readonly low = new Vector3();
  readonly high = new Vector3();
  isIndoors = false;
  /** How bright its flashlight is just now, 0..1: at once, so it goes out with the beam. */
  power = 1;
}

const bounces = new Map<SpotLight, Bounce>();

/** Gives a spot light light that comes back off what it lands on, set by whoever aims it. */
export function bounceOf(light: SpotLight) {
  const bounce = new Bounce();
  bounces.set(light, bounce);
  return bounce;
}

// ---- What the beam is on ----

/** Above this many triangles a mesh is looked through by `Cells`, not one triangle after another. */
const MANY = 1500;
const CELL = 0.4;
/** At most this many cells across, however big: the yard is one mesh. */
const MOST_CELLS = 48;

/** A mesh's triangles sorted into a grid, in its own space, so that only those near where something is looked for are. */
class Cells {
  readonly cells = new Map<number, number[]>();
  readonly seen: Uint32Array;
  ask = 0;
  readonly min: Vector3;
  readonly across: [number, number, number];
  readonly size: number[];

  constructor(
    readonly positions: ArrayLike<number>,
    readonly indices: ArrayLike<number>,
  ) {
    const { min, max } = bounds(positions);
    this.min = min;
    this.size = [0, 1, 2].map((i) => Math.max(CELL, (max.asArray()[i] - min.asArray()[i]) / MOST_CELLS));
    this.across = [0, 1, 2].map((i) => Math.max(1, Math.ceil((max.asArray()[i] - min.asArray()[i]) / this.size[i]))) as [number, number, number];
    this.seen = new Uint32Array(indices.length / 3);
    const lo = [0, 0, 0];
    const hi = [0, 0, 0];
    let t = 0;
    const put = (key: number) => {
      const list = this.cells.get(key);
      if (list) list.push(t);
      else this.cells.set(key, [t]);
    };
    for (; t < indices.length / 3; t++) {
      const [a, b, c] = [indices[t * 3] * 3, indices[t * 3 + 1] * 3, indices[t * 3 + 2] * 3];
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(positions[a + i], positions[b + i], positions[c + i]);
        hi[i] = Math.max(positions[a + i], positions[b + i], positions[c + i]);
      }
      this.each(lo, hi, put);
    }
  }

  /** Every cell that a box in its space covers. */
  each(lo: number[], hi: number[], use: (key: number) => void) {
    const { min: m, size, across } = this;
    const cell = (v: number, from: number, i: number) => Math.min(across[i] - 1, Math.max(0, Math.floor((v - from) / size[i])));
    const [x1, x2] = [cell(lo[0], m.x, 0), cell(hi[0], m.x, 0)];
    const [y1, y2] = [cell(lo[1], m.y, 1), cell(hi[1], m.y, 1)];
    const [z1, z2] = [cell(lo[2], m.z, 2), cell(hi[2], m.z, 2)];
    for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) for (let z = z1; z <= z2; z++) use((x * across[1] + y) * across[2] + z);
  }
}

function bounds(positions: ArrayLike<number>) {
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  for (let i = 0; i < positions.length; i += 3) {
    min.minimizeInPlaceFromFloats(positions[i], positions[i + 1], positions[i + 2]);
    max.maximizeInPlaceFromFloats(positions[i], positions[i + 1], positions[i + 2]);
  }
  return { min, max };
}

const cellsOf = new WeakMap<AbstractMesh, Cells | null>();
const toLocal = new Matrix();
const corners = [new Vector3(), new Vector3(), new Vector3()];

export interface Landing {
  mesh: AbstractMesh;
  /** Which of its triangles. */
  face: number;
  point: Vector3;
  /** The way the triangle faces, in the world, made to face back along the ray. */
  facing: Vector3;
}

/**
 * The first of these met along a stretch of a line, triangle by triangle: from `near` to `far` metres along it. Big meshes are
 * only looked at near the stretch, so it's quick wherever it is, as long as the stretch is short.
 */
export function landingOn(ray: Ray, near: number, far: number, meshes: AbstractMesh[], isWanted: (m: AbstractMesh) => boolean): Landing | null {
  const from = ray.origin.add(ray.direction.scale(near));
  const to = ray.origin.add(ray.direction.scale(far));
  const lo = Vector3.Minimize(from, to);
  const hi = Vector3.Maximize(from, to);
  let best: { mesh: AbstractMesh; face: number; distance: number } | null = null;
  for (const mesh of meshes) {
    const box = mesh.getBoundingInfo().boundingBox;
    // A thin instance's mesh is looked through as its own shape alone, where it's never drawn: the yard's stand in the front door.
    if (mesh.hasThinInstances || !box.intersectsMinMax(lo, hi) || !isWanted(mesh)) continue;
    const found = meetMesh(mesh, from, to);
    if (found && (!best || found.distance < best.distance)) best = { mesh, ...found };
  }
  if (!best) return null;
  // The triangle in the world, for its facing.
  const { mesh, face } = best;
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  const indices = mesh.getIndices()!;
  const world = mesh.getWorldMatrix();
  for (let k = 0; k < 3; k++) Vector3.TransformCoordinatesFromFloatsToRef(positions[indices[face * 3 + k] * 3], positions[indices[face * 3 + k] * 3 + 1], positions[indices[face * 3 + k] * 3 + 2], world, corners[k]);
  const facing = Vector3.Cross(corners[1].subtract(corners[0]), corners[2].subtract(corners[0])).normalize();
  if (Vector3.Dot(facing, ray.direction) > 0) facing.negateInPlace();
  const length = Vector3.Distance(from, to);
  return { mesh, face, point: from.add(to.subtract(from).scale(best.distance / length)), facing };
}

/** Where a straight stretch first meets a mesh: which triangle, and how far along, in world metres from its start. */
function meetMesh(mesh: AbstractMesh, from: Vector3, to: Vector3) {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  const indices = mesh.getIndices();
  if (!positions || !indices || indices.length < 3) return null;
  mesh.computeWorldMatrix().invertToRef(toLocal);
  const a = Vector3.TransformCoordinates(from, toLocal);
  const b = Vector3.TransformCoordinates(to, toLocal);
  const span = Vector3.Distance(a, b);
  if (span < 1e-6) return null;
  const local = new Ray(a, b.subtract(a).scaleInPlace(1 / span), span);
  const worldSpan = Vector3.Distance(from, to);
  let best: { face: number; distance: number } | null = null;
  const test = (t: number) => {
    for (let k = 0; k < 3; k++) corners[k].fromArray(positions, indices[t * 3 + k] * 3);
    const hit = local.intersectsTriangle(corners[0], corners[1], corners[2]);
    if (hit && (!best || hit.distance < best.distance)) best = { face: t, distance: hit.distance };
  };
  const triangles = indices.length / 3;
  if (triangles <= MANY) for (let t = 0; t < triangles; t++) test(t);
  // One that changes shape would be looked through as it was.
  else if (!mesh.getVertexBuffer(VertexBuffer.PositionKind)?.isUpdatable()) {
    let cells = cellsOf.get(mesh);
    if (cells === undefined) cellsOf.set(mesh, (cells = new Cells(positions, indices)));
    if (cells) {
      const ask = ++cells.ask;
      cells.each(Vector3.Minimize(a, b).asArray(), Vector3.Maximize(a, b).asArray(), (key) => {
        for (const t of cells.cells.get(key) ?? []) {
          if (cells.seen[t] === ask) continue;
          cells.seen[t] = ask;
          test(t);
        }
      });
    }
  }
  const found = best as { face: number; distance: number } | null;
  return found && { face: found.face, distance: (found.distance / span) * worldSpan };
}

/** Sorts the big meshes' triangles while loading, not the first time the beam is on each. */
export function prepareLandings(meshes: AbstractMesh[]) {
  for (const mesh of meshes) {
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
    const indices = mesh.getIndices();
    if (!positions || !indices || indices.length / 3 <= MANY || mesh.hasThinInstances || cellsOf.has(mesh) || mesh.getVertexBuffer(VertexBuffer.PositionKind)?.isUpdatable()) continue;
    cellsOf.set(mesh, new Cells(positions, indices));
  }
}
