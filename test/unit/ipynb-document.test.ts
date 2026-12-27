// The notebook stage (issue 230): the plan of the outputs, the page, the Markdown output, the options and the limits.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { capabilities, check, render } from "../../src/index.ts";
import { SVG_PAGE_POLICY } from "../../src/browser/page.ts";
import { RenderError } from "../../src/errors.ts";
import { render as renderMd } from "../../src/ipynb/backend-md.ts";
import { render as renderPdf } from "../../src/ipynb/backend-pdf.ts";
import { buildNotebook } from "../../src/ipynb/document.ts";
import { MAX_IMAGE_BYTES, MAX_IMAGE_SIDE } from "../../src/ipynb/image.ts";
import { fenced, notebookMarkdown } from "../../src/ipynb/markdown.ts";
import { formulaOf, MAX_NOTEBOOK_IMAGE_BYTES, MAX_NOTEBOOK_IMAGES, planNotebook, readNotebookOptions, warningList, type NotebookOptions, type Part } from "../../src/ipynb/plan.ts";
import { readNotebook } from "../../src/ipynb/reader.ts";
import type { DrawBlock } from "../../src/markdown/blocks.ts";
import { MAX_DIAGRAM_BLOCKS, MAX_DOCUMENT_BYTES } from "../../src/markdown/document.ts";
import { MAX_DOCUMENT_WARNINGS } from "../../src/markdown/reader.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { BAD_NOTEBOOKS, NOTEBOOKS } from "../support/notebook-corpus.ts";
import { jpegHeader, pngHeader, tinyPng } from "../support/notebook-images.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { renderIsolated } from "../support/test-registry.ts";

const decoder = new TextDecoder();
const CORPUS = join(import.meta.dir, "..", "corpus", "ipynb");
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";
const SETTINGS = testSettings({});
const ESC = "\u001b";
const FAKE_SVG = '<svg xmlns="http://www.w3.org/2000/svg"><g id="a"/></svg>';
const SHOW: NotebookOptions = { strict: false, outputs: true, code: true };
const STRICT: NotebookOptions = { ...SHOW, strict: true };

const b64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64");
const PNG = b64(tinyPng());
const JPEG = b64(jpegHeader(30, 20));

/** A block renderer that draws nothing: each block gets the same small SVG. */
const fakeDraw: DrawBlock = async () => ({ svg: FAKE_SVG, warnings: [] });

const book = (cells: unknown[], language = "python"): string => JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: { kernelspec: { language } }, cells });
const md = (source: string): unknown => ({ cell_type: "markdown", source });
const code = (outputs: unknown[], source = "x = 1", count: number | null = null): unknown => ({ cell_type: "code", source, outputs, execution_count: count });
const result = (data: Record<string, unknown>, count?: number): unknown => (count === undefined ? { output_type: "display_data", data } : { output_type: "execute_result", data, execution_count: count });
const stream = (text: string, name = "stdout"): unknown => ({ output_type: "stream", name, text });

/** The plan of a notebook with one code cell that has these outputs. */
function plan(outputs: unknown[], options: NotebookOptions = SHOW, images = true): { parts: Part[]; warnings: string[] } {
  const out = planNotebook(readNotebook(book([code(outputs, "")])), options, images);
  return { parts: out.parts, warnings: out.warnings.done() };
}

async function page(cells: unknown[], options: NotebookOptions = SHOW, draw: DrawBlock = fakeDraw): Promise<{ main: string; html: string; warnings: string[] }> {
  const out = await buildNotebook(book(cells), options, SETTINGS, draw);
  return { main: out.html.slice(out.html.indexOf("<main>\n") + 7, out.html.indexOf("\n</main>")), html: out.html, warnings: out.warnings };
}

async function html(source: string, options?: Record<string, unknown>) {
  const out = await render({ type: "ipynb", format: "html", source, options } as never);
  return { text: decoder.decode(out.bytes), mime: out.mime, backend: out.backend, warnings: out.warnings };
}

