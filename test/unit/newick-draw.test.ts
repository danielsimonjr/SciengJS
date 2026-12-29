import { describe, expect, test } from "bun:test";
import { drawNewickTree, layoutTree, scaleBarLength } from "../../src/newick/draw.ts";
import { readNewick } from "../../src/newick/reader.ts";
import { readNewickLayout, renderNewickSvg } from "../../src/newick/render.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import { rejection } from "../support/rejections.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const rect = (source: string) => layoutTree(readNewick(source), "rectangular");
const clad = (source: string) => layoutTree(readNewick(source), "cladogram");
const TREE = "((A:1,B:2):1,C:4);";

describe("the Newick layout: rows", () => {
  test("each leaf has one row in the sequence of the source, and a group is at the middle of its children", () => {
    expect(rect(TREE).row).toEqual([1.25, 0.5, 0, 1, 2]);
    expect(clad(TREE).row).toEqual([1.25, 0.5, 0, 1, 2]);
  });

  test("the middle is between the first child and the last child", () => {
    expect(rect("(A,B,C,(D,E));").row).toEqual([1.75, 0, 1, 2, 3.5, 3, 4]);
  });

  test("a group with one child is on the row of its child", () => {
    expect(rect("((A)B,C)D;").row).toEqual([0.5, 0, 0, 1]);
  });
});

describe("the Newick layout: rectangular", () => {
  test("the position of a node is the sum of the lengths from the root", () => {
    expect(rect(TREE)).toMatchObject({ x: [0, 1, 2, 3, 4], span: 4, scaled: true, warnings: [] });
  });

  test("with no length in the tree, each branch counts as 1 and the drawing has no scale", () => {
    expect(rect("((A,B),C);")).toMatchObject({ x: [0, 1, 2, 2, 1], span: 2, scaled: false, warnings: [] });
  });

  test("the length of the root is not a branch: it does not move a node and does not give the tree a scale", () => {
    expect(rect("(A,B):5;")).toMatchObject({ x: [0, 1, 1], span: 1, scaled: false, warnings: [] });
    expect(rect("(A:2,B:1):5;")).toMatchObject({ x: [0, 2, 1], span: 2, scaled: true, warnings: [] });
  });

  test("with a length in the tree, a branch with no length counts as 0 and gives one warning", () => {
    expect(rect("((A:1,B),C:2);")).toMatchObject({
      x: [0, 0, 1, 0, 2],
      span: 2,
      scaled: true,
      warnings: ["branches with no length: 2; each of them counts as 0"],
    });
  });

  test("a negative length draws as 0 and gives one warning", () => {
    expect(rect("(A:-1,(B:-0.5,C:3):2);")).toMatchObject({
      x: [0, 0, 2, 2, 5],
      span: 5,
      warnings: ["branches with a negative length: 2; each of them draws as 0"],
    });
  });

  test("the warning of the absent lengths is before the warning of the negative lengths", () => {
    expect(rect("(A:-1,B,C:1);").warnings).toEqual([
      "branches with no length: 1; each of them counts as 0",
      "branches with a negative length: 1; each of them draws as 0",
    ]);
  });

  test("a length of 0 is a length", () => {
    expect(rect("(A:0,B:0);")).toMatchObject({ x: [0, 0, 0], span: 0, scaled: false, warnings: [] });
    expect(rect("(A:0,B:1);")).toMatchObject({ x: [0, 0, 1], span: 1, scaled: true, warnings: [] });
    // The length 0 of A makes the tree a tree with lengths: B counts as 0, with the warning.
    expect(rect("(A:0,B);")).toMatchObject({ x: [0, 0, 0], span: 0, scaled: false, warnings: ["branches with no length: 1; each of them counts as 0"] });
  });

  test("a sum of lengths that is not finite rejects with E_INPUT", () => {
    const err = rejection(() => rect("(A:1e308,(B:1e308):1e308);"));
    expect([err.code, err.message]).toEqual(["E_INPUT", "the sum of the branch lengths is not a finite number"]);
  });
});

