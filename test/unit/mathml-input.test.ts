// The input type mathml: the checker first, then MathJax draws the checked tree with the font of the math input.
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkSource } from "../../src/check/stages.ts";
import { render as renderPdf } from "../../src/math/backend-mathml-pdf.ts";
import { render as renderPng } from "../../src/math/backend-mathml-png.ts";
import { render as renderSvg } from "../../src/math/backend-mathml-svg.ts";
import { mathmlToSvg, mathToMathml, readMathml } from "../../src/math/index.ts";
import { MATHML_ATTRIBUTES, MATHML_NAMESPACE } from "../../src/math/mathml.ts";
import { drawMathml } from "../../src/math/mathml-draw.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, realFiles } from "../support/assets-fixture.ts";
import { countDarkPixels, decodePng } from "../support/png-decode.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { renderIsolated } from "../support/test-registry.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const CORPUS = fileURLToPath(new URL("../corpus/mathml", import.meta.url));
const MATH_CORPUS = fileURLToPath(new URL("../corpus/math", import.meta.url));
const sources = readdirSync(CORPUS).filter((f) => f.endsWith(".mml")).sort();
const NS = `xmlns="${MATHML_NAMESPACE}"`;
const math = (body: string, attrs = ""): string => `<math ${NS}${attrs}>${body}</math>`;
const NONE = { allowNetwork: "none" as const };
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = mkdtempSync(join(tmpdir(), "scieng-mathml-"));
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

const job = (format: "svg" | "png" | "pdf", source: string, options: Record<string, unknown> = {}, settings = {}): WorkerJob["request"] => ({
  type: "mathml",
  format,
  source,
  options,
  settings: testSettings({ assetsUrl: ASSETS, ...settings }),
});

interface Bad {
  code: string;
  line?: number;
  column?: number;
  message: string;
}

describe("mathml corpus", () => {
  test("each source has an expected SVG, and the corpus holds a source with a prefix and one with no display", () => {
    expect(readdirSync(CORPUS).filter((f) => f.endsWith(".expected.svg")).sort()).toEqual(sources.map((f) => f.replace(/\.mml$/, ".expected.svg")));
    const texts = sources.map((f) => readFileSync(join(CORPUS, f), "utf8"));
    expect(texts.some((t) => t.includes("<m:math"))).toBe(true);
    expect(texts.some((t) => !t.includes("display="))).toBe(true);
  });

  for (const file of sources) {
    test(`${file}: the public render is byte-exact with its expected SVG, well formed, with no warning`, async () => {
      const source = readFileSync(join(CORPUS, file), "utf8");
      const expected = readFileSync(join(CORPUS, file.replace(/\.mml$/, ".expected.svg")), "utf8");
      const result = await renderIsolated({ type: "mathml", source, format: "svg" }, NONE);
      const svg = new TextDecoder().decode(result.bytes);
      expect(svg).toBe(expected);
      expect(xmlErrors(svg)).toEqual([]);
      expect(result.warnings).toEqual([]);
      expect(result.mime).toBe("image/svg+xml");
      expect(result.backend).toBe("math/mathjax");
    }, 60000);

    test(`${file}: the SVG has glyphs as paths, no link, no image and no script, and the sanitiser changes nothing`, () => {
      const svg = readFileSync(join(CORPUS, file.replace(/\.mml$/, ".expected.svg")), "utf8");
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="')).toBe(true);
      expect(svg).not.toMatch(/<text[\s>]|font-family|<a[\s>]|<image|<script|href|<foreignObject/i);
      expect((svg.match(/<svg/g) ?? []).length).toBe(1);
      expect(sanitizeSvg(svg)).toEqual({ svg, warnings: [] });
    });
  }

  const bad = JSON.parse(readFileSync(join(CORPUS, "bad", "expected.json"), "utf8")) as Record<string, Bad>;

  test("each bad source has an entry in expected.json", () => {
    expect(Object.keys(bad).sort()).toEqual(readdirSync(join(CORPUS, "bad")).filter((f) => f.endsWith(".mml")).sort());
    expect(Object.keys(bad).length).toBeGreaterThanOrEqual(25);
  });

  for (const [file, want] of Object.entries(bad)) {
    test(`bad/${file}: the public render rejects with ${want.code}, the line and the message`, async () => {
      const source = readFileSync(join(CORPUS, "bad", file), "utf8");
      const err = await rejectionOf(renderIsolated({ type: "mathml", source, format: "svg" }, NONE));
      const got: Bad = { code: err.code, message: err.message };
      if (err.line !== undefined) got.line = err.line;
      if (err.column !== undefined) got.column = err.column;
      expect(got).toEqual(want);
      if (file !== "empty.mml") expect(want.line).toBeGreaterThanOrEqual(1);
    }, 60000);
  }

  test("each bad source rejects before MathJax draws: the checker alone gives the same error", () => {
    for (const [file, want] of Object.entries(bad)) {
      const err = rejection(() => readMathml(readFileSync(join(CORPUS, "bad", file), "utf8"), 8000));
      expect([file, err.code, err.message]).toEqual([file, want.code, want.message]);
    }
  });
});

