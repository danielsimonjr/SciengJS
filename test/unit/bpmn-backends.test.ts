import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { rejectionOf } from "../support/rejections.ts";
import { renderIsolated } from "../support/test-registry.ts";

const MODEL = "http://www.omg.org/spec/BPMN/20100524/MODEL";
const SOURCE = `<bpmn:definitions xmlns:bpmn="${MODEL}">\n<bpmn:process id="p"><bpmn:startEvent id="s" name="Begin"/><bpmn:task id="t" name="Check the order"/><bpmn:sequenceFlow sourceRef="s" targetRef="t"/></bpmn:process>\n</bpmn:definitions>`;
const NONE = { allowNetwork: "none" } as const;
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-bpmn-png-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));

describe("bpmn through render", () => {
  test("svg goes through the graph stage and holds each name", async () => {
    const result = await renderIsolated({ type: "bpmn", source: SOURCE, format: "svg" }, NONE);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("bpmn/graph");
    const svg = new TextDecoder().decode(result.bytes);
    expect(svg).toContain("Check the order");
    expect(svg).toContain("Begin");
    expect(result.warnings).toEqual([]);
  });

  test("a byte source rejects, because the input type takes text", async () => {
    const err = await rejectionOf(renderIsolated({ type: "bpmn", source: new TextEncoder().encode(SOURCE), format: "svg" }, NONE));
    expect([err.code, err.message]).toEqual(["E_INPUT", "bpmn takes text, not bytes"]);
  });

  test("png has the PNG signature and keeps the warnings of the mapper", async () => {
    const source = SOURCE.replace("</bpmn:process>", "<bpmn:dataObject/></bpmn:process>");
    const result = await renderIsolated({ type: "bpmn", source, format: "png", options: { scale: 2 } }, { ...NONE, assetsUrl: ASSETS });
    expect([...result.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(result.backend).toBe("bpmn/graph+raster/resvg");
    expect(result.warnings).toContain("line 2: the engine does not draw the element dataObject (1 in the process)");
  });

  test("an error of the XML reader keeps its code, its line and its column through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "bpmn", source: `<?xml version="1.0"?>\n  <!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/hostname">]>\n${SOURCE}`, format: "svg" }, NONE));
    expect([err.code, err.line, err.column]).toEqual(["E_INPUT", 2, 3]);
    expect(err.message).toBe("line 2: a DOCTYPE declaration is not permitted; the reader reads no DTD and expands no entity");
  });

  test("an error of the mapper keeps its position through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "bpmn", source: SOURCE.replace(`targetRef="t"`, `targetRef="u"`), format: "svg" }, NONE));
    expect([err.code, err.line, err.column]).toEqual(["E_INPUT", 2, 102]);
    expect(err.message).toBe(`line 2: the targetRef "u" of the sequenceFlow names no drawn element of the process`);
  });

  test("a nesting error is E_LIMIT through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "bpmn", source: "<a>".repeat(300), format: "svg" }, NONE));
    expect([err.code, err.line, err.column]).toEqual(["E_LIMIT", 1, 769]);
  });

  test("a png scale over the maximum rejects, and the svg pair takes no option", async () => {
    const scale = await rejectionOf(renderIsolated({ type: "bpmn", source: SOURCE, format: "png", options: { scale: 1000 } }, { ...NONE, assetsUrl: ASSETS }));
    expect(scale.code).toBe("E_INPUT");
    const option = await rejectionOf(renderIsolated({ type: "bpmn", source: SOURCE, format: "svg", options: { scale: 2 } }, NONE));
    expect(option.code).toBe("E_INPUT");
    expect(option.message).toContain("takes no option scale");
  });

  test.skipIf(!haveBrowser)("pdf has the pdf signature", async () => {
    const result = await renderIsolated({ type: "bpmn", source: SOURCE, format: "pdf" }, { ...NONE, browser: BROWSER });
    expect(new TextDecoder().decode(result.bytes.slice(0, 5))).toBe("%PDF-");
    expect(result.backend).toBe("bpmn/graph+browser/chromium");
  }, 60000);
});
