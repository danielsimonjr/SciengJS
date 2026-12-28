import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { renderWithRegistry } from "../../src/core.ts";
import { readPly } from "../../src/mesh/read-ply.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { PAIRS } from "../../src/pairs.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import { INPUT_TYPES, type InputType } from "../../src/types.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const plan = readFileSync(new URL("../../docs/superpowers/plans/2026-12-17-universal-model-plan.md", import.meta.url), "utf8");
const phases = plan.split("\n").filter(line => /^\| P[2-6] /.test(line)).map(line => {
  const [, title, , scope, gate] = line.split("|");
  return { phase: title.trim().split(" ")[0], scope: names(scope), gate };
});

function names(cell: string): string[] {
  return Array.from(cell.matchAll(/`([^`]+)`/g), match => match[1]);
}

// A single Mermaid pair has two views. Both must stay in the same phase.
const routes = {
  graph: ["P2", "dot", "mermaid", "sysml", "graphml", "gexf", "scxml", "cmmn", "modelica"],
  sequence: ["P2", "mermaid"],
  tree: ["P2", "newick"],
  records: ["P2", "sdf"],
  molecule: ["P2", "xyz", "pdb", "cif"],
  decision: ["P2", "dmn"],
  solid: ["P2", "cad"],
  map: ["P2", "geojson", "wkt", "gpx"],
  drawing: ["P2", "dxf"],
  plot: ["P3", "plot", "csv", "tsv", "touchstone", "jcamp"],
  waveform: ["P3", "vcd"],
  fits: ["P3", "fits"],
  cdf: ["P3", "cdf"],
  las: ["P3", "las"],
  dicom: ["P3", "dicom"],
  dataset: ["P3", "netcdf", "hdf5", "netcdf4"],
  mdz: ["P4", "mdz"],
  lean: ["P4", "lean"],
  yaml: ["P4", "yaml"],
  ply: ["P6", "ply"],
} as const;

test("N0 maps every JSON pair and every schema source in both directions", () => {
  const directory = new URL("../../src/structure/schemas/", import.meta.url);
  expect(readdirSync(directory).sort()).toEqual(Object.keys(routes).map(name => name + ".schema.json").sort());
  expect(Object.keys(STRUCTURE_SCHEMAS).sort()).toEqual(Object.keys(routes).sort());
  const inputs = new Set<InputType>();
  for (const [name, [phase, ...sources]] of Object.entries(routes)) {
    expect(phases.filter(row => row.scope.includes(name)).map(row => row.phase), name).toEqual([phase]);
    const { properties } = JSON.parse(readFileSync(new URL(name + ".schema.json", directory), "utf8"));
    if (name === "ply") {
      // The PLY summary has neither a schema tag nor a source tag.
      expect(properties.schema).toBeUndefined();
      expect(properties.source).toBeUndefined();
    } else {
      expect(properties.schema.const, name).toBe(name);
      expect((properties.source.enum ?? [properties.source.const]).sort(), name).toEqual(sources.sort());
    }
    for (const source of sources) inputs.add(source);
  }
  expect(PAIRS.filter(pair => pair.format === "json").map(pair => pair.type).sort()).toEqual([...inputs].sort());
});

test("N0 assigns each input to one phase after expansion of the schema names", () => {
  expect(phases.map(row => row.phase)).toEqual(["P2", "P3", "P4", "P5", "P6"]);
  for (const input of INPUT_TYPES) {
    const owners = phases.filter(({ scope }) => scope.includes(input) ||
      Object.entries(routes).some(([name, [, ...sources]]) => scope.includes(name) && sources.some(source => source === input)));
    expect(owners.map(row => row.phase), input).toHaveLength(1);
  }
});

test("N0 promotes each base vocabulary to 1.0 in exactly one phase gate", () => {
  const promotions = phases.flatMap(({ gate }) => gate.split(". ").filter(sentence => /\bgo(?:es)? to 1\.0\b/.test(sentence)).flatMap(names));
  expect(promotions.sort()).toEqual(["chart", "data", "doc", "draw", "geom", "graph", "unit"]);
});

for (const [file, faces, triangles] of [["points.ply", 0, 0], ["square.ply", 1, 2]] as const) {
  test("N0 links the P6 summary to the geometry of " + file, async () => {
    const [, type] = routes.ply;
    const source = readFileSync(new URL("../corpus/ply/" + file, import.meta.url));
    const { elements, mesh } = readPly(source, 4);
    expect(elements.face ?? 0).toBe(faces);
    expect(mesh.indices.length / 3).toBe(triangles);
    const request = { type, source, format: "json" } as const;
    const result = await renderWithRegistry(request, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    expect(JSON.parse(new TextDecoder().decode(result.bytes))).toEqual({ elements, triangles });
  });
}

test("each native input has one size source with the recorded length and digest", () => {
  const file = new URL("../../docs/analysis/universal-model/size-inventory.md", import.meta.url);
  const rows = readFileSync(file, "utf8").split("\n").filter(line => line.startsWith("| `"));
  const types: string[] = [];
  for (const row of rows) {
    const [, type, source, bytes, hash, method] = row.split("|").map(cell => cell.trim().replace(/^`|`$/g, ""));
    types.push(type);
    expect(source).toMatch(/^[\w.-]+(?:\/[\w.-]+)+$/);
    expect(source.split("/")).not.toContain("..");
    const data = readFileSync(new URL("../corpus/" + source, import.meta.url));
    expect(data.byteLength, type).toBe(Number(bytes));
    expect(createHash("sha256").update(data).digest("hex"), type).toBe(hash);
    expect(method.length, type).toBeGreaterThan(0);
  }
  expect(types.sort()).toEqual(INPUT_TYPES.filter(type => !["model", "scng"].includes(type)).sort());
});
