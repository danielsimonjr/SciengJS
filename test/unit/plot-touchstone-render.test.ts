import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkSource } from "../../src/check/stages.ts";
import { capabilitiesWithRegistry, renderWithRegistry } from "../../src/core.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";
import { makeAssetsFolder, realFiles } from "../support/assets-fixture.ts";
import { validate, type Schema } from "../support/json-schema.ts";

// The PNG test reads the WASM from a scratch assets folder, as CI has no built assets/index_bg.wasm.
const scratch = mkdtempSync(join(tmpdir(), "scieng-touchstone-"));
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

const ONE = "# MHz S MA R 50\n100 0.5 45\n200 0.2 -30\n300 0.25 170\n";
const TWO = "# GHz S RI\n1 0 0.1 0.6 0.8 0 -10 0.5 0\n2 0 0.2 0.3 0.4 0 -5 0.25 0\n";
const ZERO = "# GHz S MA\n1 0 0\n2 0.5 10\n3 0.25 20\n";
const FORMATS = ["svg", "png", "webp", "jpeg", "pdf", "html", "json"] as const;
const BROWSER = ["webp", "jpeg", "pdf"];
const LIMITS = { maxMathChars: 20000, maxChemChars: 2000, maxCadNodes: 10000, maxCadFacets: 2000000 };