describe("the corpus of notebooks", () => {
  test("each corpus file is the text that the corpus script writes", () => {
    for (const [name, text] of Object.entries(NOTEBOOKS)) expect(readFileSync(join(CORPUS, name), "utf8")).toBe(text);
    for (const [name, bad] of Object.entries(BAD_NOTEBOOKS)) expect(readFileSync(join(CORPUS, "bad", name), "utf8")).toBe(bad.source);
    expect(readdirSync(CORPUS).filter((file) => file.endsWith(".ipynb")).sort()).toEqual(Object.keys(NOTEBOOKS).sort());
    expect(readdirSync(join(CORPUS, "bad")).sort()).toEqual(Object.keys(BAD_NOTEBOOKS).sort());
  });

  for (const name of Object.keys(NOTEBOOKS)) {
    const stem = name.slice(0, -".ipynb".length);
    test(`${name} gives the approved page and the approved Markdown text`, async () => {
      const source = readFileSync(join(CORPUS, name), "utf8");
      const out = await html(source);
      expect(out.text).toBe(readFileSync(join(CORPUS, `${stem}.expected.html`), "utf8"));
      expect(out.mime).toBe("text/html; charset=utf-8");
      expect(out.backend).toBe("markdown/notebook");
      const text = await render({ type: "ipynb", format: "md", source });
      expect(decoder.decode(text.bytes)).toBe(readFileSync(join(CORPUS, `${stem}.expected.md`), "utf8"));
      expect(text.mime).toBe("text/markdown; charset=utf-8");
      expect(text.warnings).toEqual(out.warnings);
    }, 60000);
  }

  test("the analysis notebook gives one warning for each MIME type that is not used", async () => {
    const out = await html(NOTEBOOKS["analysis.ipynb"] as string);
    expect(out.warnings).toEqual([
      "1 output is not shown; the engine does not use the type application/vnd.jupyter.widget-view+json",
      "1 output is not shown; the engine does not use the type text/html",
      "1 output is not shown; the engine does not use the type application/javascript",
    ]);
  }, 60000);

  test("the page of the analysis notebook holds no script, no HTML of the notebook and no remote reference", async () => {
    const out = await html(NOTEBOOKS["analysis.ipynb"] as string);
    expect(out.text).toContain(`<meta http-equiv="Content-Security-Policy" content="${SVG_PAGE_POLICY}">`);
    expect(SVG_PAGE_POLICY).toContain("img-src data:");
    expect(/<script/i.test(out.text)).toBe(false);
    expect(out.text).not.toContain("alert(1)");
    expect(out.text).not.toContain("<b>");
    expect(out.text).toContain("&lt;b&gt;raw text&lt;/b&gt; stays text");
    expect(out.text).not.toContain(ESC);
    const images = [...out.text.matchAll(/<img [^>]*>/g)].map((m) => m[0]);
    expect(images).toEqual([`<img alt="image output" width="4" height="3" src="data:image/png;base64,${b64(tinyPng(4, 3, [0, 102, 204]))}">`]);
    expect([...out.text.matchAll(/(?:src|href)="(?!data:image\/png;base64,|#)[^"]*"/g)].map((m) => m[0])).toEqual([]);
    expect(out.text.match(/<svg /g)?.length).toBe(3);
    expect(out.text).toContain('id="sciengjs-o');
  }, 60000);

  for (const [name, bad] of Object.entries(BAD_NOTEBOOKS)) {
    test(`bad/${name} rejects each pair, and the check gives the same fault`, async () => {
      const source = readFileSync(join(CORPUS, "bad", name), "utf8");
      for (const format of ["html", "md"] as const) {
        const err = await rejectionOf(render({ type: "ipynb", format, source }));
        expect(err.code).toBe(bad.code as RenderError["code"]);
        expect(err.message).toStartWith(bad.message);
      }
      const out = await check({ type: "ipynb", source });
      expect(out.diagnostics).toHaveLength(1);
      expect(out.diagnostics[0]).toMatchObject({ code: bad.code, severity: "error" });
      expect(out.diagnostics[0]?.message).toStartWith(bad.message);
    });
  }
});

describe("check of a notebook", () => {
  test("a good notebook gives no diagnostic, and a warning of the reader is a W_STAGE diagnostic", async () => {
    expect((await check({ type: "ipynb", source: NOTEBOOKS["analysis.ipynb"] as string })).diagnostics).toEqual([]);
    const out = await check({ type: "ipynb", source: book([], "a b") });
    expect(out.diagnostics.map((d) => [d.code, d.severity, d.message])).toEqual([["W_STAGE", "warning", "the language of the notebook is not a plain name; the code blocks get no language"]]);
  });

  test("the check reads no image: a bad image is a fault of the render only", async () => {
    const source = book([code([result({ "image/png": "****" })])]);
    expect((await check({ type: "ipynb", source })).diagnostics).toEqual([]);
    expect((await rejectionOf(render({ type: "ipynb", format: "html", source, options: { strict: true } }))).code).toBe("E_INPUT");
  });
});

describe("planNotebook: cells", () => {
  const cells = [md("# T"), code([stream("out\n")], "a = 1", 3), { cell_type: "raw", source: "raw" }, md("  \n"), { cell_type: "raw", source: "" }, code([], " \n")];
  const parts = (options: NotebookOptions) => planNotebook(readNotebook(book(cells)), options, true).parts;

  test("each cell with a source gives a part with the number of its cell", () => {
    expect(parts(SHOW)).toEqual([
      { kind: "markdown", cell: 1, source: "# T" },
      { kind: "code", cell: 2, source: "a = 1", count: 3 },
      { kind: "text", cell: 2, role: "stdout", text: "out\n", count: null },
      { kind: "raw", cell: 3, source: "raw" },
    ]);
  });

  test("outputs false hides each output, and code false hides each code cell", () => {
    expect(parts({ ...SHOW, outputs: false }).map((part) => part.kind)).toEqual(["markdown", "code", "raw"]);
    expect(parts({ ...SHOW, code: false }).map((part) => part.kind)).toEqual(["markdown", "text", "raw"]);
    expect(parts({ ...SHOW, code: false, outputs: false }).map((part) => part.kind)).toEqual(["markdown", "raw"]);
  });

  test("outputs false runs no check of an output", () => {
    const source = book([code([result({ "image/png": "****" })])]);
    const out = planNotebook(readNotebook(source), { ...STRICT, outputs: false }, true);
    expect(out.parts.map((part) => part.kind)).toEqual(["code"]);
    expect(out.warnings.done()).toEqual([]);
  });

  test("the warnings of the reader come first", () => {
    const out = planNotebook(readNotebook(book([], "a b")), SHOW, true);
    expect(out.warnings.done()).toEqual(["the language of the notebook is not a plain name; the code blocks get no language"]);
  });
});

describe("planNotebook: text outputs", () => {
  test("a stream and an error lose their ANSI sequences", () => {
    const out = plan([
      stream(`${ESC}[32mok${ESC}[0m\n`),
      stream("bad\r\n", "stderr"),
      { output_type: "error", ename: "E", evalue: "v", traceback: [`${ESC}[31mE${ESC}[0m`, "at x"] },
      { output_type: "error", ename: "Name", evalue: `${ESC}[1mvalue${ESC}[0m` },
      { output_type: "error" },
      { output_type: "error", ename: "E", evalue: "v", traceback: ["one line"] },
    ]);
    expect(out.parts).toEqual([
      { kind: "text", cell: 1, role: "stdout", text: "ok\n", count: null },
      { kind: "text", cell: 1, role: "stderr", text: "bad\n", count: null },
      { kind: "text", cell: 1, role: "error", text: "E\nat x", count: null },
      { kind: "text", cell: 1, role: "error", text: "Name: value", count: null },
      { kind: "text", cell: 1, role: "error", text: "error", count: null },
      { kind: "text", cell: 1, role: "error", text: "one line", count: null },
    ]);
    expect(out.warnings).toEqual([]);
  });

  test("a stream with no text after the removal gives no part", () => {
    expect(plan([stream(""), stream(`${ESC}[0m`)]).parts).toEqual([]);
  });

  test("an error with a name only or a value only shows both places", () => {
    expect(plan([{ output_type: "error", ename: "Name" }]).parts[0]).toMatchObject({ text: "Name: " });
    expect(plan([{ output_type: "error", evalue: "value" }]).parts[0]).toMatchObject({ text: ": value" });
  });

  test("an output of another type becomes a note and one warning for its kind", () => {
    const out = plan([{ output_type: "pyout" }, { output_type: "pyout" }, { output_type: "other" }]);
    expect(out.parts).toEqual(new Array(3).fill({ kind: "note", cell: 1, text: "output not shown", reasons: [] }));
    expect(out.warnings).toEqual(["2 outputs are not shown; the engine does not use the output_type pyout", "1 output is not shown; the engine does not use the output_type other"]);
  });
});

describe("planNotebook: the form of a result", () => {
  const all = { "text/plain": "plain", "text/latex": "$x$", "image/svg+xml": FAKE_SVG, "image/jpeg": JPEG, "image/png": PNG, "text/html": "<b>h</b>" };
  const without = (...keys: string[]): Record<string, unknown> => Object.fromEntries(Object.entries(all).filter(([key]) => !keys.includes(key)));

  test("the order is png, jpeg, svg, one formula, plain text", () => {
    expect(plan([result(all, 4)]).parts).toEqual([{ kind: "image", cell: 1, image: { mime: "image/png", base64: PNG, bytes: tinyPng().length, width: 1, height: 1 }, count: 4 }]);
    expect(plan([result(without("image/png"))]).parts).toMatchObject([{ kind: "image", image: { mime: "image/jpeg", width: 30, height: 20 }, count: null }]);
    expect(plan([result(without("image/png", "image/jpeg"), 2)]).parts).toEqual([{ kind: "svg", cell: 1, svg: FAKE_SVG, count: 2 }]);
    expect(plan([result(without("image/png", "image/jpeg", "image/svg+xml"), 2)]).parts).toEqual([{ kind: "formula", cell: 1, tex: "x", fallback: "plain", count: 2 }]);
    expect(plan([result({ "text/plain": `${ESC}[1mplain${ESC}[0m`, "text/html": "<b>h</b>" }, 2)]).parts).toEqual([{ kind: "text", cell: 1, role: "result", text: "plain", count: 2 }]);
    expect(plan([result(all)]).warnings).toEqual([]);
  });

  test("a formula with no plain text has its LaTeX text as the fallback", () => {
    expect(plan([result({ "text/latex": `$$a${ESC}[0m$$` })]).parts).toEqual([{ kind: "formula", cell: 1, tex: `a${ESC}[0m`, fallback: "$$a$$", count: null }]);
  });

  test("a LaTeX value that is not one formula is shown as plain text, or as its own text", () => {
    expect(plan([result({ "text/latex": "$a$ and $b$", "text/plain": "p" })]).parts).toEqual([{ kind: "text", cell: 1, role: "result", text: "p", count: null }]);
    expect(plan([result({ "text/latex": `\\begin{tabular}${ESC}[0m` })]).parts).toEqual([{ kind: "text", cell: 1, role: "result", text: "\\begin{tabular}", count: null }]);
  });

  test("formulaOf takes one formula between its marks", () => {
    expect(formulaOf("$$ a + b $$")).toBe("a + b");
    expect(formulaOf("\n$$a$$\n")).toBe("a");
    expect(formulaOf("\\[ a \\]")).toBe("a");
    expect(formulaOf("$\\displaystyle x^2$")).toBe("\\displaystyle x^2");
    expect(formulaOf("$a$")).toBe("a");
    for (const text of ["a", "", "$", "$$", "$$$", "$$$$", "$ $", "\\[\\]", "\\[ \\]", "$a$ $b$", "$$a$$ $$b$$", "$$a$b$$", "\\[a$b\\]", "$a", "a$", "$ab", "ab$", "$$a", "a$$", "\\[a", "a\\]", "\\[a$$", "$$a\\]", "\\(a\\)", "x $a$", "\\[", "\\]"]) {
      expect(formulaOf(text)).toBeUndefined();
    }
  });

  test("a result with other forms only becomes a note, with one warning for each MIME type", () => {
    const out = plan([result({ "text/html": "<b>h</b>", "application/javascript": "x" }), result({ "text/html": "<i>i</i>" }), result({})]);
    expect(out.parts).toEqual(new Array(2).fill({ kind: "note", cell: 1, text: "output not shown", reasons: [] }));
    expect(out.warnings).toEqual(["2 outputs are not shown; the engine does not use the type text/html", "1 output is not shown; the engine does not use the type application/javascript"]);
  });

  test("an unused form beside a form that is shown gives no warning", () => {
    expect(plan([result({ "text/html": "<b>h</b>", "text/plain": "p" })]).warnings).toEqual([]);
  });
});

describe("planNotebook: an image that fails", () => {
  test("a bad PNG gives a warning, and the next form is shown", () => {
    const out = plan([result({ "image/png": "****", "image/jpeg": JPEG, "text/plain": "p" })]);
    expect(out.parts).toMatchObject([{ kind: "image", image: { mime: "image/jpeg" } }]);
    expect(out.warnings).toEqual(["cell 1, output 1: the image/png output is not shown: the character U+002A at offset 0 is not base64"]);
  });

  test("each image form that fails gives a warning, then the plain text is shown", () => {
    const out = plan([stream("s"), result({ "image/png": b64(jpegHeader(2, 2)), "image/jpeg": PNG, "image/svg+xml": "<svg>", "text/plain": "p" }, 9)]);
    expect(out.parts[1]).toEqual({ kind: "text", cell: 1, role: "result", text: "p", count: 9 });
    expect(out.warnings).toEqual([
      "cell 1, output 2: the image/png output is not shown: the bytes do not start with the PNG signature",
      "cell 1, output 2: the image/jpeg output is not shown: the bytes do not start with the JPEG signature",
      "cell 1, output 2: the image/svg+xml output is not shown: the SVG output is not well-formed XML at offset 5: the element svg has no end tag; the source holds text that the stage cannot write safely",
    ]);
  });

  test("with no other form, the page gets a note with each reason", () => {
    const out = plan([result({ "image/png": b64(pngHeader(MAX_IMAGE_SIDE + 1, 1)), "image/jpeg": "AAAA", "text/html": "<b>h</b>" })]);
    expect(out.parts).toEqual([
      {
        kind: "note",
        cell: 1,
        text: "image output not shown",
        reasons: [`image/png: the image has a size of ${MAX_IMAGE_SIDE + 1} by 1 pixels; the limit of a side is ${MAX_IMAGE_SIDE} (MAX_IMAGE_SIDE)`, "image/jpeg: the bytes do not start with the JPEG signature"],
      },
    ]);
    expect(out.warnings).toHaveLength(2);
  });

  test("with strict, the first form that fails rejects with its code and the place", () => {
    const input = rejection(() => plan([result({ "image/png": "****", "text/plain": "p" })], STRICT));
    expect(input.code).toBe("E_INPUT");
    expect(input.message).toBe("cell 1, output 1: the image/png output failed its checks: the character U+002A at offset 0 is not base64");
    const limit = rejection(() => plan([result({ "image/jpeg": b64(jpegHeader(MAX_IMAGE_SIDE + 1, 1)) })], STRICT));
    expect(limit.code).toBe("E_LIMIT");
    expect(rejection(() => plan([result({ "image/svg+xml": "<html/>" })], STRICT)).message).toStartWith("cell 1, output 1: the image/svg+xml output failed its checks: ");
  });

  test("a hostile SVG is sanitised, and each removal is a warning", () => {
    const out = plan([result({ "image/svg+xml": '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="1" height="1" onclick="x()"/></svg>' })]);
    expect(out.parts).toEqual([{ kind: "svg", cell: 1, svg: '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>', count: null }]);
    expect(out.warnings).toEqual(["cell 1, output 1: the image/svg+xml output: an element script was removed", "cell 1, output 1: the image/svg+xml output: an attribute onclick of rect was removed"]);
  });

  test("an SVG over the byte limit of an image fails, and an SVG at the limit passes", () => {
    const open = '<svg xmlns="http://www.w3.org/2000/svg"><desc>';
    const close = "</desc></svg>";
    const room = MAX_IMAGE_BYTES - open.length - close.length;
    const atLimit = `${open}${"é".repeat(Math.floor(room / 2))}${room % 2 === 1 ? "x" : ""}${close}`;
    expect(Buffer.byteLength(atLimit)).toBe(MAX_IMAGE_BYTES);
    expect(plan([result({ "image/svg+xml": atLimit })]).parts).toMatchObject([{ kind: "svg" }]);
    const over = plan([result({ "image/svg+xml": `${atLimit} ` })]);
    expect(over.parts).toMatchObject([{ kind: "note" }]);
    expect(over.warnings).toEqual([`cell 1, output 1: the image/svg+xml output is not shown: the image has ${MAX_IMAGE_BYTES + 1} bytes; the limit is ${MAX_IMAGE_BYTES} (MAX_IMAGE_BYTES)`]);
  });

  test("an error that is not a fault of the source passes through", () => {
    const broken = readNotebook(book([code([result({ "image/png": PNG })])]));
    const data = (broken.cells[0] as { outputs: { data: Record<string, unknown> }[] }).outputs[0]?.data as Record<string, unknown>;
    data["image/png"] = { length: 4 };
    expect(() => planNotebook(broken, SHOW, true)).toThrow(TypeError);
  });
});

describe("planNotebook: the image limits of the notebook", () => {
  test("the images after MAX_NOTEBOOK_IMAGES are not shown", () => {
    const outputs = new Array(MAX_NOTEBOOK_IMAGES + 2).fill(result({ "image/png": PNG, "text/plain": "p" }));
    const cells = [code(outputs.slice(0, 200)), code(outputs.slice(200))];
    const out = planNotebook(readNotebook(book(cells)), SHOW, true);
    expect(out.parts.filter((part) => part.kind === "image")).toHaveLength(MAX_NOTEBOOK_IMAGES);
    expect(out.parts.filter((part) => part.kind === "text")).toHaveLength(2);
    expect(out.warnings.done()).toEqual([
      `cell 2, output 57: the image/png output is not shown: the notebook holds more than ${MAX_NOTEBOOK_IMAGES} images (MAX_NOTEBOOK_IMAGES)`,
      `cell 2, output 58: the image/png output is not shown: the notebook holds more than ${MAX_NOTEBOOK_IMAGES} images (MAX_NOTEBOOK_IMAGES)`,
    ]);
    const err = rejection(() => planNotebook(readNotebook(book(cells)), STRICT, true));
    expect(err.code).toBe("E_LIMIT");
  });

  test("an SVG counts as one image", () => {
    const outputs = [...new Array(MAX_NOTEBOOK_IMAGES / 2).fill(result({ "image/svg+xml": FAKE_SVG })), ...new Array(MAX_NOTEBOOK_IMAGES / 2).fill(result({ "image/png": PNG })), result({ "image/svg+xml": FAKE_SVG })];
    const out = planNotebook(readNotebook(book([code(outputs.slice(0, 200)), code(outputs.slice(200))])), SHOW, true);
    expect(out.warnings.done()).toEqual([`cell 2, output 57: the image/svg+xml output is not shown: the notebook holds more than ${MAX_NOTEBOOK_IMAGES} images (MAX_NOTEBOOK_IMAGES)`]);
  });

  test("an image that fails a check does not count", () => {
    const outputs = [...new Array(10).fill(result({ "image/png": "****" })), ...new Array(190).fill(result({ "image/png": PNG }))];
    const out = planNotebook(readNotebook(book([code(outputs), code(outputs.slice(-66))])), SHOW, true);
    expect(out.parts.filter((part) => part.kind === "image")).toHaveLength(MAX_NOTEBOOK_IMAGES);
    expect(out.warnings.done()).toHaveLength(10);
  });

  test("the image that passes MAX_NOTEBOOK_IMAGE_BYTES is not shown, and a smaller image after it is", () => {
    expect(MAX_NOTEBOOK_IMAGE_BYTES).toBe(4 * MAX_IMAGE_BYTES);
    const big = new Uint8Array(MAX_IMAGE_BYTES);
    big.set(pngHeader(2, 2));
    const full = result({ "image/png": b64(big) });
    const rest = MAX_IMAGE_BYTES - 2 * tinyPng().length;
    const partial = new Uint8Array(rest);
    partial.set(pngHeader(3, 3));
    const outputs = [full, full, full, result({ "image/png": b64(partial) }), result({ "image/png": PNG }), result({ "image/svg+xml": `${FAKE_SVG}${" ".repeat(tinyPng().length - FAKE_SVG.length + 1)}` }), result({ "image/png": PNG }), result({ "image/png": PNG })];
    const out = plan(outputs);
    expect(out.parts.map((part) => part.kind)).toEqual(["image", "image", "image", "image", "image", "note", "image", "note"]);
    const reason = `the images of the notebook are more than ${MAX_NOTEBOOK_IMAGE_BYTES} bytes (MAX_NOTEBOOK_IMAGE_BYTES)`;
    expect(out.warnings).toEqual([`cell 1, output 6: the image/svg+xml output is not shown: ${reason}`, `cell 1, output 8: the image/png output is not shown: ${reason}`]);
  }, 60000);
});

describe("planNotebook: the plan of the md output", () => {
  test("an image of any kind becomes a note, and no image is checked", () => {
    const out = plan([result({ "image/png": "****", "text/plain": "p" }), result({ "image/jpeg": JPEG }), result({ "image/svg+xml": "<svg>" }), result({ "text/plain": "p" }), result({ "text/latex": "$x$" })], STRICT, false);
    expect(out.parts).toEqual([
      ...new Array(3).fill({ kind: "note", cell: 1, text: "image output not shown", reasons: [] }),
      { kind: "text", cell: 1, role: "result", text: "p", count: null },
      { kind: "formula", cell: 1, tex: "x", fallback: "$x$", count: null },
    ]);
    expect(out.warnings).toEqual([]);
  });
});

describe("warningList", () => {
  test("the list keeps MAX_DOCUMENT_WARNINGS warnings and counts the others", () => {
    const list = warningList(["first"]);
    for (let n = 1; n < MAX_DOCUMENT_WARNINGS; n += 1) list.warn(`w${n}`);
    expect(list.done()).toHaveLength(MAX_DOCUMENT_WARNINGS);
    expect(list.done()[0]).toBe("first");
    list.warn("over");
    expect(list.done().at(-1)).toBe("1 more warning is not shown");
    expect(list.done()).toHaveLength(MAX_DOCUMENT_WARNINGS + 1);
    list.hide(1);
    expect(list.done().at(-1)).toBe("2 more warnings are not shown");
    list.hide(1);
    expect(list.done().at(-1)).toBe("3 more warnings are not shown");
    expect(warningList().done()).toEqual([]);
    const hidden = warningList();
    hidden.hide(1);
    expect(hidden.done()).toEqual(["1 more warning is not shown"]);
  });
});

describe("buildNotebook: the page", () => {
  test("a code cell is a code block with the language and the label of its count", async () => {
    const out = await page([code([], "a < b && c", 12), code([], "d")]);
    expect(out.main).toBe('<div class="cell-label">In [12]:</div>\n<pre class="cell"><code class="language-python">a &lt; b &amp;&amp; c</code></pre>\n<pre class="cell"><code class="language-python">d</code></pre>');
  });

  test("a notebook with no language gives code blocks with no class", async () => {
    const out = await buildNotebook(JSON.stringify({ nbformat: 4, cells: [code([], "d")] }), SHOW, SETTINGS, fakeDraw);
    expect(out.html).toContain('<pre class="cell"><code>d</code></pre>');
  });

  test("a code cell is never a diagram block, also when the language of the notebook is dot", async () => {
    let calls = 0;
    const counting: DrawBlock = async () => {
      calls += 1;
      return { svg: FAKE_SVG, warnings: [] };
    };
    const out = await buildNotebook(book([code([], "digraph { a -> b }")], "dot"), SHOW, SETTINGS, counting);
    expect(calls).toBe(0);
    expect(out.html).toContain('<pre class="cell"><code class="language-dot">digraph { a -&gt; b }</code></pre>');
  });

  test("a raw cell and each text output are escaped preformatted text", async () => {
    const out = await page([{ cell_type: "raw", source: "<script>r</script>" }, code([stream("<b>o</b>"), stream("e", "stderr"), { output_type: "error", ename: "<E>", evalue: '"v"' }, result({ "text/plain": "<p>" }, 3)], "")]);
    expect(out.main).toBe(
      [
        '<pre class="raw">&lt;script&gt;r&lt;/script&gt;</pre>',
        '<pre class="output stdout">&lt;b&gt;o&lt;/b&gt;</pre>',
        '<pre class="output stderr">e</pre>',
        '<pre class="output error">&lt;E&gt;: &quot;v&quot;</pre>',
        '<div class="cell-label">Out[3]:</div>\n<pre class="output result">&lt;p&gt;</pre>',
      ].join("\n"),
    );
  });

  test("an image is a data image with its size, and an SVG is inline with an id prefix of its part", async () => {
    const out = await page([code([result({ "image/png": `${PNG}\n` }, 1), result({ "image/jpeg": JPEG }), result({ "image/svg+xml": FAKE_SVG }, 2), result({ "image/svg+xml": FAKE_SVG })], "")]);
    expect(out.main).toBe(
      [
        `<div class="cell-label">Out[1]:</div>\n<div class="output image"><img alt="image output" width="1" height="1" src="data:image/png;base64,${PNG}"></div>`,
        `<div class="output image"><img alt="image output" width="30" height="20" src="data:image/jpeg;base64,${JPEG}"></div>`,
        '<div class="cell-label">Out[2]:</div>\n<div class="output image"><svg xmlns="http://www.w3.org/2000/svg"><g id="sciengjs-o3-a"/></svg></div>',
        '<div class="output image"><svg xmlns="http://www.w3.org/2000/svg"><g id="sciengjs-o4-a"/></svg></div>',
      ].join("\n"),
    );
  });

  test("a note is one line, and a note with reasons is a box", async () => {
    const out = await page([code([result({ "text/html": "<b>h</b>" }), result({ "image/png": "<&>" })], "")]);
    expect(out.main).toBe(
      '<p class="output note">output not shown</p>\n' +
        '<div class="diagram-error" role="note"><p><strong>image output not shown</strong></p>\n<pre>image/png: the character U+003C at offset 0 is not base64</pre></div>',
    );
    expect(out.warnings).toEqual(["cell 1, output 2: the image/png output is not shown: the character U+003C at offset 0 is not base64", "1 output is not shown; the engine does not use the type text/html"]);
  });

  test("the text/html form of a result is never in the page", async () => {
    const out = await page([code([result({ "text/html": '<img src="http://x.test/a.png" onerror="alert(1)">', "text/plain": "table" }), result({ "application/javascript": "alert(2)" })], "")]);
    expect(out.html).not.toContain("x.test");
    expect(out.html).not.toContain("alert");
    expect(out.html).not.toContain("<img");
  });

  test("the title is the first heading of the Markdown cells, and the headings of all cells share the id counter", async () => {
    const out = await page([code([], "x"), md("# One"), md("# One")]);
    expect(out.html).toContain("<title>One</title>");
    expect(out.main).toContain('<h1 id="one">One</h1>\n<h1 id="one-1">One</h1>');
    expect((await page([code([], "x")])).html).toContain("<title>document</title>");
  });

  test("the page has the policy of the engine pages, the notebook style and no script", async () => {
    const out = await page([md("# T")]);
    expect(out.html).toStartWith(`<!DOCTYPE html>\n<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${SVG_PAGE_POLICY}">`);
    expect(out.html).toContain(".cell-label{");
    expect(out.html).toContain("pre.cell,pre.raw,pre.output{white-space:pre-wrap}");
    expect(out.html.match(/<style>/g)).toHaveLength(1);
    expect(/<script/i.test(out.html)).toBe(false);
  });
});

describe("buildNotebook: Markdown cells and drawings", () => {
  const DOT = "```dot\ndigraph { a -> b }\n```\n";

  test("a diagram block of a Markdown cell is drawn, and each drawing has its own id prefix", async () => {
    const seen: string[] = [];
    const draw: DrawBlock = async (language, source) => {
      seen.push(`${language}:${source}`);
      return { svg: FAKE_SVG, warnings: [`note of ${language}`] };
    };
    const out = await page([md(`# T\n\n${DOT}`), code([result({ "text/latex": "$$x^2$$", "text/plain": "p" }, 5)], ""), md(`text\n\n\`\`\`MATH\ny\n\`\`\``)], SHOW, draw);
    expect(seen).toEqual(["dot:digraph { a -> b }\n", "math:x^2", "math:y\n"]);
    expect(out.main).toBe(
      [
        '<h1 id="t">T</h1>',
        '<div class="diagram" data-scieng-type="dot" data-scieng-source="digraph { a -&gt; b }"><svg xmlns="http://www.w3.org/2000/svg"><g id="sciengjs-1-a"/></svg></div>',
        '<div class="cell-label">Out[5]:</div>\n<div class="diagram" data-scieng-type="math" data-scieng-source="x^2"><svg xmlns="http://www.w3.org/2000/svg"><g id="sciengjs-2-a"/></svg></div>',
        "<p>text</p>",
        '<div class="diagram" data-scieng-type="math" data-scieng-source="y"><svg xmlns="http://www.w3.org/2000/svg"><g id="sciengjs-3-a"/></svg></div>',
      ].join("\n"),
    );
    expect(out.warnings).toEqual(["cell 1, line 3: the dot block: note of dot", "cell 2: the formula: note of math", "cell 3, line 3: the math block: note of math"]);
  });

  test("a formula with no count has no label", async () => {
    const out = await page([code([result({ "text/latex": "$x$" })], "")]);
    expect(out.main).toStartWith('<div class="diagram" data-scieng-type="math"');
  });

  test("a warning of the Markdown reader starts with the number of the cell", async () => {
    const out = await page([md("a"), md("![alt](http://x.test/a.png)")]);
    expect(out.warnings).toEqual(["cell 2: line 1: an image is not loaded; the page shows its alt text"]);
    expect(out.html).not.toContain("x.test");
  });

  test("an error of the Markdown reader starts with the number of the cell and has no line", async () => {
    const err = await rejectionOf(buildNotebook(book([md("a"), md(`${">".repeat(300)} deep`)]), SHOW, SETTINGS, fakeDraw));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toStartWith("cell 2: ");
    expect(err.line).toBeUndefined();
  });

  const failing = (code: RenderError["code"]): DrawBlock => async () => {
    throw new RenderError(code, "the <source> is bad", { line: 9, limit: "maxSourceBytes" });
  };

  test("a block that fails becomes an error box and a warning", async () => {
    const out = await page([md("x"), md(`text\n\n${DOT}`)], SHOW, failing("E_INPUT"));
    expect(out.main).toContain(
      '<div class="diagram-error" role="alert" data-scieng-type="dot" data-scieng-source="digraph { a -&gt; b }"><p><strong>dot block, cell 2, line 3: E_INPUT</strong></p>\n<pre>the &lt;source&gt; is bad</pre></div>',
    );
    expect(out.warnings).toEqual(["cell 2, line 3: the dot block failed: E_INPUT: the <source> is bad"]);
  });

  test("a formula that fails becomes its fallback text and a warning", async () => {
    const out = await page([code([result({ "text/latex": "$\\bad$", "text/plain": "<plain>" }, 7), result({ "text/latex": "$\\bad$" })], "")], SHOW, failing("E_UNSUPPORTED"));
    expect(out.main).toBe('<div class="cell-label">Out[7]:</div>\n<pre class="output result">&lt;plain&gt;</pre>\n<pre class="output result">$\\bad$</pre>');
    expect(out.warnings).toEqual(["cell 1: the formula failed: E_UNSUPPORTED: the <source> is bad", "cell 1: the formula failed: E_UNSUPPORTED: the <source> is bad"]);
  });

  test("with strict, a block or a formula that fails rejects with its code and the cell", async () => {
    const block = await rejectionOf(page([md(DOT)], STRICT, failing("E_LIMIT")));
    expect(block.code).toBe("E_LIMIT");
    expect(block.message).toBe("cell 1, line 1: the dot block failed: the <source> is bad");
    expect(block.line).toBeUndefined();
    const formula = await rejectionOf(page([code([result({ "text/latex": "$x$" })])], STRICT, failing("E_INPUT")));
    expect(formula.code).toBe("E_INPUT");
    expect(formula.message).toBe("cell 1: the formula failed: the <source> is bad");
  });

  test("an error that is not a fault of the source rejects with or without strict", async () => {
    for (const options of [SHOW, STRICT]) {
      const err = await rejectionOf(page([md(DOT)], options, failing("E_INTERNAL")));
      expect(err.code).toBe("E_INTERNAL");
      expect(err.message).toBe("the <source> is bad");
    }
    const other: DrawBlock = async () => {
      throw new TypeError("not a render error");
    };
    expect(page([md(DOT)], SHOW, other)).rejects.toThrow(TypeError);
  });

  test("a full call stack in a block is a limit of that block", async () => {
    const overflow: DrawBlock = async () => {
      throw new RangeError("Maximum call stack size exceeded");
    };
    const out = await page([md(DOT)], SHOW, overflow);
    expect(out.warnings).toEqual(["cell 1, line 1: the dot block failed: E_LIMIT: the source nests too deep for the call stack"]);
  });

  test("the diagram blocks and the formulas are MAX_DIAGRAM_BLOCKS together at most, counted before the first drawing", async () => {
    let calls = 0;
    const counting: DrawBlock = async () => {
      calls += 1;
      return { svg: FAKE_SVG, warnings: [] };
    };
    const formulas = new Array(MAX_DIAGRAM_BLOCKS - 2).fill(result({ "text/latex": "$x$" }));
    const atLimit = [md(DOT + DOT), code(formulas, "")];
    expect((await page(atLimit, SHOW, counting)).main.match(/<div class="diagram"/g)).toHaveLength(MAX_DIAGRAM_BLOCKS);
    expect(calls).toBe(MAX_DIAGRAM_BLOCKS);
    calls = 0;
    const err = await rejectionOf(page([...atLimit, md("a"), md(DOT)], SHOW, counting));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`cell 4: the notebook holds ${MAX_DIAGRAM_BLOCKS + 1} diagram blocks and formulas; the limit is ${MAX_DIAGRAM_BLOCKS} (MAX_DIAGRAM_BLOCKS)`);
    expect(calls).toBe(0);
  });

  test("the result holds MAX_DOCUMENT_WARNINGS warnings, then the number of the others", async () => {
    const images = new Array(60).fill("![a](b.png)").join("\n\n");
    const out = await page([md(images), md(images)]);
    expect(out.warnings).toHaveLength(MAX_DOCUMENT_WARNINGS + 1);
    expect(out.warnings.at(-1)).toBe("20 more warnings are not shown");
    const many = new Array(MAX_DOCUMENT_WARNINGS + 5).fill("![a](b.png)").join("\n\n");
    const hidden = await page([md(many), code([result({ "text/html": "h" })], "")]);
    expect(hidden.warnings.at(-1)).toBe("6 more warnings are not shown");
  });

  test("the real stages draw a block and a formula, and a bad formula falls back to its text", async () => {
    const out = await buildNotebook(book([md(DOT), code([result({ "text/latex": "$$\\frac{a}{b}$$" }), result({ "text/latex": "$\\frac{a}$", "text/plain": "plain" })], "")]), SHOW, SETTINGS);
    expect(out.html.match(/<div class="diagram" data-scieng-type="(dot|math)"/g)).toEqual(['<div class="diagram" data-scieng-type="dot"', '<div class="diagram" data-scieng-type="math"']);
    expect(out.html).toContain('<pre class="output result">plain</pre>');
    expect(out.warnings).toHaveLength(1);
    expect(out.warnings[0]).toStartWith("cell 2: the formula failed: E_INPUT: ");
  }, 60000);
});

describe("buildNotebook: the page limit", () => {
  const big = "&".repeat(7000000);

  test("a page over MAX_DOCUMENT_BYTES rejects before a block is drawn", async () => {
    let calls = 0;
    const counting: DrawBlock = async () => {
      calls += 1;
      return { svg: FAKE_SVG, warnings: [] };
    };
    const err = await rejectionOf(buildNotebook(book([{ cell_type: "raw", source: big }, md("```dot\na\n```")]), SHOW, SETTINGS, counting));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`the page is more than ${7000000 * 5 + '<pre class="raw"></pre>'.length} bytes; the limit is ${MAX_DOCUMENT_BYTES} (MAX_DOCUMENT_BYTES)`);
    expect(calls).toBe(0);
  }, 60000);

  test("a drawing that passes MAX_DOCUMENT_BYTES rejects after that drawing", async () => {
    let calls = 0;
    const huge: DrawBlock = async () => {
      calls += 1;
      return { svg: `<svg xmlns="http://www.w3.org/2000/svg"><desc>${"x".repeat(MAX_DOCUMENT_BYTES / 2)}</desc></svg>`, warnings: [] };
    };
    const err = await rejectionOf(buildNotebook(book([md("```dot\na\n```\n\n```dot\nb\n```\n\n```dot\nc\n```")]), SHOW, SETTINGS, huge));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("(MAX_DOCUMENT_BYTES)");
    expect(calls).toBe(2);
  }, 60000);

  test("a page whose Markdown text passes MAX_DOCUMENT_BYTES rejects at the end", async () => {
    const err = await rejectionOf(buildNotebook(book([md(big)]), SHOW, SETTINGS, fakeDraw));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("(MAX_DOCUMENT_BYTES)");
  }, 60000);
});

