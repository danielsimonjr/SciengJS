import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { RenderError } from "../../src/errors.ts";
import { cssSafe, escapeXml, FORBIDDEN_CHAR_WARNING, sanitizeSvg, xmlSafe } from "../../src/svg/safe.ts";

const S = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">';
const X = ' xmlns="http://www.w3.org/1999/xhtml"';
const wrap = (body: string): string => `${S}${body}</svg>`;

function code(fn: () => unknown): string {
  try {
    fn();
    return "";
  } catch (err) {
    return err instanceof RenderError ? `${err.code} ${err.message}` : String(err);
  }
}

describe("escapeXml", () => {
  test("escapes the five markup characters and replaces each forbidden character", () => {
    expect(escapeXml(`a&b<c>d"e'f\u0001g\ud800`)).toBe("a&amp;b&lt;c&gt;d&quot;e&apos;f\ufffdg\ufffd");
    expect(escapeXml("plain \u{1f600}")).toBe("plain \u{1f600}");
  });
});

describe("sanitizeSvg: a clean SVG", () => {
  test("every expected SVG of the corpus comes out with the same bytes and no warning", () => {
    const root = path.join(import.meta.dir, "..", "corpus");
    let count = 0;
    for (const dir of ["bpmn", "cmmn", "dmn", "dot", "gexf", "graphml", "mermaid", "modelica", "plot", "scxml", "sysml", "tikz"]) {
      for (const name of readdirSync(path.join(root, dir)).filter((n) => n.endsWith(".expected.svg"))) {
        const svg = readFileSync(path.join(root, dir, name), "utf8");
        expect(sanitizeSvg(svg)).toEqual({ svg, warnings: [] });
        count++;
      }
    }
    expect(count).toBeGreaterThan(30);
  });

  test("keeps the XML declaration, a DOCTYPE, comments, references and allowed links", () => {
    const svg =
      '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n' +
      wrap(
        '<!-- a comment --><defs><style>.a{fill:url(#g)}</style><linearGradient id="g"/></defs>' +
          '<a xlink:href="https://example.org/a?x=1&amp;y=2" target="_blank"><text>&lt;&#65;&#x42;&quot;&apos;</text></a>' +
          '<a href="mailto:a@example.org"/><a href="#n1"/><a href="page.html"/><use href="#g"/><rect fill="url(#g)" style="fill:red"/>' +
          '<image href="data:image/png;base64,AAAA"/><g data-scieng-id="x" aria-label="y"/>' +
          '<foreignObject><div xmlns="http://www.w3.org/1999/xhtml" class="l"><span>a</span><br/><a href="https://example.org">b</a></div></foreignObject>',
      );
    expect(sanitizeSvg(svg)).toEqual({ svg, warnings: [] });
  });
});

