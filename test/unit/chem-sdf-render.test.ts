import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { render as renderJson } from "../../src/chem/backend-json.ts";
import { render as renderPdf } from "../../src/chem/backend-pdf.ts";
import { render as renderPng } from "../../src/chem/backend-png.ts";
import { render as renderSvg } from "../../src/chem/backend-svg.ts";
import * as chemSubpath from "../../src/chem/index.ts";
import { checkSource } from "../../src/check/stages.ts";
import { capabilitiesWithRegistry, renderWithRegistry } from "../../src/core.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { SVG_BACKENDS } from "../../src/browser/backend-svg-image.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, realFiles } from "../support/assets-fixture.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { countDarkPixels, decodePng } from "../support/png-decode.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

// The PNG tests read the WASM from a scratch assets folder, as CI has no built assets/index_bg.wasm.
const scratch = mkdtempSync(join(tmpdir(), "scieng-sdf-"));
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

const corpus = (file: string): string => readFileSync(fileURLToPath(new URL(`../corpus/${file}`, import.meta.url)), "utf8");
const ONE = corpus("sdf/one.sdf");
const THREE = corpus("sdf/three.sdf");
const ETHANOL_MOL = corpus("mol/ethanol.mol");
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";
const SLOW = 60000;
const LIMITS = { maxMathChars: 20000, maxChemChars: 2000, maxCadNodes: 10000, maxCadFacets: 2000000 };

function run(format: string, source: string, options: Record<string, unknown> = {}, config: Record<string, unknown> = {}) {
  return renderWithRegistry({ type: "sdf", source, format, options } as never, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
}

function job(format: "svg" | "png" | "pdf" | "json", source: string, options: Record<string, unknown> = {}): WorkerJob["request"] {
  return { type: "sdf", format, source, options, settings: testSettings({ browser: NO_BROWSER, assetsUrl: ASSETS }) };
}

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe("the sdf pairs", () => {
  test("the pair table, the registry and the option table hold the six formats", () => {
    const backends = { svg: "chem/openchemlib", png: "chem/openchemlib+raster/resvg", pdf: "chem/openchemlib+browser/chromium" };
    for (const format of ["svg", "png", "pdf"] as const) {
      expect(findPair("sdf", format)?.stage).toBe(format === "pdf" ? "browser" : "chem");
      const entry = DEFAULT_REGISTRY[`sdf:${format}`];
      expect(entry?.backend).toBe(backends[format]);
      expect(entry?.moduleUrl).toContain(`/chem/backend-${format}.`);
      expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
      expect(Object.keys(OPTION_TABLE[`sdf:${format}`])).toEqual(format === "png" ? ["record", "columns", "label", "scale"] : ["record", "columns", "label"]);
    }
    for (const format of ["webp", "jpeg"] as const) {
      expect(findPair("sdf", format)?.stage).toBe("browser");
      const entry = DEFAULT_REGISTRY[`sdf:${format}`];
      expect(entry?.backend).toBe("chem/openchemlib+browser/chromium");
      expect(entry?.moduleUrl).toContain("/browser/backend-svg-image.");
      expect(Object.keys(OPTION_TABLE[`sdf:${format}`])).toEqual(["record", "columns", "label", "scale", "quality"]);
    }
    expect(findPair("sdf", "json")?.stage).toBe("chem");
    expect(DEFAULT_REGISTRY["sdf:json"]?.backend).toBe("chem/structure");
    expect(DEFAULT_REGISTRY["sdf:json"]?.moduleUrl).toContain("/chem/backend-json.");
    expect(existsSync(fileURLToPath(DEFAULT_REGISTRY["sdf:json"]!.moduleUrl))).toBe(true);
    expect(OPTION_TABLE["sdf:json"]).toEqual({});
    for (const format of ["html", "md", "glb"] as const) expect(findPair("sdf", format)).toBeUndefined();
    expect(Object.keys(SVG_BACKENDS)).toContain("sdf");
  });

  test("the option table holds the ranges of the design", () => {
    expect(OPTION_TABLE["sdf:svg"].record).toMatchObject({ kind: "number", integer: true, min: 1, max: chemSubpath.MAX_SDF_RECORDS });
    expect(OPTION_TABLE["sdf:svg"].columns).toMatchObject({ kind: "number", integer: true, min: 1, max: chemSubpath.MAX_SDF_COLUMNS });
    expect(OPTION_TABLE["sdf:svg"].label).toMatchObject({ kind: "string", minLength: 1, maxLength: chemSubpath.MAX_SDF_NAME_CHARS });
  });

  test("capabilities reports svg, png and json as ready, and pdf on the browser stage", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    for (const format of ["svg", "png", "json"]) {
      expect(caps.find((c) => c.type === "sdf" && c.format === format)).toMatchObject({ stage: "chem", ready: true });
    }
    expect(caps.find((c) => c.type === "sdf" && c.format === "pdf")).toMatchObject({ stage: "browser", ready: false });
  }, SLOW);

  test("the chem subpath exports the reader, the drawing and the limits", () => {
    expect(typeof chemSubpath.readSdf).toBe("function");
    expect(typeof chemSubpath.checkSdfRecord).toBe("function");
    expect(typeof chemSubpath.sdfToSvg).toBe("function");
    expect([chemSubpath.MAX_SDF_RECORDS, chemSubpath.MAX_SDF_FIELDS, chemSubpath.MAX_SDF_NAME_CHARS, chemSubpath.MAX_SDF_VALUE_CHARS, chemSubpath.MAX_SDF_GRID, chemSubpath.MAX_SDF_COLUMNS]).toEqual([
      1000, 64, 80, 1000, 64, 8,
    ]);
  });
});

