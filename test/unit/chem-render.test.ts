import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { render as renderPdf } from "../../src/chem/backend-pdf.ts";
import { render as renderPng } from "../../src/chem/backend-png.ts";
import { render as renderSvg } from "../../src/chem/backend-svg.ts";
import * as chemSubpath from "../../src/chem/index.ts";
import { MAX_CHEM_ATOMS } from "../../src/chem/source.ts";
import { capabilitiesWithRegistry, renderWithRegistry } from "../../src/core.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, realFiles } from "../support/assets-fixture.ts";
import { countDarkPixels, decodePng } from "../support/png-decode.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

// The PNG tests read the WASM from a scratch assets folder, as CI has no built assets/index_bg.wasm.
const scratch = mkdtempSync(join(tmpdir(), "scieng-chem-"));
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

const SRC = fileURLToPath(new URL("../../src/", import.meta.url));
const CAFFEINE = "Cn1cnc2c1c(=O)n(C)c(=O)n2C";
const BENZENE = "c1ccccc1";
const ETHANOL_MOL = readFileSync(fileURLToPath(new URL("../corpus/mol/ethanol.mol", import.meta.url)), "utf8");
const TYPES = ["smiles", "mol"] as const;
/** A path with no file. A render that reaches the browser launch rejects with E_STAGE_MISSING and names this path. */
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";

function run(type: "smiles" | "mol", format: string, source: string, options: Record<string, unknown> = {}, config: Record<string, unknown> = {}) {
  return renderWithRegistry({ type, source, format, options } as never, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
}

function job(type: "smiles" | "mol", format: "svg" | "png" | "pdf", source: string, options: Record<string, unknown> = {}): WorkerJob["request"] {
  return { type, format, source, options, settings: testSettings({ browser: NO_BROWSER, assetsUrl: ASSETS }) };
}

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/** The time limit of a test that starts workers. Each chem render loads the toolkit in a new worker. */
const SLOW = 60000;

describe("the smiles and mol pairs", () => {
  test("the pair table, the registry and the option table hold the three formats of each type", () => {
    const backends = { svg: "chem/openchemlib", png: "chem/openchemlib+raster/resvg", pdf: "chem/openchemlib+browser/chromium" };
    for (const type of TYPES) {
      for (const format of ["svg", "png", "pdf"] as const) {
        expect(findPair(type, format)?.stage).toBe(format === "pdf" ? "browser" : "chem");
        const entry = DEFAULT_REGISTRY[`${type}:${format}`];
        expect(entry?.backend).toBe(backends[format]);
        expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
        expect(Object.keys(OPTION_TABLE[`${type}:${format}`])).toEqual(format === "png" ? ["scale"] : []);
      }
      for (const format of ["webp", "jpeg"] as const) {
        expect(findPair(type, format)?.stage).toBe("browser");
        const entry = DEFAULT_REGISTRY[`${type}:${format}`];
        expect(entry?.backend).toBe("chem/openchemlib+browser/chromium");
        expect(entry?.moduleUrl).toContain("/browser/backend-svg-image.");
        expect(Object.keys(OPTION_TABLE[`${type}:${format}`]).sort()).toEqual(["quality", "scale"]);
      }
      for (const format of ["html", "md", "glb"] as const) expect(findPair(type, format)).toBeUndefined();
    }
  });

  test("capabilities reports svg and png as ready on the chem stage, and pdf on the browser stage", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    for (const type of TYPES) {
      for (const format of ["svg", "png"]) {
        expect(caps.find((c) => c.type === type && c.format === format)).toMatchObject({ stage: "chem", ready: true });
      }
      expect(caps.find((c) => c.type === type && c.format === "pdf")).toMatchObject({ stage: "browser", ready: false });
    }
  }, SLOW);
});

