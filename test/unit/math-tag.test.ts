import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderIsolated } from "../support/test-registry.ts";
import { decodePng } from "../support/png-decode.ts";
import type { DecodedPng } from "../support/png-decode.ts";
import { makeAssetsFolder, realFiles } from "../support/assets-fixture.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";
import { rejection } from "../support/rejections.ts";
import { fixedWidthSvg, isFullWidth } from "../../src/math/tag.ts";
import { mathToSvg } from "../../src/math/index.ts";

// A formula with a tag gives a picture of a definite size. MathJax draws such a formula at the full width of its
// container, so the math stage draws it at the smallest width that MathJax states.

const NONE = { allowNetwork: "none" as const };
const scratch = mkdtempSync(join(tmpdir(), "scieng-math-tag-"));
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
const CORPUS = fileURLToPath(new URL("../corpus/math", import.meta.url));

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** One source with a tag: the size of its picture and the shifts of the formula and of the tags, in glyph units. */
interface Case {
  name: string;
  source: string;
  width: string;
  height: string;
  viewBox: string;
  formulaShift: string;
  tagShift: string;
}

const CASES: Case[] = [
  { name: "\\tag", source: String.raw`E = mc^2 \tag{1}`, width: "144.856px", height: "20.52px", viewBox: "0 -817 8003.1 1133.9", formulaShift: "2077.45", tagShift: "6724.1" },
  { name: "\\tag*", source: String.raw`E = mc^2 \tag*{A}`, width: "125.736px", height: "20.52px", viewBox: "0 -817 6947.1 1133.9", formulaShift: "1549.45", tagShift: "6196.1" },
  {
    name: "an align with two tags",
    source: String.raw`\begin{align} a&=b \tag{2} \\ c&=d+e+f \tag{3} \end{align}`,
    width: "181.024px",
    height: "41.632px",
    viewBox: "0 -1400 10001.4 2300",
    formulaShift: "2077.5",
    tagShift: "8722.4",
  },
];

/** Counts the dark pixels of the columns from `from` (included) to `to` (not included), as parts of the width. */
function darkIn(png: DecodedPng, from: number, to: number): number {
  let n = 0;
  for (let y = 0; y < png.height; y++) {
    for (let x = Math.floor(png.width * from); x < Math.floor(png.width * to); x++) {
      const i = (y * png.width + x) * 4;
      if (png.rgba[i + 3]! > 0 && png.rgba[i]! + png.rgba[i + 1]! + png.rgba[i + 2]! < 300) n += 1;
    }
  }
  return n;
}