describe("sanitizeSvg: removals", () => {
  const cases: Array<[string, string, string, string]> = [
    ["a script element with its content", '<script>alert(1)</script><g/>', "<g/>", "an element script was removed"],
    ["a self-closing unknown element", '<iframe src="x"/><g/>', "<g/>", "an element iframe was removed"],
    ["a nested removed tree", "<script><g><script>x</script></g></script><g/>", "<g/>", "an element script was removed"],
    ["an event handler", '<g onload="alert(1)" id="a"/>', '<g id="a"/>', "an attribute onload of g was removed"],
    ["an upper-case event handler", '<g ONclick="x"/>', "<g/>", "an attribute ONclick of g was removed"],
    ["a style with a binding and no url", '<rect style="-moz-binding:x"/>', "<rect/>", "an attribute style of rect was removed"],
    ["an unknown attribute", '<text a="">x</text>', "<text>x</text>", "an attribute a of text was removed"],
    ["a script link", '<a xlink:href="javascript:alert(1)"/>', "<a/>", "an attribute xlink:href of a was removed"],
    ["a script link with spaces, case and a reference", '<a href=" Java&#x09;Script:x"/>', "<a/>", "an attribute href of a was removed"],
    ["a data link", '<a href="data:text/html,x"/>', "<a/>", "an attribute href of a was removed"],
    ["a protocol-relative link", '<a href="//127.0.0.1/x"/>', "<a/>", "an attribute href of a was removed"],
    ["a file link", '<a href="file:///etc/passwd"/>', "<a/>", "an attribute href of a was removed"],
    ["a remote image", '<image href="http://127.0.0.1:9/x.png"/><g/>', "<g/>", "an image element that referenced a file was removed"],
    ["an image element with an end tag", '<image xlink:href="a.png"></image><g/>', "<g/>", "an image element that referenced a file was removed"],
    ["an SVG data image", '<image href="data:image/svg+xml,x"/>', "", "an image element that referenced a file was removed"],
    ["a remote use", '<use href="http://127.0.0.1:9/x.svg#a"/>', "", "an element use that referenced a resource was removed"],
    ["a remote fill", '<rect fill="url(http://127.0.0.1:9/x)"/>', "<rect/>", "an attribute fill of rect was removed"],
    ["a quoted remote fill", "<rect fill=\"url('http://h/x')\"/>", "<rect/>", "an attribute fill of rect was removed"],
    ["a style with a remote url", '<rect style="background:url(http://h/x)"/>', "<rect/>", "an attribute style of rect was removed"],
    ["a style with an import", "<rect style=\"@import 'x'\"/>", "<rect/>", "an attribute style of rect was removed"],
    ["a style with an expression", '<rect style="width:expression(alert(1))"/>', "<rect/>", "an attribute style of rect was removed"],
    ["a style with an escape", '<rect style="background:u\\72l(x)"/>', "<rect/>", "an attribute style of rect was removed"],
    ["a style element with an import", "<style>@import 'http://h/x.css';</style><g/>", "<g/>", "a style element that loads or runs content was removed"],
    ["a style element with a remote url in CDATA", "<style><![CDATA[a{background:url(http://h/x)}]]></style>", "", "a style element that loads or runs content was removed"],
    ["a style element with image-set", '<style>a{background:image-set("x.png" 1x)}</style>', "", "a style element that loads or runs content was removed"],
    ["a form in a foreignObject", '<foreignObject><form action="http://h/"><p>x</p></form></foreignObject>', "<foreignObject></foreignObject>", "an element form was removed"],
    ["an img in a foreignObject", `<foreignObject><div${X}><img src="http://h/x"/>t</div></foreignObject>`, `<foreignObject><div${X}>t</div></foreignObject>`, "an element img was removed"],
    ["an svg in a foreignObject", "<foreignObject><svg><image href='http://h/x'/></svg></foreignObject>", "<foreignObject></foreignObject>", "an element svg was removed"],
    ["an HTML element outside a foreignObject", "<div>x</div><g/>", "<g/>", "an element div was removed"],
    ["a prefixed element", '<h:script xmlns:h="http://www.w3.org/1999/xhtml">x</h:script>', "", "an element h:script was removed"],
    ["an element with another namespace", '<g xmlns="http://www.w3.org/1999/xhtml"><g/></g>', "", "an element g that referenced a resource was removed"],
    ["an element that rebinds xlink", '<a xmlns:xlink="urn:x"/>', "", "an element a that referenced a resource was removed"],
    ["xlink on an HTML element", `<foreignObject><div${X} xmlns:xlink="http://www.w3.org/1999/xlink"/></foreignObject>`, "<foreignObject></foreignObject>", "an element div that referenced a resource was removed"],
    ["an animation", '<a><set attributeName="href" to="javascript:x"/></a>', "<a></a>", "an element set was removed"],
    ["a processing instruction", '<?xml-stylesheet href="http://h/x.css"?>\n', "", "a style sheet instruction that referenced a file was removed"],
  ];
  for (const [what, body, kept, warning] of cases) {
    test(`removes ${what}`, () => {
      const r = sanitizeSvg(body.startsWith("<?") ? body + wrap("") : wrap(body));
      expect(r.svg).toBe(body.startsWith("<?") ? wrap("") : wrap(kept));
      expect(r.warnings).toEqual([warning]);
    });
  }

  test("removes a processing instruction other than the declaration, with its line end", () => {
    const r = sanitizeSvg('<?xml version="1.0"?>\r\n<?pi x?>\r\n' + wrap("<?pi y?><g/>"));
    expect(r.svg).toBe('<?xml version="1.0"?>\r\n' + wrap("<g/>"));
    expect(r.warnings).toEqual(["a processing instruction was removed"]);
  });

  test("keeps a processing instruction inside a removed element out of the edit list", () => {
    expect(sanitizeSvg(wrap("<script><?pi x?></script><g/>")).svg).toBe(wrap("<g/>"));
  });

  test("decodes a hexadecimal reference before the URL check", () => {
    const r = sanitizeSvg(wrap('<a href="&#x6a;avascript:x"/>'));
    expect(r.svg).toBe(wrap("<a/>"));
  });

  test("decodes a hexadecimal reference in CSS before the url() check", () => {
    const r = sanitizeSvg(wrap('<rect style="background:&#x75;rl(http://h/x)"/>'));
    expect(r.svg).toBe(wrap("<rect/>"));
  });

  test("removes a style element whose attribute was also removed, with no repeated text", () => {
    const r = sanitizeSvg(wrap("<style onload=\"x\">@import 'a';</style><g/>"));
    expect(r.svg).toBe(wrap("<g/>"));
  });

  test("gives one warning for many equal removals", () => {
    const r = sanitizeSvg(wrap('<g onload="a"/><g onload="b"/>'));
    expect(r.warnings).toEqual(["an attribute onload of g was removed"]);
    expect(r.svg).toBe(wrap("<g/><g/>"));
  });

  test("replaces each forbidden character with U+FFFD and warns once", () => {
    const r = sanitizeSvg(wrap("<text id=\"a\u0001\">x\u0000y\uffffz\ud800</text>"));
    expect(r.warnings[0]).toBe(FORBIDDEN_CHAR_WARNING);
    expect(r.svg).not.toMatch(/[\u0000\u0001\uffff\ud800]/);
  });
});

