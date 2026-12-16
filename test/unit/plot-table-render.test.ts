import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { capabilitiesWithRegistry, renderWithRegistry } from "../../src/core.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";
import { makeAssetsFolder, realFiles } from "../support/assets-fixture.ts";

// The PNG test reads the WASM from a scratch assets folder, as CI has no built assets/index_bg.wasm.
const scratch = mkdtempSync(join(tmpdir(), "scieng-table-"));
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

const CSV = "t,force\n0,1\n1,3\n2,2\n";
const TSV = "t\tforce\n0\t1\n1\t3\n2\t2\n";
const TYPES = ["csv", "tsv"] as const;

function run(type: "csv" | "tsv", format: string, source: string, options: Record<string, unknown> = {}, config: Record<string, unknown> = {}) {
  return renderWithRegistry({ type, source, format, options } as never, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
}

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe("the csv and tsv pairs", () => {
  test("the pair table, the registry and the option table hold the four formats of each type", () => {
    for (const type of TYPES) {
      for (const format of ["svg", "png", "pdf", "html"] as const) {
        expect(findPair(type, format)?.stage).toBe(format === "pdf" ? "browser" : "plot");
        const entry = DEFAULT_REGISTRY[`${type}:${format}`];
        expect(entry?.backend).toBe(DEFAULT_REGISTRY[`plot:${format}`]!.backend);
        expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
        const names = Object.keys(OPTION_TABLE[`${type}:${format}`]).sort();
        expect(names).toEqual(format === "png" ? ["header", "scale", "title", "type", "x", "y"] : ["header", "title", "type", "x", "y"]);
      }
    }
  });

  test("capabilities reports svg, png and html as ready on the plot stage", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    for (const type of TYPES) {
      for (const format of ["svg", "png", "html"]) {
        const cap = caps.find((c) => c.type === type && c.format === format);
        expect(cap?.ready).toBe(true);
        expect(cap?.stage).toBe("plot");
      }
      expect(caps.find((c) => c.type === type && c.format === "pdf")?.ready).toBe(false);
    }
  });

  test("csv to svg draws the column as a trace, with the titles", async () => {
    const result = await run("csv", "svg", CSV, { x: "t", title: "Run <1>" });
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("plot/svg");
    const svg = text(result.bytes);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain(">Run &lt;1&gt;</text>");
    expect(svg).toContain(">force</text>");
    expect(svg).toContain(">t</text>");
    expect(svg).toContain('<path d="M');
  });

  test("tsv to svg gives the same svg as csv to svg", async () => {
    const csv = await run("csv", "svg", CSV, { x: "t" });
    const tsv = await run("tsv", "svg", TSV, { x: "t" });
    expect(text(tsv.bytes)).toBe(text(csv.bytes));
  });

  test("a csv source is not read as tsv, and a tsv source is not read as csv", async () => {
    // With the other separator, each record is one field, and that field is not a number.
    await expect(run("tsv", "svg", CSV)).rejects.toMatchObject({ code: "E_INPUT", line: 2 });
    await expect(run("csv", "svg", TSV)).rejects.toMatchObject({ code: "E_INPUT", line: 2 });
  });

  test("the type option changes the drawing", async () => {
    const line = text((await run("csv", "svg", CSV, { x: "t", type: "line" })).bytes);
    const scatter = text((await run("csv", "svg", CSV, { x: "t", type: "scatter" })).bytes);
    const bar = text((await run("csv", "svg", CSV, { x: "t", type: "bar" })).bytes);
    expect(scatter).not.toContain('<path d="M');
    expect(scatter.split("<circle").length).toBe(4);
    expect(bar.split("<rect").length).toBeGreaterThan(line.split("<rect").length + 2);
  });

  test("csv to png returns a png with the scale option", async () => {
    const result = await run("csv", "png", CSV, { y: "force", scale: 1 }, { assetsUrl: ASSETS });
    expect(result.mime).toBe("image/png");
    expect(result.bytes[0]).toBe(0x89);
  });

  test("csv and tsv to html give a page with the figure of the table", async () => {
    for (const [type, source] of [["csv", CSV], ["tsv", TSV]] as const) {
      const result = await run(type, "html", source, { x: "t", title: "Run" });
      expect(result.mime.startsWith("text/html")).toBe(true);
      const html = text(result.bytes);
      expect(html).toContain("<title>Run</title>");
      expect(html).toContain('"y":[1,3,2]');
      expect(html).toContain('"name":"force"');
    }
  });

  test("a cell that is not a number rejects with E_INPUT and its line", async () => {
    await expect(run("csv", "svg", "t,v\n0,1\n1,n/a\n")).rejects.toMatchObject({ code: "E_INPUT", line: 3 });
  });

  test("a formula cell rejects as text, and the output holds no formula", async () => {
    await expect(run("csv", "svg", "v\n=1+1\n")).rejects.toMatchObject({ code: "E_INPUT", line: 2 });
    const result = await run("csv", "svg", '"=HYPERLINK(""http://x"")",@v\n1,2\n', { header: true });
    const svg = text(result.bytes);
    expect(svg).toContain("=HYPERLINK(&quot;http://x&quot;)");
    expect(svg).not.toContain("<a ");
  });

  test("an option outside the table of the pair rejects", async () => {
    await expect(run("csv", "svg", CSV, { scale: 2 })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("csv", "svg", CSV, { lenient: true })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("tsv", "html", TSV, { type: "pie" })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("csv", "svg", CSV, { title: "" })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(run("csv", "svg", CSV, { title: "t".repeat(201) })).rejects.toMatchObject({ code: "E_INPUT" });
  });

  test("a source over maxSourceBytes rejects with E_LIMIT before the reader runs", async () => {
    // The source has a bad quote on line 1. The size check comes first, so the error is the limit and not the quote.
    const source = 'a"b\n' + "1,2\n".repeat(100);
    await expect(run("csv", "svg", source, {}, { maxSourceBytes: 100 })).rejects.toMatchObject({ code: "E_LIMIT" });
    await expect(run("csv", "svg", source, {})).rejects.toMatchObject({ code: "E_INPUT", line: 1 });
  });

  test("csv to pdf with no browser path rejects with E_STAGE_MISSING", async () => {
    await expect(run("csv", "pdf", CSV)).rejects.toMatchObject({ code: "E_STAGE_MISSING" });
  });

  test("csv to pdf reads the table before the browser starts", async () => {
    // The path names no file. A good table reaches the browser launch. A bad cell rejects first, with its line.
    const config = { browser: "C:/scieng-test-no-browser/chrome.exe" };
    const reached = await run("csv", "pdf", CSV, { x: "t", type: "bar" }, config).catch((error: unknown) => error as { code: string; message: string });
    expect(reached).toMatchObject({ code: "E_STAGE_MISSING" });
    expect((reached as { message: string }).message).toContain("scieng-test-no-browser");
    await expect(run("tsv", "pdf", "v\nx\n", {}, config)).rejects.toMatchObject({ code: "E_INPUT", line: 2 });
    await expect(run("csv", "pdf", CSV, { scale: 2 }, config)).rejects.toMatchObject({ code: "E_INPUT" });
  });

  test("a bytes source rejects with E_INPUT", async () => {
    await expect(
      renderWithRegistry({ type: "csv", source: new TextEncoder().encode(CSV), format: "svg" } as never, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS),
    ).rejects.toMatchObject({ code: "E_INPUT" });
  });
});
