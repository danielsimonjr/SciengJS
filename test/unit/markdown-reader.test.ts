// The Markdown reader of the document builder (issue 201): each rule of the stated subset, and each construct that
// stays text. The tests read the body that the builder writes, with a block renderer that never runs.
import { describe, expect, test } from "bun:test";
import { readMarkdown } from "../../src/markdown/reader.ts";
import { bodyHtml } from "../../src/markdown/document.ts";
import { MAX_NESTING } from "../../src/nesting.ts";

/** The body of a source with no diagram block. */
function body(source: string): string {
  const doc = readMarkdown(source);
  return bodyHtml(doc.blocks, () => undefined).html;
}

/** The warnings of the reader. */
function warningsOf(source: string): string[] {
  return readMarkdown(source).warnings;
}

describe("headings", () => {
  test("one to six number signs give the levels 1 to 6, each with an id", () => {
    expect(body("# A\n## B c\n###### F")).toBe('<h1 id="a">A</h1>\n<h2 id="b-c">B c</h2>\n<h6 id="f">F</h6>');
  });
  test("seven number signs, and a number sign with no space, are paragraph text", () => {
    expect(body("####### x")).toBe("<p>####### x</p>");
    expect(body("#x")).toBe("<p>#x</p>");
  });
  test("a closing sequence goes, and a number sign that touches the text stays", () => {
    expect(body("## a ##")).toBe('<h2 id="a">a</h2>');
    expect(body("## a#")).toBe('<h2 id="a">a#</h2>');
    expect(body("#")).toBe('<h1 id="section"></h1>');
  });
  test("three spaces of indent are a heading, and four are not", () => {
    expect(body("   # a")).toBe('<h1 id="a">a</h1>');
    expect(body("    # a")).toBe("<p># a</p>");
  });
  test("two headings with the same text get different ids", () => {
    expect(body("# A b\n# A b\n# A b")).toBe('<h1 id="a-b">A b</h1>\n<h1 id="a-b-1">A b</h1>\n<h1 id="a-b-2">A b</h1>');
  });
  test("the id keeps letters, digits and hyphens only", () => {
    expect(body("# Été <b> 2 & 3_x")).toBe('<h1 id="été-b-2--3_x">Été &lt;b&gt; 2 &amp; 3_x</h1>');
  });
  test("a heading ends a paragraph", () => {
    expect(body("text\n# H")).toBe('<p>text</p>\n<h1 id="h">H</h1>');
  });
});

describe("paragraphs and line breaks", () => {
  test("lines join until a blank line", () => {
    expect(body("a\nb\n\nc")).toBe("<p>a\nb</p>\n<p>c</p>");
  });
  test("a CRLF source reads as an LF source", () => {
    expect(body("a\r\nb\r\n\r\nc")).toBe("<p>a\nb</p>\n<p>c</p>");
  });
  test("two spaces or a backslash at the line end give a line break", () => {
    expect(body("a  \nb")).toBe("<p>a<br>\nb</p>");
    expect(body("a\\\nb")).toBe("<p>a<br>\nb</p>");
    expect(body("a \nb")).toBe("<p>a\nb</p>");
  });
  test("an escaped backslash at the line end gives no line break", () => {
    expect(body("a\\\\\nb")).toBe("<p>a\\\nb</p>");
  });
  test("a break marker at the end of the paragraph is no break", () => {
    expect(body("a  ")).toBe("<p>a</p>");
    expect(body("a\\")).toBe("<p>a\\</p>");
  });
  test("leading spaces of a line go", () => {
    expect(body("  a\n      b")).toBe("<p>a\nb</p>");
  });
});

