import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { convertHtml, htmlToMarkdown } from "../../src/html/convert.ts";

const CORPUS = fileURLToPath(new URL("../corpus/html/", import.meta.url));
const NAMES = readdirSync(CORPUS)
  .filter((f) => f.endsWith(".html"))
  .map((f) => f.slice(0, -".html".length))
  .sort();

describe("html corpus", () => {
  test("the corpus holds at least 10 pairs", () => {
    expect(NAMES.length).toBeGreaterThanOrEqual(10);
  });
  for (const name of NAMES) {
    test(`${name}: output is byte-exact with its markdown`, () => {
      const html = readFileSync(`${CORPUS}${name}.html`, "utf8");
      const md = readFileSync(`${CORPUS}${name}.md`, "utf8");
      expect(htmlToMarkdown(html)).toBe(md);
    });
  }
});

describe("htmlToMarkdown focused rules", () => {
  test("empty input gives empty output", () => {
    expect(htmlToMarkdown("")).toBe("");
  });
  test("text special characters are escaped", () => {
    expect(htmlToMarkdown("<p>a_b * c ~d | e</p>")).toBe("a\\_b \\* c \\~d \\| e\n");
  });
  test("whitespace runs collapse to one space", () => {
    expect(htmlToMarkdown("<p>one\n   two\t three</p>")).toBe("one two three\n");
  });
  test("a link inside emphasis keeps both markers", () => {
    expect(htmlToMarkdown('<p><em><a href="u">x</a></em></p>')).toBe("*[x](u)*\n");
  });
  test("an ordered list honours its start attribute", () => {
    expect(htmlToMarkdown('<ol start="4"><li>a</li><li>b</li></ol>')).toBe("4. a\n5. b\n");
  });
  test("a fence grows when the code holds three backticks", () => {
    expect(htmlToMarkdown("<pre><code>x ```y```\n</code></pre>")).toBe("````\nx ```y```\n````\n");
  });
  test("a table cell with align=center uses a centred delimiter", () => {
    expect(htmlToMarkdown('<table><tr><th align="center">c</th></tr></table>')).toBe("| c |\n| :---: |\n");
  });
});

function attrEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function sciengBlock(source: string, inner: string, type?: string): string {
  const typeAttr = type === undefined ? "" : ` data-scieng-type="${type}"`;
  return `<div class="scieng-block"${typeAttr} data-scieng-source="${attrEscape(source)}">${inner}</div>`;
}

/**
 * The cases of the round trip. `block` is the exact Markdown that the page must give, written out in full. It is not
 * built by a copy of the fence rule, so a defect of the rule cannot pass both sides.
 */
const SCIENG_CASES = [
  {
    language: "mermaid",
    inner: '<pre class="mermaid">graph LR</pre>',
    source: 'graph LR\n  A["x < y & z"] --> B',
    block: '```mermaid\ngraph LR\n  A["x < y & z"] --> B\n```\n',
  },
  {
    language: "dot",
    inner: '<div id="dot-1"><svg></svg></div>',
    source: 'digraph G { a -> "b\\"q" }',
    block: '```dot\ndigraph G { a -> "b\\"q" }\n```\n',
  },
  {
    language: "latex",
    inner: '<div class="latex-block"><span>x</span></div>',
    source: "x_{\\alpha} = a & `tick`",
    block: "```latex\nx_{\\alpha} = a & `tick`\n```\n",
  },
  {
    language: "plotly",
    inner: '<div id="plotly-2"></div>',
    source: '{"data":[{"y":[1,2]}],"layout":{"title":"a & b"}}',
    block: '```plotly\n{"data":[{"y":[1,2]}],"layout":{"title":"a & b"}}\n```\n',
  },
  {
    language: "wavedrom",
    inner: '<div class="wavedrom-block"></div>',
    source: '{ signal: [{ name: "clk", wave: "p." }] }',
    block: '```wavedrom\n{ signal: [{ name: "clk", wave: "p." }] }\n```\n',
  },
  {
    language: "html",
    inner: "<p>INNER-ONLY</p>",
    source: '<p class="x">a &amp; ```b```\n<i>c</i></p>',
    block: '````html\n<p class="x">a &amp; ```b```\n<i>c</i></p>\n````\n',
  },
];