describe("a math formula with a tag, to svg", () => {
  for (const c of CASES) {
    test(`${c.name} gives one svg element with the smallest width of MathJax`, async () => {
      const result = await renderIsolated({ type: "math", source: c.source, format: "svg" }, NONE);
      const svg = new TextDecoder().decode(result.bytes);
      expect(result.warnings).toEqual([]);
      expect(xmlErrors(svg)).toEqual([]);
      expect(svg.match(/<svg/g)).toHaveLength(1);
      expect(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${c.width}" height="${c.height}" viewBox="${c.viewBox}"`)).toBe(true);
      expect(svg).not.toContain("<text");
      expect(svg).not.toContain("min-width");
      expect(svg).not.toContain("100%");
      // The formula is at the center and the tags are at the right edge.
      expect(svg).toContain(`<g transform="translate(${c.formulaShift},0)"><g transform="matrix(1 0 0 -1 0 0)">`);
      expect(svg).toContain(`<g transform="translate(${c.tagShift},0)"><g data-labels="true" transform="matrix(1 0 0 -1 0 0)">`);
    }, 60000);
  }

  test("an align with two tags holds the two tags", async () => {
    const result = await renderIsolated({ type: "math", source: CASES[2]!.source, format: "svg" }, NONE);
    const svg = new TextDecoder().decode(result.bytes);
    expect(svg).toContain('id="mjx-eqn:2"');
    expect(svg).toContain('id="mjx-eqn:3"');
  }, 60000);

  test("an equation environment keeps the bytes that it had before the tag was drawn", async () => {
    const source = readFileSync(join(CORPUS, "equation.tex"), "utf8");
    const result = await renderIsolated({ type: "math", source, format: "svg" }, NONE);
    const svg = new TextDecoder().decode(result.bytes);
    expect(svg).toBe(readFileSync(join(CORPUS, "equation.expected.svg"), "utf8"));
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="41.48px" height="12.76px" viewBox="0 -694 2291.6 705"')).toBe(true);
  }, 60000);

  test("two tags in one formula reject with E_INPUT, not with E_INTERNAL", async () => {
    const err = (await renderIsolated({ type: "math", source: String.raw`a \tag{1} \tag{2}`, format: "svg" }, NONE).catch((e: unknown) => e)) as { code: string; message: string };
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("Multiple \\tag");
  }, 60000);
});

describe("a math formula with a tag, to png", () => {
  for (const c of CASES) {
    test(`${c.name} gives a png with the formula at the center and the tag at the right`, async () => {
      const result = await renderIsolated({ type: "math", source: c.source, format: "png" }, { ...NONE, assetsUrl: ASSETS });
      const png = decodePng(result.bytes);
      expect(png.width).toBe(Math.round(Number(c.width.replace("px", ""))));
      expect(png.height).toBe(Math.round(Number(c.height.replace("px", ""))));
      // The tag is in the right part. The left margin has the width of the tag and of the gap, and it is empty.
      expect(darkIn(png, 0.85, 1)).toBeGreaterThan(0);
      expect(darkIn(png, 0.3, 0.6)).toBeGreaterThan(0);
      expect(darkIn(png, 0, 0.15)).toBe(0);
    }, 60000);
  }
});

/** Builds a container as MathJax writes it for a formula with a tag. Each part can be replaced. */
function container(parts: { open?: string; top?: string; wrap?: string; table?: string; labels?: string; tail?: string } = {}): string {
  const open = parts.open ?? '<svg style="vertical-align: -0.717ex; min-width: 10ex;" xmlns="http://www.w3.org/2000/svg" width="100%" height="2ex" role="img" data-mjx-viewBox="0 -800 4420 1000">';
  const top = parts.top ?? '<g stroke="currentColor" transform="scale(0.0181,-0.0181) translate(0, -800)">';
  const wrap = parts.wrap ?? '<g data-a="b"><g transform="translate(900,0) translate(-900,0)"><g transform="translate(0 800) matrix(1 0 0 -1 0 0) scale(55.25)">';
  const table = parts.table ?? '<svg data-table="true" preserveAspectRatio="xMidYMid" viewBox="1000 -800 1 1000" xmlns="http://www.w3.org/2000/svg"><g transform="matrix(1 0 0 -1 0 0)"><path d="M0 0"/><g/></g></svg>';
  const labels = parts.labels ?? '<svg data-labels="true" preserveAspectRatio="xMaxYMid" viewBox="500 -800 1 1000" xmlns="http://www.w3.org/2000/svg"><g id="mjx-eqn:1"><text data-id-align="true"/><path d="M1 1"/></g></svg>';
  const closes = "</g>".repeat((wrap.match(/<g\b[^>]*[^/]>/g) ?? []).length);
  return `<mjx-container width="full" style="min-width: 10ex;">${open}${top}${wrap}${table}${labels}${closes}${parts.tail ?? "</g>"}</svg></mjx-container>`;
}

const REFUSAL = "the math stage cannot draw this formula with \\tag: ";

/** Returns the message of the E_UNSUPPORTED rejection of a container, without the common start. */
function refusalOf(text: string): string {
  const err = rejection(() => fixedWidthSvg(text));
  expect(err.code).toBe("E_UNSUPPORTED");
  expect(err.message.startsWith(REFUSAL)).toBe(true);
  return err.message.slice(REFUSAL.length);
}

describe("isFullWidth", () => {
  test("is true only for an svg element of the width 100%", () => {
    expect(isFullWidth(container())).toBe(true);
    expect(isFullWidth('<mjx-container><svg style="a" width="5.185ex" height="1ex" viewBox="0 0 1 1"></svg></mjx-container>')).toBe(false);
    expect(isFullWidth('<mjx-container width="100%"><svg width="5ex" data-latex="a width=&quot;100%&quot;"></svg></mjx-container>')).toBe(false);
    expect(isFullWidth('<svg data-width="100%" width="5ex"></svg>')).toBe(false);
  });
});

describe("fixedWidthSvg", () => {
  test("gives the smallest width, the box, and one group for each inner svg", () => {
    expect(fixedWidthSvg(container())).toBe(
      '<svg style="vertical-align: -0.717ex;" xmlns="http://www.w3.org/2000/svg" width="10ex" height="2ex" role="img" viewBox="0 -800 4420 1000">' +
        '<g stroke="currentColor"><g data-a="b"><g><g>' +
        '<g transform="translate(1209.5,0)"><g transform="matrix(1 0 0 -1 0 0)"><path d="M0 0"/><g/></g></g>' +
        '<g transform="translate(3919,0)"><g id="mjx-eqn:1"><path d="M1 1"/></g></g>' +
        "</g></g></g></g></svg>",
    );
  });

  test("puts a part at the left for xMin, and rounds a shift to 3 decimals", () => {
    const left = container({ table: '<svg preserveAspectRatio="xMinYMid" viewBox="12.5 -800 1 1000"><path d="M0 0"/></svg>' });
    expect(fixedWidthSvg(left)).toContain('<g transform="translate(-12.5,0)"><path d="M0 0"/></g>');
    const fine = container({ table: '<svg preserveAspectRatio="xMidYMid" viewBox="0.12345 -800 1 1000"><path d="M0 0"/></svg>' });
    expect(fixedWidthSvg(fine)).toContain('<g transform="translate(2209.377,0)"><path d="M0 0"/></g>');
  });

  test("keeps a text element that is not the empty mark of a tag", () => {
    const text = container({ labels: '<svg preserveAspectRatio="xMaxYMid" viewBox="500 -800 1 1000"><text data-id-align="true" x="1"/><text data-id-align="true">a</text></svg>' });
    expect(fixedWidthSvg(text)).toContain('<g transform="translate(3919,0)"><text data-id-align="true" x="1"/><text data-id-align="true">a</text></g>');
  });

  test("accepts groups with no transform between the top group and the table", () => {
    expect(fixedWidthSvg(container({ wrap: '<g transform="translate(0 800) matrix(1 0 0 -1 0 0) scale(55.25)"><g fill="red">' }))).toContain('<g stroke="currentColor"><g><g fill="red"><g transform="translate(1209.5,0)">');
  });

  const refusals: [string, string, string][] = [
    ["no svg element", "<mjx-container></mjx-container>", "MathJax gave no svg element"],
    ["no end of the svg element", '<svg width="100%">', "MathJax gave no svg element"],
    ["no min-width", container({ open: '<svg style="vertical-align: 0;" width="100%" data-mjx-viewBox="0 -800 4420 1000">' }), "MathJax gave no smallest width"],
    ["no style", container({ open: '<svg width="100%" data-mjx-viewBox="0 -800 4420 1000">' }), "MathJax gave no smallest width"],
    ["no box", container({ open: '<svg style="min-width: 10ex;" width="100%">' }), "MathJax gave no smallest width"],
    ["a box that does not start at 0", container({ open: '<svg style="min-width: 10ex;" width="100%" data-mjx-viewBox="1 -800 4420 1000">' }), "MathJax gave no smallest width"],
    ["a top group with no transform", container({ top: '<g stroke="currentColor">' }), "the top group has no transform"],
    ["a top group with a different scale", container({ top: '<g transform="scale(0.02,-0.02) translate(0, -800)">' }), "a group has a transform that is not known"],
    ["a top group with a different shift", container({ top: '<g transform="scale(0.0181,-0.0181) translate(0, -801)">' }), "a group has a transform that is not known"],
    ["shifts that do not cancel", container({ wrap: '<g transform="translate(900,0) translate(-901,0)"><g transform="translate(0 800) matrix(1 0 0 -1 0 0) scale(55.25)">' }), "a group has a transform that is not known"],
    ["an undo with a different shift", container({ wrap: '<g transform="translate(0 801) matrix(1 0 0 -1 0 0) scale(55.25)">' }), "a group has a transform that is not known"],
    ["an undo with a different scale", container({ wrap: '<g transform="translate(0 800) matrix(1 0 0 -1 0 0) scale(50)">' }), "a group has a transform that is not known"],
    ["two undo groups", container({ wrap: '<g transform="translate(0 800) matrix(1 0 0 -1 0 0) scale(55.25)"><g transform="translate(0 800) matrix(1 0 0 -1 0 0) scale(55.25)">' }), "a group has a transform that is not known"],
    ["a group with a rotation", container({ wrap: '<g transform="translate(0 800) matrix(1 0 0 -1 0 0) scale(55.25)"><g transform="rotate(90)">' }), "a group has a transform that is not known"],
    ["no undo group", container({ wrap: '<g transform="translate(900,0) translate(-900,0)">' }), "an svg element is at a position that is not known"],
    ["an empty inner svg", container({ table: '<svg preserveAspectRatio="xMidYMid" viewBox="1000 -800 1 1000"/>' }), "an svg element is at a position that is not known"],
    ["a path outside the table", container({ table: '<path d="M0 0"/>' }), "the element path is outside the table"],
    ["an inner svg in an inner svg", container({ table: '<svg preserveAspectRatio="xMidYMid" viewBox="1000 -800 1 1000"><g><svg preserveAspectRatio="xMidYMid" viewBox="1000 -800 1 1000"></svg></g></svg>' }), "a table of full width is in a table of full width"],
    ["an inner svg with no viewBox", container({ table: '<svg preserveAspectRatio="xMidYMid"><g/></svg>' }), "an svg element has a box that is not known"],
    ["an inner svg of a different width", container({ table: '<svg preserveAspectRatio="xMidYMid" viewBox="1000 -800 2 1000"><g/></svg>' }), "an svg element has a box that is not known"],
    ["an inner svg of a different top", container({ table: '<svg preserveAspectRatio="xMidYMid" viewBox="1000 -700 1 1000"><g/></svg>' }), "an svg element has a box that is not known"],
    ["an inner svg of a different height", container({ table: '<svg preserveAspectRatio="xMidYMid" viewBox="1000 -800 1 900"><g/></svg>' }), "an svg element has a box that is not known"],
    ["an inner svg with no alignment", container({ table: '<svg viewBox="1000 -800 1 1000"><g/></svg>' }), "an svg element has a box that is not known"],
    ["an inner svg with a different alignment", container({ table: '<svg preserveAspectRatio="xMidYMin" viewBox="1000 -800 1 1000"><g/></svg>' }), "an svg element has a box that is not known"],
    ["no inner svg", container({ table: "", labels: "" }), "the svg of MathJax holds no table"],
    ["an element that does not end", container({ tail: "" }), "the svg of MathJax holds no table"],
    ["an end tag of a different name", container({ labels: '<svg preserveAspectRatio="xMaxYMid" viewBox="500 -800 1 1000"><g></a></svg>' }), "the svg of MathJax is not balanced"],
    ["an end tag with no start", container({ tail: "</g></g>" }), "the svg of MathJax is not balanced"],
  ];
  for (const [name, text, message] of refusals) {
    test(`rejects ${name} with E_UNSUPPORTED and a message that names \\tag`, () => {
      expect(refusalOf(text)).toBe(message);
    });
  }
});

describe("mathToSvg with a tag", () => {
  test("draws the tag of a gather, a split and a fraction", async () => {
    for (const source of [String.raw`\begin{gather} a=b \tag{x} \\ c=d \notag \end{gather}`, String.raw`\begin{split} a&=b \\ c&=d \end{split} \tag{5}`, String.raw`\frac{a}{b} \tag{1}`, String.raw`\boxed{x=1} \tag{$\ast$}`]) {
      const svg = await mathToSvg(source, { display: true });
      expect(svg.match(/<svg/g)).toHaveLength(1);
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="[\d.]+px" height="[\d.]+px" viewBox="0 -[\d.]+ [\d.]+ [\d.]+"/);
      expect(svg).toContain('<g data-labels="true"');
    }
  });
});
