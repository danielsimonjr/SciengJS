import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse, parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { RenderError } from "../../src/errors.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import { readXml, type XmlElement } from "../../src/xml/strict.ts";

// The sanitiser output must give the same elements to an XML reader and to an HTML parser. A page can hold an SVG
// inline in any element of its body, and the HTML parser then reads the content of a foreignObject in the insertion
// mode of that host element. This test reads each output with the XML reader, and with parse5 in each host element.
// Each reading must give one svg element with the same element tree: the same namespaces, names and attribute names.

type HtmlNode = DefaultTreeAdapterMap["node"];
type HtmlElement = DefaultTreeAdapterMap["element"];

const S = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">';
const X = ' xmlns="http://www.w3.org/1999/xhtml"';
const wrap = (body: string): string => `${S}${body}</svg>`;
const LINK = '<a href="https://example.org/live">x</a>';

/** One element and its child elements as text. A style element adds its text. */
function tree(namespace: string, name: string, attributes: string[], children: string[], style: string | undefined): string {
  const names = attributes.map((a) => a.toLowerCase()).sort().join(",");
  return `${namespace} ${name.toLowerCase()} [${names}]${style === undefined ? "" : ` {${style}}`} (${children.join(" ")})`;
}

function xmlTree(svg: string): string {
  const { root } = readXml(svg.slice(svg.indexOf("<svg")), { maxElements: 1_000_000 });
  const walk = (el: XmlElement): string =>
    tree(el.namespace, el.local, el.attributes.map((a) => a.name), el.children.map(walk), el.local === "style" ? el.text : undefined);
  return walk(root);
}

function isElement(node: HtmlNode): node is HtmlElement {
  return "tagName" in node;
}

function htmlTree(el: HtmlElement): string {
  const attributes = el.attrs
    .filter((a) => a.prefix !== "xmlns" && a.name !== "xmlns")
    .map((a) => (a.prefix === undefined || a.prefix === "" ? a.name : `${a.prefix}:${a.name}`));
  const style =
    el.tagName === "style" ? el.childNodes.map((c) => ("value" in c && c.nodeName === "#text" ? c.value : "")).join("") : undefined;
  return tree(el.namespaceURI, el.tagName, attributes, el.childNodes.filter(isElement).map(htmlTree), style);
}

/** The first element of a name in document order. */
function find(node: HtmlNode, name: string): HtmlElement {
  const stack: HtmlNode[] = [node];
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    if (isElement(next) && next.tagName === name) return next;
    if ("childNodes" in next) stack.push(...[...next.childNodes].reverse());
  }
  throw new Error(`the page has no ${name}`);
}

/** The host elements, each with the markup of a page that opens it. */
const HOSTS: Array<[string, string]> = [
  ["body", ""],
  ["div", "<div>"],
  ["p", "<p>"],
  ["li", "<ul><li>"],
  ["a", '<a href="h">'],
  ["b", "<b>"],
  ["td", "<table><tr><td>"],
  ["th", "<table><tr><th>"],
  ["caption", "<table><caption>"],
  ["table", "<table>"],
  ["tbody", "<table><tbody>"],
  ["thead", "<table><thead>"],
  ["tfoot", "<table><tfoot>"],
  ["tr", "<table><tr>"],
  ["colgroup", "<table><colgroup>"],
];

/**
 * The hosts in the table insertion modes. HTML permits no svg there, so the parser moves the svg out of the table, to
 * the place before it, and it reads the content of a foreignObject by the rules of the table.
 */
const TABLE_HOSTS: ReadonlySet<string> = new Set(["table", "tbody", "thead", "tfoot", "tr", "colgroup"]);

/** A page that holds each host element. Each one is the context element of a parse5 fragment. */
const CONTEXTS = parse(
  '<!DOCTYPE html><div></div><p></p><ul><li></li></ul><a href="h"></a><b></b><table><caption></caption><tr><td></td><th></th></tr></table>' +
    "<table><colgroup></colgroup><thead></thead><tfoot></tfoot></table>",
);

/**
 * The nodes of a page reading that must be the one svg: the children of the host, or, for a table host, the children
 * of the body other than the table. The table then holds only the elements that open the host, and no text.
 */
