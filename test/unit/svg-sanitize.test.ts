import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { RenderError } from "../../src/errors.ts";
import { cssSafe, escapeXml, FORBIDDEN_CHAR_WARNING, sanitizeSvg, xmlSafe } from "../../src/svg/safe.ts";

const S = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">';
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
    ["an img in a foreignObject", '<foreignObject><div><img src="http://h/x"/>t</div></foreignObject>', "<foreignObject><div>t</div></foreignObject>", "an element img was removed"],
    ["an svg in a foreignObject", "<foreignObject><svg><image href='http://h/x'/></svg></foreignObject>", "<foreignObject></foreignObject>", "an element svg was removed"],
    ["an HTML element outside a foreignObject", "<div>x</div><g/>", "<g/>", "an element div was removed"],
    ["a prefixed element", '<h:script xmlns:h="http://www.w3.org/1999/xhtml">x</h:script>', "", "an element h:script was removed"],
    ["an element with another namespace", '<g xmlns="http://www.w3.org/1999/xhtml"><g/></g>', "", "an element g that referenced a resource was removed"],
    ["an element that rebinds xlink", '<a xmlns:xlink="urn:x"/>', "", "an element a that referenced a resource was removed"],
    ["xlink on an HTML element", '<foreignObject><div xmlns:xlink="http://www.w3.org/1999/xlink"/></foreignObject>', "<foreignObject></foreignObject>", "an element div that referenced a resource was removed"],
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
    ["gives an end tag to an empty HTML element in a foreignObject", "<foreignObject><div/><span/></foreignObject>", "<foreignObject><div></div><span></span></foreignObject>", []],
    ["keeps an empty br and an empty hr in a foreignObject", "<foreignObject><p>a<br/>b<hr/></p></foreignObject>", "<foreignObject><p>a<br/>b<hr/></p></foreignObject>", []],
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