describe("the md output", () => {
  test("fenced gives a fence that is longer than each run of backticks", () => {
    expect(fenced("text", "a")).toBe("```text\na\n```\n");
    expect(fenced("", "a\n")).toBe("```\na\n```\n");
    expect(fenced("py", "")).toBe("```py\n```\n");
    expect(fenced("py", "a `b` ``c``")).toBe("```py\na `b` ``c``\n```\n");
    expect(fenced("py", "```\nx\n```")).toBe("````py\n```\nx\n```\n````\n");
    expect(fenced("py", "`````a```")).toBe("``````py\n`````a```\n``````\n");
    expect(fenced("py", "``` ````")).toBe("`````py\n``` ````\n`````\n");
  });

  test("each part has its form, and the parts are one blank line apart", () => {
    const source = book([
      md("# T\n\ntext\n\n\n"),
      code([stream("out"), { output_type: "error", ename: "E", evalue: "v" }, result({ "text/plain": "```" }), result({ "image/png": "****" }), result({ "text/latex": "$x$" }), result({ "text/html": "h" }), { output_type: "pyout" }], "a = `1`", 4),
      { cell_type: "raw", source: "raw" },
    ]);
    const out = notebookMarkdown(source, { outputs: true, code: true });
    expect(out.markdown).toBe(
      ["# T\n\ntext\n", "```python\na = `1`\n```\n", "```text\nout\n```\n", "```text\nE: v\n```\n", "````text\n```\n````\n", "[image output not shown]\n", "```math\nx\n```\n", "[output not shown]\n", "[output not shown]\n", "```\nraw\n```\n"].join("\n"),
    );
    expect(out.warnings).toEqual(["1 output is not shown; the engine does not use the type text/html", "1 output is not shown; the engine does not use the output_type pyout"]);
  });

  test("the options outputs and code hide their parts", () => {
    const source = book([md("t"), code([stream("out")], "a")], "");
    expect(notebookMarkdown(source, { outputs: false, code: true }).markdown).toBe("t\n\n```\na\n```\n");
    expect(notebookMarkdown(source, { outputs: true, code: false }).markdown).toBe("t\n\n```text\nout\n```\n");
    expect(notebookMarkdown(book([]), { outputs: true, code: true }).markdown).toBe("");
  });

  test("the md pair takes outputs and code, and no strict", async () => {
    const source = book([md("t"), code([stream("out")], "a")]);
    const out = await render({ type: "ipynb", format: "md", source, options: { outputs: false } });
    expect(decoder.decode(out.bytes)).toBe("t\n\n```python\na\n```\n");
    const err = await rejectionOf(render({ type: "ipynb", format: "md", source, options: { strict: true } } as never));
    expect(err.code).toBe("E_INPUT");
    const job = { type: "ipynb" as const, format: "md" as const, source, settings: SETTINGS };
    expect((await rejectionOf(renderMd({ ...job, options: { strict: true } }))).message).toBe("ipynb to md takes no option strict");
    expect(decoder.decode((await renderMd({ ...job, options: { code: false } })).bytes)).toBe("t\n\n```text\nout\n```\n");
  });
});