function pageNodes(name: string, open: string, svg: string): HtmlNode[] {
  const page = parse(`<!DOCTYPE html>${open}${svg}`);
  if (!TABLE_HOSTS.has(name)) return find(page, name).childNodes;
  const body = find(page, "body");
  const table = body.childNodes.find((n): n is HtmlElement => isElement(n) && n.tagName === "table");
  if (table === undefined) return body.childNodes;
  const inside: HtmlNode[] = [];
  const walk = (node: HtmlNode): void => {
    for (const child of "childNodes" in node ? node.childNodes : []) {
      inside.push(child);
      walk(child);
    }
  };
  walk(table);
  const clean = inside.every((n) => (isElement(n) ? TABLE_HOSTS.has(n.tagName) : !("value" in n) || n.value.trim() === ""));
  return clean ? body.childNodes.filter((n) => n !== table) : body.childNodes;
}

/** True when a list of nodes holds one svg element with the element tree of the XML reader, and no other text. */
function oneSvg(nodes: HtmlNode[], xml: string): boolean {
  const elements = nodes.filter(isElement);
  const text = nodes.some((n) => "value" in n && n.nodeName === "#text" && n.value.trim() !== "");
  return !text && elements.length === 1 && htmlTree(elements[0]!) === xml;
}

/**
 * The readings in which the HTML parser does not give one svg element with the element tree of the XML reader. The
 * parser reads the SVG twice in each host: as a fragment in the context of the host, and in a page with the host open.
 */
function mismatches(svg: string): string[] {
  const xml = xmlTree(svg);
  const out: string[] = [];
  for (const [name, open] of HOSTS) {
    const fragment = parseFragment(find(CONTEXTS, name), svg, {}).childNodes;
    // A fragment parser in a colgroup drops each tag and each text of the svg. Only white space and comments stay.
    const dropped = fragment.every((n) => !isElement(n) && (!("value" in n) || n.nodeName !== "#text" || n.value.trim() === ""));
    if (name === "colgroup" ? !dropped : !oneSvg(fragment, xml)) out.push(`${name} fragment`);
    if (!oneSvg(pageNodes(name, open, svg), xml)) out.push(`${name} page`);
  }
  return out;
}