describe("smiles and mol to svg through render", () => {
  test("caffeine gives a well-formed SVG with its atom labels and names the backend", async () => {
    const result = await run("smiles", "svg", CAFFEINE);
    const svg = text(result.bytes);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("chem/openchemlib");
    expect(result.warnings).toEqual([]);
    expect(xmlErrors(svg)).toEqual([]);
    expect(svg.startsWith('<svg id="chem" xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    // Caffeine has four nitrogen atoms and two oxygen atoms. A carbon atom has no label.
    expect(svg.match(/>N<\/text>/g)?.length).toBe(4);
    expect(svg.match(/>O<\/text>/g)?.length).toBe(2);
    expect(svg.match(/<line /g)?.length).toBeGreaterThan(14);
  }, SLOW);

  test("a Molfile gives the drawing of its atoms", async () => {
    const result = await run("mol", "svg", ETHANOL_MOL);
    const svg = text(result.bytes);
    expect(result.backend).toBe("chem/openchemlib");
    expect(xmlErrors(svg)).toEqual([]);
    expect(svg).toContain(">O</text>");
    expect(svg).toContain(">H</text>");
  }, SLOW);

  test("the SVG holds no pointer element and no toolkit style rule", async () => {
    const svg = text((await run("mol", "svg", ETHANOL_MOL)).bytes);
    expect(svg).not.toContain("event");
    expect(svg).not.toContain("pointer-events");
    expect(svg.match(/id="[^"]*"/g)).toEqual(['id="chem"']);
  }, SLOW);

  test("the SVG is cropped to the structure: benzene is smaller than the canvas and than caffeine", async () => {
    const size = (svg: string): number[] => /^<svg [^>]*width="(\d+)px" height="(\d+)px"/.exec(svg)!.slice(1).map(Number);
    const benzene = size(text((await run("smiles", "svg", BENZENE)).bytes));
    const caffeine = size(text((await run("smiles", "svg", CAFFEINE)).bytes));
    expect(benzene[0]!).toBeLessThan(caffeine[0]!);
    expect(caffeine[0]!).toBeLessThan(300);
    expect(caffeine[1]!).toBeLessThan(300);
    expect(benzene[0]!).toBeGreaterThan(40);
  }, SLOW);

  test("the same request gives the same bytes, also after another structure", async () => {
    const first = await run("smiles", "svg", CAFFEINE);
    await run("smiles", "svg", BENZENE);
    expect(text((await run("smiles", "svg", CAFFEINE)).bytes)).toBe(text(first.bytes));
  }, SLOW);

  test("the pair takes no option", async () => {
    for (const type of TYPES) {
      const err = await rejectionOf(run(type, "svg", type === "smiles" ? CAFFEINE : ETHANOL_MOL, { scale: 2 }));
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toContain("scale");
    }
  }, SLOW);

  test("a byte source rejects with E_INPUT: the two types are text", async () => {
    const err = await rejectionOf(run("smiles", "svg", new TextEncoder().encode(CAFFEINE) as never));
    expect(err.code).toBe("E_INPUT");
  }, SLOW);
});

describe("the rejections of a chem render", () => {
  test("a source over maxSourceBytes rejects with E_LIMIT before the stage", async () => {
    const err = await rejectionOf(run("smiles", "svg", CAFFEINE, {}, { maxSourceBytes: 10 }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("source is 26 bytes; the limit is 10");
  }, SLOW);

  test("a SMILES text over the atom limit rejects with E_LIMIT", async () => {
    const err = await rejectionOf(run("smiles", "svg", "C".repeat(MAX_CHEM_ATOMS + 1)));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the SMILES text has more than 500 atoms");
  }, SLOW);

  test("a Molfile over the atom limit rejects with E_LIMIT", async () => {
    const err = await rejectionOf(run("mol", "svg", ETHANOL_MOL.replace("  3  2", "999  2")));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the Molfile has 999 atoms; the limit is 500 atoms");
  }, SLOW);

  test("a dense graph that the toolkit cannot finish rejects with E_LIMIT in less than the time limit", async () => {
    // A complete graph of 10 atoms does not end in 15 s in the toolkit. The ring limit stops it first.
    let smiles = "";
    const label = (a: number, b: number): string => "%" + String(10 + a * 10 + b);
    for (let a = 0; a < 10; a++) {
      smiles += "[C]";
      for (let b = 0; b < 10; b++) if (a !== b) smiles += label(Math.min(a, b), Math.max(a, b));
    }
    const started = Date.now();
    const err = await rejectionOf(run("smiles", "svg", smiles, {}, { timeoutMs: 30000 }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("more than 8 bonds");
    expect(Date.now() - started).toBeLessThan(10000);
  }, SLOW);

  test("a control character rejects with E_INPUT", async () => {
    const err = await rejectionOf(run("smiles", "svg", "CC\u0001C"));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("U+0001");
  }, SLOW);

  test("a SMILES text that passes the scan and that the toolkit cannot read rejects with E_INPUT and the toolkit message", async () => {
    const err = await rejectionOf(run("smiles", "svg", "[Xx]"));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toStartWith("the toolkit cannot read the SMILES text: ");
    expect(err.message).not.toContain("Class$");
  }, SLOW);

  test("a Molfile that the toolkit cannot read rejects with E_INPUT", async () => {
    // A bond line with no bond type.
    const err = await rejectionOf(run("mol", "svg", ETHANOL_MOL.replace("  1  2  1  0  0  0  0", "  1  2")));
    expect(err.code).toBe("E_INPUT");
  }, SLOW);

  test("an empty source rejects with E_INPUT", async () => {
    expect((await rejectionOf(run("smiles", "svg", ""))).code).toBe("E_INPUT");
    expect((await rejectionOf(run("mol", "svg", ""))).code).toBe("E_INPUT");
  }, SLOW);
});

describe("smiles and mol to png", () => {
  test("the png holds the bonds and the atom labels: it is not blank", async () => {
    const result = await run("smiles", "png", CAFFEINE, {}, { assetsUrl: ASSETS });
    expect(result.mime).toBe("image/png");
    expect(result.backend).toBe("chem/openchemlib+raster/resvg");
    const png = decodePng(result.bytes);
    expect(png.width).toBeGreaterThan(80);
    expect(countDarkPixels(png)).toBeGreaterThan(200);
  }, SLOW);

  test("the atom labels draw pixels: the blue of nitrogen and the red of oxygen are in the png", async () => {
    const png = decodePng((await run("smiles", "png", CAFFEINE, { scale: 2 }, { assetsUrl: ASSETS })).bytes);
    let blue = 0;
    let red = 0;
    for (let i = 0; i < png.rgba.length; i += 4) {
      const [r, g, b, a] = [png.rgba[i]!, png.rgba[i + 1]!, png.rgba[i + 2]!, png.rgba[i + 3]!];
      // The label colours of the toolkit: rgb(48,80,248) for N and rgb(255,13,13) for O. The bonds are black.
      if (a > 200 && b > 200 && r < 100 && g < 120) blue++;
      if (a > 200 && r > 200 && g < 60 && b < 60) red++;
    }
    expect(blue).toBeGreaterThan(40);
    expect(red).toBeGreaterThan(20);
  }, SLOW);

  test("two molecules give two different images", async () => {
    const caffeine = await run("smiles", "png", CAFFEINE, {}, { assetsUrl: ASSETS });
    const benzene = await run("smiles", "png", BENZENE, {}, { assetsUrl: ASSETS });
    expect(Buffer.from(caffeine.bytes).equals(Buffer.from(benzene.bytes))).toBe(false);
    // Pyridine has the ring of benzene and one label. The label is the only difference.
    const pyridine = decodePng((await run("smiles", "png", "c1ccncc1", {}, { assetsUrl: ASSETS })).bytes);
    expect(countDarkPixels(pyridine)).not.toBe(countDarkPixels(decodePng(benzene.bytes)));
  }, SLOW);

  test("the option scale multiplies the size, and a Molfile gives a png too", async () => {
    const one = decodePng((await run("mol", "png", ETHANOL_MOL, {}, { assetsUrl: ASSETS })).bytes);
    const two = decodePng((await run("mol", "png", ETHANOL_MOL, { scale: 2 }, { assetsUrl: ASSETS })).bytes);
    expect(two.width).toBe(one.width * 2);
    expect(two.height).toBe(one.height * 2);
    expect(countDarkPixels(one)).toBeGreaterThan(20);
  }, SLOW);

  test("a bad scale and an unknown option reject with E_INPUT", async () => {
    expect((await rejectionOf(run("smiles", "png", CAFFEINE, { scale: 0 }))).code).toBe("E_INPUT");
    expect((await rejectionOf(run("smiles", "png", CAFFEINE, { lenient: true }))).code).toBe("E_INPUT");
    const direct = await rejectionOf(renderPng(job("smiles", "png", CAFFEINE, { width: 3 })));
    expect(direct.code).toBe("E_INPUT");
    expect(direct.message).toBe("smiles takes no option width");
  }, SLOW);
});

describe("the chem backends, called directly", () => {
  test("the svg backend rejects each option", async () => {
    const err = await rejectionOf(renderSvg(job("mol", "svg", ETHANOL_MOL, { scale: 1 })));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("mol takes no option scale");
  }, SLOW);

  test("the pdf backend draws first and then reaches the browser launch, which names the missing path", async () => {
    const err = await rejectionOf(renderPdf(job("smiles", "pdf", CAFFEINE)));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(err.message).toContain(NO_BROWSER);
  }, SLOW);

  test("the pdf backend rejects a bad source and an option before the browser", async () => {
    expect((await rejectionOf(renderPdf(job("smiles", "pdf", "C(")))).code).toBe("E_INPUT");
    expect((await rejectionOf(renderPdf(job("smiles", "pdf", CAFFEINE, { scale: 2 })))).code).toBe("E_INPUT");
  }, SLOW);

  test("smiles to pdf through render without a browser rejects with E_STAGE_MISSING", async () => {
    const err = await rejectionOf(run("smiles", "pdf", CAFFEINE));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(err.message).toContain("SCIENG_BROWSER");
  }, SLOW);
});

describe("the toolkit loads on first use only", () => {
  /** Each .ts file under src, with its path relative to src and with forward slashes. */
  function sources(dir = SRC, prefix = ""): { path: string; text: string }[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      if (entry.isDirectory()) return sources(join(dir, entry.name), `${prefix}${entry.name}/`);
      return entry.name.endsWith(".ts") ? [{ path: prefix + entry.name, text: readFileSync(join(dir, entry.name), "utf8") }] : [];
    });
  }

  test("no file of src imports openchemlib with a static import, and only src/chem/draw.ts imports it at all", () => {
    const files = sources();
    expect(files.length).toBeGreaterThan(50);
    const importers = files.filter((file) => /(?:from|import)\s*\(?\s*["']openchemlib/.test(file.text)).map((file) => file.path);
    expect(importers).toEqual(["chem/draw.ts"]);
    const draw = files.find((file) => file.path === "chem/draw.ts")!.text;
    expect(draw).toContain('import("openchemlib")');
    expect(draw).not.toMatch(/from\s*["']openchemlib/);
    expect(draw).not.toMatch(/^import\s*["']openchemlib/m);
  });

  test("no stage outside src/chem imports a module of src/chem", () => {
    const outside = sources().filter((file) => !file.path.startsWith("chem/") && /from\s*["'][./]+\/chem\//.test(file.text));
    expect(outside.map((file) => file.path)).toEqual([]);
  });

  test("the ./chem subpath exports the drawing, the checks and the limits", () => {
    expect(Object.keys(chemSubpath).sort()).toEqual([
      "MAX_ATOM_BONDS",
      "MAX_CHEM_ATOMS",
      "MAX_CHEM_RINGS",
      "MAX_SDF_COLUMNS",
      "MAX_SDF_FIELDS",
      "MAX_SDF_GRID",
      "MAX_SDF_LABEL_CHARS",
      "MAX_SDF_NAME_CHARS",
      "MAX_SDF_RECORDS",
      "MAX_SDF_VALUE_CHARS",
      "MAX_SMILES_CHARS",
      "checkMolfile",
      "checkSdfRecord",
      "checkSmiles",
      "chemToSvg",
      "readSdf",
      "sdfToSvg",
      "selectSdfRecord",
    ]);
  });

  test("the toolkit never gets a call of its network function", () => {
    const text = sources().filter((file) => file.path.startsWith("chem/")).map((file) => file.text).join("\n");
    expect(text).not.toContain("registerFromUrl");
    expect(text).not.toContain("fetch(");
  });
});
