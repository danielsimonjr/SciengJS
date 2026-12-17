// The GraphML and GEXF corpus: files that the project wrote, and one bad file for each rejection.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { selectLabel } from "../../src/network/labels.ts";
import { readNetwork, renderNetworkSvg } from "../../src/network/render.ts";
import { compareSvg } from "../support/svg-compare.ts";

interface Expected {
  /** The number of nodes, with the nodes of each nested graph. */
  nodes: number;
  edges: number;
  direction: string;
  /** The attribute that each node shows, or null when each node shows its id. */
  label: string | null;
  warnings: string[];
}

for (const format of ["graphml", "gexf"] as const) {
  const corpus = fileURLToPath(new URL(`../corpus/${format}`, import.meta.url));
  const ending = new RegExp(`\\.${format}$`);
  const expected = JSON.parse(readFileSync(join(corpus, "expected.json"), "utf8")) as Record<string, Expected>;
  const sources = readdirSync(corpus).filter((file) => ending.test(file)).sort();

  describe(`${format} corpus`, () => {
    test("each source has an entry in expected.json and an expected SVG", () => {
      expect(Object.keys(expected).sort()).toEqual(sources);
      const images = readdirSync(corpus).filter((file) => file.endsWith(".expected.svg")).sort();
      expect(images).toEqual(sources.map((file) => file.replace(ending, ".expected.svg")));
    });

    test("the corpus holds a directed file, an undirected file, a nested file, a file with attributes and a vendor file", () => {
      expect(sources).toEqual(["attributes", "directed", "nested", "undirected", "vendor"].map((name) => `${name}.${format}`));
    });

    for (const [file, want] of Object.entries(expected)) {
      test(`${file}: the model has the counts, the direction and the label of expected.json`, () => {
        const graph = readNetwork(format, readFileSync(join(corpus, file), "utf8"));
        expect({ nodes: graph.nodeCount, edges: graph.edges.length, direction: graph.direction as string, label: selectLabel(graph) ?? null }).toEqual({
          nodes: want.nodes,
          edges: want.edges,
          direction: want.direction,
          label: want.label,
        });
      });

      test(`${file}: the SVG matches its expected file`, async () => {
        const result = await renderNetworkSvg(format, readFileSync(join(corpus, file), "utf8"));
        const cmp = compareSvg(result.svg, readFileSync(join(corpus, file.replace(ending, ".expected.svg")), "utf8"));
        if (!cmp.equal) throw new Error(`${file}: ${cmp.diff}`);
        expect(result.warnings).toEqual(want.warnings);
      });
    }
  });

  describe(`${format} corpus: bad files`, () => {
    const dir = join(corpus, "bad");
    const bad = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; line: number; column?: number }>;

    test("each bad source has an expected error", () => {
      expect(Object.keys(bad).sort()).toEqual(readdirSync(dir).filter((file) => ending.test(file)).sort());
    });

    for (const [file, want] of Object.entries(bad)) {
      test(`${file} rejects with ${want.code} on line ${want.line}`, () => {
        let caught: { code?: string; line?: number; column?: number } = {};
        try {
          selectLabel(readNetwork(format, readFileSync(join(dir, file), "utf8")));
        } catch (error) {
          caught = error as typeof caught;
        }
        expect({ code: caught.code, line: caught.line, column: caught.column }).toEqual({ code: want.code, line: want.line, column: want.column });
      });
    }
  });
}
