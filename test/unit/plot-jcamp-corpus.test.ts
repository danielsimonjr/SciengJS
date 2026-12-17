import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { jcampToFigure, readJcamp } from "../../src/plot/jcamp.ts";
import { plotToSvg } from "../../src/plot/plotter.ts";
import { jcampBadCorpus, jcampCorpus } from "../support/jcamp-corpus.ts";
import { ASDF_FORMS } from "../support/jcamp-encode.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const DIR = fileURLToPath(new URL("../corpus/jcamp/", import.meta.url));
const read = (name: string): string => readFileSync(join(DIR, name), "utf8");

describe("jcamp corpus", () => {
  const made = jcampCorpus();

  test("the folder holds the sources that the script writes, and no other source", () => {
    expect(readdirSync(DIR).filter((file) => file.endsWith(".jdx")).sort()).toEqual(Object.keys(made).sort());
    for (const [name, source] of Object.entries(made)) expect(read(name)).toBe(source);
  });

  for (const name of Object.keys(made)) {
    test(`${name}: output is byte-exact with its expected svg and is well formed`, () => {
      const svg = plotToSvg(jcampToFigure(read(name)).figure).svg;
      expect(svg).toBe(read(name.replace(/\.jdx$/, ".expected.svg")));
      expect(xmlErrors(svg)).toEqual([]);
    });
  }

  test("each form of the infrared spectrum gives the same points and the same svg", () => {
    const first = readJcamp(read("infrared-affn.jdx"));
    expect(first.y.length).toBe(61);
    for (const form of ASDF_FORMS) {
      const other = readJcamp(read(`infrared-${form}.jdx`));
      expect(other.x).toEqual(first.x);
      expect(other.y).toEqual(first.y);
      expect(read(`infrared-${form}.expected.svg`)).toBe(read("infrared-affn.expected.svg"));
    }
  });

  test("the sources of the five forms differ, so each form has its own text", () => {
    const texts = new Set(ASDF_FORMS.map((form) => read(`infrared-${form}.jdx`)));
    expect(texts.size).toBe(ASDF_FORMS.length);
    expect(read("infrared-difdup.jdx").length).toBeLessThan(read("infrared-dif.jdx").length);
    expect(read("infrared-dif.jdx").length).toBeLessThan(read("infrared-affn.jdx").length);
  });

  test("the infrared axis is reversed and the ultraviolet axis is not", () => {
    expect(jcampToFigure(read("infrared-dif.jdx")).figure.layout.xaxis).toEqual({ title: { text: "1/CM" }, range: [4000, 1000] });
    expect(jcampToFigure(read("ultraviolet-difdup.jdx")).figure.layout.xaxis).toEqual({ title: { text: "NANOMETERS" } });
    expect(readJcamp(read("ultraviolet-difdup.jdx")).x.slice(0, 3)).toEqual([200, 210, 220]);
  });

  test("the mass spectrum gives 12 bars", () => {
    const figure = jcampToFigure(read("mass-peaks.jdx")).figure;
    expect((figure.layout.shapes as unknown[]).length).toBe(12);
  });
});

describe("jcamp corpus: bad sources", () => {
  const dir = join(DIR, "bad");
  const made = jcampBadCorpus();
  const expected = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; line?: number }>;

  test("each bad source has an expected error, and the folder holds the sources of the script", () => {
    const files = readdirSync(dir).filter((file) => file.endsWith(".jdx")).sort();
    expect(Object.keys(expected).sort()).toEqual(files);
    expect(Object.keys(made).sort()).toEqual(files);
    for (const [name, bad] of Object.entries(made)) expect(readFileSync(join(dir, name), "utf8")).toBe(bad.source);
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file} rejects with ${want.code}${want.line === undefined ? "" : ` on line ${want.line}`}`, () => {
      let caught: { code?: string; line?: number } = {};
      try {
        jcampToFigure(readFileSync(join(dir, file), "utf8"));
      } catch (error) {
        caught = error as { code?: string; line?: number };
      }
      expect({ code: caught.code, line: caught.line }).toEqual({ code: want.code, line: want.line });
    });
  }
});
