import { Vector3, VertexBuffer, type Scene } from "../babylon";
import type { Part } from "../glb";
import { sculpt, type Field } from "../sculpt";
import { simplify } from "./simplify";

/**
 * A model's part from a distance field: a skin over it, `cell` metres fine, cut down to as few triangles as keep it within
 * `within` metres of that, then each point put back onto the surface and given its normal, its texture place and its colour
 * with the shade of the hollows it's in.
 */
export function fromField(scene: Scene, finish: string, field: Field, paint: (p: Vector3) => number[], from: Vector3, to: Vector3, cell: number, within: number): Part {
  const mesh = sculpt(scene, "model", field, from, to, cell, () => [1, 1, 1]);
  const fine = mesh.getVerticesData(VertexBuffer.PositionKind)! as number[];
  const { positions, indices } = simplify(Array.from(fine), Array.from(mesh.getIndices()!), within);
  mesh.dispose();
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const p = new Vector3();
  const step = 0.0015;
  const slope = (x: number, y: number, z: number) => {
    const n = new Vector3(
      field(p.set(x + step, y, z)) - field(p.set(x - step, y, z)),
      field(p.set(x, y + step, z)) - field(p.set(x, y - step, z)),
      field(p.set(x, y, z + step)) - field(p.set(x, y, z - step)),
    );
    return n.normalize();
  };
  for (let i = 0; i < positions.length; i += 3) {
    let [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    let n = slope(x, y, z);
    // Onto the surface again, which the joining of points moved it a little off.
    const off = field(p.set(x, y, z));
    if (Math.abs(off) < within * 2) {
      [x, y, z] = [x - n.x * off, y - n.y * off, z - n.z * off];
      positions[i] = x;
      positions[i + 1] = y;
      positions[i + 2] = z;
      n = slope(x, y, z);
    }
    normals.push(n.x, n.y, n.z);
    // Laid on from whichever way it faces most, in metres, as the kit's boxes are.
    const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    uvs.push(...(ax >= ay && ax >= az ? [z, y] : ay >= az ? [x, z] : [x, y]));
    // How much open air there is around it: the closer anything is out along its normal, the less light gets in.
    let open = 1;
    // Not too far into a crease: a line of points there all but black drew a hard dark line along it.
    for (const [far, weight] of [[0.01, 0.3], [0.025, 0.3], [0.05, 0.2], [0.1, 0.1]]) {
      const d = field(p.set(x + n.x * far, y + n.y * far, z + n.z * far));
      open -= (weight * Math.max(0, far - d)) / far;
    }
    const shade = Math.max(0.45, open);
    const [r, g, b] = paint(new Vector3(x, y, z));
    colors.push(r * shade, g * shade, b * shade, 1);
  }
  return { finish, positions, normals, uvs, colors, indices };
}
