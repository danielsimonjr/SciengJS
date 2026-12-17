// The SCXML corpus: charts that the project wrote, and one bad file for each rejection.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readScxml, type ScxmlState } from "../../src/scxml/model.ts";
import { renderScxmlSvg } from "../../src/scxml/render.ts";
import { scxmlToGraph } from "../../src/scxml/structure.ts";
import { compareSvg } from "../support/svg-compare.ts";

const CORPUS = fileURLToPath(new URL("../corpus/scxml", import.meta.url));

interface Expected {
  /** The number of states, at each depth. */
  states: number;
  transitions: number;
  /** The number of arrows of the drawing: one for each target, each loop and each initial state. */
  arrows: number;
  warnings: string[];
}

const expected = JSON.parse(readFileSync(join(CORPUS, "expected.json"), "utf8")) as Record<string, Expected>;
const sources = readdirSync(CORPUS).filter((file) => file.endsWith(".scxml")).sort();
const countStates = (states: ScxmlState[]): number => states.reduce((sum, state) => sum + 1 + countStates(state.children), 0);

describe("scxml corpus", () => {
  test("each source has an entry in expected.json and an expected SVG", () => {
    expect(Object.keys(expected).sort()).toEqual(sources);
    const images = readdirSync(CORPUS).filter((file) => file.endsWith(".expected.svg")).sort();
    expect(images).toEqual(sources.map((file) => file.replace(/\.scxml$/, ".expected.svg")));
  });

  test("the corpus holds a file with a prefix and a file with none", () => {
    const roots = sources.map((file) => /<([A-Za-z0-9]*:?)scxml/.exec(readFileSync(join(CORPUS, file), "utf8"))![1]);
    expect([...new Set(roots)].sort()).toEqual(["", "sc:"]);
  });

  test("the corpus holds each construct of the subset", () => {
    const all = sources.map((file) => readFileSync(join(CORPUS, file), "utf8")).join("\n");
    for (const text of ["<parallel", "<final", '<history id="last" type="shallow"', 'type="deep"', "<initial>", ' initial="', "<onentry>", "<onexit>", 'target="left1 right2"', '<transition event="log"/>', 'type="internal"']) {
      expect(all).toContain(text);
    }
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file}: the model has the hand-written counts and warnings`, () => {
      const model = readScxml(readFileSync(join(CORPUS, file), "utf8"));
      expect({ states: countStates(model.states), transitions: model.transitions.length, arrows: scxmlToGraph(model).edges.length, warnings: model.warnings }).toEqual(want);
    });

    test(`${file}: the SVG matches its expected file, with no warning of the graph stage`, async () => {
      const result = await renderScxmlSvg(readFileSync(join(CORPUS, file), "utf8"));
      const cmp = compareSvg(result.svg, readFileSync(join(CORPUS, file.replace(/\.scxml$/, ".expected.svg")), "utf8"));
      if (!cmp.equal) throw new Error(`${file}: ${cmp.diff}`);
      expect(result.warnings).toEqual(want.warnings);
    });
  }
});

describe("scxml corpus: bad files", () => {
  const dir = join(CORPUS, "bad");
  const bad = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; line: number; column?: number }>;

  test("each bad source has an expected error", () => {
    expect(Object.keys(bad).sort()).toEqual(readdirSync(dir).filter((file) => file.endsWith(".scxml")).sort());
  });

  for (const [file, want] of Object.entries(bad)) {
    test(`${file} rejects with ${want.code} on line ${want.line}`, () => {
      let caught: { code?: string; line?: number; column?: number } = {};
      try {
        readScxml(readFileSync(join(dir, file), "utf8"));
      } catch (error) {
        caught = error as typeof caught;
      }
      expect({ code: caught.code, line: caught.line, column: caught.column }).toEqual({ code: want.code, line: want.line, column: want.column });
    });
  }
});
