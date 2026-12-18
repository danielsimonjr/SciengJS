import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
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

  test("a file with complete positions gives the SVG of the stage, and png draws that SVG", async () => {
    const source = readFileSync(fileURLToPath(new URL("../corpus/bpmn/positions.bpmn", import.meta.url)), "utf8");
    const svg = await renderIsolated({ type: "bpmn", source, format: "svg" }, NONE);
    expect(svg.backend).toBe("bpmn/graph");
    const text = new TextDecoder().decode(svg.bytes);
    expect(text).toContain(`<g transform="translate(20 44)"`);
    expect(text).toContain(">Invoice</text>");
    expect(svg.warnings).toContain("the diagram shows a sub-process closed; the engine does not draw the 1 element in it");
    const png = await renderIsolated({ type: "bpmn", source, format: "png" }, { ...NONE, assetsUrl: ASSETS });
    expect([...png.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    // The width of the image is the width of the page and its two margins: 700 + 2 * 20.
    expect(new DataView(png.bytes.buffer, png.bytes.byteOffset).getUint32(16)).toBe(740);
    expect(png.warnings).toEqual(svg.warnings);
  });

  test("a position over the limit is E_LIMIT through the worker, with the position of its element", async () => {
    const source = SOURCE.replace("</bpmn:definitions>", `<d:BPMNDiagram xmlns:d="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:c="http://www.omg.org/spec/DD/20100524/DC"><d:BPMNPlane>\n<d:BPMNShape bpmnElement="t"><c:Bounds x="1e7" y="0" width="1" height="1"/></d:BPMNShape></d:BPMNPlane></d:BPMNDiagram></bpmn:definitions>`);
    const err = await rejectionOf(renderIsolated({ type: "bpmn", source, format: "svg" }, NONE));
    expect([err.code, err.line, err.column]).toEqual(["E_LIMIT", 4, 30]);
    expect(err.message).toBe("line 4: the x of the Bounds is outside the range from -1000000 to 1000000");
  });

  test.skipIf(!haveBrowser)("pdf has the pdf signature", async () => {
    const result = await renderIsolated({ type: "bpmn", source: SOURCE, format: "pdf" }, { ...NONE, browser: BROWSER });
    expect(new TextDecoder().decode(result.bytes.slice(0, 5))).toBe("%PDF-");
    expect(result.backend).toBe("bpmn/graph+browser/chromium");
  }, 60000);

  test.skipIf(!haveBrowser)("pdf and webp of a file with complete positions draw the SVG of the stage", async () => {
    const source = readFileSync(fileURLToPath(new URL("../corpus/bpmn/positions-plain.bpmn", import.meta.url)), "utf8");
    const pdf = await renderIsolated({ type: "bpmn", source, format: "pdf" }, { ...NONE, browser: BROWSER });
    expect(new TextDecoder().decode(pdf.bytes.slice(0, 5))).toBe("%PDF-");
    expect(pdf.warnings).toEqual([]);
    const webp = await renderIsolated({ type: "bpmn", source, format: "webp" }, { ...NONE, browser: BROWSER, assetsUrl: ASSETS });
    expect(new TextDecoder().decode(webp.bytes.slice(8, 12))).toBe("WEBP");
  }, 60000);
  test("nested lanes and nested sub-processes add their levels, and a drawing deeper than 128 levels rejects with E_LIMIT", async () => {
    const deep = (laneCount: number, subCount: number): string => {
      let lanes = "<flowNodeRef>sp1</flowNodeRef>";
      for (let i = laneCount; i >= 1; i--) lanes = i === laneCount ? `<lane id="L${i}" name="lane ${i}">${lanes}</lane>` : `<lane id="L${i}" name="lane ${i}"><childLaneSet>${lanes}</childLaneSet></lane>`;
      let sub = `<task id="t" name="t"/>`;
      for (let i = subCount; i >= 1; i--) sub = `<subProcess id="sp${i}" name="sub ${i}">${sub}</subProcess>`;
      return `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process id="p"><laneSet>${lanes}</laneSet>${sub}</process></definitions>`;
    };
    for (const [laneCount, subCount] of [[100, 160], [126, 253]]) {
      const err = await rejectionOf(renderIsolated({ type: "bpmn", source: deep(laneCount!, subCount!), format: "svg" }, NONE));
      expect([err.code, err.message]).toEqual(["E_LIMIT", "the drawing nests deeper than 128 levels"]);
    }
    const result = await renderIsolated({ type: "bpmn", source: deep(60, 60), format: "svg" }, NONE);
    expect(new TextDecoder().decode(result.bytes)).toContain("sub 60");
  }, 60000);
});