describe("sanitizeSvg: the HTML parser finds the elements of the XML reader in each host element", () => {
  test("each page reading opens its host element", () => {
    for (const [name, open] of HOSTS) {
      const page = parse(`<!DOCTYPE html>${open}<span></span>`);
      const holder = TABLE_HOSTS.has(name) ? find(page, "body") : find(page, name);
      expect([name, find(page, name).tagName, holder.childNodes.filter(isElement).map((el) => el.tagName)]).toEqual([
        name,
        name,
        TABLE_HOSTS.has(name) ? ["span", "table"] : ["span"],
      ]);
      expect([name, find(CONTEXTS, name).tagName]).toEqual([name, name]);
    }
  });

  test("an svg in a page link keeps the text after it in the link", () => {
    const { svg } = sanitizeSvg(wrap(`<foreignObject><div${X}><a href="#x">a</a>b</div></foreignObject>`));
    const link = find(parse(`<!DOCTYPE html><p><a href="h">${svg}after</a></p>`), "p").childNodes.filter(isElement)[0]!;
    expect(link.childNodes.map((n) => (isElement(n) ? n.tagName : "value" in n ? n.value : ""))).toEqual(["svg", "after"]);
  });

  test("an svg in a table cell of a page keeps each element after a tr with no table", () => {
    const { svg } = sanitizeSvg(`${S}<foreignObject><div${X}><tr><td>a</td></tr></div></foreignObject><g/></svg>`);
    const cell = find(parse(`<!DOCTYPE html><table><tr><td>${svg}`), "td");
    expect(cell.childNodes.filter(isElement).map((el) => el.tagName)).toEqual(["svg"]);
    expect(htmlTree(cell.childNodes.filter(isElement)[0]!)).toBe(xmlTree(svg));
    expect(xmlTree(svg)).toContain("http://www.w3.org/2000/svg g [] ()");
  });

  test("each expected SVG of the corpus", () => {
    const root = path.join(import.meta.dir, "..", "corpus");
    let count = 0;
    for (const dir of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      for (const name of readdirSync(path.join(root, dir.name)).filter((n) => n.endsWith(".expected.svg"))) {
        const { svg } = sanitizeSvg(readFileSync(path.join(root, dir.name, name), "utf8"));
        expect([`${dir.name}/${name}`, mismatches(svg)]).toEqual([`${dir.name}/${name}`, []]);
        count++;
      }
    }
    expect(count).toBeGreaterThan(150);
  });

  const inputs: Array<[string, string]> = [
    ["a comment that an HTML parser ends early", wrap(`<!-->${LINK}-->`)],
    ["a comment that starts with ->", wrap(`<!--->${LINK}-->`)],
    ["a CDATA section in an HTML element", wrap(`<foreignObject><div${X}><![CDATA[ >${LINK} ]]></div></foreignObject>`)],
    ["a CDATA section in a title in a desc", wrap(`<desc><title><![CDATA[</title>${LINK}]]></title></desc>`)],
    ["a comment in a title in a desc", wrap(`<desc><title><!-- </title>${LINK} --></title></desc>`)],
    ["a style element in a title", wrap(`<title><style><![CDATA[</style>${LINK}]]></style></title>`)],
    ["a comment in a style element in a desc", wrap("<desc><style><!-- a{fill:url(http://h/x)} --></style></desc>")],
    ["an empty div before an SVG style element", wrap(`<foreignObject><div${X}/></foreignObject><style>a{fill:red}</style>`)],
    ["an empty span before an SVG link", wrap(`<foreignObject><span${X}/></foreignObject>${LINK}`)],
    ["an XHTML element with no namespace declaration", wrap(`<foreignObject><div>a<span>b</span></div></foreignObject>${LINK}`)],
    ["a tr with no table", wrap(`<foreignObject><div${X}><tr><td>a</td></tr></div></foreignObject>${LINK}`)],
    ["a td with no row", wrap(`<foreignObject><div${X}><td>a</td></div></foreignObject>${LINK}`)],
    ["a th with no row", wrap(`<foreignObject><span${X}><th>a</th></span></foreignObject>${LINK}`)],
    ["a tbody with no table", wrap(`<foreignObject><div${X}><tbody><tr><td>a</td></tr></tbody></div></foreignObject>${LINK}`)],
    ["a tr directly in a table", wrap(`<foreignObject><table${X}><tr><td>a</td></tr></table></foreignObject>${LINK}`)],
    ["a td directly in a tbody", wrap(`<foreignObject><table${X}><tbody><td>a</td></tbody></table></foreignObject>${LINK}`)],
    ["a table directly in a table", wrap(`<foreignObject><table${X}><table><tbody><tr><td>a</td></tr></tbody></table></table></foreignObject>${LINK}`)],
    [
      "a div directly in a table, then a table",
      wrap(`<foreignObject><table${X}><div>a</div><table><tbody><tr><td>b</td></tr></tbody></table></table></foreignObject>${LINK}`),
    ],
    ["a div directly in a row", wrap(`<foreignObject><table${X}><tbody><tr><div>a</div><td>b</td></tr></tbody></table></foreignObject>${LINK}`)],
    [
      "a complete table",
      wrap(`<foreignObject><table${X}><thead><tr><th>h</th></tr></thead><tbody><tr><td>a</td><td/></tr></tbody></table></foreignObject>${LINK}`),
    ],
    [
      "a nested table in a cell",
      wrap(
        `<foreignObject><table${X}><tbody><tr><td><div><table><tbody><tr><th>a</th></tr></tbody></table></div></td></tr></tbody></table>` +
          `</foreignObject>${LINK}`,
      ),
    ],
    ["a table row in a cell", wrap(`<foreignObject><table${X}><tbody><tr><td><div><tr><td>a</td></tr></div></td></tr></tbody></table></foreignObject>${LINK}`)],
    ["a block element in a p", wrap(`<foreignObject><p${X}>a<span><div>b</div></span><ul><li>c</li></ul><hr/></p></foreignObject>${LINK}`)],
    ["a table in a p", wrap(`<foreignObject><p${X}><table><tbody><tr><td>a</td></tr></tbody></table></p></foreignObject>${LINK}`)],
    ["an li in an li with no list between", wrap(`<foreignObject><ul${X}><li><div><li>a</li></div></li></ul></foreignObject>${LINK}`)],
    ["an li with no list", wrap(`<foreignObject><div${X}><li>a</li><li>b</li></div></foreignObject>${LINK}`)],
    ["an a in an a", wrap(`<foreignObject><a${X} href="#x"><span><a href="#y">a</a></span></a></foreignObject>${LINK}`)],
    ["a br with an end tag", wrap(`<foreignObject><div${X}>a<br></br>b</div></foreignObject>${LINK}`)],
    ["an hr with content", wrap(`<foreignObject><div${X}><hr><span>a</span></hr></div></foreignObject>${LINK}`)],
    ["lists, links and phrasing elements in their places", wrap(`<foreignObject><div${X}><ul><li><a href="#x"><b>a</b></a><ol><li>b</li></ol></li></ul><p><i>c</i><br/></p></div></foreignObject>`)],
  ];
  for (const [what, input] of inputs) {
    test(what, () => {
      expect(mismatches(sanitizeSvg(input).svg)).toEqual([]);
    });
  }
});