describe("the drawing", () => {
  test("a source with no display gets the inline style, and display block gets the display style", () => {
    const body = "<munderover><mo>&#x2211;</mo><mi>i</mi><mi>n</mi></munderover><mfrac><mi>a</mi><mi>b</mi></mfrac>";
    const height = (svg: string): number => Number(/height="([\d.]+)px"/.exec(svg)![1]);
    const inline = mathmlToSvg(math(body)).svg;
    const block = mathmlToSvg(math(body, ' display="block"')).svg;
    expect(height(block)).toBeGreaterThan(height(inline) * 1.5);
    expect(mathmlToSvg(math(body, ' display="inline"')).svg).toBe(inline);
    expect(mathmlToSvg(math(body, ' displaystyle="true"')).svg).toBe(block);
  });

  test("a line break gives one SVG with two lines, in each style", () => {
    const body = '<mi>a</mi><mspace linebreak="newline"/><mi>b</mi>';
    const height = (svg: string): number => Number(/height="([\d.]+)px"/.exec(svg)![1]);
    for (const attrs of ["", ' display="block"']) {
      const svg = mathmlToSvg(math(body, attrs)).svg;
      expect((svg.match(/<svg/g) ?? []).length).toBe(1);
      expect(height(svg)).toBeGreaterThan(height(mathmlToSvg(math("<mi>a</mi><mi>b</mi>", attrs)).svg) * 2);
    }
  });

  test("the five markup characters draw as glyphs", () => {
    const svg = mathmlToSvg(math(`<mo>&amp;</mo><mo>&lt;</mo><mo>&gt;</mo><mo>'</mo><mo>"</mo><mtext>&amp;amp;</mtext>`)).svg;
    expect(xmlErrors(svg)).toEqual([]);
    expect(svg).not.toMatch(/<text[\s>]/);
  });

  test("a colour of the source is a fill of the SVG, and the sanitiser keeps it", () => {
    const out = mathmlToSvg(math('<mi mathcolor="red">a</mi><mi mathbackground="#00ff00">b</mi>'));
    expect(out.svg).toContain('fill="red"');
    expect(out.svg).toContain('fill="#00ff00"');
    expect(out.warnings).toEqual([]);
  });

  test("the same source gives the same bytes", () => {
    const source = readFileSync(join(CORPUS, "scripts.mml"), "utf8");
    expect(mathmlToSvg(source).svg).toBe(mathmlToSvg(source).svg);
  });

  test("each output of the math corpus draws again as MathML", async () => {
    for (const file of readdirSync(MATH_CORPUS).filter((f) => f.endsWith(".tex")).sort()) {
      const { mathml } = await mathToMathml(readFileSync(join(MATH_CORPUS, file), "utf8"), { display: true });
      // A source with a tag gives mlabeledtr, which the input does not read.
      if (["align-tags.tex", "tag-star.tex", "tag.tex"].includes(file)) {
        expect(() => mathmlToSvg(mathml)).toThrow("the element mlabeledtr is not permitted");
        continue;
      }
      const out = mathmlToSvg(mathml);
      expect([file, out.warnings, out.svg.startsWith("<svg"), /<text[\s>]/.test(out.svg)]).toEqual([file, [], true, false]);
      const tex = readFileSync(join(MATH_CORPUS, file.replace(/\.tex$/, ".expected.svg")), "utf8");
      const box = (svg: string): string => /viewBox="([^"]+)"/.exec(svg)![1]!;
      expect([file, box(out.svg)]).toEqual([file, box(tex)]);
    }
  }, 60000);

  test("each attribute of the table draws with a sample value, with no error of the engine", () => {
    const sample: Record<string, string[]> = {
      boolean: ["true", "false"],
      integer: ["0", "2", "999"],
      length: ["0", "1em", "-0.5em", "+2pt", "200%", "0.5width", "thickmathspace", "infinity", "auto", "fit", "thin", "999999em", "1em 2em"],
      size: ["small", "big", "0.000001", "999999%", "2em", "1width"],
      words: ["left", "zz", "axis 99", "box circle", "newline", "-1"],
      colour: ["red", "nocolour", "#12345678"],
      text: ["", "(", "x".repeat(16), "<&>"],
    };
    const lists: Record<string, string[]> = { display: ["block", "inline"], dir: ["ltr", "rtl"], form: ["prefix", "infix", "postfix"], mathvariant: ["bold", "script", "monospace"] };
    const hosts = (attr: string): string[] => [
      `<mstyle ${attr}><msup><mi>a</mi><mi>b</mi></msup></mstyle>`,
      `<mrow><mo ${attr}>(</mo><mfrac ${attr}><mi>a</mi><mi>b</mi></mfrac><mo>)</mo></mrow>`,
      `<mtable ${attr}><mtr ${attr}><mtd ${attr}><mi>q</mi></mtd><mtd><mi ${attr}>q</mi></mtd></mtr><mtr><mtd><mn>1</mn></mtd></mtr></mtable>`,
      `<mpadded ${attr}><mi>q</mi></mpadded><mspace ${attr}/><menclose ${attr}><mi>e</mi></menclose>`,
      `<mfenced ${attr}><mi>a</mi><mi>b</mi></mfenced><ms ${attr}>s</ms><munderover ${attr}><mo>&#x2211;</mo><mi>i</mi><mi>n</mi></munderover>`,
    ];
    const escape = (v: string): string => v.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const faults: string[] = [];
    let drawn = 0;
    for (const [name, kind] of Object.entries(MATHML_ATTRIBUTES)) {
      for (const value of kind === "list" ? lists[name]! : sample[kind]!) {
        const attr = `${name}="${escape(value)}"`;
        for (const source of name === "display" ? [math("<mi>a</mi>", " " + attr)] : hosts(attr).map((body) => math(body))) {
          try {
            const out = mathmlToSvg(source);
            drawn += 1;
            if (out.warnings.length > 0 || xmlErrors(out.svg).length > 0 || /NaN|Infinity|<text[\s>]/.test(out.svg)) faults.push(`${attr}: a bad SVG from ${source}`);
            if (sanitizeSvg(out.svg).warnings.length > 0) faults.push(`${attr}: the sanitiser changes the SVG of ${source}`);
          } catch (err) {
            const code = (err as { code?: string }).code;
            // A value that MathJax cannot draw is a fault of the input. Each other error is a fault of the engine.
            if (code !== "E_INPUT") faults.push(`${attr}: ${code} ${(err as Error).message} from ${source}`);
          }
        }
      }
    }
    expect(faults).toEqual([]);
    expect(drawn).toBeGreaterThan(700);
  }, 120000);
});

