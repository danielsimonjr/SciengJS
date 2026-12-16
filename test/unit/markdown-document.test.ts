// The Markdown document builder (issue 201): the page, the diagram blocks, the error box, the option strict and the limits.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { capabilities, check, render, type SciengConfig } from "../../src/index.ts";
import { SVG_PAGE_POLICY } from "../../src/browser/page.ts";
import { RenderError } from "../../src/errors.ts";
import { diagramLanguage, drawBlock, type DrawBlock } from "../../src/markdown/blocks.ts";
import { buildDocument, MAX_DIAGRAM_BLOCKS, MAX_DOCUMENT_BYTES, readStrict } from "../../src/markdown/document.ts";
import { render as renderPdf } from "../../src/markdown/backend-pdf.ts";
import { MAX_DOCUMENT_WARNINGS } from "../../src/markdown/reader.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { renderIsolated } from "../support/test-registry.ts";

const decoder = new TextDecoder();
const CORPUS = join(import.meta.dir, "..", "corpus", "markdown");
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";
const SETTINGS = testSettings({});
const DOT = "```dot\ndigraph { a -> b }\n```\n";
const BAD_DOT = "```dot\ndigraph {\n```\n";
const FAKE_SVG = '<svg xmlns="http://www.w3.org/2000/svg"><g id="a"/></svg>';

/** A block renderer that draws nothing: each block gets the same small SVG. */
const fakeDraw: DrawBlock = async () => ({ svg: FAKE_SVG, warnings: [] });

async function html(source: string, options?: Record<string, unknown>, config?: Partial<SciengConfig>) {
  const out = await render({ type: "markdown", format: "html", source, options } as never, config);
  return { text: decoder.decode(out.bytes), mime: out.mime, backend: out.backend, warnings: out.warnings };
}

/** The part of a page between the main tags. */
function mainOf(page: string): string {
  return page.slice(page.indexOf("<main>\n") + 7, page.indexOf("\n</main>"));
}

