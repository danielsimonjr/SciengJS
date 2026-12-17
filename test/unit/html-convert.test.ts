import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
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

  // A code span: the fence is longer than the longest run, and an edge backtick gets one space of padding.
  const SPAN_CASES: { name: string; code: string; md: string }[] = [
    { name: "no backtick", code: "a", md: "`a`\n" },
    { name: "a run of one", code: "a`b", md: "``a`b``\n" },
    { name: "a run of two", code: "a``b", md: "```a``b```\n" },
    { name: "a run of two and then a run of one", code: "a``b`c", md: "```a``b`c```\n" },
    { name: "a backtick at the start", code: "``x", md: "``` ``x ```\n" },
  ];
  for (const c of SPAN_CASES) {
    test(`the fence of a code span with ${c.name}`, () => {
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

  test("a code span with 1000000 separate runs gets a fence of two backticks", () => {
    const md = htmlToMarkdown(`<p><code>${code}</code></p>`);
    expect(md.startsWith("`` `a`a")).toBe(true);
    expect(md.endsWith("`a ``\n")).toBe(true);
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
