import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkSource } from "../../src/check/stages.ts";
import { renderWithRegistry } from "../../src/core.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { makeAssetsFolder, realFiles } from "../support/assets-fixture.ts";
import { jcampCorpus } from "../support/jcamp-corpus.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

// The PNG test reads the WASM from a scratch assets folder, as CI has no built assets/index_bg.wasm.
const scratch = mkdtempSync(join(tmpdir(), "scieng-jcamp-"));
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

const CORPUS = jcampCorpus();
const INFRARED = CORPUS["infrared-difdup.jdx"]!;
const MASS = CORPUS["mass-peaks.jdx"]!;
const LIMITS = { maxMathChars: 20000, maxChemChars: 2000, maxCadNodes: 10000, maxCadFacets: 2000000 };
const FORMATS = ["svg", "png", "webp", "jpeg", "pdf", "html", "json"] as const;

function run(format: string, source: string | Uint8Array, options: Record<string, unknown> = {}, config: Record<string, unknown> = {}) {
  return renderWithRegistry({ type: "jcamp", source, format, options } as never, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
}

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe("the jcamp pairs", () => {
  test("the table of pairs, the registry and the option table hold the seven pairs", () => {
    for (const format of FORMATS) {
      expect(findPair("jcamp", format)).toBeDefined();
      expect(DEFAULT_REGISTRY[`jcamp:${format}`]).toBeDefined();
      expect(Object.hasOwn(OPTION_TABLE, `jcamp:${format}`)).toBe(true);
    }
    expect(findPair("jcamp", "md")).toBeUndefined();
    expect(Object.keys(OPTION_TABLE["jcamp:svg"])).toEqual([]);
    expect(Object.keys(OPTION_TABLE["jcamp:png"])).toEqual(["scale"]);
    expect(Object.keys(OPTION_TABLE["jcamp:webp"])).toEqual(["scale", "quality"]);
  });

  test("jcamp to svg draws the curve with the titles of the file", async () => {
    const result = await run("svg", INFRARED);
    const svg = text(result.bytes);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("plot/svg");
    expect(result.warnings).toEqual([]);
    expect(svg).toContain("Test ester, liquid film");
    expect(svg).toContain("1/CM");
    expect(svg).toContain("TRANSMITTANCE");
    expect(svg).toBe(readFileSync(new URL("../corpus/jcamp/infrared-difdup.expected.svg", import.meta.url), "utf8"));
  });

  test("a peak table draws one rect for each peak", async () => {
    const svg = text((await run("svg", MASS)).bytes);
    const curve = text((await run("svg", INFRARED)).bytes);
    expect(svg.split("<rect").length - curve.split("<rect").length).toBeGreaterThanOrEqual(12);
    expect(svg).toContain("M/Z");
  });

  test("jcamp to png returns a png with the scale option", async () => {
    const result = await run("png", INFRARED, { scale: 1 }, { assetsUrl: ASSETS });
    expect(result.mime).toBe("image/png");
    expect(result.bytes[0]).toBe(0x89);
  });

  test("jcamp to html gives a page with the figure and the reversed range", async () => {
    const result = await run("html", INFRARED);
    const html = text(result.bytes);
    expect(result.mime).toBe("text/html; charset=utf-8");
    expect(html).toContain('"range":[4000,1000]');
    expect(html).toContain("<title>Test ester, liquid film</title>");
  });

  test("jcamp to json gives the plot schema with the records of the file", async () => {
    const result = await run("json", INFRARED);
    const value = JSON.parse(text(result.bytes)) as Record<string, unknown>;
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("plot/structure");
    expect(value).toMatchObject({
      schema: "plot",
      version: 1,
      source: "jcamp",
      title: "Test ester, liquid film",
      traces: [{ type: "scatter", mode: "lines", points: 61, xaxis: "x", yaxis: "y" }],
      axes: [
        { id: "x", type: "linear", title: "1/CM", range: [4000, 1000] },
        { id: "y", type: "linear", title: "TRANSMITTANCE" },
      ],
    });
    const records = value.records as Array<{ label: string; value: string; line: number }>;
    expect(records.length).toBe(11);
    expect(records[0]).toEqual({ label: "TITLE", value: "Test ester, liquid film", line: 1 });
    expect(records[9]).toEqual({ label: "NPOINTS", value: "61", line: 10 });
    expect(records[10]).toEqual({ label: "XYDATA", value: "(X++(Y..Y))", line: 11 });
    const schema = JSON.parse(readFileSync(new URL("../../src/structure/schemas/plot.schema.json", import.meta.url), "utf8")) as Schema;
    expect(validate(schema, value)).toEqual([]);
    expect(undeclaredFields(schema, value)).toEqual([]);
  });

  test("the json of a peak table keeps a record of an unknown label and drops a comment", async () => {
    const value = JSON.parse(text((await run("json", MASS)).bytes)) as { records: Array<{ label: string; value: string }>; traces: Array<{ points: number }> };
    expect(value.records.find((record) => record.label === "ORIGIN")).toMatchObject({ value: "the test corpus of the engine" });
    expect(value.traces[0]!.points).toBe(12);
  });

  test("an option that the pair does not take rejects with E_INPUT", async () => {
    for (const format of ["svg", "html", "json"]) {
      await expect(run(format, INFRARED, { title: "x" })).rejects.toMatchObject({ code: "E_INPUT" });
      await expect(run(format, INFRARED, { scale: 2 })).rejects.toMatchObject({ code: "E_INPUT" });
      await expect(run(format, INFRARED, { lenient: true })).rejects.toMatchObject({ code: "E_INPUT" });
    }
  });

  test("a fault of the file rejects each format with the same error and line", async () => {
    const bad = INFRARED.replace("4000I", "4000?");
    for (const format of ["svg", "html", "json"]) {
      await expect(run(format, bad)).rejects.toMatchObject({ code: "E_INPUT", line: 12 });
    }
    await expect(run("svg", INFRARED.replace("##DATA TYPE=INFRARED SPECTRUM", "##DATA TYPE=LINK"))).rejects.toMatchObject({ code: "E_UNSUPPORTED", line: 3 });
  });

  test("a source over maxSourceBytes rejects with E_LIMIT before the reader runs", async () => {
    await expect(run("svg", `text\n${INFRARED}`, {}, { maxSourceBytes: 100 })).rejects.toMatchObject({ code: "E_LIMIT" });
    await expect(run("svg", `text\n${INFRARED}`)).rejects.toMatchObject({ code: "E_INPUT", line: 1 });
  });

  test("jcamp to pdf reads the file before the browser starts", async () => {
    await expect(run("pdf", INFRARED)).rejects.toMatchObject({ code: "E_STAGE_MISSING" });
    const config = { browser: "C:/scieng-test-no-browser/chrome.exe" };
    await expect(run("pdf", INFRARED.replace("##END=", ""), {}, config)).rejects.toMatchObject({ code: "E_INPUT" });
  });

  test("a bytes source rejects with E_INPUT", async () => {
    await expect(run("svg", new TextEncoder().encode(INFRARED))).rejects.toMatchObject({ code: "E_INPUT" });
  });
});

describe("jcamp: the check stops at the first fault", () => {
  test("a good file gives no diagnostic", async () => {
    expect(await checkSource("jcamp", INFRARED, LIMITS)).toEqual([]);
    expect(await checkSource("jcamp", MASS, LIMITS)).toEqual([]);
  });

  test("a fault gives one diagnostic with its code and line", async () => {
    const twoFaults = INFRARED.replace("4000I", "4000?").replace("##END=", "");
    const out = await checkSource("jcamp", twoFaults, LIMITS);
    expect(out.map((d) => [d.code, d.severity, d.line, d.column])).toEqual([["E_INPUT", "error", 12, 5]]);
    const link = await checkSource("jcamp", INFRARED.replace("##DATA TYPE=INFRARED SPECTRUM", "##DATA TYPE=LINK"), LIMITS);
    expect(link.map((d) => [d.code, d.line])).toEqual([["E_UNSUPPORTED", 3]]);
    const long = await checkSource("jcamp", `${INFRARED}$$${"c".repeat(2000)}`, LIMITS);
    expect(long.map((d) => d.code)).toEqual(["E_LIMIT"]);
  });

  test("a control character of the title gives the warning of the plotter", async () => {
    const out = await checkSource("jcamp", INFRARED.replace("##TITLE=Test", "##TITLE=Te\u0001st"), LIMITS);
    expect(out.map((d) => d.severity)).toEqual(["warning"]);
  });
});
