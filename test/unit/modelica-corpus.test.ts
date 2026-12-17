// The Modelica corpus: models that the project wrote, and one bad file for each rejection.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseModelica } from "../../src/modelica/parse.ts";
import { renderModelicaSvg } from "../../src/modelica/render.ts";
import { modelicaToGraph, readModelicaOptions } from "../../src/modelica/structure.ts";
import { compareSvg } from "../support/svg-compare.ts";

const CORPUS = fileURLToPath(new URL("../corpus/modelica", import.meta.url));

/** One entry of approval.json: the options of the gallery and of the expected SVG, and the structure written by hand from the source. */
interface Entry {
  source: string;
  options: Record<string, unknown>;
  /** The id of each node of the view, in the order of the graph. */
  nodes: string[];
  edges: number;
  warnings: string[];
}

const { entries } = JSON.parse(readFileSync(join(CORPUS, "approval.json"), "utf8")) as { entries: Entry[] };
const sources = readdirSync(CORPUS).filter((file) => file.endsWith(".mo")).sort();
const read = (file: string): string => readFileSync(join(CORPUS, file), "utf8");

describe("modelica corpus", () => {
  test("each source has an entry and an expected SVG", () => {
    expect(entries.map((entry) => entry.source)).toEqual(sources);
    const images = readdirSync(CORPUS).filter((file) => file.endsWith(".expected.svg")).sort();
    expect(images).toEqual(sources.map((file) => file.replace(/\.mo$/, ".expected.svg")));
  });

  test("the corpus covers the three views and the two layouts", () => {
    expect([...new Set(entries.map((entry) => (entry.options.view as string | undefined) ?? "connections"))].sort()).toEqual(["connections", "inheritance", "package"]);
    expect([...new Set(entries.map((entry) => (entry.options.layout as string | undefined) ?? "auto"))].sort()).toEqual(["auto", "placement"]);
  });

  test("the corpus holds each class kind, each class prefix and each construct of the skip list", () => {
    const all = sources.map(read).join("\n");
    const words = ["class ", "model ", "block ", "connector ", "package ", "record ", "function ", "type ", "encapsulated ", "partial ", "expandable ", "pure "];
    const skipped = ["import ", "external ", "algorithm", "initial equation", "annotation(", "when ", "for i in", "if grounded then", "while ", "loadResource(", "within Demo;", "within ;"];
    const elements = ["extends ", "replaceable ", "constrainedby ", "inner ", "final ", "protected", "enumeration(", "Resistor[n] r", "c[n](", " if grounded \"", "'Tank A'", "/*", "//"];
    for (const text of [...words, ...skipped, ...elements]) expect(all).toContain(text);
  });

  for (const entry of entries) {
    test(`${entry.source}: the view has the hand-written nodes, edge count and warnings`, () => {
      const model = parseModelica(read(entry.source));
      const view = modelicaToGraph(model, readModelicaOptions(entry.options));
      expect({ nodes: view.graph.nodes.map((node) => node.id), edges: view.graph.edges.length, warnings: [...model.warnings, ...view.warnings] }).toEqual({
        nodes: entry.nodes,
        edges: entry.edges,
        warnings: entry.warnings,
      });
    });

    test(`${entry.source}: the SVG matches its expected file, with no warning of the graph stage`, async () => {
      const result = await renderModelicaSvg(read(entry.source), entry.options);
      const cmp = compareSvg(result.svg, read(entry.source.replace(/\.mo$/, ".expected.svg")));
      if (!cmp.equal) throw new Error(`${entry.source}: ${cmp.diff}`);
      expect(result.warnings).toEqual(entry.warnings);
    });
  }
});

describe("modelica corpus: bad files", () => {
  const dir = join(CORPUS, "bad");
  const bad = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; line: number; column: number }>;

  test("each bad source has an expected error", () => {
    expect(Object.keys(bad).sort()).toEqual(readdirSync(dir).filter((file) => file.endsWith(".mo")).sort());
  });

  for (const [file, want] of Object.entries(bad)) {
    test(`${file} rejects with ${want.code} at line ${want.line}, column ${want.column}`, () => {
      let caught: { code?: string; line?: number; column?: number } = {};
      try {
        parseModelica(readFileSync(join(dir, file), "utf8"));
      } catch (error) {
        caught = error as typeof caught;
      }
      expect({ code: caught.code, line: caught.line, column: caught.column }).toEqual(want);
    });
  }
});