describe("sanitizeSvg: an output that an HTML parser reads as an XML reader does", () => {
  const MARKUP_COMMENT = "a comment that an HTML parser can read as markup was removed";
  const cases: Array<[string, string, string, string[]]> = [
    ["writes a CDATA section as escaped text", "<text><![CDATA[1 < 2 & 3 > 0]]></text>", "<text>1 &lt; 2 &amp; 3 &gt; 0</text>", []],
    ["keeps the quotes of a CDATA section", "<text><![CDATA[a \"b\" 'c']]></text>", "<text>a \"b\" 'c'</text>", []],
    ["writes the CDATA section of a style element as escaped text", '<style><![CDATA[a > b{fill:url("#g")}]]></style>', '<style>a &gt; b{fill:url("#g")}</style>', []],
    ["writes an empty CDATA section as no text", "<text>a<![CDATA[]]>b</text>", "<text>ab</text>", []],
    ["removes a comment that holds >", "<!-->a<g/>--><rect/>", "<rect/>", [MARKUP_COMMENT]],
    ["removes a comment that starts with ->", "<!--->a--><rect/>", "<rect/>", [MARKUP_COMMENT]],
    ["removes a comment that holds <", "<!-- a < b --><rect/>", "<rect/>", [MARKUP_COMMENT]],
    ["removes a comment in a style element", "<style>a{fill:red}<!-- b{fill:blue} --></style>", "<style>a{fill:red}</style>", [MARKUP_COMMENT]],
    ["keeps a comment with no < and no >", "<!-- a&#45;&gt;b --><rect/>", "<!-- a&#45;&gt;b --><rect/>", []],
    ["removes an element in a title", "<title>a<tspan>b</tspan>c</title>", "<title>ac</title>", ["an element tspan in title was removed"]],
    ["removes an element in a desc", "<desc><style>a{}</style>d</desc>", "<desc>d</desc>", ["an element style in desc was removed"]],
    ["removes an element in a style element", "<style>a{}<g/></style>", "<style>a{}</style>", ["an element g in style was removed"]],
    ["gives an end tag to an empty HTML element in a foreignObject", `<foreignObject><div${X}/><span${X}/></foreignObject>`, `<foreignObject><div${X}></div><span${X}></span></foreignObject>`, []],
    ["keeps an empty br and an empty hr in a foreignObject", `<foreignObject><div${X}>a<br/>b<hr/></div></foreignObject>`, `<foreignObject><div${X}>a<br/>b<hr/></div></foreignObject>`, []],
    ["keeps an empty SVG element", "<g/><rect/>", "<g/><rect/>", []],
    ["removes a style element whose text loads a resource only as written", "<style>a{fill:url(&#35;g)}</style><g/>", "<g/>", ["a style element that loads or runs content was removed"]],
    ["removes a style element whose text loads a resource only when decoded", "<style>&#64;import 'http://h/x.css';</style><g/>", "<g/>", ["a style element that loads or runs content was removed"]],
  ];
  for (const [what, body, kept, warnings] of cases) {
    test(what, () => {
      expect(sanitizeSvg(wrap(body))).toEqual({ svg: wrap(kept), warnings });
    });
  }

  test("a comment and a CDATA section in a removed element add no edit and no warning", () => {
    expect(sanitizeSvg(wrap("<script><!-- <x> --><![CDATA[y]]></script><g/>"))).toEqual({
      svg: wrap("<g/>"),
      warnings: ["an element script was removed"],
    });
  });

  test("the CDATA section of a style element with unsafe CSS goes with the element", () => {
    expect(sanitizeSvg(wrap("<style><![CDATA[a > b{background:url(http://h/x)}]]></style><g/>"))).toEqual({
      svg: wrap("<g/>"),
      warnings: ["a style element that loads or runs content was removed"],
    });
  });

  test("keeps each form of a well-formed XML declaration", () => {
    for (const declaration of [
      '<?xml version="1.0"?>',
      "<?xml version='1.0' encoding='UTF-8'?>",
      '<?xml version="1.0" encoding="UTF-8" standalone="no"?>',
      "<?xml version = '1.1'  standalone = 'yes' ?>",
      '<?xml\tversion="1.0"\nencoding="iso-8859-1"?>',
    ]) {
      const svg = declaration + wrap("<g/>");
      expect(sanitizeSvg(svg)).toEqual({ svg, warnings: [] });
    }
  });
});