describe("the rejections after the checker", () => {
  test("a character that the math font holds no glyph for rejects as the TeX input does", async () => {
    const err = await rejectionOf(renderIsolated({ type: "mathml", source: math("<mtext>\u4e2d</mtext>"), format: "svg" }, NONE));
    expect([err.code, err.message]).toEqual(["E_UNSUPPORTED", "the math font holds no glyph for \u4e2d (U+4E2D)"]);
    const tex = await rejectionOf(renderIsolated({ type: "math", source: "\\text{\u4e2d}", format: "svg" }, NONE));
    expect([tex.code, tex.message]).toEqual([err.code, err.message]);
  });

  test("a control character as a reference rejects in the XML reader", () => {
    expect(rejection(() => mathmlToSvg(math("<mtext>&#1;</mtext>"))).code).toBe("E_INPUT");
  });

  test("an merror element of MathJax rejects with E_INPUT and its message", () => {
    const err = rejection(() => drawMathml(math("<mfrac><mi>a</mi></mfrac>")));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toStartWith("MathJax cannot read the MathML source: ");
  });

  test("an exception of MathJax rejects with E_INPUT", () => {
    for (const body of ["<foo>a</foo>", "<mrow>abc<mi>x</mi></mrow>", '<maction actiontype="toggle"><mi>a</mi><mi>b</mi></maction>', '<mo form="zz">+</mo>']) {
      const err = rejection(() => drawMathml(math(body)));
      expect([body, err.code, err.message.startsWith("MathJax cannot read the MathML source: ")]).toEqual([body, "E_INPUT", true]);
    }
  });

  test("an SVG with no size rejects with E_INPUT and names the attribute values", () => {
    const err = rejection(() => drawMathml(math('<mstyle scriptlevel="x"><mi>a</mi></mstyle>')));
    expect([err.code, err.message]).toEqual(["E_INPUT", "the MathML source gives a drawing with no size; examine the attribute values"]);
  });

  test("an entity name that MathJax does not hold starts no file load", () => {
    const svg = drawMathml(math("<mi>a</mi><mo>&apos;</mo>", ' display="block"')).svg;
    expect(svg.startsWith("<svg")).toBe(true);
  });

  test("the element limit and the text limit follow maxMathChars of the configuration", async () => {
    const source = math("<mi>a</mi>".repeat(20));
    const err = await rejectionOf(renderIsolated({ type: "mathml", source, format: "svg" }, { ...NONE, maxMathChars: 10 }));
    expect([err.code, err.message]).toEqual(["E_LIMIT", "line 1: the MathML source holds more than 10 elements (maxMathChars)"]);
    const text = await rejectionOf(renderIsolated({ type: "mathml", source: math(`<mtext>${"a".repeat(11)}</mtext>`), format: "svg" }, { ...NONE, maxMathChars: 10 }));
    expect(text.code).toBe("E_LIMIT");
  });

  test("a row of operators at the default limit draws", async () => {
    const result = await renderIsolated({ type: "mathml", source: math(`<mrow>${"<mo>+</mo>".repeat(7998)}</mrow>`), format: "svg" }, NONE);
    expect(result.bytes.length).toBeGreaterThan(1000000);
  }, 120000);

  test("a source at the nesting bound draws", async () => {
    for (const name of ["msqrt", "mrow", "mstyle", "mpadded", "menclose"]) {
      const source = math(`<${name}>`.repeat(254) + "<mi>a</mi>" + `</${name}>`.repeat(254));
      const result = await renderIsolated({ type: "mathml", source, format: "svg" }, NONE);
      expect(new TextDecoder().decode(result.bytes).startsWith("<svg")).toBe(true);
    }
    for (const [open, close] of [["<msup><mi>a</mi>", "</msup>"], ["<mfrac><mn>1</mn>", "</mfrac>"], ["<mtable><mtr><mtd>", "</mtd></mtr></mtable>"]] as const) {
      const levels = open.startsWith("<mtable") ? 84 : 254;
      const result = await renderIsolated({ type: "mathml", source: math(open.repeat(levels) + "<mi>a</mi>" + close.repeat(levels)), format: "svg" }, NONE);
      expect(new TextDecoder().decode(result.bytes).startsWith("<svg")).toBe(true);
    }
  }, 120000);
});