describe("the options of a notebook pair", () => {
  test("the defaults are outputs and code true, and strict false", () => {
    expect(readNotebookOptions({}, "html")).toEqual({ strict: false, outputs: true, code: true });
    expect(readNotebookOptions({ strict: true, outputs: false, code: false }, "pdf")).toEqual({ strict: true, outputs: false, code: false });
    expect(readNotebookOptions({ strict: undefined, outputs: undefined, code: true }, "html")).toEqual({ strict: false, outputs: true, code: true });
    expect(readNotebookOptions({ outputs: false }, "md")).toEqual({ strict: false, outputs: false, code: true });
  });

  test("another key and a value that is not a boolean reject with E_INPUT", () => {
    expect(rejection(() => readNotebookOptions({ scale: 2 }, "html")).message).toBe("ipynb to html takes no option scale");
    expect(rejection(() => readNotebookOptions({ strict: true }, "md")).message).toBe("ipynb to md takes no option strict");
    expect(rejection(() => readNotebookOptions({ strict: "yes" }, "pdf")).message).toBe("option strict must be true or false");
    expect(rejection(() => readNotebookOptions({ outputs: 0 }, "md")).message).toBe("option outputs must be true or false");
    expect(rejection(() => readNotebookOptions({ code: null }, "html")).code).toBe("E_INPUT");
  });

  test("the html pair takes each option through render", async () => {
    const source = book([md("t"), code([stream("out"), result({ "image/png": "****" })], "a")]);
    const all = await html(source);
    expect(all.text).toContain('<pre class="cell">');
    expect(all.text).toContain('<pre class="output stdout">out</pre>');
    expect(all.warnings).toHaveLength(1);
    const noOutputs = await html(source, { outputs: false, strict: true });
    expect(noOutputs.text).not.toContain('class="output');
    expect(noOutputs.warnings).toEqual([]);
    expect((await html(source, { code: false })).text).not.toContain('<pre class="cell">');
    const err = await rejectionOf(html(source, { strict: true }));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("cell 2, output 2: the image/png output failed its checks: the character U+002A at offset 0 is not base64");
  });
});

