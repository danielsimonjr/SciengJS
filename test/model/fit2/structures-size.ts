import { fixture } from "./fixtures.ts";
import { graphs } from "./structures/graphs.ts";
import { molecules } from "./structures/molecules.ts";

type Build = (source: string, copies: number) => string;

const cad: Build = (source, n) => {
  const { model } = JSON.parse(source);
  const children = Array.from({ length: n }, (_, i) =>
    ({ type: "translate", offset: [i * 50, 0, 0], child: model }));
  return JSON.stringify({ version: 1, model: { type: "union", children } });
};

const dxf: Build = (s, n) => s.replace(/ENTITIES\r?\n([\s\S]*?)(?=  0\r?\nENDSEC)/, (_, entities: string) =>
  "ENTITIES\r\n" + Array.from({ length: n }, (_, i) =>
    entities.replace(/^( 10\r?\n)([-.\d]+)/gm, (_, code, x) => code + (Number(x) + i * 50))).join(""));

const geojson: Build = (s, n) => {
  const source = JSON.parse(s);
  const features = Array.from({ length: n }, (_, i) => source.features.map((f: { properties: { name?: string } | null }, j: number) => {
    const properties = f.properties?.name ? { ...f.properties, name: f.properties.name + " " + i } : f.properties;
    return { ...f, properties, id: i + "-" + j };
  })).flat();
  return JSON.stringify({ ...source, features }, null, 1);
};

const gpx: Build = (s, n) => s.replace(/  <rte>[\s\S]*?<\/rte>\n|  <trk>[\s\S]*?<\/trk>\n/g,
  block => Array.from({ length: n }, (_, i) => block.replace("</name>", " " + i + "</name>")
    .replace(/<trkpt ([^>]+)\/>/g, (_, point, offset) =>
      "<trkpt " + point + "><time>" + new Date(Date.UTC(2026, 5, 1, 8, i, offset)).toISOString() + "</time></trkpt>")).join(""));

const recipes: Record<string, Build> = {
  ...graphs, ...molecules, cad, dxf, geojson, gpx,
  wkt: (s, n) => Array.from({ length: n }, (_, i) => s.replace("8.5 47.4", (8.5 + i / 1000).toFixed(3) + " 47.4")).join(""),
};

export function buildCopies(type: string, n: number): Uint8Array {
  return new TextEncoder().encode(recipes[type](new TextDecoder().decode(fixture(type)), n));
}

export const copyLimits: Record<string, number> = {
  cad: 2499, smiles: 16, mol: 100, sdf: 200, newick: 48, wkt: 625,
  graphml: 666, gexf: 666, scxml: 55, dmn: 498, cmmn: 488, modelica: 248,
};

export const structuresCaps: Record<string, { bytes: number; key?: string }> = Object.fromEntries(
  Object.entries(copyLimits).map(([type, n]) => [type, {
    bytes: buildCopies(type, n).length, ...(type === "cad" ? { key: "maxCadNodes" } : {}),
  }]),
);

// Estimate the number of copies from actual UTF-8 sizes. A complete record can cross the target.
function generate(type: string, target: number): Uint8Array {
  const max = copyLimits[type] ?? Infinity;
  if (target >= structuresCaps[type]?.bytes) return buildCopies(type, max);
  if (!Number.isFinite(target) || target <= 0) throw new Error("Invalid size for " + type);
  const first = buildCopies(type, 1);
  const step = buildCopies(type, 2).length - first.length;
  if (step <= 0) throw new Error("No growth for " + type);
  let n = Math.max(type === "cad" ? 2 : 1, Math.min(max, 1 + Math.floor((target - first.length) / step)));
  let source = buildCopies(type, n);
  for (let i = 0; i < 3 && n > 1 && (source.length > target || source.length < target * 0.99); i++) {
    const count = 1 + Math.floor((target - first.length) * (n - 1) / (source.length - first.length));
    if (count === n || count < 2) break;
    n = Math.min(max, count);
    source = buildCopies(type, n);
  }
  const min = type === "cad" ? 2 : 1;
  while (n > min && source.length > target) source = buildCopies(type, --n);
  return source;
}

export const structuresSize: Record<string, (targetBytes: number) => Uint8Array | Promise<Uint8Array>> =
  Object.fromEntries(Object.keys(recipes).map(type => [type, (target: number) => generate(type, target)]));


export const structuresNotes: Record<string, string> = {
  dot: "Copy the three nodes and edges with distinct names and the original styles.",
  mermaid: "Repeat the message blocks with indexed polls and the same participants.",
  smiles: "Join caffeine fragments with dots. Copy 17 exceeds the fixed 32 rings. One fragment fits the small target.",
  mol: "Translate glycine fragments and renumber bonds and charges. Copy 101 exceeds the fixed 500 atoms.",
  sdf: "Repeat five records with new titles. Batch 201 exceeds the fixed 1000 records.",
  sysml: "Repeat the requirements and parts with new top-level names and matching references.",
  bpmn: "Repeat the packing task with its lane, flows, shapes and waypoints.",
  scxml: "Rename states and transition targets together. Copy 56 exceeds the fixed 500 states.",
  cmmn: "Repeat the registration task, plan item and sentry. Copy 489 exceeds the fixed 500 items.",
  modelica: "Repeat the tank, valve and connection. Pair 249 exceeds the fixed 500 nodes in the default graph view.",
  newick: "Put renamed trees under one root. Tree 49 exceeds the fixed 2000 leaves.",
  dmn: "Split a decision range into disjoint rules. Rule copy 499 takes the table past its fixed 500 rules.",
  graphml: "Repeat the first graph's nodes and edges. Copy 667 exceeds the fixed 2000 nodes.",
  gexf: "Repeat the nodes and edges with shared attribute declarations. Copy 667 exceeds the fixed 2000 nodes.",
  geojson: "Repeat features with new IDs and indexed names. Keep the source indentation.",
  wkt: "Repeat the rows and shift the point longitude. Copy 626 exceeds the fixed 5000 geometries.",
  gpx: "Repeat routes and tracks with new names and point times.",
  dxf: "Translate both polylines of the text drawing. The entities have no handles.",
  cad: "Take the union of translated differences. Copy 2500 exceeds the default maxCadNodes of 10000.",
  xyz: "Translate the atom coordinates and update the atom count.",
  pdb: "Translate atoms and renumber atom serials, residues and explicit connections.",
  cif: "Extend the cell along its first axis with new atom labels and fractional coordinates.",
};
