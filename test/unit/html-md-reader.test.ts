import { describe, expect, test } from "bun:test";
import { Marked } from "marked";
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { convertHtml } from "../../src/html/convert.ts";

// The md output of the html input goes to Markdown readers. A reader with no footnotes reads a footnote as a link
// reference definition, and a GFM reader makes links of some URLs in a text. This test reads each output with marked,
// with and without GFM, reads the HTML of marked with parse5, and lists each link or image outside the allow-lists of
// the converter and each element that is not Markdown output.

type HtmlNode = DefaultTreeAdapterMap["node"];

const READERS: Array<[string, Marked]> = [
  ["CommonMark", new Marked({ gfm: false })],
  ["GFM", new Marked({ gfm: true })],
  ["GFM with breaks", new Marked({ gfm: true, breaks: true })],
];

/** The elements that marked writes for Markdown. Any other element comes from raw HTML in the output. */
const MARKDOWN_ELEMENTS = new Set([
  "p", "a", "img", "em", "strong", "code", "pre", "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote",
  "hr", "br", "table", "thead", "tbody", "tr", "td", "th", "del", "input",
]);

/** The URL of an attribute as a browser reads its scheme. */
function browserUrl(value: string): string {
  return value.replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, "").replace(/[\t\n\r]/g, "").toLowerCase();
}

function linkAllowed(value: string): boolean {
  const url = browserUrl(value);
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(url)?.[1];
  return scheme === undefined ? !/^[/\\]{2}/.test(url) : ["http", "https", "mailto"].includes(scheme);
}

function imageAllowed(value: string): boolean {
  const url = browserUrl(value);
  return /^data:image\/(?:png|jpeg|gif|webp)[;,]/.test(url) || (linkAllowed(value) && !url.startsWith("mailto:"));
}

/** The findings of one HTML page: each link, image or element of a reader that the allow-lists do not hold. */
function findings(html: string): string[] {
  const markdown = convertHtml(html).markdown;
  const out: string[] = [];
  for (const [reader, marked] of READERS) {
    const walk = (node: HtmlNode): void => {
      if ("tagName" in node) {
        if (!MARKDOWN_ELEMENTS.has(node.tagName)) out.push(`${reader}: element ${node.tagName}`);
        for (const a of node.attrs) {
          if (/^on/i.test(a.name)) out.push(`${reader}: attribute ${a.name}`);
          if (node.tagName === "a" && a.name === "href" && !linkAllowed(a.value)) out.push(`${reader}: link ${a.value}`);
          if (node.tagName === "img" && a.name === "src" && !imageAllowed(a.value)) out.push(`${reader}: image ${a.value}`);
        }
      }
      if ("childNodes" in node) for (const child of node.childNodes) walk(child);
    };
    walk(parseFragment(marked.parse(markdown, { async: false }) as string));
  }
  return out.length === 0 ? [] : [`${JSON.stringify(html)} gives ${JSON.stringify(markdown)}`, ...out];
}

const notes = (...texts: string[]): string =>
  `<section class="footnotes"><ol>${texts.map((t, i) => `<li id="fn${i + 1}">${t}</li>`).join("")}</ol></section>`;
const tex = (value: string, display = false): string =>
  `<math${display ? ' display="block"' : ""}><semantics><mi>x</mi><annotation encoding="application/x-tex">${value}</annotation></semantics></math>`;

/** The URLs that the allow-lists refuse, in the forms of an HTML text. The parser decodes each reference. */
const REFUSED = ["javascript:x()", "JaVaScRiPt:x()", "&#106;avascript:x()", "data:text/html,x", "data:image/svg+xml,x", "vbscript:x", "file:///x", "ftp://e.example/x", "//e.example/x"];

/** URLs that a link allows and an image refuses, or that both allow. */
const OTHER = ["mailto:a@e.example", "https://e.example/p.png"];

