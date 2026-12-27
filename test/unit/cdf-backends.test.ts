/** The pairs of the CDF stage through the public render path: the json output, the plot outputs, the options and the check. */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHECKED_TYPES, checkSource } from "../../src/check/stages.ts";
import { cdfBytes } from "../../src/cdf/source.ts";
import { checkWithDeps, renderWithRegistry } from "../../src/core.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { PAIRS } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import { BINARY_INPUT_TYPES, INPUT_TYPES } from "../../src/types.ts";
import { buildCdf, CDF_CHAR, CDF_EPOCH, CDF_EPOCH16, CDF_INT4, CDF_INT8, CDF_REAL4, CDF_REAL8, patch64 } from "../support/cdf-files.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

type Format = "json" | "svg" | "png" | "html" | "pdf" | "webp" | "jpeg";
const render = (source: string | Uint8Array, format: Format, options: Record<string, unknown> = {}, config = {}) =>
  renderWithRegistry({ type: "cdf", source, format, options }, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
const fault = async (promise: Promise<unknown>) => {
  const err = await rejectionOf(promise);
  return `${err.code}: ${err.message}`;
};
const E0 = Date.parse("2020-03-01T10:00:00Z") + 62167219200000;
const built = buildCdf({
  encoding: 1,
  majority: "column",
  rDims: [2],
  attributes: [
    { name: "Project", entries: [{ type: CDF_CHAR, value: "a test" }, { type: CDF_INT8, value: [9007199254740993n] }] },
    { name: "Limits", entries: [{ type: CDF_REAL8, value: [Number.NaN, 2.5], entry: 3 }, { type: CDF_EPOCH16, value: [1, 2] }] },
  ],
  variables: [
    { name: "old", kind: "r", type: CDF_REAL4, records: [[1, 2], [3, 4]] },
    { name: "Epoch", type: CDF_EPOCH, records: [[E0], [E0 + 1000], [E0 + 2000]], attributes: { UNITS: { type: CDF_CHAR, value: "ms" } } },
    { name: "n<b>", type: CDF_INT4, dims: [2], records: [[1, 2], [3, 4], [5, 6]], compression: 5, attributes: { UNITS: { type: CDF_CHAR, value: "counts" }, FILLVAL: { type: CDF_INT4, value: [-1] } } },
    { name: "sparse", type: CDF_INT4, records: [[1]], sparse: 2 },
  ],
});
const LIMITS = { maxMathChars: 8000, maxChemChars: 1000, maxCadNodes: 1000, maxCadFacets: 1000 };

describe("the cdf input type", () => {
  test("the type is a byte type with nine pairs and a check", () => {
    expect(INPUT_TYPES).toContain("cdf");
    expect(BINARY_INPUT_TYPES).toContain("cdf");
    expect((CHECKED_TYPES as readonly string[]).includes("cdf")).toBe(true);
    expect(PAIRS.filter((pair) => pair.type === "cdf").map((pair) => `${pair.format}:${pair.stage}`)).toEqual(["svg:plot", "png:plot", "webp:browser", "jpeg:browser", "pdf:browser", "html:plot", "json:cdf", "scng:model", "model:model"]);
    expect(Object.fromEntries(["svg", "png", "webp", "jpeg", "pdf", "html", "json"].map((format) => [format, DEFAULT_REGISTRY[`cdf:${format}` as keyof typeof DEFAULT_REGISTRY]?.backend]))).toEqual({
      svg: "plot/svg",
      png: "plot/svg+raster/resvg",
      webp: "plot/svg+browser/chromium",
      jpeg: "plot/svg+browser/chromium",
      pdf: "plot/svg+browser/chromium",
      html: "plot/plotly",
      json: "cdf/structure",
    });
  });
  test("a text source rejects", async () => {
    expect((await rejectionOf(render("CDF", "json"))).code).toBe("E_INPUT");
    const err = rejection(() => cdfBytes("text"));
    expect([err.code, err.message]).toEqual(["E_INTERNAL", "the cdf stage got a text source"]);
    expect(cdfBytes(built.bytes)).toBe(built.bytes);
  });
});

test("a NASA CDF of version 2 with whole-file compression gives the schema and a plot", async () => {
  const bytes = new Uint8Array(readFileSync(new URL("../corpus/cdf/nasa/v2-file-huff.cdf", import.meta.url)));
  const value = JSON.parse(new TextDecoder().decode((await render(bytes, "json")).bytes));
  expect(value.format.version).toBe(2);
  expect(validate(STRUCTURE_SCHEMAS.cdf as Schema, value)).toEqual([]);
  const svg = await render(bytes, "svg", { y: "density" });
  expect(new TextDecoder().decode(svg.bytes)).toContain("density");
});

describe("cdf to json", () => {
  test("the output is the cdf schema with each variable and each attribute", async () => {
    const out = await render(built.bytes, "json");
    expect([out.mime, out.backend, out.warnings]).toEqual(["application/json", "cdf/structure", []]);
    const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
    expect(text.startsWith('{\n  "schema": "cdf",\n  "version": 1,\n  "source": "cdf",\n  "format": {')).toBe(true);
    const value = JSON.parse(text) as Record<string, unknown>;
    const schema = JSON.parse(readFileSync(join(import.meta.dir, "..", "..", "src", "structure", "schemas", "cdf.schema.json"), "utf8")) as Schema;
    expect(validate(schema, value)).toEqual([]);
    expect(undeclaredFields(schema, value)).toEqual([]);
    expect(STRUCTURE_SCHEMAS.cdf).toEqual(schema);
    expect(value).toEqual({
      schema: "cdf",
      version: 1,
      source: "cdf",
      format: { version: 3, release: 9, increment: 0 },
      encoding: "big-endian",
      majority: "column",
      attributes: [
        { name: "Project", entries: [{ entry: 0, type: "CDF_CHAR", value: "a test" }, { entry: 1, type: "CDF_INT8", value: ["9007199254740993"] }] },
        { name: "Limits", entries: [{ entry: 3, type: "CDF_REAL8", value: ["NaN", 2.5] }, { entry: 1, type: "CDF_EPOCH16", value: [1, 2] }] },
      ],
      variables: [
        { name: "old", kind: "r", number: 0, type: "CDF_REAL4", elements: 1, dims: [2], dimVarys: [true], records: 2, recordVariance: true, compression: "none", sparse: false, attributes: [] },
        { name: "Epoch", kind: "z", number: 0, type: "CDF_EPOCH", elements: 1, dims: [], dimVarys: [], records: 3, recordVariance: true, compression: "none", sparse: false, attributes: [{ name: "UNITS", type: "CDF_CHAR", value: "ms" }] },
        {
          name: "n<b>",
          kind: "z",
          number: 1,
          type: "CDF_INT4",
          elements: 1,
          dims: [2],
          dimVarys: [true],
          records: 3,
          recordVariance: true,
          compression: "gzip",
          sparse: false,
          attributes: [
            { name: "UNITS", type: "CDF_CHAR", value: "counts" },
            { name: "FILLVAL", type: "CDF_INT4", value: [-1] },
          ],
        },
        { name: "sparse", kind: "z", number: 2, type: "CDF_INT4", elements: 1, dims: [], dimVarys: [], records: 1, recordVariance: true, compression: "none", sparse: true, attributes: [] },
      ],
    });
  });
  test("a file with no variable and a little-endian file of row majority give the schema", async () => {
    const out = await render(buildCdf({ extraFlags: 4 }).bytes, "json");
    const value = JSON.parse(new TextDecoder().decode(out.bytes)) as Record<string, unknown>;
    expect([value.encoding, value.majority, value.attributes, value.variables]).toEqual(["little-endian", "row", [], []]);
    expect(validate(STRUCTURE_SCHEMAS.cdf as Schema, value)).toEqual([]);
    expect(out.warnings).toEqual(["the file has a checksum; the reader does not check it"]);
  });
  test("the pair takes no option", async () => {
    expect(await fault(render(built.bytes, "json", { y: "Epoch" }))).toContain("E_INPUT: ");
    const backend = await import("../../src/cdf/backend-json.ts");
    const request = { type: "cdf", format: "json", source: built.bytes, options: { y: "a", x: "b" }, settings: { maxMemoryMb: 64 } } as never;
    expect(await fault(backend.render(request))).toBe("E_INPUT: cdf to json takes no options; got y, x");
    expect(await fault(backend.render({ type: "cdf", format: "json", source: built.bytes, options: { y: "a" }, settings: { maxMemoryMb: 64 } } as never))).toBe("E_INPUT: cdf to json takes no options; got y");
  });
  test("the output reads no value: a damaged gzip stream gives the same output", async () => {
    const at = built.offsets.data["n<b>"]![0]! + 24;
    const bad = built.bytes.slice();
    bad.fill(0, at, at + 8);
    expect(new TextDecoder().decode((await render(bad, "json")).bytes)).toBe(new TextDecoder().decode((await render(built.bytes, "json")).bytes));
    expect(await fault(render(bad, "svg", { y: "n<b>" }))).toBe("E_INPUT: the gzip stream of the records 0 to 2 of the variable n<b> does not expand to the 24 bytes of its records");
  });
  test("a fault of the reader rejects", async () => {
    const loop = patch64(built.bytes, built.offsets.vdr.Epoch! + 12, built.offsets.vdr.Epoch!);
    const message = `E_INPUT: the zVDR at offset ${built.offsets.vdr.Epoch}: the record at offset ${built.offsets.vdr.Epoch} comes a second time; the file has a loop of records`;
    expect(await fault(render(loop, "json"))).toBe(message);
    expect(await fault(render(loop, "svg", { y: "Epoch" }))).toBe(message);
    expect((await rejectionOf(render(loop, "json"))).line).toBeUndefined();
  });
});

describe("cdf to a figure", () => {
  test("the svg output draws each trace, and a name of the file is escaped", async () => {
    const out = await render(built.bytes, "svg", { y: "n<b>", x: "Epoch", title: "counts" });
    expect([out.mime, out.backend, out.warnings]).toEqual(["image/svg+xml", "plot/svg", []]);
    const svg = new TextDecoder().decode(out.bytes);
    expect(svg).toContain("n&lt;b&gt;[0]");
    expect(svg).toContain("n&lt;b&gt;[1]");
    expect(svg).toContain("Epoch, seconds from the first value");
    expect(svg).not.toContain("<b>");
    expect(sanitizeSvg(svg)).toEqual({ svg, warnings: [] });
  });
  test("the option time with the value date draws a date axis", async () => {
    const out = await render(built.bytes, "svg", { y: "n<b>", x: "Epoch", time: "date" });
    const svg = new TextDecoder().decode(out.bytes);
    expect(svg).toContain(">2020-03-01 10:00:00.000<");
    expect(svg).toContain(">10:00:02.000<");
    expect(svg).toContain("Epoch (UTC)");
  });
  test("the warnings of the reader come before the warnings of the plotter", async () => {
    const bytes = buildCdf({ extraFlags: 4, variables: [{ name: "v", type: CDF_REAL8, records: [[1], [Number.NaN], [3]] }] }).bytes;
    for (const format of ["svg", "html"] as const) {
      const out = await render(bytes, format, { y: "v" });
      expect(out.warnings).toEqual(["the file has a checksum; the reader does not check it", "the variable v: 1 value(s) give no point, because they are not finite or are the fill value"]);
    }
  });
  test("the html output is a page with the figure", async () => {
    const out = await render(built.bytes, "html", { y: "old" });
    expect([out.mime, out.backend]).toEqual(["text/html; charset=utf-8", "plot/plotly"]);
    const html = new TextDecoder().decode(out.bytes);
    expect(html).toContain('"name":"old[0]"');
    expect(html).toContain('"y":[1,3]');
  });
  test("an option that the pair does not have rejects", async () => {
    expect(await fault(render(built.bytes, "svg", { y: "old", scale: 2 }))).toContain("E_INPUT: ");
    expect(await fault(render(built.bytes, "svg", { y: "old", lenient: true }))).toContain("E_INPUT: ");
    const backend = await import("../../src/plot/backend-svg.ts");
    const request = { type: "cdf", format: "svg", source: built.bytes, options: { y: "old", view: "db" }, settings: { maxMemoryMb: 64 } } as never;
    expect(await fault(backend.render(request))).toBe("E_INPUT: cdf takes no option view");
    expect(await fault(backend.render({ type: "cdf", format: "svg", source: "text", options: { y: "old" }, settings: { maxMemoryMb: 64 } } as never))).toBe("E_INTERNAL: the cdf stage got a text source");
  });
  test("the option table has the options of each pair", () => {
    const names = (format: string) => Object.keys((OPTION_TABLE as Record<string, object>)[`cdf:${format}`]!).sort();
    expect(names("svg")).toEqual(["time", "title", "x", "y"]);
    expect(names("pdf")).toEqual(["time", "title", "x", "y"]);
    expect(names("html")).toEqual(["time", "title", "x", "y"]);
    expect(names("png")).toEqual(["scale", "time", "title", "x", "y"]);
    expect(names("webp")).toEqual(["quality", "scale", "time", "title", "x", "y"]);
    expect(names("jpeg")).toEqual(["quality", "scale", "time", "title", "x", "y"]);
    expect(names("json")).toEqual([]);
    const specs = OPTION_TABLE["cdf:svg"] as unknown as Record<string, Record<string, unknown>>;
    expect(specs.y).toMatchObject({ kind: "string", minLength: 1, maxLength: 1000 });
    expect(specs.x).toMatchObject({ kind: "string", minLength: 1, maxLength: 256 });
    expect(specs.time).toMatchObject({ kind: "enum", values: ["seconds", "date"] });
    expect(specs.title).toMatchObject({ kind: "string", minLength: 1, maxLength: 200 });
  });
});

describe("the check of a cdf source", () => {
  test("a good file gives no diagnostic, and a warning of the reader is a W_STAGE diagnostic", async () => {
    expect((await checkWithDeps({ type: "cdf", source: built.bytes }, {}, ISOLATED_CONFIG_DEPS)).diagnostics).toEqual([]);
    const warned = await checkWithDeps({ type: "cdf", source: buildCdf({ extraFlags: 4 }).bytes }, {}, ISOLATED_CONFIG_DEPS);
    expect(warned.diagnostics as unknown[]).toEqual([{ code: "W_STAGE", severity: "warning", message: "the file has a checksum; the reader does not check it" }]);
  });
  test("a fault of the reader is one diagnostic", async () => {
    const bad = patch64(built.bytes, built.offsets.gdr + 20, built.bytes.byteLength);
    const message = `the GDR: the offset ${built.bytes.byteLength} is outside the source of ${built.bytes.byteLength} bytes`;
    expect((await checkWithDeps({ type: "cdf", source: bad }, {}, ISOLATED_CONFIG_DEPS)).diagnostics as unknown[]).toEqual([{ code: "E_INPUT", severity: "error", message }]);
    expect((await checkSource("cdf", bad, LIMITS)) as unknown[]).toEqual([{ code: "E_INPUT", severity: "error", message }]);
  });
  test("the check reads no value of a variable", async () => {
    const at = built.offsets.data["n<b>"]![0]! + 24;
    const bad = built.bytes.slice();
    bad.fill(0, at, at + 8);
    expect(await checkSource("cdf", bad, LIMITS)).toEqual([]);
  });
});