describe("sanitizeSvg: the place of an XHTML element in a foreignObject", () => {
  const fo = (body: string): string => `<foreignObject>${body}</foreignObject>`;
  const TABLE = `<table${X}><thead><tr><th>h</th></tr></thead><tbody><tr><td>a</td><td/></tr></tbody></table>`;
  const cases: Array<[string, string, string, string[]]> = [
    ["removes an element directly in a foreignObject with no XHTML namespace", fo(`<div>a<span>b</span></div><span${X}>c</span>`), fo(`<span${X}>c</span>`), ["an element div with no XHTML namespace was removed"]],
    ["keeps the XHTML namespace of a parent for its children", fo(`<div${X}><span>a</span></div>`), fo(`<div${X}><span>a</span></div>`), []],
    ["removes a tr with no table", fo(`<div${X}><tr><td>a</td></tr>b</div>`), fo(`<div${X}>b</div>`), ["an element tr outside its table was removed"]],
    ["removes a td with no row", fo(`<div${X}><td>a</td></div>`), fo(`<div${X}></div>`), ["an element td outside its table was removed"]],
    ["removes a th with no row", fo(`<span${X}><th>a</th></span>`), fo(`<span${X}></span>`), ["an element th outside its table was removed"]],
    ["removes a tbody with no table", fo(`<div${X}><tbody><tr><td>a</td></tr></tbody></div>`), fo(`<div${X}></div>`), ["an element tbody outside its table was removed"]],
    ["removes a thead with no table", fo(`<div${X}><thead/></div>`), fo(`<div${X}></div>`), ["an element thead outside its table was removed"]],
    ["removes a table row in a cell", fo(`<table${X}><tbody><tr><td><div><tr><td>a</td></tr></div>b</td></tr></tbody></table>`), fo(`<table${X}><tbody><tr><td><div></div>b</td></tr></tbody></table>`), ["an element tr outside its table was removed"]],
    ["removes a tr directly in a table", fo(`<table${X}><tr><td>a</td></tr><tbody><tr><td>b</td></tr></tbody></table>`), fo(`<table${X}><tbody><tr><td>b</td></tr></tbody></table>`), ["an element tr in table was removed"]],
    ["removes a td directly in a tbody", fo(`<table${X}><tbody><td>a</td></tbody></table>`), fo(`<table${X}><tbody></tbody></table>`), ["an element td in tbody was removed"]],
    ["removes a th directly in a thead", fo(`<table${X}><thead><th>a</th></thead></table>`), fo(`<table${X}><thead></thead></table>`), ["an element th in thead was removed"]],
    ["removes a table directly in a table", fo(`<table${X}><table><tbody/></table><tbody/></table>`), fo(`<table${X}><tbody></tbody></table>`), ["an element table in table was removed"]],
    ["removes a div directly in a table", fo(`<table${X}><div>a</div></table>`), fo(`<table${X}></table>`), ["an element div in table was removed"]],
    ["removes a div directly in a row", fo(`<table${X}><tbody><tr><div>a</div><td>b</td></tr></tbody></table>`), fo(`<table${X}><tbody><tr><td>b</td></tr></tbody></table>`), ["an element div in tr was removed"]],
    ["keeps a complete table", fo(TABLE), fo(TABLE.replace("<td/>", "<td></td>")), []],
    ["keeps a table in a cell", fo(`<table${X}><tbody><tr><td><div><table><tbody><tr><th>a</th></tr></tbody></table></div></td></tr></tbody></table>`), fo(`<table${X}><tbody><tr><td><div><table><tbody><tr><th>a</th></tr></tbody></table></div></td></tr></tbody></table>`), []],
    ["removes a block element in a p", fo(`<p${X}>a<span><div>b</div></span><ul><li>c</li></ul><hr/>d</p>`), fo(`<p${X}>a<span></span>d</p>`), ["an element div in p was removed", "an element ul in p was removed", "an element hr in p was removed"]],
    ["removes a p and a table in a p", fo(`<p${X}><p>a</p><table><tbody/></table></p>`), fo(`<p${X}></p>`), ["an element p in p was removed", "an element table in p was removed"]],
    ["removes a table part in a p", fo(`<p${X}><tr/></p>`), fo(`<p${X}></p>`), ["an element tr outside its table was removed"]],
    ["keeps the phrasing elements in a p", fo(`<p${X}><a href="#x"><b>a</b></a><span><i>b</i><em>c</em><strong>d</strong><u>e</u><s>f</s><sub>g</sub><sup>h</sup><small>i</small><code>j</code></span><br/></p>`), fo(`<p${X}><a href="#x"><b>a</b></a><span><i>b</i><em>c</em><strong>d</strong><u>e</u><s>f</s><sub>g</sub><sup>h</sup><small>i</small><code>j</code></span><br/></p>`), []],
    ["removes an li with no list", fo(`<div${X}><li>a</li>b</div>`), fo(`<div${X}>b</div>`), ["an element li outside a list was removed"]],
    ["keeps an li in a ul and in an ol", fo(`<ul${X}><li>a<ol><li>b</li></ol></li></ul>`), fo(`<ul${X}><li>a<ol><li>b</li></ol></li></ul>`), []],
    ["removes an a in an a", fo(`<a${X} href="#x"><span><a href="#y">a</a></span>b</a><a${X} href="#z">c</a>`), fo(`<a${X} href="#x"><span></span>b</a><a${X} href="#z">c</a>`), ["an element a in a was removed"]],
    ["removes a br with an end tag", fo(`<div${X}>a<br></br>b</div>`), fo(`<div${X}>ab</div>`), ["an element br with an end tag was removed"]],
    ["removes an hr with an end tag and its content", fo(`<div${X}><hr><span>a</span></hr></div>`), fo(`<div${X}></div>`), ["an element hr with an end tag was removed"]],
    ["checks no element in a removed table part", fo(`<div${X}><tr><div><tr/></div></tr></div>`), fo(`<div${X}></div>`), ["an element tr outside its table was removed"]],
    ["checks the place before the attributes", fo(`<div${X}><li onclick="x" xmlns:xlink="http://www.w3.org/1999/xlink"/></div>`), fo(`<div${X}></div>`), ["an element li outside a list was removed"]],
    ["checks the attributes of an element in its place", fo(`<ul${X}><li onclick="x"/><li xmlns:xlink="http://www.w3.org/1999/xlink"/></ul>`), fo(`<ul${X}><li></li></ul>`), ["an attribute onclick of li was removed", "an element li that referenced a resource was removed"]],
  ];
  for (const [what, body, kept, warnings] of cases) {
    test(what, () => {
      expect(sanitizeSvg(wrap(body))).toEqual({ svg: wrap(kept), warnings });
    });
  }
});

