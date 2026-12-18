import { describe, expect, test } from "bun:test";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import { rejection } from "../support/rejections.ts";
import { invariantFaults } from "../support/svg-invariant.ts";

/**
 * The SVG of the TeX stage goes through the shared sanitiser. These rows hold the markup that a TeX `\special` can
 * write: the pgf driver markup must keep its bytes, and each payload must leave no fault of the invariant walk.
 */
const doc = (raw: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10pt" height="10pt">\n` +
  `<path transform="translate(1 2) scale(0.01 -0.01)" d="M0 0L1 1Z"/>\n<rect x="0" y="0" width="1" height="1"/>\n${raw}\n</svg>\n`;

/** Markup that the pgf driver writes (pgfsys-common-svg.def), with a path tag that spans specials. */
const PGF = [
  '<g stroke="rgb(0,0,0)" stroke-width="0.4" stroke-miterlimit="10" transform="matrix(1 0 0 1 2 3)">',
  '<path d="', "M 0 0 L 10 10", '"/>',
  '<clipPath id="pgfcp1"><path d="M0 0h5v5z"/></clipPath><g clip-path="url(#pgfcp1)"><use xlink:href="#pgfcp1"/></g>',
  '<linearGradient id="pgfsh1" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="rgb(255,0,0)"/></linearGradient>',
  '<rect width="2" height="2" style="fill:url(#pgfsh1); stroke:none"/>',
  '<marker id="pgfm1" markerUnits="userSpaceOnUse" orient="auto" overflow="visible"><use xlink:href="#pgfs1" transform="scale(-1,-1)"/></marker>',
  '<animate attributeName="opacity" begin="0s" dur="2s" from="0" to="1" fill="freeze"/>',
  '<animateTransform attributeName="transform" type="rotate" values="0;90" dur="1s"/>',
  '<animateMotion dur="2s" path="M0 0L1 1" rotate="auto" keyPoints="0;1" keyTimes="0;1" calcMode="linear"/>',
  '<svg overflow="visible" preserveAspectRatio="xMidYMid meet" x="0" y="0" width="1" height="1" viewBox="0 0 1 1"></svg>',
  '<g visibility="hidden" opacity="0.5" fill-opacity="0.5"></g>',
  '<g fill="rgb(255,0,0)"></g>',
  "</g>",
].join("\n");

describe("the TeX markup through the shared sanitiser", () => {
  test("the markup of the converter and of the pgf driver keeps its bytes, and the root gets the xlink declaration", () => {
    // The pgf driver writes xlink:href, and the converter writes no xmlns:xlink. With the declaration on the root, an XML
    // reader with namespaces reads the output.
    const svg = doc(PGF);
    const out = sanitizeSvg(svg);
    expect(out.svg === svg.replace("<svg ", '<svg xmlns:xlink="http://www.w3.org/1999/xlink" ')).toBe(true);
    expect(out.warnings).toEqual([]);
    expect(invariantFaults(out.svg)).toEqual([]);
  });

  // Each row: a label and the raw markup that a \special writes. The sanitiser removes it and gives a warning.
  const removed: [string, string][] = [
    ["script element", "<script>window.x=1</script>"],
    ["handler attribute", '<rect width="5" height="5" onclick="alert(1)"/>'],
    ["handler on a nested svg", '<svg onload="x"></svg>'],
    ["script scheme in a link", '<a xlink:href="javascript:alert(1)"><rect width="5" height="5"/></a>'],
    ["script scheme in use", '<use xlink:href="javascript:alert(1)"/>'],
    ["script scheme behind a character reference", '<use xlink:href="java&#115;cript:x"/>'],
    ["remote image", '<image href="http://127.0.0.1:1/x.png" width="5" height="5"/>'],
    ["remote use reference", '<use xlink:href="http://127.0.0.1:1/s.svg#a"/>'],
    ["protocol-relative use reference", '<use href="//127.0.0.1/s.svg#a"/>'],
    ["file use reference", '<use href="file:///etc/passwd#a"/>'],
    ["foreignObject with a frame", '<foreignObject><iframe src="http://127.0.0.1:1/"></iframe></foreignObject>'],
    ["foreignObject with a form", '<foreignObject><form action="http://127.0.0.1:1/"><input/></form></foreignObject>'],
    ["foreignObject with a remote img", '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src="http://127.0.0.1:1/y"/></body></foreignObject>'],
    ["style element with an import", "<style>@import url(http://127.0.0.1:1/a.css);</style>"],
    ["style attribute with a remote url", '<rect style="fill:url(http://127.0.0.1:1/p#a)"/>'],
    ["style attribute with a CSS escape", '<rect style="fill:u\\72l(http://127.0.0.1:1/p#a)"/>'],
    ["presentation attribute with a remote url", '<rect fill="url(http://127.0.0.1:1/p#a)"/>'],
    ["presentation attribute with a CSS escape of url", '<rect fill="u\\72l(http://127.0.0.1:1/p#a)"/>'],
    ["presentation attribute with an entity backslash", '<rect stroke="u&#92;72l(http://127.0.0.1:1/p#a)"/>'],
    ["mask with a remote url", "<g mask=\"url( '//127.0.0.1/m#a' )\"></g>"],
    ["animation of href", '<animate attributeName="href" to="javascript:alert(1)"/>'],
    ["animation of xlink:href", '<animate attributeName="xlink:href" values="#a;javascript:alert(1)"/>'],
    ["animation of a handler", '<animate attributeName="onbegin" to="x"/>'],
    ["animation of style", '<animate attributeName="style" to="fill:url(http://127.0.0.1:1/p#a)"/>'],
    ["animation of fill to a remote url", '<animate attributeName="fill" to="url(http://127.0.0.1:1/p#a)"/>'],
    ["animation values with a CSS escape", '<animate attributeName="fill" values="red;u\\72l(http://127.0.0.1:1/p#a)"/>'],
    ["set element", '<set attributeName="href" to="javascript:x"/>'],
    ["rdf src attribute", '<g src="http://127.0.0.1:1/x"></g>'],
    ["xml:base", '<g xml:base="http://127.0.0.1:1/"></g>'],
    ["long nesting with a script at its end", `${"<g>".repeat(5000)}<script>x</script>${"</g>".repeat(5000)}`],
  ];
  for (const [label, raw] of removed) {
    test(`removes: ${label}`, () => {
      const out = sanitizeSvg(doc(raw));
      expect(invariantFaults(out.svg)).toEqual([]);
      expect(out.warnings.length).toBeGreaterThan(0);
      expect(out.svg).not.toContain("127.0.0.1");
      expect(out.svg.toLowerCase()).not.toContain("javascript");
    });
  }

  test("a CDATA section stays text: no element comes out of it", () => {
    const out = sanitizeSvg(doc("<g><![CDATA[<script>x</script>]]></g>"));
    expect(invariantFaults(out.svg)).toEqual([]);
  });

  // Markup that is not well-formed rejects: the sanitiser never repairs it.
  const rejected: [string, string][] = [
    ["document type with an entity", '<!DOCTYPE svg [<!ENTITY e SYSTEM "http://127.0.0.1:1/">]>'],
    ["close of the root to escape it", "</svg><script>x</script><svg>"],
    ["stray close of a color pop", "</g>"],
    ["element left open", '<g fill="rgb(1,2,3)">'],
    ["tag left open", '<path d="M0 0'],
    ["crossed tags", "<g><clipPath></g></clipPath>"],
    ["value with no quotes", "<g id=x></g>"],
    ["less-than sign in a value", '<g id="a<b"></g>'],
    ["slash between attributes", '<g/onclick="x"></g>'],
  ];
  for (const [label, raw] of rejected) {
    test(`rejects with E_INPUT: ${label}`, () => {
      expect(rejection(() => sanitizeSvg(doc(raw))).code).toBe("E_INPUT");
    });
  }
});