function run(format: string, source: string, options: Record<string, unknown> = {}, config: Record<string, unknown> = {}) {
  return renderWithRegistry({ type: "touchstone", source, format, options } as never, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
}

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe("the touchstone pairs", () => {
  test("the pair table, the registry and the option table hold the seven formats", () => {
    for (const format of FORMATS) {
      expect({ format, stage: findPair("touchstone", format)?.stage }).toEqual({ format, stage: BROWSER.includes(format) ? "browser" : "plot" });
      const entry = DEFAULT_REGISTRY[`touchstone:${format}`];
      expect(entry?.backend).toBe(DEFAULT_REGISTRY[`plot:${format}`]!.backend);
      expect(entry?.moduleUrl).toBe(DEFAULT_REGISTRY[`plot:${format}`]!.moduleUrl);
      expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
      const names = Object.keys(OPTION_TABLE[`touchstone:${format}`]).sort();
      const extra = format === "png" ? ["scale"] : format === "webp" || format === "jpeg" ? ["quality", "scale"] : [];
      expect(names).toEqual([...extra, "params", "ports", "title", "view"].sort());
    }
  });

  test("the option table gives the range of each option", () => {
    const row = OPTION_TABLE["touchstone:svg"];
    expect(row.ports).toMatchObject({ kind: "number", integer: true, min: 1, max: 4 });
    expect(row.view).toMatchObject({ kind: "enum", values: ["db", "phase", "vswr"] });
    expect(row.params).toMatchObject({ kind: "string", minLength: 1, maxLength: 200 });
    expect(row.title).toMatchObject({ kind: "string", minLength: 1, maxLength: 200 });
  });

  test("capabilities reports svg, png, html and json as ready on the plot stage", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    for (const format of ["svg", "png", "html", "json"]) {
      const cap = caps.find((c) => c.type === "touchstone" && c.format === format);
      expect(cap?.ready).toBe(true);
      expect(cap?.stage).toBe("plot");
    }
    for (const format of BROWSER) expect(caps.find((c) => c.type === "touchstone" && c.format === format)?.ready).toBe(false);
  });

  test("touchstone to svg draws one path for each parameter, with the titles", async () => {
    const result = await run("svg", TWO, { title: "Run <1>" });
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("plot/svg");
    expect(result.warnings).toEqual([]);
    const svg = text(result.bytes);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain(">Run &lt;1&gt;</text>");
    expect(svg).toContain(">Frequency (GHz)</text>");
    expect(svg).toContain(">Magnitude (dB)</text>");
    for (const name of ["S11", "S12", "S21", "S22"]) expect(svg).toContain(`>${name}</text>`);
    expect(svg.split('<path d="M').length).toBeGreaterThanOrEqual(5);
  });

  test("the options view and params change the drawing", async () => {
    const svg = text((await run("svg", TWO, { view: "phase", params: "S21" })).bytes);
    expect(svg).toContain(">Phase (degrees)</text>");
    expect(svg).not.toContain(">S11</text>");
    const vswr = text((await run("svg", ONE, { view: "vswr" })).bytes);
    expect(vswr).toContain(">VSWR</text>");
    expect(vswr).toContain(">Frequency (MHz)</text>");
  });

  test("the option ports reaches the reader", async () => {
    await expect(run("svg", TWO, { ports: 1 })).rejects.toMatchObject({ code: "E_INPUT", line: 2 });
    expect((await run("svg", TWO, { ports: 2 })).warnings).toEqual([]);
  });

  test("a dropped point gives one warning and one W_STAGE diagnostic with its line", async () => {
    const message = "line 2: the view db drops 1 point(s) that have no finite value; the first point is on this line";
    for (const format of ["svg", "html", "json"]) {
      const result = await run(format, ZERO);
      expect({ format, warnings: result.warnings }).toEqual({ format, warnings: [message] });
      expect(result.diagnostics).toEqual([{ code: "W_STAGE", severity: "warning", message, line: 2 }]);
    }
    const png = await run("png", ZERO, {}, { assetsUrl: ASSETS });
    expect(png.warnings).toEqual([message]);
  });

  test("touchstone to png returns a png with the scale option", async () => {
    const result = await run("png", ONE, { view: "phase", scale: 1 }, { assetsUrl: ASSETS });
    expect(result.mime).toBe("image/png");
    expect(result.bytes[0]).toBe(0x89);
  });

  test("touchstone to html gives a page with the figure of the file", async () => {
    const result = await run("html", ONE, { view: "phase", title: "Run" });
    expect(result.mime.startsWith("text/html")).toBe(true);
    const html = text(result.bytes);
    expect(html).toContain("<title>Run</title>");
    expect(html).toContain('"y":[45,-30,170]');
    expect(html).toContain('"x":[100,200,300]');
    expect(html).toContain('"name":"S11"');
  });

  test("touchstone to json gives the plot schema with the source touchstone", async () => {
    const result = await run("json", TWO, { params: "S21,S11", title: "Filter" });
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("plot/structure");
    const value = JSON.parse(text(result.bytes)) as Record<string, unknown>;
    expect(value).toEqual({
      schema: "plot",
      version: 1,
      source: "touchstone", params: "S21,S11",
      title: "Filter",
      traces: [
        { type: "scatter", name: "S21", mode: "lines", points: 2, xaxis: "x", yaxis: "y" },
        { type: "scatter", name: "S11", mode: "lines", points: 2, xaxis: "x", yaxis: "y" },
      ],
      axes: [
        { id: "x", type: "linear", title: "Frequency (GHz)" },
        { id: "y", type: "linear", title: "Magnitude (dB)" },
      ],
    });
    const schema = JSON.parse(readFileSync(fileURLToPath(new URL("../../src/structure/schemas/plot.schema.json", import.meta.url)), "utf8")) as Schema;
    expect(validate(schema, value)).toEqual([]);
  });

  test("the json output counts the points that stay after a drop", async () => {
    const value = JSON.parse(text((await run("json", ZERO)).bytes)) as { traces: { points: number }[] };
    expect(value.traces[0]!.points).toBe(2);
  });

  test("a fault of the source rejects each format with the same error", async () => {
    for (const format of ["svg", "png", "html", "json"]) {
      await expect(run(format, "# GHz\n1 0.5 10\n2 abc 10\n")).rejects.toMatchObject({ code: "E_INPUT", line: 3, message: 'line 3: "abc" is not a number' });
    }
    await expect(run("svg", "[Version] 2.0\n")).rejects.toMatchObject({ code: "E_UNSUPPORTED", line: 1 });
    await expect(run("svg", ONE, { view: "vswr", params: "S21" })).rejects.toMatchObject({ code: "E_INPUT" });
  });

  test("a formula token rejects as text, and the title is escaped", async () => {
    await expect(run("svg", "# GHz\n1 =1+1 10\n")).rejects.toMatchObject({ code: "E_INPUT", line: 2 });
    const svg = text((await run("svg", ONE, { title: '<a href="http://x">t</a>&' })).bytes);
    expect(svg).toContain("&lt;a href=&quot;http://x&quot;&gt;t&lt;/a&gt;&amp;");
    expect(svg).not.toContain("<a ");
  });

  test("an option outside the table of the pair rejects", async () => {
    await expect(run("svg", ONE, { scale: 2 })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("svg", ONE, { lenient: true })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("json", ONE, { x: "t" })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("html", ONE, { view: "smith" })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("svg", ONE, { ports: 5 })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("svg", ONE, { ports: 1.5 })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("svg", ONE, { params: "" })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("svg", ONE, { params: "S11,".repeat(60) })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("svg", ONE, { title: "t".repeat(201) })).rejects.toMatchObject({ code: "E_INPUT" });
  });

  test("a source over maxSourceBytes rejects with E_LIMIT before the reader runs", async () => {
    const source = "# GHz Q\n" + "1 0.5 10\n".repeat(100);
    await expect(run("svg", source, {}, { maxSourceBytes: 100 })).rejects.toMatchObject({ code: "E_LIMIT" });
    await expect(run("svg", source, {})).rejects.toMatchObject({ code: "E_INPUT", line: 1 });
  });

  test("the browser formats with no browser path reject with E_STAGE_MISSING", async () => {
    for (const format of BROWSER) await expect(run(format, ONE)).rejects.toMatchObject({ code: "E_STAGE_MISSING" });
  });

  test("touchstone to pdf reads the file before the browser starts", async () => {
    // The path names no file. A bad token rejects first, with its line.
    const config = { browser: "C:/scieng-test-no-browser/chrome.exe" };
    await expect(run("pdf", "# GHz\n1 abc 10\n", {}, config)).rejects.toMatchObject({ code: "E_INPUT", line: 2 });
  });
});