describe("the md output of the html input under a Markdown reader", () => {
  test("a set of sample pages gives no link and no image outside the allow-lists", () => {
    const pages = [
      `<p>Read the note<a href="#fn1">1</a>.</p>${notes("javascript:x()")}`,
      '<p><a href="#fn1">1</a>: javascript:x()</p><p>click <a href="#fn1">1</a></p>',
      `<p><a href="#fn1">1</a><a href="#fn2">2</a></p>${notes("a", "javascript:x()")}`,
      '<p><a href="#fnx">1</a>: data:image/svg+xml,%3Csvg%3E</p><p>!<a href="#fnx">1</a></p>',
      '<p>!<a href="mailto:a@e.example">x</a></p>',
      '<p>!<a href="https://e.example/p.png">x</a></p>',
      `<p>!<a href="#fn1">1</a></p>${notes("mailto:a@e.example")}`,
      `<p><a href="#fn1">1</a></p>${notes('javascript:x() "t"')}`,
      `<p>a<a href="#fn1">1</a></p>${notes("data:text/html;base64,PHA+")}`,
      "<p>ftp://e.example/x and FTP://e.example/y</p>",
    ];
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a generated set of footnotes, links, ! and ], [, ( and : gives no link and no image outside the allow-lists", () => {
    const atoms = ['<a href="#fn1">1</a>', '<a href="#fn2">2</a>', '<a href="https://e.example/">t</a>', '<a href="mailto:a@e.example">m</a>', '<img alt="i" src="https://e.example/i.png">'];
    const before = ["", "!", "]", "x!", "[^1]"];
    const after = ["", ":", "!", "[x]", "[^2]", "![x]", "]", ...[...REFUSED, ...OTHER].flatMap((u) => [`: ${u}`, `(${u})`, `]: ${u}`, `[x]: ${u}`])];
    const blocks = [
      (t: string) => `<p>${t}</p>`, (t: string) => `<ul><li>${t}</li></ul>`, (t: string) => `<blockquote>${t}</blockquote>`,
      (t: string) => `<h2>${t}</h2>`, (t: string) => `<p>a<br>${t}</p>`, (t: string) => `<p><a href="https://e.example/">${t}</a></p>`,
      (t: string) => `<table><tr><th>x</th><th>${t}</th></tr></table>`,
    ];
    const definitions = [...REFUSED, ...OTHER, ...REFUSED.map((u) => `${u} "t"`), ...REFUSED.map((u) => `<br>${u}`), "<b>x</b>", '<a href="#fn2">2</a>: javascript:x()', '!<a href="#fn1">1</a>', "[y]: javascript:x()"];
    const pages: string[] = [];
    let n = 0;
    for (const atom of atoms) {
      for (const lead of before) {
        for (const tail of after) {
          for (const second of ["", atoms[n % atoms.length]!]) {
            const body = blocks[n % blocks.length]!(`${lead}${atom}${second}${tail}`);
            pages.push(`${body}${notes(definitions[n % definitions.length]!, definitions[(n + 7) % definitions.length]!)}`);
            n += 1;
          }
        }
      }
    }
    expect(pages.length).toBeGreaterThan(1000);
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("text that has the form of a definition or a reference gives no link", () => {
    const texts = [...REFUSED, ...OTHER].flatMap((u) => [`[x]: ${u}`, `[^1]: ${u}`, `[x]: ${u}\n\n[x]`, `<${u}>`, `[x](${u})`, `![x](${u})`]);
    const pages = texts.flatMap((t) => {
      const text = t.replace(/</g, "&lt;");
      return [`<p>${text}</p>`, `<ul><li>${text}</li></ul>`, `<p>[x]</p><p>${text}</p>`, `<table><tr><th>${text}</th></tr></table>`];
    });
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("the TeX of a formula gives no link, no image and no element", () => {
    const values = [
      "&lt;img src=x onerror=y&gt;",
      "&lt;a href=javascript:x()&gt;a&lt;/a&gt;",
      "[a](javascript:x())",
      "![a](javascript:x())",
      "&lt;javascript:x()&gt;",
      "ftp://e.example/x",
      "\\\\[2pt](javascript:x())",
      "a\n\n[x]: javascript:x()\n\n[x]",
      "a\n- [x]: javascript:x()\n[x]",
      "a\n\n&lt;div onclick=x&gt;b&lt;/div&gt;",
      "% &lt;img src=x&gt;\n![a](data:text/html,x)",
    ];
    const pages = values.flatMap((v) => [`<p>a ${tex(v)} b</p>`, tex(v, true), `<math display="block"><mi>${v}</mi></math>`]);
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("the text, the alt text and the TeX in a link give no link and no image outside the allow-lists", () => {
    const link = (inner: string): string => `<p><a href="https://e.example/">${inner}</a> <a href="#fn1">1</a></p>${notes("mailto:a@e.example")}`;
    const inner = [...REFUSED, ...OTHER].flatMap((u) => [
      `a [y](${u})`, `a ![y](${u})`, `a \\[y](${u})`, `a \\\\[y](${u})`, `[y]: ${u}`, `a <b>[y]</b>(${u})`,
      tex(`\\[y\\](${u})`), tex(`!\\[y\\](${u})`), `<img alt="[y" src="${u}">`, `<img alt="y]" src="${u}">`,
    ]);
    const images = ["data:image/png;base64,AA", "https://e.example/i.png"].flatMap((u) => [
      `<img alt="[y" src="${u}">`, `<img alt="^1]b" src="${u}">`, `<img alt="[^1]" src="${u}">`, `x <img alt="a\\[b\\" src="${u}">`,
    ]);
    const nested = '<table><tr><td><a href="https://e.example/b">t</a></td></tr></table>';
    const pages = [
      ...inner, ...images, "a ![^1]", "a !<span>[^1]</span>", tex("!\\[^1\\]"), tex("!\\\\[^1\\]"), tex("\\[y\\]\\[^1\\]"),
      ...inner.map((i) => `${nested}${i}`),
    ].map(link);
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a backtick in the TeX of a formula does not change a code span of the output", () => {
    const code = "<code>&lt;i&gt;x&lt;/i&gt;</code>";
    const pages = ["a`b", "a``b", "`", "\\`{a}", "a`b`c"].flatMap((v) => [
      `<p>${tex(v)} ${code}</p>`,
      `<p>${code} ${tex(v)} <code>c</code></p>`,
      `<ul><li>a ${code} ${tex(v, true)} <code>c</code></li></ul>`,
      `<table><tr><th>${tex(v)} ${code}</th><th>b</th></tr></table>`,
      `<p><a href="https://e.example/">${tex(v)}</a> ${code}</p>`,
    ]);
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("code with backticks, backslashes and pipes gives no element, no link and no image", () => {
    const payloads = ["*&lt;img src=x onerror=y&gt;", "_&lt;i&gt;x&lt;/i&gt;", "](javascript:x())", "**&lt;s&gt;"];
    const codes = payloads.flatMap((p) => [`a\`${p}`, `\`${p}`, `${p}\``, `a\\\`${p}`, `a\`\`${p}`, `a\\|${p}`]);
    const pages = codes.flatMap((c) => [
      `<p><em>x <code>${c}</code> y</em></p>`,
      `<p><strong>x <code>${c}</code></strong></p>`,
      `<p><em>x <code>a\\</code> y <code>${c}</code> z</em></p>`,
      `<p><em>x <code>a</code><code>${c}</code> z</em></p>`,
      `<p><em>x <code>a</code><span><code>${c}</code></span> z</em></p>`,
      `<p><a href="https://e.example/"><code>${c}</code></a></p>`,
      `<p>${tex("[")} <code>${c}</code></p>`,
      `<p><em>${tex("a&lt;1")} <code>b&gt;${c}</code> z</em></p>`,
      `<table><tr><th><em>x <code>${c}</code> <code>\`</code></em></th><th>b</th></tr></table>`,
    ]);
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a link that holds an image keeps its form, and a destination gives no element", () => {
    const srcs = ["a`b.png", "a[b.png", "a]b.png", "a b.png", "a*b.png", "a(b.png", "a)b.png", "a`b`c.png", "a\\`b.png"];
    const hrefs = ['x onmouseover=y ', 'x&lt;i&gt; ', "https://e.example/a*b", "https://e.example/a`b"];
    const pages = srcs.flatMap((s) => hrefs.flatMap((h) => [
      `<p><a href="${h}"><img alt="i" src="${s}"></a></p>`,
      `<p><em>x <a href="${h}"><img alt="i" src="${s}"> t</a> y*</em></p>`,
      `<table><tr><th><a href="${h}">t <img alt="i" src="${s}"></a></th><th>b</th></tr></table>`,
    ]));
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a URL with a Unicode space at an edge gives no link and no image outside the allow-lists", () => {
    const spaces = ["&#160;", "&#8232;", "&#12288;", "&#65279;", "&#8203;", "&#5760;"];
    const pages = spaces.flatMap((sp) => REFUSED.flatMap((u) => [
      `<p><a href="${sp}${u}">t</a> <a href="${u}${sp}">t</a> <img alt="i" src="${sp}${u}"></p>`,
      `<p><a href="https://e.example/"><img alt="i" src="${sp}${u}${sp}"></a></p>`,
      `<table><tr><th><a href="${sp}${u}">t</a></th></tr></table>`,
    ]));
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a control character in code or in a footnote gives no element and no link", () => {
    const img = "&lt;img src=x onerror=y&gt;";
    const pages = ["&#13;", "&#13;&#10;", "&#11;", "&#12;"].flatMap((c) => [
      `<p><code>a${c}- ${img}</code></p>`,
      `<p>x <code>a${c}&gt; b</code> <code>${img}</code></p>`,
      `<p>x <code>a${c}# b</code> <code>${img}</code></p>`,
      `<table><tr><th><code>a${c}b</code> <code>${img}</code></th></tr></table>`,
      `<ul><li><code>a${c}${c}b</code> <code>${img}</code></li></ul>`,
    ]);
    const notes2 = REFUSED.flatMap((u) => ["&#1;", "&#11;", "&#12;", "&#160;", "<code>&#1;</code>", "&#127;"].map((c) => `<p>a<a href="#fn1">1</a></p>${notes(`${u}${c}y`)}`));
    expect([...pages, ...notes2].flatMap(findings)).toEqual([]);
  });

  test("a URL in a text or in TeX before code gives no element, no link and no attribute", () => {
    const code = "<code>&lt;img src=x onerror=y&gt; ftp://e.example/x</code>";
    const urls = ["http://e.example/", "https://e.example/a", "www.e.example", "WWW.e.example/", "HTTP://e.example/", "ftp://e.example/"];
    const pages = urls.flatMap((u) => [
      `<p>${u}${code}</p>`, `<p>a ${u}\\${code}</p>`, `<p>${u}<i>x</i>${code}</p>`, `<p>${tex(u)}${code}</p>`,
      `<table><tr><th>${u}${code}</th></tr></table>`, `<p>a<a href="#fn${u}">1</a>${code}</p>`, `<p>${u}&lt;img src=x onerror=y&gt;</p>`,
    ]);
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a double quote in an alt text gives no attribute", () => {
    const pages = ['a" onerror="y', 'a\\" onerror=\\"y', "a&quot; onerror=&quot;y"].flatMap((alt) => [
      `<p><img alt='${alt}' src="x.png"></p>`, `<p><a href="https://e.example/"><img alt='${alt}' src="x.png"></a></p>`,
      `<table><tr><th><img alt='${alt}' src="x.png"></th></tr></table>`,
    ]);
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a carriage return in a code block gives no element", () => {
    const pages = ["&#13;", "&#13;&#10;"].flatMap((c) => [
      `<ul><li><pre><code>a${c}&lt;i&gt;x&lt;/i&gt;</code></pre></li></ul>`, `<blockquote><pre><code>a${c}&lt;i&gt;x&lt;/i&gt;</code></pre></blockquote>`,
      `<ol><li>a<pre><code>b${c}\`\`\`${c}&lt;img src=x onerror=y&gt;</code></pre></li></ol>`,
      `<ul><li><div data-scieng-source="a${c}&lt;i&gt;x&lt;/i&gt;"></div></li></ul>`,
    ]);
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a link that a reader does not read leaves no URL that a GFM reader makes a link of", () => {
    const after = ["<code>&lt;img src=x onerror=y&gt;</code>", "\\&lt;img src=x onerror=y&gt;", "<b>x</b>&lt;img src=x onerror=y&gt;"];
    const hrefs = ["https://e.example/", "http://e.example/a", "www.e.example", "HTTPS://e.example/"];
    const pages = hrefs.flatMap((h) => after.flatMap((a) => [
      `<p><a href="${h}">a ${tex("]")} b</a>${a}</p>`,
      `<p><em>x <a href="${h}"><img alt="i" src="i.png"><b>y</b></a>${a}</em></p>`,
      `<p>a<a href="#fn1">1</a></p>${notes(`<a href="${h}">[<br>x</a>${a}`)}`,
      `<p><a href="${h}"><img alt="i" src="${h}"></a>${a}</p>`,
    ]));
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a ~ before code gives no element and no attribute", () => {
    const code = "<code>~&lt;img src=x onerror=y&gt;~</code>";
    const pages = [
      `<p>${tex("a~b")} ${code}</p>`, `<p>${tex("a~~b")}${code}</p>`, `<h2>${tex("]~")}${code}</h2>`,
      `<p><a href="https://e.example/~a">a ${tex("]")}</a>${code}</p>`, `<p><a href="~a">a ${tex("[")}</a> ${code}</p>`,
    ];
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a bracket of TeX or of a link in a link gives no link into a code span", () => {
    const inner = (u: string): string[] => [`<code>a]b](${u})</code>`, `<code>a]](${u})</code>`, `<code>a]</code> <code>&lt;img src=x onerror=y&gt;</code> <code>](${u})</code>`];
    const pages = REFUSED.flatMap((u) => inner(u).flatMap((c) => [
      `<p>${tex("[0,1)")} <a href="https://e.example/">${c}</a></p>`,
      `<p>${tex("[")} ${tex("[")} ${c}</p>`,
      `<p>${tex("]0,1[")} ${tex("x[")} ${c} <a href="https://e.example/">t</a></p>`,
      `<a href="https://e.example/"><table><tr><td><a href="https://e.example/b">${c}</a></td></tr></table></a>`,
      `<p><a href="https://e.example/">${tex("\\[")} ${tex("\\[")} ${c}</a></p>`,
      `<p><a href="https://e.example/">${tex("a\\\\[")} ${tex("[")} ${c}</a></p>`,
    ]));
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a URL with a | in a table cell gives no link and no image outside the allow-lists", () => {
    const pages = REFUSED.flatMap((u) => [
      `<a href="https://e.example/|[y](${u})">t</a>`,
      `<a href="https://e.example/a|b|[y](${u})">t</a>`,
      `<a href="https://e.example/\\|[y](${u})">t</a>`,
      `<img alt="a" src="data:image/png;base64,AA|[y](${u})">`,
      `<img alt="a" src="https://e.example/i.png|![y](${u})">`,
    ]).map((cell) => `<table><tr><th>h</th><th>h</th><th>h</th></tr><tr><td>${cell}</td><td>b</td><td>c</td></tr></table>`);
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a | in the TeX of a formula in a table cell does not cut the cell", () => {
    const gfm = new Marked({ gfm: true });
    for (const value of ["a|b", "|x|", "\\|y", "\\\\|z", "a||b"]) {
      const markdown = convertHtml(`<table><tr><th>h</th><th>h</th></tr><tr><td>${tex(value)}</td><td>b</td></tr></table>`).markdown;
      const cells = [...(gfm.parse(markdown, { async: false }) as string).matchAll(/<td>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
      expect([value, markdown, cells.length, cells[1]]).toEqual([value, markdown, 2, "b"]);
    }
  });

  test("a URL or a reference that elements split gives no link, no image and no element", () => {
    // Each sequence that a reader reads as a link or as markup, cut at each place by each kind of element.
    const sequences = ["http://", "https://", "ftp://", "HTTP://", "www.", "WWW.", "javascript:", "&lt;", "&amp;#58;"];
    const cuts: Array<(a: string, b: string) => string> = [
      (a, b) => `${a}<!---->${b}`,
      (a, b) => `${a}<span></span>${b}`,
      (a, b) => `<span>${a}</span>${b}`,
      (a, b) => `${a}<span>${b}</span>`,
      (a, b) => `${a}<b></b>${b}`,
      (a, b) => `${a}<code></code>${b}`,
      (a, b) => `${a}<img alt="${b}" src="javascript:x">`,
      (a, b) => `<img alt="${a}" src="javascript:x">${b}`,
    ];
    const tails = ["e.example/&lt;img src=x onerror=y//&gt;", "e.example/<code>&lt;img src=x onerror=y//&gt;</code>", "e.example/\`&lt;b onclick=y&gt;`"];
    const blocks = [
      (t: string) => `<p>see ${t}</p>`,
      (t: string) => `<h2>${t}</h2>`,
      (t: string) => `<ul><li>a<br>${t}</li></ul>`,
      (t: string) => `<table><tr><th>h</th></tr><tr><td>${t}</td></tr></table>`,
      (t: string) => `<p>a<a href="#fn1">1</a></p>${notes(t)}`,
    ];
    const pages: string[] = [];
    let n = 0;
    for (const sequence of sequences) {
      for (let at = 1; at < sequence.length; at += 1) {
        const [a, b] = [sequence.slice(0, at), sequence.slice(at)];
        for (const cut of cuts) {
          const tail = tails[n % tails.length]!;
          pages.push(blocks[n % blocks.length]!(`${cut(a, b)}${tail}`));
          // A second cut in the second part.
          if (b.length > 1) pages.push(blocks[(n + 1) % blocks.length]!(`${a}<!---->${cut(b.slice(0, 1), b.slice(1))}${tail}`));
          n += 1;
        }
      }
    }
    expect(pages.length).toBeGreaterThan(500);
    expect(pages.flatMap(findings)).toEqual([]);
  });

  test("a footnote whose first word holds a character reference gives no link outside the allow-lists", () => {
    const words = [
      "javascript&amp;colon;x()", "javascript&amp;#58;x()", "javascript&amp;#58x()", "javascript&amp;#x3a;x()", "&amp;#106;avascript:x()",
      "y&amp;#58;x", "www&amp;#58;x", "javascript&amp;<!---->colon;x()", "java<span>script</span>&amp;colon;x()",
      "javascript&amp;Colon;x()", "javascript&amp;amp;colon;x()", "javascript&amp;NewLine;:x()",
    ];
    expect(words.flatMap((w) => findings(`<p>note<a href="#fn1">1</a></p>${notes(w)}`))).toEqual([]);
  });

  test("code that holds a footnote label after a backslash or a bracket gives no element in a page with footnotes", () => {
    const codes = ["\\[^1]", "a\\[^1]b", "\\\\[^1]", "x][^1]", "a][^1]b", "]\\[^1]", "\\[^1]\\[^2]"];
    const after = "<i><code>*&lt;img src=x onerror=y&gt;</code></i>";
    const before = ["[", "\\[", "a", `<a href="#fn2">2</a>`, "<code>[</code>"];
    const pages = codes.flatMap((c) => before.flatMap((b) => [
      `<p>${b}<code>${c}</code> ${after}</p>`,
      `<p><a href="https://e.example/">${b}<code>${c}</code></a>${after}</p>`,
      `<p><a href="https://e.example/"><i>${b}<code>${c}</code></i></a>${after}</p>`,
      `<h2>${b}<code>${c}</code>${after}</h2>`,
      `<table><tr><td>${b}<code>${c}</code> ${after}</td></tr></table>`,
    ]).map((page) => `${page}${notes("<code>&gt;</code>", "word")}`));
    expect(pages.flatMap(findings)).toEqual([]);
  });
});
