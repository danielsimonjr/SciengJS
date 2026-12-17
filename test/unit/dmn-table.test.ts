// The layout and the SVG writer of a DMN decision table: the wrap of a cell, the widths, the header rows and the escape.
import { describe, expect, test } from "bun:test";
import type { DmnTable } from "../../src/dmn/model.ts";
import { CELL_CAP, CELL_LINES, drawDmnTable, textUnits, wrapCell } from "../../src/dmn/table.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";

const SMALL: DmnTable = {
  policy: "U",
  hitPolicy: "UNIQUE",
  inputs: [{ label: "Age", expression: "person.age" }],
  outputs: [{ label: "", name: "r" }],
  annotations: [],
  rules: [{ inputs: [""], outputs: [`"x"`], annotations: [] }],
};

/** The text of each text element of an SVG, in the order of the file. */
const texts = (svg: string): string[] => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((match) => match[1]!);

describe("textUnits", () => {
  test("a character counts as one, and a wide character counts as two", () => {
    expect(textUnits("")).toBe(0);
    expect(textUnits("abc <1")).toBe(6);
    expect(textUnits("\u00e9\u0416")).toBe(2);
    expect(textUnits("\u6f22\u5b57")).toBe(4);
    expect(textUnits("a\u6f22")).toBe(3);
  });

  test("a character outside the Basic Multilingual Plane is one character", () => {
    expect(textUnits("\u{1F600}")).toBe(2);
    expect(textUnits("\u{20000}")).toBe(2);
    expect(textUnits("\u{10400}")).toBe(1);
  });

  test("the limits of each wide range", () => {
    const units = (code: number): number => textUnits(String.fromCodePoint(code));
    expect([0x10ff, 0x1100, 0x115f, 0x1160].map(units)).toEqual([1, 2, 2, 1]);
    expect([0x2e7f, 0x2e80, 0xa4cf, 0xa4d0].map(units)).toEqual([1, 2, 2, 1]);
    expect([0xabff, 0xac00, 0xd7a3, 0xd7a4].map(units)).toEqual([1, 2, 2, 1]);
    expect([0xf8ff, 0xf900, 0xfaff, 0xfb00].map(units)).toEqual([1, 2, 2, 1]);
    expect([0xfe2f, 0xfe30, 0xfe4f, 0xfe50].map(units)).toEqual([1, 2, 2, 1]);
    expect([0xfeff, 0xff00, 0xff60, 0xff61].map(units)).toEqual([1, 2, 2, 1]);
    expect([0xffdf, 0xffe0, 0xffe6, 0xffe7].map(units)).toEqual([1, 2, 2, 1]);
    expect([0x1f2ff, 0x1f300, 0x1faff, 0x1fb00].map(units)).toEqual([1, 2, 2, 1]);
    expect([0x1ffff, 0x20000, 0x3fffd, 0x3fffe].map(units)).toEqual([1, 2, 2, 1]);
  });
});