describe("emphasis and strong", () => {
  test("one marker is emphasis, two are strong, three are both", () => {
    expect(body("*a* _b_ **c** __d__ ***e***")).toBe("<p><em>a</em> <em>b</em> <strong>c</strong> <strong>d</strong> <strong><em>e</em></strong></p>");
  });
  test("emphasis nests in strong and strong in emphasis", () => {
    expect(body("**a *b* c**")).toBe("<p><strong>a <em>b</em> c</strong></p>");
    expect(body("*a **b** c*")).toBe("<p><em>a <strong>b</strong> c</em></p>");
    expect(body("_a **b** c_")).toBe("<p><em>a <strong>b</strong> c</em></p>");
  });
  test("a marker with no closing marker is text", () => {
    expect(body("*a")).toBe("<p>*a</p>");
    expect(body("**a*")).toBe("<p>*<em>a</em></p>");
    expect(body("a * b * c")).toBe("<p>a * b * c</p>");
    expect(body("***a")).toBe("<p>***a</p>");
    expect(body("__a_")).toBe("<p>_<em>a</em></p>");
  });
  test("a marker before a space does not open, and a marker after a space does not close", () => {
    expect(body("* a*")).toBe("<ul>\n<li>a*</li>\n</ul>");
    expect(body("x * a*")).toBe("<p>x * a*</p>");
    expect(body("*a *")).toBe("<p>*a *</p>");
    expect(body("**a **")).toBe("<p>**a **</p>");
    expect(body("*a\n*")).toBe("<p>*a\n*</p>");
  });
  test("an underscore in a word is text", () => {
    expect(body("snake_case_name")).toBe("<p>snake_case_name</p>");
    expect(body("a_b_ c")).toBe("<p>a_b_ c</p>");
    expect(body("_a_b")).toBe("<p>_a_b</p>");
    expect(body("x__a__")).toBe("<p>x__a__</p>");
    expect(body("__a__b")).toBe("<p>__a__b</p>");
    expect(body("2*3*4")).toBe("<p>2<em>3</em>4</p>");
  });
  test("an escaped marker is text", () => {
    expect(body("\\*a\\*")).toBe("<p>*a*</p>");
    expect(body("*a\\* b*")).toBe("<p><em>a* b</em></p>");
  });
  test("a marker in inline code does not close", () => {
    expect(body("*a `*` b*")).toBe("<p><em>a <code>*</code> b</em></p>");
  });
  test("an empty pair is text", () => {
    expect(body("a ** b")).toBe("<p>a ** b</p>");
    expect(body("a ____")).toBe("<p>a ____</p>");
    expect(body("a __ b")).toBe("<p>a __ b</p>");
  });
});

describe("inline code", () => {
  test("a run of backticks closes at a run of the same length", () => {
    expect(body("`a` ``b ` c`` `d")).toBe("<p><code>a</code> <code>b ` c</code> `d</p>");
  });
  test("the code keeps markup characters as text", () => {
    expect(body("`<b>&*x*`")).toBe("<p><code>&lt;b&gt;&amp;*x*</code></p>");
  });
  test("one space at each end goes when both ends have one", () => {
    expect(body("`` `a` ``")).toBe("<p><code>`a`</code></p>");
    expect(body("` a`")).toBe("<p><code> a</code></p>");
    expect(body("`  `")).toBe("<p><code>  </code></p>");
  });
  test("a line end in inline code is a space", () => {
    expect(body("`a\nb`")).toBe("<p><code>a b</code></p>");
  });
  test("a backslash does not escape in inline code, and an escaped backtick opens no code", () => {
    expect(body("`a\\`")).toBe("<p><code>a\\</code></p>");
    expect(body("\\`a`")).toBe("<p>`a`</p>");
  });
  test("a longer run does not close a shorter run", () => {
    expect(body("`a``b`")).toBe("<p><code>a``b</code></p>");
  });
});

describe("escapes and raw HTML", () => {
  test("a backslash before ASCII punctuation gives the character", () => {
    expect(body("\\# \\[a\\] \\\\ \\<")).toBe("<p># [a] \\ &lt;</p>");
  });
  test("a backslash before any other character stays", () => {
    expect(body("a\\b \\ c")).toBe("<p>a\\b \\ c</p>");
  });
  test("raw HTML is text", () => {
    expect(body('<script>alert(1)</script>\n\n<img src=x onerror="a()">')).toBe("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>\n<p>&lt;img src=x onerror=&quot;a()&quot;&gt;</p>");
    expect(body("a <b>x</b> &amp; 'q'")).toBe("<p>a &lt;b&gt;x&lt;/b&gt; &amp;amp; &apos;q&apos;</p>");
  });
  test("an autolink and an HTML comment are text", () => {
    expect(body("<https://a.example> <!-- c -->")).toBe("<p>&lt;https://a.example&gt; &lt;!-- c --&gt;</p>");
  });
});

