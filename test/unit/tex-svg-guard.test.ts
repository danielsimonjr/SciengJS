import { describe, expect, test } from "bun:test";
import { parseFragment } from "parse5";
import { ALLOWED_ATTRIBUTES, ALLOWED_ELEMENTS, checkTexSvg } from "../../src/tex/svg-guard.ts";
import { rejection } from "../support/rejections.ts";

/** An SVG in the shape that the DVI converter writes, with `raw` where the specials of the page go. */
const doc = (raw: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10pt" height="10pt">\n` +
  `<path transform="translate(1 2) scale(0.01 -0.01)" d="M0 0L1 1Z"/>\n<rect x="0" y="0" width="1" height="1"/>\n${raw}\n</svg>\n`;

interface Node {
  nodeName: string;
  tagName?: string;
  attrs?: { name: string; value: string; prefix?: string }[];
  childNodes?: Node[];
  content?: Node;
}

/**
 * An independent check: the HTML parser of the browser stage (parse5) reads the SVG as the pdf page does, and every
 * element and attribute must be on the allow-list, with no script-scheme or remote reference.
 */
function htmlWalk(svg: string): string[] {
  const bad: string[] = [];
  const walk = (n: Node): void => {
    if (n.tagName !== undefined) {
      if (!ALLOWED_ELEMENTS.has(n.tagName) && !ALLOWED_ELEMENTS.has(n.nodeName)) bad.push(`element ${n.tagName}`);
      for (const a of n.attrs ?? []) {
        const name = a.prefix ? `${a.prefix}:${a.name}` : a.name;
        if (name !== "xmlns" && !ALLOWED_ATTRIBUTES.has(name) && ![...ALLOWED_ATTRIBUTES].some((x) => x.toLowerCase() === name)) bad.push(`attribute ${name}`);
        if (/^on/i.test(a.name)) bad.push(`handler ${name}`);
        if (/href$/i.test(a.name) && !a.value.startsWith("#")) bad.push(`href ${a.value}`);
        if (/url\(\s*['"]?(?!#)/i.test(a.value)) bad.push(`url ${a.value}`);
      }
    } else if (n.nodeName === "#comment") bad.push("comment");
    for (const c of n.childNodes ?? []) walk(c);
    if (n.content) walk(n.content);
  };
  walk(parseFragment(svg) as unknown as Node);
  return bad;
}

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
  '<svg overflow="visible" preserveAspectRatio="xMidYMid meet" x="0" y="0" width="1" height="1" viewBox="0 0 1 1"></svg>',
  '<g visibility="hidden" opacity="0.5" fill-opacity="0.5" property="dc:title" content="x &amp; y"></g>',
  '<g fill="rgb(255,0,0)"></g>',
  "</g>",
].join("\n");

describe("the TeX SVG allow-list walk", () => {
  test("an SVG of engine markup and pgf driver markup passes, and the HTML parser finds nothing outside the list", () => {
    const svg = doc(PGF);
    expect(() => checkTexSvg(svg)).not.toThrow();
    expect(htmlWalk(svg)).toEqual([]);
  });

  // Each row: a label, the raw markup that a \special writes, the error code, and a word the message must hold.
  const rows: [string, string, string, string][] = [
    ["script element", "<script>window.x=1</script>", "E_UNSUPPORTED", "script"],
    ["script element in another case", "<SCRIPT>x</SCRIPT>", "E_UNSUPPORTED", "SCRIPT"],
    ["handler attribute", '<rect width="5" height="5" onclick="alert(1)"/>', "E_UNSUPPORTED", "onclick"],
    ["handler attribute in upper case", '<g ONLOAD="x"></g>', "E_UNSUPPORTED", "ONLOAD"],
    ["handler on a nested svg", '<svg onload="x"></svg>', "E_UNSUPPORTED", "onload"],
    ["link element", '<a xlink:href="javascript:alert(1)"><rect width="5" height="5"/></a>', "E_UNSUPPORTED", "a"],
    ["script scheme in xlink:href", '<use xlink:href="javascript:alert(1)"/>', "E_UNSUPPORTED", "xlink:href"],
    ["script scheme in href", '<use href="javascript:alert(1)"/>', "E_UNSUPPORTED", "href"],
    ["script scheme behind a character reference", '<use xlink:href="java&#115;cript:x"/>', "E_UNSUPPORTED", "xlink:href"],
    ["fragment behind a character reference that hides a remote URL", '<use href="&#104;ttp://127.0.0.1/x#a"/>', "E_UNSUPPORTED", "href"],
    ["remote image", '<image href="http://127.0.0.1:1/x.png" width="5" height="5"/>', "E_UNSUPPORTED", "image"],
    ["remote use reference", '<use xlink:href="http://127.0.0.1:1/s.svg#a"/>', "E_UNSUPPORTED", "xlink:href"],
    ["protocol-relative use reference", '<use href="//127.0.0.1/s.svg#a"/>', "E_UNSUPPORTED", "href"],
    ["file use reference", '<use href="file:///etc/passwd#a"/>', "E_UNSUPPORTED", "href"],
    ["foreignObject with a frame", '<foreignObject><iframe src="http://127.0.0.1:1/"></iframe></foreignObject>', "E_UNSUPPORTED", "foreignObject"],
    ["foreignObject with a form", '<foreignObject><form action="http://127.0.0.1:1/"><input/></form></foreignObject>', "E_UNSUPPORTED", "foreignObject"],
    ["style element with an import", "<style>@import url(http://127.0.0.1:1/a.css);</style>", "E_UNSUPPORTED", "style"],
    ["style attribute with a remote url", '<rect style="fill:url(http://127.0.0.1:1/p#a)"/>', "E_UNSUPPORTED", "style"],
    ["style attribute with a CSS escape", '<rect style="fill:u\\72l(http://127.0.0.1:1/p#a)"/>', "E_UNSUPPORTED", "style"],
    ["style attribute with an at-rule", '<rect style="@import \'http://127.0.0.1:1/a.css\'"/>', "E_UNSUPPORTED", "style"],
    ["style attribute with an unknown property", '<rect style="behavior:url(#a)"/>', "E_UNSUPPORTED", "behavior"],
    ["presentation attribute with a CSS escape of url", '<rect fill="u\\72l(http://127.0.0.1:1/p#a)"/>', "E_UNSUPPORTED", "fill"],
    ["presentation attribute with an entity backslash", '<rect stroke="u&#92;72l(http://127.0.0.1:1/p#a)"/>', "E_UNSUPPORTED", "stroke"],
    ["presentation attribute with a CSS comment", '<rect fill="ur/**/l(x)"/>', "E_UNSUPPORTED", "fill"],
    ["animation values with a CSS escape of url", '<animate attributeName="fill" values="red;u\\72l(http://127.0.0.1:1/p#a)"/>', "E_UNSUPPORTED", "values"],
    ["animation values with a remote url", '<animate attributeName="fill" values="red;url(http://127.0.0.1:1/p#a)"/>', "E_UNSUPPORTED", "values"],
    ["presentation attribute with a remote url", '<rect fill="url(http://127.0.0.1:1/p#a)"/>', "E_UNSUPPORTED", "fill"],
    ["mask with a remote url", '<g mask="url( \'//127.0.0.1/m#a\' )"></g>', "E_UNSUPPORTED", "mask"],
    ["animation of href", '<animate attributeName="href" to="javascript:alert(1)"/>', "E_UNSUPPORTED", "attributeName"],
    ["animation of a handler", '<animate attributeName="onbegin" to="x"/>', "E_UNSUPPORTED", "attributeName"],
    ["animation of fill to a remote url", '<animate attributeName="fill" to="url(http://127.0.0.1:1/p#a)"/>', "E_UNSUPPORTED", "to"],
    ["set element", '<set attributeName="href" to="javascript:x"/>', "E_UNSUPPORTED", "set"],
    ["src attribute of the rdf library", '<g src="http://127.0.0.1:1/x"></g>', "E_UNSUPPORTED", "src"],
    ["namespace change to XHTML", '<g xmlns="http://www.w3.org/1999/xhtml"></g>', "E_UNSUPPORTED", "xmlns"],
    ["SVG namespace declared again below the root", '<svg xmlns="http://www.w3.org/2000/svg"></svg>', "E_UNSUPPORTED", "xmlns"],
    ["xlink prefix bound to another namespace", '<g xmlns:xlink="http://127.0.0.1:1/"></g>', "E_UNSUPPORTED", "xmlns:xlink"],
    ["entity that decodes to a character reference in href", '<use href="&amp;#106;avascript:x"/>', "E_UNSUPPORTED", "href"],
    ["xml:base",'<g xml:base="http://127.0.0.1:1/"></g>', "E_UNSUPPORTED", "xml:base"],
    ["CDATA section", "<g><![CDATA[<script>x</script>]]></g>", "E_INPUT", "a comment, a declaration"],
    ["document type with an entity", '<!DOCTYPE svg [<!ENTITY e SYSTEM "http://127.0.0.1:1/">]>', "E_INPUT", "a comment, a declaration"],
    ["processing instruction", '<?xml-stylesheet href="http://127.0.0.1:1/a.css"?>', "E_INPUT", "a comment, a declaration"],
    ["comment", "<!-- x -->", "E_INPUT", "a comment, a declaration"],
    ["entity reference in text", "&lt;script&gt;", "E_INPUT", "text"],
    ["unknown entity in a value", '<g id="&e;"></g>', "E_INPUT", "entity"],
    ["text content", "<g>hello</g>", "E_INPUT", "text"],
    ["close of the root to escape it", "</svg><script>x</script><svg>", "E_INPUT", "svg"],
    ["close with no open element", "</g></g>", "E_INPUT", "g"],
    ["stray close of a color pop", "</g>", "E_INPUT", "g"],
    ["element left open", '<g fill="rgb(1,2,3)">', "E_INPUT", "g"],
    ["tag left open", '<path d="M0 0', "E_INPUT", "tag"],
    ["crossed tags", "<g><clipPath></g></clipPath>", "E_INPUT", "g"],
    ["value with no quotes", "<g id=x></g>", "E_INPUT", "attribute"],
    ["duplicate attribute", '<g id="a" id="b"></g>', "E_INPUT", "id"],
    ["less-than sign in a value", '<g id="a<b"></g>', "E_INPUT", "attribute"],
    ["attributes with no space between", '<g id="a"fill="red"></g>', "E_INPUT", "attribute"],
    ["slash between attributes", '<g/onclick="x"></g>', "E_INPUT", "tag"],
  ];

  for (const [label, raw, code, word] of rows) {
    test(`rejects: ${label}`, () => {
      const err = rejection(() => checkTexSvg(doc(raw)));
      expect(err.code).toBe(code as never);
      expect(err.message).toContain(word);
      expect(err.message).toContain("\\special");
    });
  }

  test("an SVG that does not start with the root element of the converter rejects", () => {
    expect(rejection(() => checkTexSvg("<g></g>")).code).toBe("E_INPUT");
    expect(rejection(() => checkTexSvg('<svg xmlns="http://www.w3.org/1999/xhtml"></svg>')).code).toBe("E_UNSUPPORTED");
    expect(rejection(() => checkTexSvg(`${doc("")}<g></g>`)).code).toBe("E_INPUT");
    expect(rejection(() => checkTexSvg("")).message).toContain("no root svg element");
    expect(rejection(() => checkTexSvg(" \n")).code).toBe("E_INPUT");
    expect(rejection(() => checkTexSvg('<svg xmlns="http://www.w3.org/2000/svg"><g>')).message).toContain("does not close");
    expect(() => checkTexSvg('<svg xmlns="http://www.w3.org/2000/svg"/>')).not.toThrow();
    expect(rejection(() => checkTexSvg('<svg xmlns="http://www.w3.org/2000/svg"/><svg xmlns="http://www.w3.org/2000/svg"/>')).code).toBe("E_INPUT");
  });

  test("the walk is linear: a fragment 8 times longer costs less than 32 times the steps of time", () => {
    const body = (n: number): string => '<g fill="rgb(0,0,0)"><path d="M0 0L1 1"/></g>'.repeat(n);
    const time = (n: number): number => {
      const svg = doc(body(n));
      const t0 = performance.now();
      checkTexSvg(svg);
      return performance.now() - t0;
    };
    time(2000);
    const small = Math.max(time(20000), 1);
    const large = time(160000);
    expect(large / small).toBeLessThan(32);
  });

  test("a long fragment with a script at its end rejects", () => {
    const err = rejection(() => checkTexSvg(doc(`${"<g>".repeat(50000)}<script>x</script>${"</g>".repeat(50000)}`)));
    expect(err.code).toBe("E_UNSUPPORTED");
  });
});
