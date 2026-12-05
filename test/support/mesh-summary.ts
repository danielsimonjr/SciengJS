import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { InputType } from "../../src/types.ts";
import { readGlb } from "./glb-reader.ts";

const CORPUS = fileURLToPath(new URL("../corpus/", import.meta.url));

/** The samples of the mesh corpus: the name, the input type, the file under test/corpus and whether the source is bytes. */
export const MESH_SAMPLES: { name: string; type: InputType; path: string; binary: boolean }[] = [
  { name: "red_cube_blue_cylinder.step", type: "step", path: "mesh/red_cube_blue_cylinder.step", binary: true },
  { name: "cube-10x10mm.igs", type: "iges", path: "mesh/cube-10x10mm.igs", binary: true },
  { name: "cylinder1.brep", type: "brep", path: "mesh/cylinder1.brep", binary: true },
  { name: "cube-sphere.json", type: "cad", path: "cad/cube-sphere.json", binary: false },
  { name: "plate-bore.json", type: "cad", path: "cad/plate-bore.json", binary: false },
];

/** The source of a sample: bytes for a CAD file, text for a CAD document. */
export function meshSampleSource(sample: (typeof MESH_SAMPLES)[number]): string | Uint8Array {
  return sample.binary ? new Uint8Array(readFileSync(CORPUS + sample.path)) : readFileSync(CORPUS + sample.path, "utf8");
}

/** The facts of a glb that do not change with the byte layout: the counts, and the bounds in the units of the file. */
export interface GlbSummary {
  materials: number;
  primitives: number;
  triangles: number;
  /** The smallest corner of the bounds, rounded to 0.001. */
  min: number[];
  /** The largest corner of the bounds, rounded to 0.001. */
  max: number[];
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

/** Reads a glb with the independent reader of the tests and returns its summary. */
export function glbSummary(bytes: Uint8Array): GlbSummary {
  const doc = readGlb(bytes);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  for (const primitive of doc.primitives) {
    triangles += primitive.indices.length / 3;
    for (let i = 0; i < primitive.positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        const value = primitive.positions[i + axis]!;
        if (value < min[axis]!) min[axis] = value;
        if (value > max[axis]!) max[axis] = value;
      }
    }
  }
  return { materials: doc.materials.length, primitives: doc.primitives.length, triangles, min: min.map(round), max: max.map(round) };
}

/** The number of POLYLINE entities of a DXF text. */
export function dxfPolylines(dxf: Uint8Array): number {
  return new TextDecoder().decode(dxf).split(/\r?\n/).filter((line) => line.trim() === "POLYLINE").length;
}