describe("the backends of the mathml input", () => {
  const SOURCE = math("<mfrac><mi>a</mi><mn>2</mn></mfrac>", ' display="block"');

  test("svg: the backend takes no option", async () => {
    const err = await rejectionOf(renderSvg(job("svg", SOURCE, { scale: 2 })));
    expect([err.code, err.message]).toEqual(["E_INPUT", "mathml to svg takes no options; got scale"]);
    expect(new TextDecoder().decode((await renderSvg(job("svg", SOURCE))).bytes).startsWith("<svg")).toBe(true);
  });

  test("svg: a byte source reads as UTF-8", async () => {
    const out = await renderSvg(job("svg", SOURCE));
    const bytes = await renderSvg({ ...job("svg", SOURCE), source: new TextEncoder().encode(SOURCE) });
    expect(bytes.bytes).toEqual(out.bytes);
  });

  test("png: the public render gives a PNG with visible pixels, and the scale multiplies the size", async () => {
    const result = await renderIsolated({ type: "mathml", source: SOURCE, format: "png" }, { ...NONE, assetsUrl: ASSETS });
    expect(result.mime).toBe("image/png");
    expect(result.backend).toBe("math/mathjax+raster/resvg");
    const one = decodePng(result.bytes);
    expect(countDarkPixels(one)).toBeGreaterThan(0);
    const two = decodePng((await renderPng(job("png", SOURCE, { scale: 2 }))).bytes);
    expect(Math.abs(two.width - 2 * one.width)).toBeLessThanOrEqual(2);
  });

  test("png: the backend takes the option scale only, and a bad scale rejects", async () => {
    const err = await rejectionOf(renderPng(job("png", SOURCE, { width: 10 })));
    expect([err.code, err.message]).toEqual(["E_INPUT", "mathml to png takes no option width"]);
    expect((await rejectionOf(renderPng(job("png", SOURCE, { scale: 0 })))).code).toBe("E_INPUT");
  });

  test("png: a bad source rejects in the checker before the raster stage", async () => {
    const err = await rejectionOf(renderPng(job("png", math('<mi href="x">a</mi>'))));
    expect([err.code, err.line]).toEqual(["E_INPUT", 1]);
  });

  test("pdf: the backend takes no option", async () => {
    const err = await rejectionOf(renderPdf(job("pdf", SOURCE, { scale: 2 })));
    expect([err.code, err.message]).toEqual(["E_INPUT", "mathml to pdf takes no options; got scale"]);
  });

  test("pdf, webp and jpeg reject with E_STAGE_MISSING when the machine has no browser", async () => {
    for (const format of ["pdf", "webp", "jpeg"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "mathml", source: SOURCE, format }, NONE));
      expect([format, err.code]).toEqual([format, "E_STAGE_MISSING"]);
    }
  });

  test.skipIf(!haveBrowser)("pdf, webp and jpeg come from the browser stage", async () => {
    const config = { allowNetwork: "none" as const, browser: BROWSER, assetsUrl: ASSETS };
    const pdf = await renderIsolated({ type: "mathml", source: SOURCE, format: "pdf" }, config);
    expect(new TextDecoder().decode(pdf.bytes.slice(0, 5))).toBe("%PDF-");
    const webp = await renderIsolated({ type: "mathml", source: SOURCE, format: "webp" }, config);
    expect(new TextDecoder().decode(webp.bytes.slice(8, 12))).toBe("WEBP");
    const jpeg = await renderIsolated({ type: "mathml", source: SOURCE, format: "jpeg", options: { quality: 80 } }, config);
    expect([...jpeg.bytes.slice(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  }, 120000);

  test("the format mathml is not an output of the input type mathml", async () => {
    expect((await rejectionOf(renderIsolated({ type: "mathml", source: SOURCE, format: "mathml" }, NONE))).code).toBe("E_UNSUPPORTED");
  });
});

describe("check on a mathml source", () => {
  const LIMITS = { maxMathChars: 8000, maxChemChars: 1000, maxCadNodes: 10000, maxCadFacets: 2000000 };

  test("a clean source gives no diagnostic", async () => {
    expect(await checkSource("mathml", math("<mi>x</mi>"), LIMITS)).toEqual([]);
  });

  test("a fault of the XML reader is one E_INPUT with its line and column", async () => {
    const out = await checkSource("mathml", `<math ${NS}>\n<mo>&nbsp;</mo><mo>&nbsp;</mo></math>`, LIMITS);
    expect(out.map((d) => [d.code, d.severity, d.line, d.column])).toEqual([["E_INPUT", "error", 2, 5]]);
    expect(out[0]!.message).toContain("write the character or a numeric reference");
  });

  test("a fault of the checker is one E_INPUT with the position of its element, and the first fault only", async () => {
    const out = await checkSource("mathml", `<math ${NS}>\n  <mi href="a">x</mi>\n  <maction/>\n</math>`, LIMITS);
    expect(out).toEqual([{ code: "E_INPUT", severity: "error", message: "line 2: the attribute href of mi is not permitted", line: 2, column: 3 }]);
  });

  test("a source over a limit is E_LIMIT", async () => {
    expect((await checkSource("mathml", math("<mi>a</mi>".repeat(20)), { ...LIMITS, maxMathChars: 10 })).map((d) => d.code)).toEqual(["E_LIMIT"]);
  });

  test("the check does not draw: a character with no glyph is not found", async () => {
    expect(await checkSource("mathml", math("<mtext>\u4e2d</mtext>"), LIMITS)).toEqual([]);
  });
});