describe("the check of a touchstone source", () => {
  test("a good file gives no diagnostic", async () => {
    expect(await checkSource("touchstone", TWO, LIMITS)).toEqual([]);
  });

  test("a fault gives one error diagnostic with its line", async () => {
    expect(await checkSource("touchstone", "# GHz\n1 0.5 10\n2 abc 10\n", LIMITS)).toEqual([
      { code: "E_INPUT", severity: "error", message: 'line 3: "abc" is not a number', line: 3 },
    ]);
    expect((await checkSource("touchstone", "# GHz H\n", LIMITS)).map((d) => [d.code, d.line])).toEqual([["E_UNSUPPORTED", 1]]);
    expect((await checkSource("touchstone", `# GHz\n1 0.5 10${" ".repeat(5000)}\n`, LIMITS)).map((d) => [d.code, d.line])).toEqual([["E_LIMIT", 2]]);
    expect((await checkSource("touchstone", "", LIMITS)).map((d) => d.code)).toEqual(["E_INPUT"]);
  });

  test("the reader stops at the first fault", async () => {
    expect((await checkSource("touchstone", "# GHz\n1 abc 10\n2 def 10\n", LIMITS)).map((d) => d.line)).toEqual([2]);
  });

  test("each warning of the reader and of the default view is a W_STAGE diagnostic", async () => {
    expect(await checkSource("touchstone", "# GHz S MA\n1 0 0\n# MHz\n2 0.5 10\n", LIMITS)).toEqual([
      { code: "W_STAGE", severity: "warning", message: "line 3: the reader ignores a second option line", line: 3 },
      { code: "W_STAGE", severity: "warning", message: "line 2: the view db drops 1 point(s) that have no finite value; the first point is on this line", line: 2 },
    ]);
  });
});