describe("the Newick layout: cladogram", () => {
  test("each leaf is at the same position, and a group is one step before its deepest child", () => {
    expect(clad(TREE)).toMatchObject({ x: [0, 1, 2, 2, 2], span: 2, scaled: false, warnings: [] });
    expect(clad("(A,(B,(C,(D,E))));")).toMatchObject({ x: [0, 4, 1, 4, 2, 4, 3, 4, 4], span: 4 });
    expect(clad("((((D,E),C),B),A);")).toMatchObject({ x: [0, 1, 2, 3, 4, 4, 4, 4, 4], span: 4 });
  });

  test("the layout ignores each length and gives no warning", () => {
    expect(clad("(A:-1,(B,C:1e308):1e308);")).toMatchObject({ x: [0, 2, 1, 2, 2], span: 2, scaled: false, warnings: [] });
  });

  test("one leaf is at the left edge", () => {
    expect(clad("A;")).toMatchObject({ x: [0], row: [0], span: 0 });
    expect(rect("A:3;")).toMatchObject({ x: [0], row: [0], span: 0, scaled: false });
  });
});

describe("the scale bar", () => {
  test("the length is 1, 2 or 5 times a power of 10, and not more than a quarter of the longest path", () => {
    const cases: [number, number][] = [
      [4, 1], [7.9, 1], [8, 2], [10, 2], [19.9, 2], [20, 5], [39.9, 5], [40, 10], [79, 10], [80, 20],
      [0.4, 0.1], [0.8, 0.2], [2, 0.5], [0.0009, 0.0002], [4000, 1000], [4e21, 1e21], [1, 0.2], [3.9, 0.5], [4e-7, 1e-7],
      [3.9999999999999996, 0.5], [4.000000000000001, 1], [400, 100], [4e6, 1e6], [4e-6, 1e-6], [4e300, 1e300], [2e-323, 5e-324],
      [20.000000000000004, 5], [19.999999999999996, 2], [8.000000000000002, 2], [7.999999999999999, 1],
    ];
    for (const [span, bar] of cases) expect([span, scaleBarLength(span)]).toEqual([span, bar]);
  });

  test("each power of 10 from 1e-300 to 1e300 is the bar of 4 times that power", () => {
    for (let power = -300; power <= 300; power += 1) {
      const bar = Number(`1e${power}`);
      expect([power, scaleBarLength(Number(`4e${power}`))]).toEqual([power, bar]);
      expect([power, scaleBarLength(Number(`8e${power}`))]).toEqual([power, Number(`2e${power}`)]);
      expect([power, scaleBarLength(Number(`2e${power + 1}`))]).toEqual([power, Number(`5e${power}`)]);
    }
  });

  test("a span whose quarter is not above 0 gives 0", () => {
    expect(scaleBarLength(5e-324)).toBe(0);
    expect(scaleBarLength(0)).toBe(0);
    expect(scaleBarLength(-4)).toBe(0);
    expect(scaleBarLength(Number.NaN)).toBe(0);
  });
});