describe("links and images", () => {
  test("http, https, mailto and fragment URLs become links", () => {
    expect(body("[a](http://x.example/p?q=1&r=2)")).toBe('<p><a href="http://x.example/p?q=1&amp;r=2" rel="noreferrer">a</a></p>');
    expect(body("[a](HTTPS://x.example)")).toBe('<p><a href="HTTPS://x.example" rel="noreferrer">a</a></p>');
    expect(body("[m](mailto:a@x.example) [f](#b-c)")).toBe('<p><a href="mailto:a@x.example" rel="noreferrer">m</a> <a href="#b-c" rel="noreferrer">f</a></p>');
  });
  test("the link text takes emphasis and code", () => {
    expect(body("[*a* `b`](#x)")).toBe('<p><a href="#x" rel="noreferrer"><em>a</em> <code>b</code></a></p>');
  });
  test("any other URL becomes the text, with a warning that names the line", () => {
    for (const url of ["javascript:x", "JaVaScRiPt:x", "data:text/html,x", "file:///etc/passwd", "/relative", "x.html", "http:/x", "ahttp://x", "vbscript:x", "mailto", ""]) {
      expect(body(`a\n[t](${url})`)).toBe("<p>a\nt</p>");
      expect(warningsOf(`a\n[t](${url})`)).toEqual(["line 2: a link that is not http, https, mailto or a fragment is shown as text"]);
    }
  });
  test("a URL with a parenthesis or a space makes no link", () => {
    expect(body("[t](javascript:alert(1))")).toBe("<p>[t](javascript:alert(1))</p>");
    expect(body("[t](http://x.example/a b)")).toBe("<p>[t](http://x.example/a b)</p>");
    expect(body("[t](http://x.example/a\\(b\\))")).toBe('<p><a href="http://x.example/a(b)" rel="noreferrer">t</a></p>');
  });
  test("a URL with a quote cannot leave the attribute", () => {
    expect(body('[a](http://x/"onclick="a)')).toBe('<p><a href="http://x/&quot;onclick=&quot;a" rel="noreferrer">a</a></p>');
  });
  test("a bracket with no link target is text", () => {
    expect(body("[a] (b) [c]: d [e](f g) [h](i")).toBe("<p>[a] (b) [c]: d [e](f g) [h](i</p>");
    expect(body("[a]")).toBe("<p>[a]</p>");
  });
  test("a link that ends after its emphasis span is text", () => {
    expect(body("*a [b* c](#x)")).toBe("<p><em>a [b</em> c](#x)</p>");
    expect(body("*[a](#b*c)")).toBe("<p><em>[a](#b</em>c)</p>");
  });
  test("an escaped bracket opens no link, and an escape in the URL gives the character", () => {
    expect(body("\\[a](#b)")).toBe("<p>[a](#b)</p>");
    expect(body("[a](#b\\_c)")).toBe('<p><a href="#b_c" rel="noreferrer">a</a></p>');
  });
  test("a link in a link text is text", () => {
    expect(body("[a [b](#c) d](#e)")).toBe('<p><a href="#e" rel="noreferrer">a [b](#c) d</a></p>');
  });
  test("an image becomes its alt text, with a warning that names the line", () => {
    expect(body("x\n\ny ![the *alt*](https://x.example/a.png) z")).toBe("<p>x</p>\n<p>y the *alt* z</p>");
    expect(warningsOf("x\n\ny\n![alt](a.png)")).toEqual(["line 4: an image is not loaded; the page shows its alt text"]);
  });
  test("an image in a link text keeps its alt text", () => {
    expect(body("[![alt](a.png)](#x)")).toBe('<p><a href="#x" rel="noreferrer">alt</a></p>');
  });
  test("an exclamation mark with no image is text", () => {
    expect(body("a! [b] ![c]")).toBe("<p>a! [b] ![c]</p>");
  });
});