describe("wrapCell", () => {
  test("the cap is 32 characters and a cell has 3 lines at most", () => {
    expect([CELL_CAP, CELL_LINES]).toEqual([32, 3]);
  });

  test("a text that fits is one line, and an empty text has no line", () => {
    expect(wrapCell("")).toEqual({ lines: [], cut: false });
    expect(wrapCell("  ")).toEqual({ lines: [], cut: false });
    expect(wrapCell("abc")).toEqual({ lines: ["abc"], cut: false });
    expect(wrapCell("x".repeat(32))).toEqual({ lines: ["x".repeat(32)], cut: false });
  });

  test("a long text breaks at the last space that fits", () => {
    expect(wrapCell("aaa bbb ccc", 7)).toEqual({ lines: ["aaa bbb", "ccc"], cut: false });
    expect(wrapCell("aaa bbb ccc", 6)).toEqual({ lines: ["aaa", "bbb", "ccc"], cut: false });
    expect(wrapCell("aaaa bb", 4)).toEqual({ lines: ["aaaa", "bb"], cut: false });
    expect(wrapCell("aa  bb", 3)).toEqual({ lines: ["aa", "bb"], cut: false });
  });

  test("a word longer than the cap breaks at the cap", () => {
    expect(wrapCell("x".repeat(33))).toEqual({ lines: ["x".repeat(32), "x"], cut: false });
    expect(wrapCell("abcdefgh", 3)).toEqual({ lines: ["abc", "def", "gh"], cut: false });
    expect(wrapCell("ab cdefgh", 4)).toEqual({ lines: ["ab", "cdef", "gh"], cut: false });
  });

  test("a line end of the text starts a new line, and a tab is a space", () => {
    expect(wrapCell("a\nb\r\nc")).toEqual({ lines: ["a", "b", "c"], cut: false });
    expect(wrapCell("a\rb")).toEqual({ lines: ["a", "b"], cut: false });
    expect(wrapCell("a\n\n  \nb")).toEqual({ lines: ["a", "b"], cut: false });
    expect(wrapCell("  a\tb  \n c ")).toEqual({ lines: ["a b", "c"], cut: false });
  });

  test("a text with more lines is cut, and its last line ends with three dots in the cap", () => {
    expect(wrapCell("a\nb\nc")).toEqual({ lines: ["a", "b", "c"], cut: false });
    expect(wrapCell("a\nb\nc\nd")).toEqual({ lines: ["a", "b", "c..."], cut: true });
    expect(wrapCell("abcdefghijkl", 4, 2)).toEqual({ lines: ["abcd", "e..."], cut: true });
    expect(wrapCell("abcdefghi", 4, 2)).toEqual({ lines: ["abcd", "e..."], cut: true });
    expect(wrapCell("abcdefgh", 4, 2)).toEqual({ lines: ["abcd", "efgh"], cut: false });
    expect(wrapCell("ab\ncd\nef", 4, 2)).toEqual({ lines: ["ab", "c..."], cut: true });
    expect(wrapCell("ab\nc\nef", 4, 2)).toEqual({ lines: ["ab", "c..."], cut: true });
    // The cut line has no space before the dots.
    expect(wrapCell("ab cd\nx", 6, 1)).toEqual({ lines: ["ab..."], cut: true });
    expect(wrapCell("abcd\nx", 6, 1)).toEqual({ lines: ["abc..."], cut: true });
    expect(wrapCell("abc\nx", 6, 1)).toEqual({ lines: ["abc..."], cut: true });
    const long = wrapCell("word ".repeat(200));
    expect(long.cut).toBe(true);
    expect(long.lines).toEqual(["word word word word word word", "word word word word word word", "word word word word word word..."]);
    expect(long.lines.every((line) => textUnits(line) <= CELL_CAP)).toBe(true);
  });

  test("a wide character takes two places, and the wrap does not divide a character", () => {
    expect(wrapCell("\u6f22\u5b57\u6f22", 4)).toEqual({ lines: ["\u6f22\u5b57", "\u6f22"], cut: false });
    expect(wrapCell("a\u6f22\u5b57", 4)).toEqual({ lines: ["a\u6f22", "\u5b57"], cut: false });
    // The width of the line after a break at a space counts each wide character as two.
    expect(wrapCell("a \u6f22\u5b57\u6f22\u5b57", 6)).toEqual({ lines: ["a", "\u6f22\u5b57\u6f22", "\u5b57"], cut: false });
    // A break at a space, then a word with no space: the second break is at the cap.
    expect(wrapCell("ab cd efghijkl", 5)).toEqual({ lines: ["ab cd", "efghi", "jkl"], cut: false });
    expect(wrapCell("abcdef gh ij", 5)).toEqual({ lines: ["abcde", "f gh", "ij"], cut: false });
    expect(wrapCell("\u{1F600}\u{1F600}\u{1F600}", 4)).toEqual({ lines: ["\u{1F600}\u{1F600}", "\u{1F600}"], cut: false });
    expect(wrapCell("\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}", 4, 2)).toEqual({ lines: ["\u{1F600}\u{1F600}", "..."], cut: true });
    expect(wrapCell("\u{10400}".repeat(5), 4, 2)).toEqual({ lines: ["\u{10400}".repeat(4), "\u{10400}"], cut: false });
  });
});

