// The parts for the tests of the edge pass of the drawing. Each part is a CAD document. The parts cover collinear
// edges of different faces, hidden edges under visible edges, turned parts, round holes and a profile with many points.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { CadDocument } from "../../src/mesh/cad-document.ts";

const corpus = (name: string): CadDocument =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../corpus/cad/${name}`, import.meta.url)), "utf8")) as CadDocument;

/** A star polygon with `points` corners, extruded by 5 mm. The radius alternates between 10 and 8. */
export function starPrism(points: number): CadDocument {
  const ring = Array.from({ length: points }, (_, i) => {
    const angle = (2 * Math.PI * i) / points;
    const radius = i % 2 === 0 ? 10 : 8;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  return { version: 1, model: { type: "extrude", height: 5, child: { type: "polygon", points: ring as [number, number][] } } };
}

const cube = (size: number | [number, number, number]) => ({ type: "cube" as const, size });
const at = (offset: [number, number, number], child: ReturnType<typeof cube>) => ({ type: "translate" as const, offset, child });

/** The named parts. */
export const EDGE_PARTS: { name: string; document: CadDocument }[] = [
  { name: "corpus cube-sphere", document: corpus("cube-sphere.json") },
  { name: "corpus plate-bore", document: corpus("plate-bore.json") },
  { name: "star prism of 60 points", document: starPrism(60) },
  {
    name: "two blocks that share collinear edges",
    document: { version: 1, model: { type: "union", children: [cube([10, 10, 10]), at([10, 0, 0], cube([10, 5, 5])), at([0, 10, 0], cube([5, 10, 5]))] } },
  },
  {
    name: "a block with a blind pocket and a through hole, seen with hidden edges",
    document: {
      version: 1,
      model: {
        type: "difference",
        children: [
          cube([20, 20, 10]),
          { type: "translate", offset: [5, 5, 5], child: cube([6, 6, 6]) },
          { type: "translate", offset: [14, 14, -1], child: { type: "cylinder", height: 12, radius: 2, segments: 16 } },
        ],
      },
    },
  },
  {
    name: "a turned block with a hole",
    document: {
      version: 1,
      model: {
        type: "rotate",
        angles: [20, 30, 40],
        child: { type: "difference", children: [cube(10), { type: "translate", offset: [5, 5, -1], child: { type: "cylinder", height: 12, radius: 1.5, segments: 24 } }] },
      },
    },
  },
  { name: "a sphere", document: { version: 1, model: { type: "sphere", radius: 6, segments: 16 } } },
  {
    name: "a hollow box",
    document: { version: 1, model: { type: "difference", children: [cube(10), at([2, 2, 2], cube(6))] } },
  },
];