describe("the ipynb pairs", () => {
  test("the three pairs are built in, and their module files exist", () => {
    expect(DEFAULT_REGISTRY["ipynb:html"]?.backend).toBe("markdown/notebook");
    expect(DEFAULT_REGISTRY["ipynb:md"]?.backend).toBe("markdown/notebook");
    expect(DEFAULT_REGISTRY["ipynb:pdf"]?.backend).toBe("markdown/notebook+browser/chromium");
    for (const key of ["ipynb:html", "ipynb:md", "ipynb:pdf"]) expect(existsSync(new URL(DEFAULT_REGISTRY[key]!.moduleUrl))).toBe(true);
  });

  test("capabilities lists the html and md pairs in the markdown stage, and the pdf pair in the browser stage", async () => {
    const caps = await capabilities();
    expect(caps.find((c) => c.type === "ipynb" && c.format === "html")).toMatchObject({ stage: "markdown", ready: true });
    expect(caps.find((c) => c.type === "ipynb" && c.format === "md")).toMatchObject({ stage: "markdown", ready: true });
    expect(caps.find((c) => c.type === "ipynb" && c.format === "pdf")).toMatchObject({ stage: "browser" });
  });

  test("without a browser, the pdf pair rejects with E_STAGE_MISSING", async () => {
    const err = await rejectionOf(renderIsolated({ type: "ipynb", format: "pdf", source: book([]) }));
    expect(err.code).toBe("E_STAGE_MISSING");
  });

  test("the pdf backend checks the options, then the notebook, then the browser", async () => {
    const job = (source: string, options: Record<string, unknown>) => ({ type: "ipynb" as const, format: "pdf" as const, source, options, settings: testSettings({ browser: NO_BROWSER }) });
    expect((await rejectionOf(renderPdf(job(book([]), { scale: 2 })))).message).toBe("ipynb to pdf takes no option scale");
    expect((await rejectionOf(renderPdf(job("{}", {})))).code).toBe("E_INPUT");
    expect((await rejectionOf(renderPdf(job(book([code([result({ "image/png": "****" })])]), { strict: true })))).code).toBe("E_INPUT");
    const missing = await rejectionOf(renderPdf(job(book([]), {})));
    expect(missing.code).toBe("E_STAGE_MISSING");
    expect(missing.message).toContain(NO_BROWSER);
  });

  test("a source with a byte order mark reads", async () => {
    const out = await html(`\ufeff${book([md("# T")])}`);
    expect(out.text).toContain('<h1 id="t">T</h1>');
  });
});
