import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { check } from "../../src/index.ts";
import { CMMN_NAMESPACE } from "../../src/cmmn/model.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { rejectionOf } from "../support/rejections.ts";
import { renderIsolated } from "../support/test-registry.ts";

const wrap = (body: string): string => `<definitions xmlns="${CMMN_NAMESPACE}"><case><casePlanModel id="plan" name="Claim">\n${body}</casePlanModel></case></definitions>`;
const BODY = `<planItem id="a" definitionRef="t" name="Review"/><planItem id="b" definitionRef="s"><entryCriterion sentryRef="y"/></planItem><humanTask id="t"/><stage id="s" name="Pay"><planItem id="c" definitionRef="t"/></stage><sentry id="y"><planItemOnPart sourceRef="a"><standardEvent>complete</standardEvent></planItemOnPart><ifPart><condition>ok</condition></ifPart></sentry>`;
const SOURCE = wrap(BODY);
const NONE = { allowNetwork: "none" } as const;
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-cmmn-png-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));

describe("cmmn through render", () => {
  test("svg goes through the graph stage and holds each name and the label", async () => {
    const result = await renderIsolated({ type: "cmmn", source: SOURCE, format: "svg" }, NONE);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("cmmn/graph");
    const svg = new TextDecoder().decode(result.bytes);
    for (const text of [">Claim</text>", ">Review</text>", ">Pay</text>", ">&lt;&lt;human&gt;&gt;</text>", ">complete [ok]</text>"]) expect(svg).toContain(text);
    expect(svg).toContain("<title>cluster_2</title>");
    expect(result.warnings).toEqual([]);
  });

  test("a byte source rejects, because the input type takes text", async () => {
    const err = await rejectionOf(renderIsolated({ type: "cmmn", source: new TextEncoder().encode(SOURCE), format: "svg" }, NONE));
    expect([err.code, err.message]).toEqual(["E_INPUT", "cmmn takes text, not bytes"]);
  });

  test("json gives the graph schema with no layout", async () => {
    const result = await renderIsolated({ type: "cmmn", source: SOURCE, format: "json" }, NONE);
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("cmmn/structure");
    const value = JSON.parse(new TextDecoder().decode(result.bytes)) as { schema: string; source: string; diagram: string; nodes: { id: string }[]; edges: { label?: string }[]; groups: { id: string }[] };
    expect([value.schema, value.source, value.diagram]).toEqual(["graph", "cmmn", "case"]);
    expect(value.nodes.map((node) => node.id)).toEqual(["plan", "a", "b", "c"]);
    expect(value.edges.map((edge) => edge.label)).toEqual(["complete [ok]"]);
    expect(value.groups.map((group) => group.id)).toEqual(["plan", "b"]);
  });

  test("png has the PNG signature and keeps the warnings of the mapper", async () => {
    const result = await renderIsolated({ type: "cmmn", source: wrap(`${BODY}<planningTable/>`), format: "png", options: { scale: 2 } }, { ...NONE, assetsUrl: ASSETS });
    expect([...result.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(result.backend).toBe("cmmn/graph+raster/resvg");
    expect(result.warnings).toContain("line 2: the engine does not draw the element planningTable (1 in the case)");
  });

  test("an error of the XML reader keeps its code, its line and its column through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "cmmn", source: `<?xml version="1.0"?>\n  <!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/hostname">]>\n${SOURCE}`, format: "svg" }, NONE));
    expect([err.code, err.line, err.column]).toEqual(["E_INPUT", 2, 3]);
    expect(err.message).toBe("line 2: a DOCTYPE declaration is not permitted; the reader reads no DTD and expands no entity");
  });

  test("a reference that names no element keeps the position of its element through the worker, for svg and for json", async () => {
    for (const format of ["svg", "json"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "cmmn", source: SOURCE.replace(`sourceRef="a"`, `sourceRef="up"`), format }, NONE));
      expect([err.code, err.line, err.column]).toEqual(["E_INPUT", 2, 231]);
      expect(err.message).toBe(`line 2: the sourceRef "up" of the planItemOnPart names no plan item of the case`);
    }
  });

  test("a case over a limit of the mapper is E_LIMIT through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "cmmn", source: wrap(`<task id="t"/>${`<planItem definitionRef="t"/>`.repeat(501)}`), format: "svg" }, NONE));
    expect([err.code, err.line, err.message]).toEqual(["E_LIMIT", 2, "line 2: the case holds more than 500 items"]);
  });

  test("a nesting error is E_LIMIT through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "cmmn", source: "<a>".repeat(300), format: "svg" }, NONE));
    expect([err.code, err.line, err.column]).toEqual(["E_LIMIT", 1, 769]);
  });

  // The plan model adds one cluster, so a chain of n stages nests n + 1 clusters. The drawing bound is 128 levels.
  const chain = (n: number): string => {
    const stages = Array.from({ length: n }, (_, index) => `<stage id="s${index}" name="stage ${index}"><planItem definitionRef="${index < n - 1 ? `s${index + 1}` : "t"}"/></stage>`).join("");
    return wrap(`<planItem definitionRef="s0"/><task id="t"/>${stages}`);
  };

  test("a chain of 127 stages draws, and a chain of 128 stages rejects with the drawing limit", async () => {
    const result = await renderIsolated({ type: "cmmn", source: chain(127), format: "svg" }, NONE);
    expect(new TextDecoder().decode(result.bytes)).toContain("<title>cluster_127</title>");
    const err = await rejectionOf(renderIsolated({ type: "cmmn", source: chain(128), format: "svg" }, NONE));
    expect([err.code, err.message]).toEqual(["E_LIMIT", "the drawing nests deeper than 128 levels"]);
  }, 60000);

  test("a chain of stages at the nesting limit of the reader rejects with E_LIMIT, not E_INTERNAL", async () => {
    for (const n of [255, 256]) {
      const err = await rejectionOf(renderIsolated({ type: "cmmn", source: chain(n), format: "svg" }, NONE));
      expect([err.code, err.message]).toEqual(["E_LIMIT", "the drawing nests deeper than 128 levels"]);
    }
  }, 60000);

  test("a png scale over the maximum rejects, and the svg and json pairs take no option", async () => {
    const scale = await rejectionOf(renderIsolated({ type: "cmmn", source: SOURCE, format: "png", options: { scale: 1000 } }, { ...NONE, assetsUrl: ASSETS }));
    expect(scale.code).toBe("E_INPUT");
    for (const format of ["svg", "json"] as const) {
      const option = await rejectionOf(renderIsolated({ type: "cmmn", source: SOURCE, format, options: { scale: 2 } }, NONE));
      expect(option.code).toBe("E_INPUT");
      expect(option.message).toContain("takes no option scale");
    }
  });

  test.skipIf(!haveBrowser)("pdf has the pdf signature", async () => {
    const result = await renderIsolated({ type: "cmmn", source: SOURCE, format: "pdf" }, { ...NONE, browser: BROWSER });
    expect(new TextDecoder().decode(result.bytes.slice(0, 5))).toBe("%PDF-");
    expect(result.backend).toBe("cmmn/graph+browser/chromium");
  }, 60000);

  test.skipIf(!haveBrowser)("webp and jpeg come from the browser stage", async () => {
    const webp = await renderIsolated({ type: "cmmn", source: SOURCE, format: "webp" }, { ...NONE, browser: BROWSER, assetsUrl: ASSETS });
    expect(new TextDecoder().decode(webp.bytes.slice(8, 12))).toBe("WEBP");
    const jpeg = await renderIsolated({ type: "cmmn", source: SOURCE, format: "jpeg" }, { ...NONE, browser: BROWSER, assetsUrl: ASSETS });
    expect([...jpeg.bytes.slice(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(jpeg.backend).toBe("cmmn/graph+browser/chromium");
  }, 60000);
});

describe("cmmn through check", () => {
  test("a good case gives no diagnostic, and a warning of the mapper is a W_STAGE diagnostic", async () => {
    expect((await check({ type: "cmmn", source: SOURCE }, NONE)).diagnostics).toEqual([]);
    const out = await check({ type: "cmmn", source: wrap(`${BODY}<planningTable/>`) }, NONE);
    expect(out.diagnostics.map((d) => [d.code, d.severity, d.line])).toEqual([["W_STAGE", "warning", 2]]);
  });

  test("a plan item that names no definition gives one error with the line and the column of the plan item", async () => {
    const out = await check({ type: "cmmn", source: SOURCE.replace(`<planItem id="c" definitionRef="t"/>`, `<planItem id="c" definitionRef="t9"/>`) }, NONE);
    expect(out.diagnostics).toHaveLength(1);
    expect(out.diagnostics[0]).toMatchObject({ code: "E_INPUT", severity: "error", line: 2, column: 172, message: `line 2: the definitionRef "t9" of the plan item names no definition of the case` });
  });

  test("a sentry that no criterion names, a fault of the XML and a case over a limit give their code and position", async () => {
    const sentry = await check({ type: "cmmn", source: wrap(`${BODY}\n <sentry><caseFileItemOnPart sourceRef="none"/></sentry>`) }, NONE);
    expect(sentry.diagnostics.map((d) => [d.code, d.line, d.column])).toEqual([["E_INPUT", 3, 10]]);
    const xml = await check({ type: "cmmn", source: SOURCE.replace("</definitions>", "") }, NONE);
    expect(xml.diagnostics.map((d) => d.code)).toEqual(["E_INPUT"]);
    const limit = await check({ type: "cmmn", source: wrap(`<task id="t"/>\n${`<planItem definitionRef="t"/>`.repeat(501)}`) }, NONE);
    expect(limit.diagnostics.map((d) => [d.code, d.line, d.column])).toEqual([["E_LIMIT", 3, 14501]]);
  });

  test("the check runs no layout: a case that is slow to draw checks fast", async () => {
    const items = Array.from({ length: 400 }, (_, index) => `<planItem id="p${index}" definitionRef="t"><entryCriterion sentryRef="s${index}"/></planItem><sentry id="s${index}"><planItemOnPart sourceRef="p${(index * 7 + 1) % 400}"/><planItemOnPart sourceRef="p${(index * 13 + 5) % 400}"/></sentry>`).join("");
    const start = performance.now();
    const out = await check({ type: "cmmn", source: wrap(`<task id="t"/>${items}`) }, NONE);
    expect(out.diagnostics).toEqual([]);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});
