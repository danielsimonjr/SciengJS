// The CMMN corpus: case models that the project wrote, and one bad file for each rejection.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readCmmn, type CmmnItem } from "../../src/cmmn/model.ts";
import { renderCmmnSvg } from "../../src/cmmn/render.ts";
import { cmmnToGraph } from "../../src/cmmn/structure.ts";
import { compareSvg } from "../support/svg-compare.ts";

const CORPUS = fileURLToPath(new URL("../corpus/cmmn", import.meta.url));

interface Expected {
  /** The number of items of the drawing, with the case plan model. */
  items: number;
  /** The number of arrows of the drawing. */
  arrows: number;
  warnings: string[];
}

const expected = JSON.parse(readFileSync(join(CORPUS, "expected.json"), "utf8")) as Record<string, Expected>;
const sources = readdirSync(CORPUS).filter((file) => file.endsWith(".cmmn")).sort();
const countItems = (item: CmmnItem): number => item.children.reduce((sum, child) => sum + countItems(child), 1);

describe("cmmn corpus", () => {
  test("each source has an entry in expected.json and an expected SVG", () => {
    expect(Object.keys(expected).sort()).toEqual(sources);
    const images = readdirSync(CORPUS).filter((file) => file.endsWith(".expected.svg")).sort();
    expect(images).toEqual(sources.map((file) => file.replace(/\.cmmn$/, ".expected.svg")));
  });

  test("the corpus holds a file with a prefix and a file with none", () => {
    const roots = sources.map((file) => /<([A-Za-z0-9]*:?)definitions/.exec(readFileSync(join(CORPUS, file), "utf8"))![1]);
    expect([...new Set(roots)].sort()).toEqual(["", "cmmn:"]);
  });

  test("the corpus holds each construct of the subset", () => {
    const all = sources.map((file) => readFileSync(join(CORPUS, file), "utf8")).join("\n");
    const constructs = ["<stage ", ":task ", "humanTask ", "processTask ", "caseTask ", "decisionTask ", "milestone ", ":eventListener ", "timerEventListener ", "userEventListener ", "caseFileItem ", ":children>"];
    constructs.push("entryCriterion ", "exitCriterion ", "planItemOnPart ", "caseFileItemOnPart ", "<ifPart>", "exitCriterionRef=", "requiredRule", "repetitionRule", "manualActivationRule", "defaultControl", 'autoComplete="true"', "planningTable", "CMMNDI");
    for (const text of constructs) expect(all).toContain(text);
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file}: the model has the hand-written counts and warnings`, () => {
      const model = readCmmn(readFileSync(join(CORPUS, file), "utf8"));
      expect({ items: countItems(model.plan), arrows: cmmnToGraph(model).edges.length, warnings: model.warnings }).toEqual(want);
    });

    test(`${file}: the SVG matches its expected file, with no warning of the graph stage`, async () => {
      const result = await renderCmmnSvg(readFileSync(join(CORPUS, file), "utf8"));
      const cmp = compareSvg(result.svg, readFileSync(join(CORPUS, file.replace(/\.cmmn$/, ".expected.svg")), "utf8"));
      if (!cmp.equal) throw new Error(`${file}: ${cmp.diff}`);
      expect(result.warnings).toEqual(want.warnings);
    });
  }
});

describe("cmmn corpus: bad files", () => {
  const dir = join(CORPUS, "bad");
  const bad = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; line: number; column?: number }>;

  test("each bad source has an expected error", () => {
    expect(Object.keys(bad).sort()).toEqual(readdirSync(dir).filter((file) => file.endsWith(".cmmn")).sort());
  });

  for (const [file, want] of Object.entries(bad)) {
    test(`${file} rejects with ${want.code} on line ${want.line}`, () => {
      let caught: { code?: string; line?: number; column?: number } = {};
      try {
        readCmmn(readFileSync(join(dir, file), "utf8"));
      } catch (error) {
        caught = error as typeof caught;
      }
      expect({ code: caught.code, line: caught.line, column: caught.column }).toEqual({ code: want.code, line: want.line, column: want.column });
    });
  }
});