describe("fenced code blocks", () => {
  test("a fence of backticks or tildes holds text, with the language of the info string", () => {
    expect(body("```js title\na <b>\n```")).toBe('<pre><code class="language-js">a &lt;b&gt;\n</code></pre>');
    expect(body("~~~\n*a*\n~~~")).toBe("<pre><code>*a*\n</code></pre>");
  });
  test("the block keeps blank lines and its indent", () => {
    expect(body("```\n  a\n\n b\n```")).toBe("<pre><code>  a\n\n b\n</code></pre>");
  });
  test("the indent of the fence goes from each line", () => {
    expect(body("  ```\n   a\n b\n  ```")).toBe("<pre><code> a\nb\n</code></pre>");
  });
  test("a shorter fence, another character and a fence with text do not close", () => {
    expect(body("````\n```\n~~~~\n```` x\n````")).toBe("<pre><code>```\n~~~~\n```` x\n</code></pre>");
  });
  test("a longer fence closes, and trailing spaces are allowed", () => {
    expect(body("```\na\n`````  \nb")).toBe("<pre><code>a\n</code></pre>\n<p>b</p>");
  });
  test("a fence with no end runs to the end of the document", () => {
    expect(body("```\na\n\n# b")).toBe("<pre><code>a\n\n# b\n</code></pre>");
    expect(body("```")).toBe("<pre><code></code></pre>");
  });
  test("two backticks, four spaces of indent and a backtick in the info string open no block", () => {
    expect(body("``\na\n``")).toBe("<p><code>a</code></p>");
    expect(body("    ```\n    a")).toBe("<p>```\na</p>");
    expect(body("``` a`b\nx")).toBe("<p>``` a`b\nx</p>");
    expect(body("~~~ a`b\nx\n~~~")).toBe('<pre><code class="language-a`b">x\n</code></pre>');
  });
  test("a fence ends a paragraph", () => {
    expect(body("a\n```\nb\n```")).toBe("<p>a</p>\n<pre><code>b\n</code></pre>");
  });
  test("the language is escaped", () => {
    expect(body('```"><x\na\n```')).toBe('<pre><code class="language-&quot;&gt;&lt;x">a\n</code></pre>');
  });
  test("the reader gives the language, the text and the line of each block", () => {
    const blocks = readMarkdown("a\n\n``` DOT x\ndigraph{}\n```\n").blocks;
    expect(blocks[1]).toEqual({ kind: "code", language: "DOT", text: "digraph{}\n", line: 3 });
  });
});

describe("block quotes", () => {
  test("a quote holds blocks", () => {
    expect(body("> # a\n> b\n>\n> c")).toBe('<blockquote>\n<h1 id="a">a</h1>\n<p>b</p>\n<p>c</p>\n</blockquote>');
  });
  test("the space after the mark is optional, and one space only goes", () => {
    expect(body(">a\n>  b")).toBe("<blockquote>\n<p>a\nb</p>\n</blockquote>");
    expect(body("> ```\n>  x\n> ```")).toBe("<blockquote>\n<pre><code> x\n</code></pre>\n</blockquote>");
  });
  test("a line with no mark ends the quote", () => {
    expect(body("> a\nb")).toBe("<blockquote>\n<p>a</p>\n</blockquote>\n<p>b</p>");
  });
  test("quotes nest", () => {
    expect(body("> a\n> > b")).toBe("<blockquote>\n<p>a</p>\n<blockquote>\n<p>b</p>\n</blockquote>\n</blockquote>");
  });
  test("a quote ends a paragraph, and four spaces of indent open no quote", () => {
    expect(body("a\n> b")).toBe("<p>a</p>\n<blockquote>\n<p>b</p>\n</blockquote>");
    expect(body("    > b")).toBe("<p>&gt; b</p>");
  });
  test("a block in a quote has the line of the document", () => {
    const quote = readMarkdown("a\n\n> x\n>\n> ```dot\n> g\n> ```").blocks[1];
    expect(quote).toMatchObject({ kind: "quote", blocks: [{ kind: "paragraph" }, { kind: "code", language: "dot", text: "g\n", line: 5 }] });
  });
  test(`${MAX_NESTING} levels read, and one more level rejects with E_LIMIT and the line`, () => {
    expect(body(">".repeat(MAX_NESTING) + " a")).toContain("<p>a</p>");
    let err: { code?: string; message?: string; line?: number } = {};
    try {
      readMarkdown("x\n" + ">".repeat(MAX_NESTING + 1) + " a");
    } catch (e) {
      err = e as typeof err;
    }
    expect(err).toMatchObject({ code: "E_LIMIT", message: `the block quote nests deeper than ${MAX_NESTING} levels`, line: 2 });
  });
});