describe("the Newick drawing", () => {
  test("the rectangular drawing of a small tree, byte for byte", () => {
    const drawing = drawNewickTree(readNewick(TREE), "rectangular");
    // The tree part is 480 wide for the span 4: 120 for each unit. The rows are 18 high. The widest name ends at 490 + 6 + 7.
    expect(drawing.width).toBe(513);
    // 10 margin, 3 rows of 18, 30 for the scale bar, 10 margin.
    expect(drawing.height).toBe(104);
    expect(drawing.warnings).toEqual([]);
    expect(drawing.svg).toBe(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" width="513" height="104" viewBox="0 0 513 104">',
        '<rect width="513" height="104" fill="#fff"/>',
        '<path d="M10 28H130M130 19H250M130 37H370M10 55H490M10 28V55M130 19V37" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="square"/>',
        '<text x="256" y="23" text-anchor="start" font-family="sans-serif" font-size="12" fill="#000">A</text>',
        '<text x="376" y="41" text-anchor="start" font-family="sans-serif" font-size="12" fill="#000">B</text>',
        '<text x="496" y="59" text-anchor="start" font-family="sans-serif" font-size="12" fill="#000">C</text>',
        '<path d="M10 76H130M10 72V80M130 72V80" fill="none" stroke="#000" stroke-width="1.5"/>',
        '<text x="70" y="92" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#000">1</text>',
        "</svg>",
        "",
      ].join("\n"),
    );
  });

  test("the cladogram drawing has each leaf at the right edge of the tree part and no scale bar", () => {
    const drawing = drawNewickTree(readNewick(TREE), "cladogram");
    expect(drawing.width).toBe(513);
    expect(drawing.height).toBe(74);
    expect(drawing.svg).toContain('<path d="M10 28H250M250 19H490M250 37H490M10 55H490M10 28V55M250 19V37" fill="none"');
    expect(drawing.svg.match(/<path /g)?.length).toBe(1);
    expect(drawing.svg.match(/<text x="496" /g)?.length).toBe(3);
  });

  test("a tree with no length has no scale bar, and its warnings come from the layout", () => {
    expect(drawNewickTree(readNewick("((A,B),C);"), "rectangular").svg.match(/<path /g)?.length).toBe(1);
    const drawing = drawNewickTree(readNewick("((A:1,B),C:2);"), "rectangular");
    expect(drawing.warnings).toEqual(["branches with no length: 2; each of them counts as 0"]);
    expect(drawing.svg.match(/<path /g)?.length).toBe(2);
  });

  test("the name column has the width of the longest name", () => {
    const twenty = "n".repeat(20);
    // The longest name has 20 characters of 7: the drawing ends at 490 + 6 + 140 + 10.
    expect(drawNewickTree(readNewick(`(short:1,${twenty}:1);`), "rectangular").width).toBe(646);
    // The deepest leaf has no name, and a leaf at the half has the name: 250 + 6 + 140 + 10 is less than 490 + 10.
    expect(drawNewickTree(readNewick(`(:2,${twenty}:1);`), "rectangular").width).toBe(500);
    expect(drawNewickTree(readNewick(`(:2,${"n".repeat(37)}:1);`), "rectangular").width).toBe(250 + 6 + 37 * 7 + 10);
  });

  test("a leaf with no name has no text element", () => {
    const svg = drawNewickTree(readNewick("(,B);"), "rectangular").svg;
    expect(svg.match(/<text /g)?.length).toBe(1);
  });

  test("the name and the support value of a group are a small text at the node", () => {
    const drawing = drawNewickTree(readNewick("((A:1,B:1)95:1,(C:1,D:1)'in < group':1)root;"), "rectangular");
    expect(drawing.svg).toContain('<text x="13" y="49.5" text-anchor="start" font-family="sans-serif" font-size="10" fill="#000">root</text>');
    expect(drawing.svg).toContain('<text x="253" y="31.5" text-anchor="start" font-family="sans-serif" font-size="10" fill="#000">95</text>');
    expect(drawing.svg).toContain('<text x="253" y="67.5" text-anchor="start" font-family="sans-serif" font-size="10" fill="#000">in &lt; group</text>');
  });

  test("the text of a group makes the drawing wider when it ends after each leaf name", () => {
    const text = "g".repeat(100);
    // The group is at 250, its text starts 3 after it and has 100 characters of 6.
    expect(drawNewickTree(readNewick(`((A:1,B:1)${text}:1,C:2);`), "rectangular").width).toBe(250 + 3 + 600 + 10);
  });

  test("a tree of one leaf is one name with no line", () => {
    const drawing = drawNewickTree(readNewick("A:1;"), "rectangular");
    expect([drawing.width, drawing.height]).toEqual([33, 38]);
    expect(drawing.svg).not.toContain("<path");
    expect(drawing.svg).toContain('<text x="16" y="23" ');
    const empty = drawNewickTree(readNewick(";"), "cladogram");
    expect([empty.width, empty.height]).toEqual([20, 38]);
    expect(empty.svg).not.toContain("<text");
  });

  test("a tree whose paths all have the length 0 has each node at the left edge and no scale bar", () => {
    const drawing = drawNewickTree(readNewick("(A:0,B:0);"), "rectangular");
    expect(drawing.svg).toContain('<path d="M10 19H10M10 37H10M10 19V37" ');
    expect([drawing.width, drawing.height]).toEqual([33, 56]);
    expect(drawing.svg.match(/<path /g)?.length).toBe(1);
  });

  test("a group with one child has no vertical line", () => {
    expect(drawNewickTree(readNewick("((A:1):1);"), "rectangular").svg).toContain('<path d="M10 19H250M250 19H490" ');
  });

  test("a scale bar with a small round length and a coordinate with decimals", () => {
    const drawing = drawNewickTree(readNewick("(A:0.0003,B:0.0007);"), "rectangular");
    // A quarter of 0.0007 is 0.000175: the bar is 0.0001 long, a seventh of 480.
    expect(drawing.svg).toContain('<path d="M10 58H78.57M10 54V62M78.57 54V62" ');
    expect(drawing.svg).toContain('<text x="44.29" y="74" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#000">0.0001</text>');
    expect(drawing.svg).toContain("M10 19H215.71M10 37H490M10 19V37");
  });

  test("a span below each round length draws no scale bar", () => {
    const drawing = drawNewickTree(readNewick("(A:5e-324,B:5e-324);"), "rectangular");
    expect(drawing.svg.match(/<path /g)?.length).toBe(1);
    expect(drawing.height).toBe(56);
  });

  test("each name goes through the XML escape, and the sanitiser changes nothing", () => {
    const source = `('<script>alert(1)</script>':1,'a&b"c':1)'</text><svg onload=x>';`;
    const drawing = drawNewickTree(readNewick(source), "rectangular");
    expect(drawing.svg).toContain(">&lt;script&gt;alert(1)&lt;/script&gt;</text>");
    expect(drawing.svg).toContain(">a&amp;b&quot;c</text>");
    expect(drawing.svg).toContain(">&lt;/text&gt;&lt;svg onload=x&gt;</text>");
    expect(drawing.svg).not.toContain("<script");
    expect(xmlErrors(drawing.svg)).toEqual([]);
    expect(sanitizeSvg(drawing.svg)).toEqual({ svg: drawing.svg, warnings: [] });
  });

  test("the drawing replaces forbidden XML characters before sanitisation", () => {
    const drawing = drawNewickTree(readNewick("('A\u0001B',C)'D\uD800E';"), "cladogram");
    expect(drawing.svg).toContain(">A\uFFFDB</text>");
    expect(drawing.svg).toContain(">D\uFFFDE</text>");
    expect(xmlErrors(drawing.svg)).toEqual([]);
    expect(sanitizeSvg(drawing.svg)).toEqual({ svg: drawing.svg, warnings: [] });
  });

  test("the largest tree draws in linear time", () => {
    const leaves = Array.from({ length: 2000 }, (_, index) => `t${index}:${index % 7}`).join(",");
    const drawing = drawNewickTree(readNewick(`(${leaves});`), "rectangular");
    expect(drawing.height).toBe(10 + 2000 * 18 + 30 + 10);
    expect(drawing.svg.match(/<text /g)?.length).toBe(2001);
  });

  test("a deep tree draws with no recursion", () => {
    const deep = "(".repeat(256) + "A" + "):1".repeat(256) + ";";
    expect(drawNewickTree(readNewick(deep), "rectangular").height).toBe(68);
    expect(drawNewickTree(readNewick(deep), "cladogram").height).toBe(38);
  });
});