describe("sanitizeSvg: the XML reader and the HTML parser give each element the same namespace in each host element", () => {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const XHTML_NS = "http://www.w3.org/1999/xhtml";
  const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';
  const inputs: Array<[string, string]> = [
    ["a root with no xmlns attribute", `<svg><g><rect/></g><foreignObject><div${X}>a</div></foreignObject>${LINK}</svg>`],
    ["a root with no xmlns attribute and an xlink attribute", '<svg><use xlink:href="#a"/><a xlink:href="#b">b</a></svg>'],
    ["an xlink attribute outside the element that declares the prefix", `<svg xmlns="${SVG_NS}"><g ${XLINK}><use xlink:href="#a"/></g><use xlink:href="#b"/></svg>`],
    ["an inner element that sets the XHTML namespace as its default", wrap(`<g xmlns="${XHTML_NS}"><rect/><div>a</div></g>${LINK}`)],
    ["an inner element that sets no default namespace", wrap(`<g xmlns=""><rect/></g>${LINK}`)],
    ["an inner element that declares a prefix for its children", wrap(`<g xmlns:x="${SVG_NS}"><x:rect/><rect/></g>${LINK}`)],
    ["an inner element with a prefix that names the SVG namespace", `<svg xmlns="${SVG_NS}" xmlns:s="${SVG_NS}"><s:g><s:rect/></s:g><g/>${LINK}</svg>`],
    ["an inner element with a prefix and no declaration", wrap(`<x:g><rect/></x:g>${LINK}`)],
    ["an XHTML element that sets the SVG namespace in a foreignObject", wrap(`<foreignObject><div${X}><span xmlns="${SVG_NS}">a</span>b</div></foreignObject>${LINK}`)],
    ["an XHTML element with a prefix in a foreignObject", wrap(`<foreignObject><h:div xmlns:h="${XHTML_NS}">a</h:div></foreignObject>${LINK}`)],
    ["an XHTML element that declares a prefix in a foreignObject", wrap(`<foreignObject><div${X} xmlns:h="${XHTML_NS}"><h:span>a</h:span>b</div></foreignObject>${LINK}`)],
  ];
  for (const [what, input] of inputs) {
    test(what, () => {
      const { svg } = sanitizeSvg(input);
      // An XML reader with namespaces refuses an output with a prefix that has no declaration.
      let xml = "";
      expect(() => (xml = xmlTree(svg))).not.toThrow();
      expect(xml.startsWith(`${SVG_NS} svg [`)).toBe(true);
      expect(mismatches(svg)).toEqual([]);
    });
  }

  const refused: Array<[string, string]> = [
    ["a root with the XHTML namespace as its default", `<svg xmlns="${XHTML_NS}"><g/></svg>`],
    ["a root with no default namespace", '<svg xmlns=""><g/></svg>'],
    ["a root with a prefix", `<s:svg xmlns:s="${SVG_NS}"><s:g/></s:svg>`],
    ["a root with a prefix and the SVG namespace as its default", `<s:svg xmlns="${SVG_NS}" xmlns:s="${SVG_NS}"><g/></s:svg>`],
  ];
  for (const [what, input] of refused) {
    test(`rejects ${what}`, () => {
      let error: unknown;
      try {
        sanitizeSvg(input);
      } catch (err) {
        error = err;
      }
      expect(error).toBeInstanceOf(RenderError);
      expect((error as RenderError).code).toBe("E_INPUT");
      expect((error as RenderError).message).toStartWith("the SVG output is not well-formed XML at offset 0: ");
    });
  }
});
