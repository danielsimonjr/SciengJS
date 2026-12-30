import { afterAll, describe, expect, test } from "bun:test";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { render, renderAll } from "../../src/index.ts";
import type { InputType, RenderRequest } from "../../src/types.ts";
import { makeAssetsFolder, makeScratch, makeFourJSAssetsFolder, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { isJpeg, isWebp, jpegSize, pngSize, webpSize, type PixelSize } from "../support/image-size.ts";
import { LIMITS } from "../support/limits.ts";
import { binaryStl, boxGlb, boxTriangles } from "../support/mesh-files.ts";
import { rejectionOf } from "../support/rejections.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`webp and jpeg tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

// The build fills assets/, and the tests can run before the build. So the tests make one assets folder from the
// installed packages: the font and the WASM of the raster stage, the pinned fourJS Math files and the Mermaid file.
const SCRATCH = makeScratch("sciengjs-image-formats-");
const ASSETS = makeAssetsFolder(SCRATCH, "assets", realFiles());
makeFourJSAssetsFolder(SCRATCH, "assets");
copyFileSync(createRequire(import.meta.url).resolve("mermaid/dist/mermaid.min.js"), join(fileURLToPath(ASSETS), "mermaid.min.js"));
afterAll(() => removeScratch(SCRATCH));

const CONFIG = { browser: browserPath, timeoutMs: LIMITS.browserRenderMs, assetsUrl: ASSETS };
const TEST_MS = LIMITS.browserTestMs;
const BREP = new Uint8Array(readFileSync(new URL("../corpus/mesh/cylinder1.brep", import.meta.url)));
const FORMATS = ["webp", "jpeg"] as const;
const MIME = { webp: "image/webp", jpeg: "image/jpeg" } as const;

/** One source of each SVG stage, with no TeX bundle. */
const SVG_SOURCES: [InputType, string][] = [
  ["dot", "digraph { rankdir=LR; a -> b -> c; a -> c }"],
  ["math", "\\int_0^1 x^2 \\, dx = \\frac{1}{3}"],
  ["plot", '{"data":[{"x":[1,2,3],"y":[2,1,3]}]}'],
  ["csv", "t,v\n1,2\n2,1\n3,3"],
  ["tsv", "t\tv\n1\t2\n2\t1\n3\t3"],
  ["jcamp", "##TITLE=T\n##JCAMP-DX=4.24\n##DATA TYPE=INFRARED SPECTRUM\n##XUNITS=1/CM\n##YUNITS=A\n##FIRSTX=3\n##LASTX=1\n##XFACTOR=1\n##YFACTOR=1\n##NPOINTS=3\n##XYDATA=(X++(Y..Y))\n3 2 1 3\n##END="],
  ["sysml", "part def Vehicle; part def Engine;"],
  ["modelica", "model M A a; B b; equation connect(a.p, b.n); end M;"],
  ["scxml", '<scxml xmlns="http://www.w3.org/2005/07/scxml"><state id="a"><transition event="go" target="b"/></state><state id="b"><state id="c"/></state></scxml>'],
  ["cmmn", '<definitions xmlns="http://www.omg.org/spec/CMMN/20151109/MODEL"><case><casePlanModel name="Plan"><planItem id="a" definitionRef="t"/><planItem id="b" definitionRef="s"><entryCriterion sentryRef="y"/></planItem><task id="t" name="Work"/><stage id="s"><planItem definitionRef="t"/></stage><sentry id="y"><planItemOnPart sourceRef="a"><standardEvent>complete</standardEvent></planItemOnPart></sentry></casePlanModel></case></definitions>'],
  ["bpmn", '<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process><task id="a" name="A"/><endEvent id="e"/><sequenceFlow sourceRef="a" targetRef="e"/></process></definitions>'],
  ["touchstone", "# GHz S MA R 50\n1 0.5 10\n2 0.4 20\n3 0.2 40"],
  ["newick", "((A:1,B:2):1,C:4);"],
  ["dxf", "0\nSECTION\n2\nENTITIES\n0\nCIRCLE\n10\n0\n20\n0\n40\n5\n0\nLINE\n10\n-5\n20\n0\n11\n5\n21\n0\n0\nENDSEC\n0\nEOF\n"],
  ["dmn", '<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/"><decision id="d" name="D"><decisionTable><output name="o"/><rule><outputEntry><text>1 + 1</text></outputEntry></rule></decisionTable></decision></definitions>'],
  ["mathml", '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mfrac><mi>a</mi><mn>2</mn></mfrac><mo>+</mo><msqrt><mi>x</mi></msqrt></math>'],
  ["graphml", '<graphml xmlns="http://graphml.graphdrawing.org/xmlns"><graph edgedefault="directed"><node id="a"/><node id="b"/><edge source="a" target="b"/></graph></graphml>'],
  ["gexf", '<gexf xmlns="http://gexf.net/1.3"><graph><nodes><node id="a" label="A"/><node id="b" label="B"/></nodes><edges><edge source="a" target="b"/></edges></graph></gexf>'],
  ["geojson", '{"type":"LineString","coordinates":[[0,0],[10,5],[20,0]]}'],
  ["wkt", "LINESTRING (0 0, 10 5, 20 0)"],
  ["gpx", '<gpx xmlns="http://www.topografix.com/GPX/1/1"><rte><rtept lat="0" lon="0"/><rtept lat="5" lon="10"/><rtept lat="0" lon="20"/></rte></gpx>'],
  ["wavedrom", '{"signal":[{"name":"clk","wave":"p..."},{"name":"d","wave":"01.0"}]}'],
  ["vcd", "$var wire 1 ! clk $end $var wire 4 # d $end $enddefinitions $end #0 0! b0 # #5 1! b1010 # #10 0!"],
  ["mermaid", "classDiagram\nclass Animal\nclass Dog\nAnimal <|-- Dog"],
];

function sizeOf(format: "webp" | "jpeg", bytes: Uint8Array): PixelSize {
  return format === "webp" ? webpSize(bytes) : jpegSize(bytes);
}

function expectSignature(format: "webp" | "jpeg", bytes: Uint8Array): void {
  expect({ format, ok: format === "webp" ? isWebp(bytes) : isJpeg(bytes) }).toEqual({ format, ok: true });
}

const req = (r: RenderRequest): Parameters<typeof render>[0] => r as Parameters<typeof render>[0];

describe.skipIf(!haveBrowser)("webp and jpeg through the browser stage", () => {
  for (const [type, source] of SVG_SOURCES) {
    test(
      `${type} gives a webp and a jpeg with the pixel size of its png`,
      async () => {
        const png = pngSize((await render(req({ type, source, format: "png", options: { scale: 2 } }), CONFIG)).bytes);
        for (const format of FORMATS) {
          const out = await render(req({ type, source, format, options: { scale: 2 } }), CONFIG);
          expectSignature(format, out.bytes);
          expect(out.mime).toBe(MIME[format]);
          expect(out.backend).toEndWith("browser/chromium");
          const size = sizeOf(format, out.bytes);
          expect(Math.abs(size.width - png.width)).toBeLessThanOrEqual(1);
          expect(Math.abs(size.height - png.height)).toBeLessThanOrEqual(1);
        }
      },
      3 * TEST_MS,
    );
  }

  test(
    "a mermaid type of the browser gives both formats on one page",
    async () => {
      const source = "flowchart LR\n  A[Start] --> B[End]";
      const png = pngSize((await render({ type: "mermaid", source, format: "png" }, CONFIG)).bytes);
      for (const format of FORMATS) {
        const out = await render({ type: "mermaid", source, format }, CONFIG);
        expectSignature(format, out.bytes);
        expect(out.backend).toBe("mermaid/browser/chromium");
        expect(sizeOf(format, out.bytes)).toEqual(png);
      }
    },
    3 * TEST_MS,
  );

  test(
    "a native mermaid diagram names the native backend",
    async () => {
      const out = await render({ type: "mermaid", source: "classDiagram\nclass A", format: "webp" }, CONFIG);
      expect(out.backend).toBe("mermaid/native+browser/chromium");
    },
    TEST_MS,
  );

  test(
    "html gives both formats at the requested device pixels, and of one element",
    async () => {
      const html = '<!DOCTYPE html><html><body style="margin:0"><div id="box" style="width:120px;height:40px;background:#c00"></div></body></html>';
      for (const format of FORMATS) {
        const page = await render({ type: "html", source: html, format, options: { width: 300, height: 200, scale: 2 } }, CONFIG);
        expectSignature(format, page.bytes);
        expect(page.mime).toBe(MIME[format]);
        expect(sizeOf(format, page.bytes)).toEqual({ width: 600, height: 400 });
        const box = await render({ type: "html", source: html, format, options: { selector: "#box", scale: 2 } }, CONFIG);
        expect(sizeOf(format, box.bytes)).toEqual({ width: 240, height: 80 });
      }
    },
    4 * TEST_MS,
  );

  test(
    "a model gives both formats at the requested size",
    async () => {
      for (const format of FORMATS) {
        const out = await render({ type: "brep", source: BREP, format, options: { width: 320, height: 240, quality: 80 } }, CONFIG);
        expectSignature(format, out.bytes);
        expect(sizeOf(format, out.bytes)).toEqual({ width: 320, height: 240 });
      }
      const cad = await render({ type: "cad", source: '{"version":1,"model":{"type":"cube","size":10}}', format: "jpeg", options: { width: 200, height: 150 } }, CONFIG);
      expectSignature("jpeg", cad.bytes);
      expect(jpegSize(cad.bytes)).toEqual({ width: 200, height: 150 });
    },
    3 * TEST_MS,
  );

  test(
    "a mesh file gives both formats: stl to webp and glb to jpeg",
    async () => {
      const stl = await render({ type: "stl", source: binaryStl(boxTriangles([10, 20, 30])), format: "webp", options: { width: 320, height: 240 } }, CONFIG);
      expectSignature("webp", stl.bytes);
      expect(stl.mime).toBe("image/webp");
      expect(webpSize(stl.bytes)).toEqual({ width: 320, height: 240 });
      const glb = await render({ type: "glb", source: boxGlb(), format: "jpeg", options: { width: 200, height: 150, scale: 2 } }, CONFIG);
      expectSignature("jpeg", glb.bytes);
      expect(jpegSize(glb.bytes)).toEqual({ width: 400, height: 300 });
    },
    3 * TEST_MS,
  );

  test(
    "a lower quality gives a smaller file, and the default is not the lowest",
    async () => {
      const source = SVG_SOURCES[0]![1];
      for (const format of FORMATS) {
        const low = await render({ type: "dot", source, format, options: { quality: 5, scale: 3 } }, CONFIG);
        const high = await render({ type: "dot", source, format, options: { quality: 95, scale: 3 } }, CONFIG);
        const normal = await render({ type: "dot", source, format, options: { scale: 3 } }, CONFIG);
        expect(low.bytes.length).toBeLessThan(high.bytes.length);
        expect(normal.bytes.length).toBeGreaterThan(low.bytes.length);
        expect(normal.bytes.length).toBeLessThanOrEqual(high.bytes.length);
      }
    },
    6 * TEST_MS,
  );

  test(
    "the limits of the formats reject before the capture",
    async () => {
      // A diagram box of 16400 by 20 CSS pixels: longer than a WebP side, inside each other limit.
      const wide = `{"data":[{"x":[1,2],"y":[1,2]}],"layout":{"width":16400,"height":100}}`;
      const probe = await rejectionOf(render({ type: "plot", source: wide, format: "webp" }, CONFIG));
      expect(probe.code).toBe("E_LIMIT");
      expect(probe.message).toContain("16383");
      const page = await rejectionOf(render({ type: "html", source: "<p>x</p>", format: "webp", options: { width: 16384, height: 10 } }, CONFIG));
      expect(page.code).toBe("E_LIMIT");
      const memory = await rejectionOf(
        render({ type: "html", source: "<p>x</p>", format: "jpeg", options: { width: 4096, height: 4096 } }, { ...CONFIG, maxMemoryMb: 32 }),
      );
      expect(memory.code).toBe("E_LIMIT");
      expect(memory.message).toContain("bytes of pixels");
      const none = await rejectionOf(render({ type: "math", source: "x", format: "jpeg", options: { scale: 0.001 } }, CONFIG));
      expect(none.code).toBe("E_INPUT");
      expect(none.message).toContain("scale");
    },
    3 * TEST_MS,
  );

  test(
    "renderAll renders browser pairs side by side, and one failure stays with its request",
    async () => {
      const dot = "digraph { a -> b }";
      const out = await renderAll(
        [
          { type: "dot", source: dot, format: "webp" },
          { type: "dot", source: "digraph {", format: "jpeg" },
          { type: "dot", source: dot, format: "jpeg" },
          { type: "html", source: "<p>x</p>", format: "png", options: { width: 100, height: 50 } },
        ],
        { ...CONFIG, batchConcurrency: 2 },
      );
      expect(out.map((item) => item.ok)).toEqual([true, false, true, true]);
      if (out[0]!.ok) expect(isWebp(out[0]!.result.bytes)).toBe(true);
      if (!out[1]!.ok) expect(out[1]!.error.code).toBe("E_INPUT");
      if (out[2]!.ok) expect(isJpeg(out[2]!.result.bytes)).toBe(true);
      if (out[3]!.ok) expect(pngSize(out[3]!.result.bytes)).toEqual({ width: 100, height: 50 });
    },
    4 * TEST_MS,
  );
});
