import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MAX_SIDE } from "../../src/browser/input.ts";
import { capabilitiesWithRegistry, checkWithDeps } from "../../src/core.ts";
import type { CheckRequest } from "../../src/index.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { render as renderPdf } from "../../src/wavedrom/backend-pdf.ts";
import { renderWavedromSvg } from "../../src/wavedrom/render.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

const SOURCE = JSON.stringify({
  signal: [
    { name: "clk", wave: "p...." },
    { name: "bus", wave: "x=.=x", data: ["head", "body"] },
  ],
});
const NONE = { allowNetwork: "none" } as const;
/** A path with no file. A render that reaches the browser launch rejects with E_STAGE_MISSING and names this path. */
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-wavedrom-png-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));

/** The width and the height of a PNG, from its header. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe("the wavedrom pairs in the registry", () => {
  test("each pair is built in, and its module file exists", () => {
    const backends = { svg: "wavedrom/svg", png: "wavedrom/svg+raster/resvg", pdf: "wavedrom/svg+browser/chromium" };
    for (const [format, backend] of Object.entries(backends)) {
      const entry = DEFAULT_REGISTRY[`wavedrom:${format}`];
      expect(entry?.backend).toBe(backend);
      expect(entry?.moduleUrl).toContain(`/wavedrom/backend-${format}.`);
      expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
    }
  });

  test("svg and png need the wavedrom stage and are ready, and pdf needs the browser stage", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    const of = (format: string) => caps.find((c) => c.type === "wavedrom" && c.format === format);
    expect(of("svg")).toMatchObject({ stage: "wavedrom", ready: true });
    expect(of("png")).toMatchObject({ stage: "wavedrom", ready: true });
    expect(of("pdf")).toMatchObject({ stage: "browser", ready: false });
  });
});

describe("wavedrom through render", () => {
  test("svg is the drawing of the stage, with the mime type and the backend name", async () => {
    const result = await renderIsolated({ type: "wavedrom", source: SOURCE, format: "svg" }, NONE);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("wavedrom/svg");
    expect(new TextDecoder().decode(result.bytes)).toBe(renderWavedromSvg(SOURCE).svg);
    expect(result.warnings).toEqual([]);
  });

  test("the warnings of the reader come through the worker", async () => {
    const result = await renderIsolated({ type: "wavedrom", source: '{"signal":[{"wave":"0"}],"reg":{}}', format: "svg" }, NONE);
    expect(result.warnings).toEqual(["the diagram ignores the top-level key reg"]);
  });

  test("png has the size of the diagram, and the option scale multiplies it", async () => {
    const one = await renderIsolated({ type: "wavedrom", source: SOURCE, format: "png" }, { ...NONE, assetsUrl: ASSETS });
    expect([...one.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(one.backend).toBe("wavedrom/svg+raster/resvg");
    // 10 margin, 3 characters of 7.5, 10 gap, 5 columns of 40, 10 margin: 252.5 wide. 2 rows: 100 high.
    expect(pngSize(one.bytes)).toEqual({ width: 253, height: 100 });
    const two = await renderIsolated({ type: "wavedrom", source: SOURCE, format: "png", options: { scale: 2 } }, { ...NONE, assetsUrl: ASSETS });
    expect(pngSize(two.bytes)).toEqual({ width: 505, height: 200 });
  });

  test("png keeps the warnings of the reader", async () => {
    const result = await renderIsolated({ type: "wavedrom", source: '{"signal":[{"wave":"0","over":"a"}]}', format: "png" }, { ...NONE, assetsUrl: ASSETS });
    expect(result.warnings).toEqual(['signal "" at signal[0]: the diagram ignores the key over']);
  });

  test("an option that the pair does not take rejects with E_INPUT", async () => {
    for (const [format, options] of [["svg", { scale: 2 }], ["pdf", { scale: 2 }], ["png", { lenient: true }], ["png", { scale: 0 }], ["png", { scale: "2" }]] as const) {
      const err = await rejectionOf(renderIsolated({ type: "wavedrom", source: SOURCE, format, options }, { ...NONE, assetsUrl: ASSETS, browser: NO_BROWSER }));
      expect(err.code).toBe("E_INPUT");
    }
  });

  test("a source with a key that has no quotes rejects with E_INPUT and tells that the source must be JSON", async () => {
    const err = await rejectionOf(renderIsolated({ type: "wavedrom", source: "{ signal: [{ name: 'clk', wave: 'p.' }] }", format: "svg" }, NONE));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("the wavedrom source must be JSON");
  });

  test("a bad wave character keeps its code and its message through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "wavedrom", source: '{"signal":[{"name":"a","wave":"01k"}]}', format: "png" }, { ...NONE, assetsUrl: ASSETS }));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe('signal "a" at signal[0]: unknown wave character "k" at position 3');
  });

  test("a source over a limit rejects with E_LIMIT", async () => {
    const source = JSON.stringify({ signal: Array.from({ length: 257 }, () => ({})) });
    const err = await rejectionOf(renderIsolated({ type: "wavedrom", source, format: "svg" }, NONE));
    expect(err.code).toBe("E_LIMIT");
  });

  test("pdf with no browser path rejects with E_STAGE_MISSING", async () => {
    const err = await rejectionOf(renderIsolated({ type: "wavedrom", source: SOURCE, format: "pdf" }, NONE));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(err.message).toContain("SCIENG_BROWSER");
  });

  test.skipIf(!haveBrowser)("pdf has the pdf signature", async () => {
    const result = await renderIsolated({ type: "wavedrom", source: SOURCE, format: "pdf" }, { ...NONE, browser: BROWSER });
    expect(new TextDecoder().decode(result.bytes.slice(0, 5))).toBe("%PDF-");
    expect(result.backend).toBe("wavedrom/svg+browser/chromium");
  }, 60000);
});

describe("the wavedrom pdf backend", () => {
  const job = (source: string): WorkerJob["request"] => ({ type: "wavedrom", format: "pdf", source, options: {}, settings: testSettings({ browser: NO_BROWSER }) });

  test("a diagram wider than the page limit rejects with E_LIMIT before the browser starts", async () => {
    // 410 columns of 40 are 16400 wide, with the margins 16420.
    const err = await rejectionOf(renderPdf(job(JSON.stringify({ signal: [{ wave: "0".repeat(410) }] }))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`the pdf page of a timing diagram is at most ${MAX_SIDE} CSS pixels on each side; this diagram has width 16420 and height 60`);
  });

  test("a diagram at the page limit goes to the browser stage", async () => {
    // 409 columns are 16360 wide, with the margins 16380. With a name of 3 characters and the gap: 16412.5.
    const err = await rejectionOf(renderPdf(job(JSON.stringify({ signal: [{ wave: "0".repeat(409) }] }))));
    expect(err.code).toBe("E_STAGE_MISSING");
    const wide = await rejectionOf(renderPdf(job(JSON.stringify({ signal: [{ name: "abc", wave: "0".repeat(409) }] }))));
    expect(wide.code).toBe("E_LIMIT");
  });

  test("a diagram higher than the page limit does not exist: 256 rows are 10260 high", async () => {
    const err = await rejectionOf(renderPdf(job(JSON.stringify({ signal: Array.from({ length: 256 }, () => ({ wave: "0" })) }))));
    expect(err.code).toBe("E_STAGE_MISSING");
  });

  test("a bad source rejects with E_INPUT before the browser starts", async () => {
    const err = await rejectionOf(renderPdf(job("{signal:[]}")));
    expect(err.code).toBe("E_INPUT");
  });
});

describe("the check of a wavedrom source", () => {
  const check = (value: unknown) => checkWithDeps({ type: "wavedrom", source: typeof value === "string" ? value : JSON.stringify(value) } as CheckRequest, {}, ISOLATED_CONFIG_DEPS);
  const signal = [{ name: "x", wave: "01..", node: ".a.B" }, { name: "y", wave: "0.1.", node: "..c" }];
  const fault = (code: "E_INPUT" | "E_LIMIT" | "E_UNSUPPORTED", message: string) => ({ diagnostics: [{ code, ...(code === "E_LIMIT" ? { limit: "unregistered" as const } : {}), severity: "error" as const, message }] });

  test("a good source with each new key gives an empty list", async () => {
    expect(await check({ signal, edge: ["a~>c t"], head: { text: "H", tick: 0 }, foot: { tock: 1 }, config: { hscale: 2 } })).toEqual({ diagnostics: [] });
  });

  test("a fault of the reader has the place in its message", async () => {
    expect(await check({ signal: [{ name: "d", wave: "01Q" }] })).toEqual(fault("E_INPUT", 'signal "d" at signal[0]: unknown wave character "Q" at position 3'));
    expect(await check("{ signal: [] }")).toMatchObject({ diagnostics: [{ code: "E_INPUT", severity: "error" }] });
  });

  test("a fault of each new key has its place", async () => {
    expect(await check({ signal: [{ name: "x", wave: "0...", node: "a..a" }] })).toEqual(
      fault("E_INPUT", 'signal "x" at signal[0]: the node "a" at position 4 has the name of the node at position 1 of signal "x" at signal[0]'),
    );
    expect(await check({ signal, edge: ["a-c", "a-q"] })).toEqual(fault("E_INPUT", 'edge[1] names the node "q", and no signal declares it'));
    expect(await check({ signal, edge: ["a=>c"] })).toEqual(fault("E_INPUT", 'edge[0]: unknown shape "=>"'));
    expect(await check({ signal, head: { text: ["tspan", "x"] } })).toEqual(fault("E_UNSUPPORTED", "head.text is a JsonML array; the reader reads only plain text"));
    expect(await check({ signal, foot: { tick: 0.5 } })).toEqual(fault("E_INPUT", "foot.tick must be a whole number from -1000000 to 1000000"));
    expect(await check({ signal, config: { hscale: 9 } })).toEqual(fault("E_INPUT", "config.hscale must be a whole number from 1 to 8"));
    expect(await check({ signal, edge: Array.from({ length: 257 }, () => "a-c") })).toEqual(fault("E_LIMIT", "the wavedrom source has more than 256 edges"));
  });

  test("the warnings of the reader follow as W_STAGE", async () => {
    expect((await check({ signal, config: { skin: "narrow" }, reg: [] })).diagnostics).toEqual([
      { code: "W_STAGE", severity: "warning", message: "the diagram ignores the top-level key reg" },
      { code: "W_STAGE", severity: "warning", message: "the diagram ignores the key skin of config" },
    ]);
  });
});
