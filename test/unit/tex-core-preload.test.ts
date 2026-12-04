// The core TeX bundle loads once in the parent process. Each fresh render worker gets a copy of its files.
import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { renderWithRegistry } from "../../src/core.ts";
import { RenderError } from "../../src/errors.ts";
import { DEFAULT_REGISTRY, type Registry } from "../../src/registry.ts";
import { findBundle, loadBundleBytes, texCoreFiles, unpackBundle } from "../../src/tex/bundles.ts";
import { scanWork } from "../../src/tex/scan-work.ts";
import { loadCore } from "../../src/tex/stage.ts";
import { ISOLATED_CONFIG_DEPS, TEST_REGISTRY } from "../support/test-registry.ts";
import { testSettings } from "../support/settings.ts";

const scratch: string[] = [];
/** An empty cache folder. The suite removes each one in afterAll. */
function emptyFolder(prefix: string): string {
  const folder = mkdtempSync(path.join(tmpdir(), prefix));
  scratch.push(folder);
  return folder;
}
afterAll(() => {
  for (const folder of scratch) rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
});

const STUB = TEST_REGISTRY["dot:svg"]!.moduleUrl;
const decode = (b: Uint8Array): unknown => JSON.parse(new TextDecoder().decode(b));
/** The smallest valid WASM module: the magic number and version 1. */
const EMPTY_WASM = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);

describe("the preload of a registry entry", () => {
  test("the backend receives the files that the preload returns", async () => {
    const files = new Map([["a.tex", new Uint8Array([1, 2])]]);
    const registry: Registry = { "dot:svg": { backend: "test/fixed", moduleUrl: STUB, preload: async () => files } };
    const out = await renderWithRegistry({ type: "dot", format: "svg", source: "texcore" }, {}, registry, ISOLATED_CONFIG_DEPS);
    expect(decode(out.bytes)).toEqual(["a.tex"]);
  });

  test("an entry with no preload gives the backend no core files", async () => {
    const out = await renderWithRegistry({ type: "dot", format: "svg", source: "texcore" }, {}, TEST_REGISTRY, ISOLATED_CONFIG_DEPS);
    expect(decode(out.bytes)).toBeNull();
  });

  test("a preload error does not fail the render: the worker runs without the files and reports its own error", async () => {
    const registry: Registry = {
      "dot:svg": { backend: "test/fixed", moduleUrl: STUB, preload: async () => { throw new RenderError("E_STAGE_MISSING", "no core bundle"); } },
    };
    const out = await renderWithRegistry({ type: "dot", format: "svg", source: "texcore" }, {}, registry, ISOLATED_CONFIG_DEPS);
    expect(decode(out.bytes)).toBeNull();
  });
});

describe("the time and the error of a preload", () => {
  test("the time of the preload counts against timeoutMs", async () => {
    const registry: Registry = {
      "dot:svg": { backend: "test/fixed", moduleUrl: STUB, preload: () => new Promise((resolve) => setTimeout(() => resolve(undefined), 1500)) },
    };
    const t0 = performance.now();
    const err = await renderWithRegistry({ type: "dot", format: "svg", source: "loop" }, { timeoutMs: 2500 }, registry, ISOLATED_CONFIG_DEPS).catch((e: unknown) => e);
    expect((err as RenderError).code).toBe("E_TIMEOUT");
    expect(performance.now() - t0).toBeLessThan(3800);
  }, 20000);

  test("the worker reports the error of a failed core preload and does not load the bundle again", async () => {
    const registry: Registry = {
      "tikz:svg": { ...DEFAULT_REGISTRY["tikz:svg"]!, preload: async () => { throw new RenderError("E_INTEGRITY", "marker: the parent load failed"); } },
    };
    const empty = emptyFolder("scieng-preload-");
    const err = await renderWithRegistry({ type: "tikz", format: "svg", source: "\\begin{tikzpicture}\\end{tikzpicture}" }, { allowNetwork: "none", cacheDir: empty }, registry, ISOLATED_CONFIG_DEPS).catch((e: unknown) => e);
    expect((err as RenderError).code).toBe("E_INTEGRITY");
    expect((err as RenderError).message).toContain("marker");
  });
});

describe("the tikz preload", () => {
  test("the preload does not read the source: a large source of unclosed lines costs it no read", async () => {
    const preload = DEFAULT_REGISTRY["tikz:svg"]!.preload!;
    const empty = emptyFolder("scieng-preload-");
    scanWork.characters = 0;
    await preload(testSettings({ allowNetwork: "none", cacheDir: empty }), "\\usepackage{".repeat(200000)).catch(() => undefined);
    // The scan counts each character that it reads. A preload that scans the source would read more than 2 million.
    expect(scanWork.characters).toBe(0);
  });

  test("with no core bundle, a source with a GPL-only package still reports the package, not the bundle", async () => {
    const empty = emptyFolder("scieng-preload-");
    // A preload that does not reuse the core files of this process: another test of the same run can have loaded them.
    const registry: Registry = {
      "tikz:svg": {
        ...DEFAULT_REGISTRY["tikz:svg"]!,
        preload: (settings) => texCoreFiles(settings, async (s) => unpackBundle(await loadBundleBytes(findBundle("core"), s))),
      },
    };
    const source = String.raw`\usepackage{pgfplots}` + "\n" + String.raw`\begin{tikzpicture}\end{tikzpicture}`;
    const err = await renderWithRegistry({ type: "tikz", format: "svg", source }, { allowNetwork: "none", cacheDir: empty }, registry, ISOLATED_CONFIG_DEPS).catch((e: unknown) => e);
    expect((err as RenderError).code).toBe("E_UNSUPPORTED");
    const plain = await renderWithRegistry({ type: "tikz", format: "svg", source: "\\begin{tikzpicture}\\end{tikzpicture}" }, { allowNetwork: "none", cacheDir: empty }, registry, ISOLATED_CONFIG_DEPS).catch((e: unknown) => e);
    expect((plain as RenderError).code).toBe("E_STAGE_MISSING");
  });
});

describe("texCoreFiles", () => {
  test("the loader runs once per process; a second call returns the same files", async () => {
    let calls = 0;
    const load = async (): Promise<Map<string, Uint8Array>> => { calls++; return new Map([["x.tex", new Uint8Array([7])]]); };
    const settings = testSettings();
    const first = await texCoreFiles(settings, load);
    const second = await texCoreFiles(settings, load);
    expect(calls).toBe(1);
    expect(second).toBe(first);
  });
});

describe("loadCore with the files of the parent", () => {
  test("it builds the engine and the tree from settings.texCore and reads no cache", async () => {
    const texCore = new Map<string, Uint8Array>([
      ["engine.wasm", EMPTY_WASM],
      ["engine.symbols.json", new TextEncoder().encode("{}")],
      ["tex.pool", new Uint8Array([1])],
      ["scieng.fmt", new Uint8Array([2, 3])],
      ["a.tex", new Uint8Array([4])],
    ]);
    const empty = emptyFolder("scieng-no-cache-");
    const core = await loadCore(testSettings({ allowNetwork: "none", cacheDir: empty, texCore }));
    expect(core.format.bytes).toEqual(new Uint8Array([2, 3]));
    expect(core.tree.get("a.tex")).toEqual(new Uint8Array([4]));
    expect(core.tree.has("scieng.fmt")).toBe(false);
  });
});