describe("lists", () => {
  test("a hyphen, an asterisk and a plus sign start an unordered item", () => {
    expect(body("- a\n* b\n+ c")).toBe("<ul>\n<li>a</li>\n<li>b</li>\n<li>c</li>\n</ul>");
  });
  test("a number with a dot or a parenthesis starts an ordered item, and the list keeps its start", () => {
    expect(body("1. a\n2) b")).toBe("<ol>\n<li>a</li>\n<li>b</li>\n</ol>");
    expect(body("7. a\n8. b")).toBe('<ol start="7">\n<li>a</li>\n<li>b</li>\n</ol>');
    expect(body("0. a")).toBe('<ol start="0">\n<li>a</li>\n</ol>');
  });
  test("a marker with no space, and a number of ten digits, are text", () => {
    expect(body("-a\n1.b")).toBe("<p>-a\n1.b</p>");
    expect(body("a\n- \nb")).toBe("<p>a\n-\nb</p>");
    expect(body("1234567890. a")).toBe("<p>1234567890. a</p>");
    expect(body("123456789. a")).toBe('<ol start="123456789">\n<li>a</li>\n</ol>');
  });
  test("an item with two or more spaces of indent is in the nested list", () => {
    expect(body("- a\n  - b\n  - c\n- d")).toBe("<ul>\n<li>a\n<ul>\n<li>b</li>\n<li>c</li>\n</ul>\n</li>\n<li>d</li>\n</ul>");
    expect(body("1. a\n   - b\n 2. c")).toBe("<ol>\n<li>a\n<ul>\n<li>b</li>\n</ul>\n</li>\n<li>c</li>\n</ol>");
  });
  test("a deeper item stays in the nested list", () => {
    expect(body("- a\n  1. b\n     - c")).toBe('<ul>\n<li>a\n<ol>\n<li>b</li>\n<li>c</li>\n</ol>\n</li>\n</ul>');
  });
  test("a line with no marker continues the item", () => {
    expect(body("- a\n  b\nc\n- d")).toBe("<ul>\n<li>a\nb\nc</li>\n<li>d</li>\n</ul>");
    expect(body("- a\n  - b\n    c")).toBe("<ul>\n<li>a\n<ul>\n<li>b\nc</li>\n</ul>\n</li>\n</ul>");
  });
  test("a blank line between items keeps the list, and a blank line before text ends it", () => {
    expect(body("- a\n\n- b\n\nc")).toBe("<ul>\n<li>a</li>\n<li>b</li>\n</ul>\n<p>c</p>");
  });
  test("an ordered item ends an unordered list", () => {
    expect(body("- a\n1. b")).toBe("<ul>\n<li>a</li>\n</ul>\n<ol>\n<li>b</li>\n</ol>");
  });
  test("another block ends the list", () => {
    expect(body("- a\n# h")).toBe('<ul>\n<li>a</li>\n</ul>\n<h1 id="h">h</h1>');
    expect(body("- a\n> q")).toBe("<ul>\n<li>a</li>\n</ul>\n<blockquote>\n<p>q</p>\n</blockquote>");
    expect(body("- a\n```\nx\n```")).toBe("<ul>\n<li>a</li>\n</ul>\n<pre><code>x\n</code></pre>");
    expect(body("- a\n---")).toBe("<ul>\n<li>a</li>\n</ul>\n<hr>");
    expect(body("- a\n* * *")).toBe("<ul>\n<li>a</li>\n</ul>\n<hr>");
  });
  test("an unordered item ends a paragraph; an ordered item ends it only when it starts at 1", () => {
    expect(body("a\n- b")).toBe("<p>a</p>\n<ul>\n<li>b</li>\n</ul>");
    expect(body("a\n1. b")).toBe("<p>a</p>\n<ol>\n<li>b</li>\n</ol>");
    expect(body("a\n2. b")).toBe("<p>a\n2. b</p>");
  });
  test("the item text takes inline markup", () => {
    expect(body("- *a* [b](#c)")).toBe('<ul>\n<li><em>a</em> <a href="#c" rel="noreferrer">b</a></li>\n</ul>');
  });
});

describe("thematic breaks", () => {
  test("three or more of one character give a break, with spaces between", () => {
    expect(body("---\n***\n___\n - - -\n*****")).toBe("<hr>\n<hr>\n<hr>\n<hr>\n<hr>");
  });
  test("two characters, mixed characters and other text give no break", () => {
    expect(body("--")).toBe("<p>--</p>");
    expect(body("-*-")).toBe("<p>-*-</p>");
    expect(body("--- a")).toBe("<p>--- a</p>");
    expect(body("    ---")).toBe("<p>---</p>");
  });
  test("a break ends a paragraph", () => {
    expect(body("a\n---\nb")).toBe("<p>a</p>\n<hr>\n<p>b</p>");
  });
});

