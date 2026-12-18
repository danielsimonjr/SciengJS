import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { check } from "../../src/index.ts";
import { SCXML_NAMESPACE } from "../../src/scxml/model.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { rejectionOf } from "../support/rejections.ts";
import { renderIsolated } from "../support/test-registry.ts";

const SOURCE = `<scxml xmlns="${SCXML_NAMESPACE}" name="Lamp">\n<state id="off"><transition event="switch" cond="power" target="on"/></state><state id="on"><state id="dim"/></state></scxml>`;
const NONE = { allowNetwork: "none" } as const;
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-scxml-png-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));

describe("scxml through render", () => {
  test("svg goes through the graph stage and holds each id and the label", async () => {
    const result = await renderIsolated({ type: "scxml", source: SOURCE, format: "svg" }, NONE);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("scxml/graph");
    const svg = new TextDecoder().decode(result.bytes);
    for (const text of [">off</text>", ">on</text>", ">dim</text>", ">switch [power]</text>", ">Lamp</text>"]) expect(svg).toContain(text);
    expect(result.warnings).toEqual([]);
  });

  test("a byte source rejects, because the input type takes text", async () => {
    const err = await rejectionOf(renderIsolated({ type: "scxml", source: new TextEncoder().encode(SOURCE), format: "svg" }, NONE));
    expect([err.code, err.message]).toEqual(["E_INPUT", "scxml takes text, not bytes"]);
  });

  test("json gives the graph schema with no layout", async () => {
    const result = await renderIsolated({ type: "scxml", source: SOURCE, format: "json" }, NONE);
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("scxml/structure");
    const value = JSON.parse(new TextDecoder().decode(result.bytes)) as { schema: string; source: string; nodes: { id: string }[]; edges: { label?: string }[] };
    expect([value.schema, value.source]).toEqual(["graph", "scxml"]);
    expect(value.nodes.map((node) => node.id)).toEqual(["[chart initial]", "off", "on", "[initial] on", "dim"]);
    expect(value.edges.map((edge) => edge.label)).toEqual([undefined, undefined, "switch [power]"]);
  });

  test("png has the PNG signature and keeps the warnings of the mapper", async () => {
    const source = SOURCE.replace("</scxml>", "<note/></scxml>");
    const result = await renderIsolated({ type: "scxml", source, format: "png", options: { scale: 2 } }, { ...NONE, assetsUrl: ASSETS });
    expect([...result.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(result.backend).toBe("scxml/graph+raster/resvg");
    expect(result.warnings).toContain("line 2: the engine does not draw the element note (1 in the chart)");
  });

  test("an error of the XML reader keeps its code, its line and its column through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "scxml", source: `<?xml version="1.0"?>\n  <!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/hostname">]>\n${SOURCE}`, format: "svg" }, NONE));
    expect([err.code, err.line, err.column]).toEqual(["E_INPUT", 2, 3]);
    expect(err.message).toBe("line 2: a DOCTYPE declaration is not permitted; the reader reads no DTD and expands no entity");
  });

  test("a target that names no state keeps the position of its transition through the worker, for svg and for json", async () => {
    for (const format of ["svg", "json"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "scxml", source: SOURCE.replace(`target="on"`, `target="up"`), format }, NONE));
      expect([err.code, err.line, err.column]).toEqual(["E_INPUT", 2, 17]);
      expect(err.message).toBe(`line 2: the target "up" of the transition names no state of the chart`);
    }
  });

  test("a chart over a limit of the mapper is E_LIMIT through the worker", async () => {
    const source = `<scxml xmlns="${SCXML_NAMESPACE}">${"<state/>".repeat(501)}</scxml>`;
    const err = await rejectionOf(renderIsolated({ type: "scxml", source, format: "svg" }, NONE));
    expect([err.code, err.line, err.message]).toEqual(["E_LIMIT", 1, "line 1: the chart holds more than 500 states"]);
  });

  test("a nesting error is E_LIMIT through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "scxml", source: "<a>".repeat(300), format: "svg" }, NONE));
    expect([err.code, err.line, err.column]).toEqual(["E_LIMIT", 1, 769]);
  });

  test("a chart of 129 nested states draws, and a chart at the nesting limit of the reader rejects with the drawing limit", async () => {
    const chart = (n: number): string => `<scxml xmlns="${SCXML_NAMESPACE}">${"<state>".repeat(n)}${"</state>".repeat(n)}</scxml>`;
    const result = await renderIsolated({ type: "scxml", source: chart(129), format: "svg" }, NONE);
    expect(new TextDecoder().decode(result.bytes)).toContain("<title>cluster_127</title>");
    for (const n of [130, 255]) {
      const err = await rejectionOf(renderIsolated({ type: "scxml", source: chart(n), format: "svg" }, NONE));
      expect([err.code, err.message]).toEqual(["E_LIMIT", "the drawing nests deeper than 128 levels"]);
    }
  }, 30000);

  test("a png scale over the maximum rejects, and the svg and json pairs take no option", async () => {
    const scale = await rejectionOf(renderIsolated({ type: "scxml", source: SOURCE, format: "png", options: { scale: 1000 } }, { ...NONE, assetsUrl: ASSETS }));
    expect(scale.code).toBe("E_INPUT");
    for (const format of ["svg", "json"] as const) {
      const option = await rejectionOf(renderIsolated({ type: "scxml", source: SOURCE, format, options: { scale: 2 } }, NONE));
      expect(option.code).toBe("E_INPUT");
      expect(option.message).toContain("takes no option scale");
    }
  });

  test.skipIf(!haveBrowser)("pdf has the pdf signature", async () => {
    const result = await renderIsolated({ type: "scxml", source: SOURCE, format: "pdf" }, { ...NONE, browser: BROWSER });
    expect(new TextDecoder().decode(result.bytes.slice(0, 5))).toBe("%PDF-");
    expect(result.backend).toBe("scxml/graph+browser/chromium");
  }, 60000);

  test.skipIf(!haveBrowser)("webp and jpeg come from the browser stage", async () => {
    const webp = await renderIsolated({ type: "scxml", source: SOURCE, format: "webp" }, { ...NONE, browser: BROWSER, assetsUrl: ASSETS });
    expect(new TextDecoder().decode(webp.bytes.slice(8, 12))).toBe("WEBP");
    const jpeg = await renderIsolated({ type: "scxml", source: SOURCE, format: "jpeg" }, { ...NONE, browser: BROWSER, assetsUrl: ASSETS });
    expect([...jpeg.bytes.slice(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(jpeg.backend).toBe("scxml/graph+browser/chromium");
  }, 60000);
});

describe("scxml through check", () => {
  test("a good chart gives no diagnostic, and a warning of the mapper is a W_STAGE diagnostic", async () => {
    expect((await check({ type: "scxml", source: SOURCE }, NONE)).diagnostics).toEqual([]);
    const out = await check({ type: "scxml", source: SOURCE.replace("</scxml>", "<note/></scxml>") }, NONE);
    expect(out.diagnostics.map((d) => [d.code, d.severity, d.line])).toEqual([["W_STAGE", "warning", 2]]);
  });

  test("a target that names no state gives one error with the line and the column of the transition", async () => {
    const out = await check({ type: "scxml", source: SOURCE.replace(`target="on"`, `target="up"`) }, NONE);
    expect(out.diagnostics).toHaveLength(1);
    expect(out.diagnostics[0]).toMatchObject({ code: "E_INPUT", severity: "error", line: 2, column: 17, message: `line 2: the target "up" of the transition names no state of the chart` });
  });

  test("an initial that names no state, a fault of the XML and a chart over a limit give their code and position", async () => {
    const initial = await check({ type: "scxml", source: SOURCE.replace(`name="Lamp"`, `initial="lamp"`) }, NONE);
    expect(initial.diagnostics.map((d) => [d.code, d.line, d.column])).toEqual([["E_INPUT", 1, 1]]);
    const xml = await check({ type: "scxml", source: SOURCE.replace("</scxml>", "") }, NONE);
    expect(xml.diagnostics.map((d) => d.code)).toEqual(["E_INPUT"]);
    const limit = await check({ type: "scxml", source: `<scxml xmlns="${SCXML_NAMESPACE}">\n${"<state/>".repeat(501)}</scxml>` }, NONE);
    expect(limit.diagnostics.map((d) => [d.code, d.line, d.column])).toEqual([["E_LIMIT", 2, 4001]]);
  });

  test("the check runs no layout: a chart that is slow to draw checks fast", async () => {
    const states = Array.from({ length: 400 }, (_, index) => `<state id="s${index}"><transition target="s${(index * 7 + 1) % 400}"/><transition event="e" target="s${(index * 13 + 5) % 400}"/></state>`).join("");
    const start = performance.now();
    const out = await check({ type: "scxml", source: `<scxml xmlns="${SCXML_NAMESPACE}">${states}</scxml>` }, NONE);
    expect(out.diagnostics).toEqual([]);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});
