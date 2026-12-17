// The BPMN corpus: files that the project wrote, one for each prefix style, and one bad file for each rejection.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readBpmn, type BpmnNode } from "../../src/bpmn/model.ts";
import { renderBpmnSvg } from "../../src/bpmn/render.ts";
import { compareSvg } from "../support/svg-compare.ts";

const CORPUS = fileURLToPath(new URL("../corpus/bpmn", import.meta.url));

interface Expected {
  /** The number of drawn elements, with the elements of each sub-process. */
  nodes: number;
  flows: number;
  attachments: number;
  warnings: string[];
}

const expected = JSON.parse(readFileSync(join(CORPUS, "expected.json"), "utf8")) as Record<string, Expected>;
const sources = readdirSync(CORPUS).filter((file) => file.endsWith(".bpmn")).sort();

const countNodes = (nodes: BpmnNode[]): number => nodes.reduce((sum, node) => sum + 1 + countNodes(node.nodes ?? []), 0);

describe("bpmn corpus", () => {
  test("each source has an entry in expected.json and an expected SVG", () => {
    expect(Object.keys(expected).sort()).toEqual(sources);
    const images = readdirSync(CORPUS).filter((file) => file.endsWith(".expected.svg")).sort();
    expect(images).toEqual(sources.map((file) => file.replace(/\.bpmn$/, ".expected.svg")));
  });

  test("the corpus holds a file with each prefix style", () => {
    const roots = sources.map((file) => /<([A-Za-z0-9]*:?)definitions/.exec(readFileSync(join(CORPUS, file), "utf8"))![1]);
    expect([...new Set(roots)].sort()).toEqual(["", "bpmn2:", "bpmn:", "semantic:"]);
  });

  test("a source with no pool, no lane and no positions gives the bytes of its expected file", async () => {
    // These four expected files are older than the pools, the lanes and the positions. They did not change.
    for (const name of ["gateways", "order", "plain", "subprocess"]) {
      const source = readFileSync(join(CORPUS, `${name}.bpmn`), "utf8");
      expect(/collaboration|laneSet|BPMNDiagram/.test(source)).toBe(false);
      expect((await renderBpmnSvg(source)).svg).toBe(readFileSync(join(CORPUS, `${name}.expected.svg`), "utf8"));
    }
  });

  test("the corpus holds files that the SVG writer of the stage draws, and files that the graph stage draws", () => {
    const drawn = sources.filter((file) => readBpmn(readFileSync(join(CORPUS, file), "utf8")).diagram !== undefined);
    expect(drawn).toEqual(["positions-plain.bpmn", "positions.bpmn"]);
    for (const file of drawn) expect(readFileSync(join(CORPUS, file.replace(/\.bpmn$/, ".expected.svg")), "utf8")).not.toContain("<title>");
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file}: the model has the hand-written counts and warnings`, () => {
      const model = readBpmn(readFileSync(join(CORPUS, file), "utf8"));
      expect({ nodes: countNodes(model.nodes), flows: model.flows.length, attachments: model.attachments.length, warnings: model.warnings }).toEqual({
        nodes: want.nodes,
        flows: want.flows,
        attachments: want.attachments,
        warnings: want.warnings.filter((warning) => !warning.startsWith("graphviz ")),
      });
    });

    test(`${file}: the SVG matches its expected file`, async () => {
      const result = await renderBpmnSvg(readFileSync(join(CORPUS, file), "utf8"));
      const cmp = compareSvg(result.svg, readFileSync(join(CORPUS, file.replace(/\.bpmn$/, ".expected.svg")), "utf8"));
      if (!cmp.equal) throw new Error(`${file}: ${cmp.diff}`);
      expect(result.warnings).toEqual(want.warnings);
    });
  }
});

describe("bpmn corpus: bad files", () => {
  const dir = join(CORPUS, "bad");
  const bad = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; line: number; column?: number }>;

  test("each bad source has an expected error", () => {
    expect(Object.keys(bad).sort()).toEqual(readdirSync(dir).filter((file) => file.endsWith(".bpmn")).sort());
  });

  for (const [file, want] of Object.entries(bad)) {
    test(`${file} rejects with ${want.code} on line ${want.line}`, () => {
      let caught: { code?: string; line?: number; column?: number } = {};
      try {
        readBpmn(readFileSync(join(dir, file), "utf8"));
      } catch (error) {
        caught = error as typeof caught;
      }
      expect({ code: caught.code, line: caught.line, column: caught.column }).toEqual({ code: want.code, line: want.line, column: want.column });
    });
  }
});
