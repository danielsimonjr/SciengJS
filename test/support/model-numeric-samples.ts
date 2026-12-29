// Shared by the Bun test and a Node process. Each scale is in the units
// of the inputs, e.g. the longest cell edge for a Cartesian coordinate.
import { readFileSync } from "node:fs";
import { arrowHead } from "../../src/bpmn/svg.ts";
import { drawLayout } from "../../src/cmmn/di.ts";
import { readCmmn } from "../../src/cmmn/model.ts";
import { bulgeArc, ellipseCubics } from "../../src/dxf/geometry.ts";
import { STRETCHES, stretchOf } from "../../src/fits/stretch.ts";
import { lineMiddle, mercatorY, projectX } from "../../src/geojson/project.ts";
import { triangleNormal } from "../../src/mesh/edges.ts";
import { readPly } from "../../src/mesh/read-ply.ts";
import { expandUses } from "../../src/model/expand.ts";
import { readModel } from "../../src/model/reader.ts";
import { cellVectors } from "../../src/molecule/cell.ts";
import { readCif } from "../../src/molecule/read-cif.ts";
import { magnitudeOf, toDb, toPhase } from "../../src/plot/touchstone.ts";
import { STRETCH_WASM_MIN_PIXELS, stretchGreyPixels, stretchGreyPixelsJs } from "../../src/wasm/kernels.ts";
import { drawEdges } from "../../src/wavedrom/overlay.ts";

function rotation(): number[] {
  const scieng = { version: "0.1", minVersion: "0.1" };
  const vocabularies = { draw: { ...scieng, id: "draw", required: true } };
  const block = { type: "draw:block", id: "block", children: [{ type: "draw:line" }] };
  const use = { type: "core:use", ends: [{ ref: "block", role: "definition" }], transform: [{ type: "rotate", value: 37 }] };
  const root = { type: "draw:drawing", children: [block, use] };
  return expandUses(readModel(JSON.stringify({ scieng, vocabularies, root })))[0].matrix;
}

function crystalValues(): number[] {
  const source = readFileSync(new URL("../corpus/molecule/monoclinic.cif", import.meta.url), "utf8")
    .replace("_cell_angle_alpha 90", "_cell_angle_alpha 73.7")
    .replace("_cell_angle_gamma 90", "_cell_angle_gamma 82.3");
  const cif = readCif(source);
  const values = cif.atoms.flatMap(({ x, y, z }) => [x, y, z]);
  for (let i = 0; i < 244; i++) {
    values.push(...cellVectors(6, 7, 8, 67 + i / 13, 99 + i / 17, 78 + i / 23)!.flat());
  }
  // Five centres where cos(alpha) = cos(beta) * cos(gamma). Fixed angles
  // give both runtimes identical inputs. Probe 20,005 near-zero y values.
  for (const [alpha, beta, gamma] of [
    [71.96362179653491, 63, 47], [79.3974279252579, 73, 51], [79.05269680390151, 58, 69],
    [91.26737889907558, 93, 65], [98.34160441801083, 118, 72],
  ]) {
    for (let i = -2000; i <= 2000; i++) {
      values.push(cellVectors(6, 7, 8, alpha + i * 1e-12, beta, gamma)![2][1]);
    }
  }
  return values;
}

function arrowAngles(): number[] {
  const model = readCmmn(readFileSync(new URL("../corpus/cmmn/claim.cmmn", import.meta.url), "utf8"));
  const page = { x: 0, y: 0, width: 100, height: 100 };
  const shapes = Array.from({ length: model.plan.last + 1 }, () => page);
  const edges = model.arrows.map((_, i) => [{ x: 0, y: 0 }, { x: 31 + i, y: 47 }]);
  const { svg } = drawLayout(model, { shapes, edges, page });
  return Array.from(svg.matchAll(/rotate\(([^)]+)\)/g), match => Number(match[1]));
}

function waveCorners(): number[] {
  const out: string[] = [];
  drawEdges([{ from: "a", to: "b", line: "line", startArrow: true, endArrow: true, label: "" }],
    new Map([["a", [0, 0]], ["b", [31, 47]]]), out, []);
  return Array.from(out.join("").matchAll(/points="([^"]+)"/g), match => match[1].split(/[ ,]/).map(Number)).flat();
}

function kernelPixels(): number[] {
  const size = STRETCH_WASM_MIN_PIXELS;
  const values = Float64Array.from({ length: size }, (_, i) => i / (size - 1));
  return STRETCHES.flatMap(kind => [
    ...stretchGreyPixelsJs(values, size, 1, 0, 1, kind),
    ...stretchGreyPixels(values, size, 1, 0, 1, kind),
  ]);
}

export function samples(): Record<string, { values: number[]; scale: number }> {
  const arrow = arrowHead([{ x: 0, y: 0 }, { x: 31, y: 47 }])!;
  const arc = bulgeArc(0, 0, 7, 9, 0.37);
  const normal = triangleNormal({ positions: [0, 0, 0, 1, 0.2, 0.3, 0.6, 1, 0.8], triangles: [0, 1, 2] }, 0)!;
  const { mesh } = readPly(readFileSync(new URL("../corpus/ply/points.ply", import.meta.url)), 4);
  return {
    bpmn: { scale: 47, values: arrow.flatMap(({ x, y }) => [x, y]) },
    cmmn: { scale: 47, values: arrowAngles() },
    dxf: { scale: 9, values: [arc.r, arc.start, arc.sweep, ...ellipseCubics(0, 0, 7, 1, -1, 9, 0.37, 2.1).flat()] },
    fits: { scale: 1, values: STRETCHES.map(kind => stretchOf(0.37, kind)) },
    geojson: { scale: 47, values: [mercatorY(47), projectX("equirectangular", 31, 47), ...lineMiddle([0, 0, 31, 47, 41, 38])] },
    mesh: { scale: 1, values: [...normal, ...mesh.colors!] },
    model: { scale: 1, values: rotation() },
    molecule: { scale: 8, values: crystalValues() },
    plot: { scale: 1, values: [magnitudeOf("DB", -1, 0), toDb("RI", 0.37, 1)!, toPhase("RI", 0.37, 1)] },
    wasm: { scale: 255, values: kernelPixels() },
    wavedrom: { scale: 47, values: waveCorners() },
  };
}

if (import.meta.main) process.stdout.write(JSON.stringify(samples()));
