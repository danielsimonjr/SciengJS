import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MAX_SIDE } from "../../src/browser/input.ts";
import { checkSource } from "../../src/check/stages.ts";
import { capabilitiesWithRegistry } from "../../src/core.ts";
import { newickToTree, render as renderJson } from "../../src/newick/backend-json.ts";
import { render as renderPdf } from "../../src/newick/backend-pdf.ts";
import { render as renderSvg } from "../../src/newick/backend-svg.ts";
import { readNewick } from "../../src/newick/reader.ts";
import { renderNewickSvg } from "../../src/newick/render.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

const SOURCE = "((A:1,B:2):1,C:4);";
const NONE = { allowNetwork: "none" } as const;
/** A path with no file. A render that reaches the browser launch rejects with E_STAGE_MISSING and names this path. */
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-newick-png-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));
const LIMITS = { maxMathChars: 20000, maxChemChars: 2000, maxCadNodes: 10000, maxCadFacets: 2000000 };
const job = (format: WorkerJob["request"]["format"], source: string, options: Record<string, unknown> = {}): WorkerJob["request"] => ({
  type: "newick",
  format,
  source,
  options,
  settings: testSettings({ browser: NO_BROWSER }),
});

/** The width and the height of a PNG, from its header. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe("the newick pairs in the registry", () => {
  test("each pair is built in, and its module file exists", () => {
    const backends = { svg: "newick/svg", png: "newick/svg+raster/resvg", pdf: "newick/svg+browser/chromium", json: "newick/structure" };
    for (const [format, backend] of Object.entries(backends)) {
      const entry = DEFAULT_REGISTRY[`newick:${format}`];
      expect(entry?.backend).toBe(backend);
      expect(entry?.moduleUrl).toContain(`/newick/backend-${format}.`);
      expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
    }
    for (const format of ["webp", "jpeg"]) {
      const entry = DEFAULT_REGISTRY[`newick:${format}`];
      expect(entry?.backend).toBe("newick/svg+browser/chromium");
      expect(entry?.moduleUrl).toContain("/browser/backend-svg-image.");
    }
  });

  test("svg, png and json need the newick stage and are ready, and webp, jpeg and pdf need the browser stage", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    const of = (format: string) => caps.find((c) => c.type === "newick" && c.format === format);
    for (const format of ["svg", "png", "json"]) expect(of(format)).toMatchObject({ stage: "newick", ready: true });
    for (const format of ["webp", "jpeg", "pdf"]) expect(of(format)).toMatchObject({ stage: "browser", ready: false });
  });
});

describe("newick through render", () => {
  test("svg is the rectangular drawing of the stage, with the mime type and the backend name", async () => {
    const result = await renderIsolated({ type: "newick", source: SOURCE, format: "svg" }, NONE);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("newick/svg");
    expect(new TextDecoder().decode(result.bytes)).toBe(renderNewickSvg(SOURCE, "rectangular").svg);
    expect(result.warnings).toEqual([]);
  });

  test("the option layout selects the drawing", async () => {
    const cladogram = await renderIsolated({ type: "newick", source: SOURCE, format: "svg", options: { layout: "cladogram" } }, NONE);
    expect(new TextDecoder().decode(cladogram.bytes)).toBe(renderNewickSvg(SOURCE, "cladogram").svg);
    const rectangular = await renderIsolated({ type: "newick", source: SOURCE, format: "svg", options: { layout: "rectangular" } }, NONE);
    expect(new TextDecoder().decode(rectangular.bytes)).toBe(renderNewickSvg(SOURCE, "rectangular").svg);
    expect(renderNewickSvg(SOURCE, "cladogram").svg).not.toBe(renderNewickSvg(SOURCE, "rectangular").svg);
  });

  test("the warnings of the layout come through the worker", async () => {
    const result = await renderIsolated({ type: "newick", source: "((A:1,B),C:-2);", format: "svg" }, NONE);
    expect(result.warnings).toEqual(["branches with no length: 2; each of them counts as 0", "branches with a negative length: 1; each of them draws as 0"]);
  });

  test("png has the size of the drawing, the option scale multiplies it, and the option layout applies", async () => {
    const one = await renderIsolated({ type: "newick", source: SOURCE, format: "png" }, { ...NONE, assetsUrl: ASSETS });
    expect([...one.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(one.backend).toBe("newick/svg+raster/resvg");
    expect(pngSize(one.bytes)).toEqual({ width: 513, height: 104 });
    const two = await renderIsolated({ type: "newick", source: SOURCE, format: "png", options: { scale: 2, layout: "cladogram" } }, { ...NONE, assetsUrl: ASSETS });
    // The cladogram has no scale bar: 74 high.
    expect(pngSize(two.bytes)).toEqual({ width: 1026, height: 148 });
  });

  test("png keeps the warnings of the layout", async () => {
    const result = await renderIsolated({ type: "newick", source: "(A:-1,B:1);", format: "png" }, { ...NONE, assetsUrl: ASSETS });
    expect(result.warnings).toEqual(["branches with a negative length: 1; each of them draws as 0"]);
  });

  test("an option that the pair does not take, and a bad value, reject with E_INPUT", async () => {
    const cases = [
      ["svg", { scale: 2 }],
      ["pdf", { scale: 2 }],
      ["png", { scale: 0 }],
      ["svg", { layout: "radial" }],
      ["png", { layout: 1 }],
      ["pdf", { layout: "radial" }],
      ["json", { layout: "cladogram" }],
      ["webp", { layout: "radial" }],
      ["jpeg", { quality: 0 }],
    ] as const;
    for (const [format, options] of cases) {
      const err = await rejectionOf(renderIsolated({ type: "newick", source: SOURCE, format, options }, { ...NONE, assetsUrl: ASSETS, browser: NO_BROWSER }));
      expect([format, err.code]).toEqual([format, "E_INPUT"]);
    }
    const err = await rejectionOf(renderIsolated({ type: "newick", source: SOURCE, format: "svg", options: { layout: "radial" } }, NONE));
    expect(err.message).toBe("option layout must be rectangular or cladogram");
  });

  test("a fault of the source keeps its code, its message and its position through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "newick", source: "(A,\n B C);", format: "png" }, { ...NONE, assetsUrl: ASSETS }));
    expect([err.code, err.message, err.line, err.column]).toEqual(["E_INPUT", 'line 2: unexpected "C" after a node; a ",", a ")" or a ";" must follow', 2, 4]);
  });

  test("a source over a limit rejects with E_LIMIT for each output", async () => {
    const deep = "(".repeat(100000) + "A;";
    for (const format of ["svg", "png", "json", "pdf", "webp"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "newick", source: deep, format }, { ...NONE, assetsUrl: ASSETS, browser: NO_BROWSER }));
      expect([format, err.code, err.message]).toEqual([format, "E_LIMIT", "the Newick tree nests deeper than 256 levels"]);
    }
  });

  test("pdf, webp and jpeg with no browser path reject with E_STAGE_MISSING", async () => {
    for (const format of ["pdf", "webp", "jpeg"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "newick", source: SOURCE, format }, NONE));
      expect([format, err.code]).toEqual([format, "E_STAGE_MISSING"]);
    }
  });

  test.skipIf(!haveBrowser)("pdf has the pdf signature", async () => {
    const result = await renderIsolated({ type: "newick", source: SOURCE, format: "pdf", options: { layout: "cladogram" } }, { ...NONE, browser: BROWSER });
    expect(new TextDecoder().decode(result.bytes.slice(0, 5))).toBe("%PDF-");
    expect(result.backend).toBe("newick/svg+browser/chromium");
  }, 60000);
});

describe("the newick svg and pdf backends", () => {
  test("the svg backend reads the option layout and ignores no bad value", async () => {
    const out = await renderSvg(job("svg", SOURCE, { layout: "cladogram" }));
    expect(new TextDecoder().decode(out.bytes)).toBe(renderNewickSvg(SOURCE, "cladogram").svg);
    expect((await rejectionOf(renderSvg(job("svg", SOURCE, { layout: "x" })))).code).toBe("E_INPUT");
  });

  const leaves = (count: number): string => "(" + Array.from({ length: count }, (_, index) => `t${index}:1`).join(",") + ");";

  test("a drawing higher than the page limit rejects with E_LIMIT before the browser starts", async () => {
    // 908 rows of 18 are 16344 high. With the margins and the scale bar: 16394.
    const err = await rejectionOf(renderPdf(job("pdf", leaves(908))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`the pdf page of a tree is at most ${MAX_SIDE} CSS pixels on each side; this drawing has width 534 and height 16394`);
  });

  test("a drawing at the page limit goes to the browser stage, and the option layout applies", async () => {
    // 907 rows: 16376 high with the scale bar.
    expect((await rejectionOf(renderPdf(job("pdf", leaves(907))))).code).toBe("E_STAGE_MISSING");
    // The cladogram has no scale bar, so 908 rows are 16364 high.
    expect((await rejectionOf(renderPdf(job("pdf", leaves(908), { layout: "cladogram" })))).code).toBe("E_STAGE_MISSING");
  });

  test("a drawing wider than the page limit does not exist: the longest name ends at 2298", async () => {
    const source = `(A:1,${"n".repeat(256)}:2);`;
    expect(renderNewickSvg(source, "rectangular").width).toBe(490 + 6 + 256 * 7 + 10);
    expect((await rejectionOf(renderPdf(job("pdf", source)))).code).toBe("E_STAGE_MISSING");
  });

  test("a bad source rejects with E_INPUT before the browser starts", async () => {
    expect((await rejectionOf(renderPdf(job("pdf", "(A,B)")))).code).toBe("E_INPUT");
  });
});

describe("newick to json", () => {
  const schema = STRUCTURE_SCHEMAS.tree as Schema;

  test("the output is the tree schema: a flat node list with the fields that the source gives", async () => {
    const out = await renderJson(job("json", "((A:0.1,'B b':-0.2)95:0.3,C_c)root:1;"));
    const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
    expect(text.startsWith('{\n  "schema": "tree",\n  "version": 1,\n  "source": "newick",\n  "nodes": [')).toBe(true);
    expect(text.endsWith("}\n")).toBe(true);
    const value = JSON.parse(text) as unknown;
    expect(value).toEqual({
      schema: "tree",
      version: 1,
      source: "newick",
      nodes: [
        { name: "root", length: 1, children: [1, 4] },
        { length: 0.3, support: 95, children: [2, 3] },
        { name: "A", length: 0.1 },
        { name: "B b", length: -0.2 },
        { name: "C c" },
      ],
    });
    expect(validate(schema, value)).toEqual([]);
    expect(undeclaredFields(schema, value)).toEqual([]);
    expect(out.warnings).toEqual([]);
  });

  test("the shipped schema file is the schema of the root export, and it rejects a bad output", () => {
    const file = JSON.parse(readFileSync(fileURLToPath(new URL("../../src/structure/schemas/tree.schema.json", import.meta.url)), "utf8")) as Schema;
    expect(file).toEqual(schema);
    const good = newickToTree(readNewick("(A,B);"));
    expect(validate(schema, good)).toEqual([]);
    expect(validate(schema, { ...good, schema: "graph" })).not.toEqual([]);
    expect(validate(schema, { ...good, version: 2 })).not.toEqual([]);
    expect(validate(schema, { ...good, source: "dot" })).not.toEqual([]);
    expect(validate(schema, { ...good, nodes: [] })).not.toEqual([]);
    expect(validate(schema, { ...good, nodes: [{ name: 1 }] })).not.toEqual([]);
    expect(validate(schema, { ...good, nodes: [{ length: "1" }] })).not.toEqual([]);
    expect(validate(schema, { ...good, nodes: [{ support: "1" }] })).not.toEqual([]);
    expect(validate(schema, { ...good, nodes: [{ children: [0] }] })).not.toEqual([]);
    expect(validate(schema, { ...good, nodes: [{ children: [] }] })).not.toEqual([]);
    expect(validate(schema, { ...good, nodes: [{ children: [1.5] }] })).not.toEqual([]);
    const { nodes: _nodes, ...rest } = good;
    expect(validate(schema, rest)).not.toEqual([]);
  });

  test("the output gives no warning for a length and takes the tree as the drawing does", async () => {
    const out = await renderJson(job("json", "((A:1,B),C:-2);"));
    expect(out.warnings).toEqual([]);
    expect((await rejectionOf(renderJson(job("json", "(A,B)")))).message).toBe('line 1: the tree does not end with ";"');
  });

  test("a name with a character that XML forbids shows U+FFFD and gives the warning", async () => {
    const out = await renderJson(job("json", "('a\u0001b',C);"));
    expect((JSON.parse(new TextDecoder().decode(out.bytes)) as { nodes: { name?: string }[] }).nodes[1]?.name).toBe("a\uFFFDb");
    expect(out.warnings).toEqual(["each character outside the XML 1.0 range is shown as U+FFFD"]);
  });

  test("through render, the output has the json mime type and the backend name", async () => {
    const result = await renderIsolated({ type: "newick", source: SOURCE, format: "json" }, NONE);
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("newick/structure");
    expect((JSON.parse(new TextDecoder().decode(result.bytes)) as { nodes: unknown[] }).nodes.length).toBe(5);
  });

  test("the largest tree gives an output of each node, with no deep nesting", async () => {
    const chains = "(" + Array.from({ length: 1599 }, () => "((((A))))").join(",") + ");";
    const out = await renderJson(job("json", chains));
    expect((JSON.parse(new TextDecoder().decode(out.bytes)) as { nodes: unknown[] }).nodes.length).toBe(7996);
  });
});

describe("newick: the check runs the reader and gives the position of the fault", () => {
  test("a good source gives an empty list, also when the layout gives a warning", async () => {
    expect(await checkSource("newick", SOURCE, LIMITS)).toEqual([]);
    expect(await checkSource("newick", "((A:1,B),C:-2);", LIMITS)).toEqual([]);
  });

  test("a fault gives one error diagnostic with its line and its column", async () => {
    expect(await checkSource("newick", "(A:1,\n  B:x);", LIMITS)).toEqual([
      { code: "E_INPUT", severity: "error", message: 'line 2: a ":" needs a branch length, a decimal number', line: 2, column: 5 },
    ]);
    expect(await checkSource("newick", "(A,B);\n(C,D);", LIMITS)).toEqual([
      { code: "E_INPUT", severity: "error", message: 'line 2: text after the ";" of the tree; a source holds one tree', line: 2, column: 1 },
    ]);
  });

  test("a source over a limit gives one E_LIMIT diagnostic", async () => {
    expect(await checkSource("newick", "(".repeat(300) + "A;", LIMITS)).toEqual([
      { code: "E_LIMIT", limit: "maxNesting", severity: "error", message: "the Newick tree nests deeper than 256 levels", line: 1, column: 257 },
    ]);
  });
});
