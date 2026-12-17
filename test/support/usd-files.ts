// Builders of USD text files for the tests and the corpus of the USD reader. They write each character themselves
// and use no writer of src/, so a test of the reader does not trust the writer.
import { boxVertices } from "./mesh-files.ts";

/** The six faces of a box as quads, with the vertex number x + 2y + 4z. Each face turns outward. The fan of each quad gives BOX_INDICES. */
export const BOX_QUADS = [0, 2, 3, 1, 4, 5, 7, 6, 0, 1, 5, 4, 2, 6, 7, 3, 0, 4, 6, 2, 1, 3, 7, 5];

/** The stage data of a file in the frame of the mesh stage: millimetres with Z up. */
export const MM_Z = '(\n    metersPerUnit = 0.001\n    upAxis = "Z"\n)\n';

/** A USD text file: the header, the stage data and the prims. The default stage data is millimetres with Z up. */
export function usdaFile(prims: string, stage: string = MM_Z): string {
  return `#usda 1.0\n${stage}\n${prims}\n`;
}

/** The text of an array of tuples of three numbers. */
export function tuples(values: number[]): string {
  const items: string[] = [];
  for (let i = 0; i < values.length; i += 3) items.push(`(${values[i]}, ${values[i + 1]}, ${values[i + 2]})`);
  return `[${items.join(", ")}]`;
}

/** The text of one `Mesh` prim. The lines `more` come after the three arrays. */
export function meshPrim(name: string, points: number[], counts: number[], indices: number[], more: string[] = [], indent = ""): string {
  const lines = [`point3f[] points = ${tuples(points)}`, `int[] faceVertexCounts = [${counts.join(", ")}]`, `int[] faceVertexIndices = [${indices.join(", ")}]`, ...more];
  return [`${indent}def Mesh "${name}"`, `${indent}{`, ...lines.map((line) => `${indent}    ${line}`), `${indent}}`].join("\n");
}

/** The text of one `Xform` prim with property lines and child prims. */
export function xformPrim(name: string, lines: string[], children: string[] = [], indent = ""): string {
  return [`${indent}def Xform "${name}"`, `${indent}{`, ...lines.map((line) => `${indent}    ${line}`), ...children, `${indent}}`].join("\n");
}

/** The text of a `Mesh` prim that is a box of six quads. */
export function boxPrim(name: string, size: [number, number, number], more: string[] = [], indent = "", origin: [number, number, number] = [0, 0, 0]): string {
  return meshPrim(name, boxVertices(size, origin), [4, 4, 4, 4, 4, 4], BOX_QUADS, ['uniform token subdivisionScheme = "none"', ...more], indent);
}
