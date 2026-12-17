// Builders of OBJ text for the tests and the corpus of the OBJ reader. They use no code of src/.
import { BOX_INDICES, boxVertices } from "./mesh-files.ts";

/** The six faces of a box with the vertex number x + 2y + 4z, each with four corners that turn outward. */
export const BOX_QUADS = [
  [0, 2, 3, 1],
  [4, 5, 7, 6],
  [0, 1, 5, 4],
  [2, 6, 7, 3],
  [0, 4, 6, 2],
  [1, 3, 7, 5],
];

/** The `v` lines of a box. */
export function objVertices(size: [number, number, number], origin: [number, number, number] = [0, 0, 0], eol = "\n"): string {
  const v = boxVertices(size, origin);
  let out = "";
  for (let i = 0; i < 8; i++) out += `v ${v[3 * i]} ${v[3 * i + 1]} ${v[3 * i + 2]}${eol}`;
  return out;
}

/** The `f` lines of a box with 12 triangles. `base` is the number of vertices before the box in the file. */
export function objTriangles(base = 0, eol = "\n"): string {
  let out = "";
  for (let t = 0; t < BOX_INDICES.length; t += 3) out += `f ${BOX_INDICES.slice(t, t + 3).map((i) => i + 1 + base).join(" ")}${eol}`;
  return out;
}

/** The `f` lines of a box with 6 faces of four corners. Each reference has the form that `form` gives from the index. */
export function objQuads(base = 0, form: (index: number) => string = String, eol = "\n"): string {
  return BOX_QUADS.map((quad) => `f ${quad.map((i) => form(i + 1 + base)).join(" ")}${eol}`).join("");
}

/** A box as OBJ text with 12 triangles. */
export function boxObj(size: [number, number, number] = [10, 20, 30], origin: [number, number, number] = [0, 0, 0]): string {
  return objVertices(size, origin) + objTriangles();
}

/** The triangles of meshes as lists of nine coordinates, in the order of the meshes. */
export function trianglesOf(meshes: { positions: Float32Array; indices: Uint32Array }[]): number[][] {
  const out: number[][] = [];
  for (const { positions, indices } of meshes) {
    for (let t = 0; t < indices.length; t += 3) {
      out.push([0, 1, 2].flatMap((k) => [...positions.subarray(indices[t + k]! * 3, indices[t + k]! * 3 + 3)]));
    }
  }
  return out;
}