describe("data-scieng-source round trip", () => {
  for (const c of SCIENG_CASES) {
    test(`${c.language} block keeps its exact source`, () => {
      expect(htmlToMarkdown(sciengBlock(c.source, c.inner))).toBe(c.block);
    });
  }

  // The fence is longer than the longest run of backticks in the source, and it has three backticks at least.
  const FENCE_CASES: { name: string; source: string; block: string }[] = [
    { name: "no backtick", source: "plain", block: "```latex\nplain\n```\n" },
    { name: "a run of one", source: "a `b` c", block: "```latex\na `b` c\n```\n" },
    { name: "a run of two", source: "a ``b`` c", block: "```latex\na ``b`` c\n```\n" },
    { name: "a run of three", source: "a ```b``` c", block: "````latex\na ```b``` c\n````\n" },
    { name: "a run of four", source: "a ````b```` c", block: "`````latex\na ````b```` c\n`````\n" },
    { name: "a run of one and a run of four", source: "`x` and ```` y", block: "`````latex\n`x` and ```` y\n`````\n" },
    { name: "a run at the start and at the end", source: "```a```", block: "````latex\n```a```\n````\n" },
    { name: "a run of four and then a run of one", source: "```` x `y`", block: "`````latex\n```` x `y`\n`````\n" },
  ];
  for (const c of FENCE_CASES) {
    test(`the fence of a source with ${c.name}`, () => {
      expect(htmlToMarkdown(sciengBlock(c.source, '<div class="latex-block"></div>', "latex"))).toBe(c.block);
    });
  }

  // Inline code: each backtick is an escaped backtick between two code spans, and each code span has a fence of one backtick.
  const SPAN_CASES: { name: string; code: string; md: string }[] = [
    { name: "no backtick", code: "a", md: "`a`\n" },
    { name: "a run of one", code: "a`b", md: "`a`\\``b`\n" },
    { name: "a run of two", code: "a``b", md: "`a`\\`\\``b`\n" },
    { name: "a run of two and then a run of one", code: "a``b`c", md: "`a`\\`\\``b`\\``c`\n" },
    { name: "a backtick at the start", code: "``x", md: "\\`\\``x`\n" },
  ];
  for (const c of SPAN_CASES) {
    test(`the code spans of a code with ${c.name}`, () => {
      expect(htmlToMarkdown(`<p><code>${c.code}</code></p>`)).toBe(c.md);
    });
  }
  test("the inner markup is not descended", () => {
    expect(htmlToMarkdown(sciengBlock("graph LR", '<pre class="mermaid">INNERTEXT</pre>'))).not.toContain("INNERTEXT");
  });
  test("data-scieng-type overrides the inferred type", () => {
    expect(htmlToMarkdown(sciengBlock("a -> b", '<pre class="mermaid">x</pre>', "dot"))).toBe("```dot\na -> b\n```\n");
  });
  test("a section keeps its h2 as a heading before the fence", () => {
    const html = `<section>\n<h2>Results</h2>\n${sciengBlock("graph LR", '<pre class="mermaid">x</pre>')}\n</section>`;
    expect(htmlToMarkdown(html)).toBe("## Results\n\n```mermaid\ngraph LR\n```\n");
  });
  test("the corpus page holds the round trip", () => {
    const html = `<section><h2>Flow</h2>${sciengBlock("graph LR\n  A-->B", '<pre class="mermaid">x</pre>')}</section>`;
    expect(htmlToMarkdown(html)).toContain("```mermaid\ngraph LR\n  A-->B\n```");
  });
});

describe("the fence of a code block and a code span reads a text with many backtick runs", () => {
  // The old code spread one array element for each run into Math.max. A call with 130000 arguments or more
  // overflows the stack under Node, and one with 1000000 arguments does under Bun. The text has 2 MB, under maxSourceBytes.
  const RUNS = 1000000;
  const code = "`a".repeat(RUNS);

  test("a pre block with 1000000 separate runs gets a fence of three backticks", () => {
    const md = htmlToMarkdown(`<pre><code>${code}</code></pre>`);
    expect(md.startsWith("```\n`a`a")).toBe(true);
    expect(md.endsWith("`a\n```\n")).toBe(true);
  });

  test("a code with 1000000 separate runs gives a code span between each two escaped backticks", () => {
    const md = htmlToMarkdown(`<p><code>${code}</code></p>`);
    expect(md.startsWith("\\``a`\\``a`")).toBe(true);
    expect(md.endsWith("\\``a`\n")).toBe(true);
  });
});

describe("MathML", () => {
  test("inline math with a TeX annotation becomes $TEX$", () => {
    const html = '<p>Energy <math><semantics><mi>E</mi><annotation encoding="application/x-tex">E=mc^2</annotation></semantics></math> here</p>';
    expect(htmlToMarkdown(html)).toBe("Energy $E=mc^2$ here\n");
  });
  test("display math with a TeX annotation becomes its own $$TEX$$ block", () => {
    const html = '<p>Before</p><math display="block"><semantics><mi>x</mi><annotation encoding="application/x-tex">\\int_0^1 x\\,dx</annotation></semantics></math>';
    expect(htmlToMarkdown(html)).toBe("Before\n\n$$\\int_0^1 x\\,dx$$\n");
  });
  test("math without an annotation keeps its text", () => {
    expect(htmlToMarkdown("<p><math><mi>x</mi><mo>+</mo><mn>1</mn></math></p>")).toBe("x+1\n");
  });
  test("display math without an annotation keeps its text as a block", () => {
    expect(htmlToMarkdown('<math display="block"><mi>y</mi></math>')).toBe("y\n");
  });
});