describe("drawDmnTable", () => {
  test("the small table has its size, its texts and no cut cell", () => {
    const drawing = drawDmnTable("D", SMALL);
    expect([drawing.width, drawing.height, drawing.cut]).toEqual([173, 130, 0]);
    expect(drawing.svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="173" height="130" viewBox="0 0 173 130">`)).toBe(true);
    expect(texts(drawing.svg)).toEqual(["D", "U", "Age", "r", "person.age", "1", "-", "&quot;x&quot;"]);
  });

  test("the SVG passes the sanitiser with no change", () => {
    const drawing = drawDmnTable("D", SMALL);
    const clean = sanitizeSvg(drawing.svg);
    expect(clean.svg).toBe(drawing.svg);
    expect(clean.warnings).toEqual([]);
  });

  test("the positions of the texts follow the columns and the rows", () => {
    const svg = drawDmnTable("D", SMALL).svg;
    expect(svg).toContain(`<text x="10" y="25" font-size="14" font-weight="bold">D</text>`);
    expect(svg).toContain(`<text x="25" y="68" text-anchor="middle" font-weight="bold">U</text>`);
    expect(svg).toContain(`<text x="83" y="54" text-anchor="middle" font-weight="bold">Age</text>`);
    expect(svg).toContain(`<text x="83" y="82" text-anchor="middle">person.age</text>`);
    expect(svg).toContain(`<text x="144.5" y="54" text-anchor="middle" font-weight="bold">r</text>`);
    expect(svg).toContain(`<text x="25" y="110" text-anchor="middle">1</text>`);
    expect(svg).toContain(`<text x="48" y="110">-</text>`);
    expect(svg).toContain(`<text x="134" y="110">&quot;x&quot;</text>`);
  });

  test("the header has one row when no column has a second text", () => {
    const same: DmnTable = { ...SMALL, inputs: [{ label: "a", expression: "a" }, { label: "", expression: "b" }, { label: "c", expression: "" }], outputs: [{ label: "r", name: "r" }, { label: "s", name: "" }], rules: [] };
    const drawing = drawDmnTable("", same);
    expect(texts(drawing.svg)).toEqual(["U", "a", "b", "c", "r", "s"]);
    expect(drawing.height).toBe(48);
    const named = drawDmnTable("", { ...same, outputs: [{ label: "Result", name: "r" }] });
    expect(texts(named.svg)).toEqual(["U", "a", "b", "c", "Result", "r"]);
    expect(named.height).toBe(76);
  });

  test("an annotation column shows its name or the word Annotation, and a rule with fewer entries has empty cells", () => {
    const table: DmnTable = {
      ...SMALL,
      annotations: ["Why", ""],
      rules: [
        { inputs: ["1"], outputs: ["2"], annotations: ["x", "y"] },
        { inputs: ["3"], outputs: [""], annotations: [] },
      ],
    };
    expect(texts(drawDmnTable("", table).svg)).toEqual(["U", "Age", "r", "Why", "Annotation", "person.age", "1", "1", "2", "x", "y", "2", "3"]);
  });

  test("the first column fits the letter of the policy and the largest rule number", () => {
    const rule = { inputs: ["1"], outputs: ["2"], annotations: [] };
    const narrow = drawDmnTable("", { ...SMALL, rules: Array.from({ length: 99 }, () => rule) });
    const wide = drawDmnTable("", { ...SMALL, rules: Array.from({ length: 100 }, () => rule) });
    expect(wide.width - narrow.width).toBe(7);
    expect(drawDmnTable("", { ...SMALL, policy: "C+", rules: [] }).width).toBe(narrow.width);
    expect(texts(wide.svg).filter((text) => text === "100").length).toBe(1);
  });

  test("a FEEL expression shows as its text, with no evaluation", () => {
    const table: DmnTable = { ...SMALL, inputs: [{ label: "", expression: "2 * 21" }], rules: [{ inputs: ["1 + 1"], outputs: [`if true then "a" else "b"`], annotations: [] }] };
    const shown = texts(drawDmnTable("", table).svg);
    expect(shown).toEqual(["U", "2 * 21", "r", "1", "1 + 1", "if true then &quot;a&quot; else &quot;b&quot;"]);
    expect(shown).not.toContain("2");
    expect(shown).not.toContain("42");
  });

  test("each text goes through the escape, so a text adds no element", () => {
    const attack = `</text><script>alert(1)</script><text onload="x">&`;
    const table: DmnTable = {
      policy: "U",
      hitPolicy: "UNIQUE",
      inputs: [{ label: attack, expression: `<a href="javascript:x">` }],
      outputs: [{ label: attack, name: "<n>" }],
      annotations: [attack],
      rules: [{ inputs: ["<i>"], outputs: ["<o>"], annotations: ["<b>"] }],
    };
    const drawing = drawDmnTable("<t>", table);
    expect(drawing.svg).not.toContain("<script");
    expect(drawing.svg).not.toContain("<a ");
    expect(drawing.svg).not.toContain("onload=\"x\">&<");
    expect([...drawing.svg.matchAll(/<([a-z]+)/g)].map((match) => match[1]).filter((name) => !["svg", "g", "rect", "text", "path"].includes(name!))).toEqual([]);
    expect(texts(drawing.svg)).toContain("&lt;t&gt;");
    expect(texts(drawing.svg)).toContain("&lt;i&gt;");
    expect(sanitizeSvg(drawing.svg).svg).toBe(drawing.svg);
  });

  test("a long cell has the cap as its width, 3 lines and a count of the cut cells", () => {
    const long = "word ".repeat(40).trim();
    const table: DmnTable = { ...SMALL, outputs: [{ label: "r", name: "" }], rules: [{ inputs: [long], outputs: [long], annotations: [] }, { inputs: ["a"], outputs: ["x".repeat(40)], annotations: [] }] };
    const drawing = drawDmnTable("", table);
    expect(drawing.cut).toBe(2);
    // The first column has 30 pixels. Each other column has the cap: 32 characters of 7 pixels and two paddings of 8.
    expect(drawing.width).toBe(20 + 30 + 240 + 240);
    // Two header rows of one line, one rule of 3 lines and one rule of 2 lines.
    expect(drawing.height).toBe(20 + 28 + 28 + 60 + 44);
    expect(texts(drawing.svg).filter((text) => text.endsWith("...")).length).toBe(2);
  });

  test("a long title wraps in the width of the table and counts as a cut text", () => {
    const drawing = drawDmnTable("name ".repeat(100), SMALL);
    expect(drawing.cut).toBe(1);
    expect(drawing.width).toBe(20 + 32 * 9);
    expect(texts(drawing.svg).slice(0, 3)).toEqual(["name name name name name name", "name name name name name name", "name name name name name name..."]);
    expect(drawing.height).toBe(130 + 40);
  });

  test("the thick lines divide the header from the rules and the inputs from the outputs", () => {
    const svg = drawDmnTable("D", SMALL).svg;
    expect(svg).toContain(`<path d="M10 92H163M126 36V120" fill="none" stroke="#000" stroke-width="2.5"/>`);
    expect(svg).toContain(`<rect x="10" y="36" width="153" height="84" fill="none" stroke="#000" stroke-width="1.5"/>`);
  });

  test("the grid has a line for each column and each row, and the line of the header rows starts after the first cell", () => {
    const two = { inputs: ["1"], outputs: ["abc"], annotations: [] };
    const svg = drawDmnTable("D", { ...SMALL, rules: [two, two] }).svg;
    expect(svg).toContain(`<path d="M40 36V148M126 36V148M40 64H163M10 92H163M10 120H163" fill="none" stroke="#000" stroke-width="1"/>`);
  });

  test("the header has a fill for the first cell, the inputs, the outputs and the annotations", () => {
    const svg = drawDmnTable("", { ...SMALL, annotations: ["Why"] }).svg;
    expect([...svg.matchAll(/<rect x="([0-9.]+)" y="10" width="([0-9.]+)" height="56" fill="(#[0-9a-f]+)"\/>/g)].map((match) => match.slice(1))).toEqual([
      ["10", "30", "#eee"],
      ["40", "86", "#dbe9f6"],
      ["126", "37", "#dff0d8"],
      ["163", "37", "#eee"],
    ]);
  });

  test("the width of a column follows its text: two characters at least, and a wide character counts as two", () => {
    const narrow = drawDmnTable("", { policy: "U", hitPolicy: "UNIQUE", inputs: [], outputs: [{ label: "a", name: "" }], annotations: [], rules: [{ inputs: [], outputs: ["1"], annotations: [] }] });
    expect(narrow.width).toBe(20 + 30 + 30);
    const wide = drawDmnTable("", { policy: "U", hitPolicy: "UNIQUE", inputs: [], outputs: [{ label: "\u6f22\u5b57\u6f22\u5b57", name: "" }], annotations: [], rules: [] });
    expect(wide.width).toBe(20 + 30 + 8 * 7 + 16);
    expect(drawDmnTable("", { ...SMALL, policy: "WXYZ" }).width).toBe(173 + 14);
  });

  test("the title has the width of the table before it wraps", () => {
    const long = "x".repeat(40);
    const table: DmnTable = { policy: "U", hitPolicy: "UNIQUE", inputs: [], outputs: [1, 2, 3].map(() => ({ label: long, name: "" })), annotations: [], rules: [] };
    // The table has 30 + 3 * 240 = 750 pixels, so a line of the title has 83 characters at most.
    expect(texts(drawDmnTable("y".repeat(83), table).svg)[0]).toBe("y".repeat(83));
    expect(texts(drawDmnTable("y".repeat(84), table).svg).slice(0, 2)).toEqual(["y".repeat(83), "y"]);
    expect(drawDmnTable("y".repeat(83), table).width).toBe(770);
  });

  test("a table with no column and no rule has no grid line and no line between inputs and outputs", () => {
    const drawing = drawDmnTable("", { policy: "U", hitPolicy: "UNIQUE", inputs: [], outputs: [], annotations: [], rules: [] });
    expect([drawing.width, drawing.height]).toEqual([50, 48]);
    expect(drawing.svg).not.toContain(`d=""`);
    expect(drawing.svg).toContain(`<path d="M10 38H40" fill="none" stroke="#000" stroke-width="2.5"/>`);
    expect([...drawing.svg.matchAll(/<path/g)].length).toBe(1);
    expect([...drawing.svg.matchAll(/<rect/g)].length).toBe(3);
  });

  test("the work of the layout grows with the size of the table", () => {
    const rule = { inputs: ["a b c d e f g h i j k l m n o p q r s t u v w x y z ".repeat(19).trim()], outputs: ["x".repeat(1000)], annotations: [] };
    const big: DmnTable = { ...SMALL, rules: Array.from({ length: 500 }, () => rule) };
    const start = performance.now();
    const drawing = drawDmnTable("D", big);
    expect(performance.now() - start).toBeLessThan(2000);
    expect(drawing.cut).toBe(1000);
    expect(drawing.height).toBe(10 + 26 + 56 + 500 * 60 + 10);
  });
});
