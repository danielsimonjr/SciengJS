import { describe, expect, test } from "bun:test";
import { svgLabels } from "../support/svg-labels.ts";

describe("svgLabels reads the visible labels of an svg", () => {
  test("takes the text of each text element and each foreignObject, sorted and distinct", () => {
    const svg =
      '<svg><text x="1">beta</text><g><foreignObject width="9"><div><span>alpha</span></div></foreignObject></g>' +
      "<text>beta</text><text>Alpha</text></svg>";
    expect(svgLabels(svg)).toEqual(["Alpha", "alpha", "beta"]);
  });

  test("a tag ends a text run, so two tspans give two labels and never one joined word", () => {
    expect(svgLabels("<svg><text><tspan>one</tspan><tspan>two</tspan></text></svg>")).toEqual(["one", "two"]);
  });

  test("decodes the five entities, and an ampersand last so that &amp;lt; stays text", () => {
    expect(svgLabels("<svg><text>a &lt; b &gt; c &quot;d&quot; e&#39;s &amp; f &amp;lt; g&apos;h</text></svg>")).toEqual([
      "a < b > c \"d\" e's & f &lt; g'h",
    ]);
  });

  test("joins the white space of a label and drops an empty label", () => {
    expect(svgLabels("<svg><text>  two \n  words </text><text>   </text><text></text></svg>")).toEqual(["two words"]);
  });

  test("ignores an element that is not a label, and a text element with attributes", () => {
    expect(svgLabels('<svg><title>name</title><desc>note</desc><text class="x" y="2">kept</text></svg>')).toEqual(["kept"]);
  });

  test("an element closes with its own tag, so the text between two labels is not read", () => {
    const svg = "<svg><foreignObject><p>first</p></foreignObject><title>NOT-A-LABEL</title><text>second</text></svg>";
    expect(svgLabels(svg)).toEqual(["first", "second"]);
  });

  test("a document with no label gives an empty list", () => {
    expect(svgLabels('<svg><rect width="1" height="1"/></svg>')).toEqual([]);
  });
});