describe("link and image URLs", () => {
  const LINK_WARNING = "a link with a URL that is not allowed is shown as its text";
  const IMAGE_WARNING = "an image with a URL that is not allowed is shown as its alt text";

  const keptLinks: Array<[string, string]> = [
    ["#part", "[t](#part)\n"],
    ["page.html", "[t](page.html)\n"],
    ["../a/b?q=1&amp;r=2", "[t](../a/b?q=1&amp;r=2)\n"],
    ["https://example.org/x", "[t](https\\://example.org/x)\n"],
    ["HTTP://EXAMPLE.ORG", "[t](HTTP\\://EXAMPLE.ORG)\n"],
    ["mailto:a@example.org", "[t](mailto:a@example.org)\n"],
  ];
  for (const [href, md] of keptLinks) {
    test(`a link keeps the URL ${href}`, () => {
      expect(convertHtml(`<p><a href="${href}">t</a></p>`)).toEqual({ markdown: md, assets: [], warnings: [] });
    });
  }

  const refusedLinks: Array<[string, string]> = [
    ["a script URL", "javascript:x"],
    ["a script URL with a space, a tab and upper case", " Java&#9;Script:x"],
    ["a data URL", "data:text/html,x"],
    ["a vbscript URL", "vbscript:x"],
    ["a file URL", "file:///etc/passwd"],
    ["a URL with no scheme and a host", "//example.org/x"],
    ["a URL that starts with a backslash", "\\\\example.org\\x"],
  ];
  for (const [what, href] of refusedLinks) {
    test(`a link with ${what} becomes its text`, () => {
      expect(convertHtml(`<p>a <a href="${href}">t <b>u</b></a> b</p>`)).toEqual({ markdown: "a t **u** b\n", assets: [], warnings: [LINK_WARNING] });
    });
  }

  const keptImages: Array<[string, string]> = [
    ["chart.png", "![c](chart.png)\n"],
    ["#a", "![c](#a)\n"],
    ["https://example.org/x.png", "![c](https\\://example.org/x.png)\n"],
    ["http://example.org/x.png", "![c](http\\://example.org/x.png)\n"],
    ["data:image/png;base64,AAAA", "![c](data:image/png;base64,AAAA)\n"],
    ["DATA:image/webp,x", "![c](DATA:image/webp,x)\n"],
  ];
  for (const [src, md] of keptImages) {
    test(`an image keeps the URL ${src}`, () => {
      expect(convertHtml(`<p><img alt="c" src="${src}"></p>`)).toEqual({ markdown: md, assets: [], warnings: [] });
    });
  }

  const refusedImages: Array<[string, string]> = [
    ["a script URL", "javascript:x"],
    ["an SVG data URL", "data:image/svg+xml,x"],
    ["a data URL that is not an image", "data:text/html,x"],
    ["a mailto URL", "mailto:a@example.org"],
    ["a URL with no scheme and a host", "//example.org/x.png"],
    ["a file URL", "file:///x.png"],
  ];
  for (const [what, src] of refusedImages) {
    test(`an image with ${what} becomes its alt text`, () => {
      expect(convertHtml(`<p>a <img alt="c*d" src="${src}"> b</p>`)).toEqual({ markdown: "a c\\*d b\n", assets: [], warnings: [IMAGE_WARNING] });
    });
  }

  test("each warning comes once for a page", () => {
    const html = '<p><a href="javascript:a">x</a><img alt="y" src="file:///b"><a href="data:,c">z</a><img alt="w" src="javascript:d"></p>';
    expect(convertHtml(html)).toEqual({ markdown: "xyzw\n", assets: [], warnings: [LINK_WARNING, IMAGE_WARNING] });
  });

  test("a link with no href and a link with an empty href are text with no warning", () => {
    expect(convertHtml('<p><a>x</a> <a href="">y</a></p>')).toEqual({ markdown: "x y\n", assets: [], warnings: [] });
  });

  test("a destination writes each backslash as \\\\ and each & as &amp;, so a reader decodes the same URL", () => {
    const html = '<p><a href="x&amp;#58;y">a</a> <a href="x&amp;colon;y">b</a> <a href="a\\b">c</a> <a href="?q=1&amp;r=2&amp;s">d</a></p>';
    expect(convertHtml(html).markdown).toBe("[a](x&amp;#58;y) [b](x&amp;colon;y) [c](a\\\\b) [d](?q=1&amp;r=2&amp;s)\n");
  });

  test("an image destination is written the same way", () => {
    expect(convertHtml('<img alt="a" src="x&amp;#x3a;y.png">').markdown).toBe("![a](x&amp;#x3a;y.png)\n");
  });

  test("a destination percent-encodes each control character", () => {
    expect(convertHtml('<p><a href="a&#9;b&#1;c&#127;d&#10;e">t</a></p>').markdown).toBe("[t](a%09b%01c%7Fd%0Ae)\n");
  });

  /** The href or src of the one element of a fragment, as parse5 gives it to the converter. */
  function attributeOf(html: string, name: string): string {
    const element = parseFragment(html).childNodes[0] as DefaultTreeAdapterMap["element"];
    return element.attrs.find((a) => a.name === name)!.value;
  }

  /** The named references that the test decoder knows. The converter writes no other name, so another name fails the test. */
  const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', colon: ":", Tab: "\t", NewLine: "\n" };

  /**
   * A link destination as a CommonMark reader decodes it: a backslash before ASCII punctuation is removed, and each
   * character reference is replaced. A form that a reader does not read as a destination fails the test.
   */
  function decodeDestination(raw: string): string {
    const bracketed = raw.startsWith("<");
    if (bracketed && !raw.endsWith(">")) throw new Error(`the destination ${JSON.stringify(raw)} has no closing >`);
    const body = bracketed ? raw.slice(1, -1) : raw;
    let out = "";
    for (let i = 0; i < body.length; i += 1) {
      const c = body[i]!;
      if (c === "\\" && /[!-/:-@[-`{-~]/.test(body[i + 1] ?? "")) {
        out += body[i + 1];
        i += 1;
        continue;
      }
      if (bracketed ? /[<>\r\n]/.test(c) : /[\u0000-\u0020\u007f()<]/.test(c)) {
        throw new Error(`the destination ${JSON.stringify(raw)} ends early at ${i}`);
      }
      const ref = c === "&" ? /^&(?:#(\d{1,7})|#[xX]([0-9A-Fa-f]{1,6})|([A-Za-z][A-Za-z0-9]{0,31}));/.exec(body.slice(i)) : null;
      if (ref === null) {
        out += c;
        continue;
      }
      if (ref[3] !== undefined && NAMED[ref[3]] === undefined) throw new Error(`the test decoder does not know ${ref[0]}`);
      const code = ref[1] !== undefined ? Number(ref[1]) : ref[2] !== undefined ? parseInt(ref[2], 16) : -1;
      out += code === -1 ? NAMED[ref[3]!] : code === 0 || code > 0x10ffff ? "\ufffd" : String.fromCodePoint(code);
      i += ref[0].length - 1;
    }
    return out;
  }

  /** The scheme of a URL as a browser reads it, in lower case, or undefined for a URL with no scheme. */
  function browserScheme(url: string): string | undefined {
    const flat = url.replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, "").replace(/[\t\n\r]/g, "");
    return /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(flat)?.[1]?.toLowerCase();
  }

  /** The values of an href or a src in the HTML source. Each one is a test of the destination and of the check. */
  const DESTINATIONS = [
    "&amp;#106;avascript:x()",
    "&amp;#x6A;avascript:x()",
    "&amp;#X6a;avascript:x()",
    "javascript\\:x()",
    "javascript&amp;colon;x()",
    "javascript&amp;#58x()",
    "&#106;avascript:x()",
    "java&#9;script:x()",
    "&#1;javascript:x()",
    "a&#1;b&#127;c&#31;d",
    "x\\\\y",
    "a\\",
    "a b\\",
    "?q=1&amp;r=2&amp;amp;s",
    "a b(c)&lt;d&gt;",
    "a\\&lt;x",
    "https://example.org/a?b=&amp;c#d",
    "mailto:a@example.org?subject=a&amp;amp;b",
    "&amp;",
    "&#160;javascript:x()",
    "&#8232;data:text/html,x",
    "&#65279;javascript:x()&#12288;",
  ];

  /**
   * The verdict of one written element. A kept URL decodes to the URL of the check, with each control character, each
   * white space character, "<" and ">" percent-encoded, and its scheme is allowed. A refused URL gives the text and the warning.
   */
  function verdict(html: string, name: string, open: string, text: string, warning: string, schemes: readonly string[]): string {
    const checked = attributeOf(html, name);
    const result = convertHtml(html);
    if (result.markdown === `${text}\n`) return result.warnings.length === 1 && result.warnings[0] === warning ? "text" : "text with no warning";
    if (!result.markdown.startsWith(open) || !result.markdown.endsWith(")\n")) return `not one element: ${result.markdown}`;
    let decoded: string;
    try {
      decoded = decodeDestination(result.markdown.slice(open.length, -2));
    } catch (err) {
      return (err as Error).message;
    }
    const expected = checked.replace(/[\s\u0000-\u001f\u007f<>]/g, (c) => encodeURIComponent(c));
    if (decoded !== expected) return `decodes to ${JSON.stringify(decoded)}, not ${JSON.stringify(expected)}`;
    const scheme = browserScheme(decoded);
    return scheme === undefined || schemes.includes(scheme) ? "kept" : `kept with the scheme ${scheme}`;
  }

  test("each link destination decodes to the URL that the check read, or the link is its text with a warning", () => {
    const verdicts = DESTINATIONS.map((href) => verdict(`<a href="${href}">t</a>`, "href", "[t](", "t", LINK_WARNING, ["http", "https", "mailto"]));
    expect(verdicts.filter((v) => v !== "kept" && v !== "text")).toEqual([]);
    expect(verdicts.filter((v) => v === "text").length).toBe(3);
  });

  test("each image destination decodes to the URL that the check read, or the image is its alt text with a warning", () => {
    const verdicts = DESTINATIONS.map((src) => verdict(`<img alt="a" src="${src}">`, "src", "![a](", "a", IMAGE_WARNING, ["http", "https"]));
    expect(verdicts.filter((v) => v !== "kept" && v !== "text")).toEqual([]);
    expect(verdicts.filter((v) => v === "text").length).toBe(4);
  });

  test("a footnote label is escaped, so it cannot end the reference early", () => {
    const html =
      '<p>a<a href="#fn](javascript:x)">1</a></p><div class="footnotes"><ol><li id="fn](javascript:x)">note</li></ol></div>';
    expect(convertHtml(html).markdown).toBe("a[^\\](javascript:x)]\n\n[^\\](javascript:x)]: note\n");
  });

  test("a ( right after a footnote reference is escaped, so the two cannot form a link", () => {
    expect(htmlToMarkdown('<p>a<a href="#fn1">1</a>(javascript:x) and <a href="#fn2">2</a><span>(y)</span> (z) <i>k</i><span>(m)</span></p>')).toBe(
      "a[^1]\\(javascript:x) and [^2]\\(y) (z) *k*(m)\n",
    );
  });

  test("a ( right after an escaped ] gets a backslash too, and a ( in the same text does not", () => {
    expect(htmlToMarkdown("<p>a]<span>(x)</span> c](d) e]<b>(f)</b></p>")).toBe("a\\]\\(x) c\\](d) e\\]**(f)**\n");
  });
});

describe("Markdown that a reader must not read as a link", () => {
  const FOOTNOTE_WARNING = "a footnote that starts with a URL that is not allowed is shown as text";
  const notes = (...texts: string[]): string =>
    `<section class="footnotes"><ol>${texts.map((t, i) => `<li id="fn${i + 1}">${t}</li>`).join("")}</ol></section>`;

  test("a footnote that starts with a URL that is not allowed is not a definition, with a warning", () => {
    const html = `<p>Read the note<a href="#fn1">1</a>.</p>${notes("javascript:x()")}`;
    expect(convertHtml(html)).toEqual({ markdown: "Read the note[^1].\n\n[^1]\\: javascript:x()\n", assets: [], warnings: [FOOTNOTE_WARNING] });
  });

  test("the check reads the first word of a footnote as a Markdown reader reads a destination", () => {
    const refused = ["data:text/html,x", "JavaScript:x()", 'javascript:x()"t"', 'javascript:x() "t"', "javascript:x() (t)", "\\\\e.example/x", "javascript:x()&#1;y", "javascript:x()<code>&#1;</code>", "javascript:x()&#127;y", "javascript:x()<code>&#160;y</code>", 'javascript:x()<code>\t"a"</code>', "ftp://e.example/x", "javascript:x() 't'", "<code>&amp;copy;</code>", "javascript&amp;#58;x()", "javascript&amp;colon;x()", "javascript&amp;#58x()", "&amp;#106;avascript:x()", "y&amp;#58;x", "javascript&amp;<!---->colon;x()", "javascript&amp;#x3ax()"];
    for (const text of refused) {
      expect([text, convertHtml(`<p>a<a href="#fn1">1</a></p>${notes(text)}`).warnings]).toEqual([text, [FOOTNOTE_WARNING]]);
    }
    const kept = ["https://e.example/x", "see the note", "mailto:a@e.example", "page.html", "a\\b", "", "<i>a</i>", "java&amp;#0;script:x()", '<img alt=\'a"b\' src="x.png">', '<a href="p.html?a=1&amp;b=2">t</a>'];
    const notDefinitions = ["x: javascript:y()", "Note: see", "javascript:x() more", "<b>javascript:x()</b> more", "javascript:x()<code>\t</code>"];
    for (const text of [...kept, ...notDefinitions]) {
      expect([text, convertHtml(`<p>a<a href="#fn1">1</a></p>${notes(text)}`).warnings]).toEqual([text, []]);
    }
  });

  test("a footnote that starts with a line break is checked by its first line", () => {
    expect(convertHtml(`<p>a<a href="#fn1">1</a></p>${notes("<br>javascript:x()")}`).markdown).toBe("a[^1]\n\n[^1]\\: \\\njavascript:x()\n");
  });

  test("a : right after a footnote reference is escaped, so a paragraph cannot start a definition", () => {
    const html = '<p><a href="#fn1">1</a>: javascript:x()</p><p>click <a href="#fn1">1</a></p><ul><li><span><a href="#fn1">1</a></span>: y</li></ul>';
    expect(convertHtml(html)).toEqual({ markdown: "[^1]\\: javascript:x()\n\nclick [^1]\n\n- [^1]\\: y\n", assets: [], warnings: [] });
  });

  test("a [ right after a footnote reference gets a space, so the two cannot form one reference", () => {
    const html = `<p><a href="#fn1">1</a><a href="#fn2">2</a><a href="#fn1">1</a><a href="https://e.example/">t</a></p>${notes("a", "b")}`;
    expect(convertHtml(html).markdown).toBe("[^1] [^2] [^1] [t](https\\://e.example/)\n\n[^1]: a\n\n[^2]: b\n");
    expect(convertHtml('<p>a]<a href="https://e.example/">t</a></p>').markdown).toBe("a\\][t](https\\://e.example/)\n");
  });

  test("a ! right before a link, an image link or a footnote reference is escaped", () => {
    const html = '<p>!<a href="mailto:a@e.example">x</a> !<a href="#fn1">1</a> <span>!</span><a href="https://e.example/p.png">y</a> !<img alt="i" src="i.png"></p>';
    expect(convertHtml(html).markdown).toBe("\\![x](mailto:a@e.example) \\![^1] \\![y](https\\://e.example/p.png) !![i](i.png)\n");
  });

  test("a ! after an escaped backslash is escaped too", () => {
    expect(convertHtml('<p>a\\!<a href="https://e.example/">x</a></p>').markdown).toBe("a\\\\\\![x](https\\://e.example/)\n");
  });

  test("the label of a footnote is on one line", () => {
    expect(convertHtml(`<p>a<a href="#fna&#10;-&#9;b">1</a></p><section class="footnotes"><ol><li id="fna&#10;-&#9;b">n</li></ol></section>`).markdown).toBe(
      "a[^a - b]\n\n[^a - b]: n\n",
    );
  });

  test("an ftp URL in a text is escaped, so a GFM reader makes no link of it", () => {
    expect(convertHtml("<p>ftp://e.example/x FTP://e.example/y sftp://z</p>").markdown).toBe("ftp\\://e.example/x FTP\\://e.example/y sftp\\://z\n");
  });

  test("an xmpp URL in a text gets a zero width space, so a GFM reader makes no link of it", () => {
    // A GFM reader makes a link of "xmpp:" and an e-mail address, and the link rule refuses the xmpp scheme. Some readers
    // find that link in the decoded text, so a backslash does not stop it.
    const html = "<p>xmpp:a@b.example XMPP:c@d.example/r mailto:e@f.example</p><h2>xmpp:g@h.example</h2><table><tr><th>xmpp:u@example.com</th></tr></table>";
    expect(convertHtml(html).markdown).toBe("xmpp&#8203;:a@b.example XMPP&#8203;:c@d.example/r mailto:e@f.example\n\n## xmpp&#8203;:g@h.example\n\n| xmpp&#8203;:u@example.com |\n| --- |\n");
  });

  test("an xmpp URL that elements split gets a zero width space at the join", () => {
    const html = "<p>xmpp<span></span>:a@b.example xm<!---->pp:c@d.example <span>xmpp</span>:e@f.example XM<b></b>PP:g@h.example xmpp<!---->:</p>";
    expect(convertHtml(html).markdown).toBe("xmpp&#8203;:a@b.example xm&#8203;pp:c@d.example xmpp&#8203;:e@f.example XM&#8203;PP:g@h.example xmpp&#8203;:\n");
  });

  test("an http, https or www URL in a text is escaped, so a GFM reader makes no link of it", () => {
    const html = "<p>http://e.example/a HTTPS://e.example/b www.e.example WWW.e.example xhttp://c http:d http:/e</p>";
    expect(convertHtml(html).markdown).toBe("http\\://e.example/a HTTPS\\://e.example/b www\\.e.example WWW\\.e.example xhttp\\://c http:d http:/e\n");
  });

  test("a URL that elements split is escaped as a URL in one text is", () => {
    const html = [
      "<p>see http<!---->://e.example/x <span>http</span>://e.example/ <span>ht</span>tp<span>:</span>//e.example</p>",
      "<p>www<!---->.e.example <span>ww</span>w.e.example WW<b></b>W.e.example</p>",
      "<p>ftp<!---->://a <span>ft</span>p://b <span>ftp:</span>//c</p>",
      '<p>https<img alt="://e.example/" src="javascript:x">y</p>',
      "<h2>http<!---->://e.example/</h2><table><tr><th>http<code></code>://e.example/</th></tr></table>",
      "<p>&amp;<!---->amp; &amp;<span>#58;</span> &amp;#<i></i>x3a;</p>",
      "<p>https:/<!---->/e.example &amp;#00000000<!---->58; &amp;ThickSpa<!---->ce; &amp;frac1<!---->2; \\&amp;<!---->amp; a\\<!---->&amp;amp;</p>",
    ].join("");
    expect(convertHtml(html).markdown).toBe(
      [
        "see http\\://e.example/x http\\://e.example/ http\\://e.example",
        "www\\.e.example www\\.e.example WWW\\.e.example",
        "ftp\\://a ftp\\://b ftp\\://c",
        "https\\://e.example/y",
        "## http\\://e.example/",
        "| http\\://e.example/ |\n| --- |",
        "\\&amp; \\&#58; \\&#x3a;",
        "https\\://e.example \\&#0000000058; \\&ThickSpace; \\&frac12; \\\\\\&amp; a\\\\\\&amp;",
      ].join("\n\n") + "\n",
    );
  });

  test("a | in the TeX of a formula in a table cell gets a backslash when no backslash escapes it", () => {
    expect(convertHtml(`<table><tr><th>${tex("a|b \\\\|c \\|d")}</th></tr></table>`).markdown).toBe("| $a\\|b \\\\\\|c \\|d$ |\n| --- |\n");
  });

  test("the TeX of a formula gets a space in a URL that a GFM reader would make a link of", () => {
    expect(convertHtml(`<p>${tex("http://a HTTPS://b www.c WWW.d")}</p>`).markdown).toBe("$http: //a HTTPS: //b www .c WWW .d$\n");
  });

  test("a double quote in an alt text is a character reference", () => {
    expect(convertHtml('<p><img alt=\'a"b"c\' src="x.png"> <img alt=\'c"\' src="x:y"></p>').markdown).toBe("![a&quot;b&quot;c](x.png) c&quot;\n");
  });

  test("a code block puts a line feed in place of each carriage return", () => {
    expect(convertHtml("<ul><li><pre><code>a&#13;b&#13;&#10;c</code></pre></li></ul>").markdown).toBe("- ```\n  a\n  b\n  c\n  ```\n");
  });

  const tex = (value: string, display = false): string =>
    `<math${display ? ' display="block"' : ""}><semantics><mi>x</mi><annotation encoding="application/x-tex">${value}</annotation></semantics></math>`;

  test("the TeX of a formula gets a space where a Markdown reader would start a link, an image or markup", () => {
    const html = `<p>${tex("a&lt;b &lt;/i&gt; &lt;!-- [c](d) ![e] ftp://f FTP://g a &lt; b [h] (i)")}</p>`;
    expect(convertHtml(html).markdown).toBe("$a< b < /i> < !-- [c] (d) ! [e] ftp: //f FTP: //g a < b [h] (i)$\n");
  });

  test("the TeX of a formula gets a space after the colon of an xmpp URL", () => {
    expect(convertHtml(`<p>${tex("xmpp:a@b.example XMPP:c@d.example")}</p>`).markdown).toBe("$xmpp: a@b.example XMPP: c@d.example$\n");
  });

  test("the TeX of a display formula is one line with no comment", () => {
    const html = tex("a % note\n\n[x]: y\n- b \\% c \\\\% d\ne", true);
    expect(convertHtml(html).markdown).toBe("$$a [x]: y - b \\% c \\\\ e$$\n");
  });

  test("an inline formula drops its TeX comments", () => {
    expect(convertHtml(`<p>${tex("a % b\nc")}</p>`).markdown).toBe("$a c$\n");
    expect(convertHtml(`<p>${tex("a % b&#13;c")} ${tex("% b\nc")}</p>`).markdown).toBe("$a c$ $c$\n");
  });

  test("the text of a display formula with no TeX is escaped", () => {
    expect(convertHtml('<math display="block"><mi>[a](javascript:x())</mi><mo>\n- *</mo></math>').markdown).toBe("\\[a\\](javascript:x()) - \\*\n");
    expect(convertHtml('<math display="block"><mi>1.</mi><mi>x</mi></math>').markdown).toBe("1\\.x\n");
  });

  test("a bracket in the text of a link is a character reference", () => {
    const html = '<p><a href="https://e.example/">a [y](z) \\[ <i>]</i> <math><mi>[b]</mi></math></a> [c]</p>';
    expect(convertHtml(html).markdown).toBe("[a &#91;y&#93;(z) \\\\&#91; *&#93;* &#91;b&#93;](https\\://e.example/) \\[c\\]\n");
  });

  test("a link in the text of a link is its text, with no warning", () => {
    const html = '<a href="https://e.example/"><table><tr><td><a href="https://e.example/b">t</a></td></tr></table>[y]</a> [z]';
    expect(convertHtml(html)).toEqual({ markdown: "[t&#91;y&#93;](https\\://e.example/) \\[z\\]\n", assets: [], warnings: [] });
  });

  test("a bracket of TeX with no partner in its formula is \\lbrack or \\rbrack", () => {
    expect(convertHtml(`<p>${tex("[0,1) (0,1] ]0,1[ \\sqrt[3]{x} a\\\\[2pt] \\[ \\]")}</p>`).markdown).toBe(
      "$[0,1) (0,1] \\rbrack 0,1\\lbrack  \\sqrt[3]{x} a\\\\[2pt] \\[ \\]$\n",
    );
    expect(convertHtml(`<p>${tex("\u{1d465}[a \u{1d465}]")}</p>`).markdown).toBe("$\u{1d465}[a \u{1d465}]$\n");
    expect(convertHtml(`<p>${tex("\u{1d465}[a")}</p>`).markdown).toBe("$\u{1d465}\\lbrack a$\n");
    expect(convertHtml(`<p>${tex("\\[a]")}</p>`).markdown).toBe("$\\[a\\rbrack $\n");
  });

  test("a formula in the text of a link with an escaped bracket in its TeX is an escaped text", () => {
    const html = `<p><a href="https://e.example/">${tex("a\\[b")} ${tex("c\\]")} ${tex("[d]")}</a></p>`;
    expect(convertHtml(html).markdown).toBe("[\\$a\\\\&#91;b\\$ \\$c\\\\&#93;\\$ $[d]$](https\\://e.example/)\n");
    expect(convertHtml(`<p><a href="https://e.example/">${tex("e\\\\\\[f")}</a></p>`).markdown).toBe("[\\$e\\\\\\\\\\\\&#91;f\\$](https\\://e.example/)\n");
  });

  test("a bracket in an alt text is a character reference", () => {
    const html = '<p><img alt="[a] \\[" src="i.png"> <a href="https://e.example/"><img alt="^1]" src="i.png"></a> <img alt="[b]" src="x:y"></p>';
    expect(convertHtml(html).markdown).toBe(
      "![&#91;a&#93; \\\\&#91;](i.png) [![^1&#93;](i.png)](https\\://e.example/) &#91;b&#93;\n",
    );
  });

  test("a ! before a bracket of TeX gets a space", () => {
    expect(convertHtml(`<p>${tex("!\\[a\\] !\\\\[b] ![c]")}</p>`).markdown).toBe("$! \\[a\\] ! \\\\[b] ! [c]$\n");
  });

  test("the TeX of a formula with a backtick is an escaped text", () => {
    expect(convertHtml(`<p>${tex("a`b % c\nd")} ${tex("`", true)}</p>`).markdown).toBe("\\$a\\`b d\\$ \\$\\`\\$\n");
    expect(convertHtml(tex("a``b &lt;i&gt;", true)).markdown).toBe("\\$\\$a\\`\\`b \\<i\\>\\$\\$\n");
    expect(convertHtml(`<table><tr><th>${tex("|a`")}</th></tr></table>`).markdown).toBe("| \\$\\|a\\`\\$ |\n| --- |\n");
    expect(convertHtml(`<p><a href="https://e.example/">${tex("[`]")}</a></p>`).markdown).toBe("[\\$&#91;\\`&#93;\\$](https\\://e.example/)\n");
  });

  test("a < in TeX always gets a space after it", () => {
    expect(convertHtml(`<p>${tex("a&lt;1 &lt;= &lt;&lt; &lt; b&lt;")}</p>`).markdown).toBe("$a< 1 < = < < < b< $\n");
  });

  test("a code span puts a space in place of each line ending: a carriage return, a line feed or both", () => {
    expect(convertHtml("<p><code>a&#13;- b</code> <code>c&#13;&#10;d</code> <code>e&#10;f</code></p>").markdown).toBe("`a - b` `c d` `e f`\n");
  });

  test("a code span holds no backtick: each backtick is escaped between two code spans", () => {
    const html = "<p><code>a`b</code> <code>``x</code> <code>a`</code> <code> ` </code> <code>`</code></p>";
    expect(convertHtml(html).markdown).toBe("`a`\\``b` \\`\\``x` `a`\\` ` `\\`` ` \\`\n");
  });

  test("a code span holds no [ after a backslash or a ] and before a ^: that bracket is escaped between two code spans", () => {
    const html = '<p><code>a\\[^1]b</code> <code>x][^1]</code> <code>[^1] a[^1]</code> <code>\\[x</code></p><p><a href="https://e.example/"><code>a][^b]</code></a></p>';
    expect(convertHtml(html).markdown).toBe("` a\\ `\\[`^1]b` `x]`\\[`^1]` `[^1] a[^1]` `\\[x`\n\n[`a]`&#91;`^b]`](https\\://e.example/)\n");
  });

  test("a code span whose code ends with a backslash gets a space at each edge", () => {
    expect(convertHtml("<p><code>a\\</code> <code>\\</code> <code>a\\`b</code></p>").markdown).toBe("` a\\ ` ` \\ ` ` a\\ `\\``b`\n");
  });

  test("two code spans that touch get a zero width space between them", () => {
    const html = "<p><code>a</code><code>b</code> <code>c</code><span><code>d</code></span> <code>e`</code><code>f</code></p>";
    expect(convertHtml(html).markdown).toBe("`a`&#8203;`b` `c`&#8203;`d` `e`\\``f`\n");
  });

  test("a | in a code span in a table cell gets a backslash after an even count of backslashes", () => {
    const html = "<table><tr><th><code>a|b\\|c\\\\|d</code></th></tr></table>";
    expect(convertHtml(html).markdown).toBe("| `a\\|b\\|c\\\\\\|d` |\n| --- |\n");
  });

  test("a link holds an image whose destination has a backtick, a bracket or a space", () => {
    const html = '<p><a href="https://e.example/a b"><img alt="i" src="a`b[c] d.png"></a></p>';
    expect(convertHtml(html).markdown).toBe("[![i](a\\`b\\[c\\]%20d.png)](https\\://e.example/a%20b)\n");
  });

  test("a ~ of TeX gets a space at each side, so a GFM reader starts and ends no strikethrough there", () => {
    expect(convertHtml(`<p>${tex("a~b \\~{c} \\\\~d")}</p>`).markdown).toBe("$a ~ b \\~{c} \\\\ ~ d$\n");
  });

  test("a destination escapes the colon of an xmpp URL", () => {
    const html = '<p><a href="https://e.example/xmpp:a@b.example">t</a> <img alt="i" src="i.png?XMPP:c@d.example"></p>';
    expect(convertHtml(html).markdown).toBe("[t](https\\://e.example/xmpp\\:a@b.example) ![i](i.png?XMPP\\:c@d.example)\n");
  });

  test("a destination escapes a ~", () => {
    expect(convertHtml('<p><a href="https://e.example/~a">t</a></p>').markdown).toBe("[t](https\\://e.example/\\~a)\n");
  });

  test("a destination escapes the colon of an http, https or ftp URL and the dot after www", () => {
    const html = '<p><a href="https://e.example/a">t</a> <img alt="i" src="HTTP://www.e.example/i.png"> <a href="www.e.example">w</a></p>';
    expect(convertHtml(html).markdown).toBe("[t](https\\://e.example/a) ![i](HTTP\\://www\\.e.example/i.png) [w](www\\.e.example)\n");
  });

  test("a | in the URL of a link or an image in a table cell is escaped", () => {
    const html = '<table><tr><th><a href="https://e.example/a|b">t</a> <img alt="i" src="i.png?a|b"></th></tr></table><p><a href="https://e.example/a|b">t</a></p>';
    expect(convertHtml(html).markdown).toBe("| [t](https\\://e.example/a\\|b) ![i](i.png?a\\|b) |\n| --- |\n\n[t](https\\://e.example/a|b)\n");
  });
});

describe("inline SVG assets", () => {
  test("an inline svg becomes image-1.svg and an image link", () => {
    const result = convertHtml('<p>Before <svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg></p>');
    expect(result.markdown).toBe("Before ![](image-1.svg)\n");
    expect(result.assets.map((a) => a.name)).toEqual(["image-1.svg"]);
    expect(result.assets[0]?.mediaType).toBe("image/svg+xml");
  });
  test("the asset holds the svg as XML with xmlns added", () => {
    const [asset] = convertHtml('<svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg>').assets;
    expect(asset?.data).toBeInstanceOf(Uint8Array);
    expect(new TextDecoder().decode(asset?.data)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="5" height="5"/></svg>',
    );
  });
  test("the asset goes through the SVG sanitiser, and each warning names the asset", () => {
    const result = convertHtml('<svg><rect onclick="x" width="5"/><a href="javascript:x">t</a><script>x</script></svg>');
    expect(new TextDecoder().decode(result.assets[0]?.data)).toBe('<svg xmlns="http://www.w3.org/2000/svg"><rect width="5"/><a>t</a></svg>');
    expect(result.warnings).toEqual([
      "image-1.svg: an attribute onclick of rect was removed",
      "image-1.svg: an attribute href of a was removed",
      "image-1.svg: an element script was removed",
    ]);
  });
  test("the asset is well-formed XML: text, quotes, an HTML entity and an empty HTML element", () => {
    const html =
      '<svg><text font-family="a &quot;b&quot; &amp; c">1 &lt; 2 &nbsp;&amp; 3</text>' +
      '<foreignObject><div>a<br>b</div></foreignObject></svg>';
    expect(new TextDecoder().decode(convertHtml(html).assets[0]?.data)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><text font-family="a &quot;b&quot; &amp; c">1 &lt; 2 \u00a0&amp; 3</text>' +
        '<foreignObject><div xmlns="http://www.w3.org/1999/xhtml">a<br/>b</div></foreignObject></svg>',
    );
  });
  test("the asset declares the xlink prefix when an attribute uses it", () => {
    const [asset] = convertHtml('<svg><use xlink:href="#a"/></svg>').assets;
    expect(new TextDecoder().decode(asset?.data)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a"/></svg>',
    );
  });
  test("an existing xlink declaration is kept once", () => {
    const [asset] = convertHtml('<svg xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a"/></svg>').assets;
    expect(new TextDecoder().decode(asset?.data).match(/xmlns:xlink=/g)).toHaveLength(1);
  });
  test("a comment and a name that XML does not permit do not reach the asset", () => {
    const result = convertHtml('<svg><!-- c --><g a"b="1"><x"y>t</x"y></g></svg>');
    expect(new TextDecoder().decode(result.assets[0]?.data)).toBe('<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>');
    expect(result.warnings).toEqual([
      "image-1.svg: an attribute with a name that XML does not permit was removed",
      "image-1.svg: an element with a name that XML does not permit was removed",
    ]);
  });
  test("the namespace attributes of the source go, and the writer declares each namespace", () => {
    const [asset] = convertHtml('<svg xmlns="urn:x" xmlns:xlink="urn:y"><use xlink:href="#a"/></svg>').assets;
    expect(new TextDecoder().decode(asset?.data)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a"/></svg>',
    );
  });
  test("an svg that the sanitiser rejects gives no asset and a warning", () => {
    const result = convertHtml('<p>a <svg href="http://h/x"><g/></svg></p><svg></svg>');
    expect(result.markdown).toBe("a\n\n![](image-1.svg)\n");
    expect(result.assets.map((a) => a.name)).toEqual(["image-1.svg"]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toStartWith("an inline svg is not written: the SVG output is not well-formed XML at offset ");
  });
  test("a page with no svg has no warning", () => {
    expect(convertHtml("<p>a</p>").warnings).toEqual([]);
  });
  test("an empty svg becomes an empty root element", () => {
    const [asset] = convertHtml("<svg></svg>").assets;
    expect(new TextDecoder().decode(asset?.data)).toBe('<svg xmlns="http://www.w3.org/2000/svg"/>');
  });
  test("an existing xmlns is kept once", () => {
    const [asset] = convertHtml('<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>').assets;
    expect(new TextDecoder().decode(asset?.data).match(/xmlns=/g)).toHaveLength(1);
  });
  test("two svgs are numbered in document order", () => {
    const result = convertHtml("<svg></svg><p><svg></svg></p>");
    expect(result.markdown).toBe("![](image-1.svg)\n\n![](image-2.svg)\n");
    expect(result.assets.map((a) => a.name)).toEqual(["image-1.svg", "image-2.svg"]);
  });
  test("assetPrefix prefixes the link path", () => {
    expect(convertHtml("<svg></svg>", { assetPrefix: "assets/" }).markdown).toBe("![](assets/image-1.svg)\n");
  });
  test("an svg inside a scieng block is not an asset", () => {
    const result = convertHtml(sciengBlock("a -> b", '<div id="dot-1"><svg></svg></div>'));
    expect(result.assets).toHaveLength(0);
  });
});

describe("I8 gate: a page that render_html writes converts back to its exact sources", () => {
  test("six block types with titles in one page come back in order", () => {
    const page = SCIENG_CASES.map((c, i) => `<section><h2>Block ${i + 1}: ${c.language}</h2>${sciengBlock(c.source, c.inner)}</section>`).join(
      "\n",
    );
    const expected =
      SCIENG_CASES.map((c, i) => `## Block ${i + 1}: ${c.language}\n\n${c.block.trimEnd()}`).join("\n\n") + "\n";
    expect(htmlToMarkdown(page)).toBe(expected);
  });
});
