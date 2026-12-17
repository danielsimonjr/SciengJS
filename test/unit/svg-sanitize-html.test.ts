import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import { readXml, type XmlElement } from "../../src/xml/strict.ts";

// The sanitiser output must give the same elements to an XML reader and to an HTML parser. A page can hold an SVG
// inline, and then the HTML parser reads it. This test reads each output both ways and compares the elements.

type HtmlNode = DefaultTreeAdapterMap["node"];
type HtmlElement = DefaultTreeAdapterMap["element"];

const S = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">';
const wrap = (body: string): string => `${S}${body}</svg>`;
const LINK = '<a href="https://example.org/live">x</a>';

/** One element as a line: its parent, its name and its attribute names. A style element adds its text. */
function line(parent: string, name: string, attributes: string[], style: string | undefined): string {
  const names = attributes.map((a) => a.toLowerCase()).sort().join(",");
  return `${parent.toLowerCase()} > ${name.toLowerCase()} [${names}]${style === undefined ? "" : ` {${style}}`}`;
}

function xmlLines(svg: string): Set<string> {
  const { root } = readXml(svg.slice(svg.indexOf("<svg")), { maxElements: 1_000_000 });
  const out = new Set<string>();
  const walk = (el: XmlElement, parent: string): void => {
    out.add(line(parent, el.name, el.attributes.map((a) => a.name), el.local === "style" ? el.text : undefined));
    for (const child of el.children) walk(child, el.name);
  };
  walk(root, "");
  return out;
}

function htmlLines(svg: string): Set<string> {
  const out = new Set<string>();
  const walk = (node: HtmlNode, parent: string): void => {
    if (!("tagName" in node)) return;
    const el = node as HtmlElement;
    const attributes = el.attrs
      .filter((a) => a.prefix !== "xmlns" && a.name !== "xmlns")
      .map((a) => (a.prefix === undefined || a.prefix === "" ? a.name : `${a.prefix}:${a.name}`));
    const style =
      el.tagName === "style"
        ? el.childNodes.map((c) => ("value" in c && c.nodeName === "#text" ? c.value : "")).join("")
        : undefined;
    out.add(line(parent, el.tagName, attributes, style));
    for (const child of el.childNodes) walk(child, el.tagName);
  };
  for (const child of parseFragment(svg).childNodes) walk(child, "");
  return out;
}

/** The lines that the HTML parser gives and the XML reader does not. An empty list is a pass. */
function htmlOnly(svg: string): string[] {
  const xml = xmlLines(svg);
  return [...htmlLines(svg)].filter((item) => !xml.has(item));
}

describe("sanitizeSvg: the HTML parser finds no element that the XML reader does not find", () => {
  test("each expected SVG of the corpus", () => {
    const root = path.join(import.meta.dir, "..", "corpus");
    let count = 0;
    for (const dir of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      for (const name of readdirSync(path.join(root, dir.name)).filter((n) => n.endsWith(".expected.svg"))) {
        const { svg } = sanitizeSvg(readFileSync(path.join(root, dir.name, name), "utf8"));
        expect([`${dir.name}/${name}`, htmlOnly(svg)]).toEqual([`${dir.name}/${name}`, []]);
        count++;
      }
    }
    expect(count).toBeGreaterThan(150);
  });

  const inputs: Array<[string, string]> = [
    ["a comment that an HTML parser ends early", wrap(`<!-->${LINK}-->`)],
    ["a comment that starts with ->", wrap(`<!--->${LINK}-->`)],
    ["a CDATA section in an HTML element", wrap(`<foreignObject><div><![CDATA[ >${LINK} ]]></div></foreignObject>`)],
    ["a CDATA section in a title in a desc", wrap(`<desc><title><![CDATA[</title>${LINK}]]></title></desc>`)],
    ["a comment in a title in a desc", wrap(`<desc><title><!-- </title>${LINK} --></title></desc>`)],
    ["a style element in a title", wrap(`<title><style><![CDATA[</style>${LINK}]]></style></title>`)],
    ["a comment in a style element in a desc", wrap("<desc><style><!-- a{fill:url(http://h/x)} --></style></desc>")],
    ["an empty div before an SVG style element", wrap("<foreignObject><div/></foreignObject><style>a{fill:red}</style>")],
    ["an empty span before an SVG link", wrap(`<foreignObject><span/></foreignObject>${LINK}`)],
  ];
  for (const [what, input] of inputs) {
    test(what, () => {
      expect(htmlOnly(sanitizeSvg(input).svg)).toEqual([]);
    });
  }
});