describe("sanitizeSvg: deep nesting", () => {
  const DEPTH = 40_000;
  const nested = "<g>".repeat(DEPTH) + "</g>".repeat(DEPTH);
  /** The time limit of one pass. A check of each open element at each tag took about 2,000 ms here. */
  const LIMIT_MS = 400;

  const timed = (svg: string): { result: ReturnType<typeof sanitizeSvg>; ms: number } => {
    const start = performance.now();
    const result = sanitizeSvg(svg);
    return { result, ms: performance.now() - start };
  };

  test("a deep tree of allowed elements keeps its bytes in linear time", () => {
    const svg = wrap(nested);
    const { result, ms } = timed(svg);
    expect(result).toEqual({ svg, warnings: [] });
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  test("a deep tree in a removed element goes with it in linear time", () => {
    const { result, ms } = timed(wrap(`<script>${nested}</script><rect/>`));
    expect(result).toEqual({ svg: wrap("<rect/>"), warnings: ["an element script was removed"] });
    expect(ms).toBeLessThan(LIMIT_MS);
  });

  test("an element in a removed element gets no check, and an element after it gets its own check", () => {
    expect(sanitizeSvg(wrap("<script><foo onclick=\"x\"/><!-- <b> --></script><bar>x</bar><style>@import 'x';</style><baz>y</baz><?pi?><g/>"))).toEqual({
      svg: wrap("<g/>"),
      warnings: [
        "an element script was removed",
        "an element bar was removed",
        "a style element that loads or runs content was removed",
        "an element baz was removed",
        "a processing instruction was removed",
      ],
    });
  });
});

describe("sanitizeSvg: the size of the warnings", () => {
  const MORE = "further warnings of the sanitiser were not listed";

  test("a name of at most 64 characters stays whole in a warning", () => {
    const name = `x${"a".repeat(63)}`;
    expect(sanitizeSvg(wrap(`<${name}/><g ${name}="1"/>`)).warnings).toEqual([
      `an element ${name} was removed`,
      `an attribute ${name} of g was removed`,
    ]);
  });

  test("a longer name is cut to 63 characters and an ellipsis", () => {
    const long = `x${"a".repeat(999_999)}`;
    const cut = `x${"a".repeat(62)}\u2026`;
    expect(sanitizeSvg(wrap(`<${long}>t</${long}><g ${long}="1"/><g/>`))).toEqual({
      svg: wrap("<g/><g/>"),
      warnings: [`an element ${cut} was removed`, `an attribute ${cut} of g was removed`],
    });
    expect(sanitizeSvg(wrap(`<${long.slice(0, 65)}/>`)).warnings).toEqual([`an element ${cut} was removed`]);
  });

  test("an error message cuts a long name too", () => {
    const long = `x${"a".repeat(999_999)}`;
    expect(code(() => sanitizeSvg(wrap(`<g ${long}/>`)))).toBe(
      `E_INPUT the SVG output is not well-formed XML at offset ${S.length + 3 + long.length}: the attribute x${"a".repeat(62)}\u2026 has no value; the source holds text that the stage cannot write safely`,
    );
  });

  const long = `x${"a".repeat(99_999)}`;
  const cut = `x${"a".repeat(62)}\u2026`;
  const errors: Array<[string, string, string]> = [
    ["an attribute with no quote", wrap(`<g ${long}=x/>`), `the value of ${cut} has no quote`],
    ["an attribute with no end quote", `${S}<g ${long}="x/>`, `the value of ${cut} has no end quote`],
    ["an attribute value with a <", wrap(`<g ${long}="<"/>`), `the value of ${cut} holds a <`],
    ["an attribute given twice", wrap(`<g ${long}="1" ${long}="2"/>`), `the attribute ${cut} is given twice`],
    ["an end tag with no >", wrap(`<g></${long} x>`), `the end tag of ${cut} has no >`],
    ["an end tag that closes no open element", wrap(`<g></${long}>`), `the end tag of ${cut} closes no open element`],
    ["a root that is not svg", `<${long}/>`, `the root element is ${cut}, not svg`],
    ["an element with no end tag", `${S}<${long}>`, `the element ${cut} has no end tag`],
  ];
  for (const [what, input, message] of errors) {
    test(`the message of ${what} cuts a long name`, () => {
      const text = code(() => sanitizeSvg(input));
      expect(text).toContain(`: ${message}; `);
      expect(text.length).toBeLessThan(300);
    });
  }

  test("a long name of an element in a title is cut", () => {
    expect(sanitizeSvg(wrap(`<title><${long}/></title>`)).warnings).toEqual([`an element ${cut} in title was removed`]);
  });

  test("at most 100 warnings come out, then one warning for the rest", () => {
    const attributes = Array.from({ length: 50_000 }, (_, i) => ` a${i}="1"`).join("");
    const result = sanitizeSvg(wrap(`<g${attributes}/><script/>`));
    expect(result.svg).toBe(wrap("<g/>"));
    expect(result.warnings).toEqual([...Array.from({ length: 100 }, (_, i) => `an attribute a${i} of g was removed`), MORE]);
  });

  test("100 distinct warnings come out with no further warning", () => {
    const attributes = Array.from({ length: 100 }, (_, i) => ` a${i}="1"`).join("");
    const result = sanitizeSvg(wrap(`<g${attributes}/><g a0="2"/>`));
    expect(result.warnings).toEqual(Array.from({ length: 100 }, (_, i) => `an attribute a${i} of g was removed`));
  });

  test("a warning that repeats one of the first 100 adds no further warning", () => {
    const attributes = Array.from({ length: 101 }, (_, i) => ` a${i}="1"`).join("");
    const result = sanitizeSvg(wrap(`<g${attributes}/><g a0="2"/>`));
    expect(result.warnings).toHaveLength(101);
    expect(result.warnings.at(-1)).toBe(MORE);
    expect(result.warnings.filter((w) => w === MORE)).toHaveLength(1);
  });
});

describe("sanitizeSvg: a text that is not well-formed XML rejects with E_INPUT", () => {
  const bad: Array<[string, string]> = [
    ["a quote in an attribute", '<svg><text font-family="g"x">a</text></svg>'],
    ["a < in an attribute", '<svg><text a="<">a</text></svg>'],
    ["a raw & in text", "<svg><text>a & b</text></svg>"],
    ["an unknown entity", "<svg><text>&nbsp;</text></svg>"],
    ["a reference to a forbidden character", "<svg><text>&#1;</text></svg>"],
    ["a reference to U+FFFE", "<svg><text>&#xFFFE;</text></svg>"],
    ["a reference in an attribute to a forbidden character", '<svg><g id="&#0;"/></svg>'],
    ["an unclosed element", "<svg><g></svg>"],
    ["a wrong end tag", "<svg><g></text></svg>"],
    ["an end tag with no open element", "<svg></svg></g>"],
    ["a duplicate attribute", '<svg><g id="a" id="b"/></svg>'],
    ["an attribute with no value", "<svg><g hidden/></svg>"],
    ["an attribute with no quote", "<svg><g id=a/></svg>"],
    ["an attribute with no end quote", '<svg><g id="a/></svg>'],
    ["two attributes with no space", '<svg><g id="a"class="b"/></svg>'],
    ["a ]]> in text", "<svg><text>a]]>b</text></svg>"],
    ["a CDATA outside the root", "<![CDATA[x]]><svg/>"],
    ["an unclosed CDATA", "<svg><![CDATA[x</svg>"],
    ["an unclosed comment", "<svg><!-- x</svg>"],
    ["a comment that holds --", "<svg><!-- a -- b --></svg>"],
    ["a comment that ends with -", "<svg><!-- a ---></svg>"],
    ["an unclosed processing instruction", "<svg><?pi x</svg>"],
    ["a DOCTYPE with an internal subset", '<!DOCTYPE svg [<!ENTITY x "y">]><svg/>'],
    ["a DOCTYPE with an empty internal subset", "<!DOCTYPE svg []><svg/>"],
    ["a root svg in another namespace", '<svg xmlns="urn:x"/>'],
    ["an element with no end tag at the end", "<svg><g>"],
    ["an unclosed DOCTYPE", "<!DOCTYPE svg"],
    ["a DOCTYPE after the root", "<svg/><!DOCTYPE svg>"],
    ["text outside the root", "x<svg/>"],
    ["a second root", "<svg/><svg/>"],
    ["no root", "<!-- x -->"],
    ["a root that is not svg", "<g/>"],
    ["a script root", "<script>x</script>"],
    ["a < that starts no tag", "<svg>< g/></svg>"],
    ["an end tag with no name", "<svg></ ></svg>"],
    ["an end tag with no >", "<svg><g></g x></svg>"],
    ["a bad attribute name", '<svg><g -x="1"/></svg>'],
    ["an XML declaration with no version", "<?xml?><svg/>"],
    ["an XML declaration with a bad version", '<?xml version="2.0"?><svg/>'],
    ["an XML declaration with a > in its encoding", '<?xml version="1.0" encoding="a>b"?><svg/>'],
    ["an XML declaration with a bad encoding name", '<?xml version="1.0" encoding="1a"?><svg/>'],
    ["an XML declaration with a bad standalone value", '<?xml version="1.0" standalone="maybe"?><svg/>'],
    ["an XML declaration with its parts in another order", '<?xml version="1.0" standalone="no" encoding="UTF-8"?><svg/>'],
    ["an XML declaration with an unknown part", '<?xml version="1.0" x="y"?><svg/>'],
    ["an XML declaration with mixed quotes", "<?xml version=\"1.0'?><svg/>"],
    ["an XML declaration with no space before encoding", '<?xml version="1.0"encoding="UTF-8"?><svg/>'],
  ];
  for (const [what, svg] of bad) {
    test(what, () => {
      expect(code(() => sanitizeSvg(svg))).toStartWith("E_INPUT the SVG output is not well-formed XML at offset ");
    });
  }

  test("accepts spaces around = and before the end of a tag", () => {
    const svg = "<svg  ><g id = 'a' ></g ><g\tid=\"b\"\n/></svg>";
    expect(sanitizeSvg(svg)).toEqual({ svg, warnings: [] });
  });
});

describe("cssSafe", () => {
  test("allows fragment urls and plain CSS, and refuses each loader", () => {
    expect(cssSafe("a{fill:url(#g);stroke:url( '#h' )} /* url(http://x) */")).toBe(true);
    for (const css of ["url(x.png)", 'url("http://h")', "@IMPORT 'x'", "a\\62", "x:expression(1)", "behavior:url(#x)", "-moz-binding:x", "background:JavaScript:x", "vbscript:x", "image-set('a' 1x)", "a{b:image('x.png')}", "a{b:src('x.png')}"]) {
      expect([css, cssSafe(css)]).toEqual([css, false]);
    }
  });

  test("reads a comment only where the CSS tokenizer reads one", () => {
    const refused = [
      'a{content:"/*"} b{background:url(http://h/x)} c{content:"*/"}',
      "a{content:'/*'} b{background:url(http://h/x)} c{content:'*/'}",
      "a{fill:url(#x/*)} b{background:url(http://h/x)} c{fill:url(#y*/)}",
      "a{fill:URL(#x/*)} b{background:url(http://h/x)} c{fill:url(#y*/)}",
      "a{fill:url(  #x/*)} b{background:url(http://h/x)} c{fill:url(#y*/)}",
      '/**/url(#x/*) b{background:url(http://h/x)} */',
      'a{content:"x"url(#y/*)} b{background:url(http://h/x)} */',
      "a{x:xurl(#a/* ) /*/ url(http://h/x) */}",
      "a{x:-url(#a/* ) /*/ url(http://h/x) */}",
      "a{x:2url(#a/* ) /*/ url(http://h/x) */}",
      "a{x:@url(#a/* ) /*/ url(http://h/x) */}",
      "a{x:#url(#a/* ) /*/ url(http://h/x) */}",
      "a{x:\u00e9url(#a/* ) /*/ url(http://h/x) */}",
      "/**/*url(http://h/x)",
      "a{b:xurl(#a url(http://h/x))}",
    ];
    for (const css of refused) expect([css, cssSafe(css)]).toEqual([css, false]);
    const allowed = [
      "a{fill:url(#g)}/* b{background:url(http://h/x)} */",
      "/* x */url(#a) b{fill:red}",
      "a{fill:url(#g)} /* open to the end url(http://h/x)",
      'a{content:"open to the end',
      "a{fill:url(#g",
      "a{x:xurl(/* ) */#a)}",
      'a{fill:url( "#g" )} /* "x */',
    ];
    for (const css of allowed) expect([css, cssSafe(css)]).toEqual([css, true]);
  });

  test("refuses a string with a line end, which the XML and HTML readers end at other places", () => {
    for (const end of ["\n", "\r", "\f"]) {
      const css = `a{background:url(#a) '${end}/* '; b:url(http://h/x); /* */`;
      expect([css, cssSafe(css)]).toEqual([css, false]);
      expect(cssSafe(`a{content:"x${end}"}`)).toBe(false);
    }
    expect(cssSafe("a{content:'x\ty'}")).toBe(true);
  });
});

describe("xmlSafe", () => {
  test("keeps the edges of each allowed range", () => {
    const kept = "\t\n\r ퟿\ufffd\u{10000}\u{10ffff}";
    expect(xmlSafe(kept)).toBe(kept);
    expect(xmlSafe("\u001f\ufffe")).toBe("\ufffd\ufffd");
  });
});