describe("pipe tables", () => {
  test("a header row and a delimiter row give a table with aligned columns", () => {
    expect(body("| a | b | c | d |\n|---|:--|:-:|--:|\n| 1 | *2* | 3 | 4 |")).toBe(
      '<table>\n<thead>\n<tr><th>a</th><th class="left">b</th><th class="center">c</th><th class="right">d</th></tr>\n</thead>\n<tbody>\n' +
        '<tr><td>1</td><td class="left"><em>2</em></td><td class="center">3</td><td class="right">4</td></tr>\n</tbody>\n</table>',
    );
  });
  test("the outer pipes are optional", () => {
    expect(body("a | b\n- | -\n1 | 2")).toBe("<table>\n<thead>\n<tr><th>a</th><th>b</th></tr>\n</thead>\n<tbody>\n<tr><td>1</td><td>2</td></tr>\n</tbody>\n</table>");
  });
  test("a table with no body row has no body", () => {
    expect(body("|a|\n|-|")).toBe("<table>\n<thead>\n<tr><th>a</th></tr>\n</thead>\n</table>");
  });
  test("a short row gets empty cells, and a long row loses its extra cells", () => {
    expect(body("|a|b|\n|-|-|\n|1|\n|1|2|3|")).toContain("<tr><td>1</td><td></td></tr>\n<tr><td>1</td><td>2</td></tr>");
  });
  test("an escaped pipe is cell text", () => {
    expect(body("|a|\n|-|\n|x \\| y|")).toContain("<td>x | y</td>");
  });
  test("a blank line ends the table, and a row needs no pipe", () => {
    expect(body("|a|\n|-|\nrow\n\ntext")).toBe("<table>\n<thead>\n<tr><th>a</th></tr>\n</thead>\n<tbody>\n<tr><td>row</td></tr>\n</tbody>\n</table>\n<p>text</p>");
  });
  test("a delimiter row with another number of cells gives no table", () => {
    expect(body("|a|b|\n|-|\n|1|2|")).toBe("<p>|a|b|\n|-|\n|1|2|</p>");
  });
  test("a bad delimiter row, and a header with no pipe, give no table", () => {
    expect(body("|a|\n|=|")).toBe("<p>|a|\n|=|</p>");
    expect(body("|a|\n|:|")).toBe("<p>|a|\n|:|</p>");
    expect(body("|a|\n|-x|")).toBe("<p>|a|\n|-x|</p>");
    expect(body("a\n-")).toBe("<p>a\n-</p>");
  });
  test("a table ends a paragraph", () => {
    expect(body("text\n|a|\n|-|")).toBe("<p>text</p>\n<table>\n<thead>\n<tr><th>a</th></tr>\n</thead>\n</table>");
  });
  test("a cell warning has the line of its row", () => {
    expect(warningsOf("|a|\n|-|\n|![x](y)|")).toEqual(["line 3: an image is not loaded; the page shows its alt text"]);
  });
});

describe("constructs outside the subset stay text", () => {
  test("a setext heading, an indented code block and a link definition", () => {
    expect(body("Title\n=====")).toBe("<p>Title\n=====</p>");
    expect(body("    code")).toBe("<p>code</p>");
    expect(body("[a]: http://x.example")).toBe("<p>[a]: http://x.example</p>");
  });
});

describe("the work of the reader is linear", () => {
  test("many markers with no closing marker read in a short time", () => {
    const n = 200000;
    for (const piece of ["*a ", "**a ", "_a ", "[a ", "[a](", "`a ", "![a] ", "***a "]) {
      const start = performance.now();
      const html = body(piece.repeat(n));
      expect(html.length).toBeGreaterThan(n);
      expect(performance.now() - start).toBeLessThan(5000);
    }
  }, 60000);
  test("an open marker before many pairs reads in a short time", () => {
    const start = performance.now();
    expect(body("*a " + "**b** ".repeat(200000)).length).toBeGreaterThan(200000);
    expect(body("[a " + "*b* ".repeat(200000) + "](#x)").length).toBeGreaterThan(200000);
    expect(performance.now() - start).toBeLessThan(5000);
  }, 60000);
});
