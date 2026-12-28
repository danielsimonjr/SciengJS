import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MAX_SIDE } from "../../src/browser/input.ts";
import { capabilitiesWithRegistry, checkWithDeps } from "../../src/core.ts";
import type { CheckRequest } from "../../src/index.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import { render as renderJson } from "../../src/vcd/backend-json.ts";
import { render as renderPdf } from "../../src/vcd/backend-pdf.ts";
import { render as renderSvg } from "../../src/vcd/backend-svg.ts";
import { readVcdOptions, renderVcdSvg } from "../../src/vcd/render.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("../corpus/vcd/", import.meta.url));
const SOURCE = "$timescale 1ns $end\n$scope module top $end\n$var wire 1 ! clk $end\n$var wire 8 \" bus [7:0] $end\n$upscope $end\n$enddefinitions $end\n#0 0! b0 \"\n#5 1!\n#10 0! b10100101 \"\n#15 1!\n#20 0!\n";
const NONE = { allowNetwork: "none" } as const;
/** A path with no file. A render that reaches the browser launch rejects with E_STAGE_MISSING and names this path. */
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-vcd-png-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));

/** The width and the height of a PNG, from its header. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

const job = (format: WorkerJob["request"]["format"], source: string, options: Record<string, unknown> = {}): WorkerJob["request"] => ({
  type: "vcd",
  format,
  source,
  options,
  settings: testSettings({ browser: NO_BROWSER }),
});

describe("the vcd pairs in the registry", () => {
  test("each pair is built in, and its module file exists", () => {
    const backends = {
      svg: ["wavedrom/vcd", "/vcd/backend-svg."],
      png: ["wavedrom/vcd+raster/resvg", "/vcd/backend-png."],
      pdf: ["wavedrom/vcd+browser/chromium", "/vcd/backend-pdf."],
      json: ["wavedrom/vcd+structure", "/vcd/backend-json."],
      webp: ["wavedrom/vcd+browser/chromium", "/browser/backend-svg-image."],
      jpeg: ["wavedrom/vcd+browser/chromium", "/browser/backend-svg-image."],
    };
    for (const [format, [backend, file]] of Object.entries(backends)) {
      const entry = DEFAULT_REGISTRY[`vcd:${format}`];
      expect(entry?.backend).toBe(backend!);
      expect(entry?.moduleUrl).toContain(file!);
      expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
    }
  });

  test("svg, png and json need the wavedrom stage and are ready, and pdf, webp and jpeg need the browser stage", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    const of = (format: string) => caps.find((c) => c.type === "vcd" && c.format === format);
    for (const format of ["svg", "png", "json"]) expect(of(format)).toMatchObject({ stage: "wavedrom", ready: true });
    for (const format of ["pdf", "webp", "jpeg"]) expect(of(format)).toMatchObject({ stage: "browser", ready: false });
  });

  test("each pair takes the four options of the window, and the image pairs take their own options also", () => {
    const table = OPTION_TABLE as Record<string, Record<string, unknown>>;
    for (const format of ["svg", "pdf", "json"]) expect(Object.keys(table[`vcd:${format}`]!)).toEqual(["signals", "from", "to", "step"]);
    expect(Object.keys(table["vcd:png"]!)).toEqual(["signals", "from", "to", "step", "scale"]);
    for (const format of ["webp", "jpeg"]) expect(Object.keys(table[`vcd:${format}`]!)).toEqual(["signals", "from", "to", "step", "scale", "quality"]);
    expect(table["vcd:svg"]).toMatchObject({
      signals: { kind: "string", minLength: 1, maxLength: 16384 },
      from: { kind: "number", integer: true, min: 0, max: Number.MAX_SAFE_INTEGER },
      to: { kind: "number", integer: true, min: 1, max: Number.MAX_SAFE_INTEGER },
      step: { kind: "number", integer: true, min: 1, max: Number.MAX_SAFE_INTEGER },
    });
  });
});

describe("the options of a vcd render", () => {
  test("the reader of the options takes the four names and drops each other name", () => {
    expect(readVcdOptions({})).toStrictEqual({});
    expect(readVcdOptions({ step: 4 })).toStrictEqual({ step: 4 });
    expect(readVcdOptions({ signals: "a,b", from: 1, to: 9, step: 2, scale: 3, quality: 50 })).toEqual({ signals: "a,b", from: 1, to: 9, step: 2 });
    expect(readVcdOptions({ signals: undefined, from: undefined })).toEqual({});
  });

  test("a value of the wrong kind rejects with E_INPUT", () => {
    expect(rejection(() => readVcdOptions({ signals: 5 }))).toMatchObject({ code: "E_INPUT", message: "option signals must be a string" });
    for (const name of ["from", "to", "step"]) {
      for (const value of ["1", 1.5, -1, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53]) {
        expect(rejection(() => readVcdOptions({ [name]: value }))).toMatchObject({ code: "E_INPUT", message: `option ${name} must be a whole number from ${name === "from" ? 0 : 1} to 9007199254740991` });
      }
    }
    expect(rejection(() => readVcdOptions({ to: 0 })).code).toBe("E_INPUT");
    expect(rejection(() => readVcdOptions({ step: 0 })).code).toBe("E_INPUT");
    expect(readVcdOptions({ from: 0, to: 1, step: 1 })).toEqual({ from: 0, to: 1, step: 1 });
    expect(readVcdOptions({ to: Number.MAX_SAFE_INTEGER })).toEqual({ to: Number.MAX_SAFE_INTEGER });
  });
});

describe("vcd through render", () => {
  test("svg is the drawing of the stage, with the mime type and the backend name", async () => {
    const result = await renderIsolated({ type: "vcd", source: SOURCE, format: "svg" }, NONE);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("wavedrom/vcd");
    const svg = new TextDecoder().decode(result.bytes);
    expect(svg).toBe(renderVcdSvg(SOURCE, {}).svg);
    expect(svg).toContain(">clk</text>");
    expect(svg).toContain(">bus[7:0]</text>");
    expect(svg).toContain(">a5</text>");
    expect(result.warnings).toEqual([]);
  });

  test("the options select the signals and the window", async () => {
    const options = { signals: "top.bus", from: 5, to: 15, step: 5 };
    const result = await renderIsolated({ type: "vcd", source: SOURCE, format: "svg", options }, NONE);
    const svg = new TextDecoder().decode(result.bytes);
    expect(svg).toBe(renderVcdSvg(SOURCE, options).svg);
    expect(svg).not.toContain(">clk</text>");
    expect(svg).not.toBe(renderVcdSvg(SOURCE, {}).svg);
    // 10 margin, 8 characters of 7.5, 10 gap, 2 columns of 40, 10 margin: 170 wide. 1 row: 60 high.
    expect(svg).toContain('width="170" height="60"');
  });

  test("the warnings of the reader and of the sampling come through the worker", async () => {
    const result = await renderIsolated({ type: "vcd", source: SOURCE, format: "svg", options: { signals: "clk", step: 20 } }, NONE);
    expect(result.warnings).toEqual(["signal top.clk: 2 or more changes in one cell, first in the cell at time 0; a smaller step shows each value"]);
  });

  test("png has the size of the diagram, and the option scale multiplies it", async () => {
    const one = await renderIsolated({ type: "vcd", source: SOURCE, format: "png" }, { ...NONE, assetsUrl: ASSETS });
    expect([...one.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(one.backend).toBe("wavedrom/vcd+raster/resvg");
    // 10 margin, 8 characters of 7.5, 10 gap, 5 columns of 40, 10 margin: 290 wide. 2 rows: 100 high.
    expect(pngSize(one.bytes)).toEqual({ width: 290, height: 100 });
    const two = await renderIsolated({ type: "vcd", source: SOURCE, format: "png", options: { scale: 2, to: 10 } }, { ...NONE, assetsUrl: ASSETS });
    expect(pngSize(two.bytes)).toEqual({ width: 340, height: 200 });
  });

  test("an option that the pair does not take, and a value of the wrong kind, reject with E_INPUT", async () => {
    const cases = [
      ["svg", { scale: 2 }],
      ["pdf", { scale: 2 }],
      ["json", { quality: 50 }],
      ["png", { lenient: true }],
      ["svg", { from: -1 }],
      ["svg", { from: 1.5 }],
      ["svg", { to: 0 }],
      ["svg", { step: 0 }],
      ["svg", { step: "5" }],
      ["svg", { signals: "" }],
      ["svg", { signals: 5 }],
      ["svg", { signals: "a".repeat(16385) }],
    ] as const;
    for (const [format, options] of cases) {
      const err = await rejectionOf(renderIsolated({ type: "vcd", source: SOURCE, format, options }, { ...NONE, assetsUrl: ASSETS, browser: NO_BROWSER }));
      expect({ options, code: err.code }).toEqual({ options, code: "E_INPUT" });
    }
  });

  test("a fault of the source keeps its code, its message and its position through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "vcd", source: SOURCE + "#30\n  U!\n", format: "png" }, { ...NONE, assetsUrl: ASSETS }));
    expect({ code: err.code, message: err.message, line: err.line, column: err.column }).toEqual({
      code: "E_INPUT",
      message: 'line 13: the word "U!" is not a time, a value change or a dump command',
      line: 13,
      column: 3,
    });
    const limit = await rejectionOf(renderIsolated({ type: "vcd", source: SOURCE, format: "svg", options: { to: 1000, step: 1 } }, NONE));
    expect(limit.code).toBe("E_LIMIT");
  });

  test("pdf, webp and jpeg with no browser path reject with E_STAGE_MISSING", async () => {
    for (const format of ["pdf", "webp", "jpeg"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "vcd", source: SOURCE, format }, NONE));
      expect(err.code).toBe("E_STAGE_MISSING");
      expect(err.message).toContain("SCIENG_BROWSER");
    }
  });

  test.skipIf(!haveBrowser)("pdf has the pdf signature", async () => {
    const result = await renderIsolated({ type: "vcd", source: SOURCE, format: "pdf", options: { signals: "clk" } }, { ...NONE, browser: BROWSER });
    expect(new TextDecoder().decode(result.bytes.slice(0, 5))).toBe("%PDF-");
    expect(result.backend).toBe("wavedrom/vcd+browser/chromium");
  }, 60000);
});

describe("the vcd backends", () => {
  test("the svg backend reads a byte source as UTF-8", async () => {
    const out = await renderSvg(job("svg", SOURCE));
    const bytes = await renderSvg({ ...job("svg", SOURCE), source: new TextEncoder().encode(SOURCE) });
    expect(new TextDecoder().decode(bytes.bytes)).toBe(new TextDecoder().decode(out.bytes));
  });

  test("a name with a character that XML forbids becomes U+FFFD with one warning", async () => {
    const out = await renderSvg(job("svg", "$var wire 1 ! a\u0001b $end $enddefinitions $end #0 1!"));
    const svg = new TextDecoder().decode(out.bytes);
    expect(svg).toContain(">a\uFFFDb</text>");
    expect(out.warnings).toHaveLength(1);
    expect(out.warnings?.[0]).toContain("U+FFFD");
  });

  test("a pdf of a diagram wider than the page limit rejects with E_LIMIT before the browser starts", async () => {
    // 410 columns of 40 are 16400 wide. With the margins, the name of 1 character and the gap: 16437.5.
    const source = "$var wire 1 ! a $end $enddefinitions $end #0 0! #409";
    const err = await rejectionOf(renderPdf(job("pdf", source, { to: 410, step: 1 })));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`the pdf page of a timing diagram is at most ${MAX_SIDE} CSS pixels on each side; this diagram has width 16437.5 and height 60`);
    expect((await rejectionOf(renderPdf(job("pdf", source, { to: 408, step: 1 })))).code).toBe("E_STAGE_MISSING");
    expect((await rejectionOf(renderPdf(job("pdf", "not a dump")))).code).toBe("E_INPUT");
  });
});

describe("vcd to json", () => {
  const schema = STRUCTURE_SCHEMAS.waveform as Schema;

  async function structure(source: string, options: Record<string, unknown> = {}): Promise<{ value: Record<string, unknown>; warnings: string[] }> {
    const out = await renderJson(job("json", source, options));
    const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
    expect(text.startsWith('{\n  "schema": "waveform",\n  "version": 1,\n  "source": "vcd",\n')).toBe(true);
    expect(text.endsWith("}\n")).toBe(true);
    const value = JSON.parse(text) as Record<string, unknown>;
    expect(validate(schema, value)).toEqual([]);
    expect(undeclaredFields(schema, value)).toEqual([]);
    return { value, warnings: out.warnings ?? [] };
  }

  test("the schema file is the schema of the package", () => {
    const file = JSON.parse(readFileSync(join(import.meta.dir, "..", "..", "src", "structure", "schemas", "waveform.schema.json"), "utf8")) as Schema;
    expect(schema).toEqual(file);
    expect(Object.keys(STRUCTURE_SCHEMAS)).toEqual(["graph", "yaml", "mdz", "lean", "sequence", "plot", "solid", "tree", "records", "waveform", "fits", "cdf", "las", "ply", "dicom", "dataset", "map", "decision", "molecule", "drawing"]);
  });

  test("gives the timescale, the scope tree, the variables, the window and the signals", async () => {
    const { value, warnings } = await structure(SOURCE);
    expect(warnings).toEqual([]);
    expect(value).toEqual({
      schema: "waveform",
      version: 1,
      source: "vcd",
      timescale: { value: 1, unit: "ns" },
      start: 0,
      end: 20,
      scopes: [{ name: "top", kind: "module", line: 2 }],
      variables: [
        { name: "clk", type: "wire", size: 1, code: "!", scope: 0, path: "top.clk", line: 3 },
        { name: "bus", type: "wire", size: 8, code: '"', range: "[7:0]", scope: 0, path: "top.bus", line: 4 },
      ],
      window: { from: 0, to: 25, step: 5 },
      signals: [
        { name: "clk", path: "top.clk", size: 1, wave: "01010" },
        { name: "bus[7:0]", path: "top.bus", size: 8, wave: "=.=..", data: ["00", "a5"] },
      ],
    });
  });

  test("a dump with no timescale has no field timescale, and the options select the window", async () => {
    const { value, warnings } = await structure("$var wire 1 ! a $end $enddefinitions $end #0 0! #1 1! #2 0! #9", { step: 3, to: 9 });
    expect(Object.hasOwn(value, "timescale")).toBe(false);
    // With no option signals, the output has no field selection.
    expect(Object.hasOwn(value, "selection")).toBe(false);
    expect(value).toMatchObject({ start: 0, end: 9, scopes: [], window: { from: 0, to: 9, step: 3 }, signals: [{ name: "a", path: "a", size: 1, wave: "0.." }] });
    expect((value.variables as Record<string, unknown>[])[0]).toEqual({ name: "a", type: "wire", size: 1, code: "!", path: "a", line: 1 });
    expect(warnings).toEqual(["signal a: 2 or more changes in one cell, first in the cell at time 0; a smaller step shows each value"]);
  });

  test("the option signals gives the field selection: each item, with no white space at its ends, in the order of the option", async () => {
    const source = "$scope module top $end $var wire 1 ! a $end $var wire 1 \" b $end $upscope $end $enddefinitions $end #0 0! 1\" #4";
    const { value } = await structure(source, { signals: " top.b ,a" });
    expect(value.selection).toEqual(["top.b", "a"]);
    expect((value.signals as { path: string }[]).map((signal) => signal.path)).toEqual(["top.b", "top.a"]);
  });

  test("the corpus source with nested scopes gives the flat scope list with the parents", async () => {
    const { value } = await structure(readFileSync(join(CORPUS, "scopes.vcd"), "utf8"));
    expect(value.scopes).toEqual([
      { name: "soc", kind: "module", line: 3 },
      { name: "cpu", kind: "module", parent: 0, line: 5 },
      { name: "fetch", kind: "begin", parent: 1, line: 8 },
      { name: "<report&log>", kind: "task", parent: 1, line: 11 },
      { name: "uart", kind: "module", parent: 0, line: 15 },
    ]);
    expect((value.variables as { path: string; scope?: number }[]).map((v) => [v.path, v.scope])).toEqual([
      ["top_level", undefined],
      ["soc.clk", 0],
      ["soc.cpu.clk", 1],
      ["soc.cpu.mode", 1],
      ["soc.cpu.fetch.valid", 2],
      ["soc.cpu.<report&log>.n<1&2", 3],
      ["soc.uart.clk", 4],
      ["soc.uart.tx", 4],
    ]);
  });

  test("the same faults as the drawing, and the warning of a forbidden character one time", async () => {
    expect((await rejectionOf(renderJson(job("json", SOURCE, { signals: "nope" })))).message).toBe('option signals: no variable has the path or the name "nope"');
    expect((await rejectionOf(renderJson(job("json", "$enddefinitions $end")))).message).toBe("the dump declares no variable that the diagram can show");
    const { value, warnings } = await structure("$var wire 1 ! a\u0001b $end $enddefinitions $end #0 1!");
    expect((value.signals as { name: string }[])[0]?.name).toBe("a\uFFFDb");
    expect(warnings).toHaveLength(1);
  });

  test("json comes through render with its mime type and its backend name", async () => {
    const result = await renderIsolated({ type: "vcd", source: SOURCE, format: "json", options: { signals: "clk" } }, NONE);
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("wavedrom/vcd+structure");
    expect((JSON.parse(new TextDecoder().decode(result.bytes)) as { signals: unknown[] }).signals).toHaveLength(1);
  });
});

describe("the check of a vcd source", () => {
  const check = (source: string) => checkWithDeps({ type: "vcd", source } as CheckRequest, {}, ISOLATED_CONFIG_DEPS);

  test("a good source gives an empty list", async () => {
    expect(await check(SOURCE)).toEqual({ diagnostics: [] });
  });

  test("a fault has its line and its column, and the warnings of the reader follow as W_STAGE", async () => {
    expect((await check(SOURCE + "#30\n  U!\n")).diagnostics).toEqual([
      { code: "E_INPUT", severity: "error", message: 'line 13: the word "U!" is not a time, a value change or a dump command', line: 13, column: 3 },
    ]);
    expect((await check("$odd $end " + SOURCE)).diagnostics).toEqual([
      { code: "W_STAGE", severity: "warning", message: "the header keyword $odd is not in the subset; the reader skips its section" },
    ]);
    expect((await check("$scope module a $end\n".repeat(33))).diagnostics).toEqual([
      { code: "E_LIMIT", limit: "unregistered", severity: "error", message: "line 33: the scopes nest deeper than 32 levels", line: 33, column: 1 },
    ]);
  });
});
