import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MAX_SIDE } from "../../src/browser/input.ts";
import { capabilitiesWithRegistry } from "../../src/core.ts";
import { PAIRS } from "../../src/pairs.ts";
import { plotToSvg } from "../../src/plot/plotter.ts";
import { render as renderPdf } from "../../src/plot/backend-pdf.ts";
import { DEFAULT_REGISTRY, registryKey } from "../../src/registry.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

/** A path with no file. A render that reaches the browser launch rejects with E_STAGE_MISSING and names this path. */
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";

const figure = (layout: Record<string, unknown> = {}): string =>
  JSON.stringify({ data: [{ type: "scatter", mode: "lines", x: [0, 1, 2], y: [0, 1, 4] }], layout });

function job(source: string, options: Record<string, unknown> = {}): WorkerJob["request"] {
  return { type: "plot", format: "pdf", source, options, settings: testSettings({ browser: NO_BROWSER }) };
}

describe("the plot to pdf pair in the registry", () => {
  test("is built in, names the browser stage, and its module file exists", () => {
    const entry = DEFAULT_REGISTRY["plot:pdf"];
    expect(entry?.backend).toBe("plot/svg+browser/chromium");
    expect(entry?.moduleUrl).toContain("/plot/backend-pdf.");
    expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
  });

  test("every pair of the design table has a backend, and no backend has a pair outside the table", () => {
    const pairKeys = PAIRS.map((p) => registryKey(p.type, p.format)).sort();
    expect(Object.keys(DEFAULT_REGISTRY).sort()).toEqual(pairKeys);
    expect(pairKeys.length).toBe(326);
  });

  test("capabilities reports the pair not ready without a browser path and ready with one", async () => {
    const without = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    const cap = without.find((c) => c.type === "plot" && c.format === "pdf");
    expect(cap?.stage).toBe("browser");
    expect(cap?.ready).toBe(false);
    expect(cap?.reason).toContain("SCIENG_BROWSER");
    const withBrowser = await capabilitiesWithRegistry({ browser: NO_BROWSER }, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    expect(withBrowser.find((c) => c.type === "plot" && c.format === "pdf")?.ready).toBe(true);
  });
});

describe("plot to pdf through render without a browser", () => {
  test("rejects with E_STAGE_MISSING", async () => {
    const err = await rejectionOf(renderIsolated({ type: "plot", format: "pdf", source: figure() }));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(err.message).toContain("SCIENG_BROWSER");
  });

  test("a source over maxSourceBytes still rejects with E_LIMIT first", async () => {
    const err = await rejectionOf(renderIsolated({ type: "plot", format: "pdf", source: figure() }, { maxSourceBytes: 10, browser: NO_BROWSER }));
    expect(err.code).toBe("E_LIMIT");
  });
});

describe("plot to pdf checks its input before the browser starts", () => {
  test("a figure that fits reaches the browser launch, which names the missing path", async () => {
    const err = await rejectionOf(renderPdf(job(figure())));
    expect(err.code).toBe("E_STAGE_MISSING");
    expect(err.message).toContain(NO_BROWSER);
  });

  test("an option that the pair does not take rejects with E_INPUT", async () => {
    const err = await rejectionOf(renderPdf(job(figure(), { scale: 2 })));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("scale");
  });

  test("lenient must be true or false", async () => {
    const err = await rejectionOf(renderPdf(job(figure(), { lenient: "yes" })));
    expect(err.code).toBe("E_INPUT");
  });

  test("a figure key outside the subset rejects with E_INPUT, and lenient lets the figure reach the launch", async () => {
    const source = figure({ margin: { l: 1 } });
    expect((await rejectionOf(renderPdf(job(source)))).code).toBe("E_INPUT");
    expect((await rejectionOf(renderPdf(job(source, { lenient: true })))).code).toBe("E_STAGE_MISSING");
  });

  test("a figure width over the page limit rejects with E_LIMIT and names the width and the limit", async () => {
    const err = await rejectionOf(renderPdf(job(figure({ width: MAX_SIDE + 1 }))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain(`width ${MAX_SIDE + 1}`);
    expect(err.message).toContain(String(MAX_SIDE));
  });

  test("a figure height over the page limit rejects with E_LIMIT", async () => {
    const err = await rejectionOf(renderPdf(job(figure({ height: MAX_SIDE + 1 }))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain(`height ${MAX_SIDE + 1}`);
  });

  test("a figure of exactly the limit passes the check", async () => {
    const err = await rejectionOf(renderPdf(job(figure({ width: MAX_SIDE, height: MAX_SIDE }))));
    expect(err.code).toBe("E_STAGE_MISSING");
  });
});

describe("plotToSvg reports the figure size", () => {
  test("the default size is 700 by 450", () => {
    const out = plotToSvg(figure());
    expect({ width: out.width, height: out.height }).toEqual({ width: 700, height: 450 });
  });

  test("the layout size is reported, and it is the size of the svg root", () => {
    const out = plotToSvg(figure({ width: 400, height: 300 }));
    expect({ width: out.width, height: out.height }).toEqual({ width: 400, height: 300 });
    expect(out.svg).toContain('width="400" height="300"');
  });
});