describe("sdf to svg through render", () => {
  test("the default draws record 1, with the bytes of the mol render of its Molfile", async () => {
    const result = await run("svg", THREE);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("chem/openchemlib");
    expect(result.warnings).toEqual([]);
    const mol = await renderWithRegistry({ type: "mol", source: ETHANOL_MOL, format: "svg" } as never, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    expect(text(result.bytes)).toBe(text(mol.bytes));
  }, SLOW);

  test("the option record selects a record", async () => {
    const svg = text((await run("svg", THREE, { record: 2 })).bytes);
    expect(svg).toBe(corpus("mol/glycine-zwitterion.expected.svg"));
  }, SLOW);

  test("the options columns and label give a grid with a warning for a record without the field", async () => {
    const result = await run("svg", THREE, { columns: 2, label: "BOILING.POINT" });
    const svg = text(result.bytes);
    expect(result.warnings).toEqual(["1 record of the grid has no data field BOILING.POINT"]);
    expect(xmlErrors(svg)).toEqual([]);
    expect(svg.match(/ id="[^"]*"/g)).toEqual([' id="chem"', ' id="chem-1"', ' id="chem-2"', ' id="chem-3"']);
    expect(svg).toContain(">78.2</text>");
    expect(svg).toContain(">80.1</text>");
    expect(text((await run("svg", THREE, { columns: 2, label: "NAME" })).bytes)).toBe(corpus("sdf/three.grid.expected.svg"));
  }, SLOW);

  test("the options of the table reject a bad value before the worker", async () => {
    for (const options of [{ record: 0 }, { record: 1001 }, { record: 1.5 }, { columns: 0 }, { columns: 9 }, { label: "" }, { label: "N".repeat(81) }, { scale: 2 }, { rows: 2 }]) {
      const err = await rejectionOf(run("svg", ONE, options));
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toContain(Object.keys(options)[0] as string);
    }
  }, SLOW);

  test("the rules of two options, and a record over the count, reject with E_INPUT", async () => {
    expect((await rejectionOf(run("svg", ONE, { label: "NAME" }))).message).toBe("the option label needs the option columns");
    expect((await rejectionOf(run("svg", ONE, { record: 1, columns: 1 }))).message).toBe("the options record and columns cannot be used together");
    const err = await rejectionOf(run("svg", ONE, { record: 2 }));
    expect([err.code, err.message]).toEqual(["E_INPUT", "the option record is 2; the SD file has 1 record"]);
  }, SLOW);

  test("a fault of the reader keeps its line, and a record over a Molfile limit names its number", async () => {
    const header = await rejectionOf(run("svg", corpus("sdf/bad/no-field-name.sdf")));
    expect([header.code, header.message, header.line]).toEqual(["E_INPUT", "SDF line 11: the data header has no field name in angle brackets", 11]);
    const dense = await rejectionOf(run("svg", corpus("sdf/bad/dense-record.sdf"), { record: 3 }));
    expect([dense.code, dense.message, dense.line]).toEqual(["E_LIMIT", "SDF record 3: atom 1 of the structure has more than 8 bonds", 23]);
    const many = await rejectionOf(run("svg", corpus("sdf/bad/many-records.sdf")));
    expect([many.code, many.message]).toEqual(["E_LIMIT", "the SD file has more than 1000 records"]);
  }, SLOW);

  test("a byte source rejects with E_INPUT: the type is text", async () => {
    expect((await rejectionOf(run("svg", new TextEncoder().encode(ONE) as never))).code).toBe("E_INPUT");
  }, SLOW);

  test("a grid of 64 structures ends in the time limit of one render", async () => {
    const record = ETHANOL_MOL.slice(0, ETHANOL_MOL.indexOf("M  END") + 7) + "$$$$\n";
    const started = Date.now();
    const result = await run("svg", record.repeat(70), { columns: 8 }, { timeoutMs: 20000 });
    expect(result.warnings).toEqual(["the grid shows the first 64 of 70 records"]);
    expect(text(result.bytes).match(/<svg id="chem-\d+"/g)).toHaveLength(64);
    expect(Date.now() - started).toBeLessThan(20000);
  }, SLOW);

  test("a grid that needs more than the time limit rejects with E_TIMEOUT: one limit bounds the whole grid", async () => {
    const err = await rejectionOf(run("svg", THREE, { columns: 2 }, { timeoutMs: 1 }));
    expect(err.code).toBe("E_TIMEOUT");
  }, SLOW);
});

describe("sdf to png and pdf", () => {
  test("the png of a grid is larger than the png of one record, and the labels draw pixels", async () => {
    const one = decodePng((await run("png", THREE, {}, { assetsUrl: ASSETS })).bytes);
    const plain = decodePng((await run("png", THREE, { columns: 3 }, { assetsUrl: ASSETS })).bytes);
    const labelled = decodePng((await run("png", THREE, { columns: 3, label: "NAME" }, { assetsUrl: ASSETS })).bytes);
    expect([plain.width, plain.height]).toEqual([720, 180]);
    expect([labelled.width, labelled.height]).toEqual([720, 204]);
    expect(one.width).toBeLessThan(240);
    expect(countDarkPixels(plain)).toBeGreaterThan(countDarkPixels(one));
    expect(countDarkPixels(labelled)).toBeGreaterThan(countDarkPixels(plain) + 100);
  }, SLOW);

  test("each structure of the grid draws in its own cell", async () => {
    const png = decodePng((await run("png", THREE, { columns: 3 }, { assetsUrl: ASSETS })).bytes);
    for (let cell = 0; cell < 3; cell++) {
      let dark = 0;
      for (let y = 0; y < png.height; y++) {
        for (let x = cell * 240; x < (cell + 1) * 240; x++) {
          const i = (y * png.width + x) * 4;
          if (png.rgba[i + 3]! > 200 && png.rgba[i]! < 80 && png.rgba[i + 1]! < 80 && png.rgba[i + 2]! < 80) dark++;
        }
      }
      expect(dark).toBeGreaterThan(20);
    }
  }, SLOW);

  test("the option scale multiplies the size, and the png backend takes the options of the type", async () => {
    const two = decodePng((await run("png", THREE, { columns: 3, scale: 2 }, { assetsUrl: ASSETS })).bytes);
    expect([two.width, two.height]).toEqual([1440, 360]);
    const direct = await rejectionOf(renderPng(job("png", ONE, { width: 3 })));
    expect([direct.code, direct.message]).toEqual(["E_INPUT", "sdf takes no option width"]);
    expect((await rejectionOf(renderPng(job("png", ONE, { record: 0 })))).message).toBe("the option record must be an integer from 1 to 1000");
  }, SLOW);

  test("the svg backend, called directly, takes the three options and rejects each other option", async () => {
    const drawn = await renderSvg(job("svg", THREE, { record: 2 }));
    expect(text(drawn.bytes)).toBe(corpus("mol/glycine-zwitterion.expected.svg"));
    const err = await rejectionOf(renderSvg(job("svg", ONE, { scale: 1 })));
    expect([err.code, err.message]).toEqual(["E_INPUT", "sdf takes no option scale"]);
    expect((await rejectionOf(renderSvg({ ...job("svg", ETHANOL_MOL, { record: 1 }), type: "mol" }))).message).toBe("mol takes no option record");
  }, SLOW);

  test("the pdf backend draws first and then reaches the browser launch, and a bad source rejects before the browser", async () => {
    const err = await rejectionOf(renderPdf(job("pdf", THREE, { columns: 2, label: "NAME" })));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(err.message).toContain(NO_BROWSER);
    expect((await rejectionOf(renderPdf(job("pdf", corpus("sdf/bad/no-end.sdf"))))).code).toBe("E_INPUT");
    expect((await rejectionOf(renderPdf(job("pdf", ONE, { scale: 2 })))).code).toBe("E_INPUT");
    expect((await rejectionOf(run("pdf", ONE))).code).toBe("E_STAGE_MISSING");
  }, SLOW);
});

describe("sdf to json", () => {
  const schema = STRUCTURE_SCHEMAS.records as Schema;

  test("the output is the records schema, with the data fields of each record", async () => {
    const result = await run("json", THREE);
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("chem/structure");
    expect(result.warnings).toEqual([]);
    const value = JSON.parse(text(result.bytes)) as Record<string, unknown>;
    expect(validate(schema, value)).toEqual([]);
    expect(undeclaredFields(schema, value)).toEqual([]);
    expect(value).toEqual({
      schema: "records",
      version: 1,
      source: "sdf",
      records: [
        { number: 1, line: 1, name: "ethanol", atoms: 3, bonds: 2, fields: [{ name: "NAME", value: "ethanol", line: 11 }, { name: "BOILING.POINT", value: "78.2", line: 14 }] },
        {
          number: 2,
          line: 18,
          name: "glycine zwitterion",
          atoms: 5,
          bonds: 4,
          fields: [{ name: "NAME", value: "glycine", line: 33 }, { name: "COMMENT", value: "a zwitterion at pH 7\nwith two lines & a <tag>", line: 36 }],
        },
        { number: 3, line: 41, name: "benzene", atoms: 6, bonds: 6, fields: [{ name: "NAME", value: "benzene", line: 58 }, { name: "BOILING.POINT", value: "80.1", line: 61 }] },
      ],
    });
    expect(Object.keys((value.records as object[])[0] as object)).toEqual(["number", "line", "name", "atoms", "bonds", "fields"]);
  }, SLOW);

  test("the schema file has the name of the schema, and it rejects a record with no fields", () => {
    expect((schema.properties as Record<string, { const?: unknown }>).schema?.const).toBe("records");
    expect(validate(schema, { schema: "records", version: 1, source: "sdf", records: [{ number: 1, line: 1, atoms: 1, bonds: 0 }] })).not.toEqual([]);
    expect(validate(schema, { schema: "records", version: 1, source: "mol", records: [] })).not.toEqual([]);
  });

  test("a record with no name has no field name, and a record with no data field has an empty list", async () => {
    const out = await renderJson(job("json", ETHANOL_MOL.replace("ethanol", "")));
    const value = JSON.parse(text(out.bytes)) as { records: Record<string, unknown>[] };
    expect(value.records).toEqual([{ number: 1, line: 1, atoms: 3, bonds: 2, fields: [] }]);
    expect(validate(schema, value)).toEqual([]);
  });

  test("the pair takes no option, and it checks each record", async () => {
    const option = await rejectionOf(run("json", ONE, { record: 1 }));
    expect([option.code, option.message]).toEqual(["E_INPUT", expect.stringContaining("record")]);
    expect((await rejectionOf(renderJson(job("json", ONE, { record: 1 })))).message).toBe("sdf to json takes no option record");
    const err = await rejectionOf(run("json", corpus("sdf/bad/bad-molfile.sdf")));
    expect([err.code, err.message, err.line]).toEqual(["E_INPUT", "SDF record 2: Molfile line 9: the bond names an atom outside the atom block", 23]);
  }, SLOW);

  test("a character that XML forbids becomes U+FFFD, and the output has the warning of that rule", async () => {
    const out = await renderJson(job("json", ONE.replace("C2H6O", "C2\uFFFFO")));
    expect(out.warnings).toEqual(["each character outside the XML 1.0 range is shown as U+FFFD"]);
    expect((JSON.parse(text(out.bytes)) as { records: { fields: { value: string }[] }[] }).records[0]?.fields[1]?.value).toBe("C2\uFFFDO");
  });

  test("an output over maxMemoryMb rejects with E_LIMIT", async () => {
    const err = await rejectionOf(renderJson({ ...job("json", THREE), settings: testSettings({ maxMemoryMb: 0.0001 }) }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("the json output needs");
  });
});

describe("the check of an sdf source", () => {
  test("a good source gives no diagnostic", async () => {
    expect(await checkSource("sdf", THREE, LIMITS)).toEqual([]);
  });

  test("a fault of the record reader gives one diagnostic with its line", async () => {
    expect(await checkSource("sdf", corpus("sdf/bad/text-between.sdf"), LIMITS)).toEqual([
      { code: "E_INPUT", severity: "error", message: "SDF line 14: the line is not a data header, an empty line or $$$$", line: 14 },
    ]);
    expect(await checkSource("sdf", corpus("sdf/bad/many-records.sdf"), LIMITS)).toEqual([{ code: "E_LIMIT", limit: "unregistered", severity: "error", message: "the SD file has more than 1000 records" }]);
  });

  test("each record with a bad Molfile gives one diagnostic, in the order of the lines", async () => {
    const mol = ETHANOL_MOL.slice(0, ETHANOL_MOL.indexOf("M  END") + 7);
    const source = mol.replace("  2  3  1  0", "  2  2  1  0") + "$$$$\n" + mol + "$$$$\n" + mol.replace("V2000", "V3000") + "$$$$\n";
    expect(await checkSource("sdf", source, LIMITS)).toEqual([
      { code: "E_INPUT", severity: "error", message: "SDF record 1: Molfile line 9: the bond joins an atom to itself", line: 9 },
      { code: "E_INPUT", severity: "error", message: "SDF record 3: Molfile line 4: a V3000 Molfile is not supported", line: 26 },
    ]);
  });
});