describe("the Newick render", () => {
  test("the render is the sanitised drawing with the warnings of the layout", () => {
    const out = renderNewickSvg("((A:1,B),C:2);", "rectangular");
    const drawing = drawNewickTree(readNewick("((A:1,B),C:2);"), "rectangular");
    expect(out).toEqual({ svg: drawing.svg, width: drawing.width, height: drawing.height, warnings: ["branches with no length: 2; each of them counts as 0"] });
    expect(renderNewickSvg(TREE, "cladogram").svg).toBe(drawNewickTree(readNewick(TREE), "cladogram").svg);
  });

  test("a name with a character that XML forbids shows U+FFFD and gives one warning", () => {
    const out = renderNewickSvg("('a\u0001b':1,(C:1,D:1)'e\u0002f':1);", "rectangular");
    expect(out.svg).toContain(">a\uFFFDb</text>");
    expect(out.svg).toContain(">e\uFFFDf</text>");
    expect(out.warnings).toEqual(["each character outside the XML 1.0 range is shown as U+FFFD"]);
    expect(renderNewickSvg("(A:1,B:1);", "rectangular").warnings).toEqual([]);
  });

  test("the option layout has the default rectangular and rejects another value", () => {
    expect(readNewickLayout({})).toBe("rectangular");
    expect(readNewickLayout({ layout: "rectangular", scale: 2 })).toBe("rectangular");
    expect(readNewickLayout({ layout: "cladogram" })).toBe("cladogram");
    for (const bad of ["radial", "", 1, null, ["cladogram"]]) {
      const err = rejection(() => readNewickLayout({ layout: bad }));
      expect([err.code, err.message]).toEqual(["E_INPUT", "option layout must be rectangular or cladogram"]);
    }
  });
});