describe("markdown to html through render()", () => {
  test("the corpus report gives the approved page", async () => {
    const out = await html(readFileSync(join(CORPUS, "report.md"), "utf8"));
    expect(out.warnings).toEqual([]);
    expect(out.mime).toBe("text/html; charset=utf-8");
    expect(out.backend).toBe("markdown/document");
    expect(out.text).toBe(readFileSync(join(CORPUS, "report.expected.html"), "utf8"));
  }, 60000);

  test("the page is one file with the policy of the engine pages, no script and no remote reference", async () => {
    const page = readFileSync(join(CORPUS, "report.expected.html"), "utf8");
    expect(page.startsWith(`<!DOCTYPE html>\n<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${SVG_PAGE_POLICY}">`)).toBe(true);
    expect(SVG_PAGE_POLICY).toBe("default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:");
    expect(page).toContain("<title>Report of the pump unit</title>");
    expect(page).not.toMatch(/<script|<link|<img|<iframe|<object|<embed|@import|\ssrc=|url\(\s*["']?(?!#)/i);
    expect(page.match(/<style>/g)?.length).toBe(1);
    expect(page.match(/<div class="diagram" /g)?.length).toBe(5);
    expect(page.match(/<svg /g)?.length).toBe(5);
    expect(page).not.toContain("<?xml");
    expect(page).not.toContain("<!DOCTYPE svg");
    expect(page).toContain("const raw = &quot;&lt;script&gt;alert(1)&lt;/script&gt;&quot;;");
  });

  test("no two elements of the page share an id, and each reference has its target", () => {
    const page = readFileSync(join(CORPUS, "report.expected.html"), "utf8");
    const ids = [...page.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(10);
    expect(new Set(ids).size).toBe(ids.length);
    const references = [...page.matchAll(/url\(#([^)]*)\)/g)].map((m) => m[1]);
    expect(references.length).toBeGreaterThan(0);
    for (const reference of references) expect(ids).toContain(reference);
  });

  test("capabilities lists the html pair as ready in the markdown stage, and the pdf pair in the browser stage", async () => {
    const caps = await capabilities();
    expect(caps.find((c) => c.type === "markdown" && c.format === "html")).toMatchObject({ stage: "markdown", ready: true });
    expect(caps.find((c) => c.type === "markdown" && c.format === "pdf")).toMatchObject({ stage: "browser" });
  });

  test("a document with no heading has the title document, and a title is escaped", async () => {
    expect((await html("text")).text).toContain("<title>document</title>");
    expect((await html("## A <b> & `c`")).text).toContain("<title>A &lt;b&gt; &amp; c</title>");
  });

  test("raw HTML in the source is text in the page", async () => {
    const page = (await html('<script>alert(1)</script>\n\n<img src="http://x.example/a.png" onerror="a()">')).text;
    expect(mainOf(page)).toBe("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>\n<p>&lt;img src=&quot;http://x.example/a.png&quot; onerror=&quot;a()&quot;&gt;</p>");
  });

  test("the language of a diagram block ignores the case, and any other language is a code block", async () => {
    const page = (await html("``` DOT\ndigraph { a }\n```\n\n```dotx\ndigraph { a }\n```\n\n```\ndigraph { a }\n```")).text;
    expect(page.match(/<svg /g)?.length).toBe(1);
    expect(page).toContain('<div class="diagram" data-scieng-type="dot" data-scieng-source="digraph { a }">');
    expect(page).toContain('<pre><code class="language-dotx">digraph { a }\n</code></pre>\n<pre><code>digraph { a }\n</code></pre>');
    expect(diagramLanguage("Mermaid")).toBe("mermaid");
    expect(diagramLanguage("tikz")).toBeUndefined();
    expect(diagramLanguage("wavedrom")).toBe("wavedrom");
    expect(diagramLanguage("")).toBeUndefined();
  });

  test("a wavedrom block is drawn by the wavedrom stage", async () => {
    const out = await html('```wavedrom\n{ "signal": [{ "name": "clk", "wave": "p..." }] }\n```\n\n```wavedrom\n{ "signal": 1 }\n```');
    expect(out.text.match(/<div class="diagram" data-scieng-type="wavedrom" [^>]*><svg /g)?.length).toBe(1);
    expect(out.text).toContain("wavedrom block, line 5: E_INPUT");
  });

  test("check gives I_NO_CHECK for a markdown source: the document has no check", async () => {
    const out = await check({ type: "markdown", source: BAD_DOT });
    expect(out.diagnostics.map((d) => [d.code, d.severity])).toEqual([["I_NO_CHECK", "info"]]);
  });

  test("two diagrams of one page get different id prefixes", async () => {
    const page = (await html(DOT + "\n" + DOT)).text;
    expect(page).toContain('id="sciengjs-1-node1"');
    expect(page).toContain('id="sciengjs-2-node1"');
    expect(page).not.toMatch(/\sid="node1"/);
  });

  test("a diagram block in a block quote is drawn", async () => {
    const page = (await html("> ```dot\n> digraph { a }\n> ```")).text;
    expect(mainOf(page)).toMatch(/^<blockquote>\n<div class="diagram" [^>]*><svg /);
  });

  test("the warning of a block names the line of the block and its language", async () => {
    const out = await html('text\n\n```dot\ndigraph { a [image="x.png"] }\n```');
    expect(out.warnings.length).toBe(1);
    expect(out.warnings[0]).toStartWith("line 3: the dot block: ");
  });

  test("a math block gives no warning for the TeX source that the sanitiser removes", async () => {
    const out = await html("```math\n\\frac{a}{b}\n```\n\n```dot\ndigraph { a [image=\"x.png\"] }\n```");
    expect(out.text).not.toContain("data-latex=\"\\frac");
    expect(out.warnings.length).toBe(1);
    expect(out.warnings[0]).toStartWith("line 5: the dot block: ");
  });

  test("the HTML to Markdown converter gives each fenced block again", async () => {
    const source = "# T\n\n```dot\ndigraph { a -> b }\n```\n\n```math\nx^2\n```\n\n" + BAD_DOT;
    const page = (await html(source)).text;
    const back = await render({ type: "html", format: "md", source: page });
    expect(decoder.decode(back.bytes)).toBe(source);
  });

  test("an option that the pair does not take, and a strict that is no boolean, reject with E_INPUT", async () => {
    expect((await rejectionOf(html("a", { lenient: true }))).code).toBe("E_INPUT");
    expect((await rejectionOf(html("a", { strict: 1 }))).message).toBe("option strict must be true or false");
    expect(() => readStrict({ scale: 1 }, "html")).toThrow("markdown to html takes no option scale");
    expect(() => readStrict({ strict: "yes" }, "pdf")).toThrow("option strict must be true or false");
    expect(readStrict({ strict: true }, "html")).toBe(true);
    expect(readStrict({ strict: false }, "html")).toBe(false);
    expect(readStrict({}, "html")).toBe(false);
  });

  test("a source over maxSourceBytes rejects with E_LIMIT, and bytes reject with E_INPUT", async () => {
    expect((await rejectionOf(html("# a long text", undefined, { maxSourceBytes: 5 }))).code).toBe("E_LIMIT");
    const err = await rejectionOf(render({ type: "markdown", format: "html", source: new Uint8Array([35, 32, 97]) } as never));
    expect(err).toMatchObject({ code: "E_INPUT", message: "markdown takes text, not bytes" });
  });
});

describe("a diagram block that fails", () => {
  test("becomes an error box and a warning, and the other blocks are drawn", async () => {
    const out = await html("# T\n\n" + BAD_DOT + "\n" + DOT);
    expect(out.text).toMatch(/<div class="diagram-error" role="alert" data-scieng-type="dot" data-scieng-source="digraph \{"><p><strong>dot block, line 3: E_INPUT<\/strong><\/p>\n<pre>[^<]+<\/pre><\/div>/);
    expect(out.text.match(/<svg /g)?.length).toBe(1);
    expect(out.warnings.length).toBe(1);
    expect(out.warnings[0]).toStartWith("line 3: the dot block failed: E_INPUT: ");
  });

  test("the message of the error box is escaped", async () => {
    const draw: DrawBlock = async () => {
      throw new RenderError("E_INPUT", 'bad <b> & "q"');
    };
    const page = await buildDocument(DOT, false, SETTINGS, draw);
    expect(page.html).toContain("<pre>bad &lt;b&gt; &amp; &quot;q&quot;</pre>");
    expect(page.warnings).toEqual(['line 1: the dot block failed: E_INPUT: bad <b> & "q"']);
  });

  test("with strict, the render rejects with the code of the block and the line of its fence", async () => {
    const err = await rejectionOf(html("# T\n\n" + DOT + "\ntext\n\n" + BAD_DOT, { strict: true }));
    expect(err.code).toBe("E_INPUT");
    expect(err.line).toBe(9);
    expect(err.message).toStartWith("line 9: the dot block failed: ");
    expect((await html("# T\n\n" + DOT, { strict: true })).warnings).toEqual([]);
  });

  test("a Mermaid type of the browser stage fails with E_UNSUPPORTED", async () => {
    const source = "```mermaid\nflowchart LR\n  a --> b\n```";
    const out = await html(source);
    expect(out.text).toContain("mermaid block, line 1: E_UNSUPPORTED");
    expect(out.warnings).toEqual(["line 1: the mermaid block failed: E_UNSUPPORTED: a mermaid block of a document takes the class, state and sequence diagrams only"]);
    expect(await rejectionOf(html(source, { strict: true }))).toMatchObject({ code: "E_UNSUPPORTED", line: 1 });
    expect(await rejectionOf(drawBlock("mermaid", "flowchart LR\n a --> b", testSettings({ browser: NO_BROWSER })))).toMatchObject({ code: "E_UNSUPPORTED" });
  });

  test("a block over a limit of its stage fails with E_LIMIT in a box", async () => {
    const out = await html("```math\n" + "x".repeat(50) + "\n```", undefined, { maxMathChars: 10 });
    expect(out.text).toContain("math block, line 1: E_LIMIT");
  });

  test("an error that is not of the source rejects the render, with and without strict", async () => {
    for (const thrown of [new RenderError("E_INTERNAL", "defect"), new RenderError("E_STAGE_MISSING", "no stage"), new RenderError("E_CONFIG", "c"), new RenderError("E_INTEGRITY", "i"), new RenderError("E_TIMEOUT", "t"), new Error("plain")]) {
      const draw: DrawBlock = async () => {
        throw thrown;
      };
      for (const strict of [false, true]) {
        const err = await buildDocument(DOT, strict, SETTINGS, draw).then(() => undefined, (e: unknown) => e);
        expect(err).toBe(thrown);
      }
    }
  });

  test("a full call stack in a block is an E_LIMIT failure of that block", async () => {
    const draw: DrawBlock = async () => {
      throw new RangeError("Maximum call stack size exceeded");
    };
    const page = await buildDocument(DOT, false, SETTINGS, draw);
    expect(page.html).toContain("dot block, line 1: E_LIMIT");
    expect(await rejectionOf(buildDocument(DOT, true, SETTINGS, draw))).toMatchObject({ code: "E_LIMIT", line: 1 });
  });
});

describe("the limits of a document", () => {
  test(`${MAX_DIAGRAM_BLOCKS} diagram blocks build, and one more block rejects with E_LIMIT before a block is drawn`, async () => {
    expect(MAX_DIAGRAM_BLOCKS).toBe(64);
    let calls = 0;
    const draw: DrawBlock = async (language, source, settings) => {
      calls++;
      return fakeDraw(language, source, settings);
    };
    const page = await buildDocument("x\n" + DOT.repeat(MAX_DIAGRAM_BLOCKS) + "```js\nx\n```", false, SETTINGS, draw);
    expect(calls).toBe(MAX_DIAGRAM_BLOCKS);
    expect(page.html).toContain('id="sciengjs-64-a"');
    calls = 0;
    const err = await rejectionOf(buildDocument("x\n" + DOT.repeat(MAX_DIAGRAM_BLOCKS + 1), false, SETTINGS, draw));
    expect(err).toMatchObject({ code: "E_LIMIT", line: 2 + 3 * MAX_DIAGRAM_BLOCKS });
    expect(err.message).toBe(`line ${2 + 3 * MAX_DIAGRAM_BLOCKS}: the document holds 65 diagram blocks; the limit is 64 (MAX_DIAGRAM_BLOCKS)`);
    expect(calls).toBe(0);
  });

  test("the diagrams of a page over the size limit reject with E_LIMIT after the block that passes it", async () => {
    expect(MAX_DOCUMENT_BYTES).toBe(32 * 1024 * 1024);
    let calls = 0;
    const big = '<svg xmlns="http://www.w3.org/2000/svg"><title>' + "x".repeat(12 * 1024 * 1024) + "</title></svg>";
    const draw: DrawBlock = async () => {
      calls++;
      return { svg: big, warnings: [] };
    };
    const err = await rejectionOf(buildDocument(DOT.repeat(4), false, SETTINGS, draw));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("the limit is 33554432 (MAX_DOCUMENT_BYTES)");
    expect(calls).toBe(3);
    calls = 0;
    expect((await buildDocument(DOT.repeat(2), false, SETTINGS, draw)).html.length).toBeGreaterThan(24 * 1024 * 1024);
  }, 60000);

  test("a text page over the size limit rejects with E_LIMIT", async () => {
    const err = await rejectionOf(buildDocument("<".repeat(9 * 1024 * 1024), false, SETTINGS, fakeDraw));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`the page is more than ${9 * 1024 * 1024 * 4 + pageOverhead()} bytes; the limit is 33554432 (MAX_DOCUMENT_BYTES)`);
  }, 60000);

  test("the size counts bytes, not characters", async () => {
    let calls = 0;
    const draw: DrawBlock = async () => {
      calls++;
      return { svg: "<svg>" + "é".repeat(9 * 1024 * 1024) + "</svg>", warnings: [] };
    };
    expect((await rejectionOf(buildDocument(DOT.repeat(3), false, SETTINGS, draw))).code).toBe("E_LIMIT");
    expect(calls).toBe(2);
  }, 60000);

  test(`a document gives ${MAX_DOCUMENT_WARNINGS} warnings and one line with the number of the others`, async () => {
    expect(MAX_DOCUMENT_WARNINGS).toBe(100);
    const draw: DrawBlock = async () => ({ svg: FAKE_SVG, warnings: ["w1", "w2"] });
    const exact = await buildDocument("![a](b)\n\n".repeat(98) + DOT, false, SETTINGS, draw);
    expect(exact.warnings.length).toBe(100);
    expect(exact.warnings[99]).toBe("line 197: the dot block: w2");
    const one = await buildDocument("![a](b)\n\n".repeat(99) + DOT, false, SETTINGS, draw);
    expect(one.warnings.length).toBe(101);
    expect(one.warnings[100]).toBe("1 more warning is not shown");
    const many = await buildDocument("![a](b)\n\n".repeat(150) + BAD_DOT, false, SETTINGS, drawBlock);
    expect(many.warnings.length).toBe(101);
    expect(many.warnings[99]).toBe("line 199: an image is not loaded; the page shows its alt text");
    expect(many.warnings[100]).toBe("51 more warnings are not shown");
  });
});

/** The bytes of a page around its body, for a body of one paragraph. */
function pageOverhead(): number {
  const page = readFileSync(join(CORPUS, "report.expected.html"), "utf8");
  const head = page.slice(0, page.indexOf("<title>")) + "<title>document</title>" + page.slice(page.indexOf("<style>"), page.indexOf("<main>\n") + 7);
  return Buffer.byteLength(head + "<p></p>" + "\n</main>\n</body></html>\n");
}

describe("the markdown to pdf pair", () => {
  test("both pairs are built in, and their module files exist", () => {
    expect(DEFAULT_REGISTRY["markdown:html"]?.backend).toBe("markdown/document");
    expect(DEFAULT_REGISTRY["markdown:pdf"]?.backend).toBe("markdown/document+browser/chromium");
    for (const key of ["markdown:html", "markdown:pdf"]) expect(existsSync(new URL(DEFAULT_REGISTRY[key]!.moduleUrl))).toBe(true);
  });

  test("without a browser, the pair rejects with E_STAGE_MISSING", async () => {
    const err = await rejectionOf(renderIsolated({ type: "markdown", format: "pdf", source: "# a" }));
    expect(err.code).toBe("E_STAGE_MISSING");
  });

  test("the options are checked before the document, and the document before the browser starts", async () => {
    const job = (source: string, options: Record<string, unknown>) => ({ type: "markdown" as const, format: "pdf" as const, source, options, settings: testSettings({ browser: NO_BROWSER }) });
    expect((await rejectionOf(renderPdf(job("# a", { scale: 2 })))).message).toBe("markdown to pdf takes no option scale");
    expect((await rejectionOf(renderPdf(job(BAD_DOT, { strict: true })))).code).toBe("E_INPUT");
    const missing = await rejectionOf(renderPdf(job("# a", {})));
    expect(missing.code).toBe("E_STAGE_MISSING");
    expect(missing.message).toContain(NO_BROWSER);
  });
});
