import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parse } from "parse5";
import { modelDotToSvg } from "../../../src/graph/dot.ts";
import { renderFitsPng } from "../../../src/fits/render.ts";
import { readModel, readModelContainer } from "../../../src/model/reader.ts";
import { writeContainer, collectChunkUses } from "../../../src/model/container.ts";
import { modelLimits } from "../../../src/limits.ts";
import { sanitizeSvg } from "../../../src/svg/safe.ts";
import { readXml } from "../../../src/xml/strict.ts";
import { runInWorker } from "../../../src/worker/run.ts";
import { testSettings } from "../../support/settings.ts";
import { sliceRoutes } from "../routes.ts";
import { dotToModel, writeDot, registry } from "./dot/route.ts";
import { lowerDrawing } from "./drawing/route.ts";
import { fitsToScng } from "./fits/route.ts";
import { gpxToModel } from "./gpx/route.ts";
import { blocksModel } from "./dxf/blocks.ts";
import { markdownToModel } from "./markdown/route.ts";

const file = (name: string) => readFileSync(new URL("../../corpus/" + name,import.meta.url));
const marker = "<script>modelSafetyMarker()</script> http://127.0.0.1:9/";
const dot = () => dotToModel(file("dot/basic.dot").toString());

const fixtures: Record<string,() => Promise<string | Uint8Array>> = {
  async dot() {
    const doc = await dot();
    doc.root.children![0].props!.label = marker;
    return JSON.stringify(doc);
  },
  async markdown() {
    const page = await markdownToModel("# Page\n\n```dot\ndigraph D { a -> b; }\n```\n");
    page.root.children![0].children![0].props!.text = marker;
    return JSON.stringify(page);
  },
  async drawing() {
    const drawing = await lowerDrawing(await dot());
    const group = drawing.root.levels![0].node.children![0];
    const label = group.children!.find(n => n.type === "ink:label")!;
    label.props!.text = marker;
    return JSON.stringify(drawing);
  },
  async dxf() {
    const model = blocksModel(file("dxf/blocks.dxf").toString());
    model.root.children!.push({ type: "core:comment", props: { text: marker } });
    return JSON.stringify(model);
  },
  async gpx() {
    return gpxToModel(file("gpx/waypoints.gpx").toString().replace("City",marker.replaceAll("<","&lt;").replaceAll(">","&gt;")));
  },
  async fits() {
    const { model, chunks } = readModelContainer(fitsToScng(file("fits/float32.fits")));
    model.root.children!.push({ type: "core:comment", props: { text: marker } });
    const ref = (model.root.children![0].props!.value as { chunks: { endian: string }[] }).chunks[0];
    ref.endian = "little";
    const limits = modelLimits();
    return writeContainer(model, new Map([[ref,chunks.get(ref)!]]), limits,
      () => ({ model, uses: collectChunkUses(model, limits) }));
  },
};

test("each model writer has an active-content fixture", () => {
  expect(sliceRoutes.map((r): string => r.route).sort()).toEqual(Object.keys(fixtures).sort());
});

for (const { route, format } of sliceRoutes) {
  test(route + " keeps active content inert in " + format, async () => {
    const source = await fixtures[route]();
    const result = await runInWorker({
      backend: "test/slice", moduleUrl: new URL("./writer-worker.ts",import.meta.url).href,
      request: { type: "fits", format: "json", source, options: { route }, settings: testSettings({allowNetwork:"none"}) },
    },{ model: {}, timeoutMs: 15000, maxMemoryMb: 2048 });
    if (format === "png") {
      // The extra comment and the endian conversion must preserve every pixel.
      const { png } = renderFitsPng(file("fits/float32.fits"), {}, 128);
      expect(result.bytes).toEqual(png);
      return;
    }
    const output = new TextDecoder().decode(result.bytes);
    expect(output).not.toMatch(/<script\b|<iframe\b|\sonload=/i);
    const html = parse(output);
    const tags: string[] = [];
    function visit(node: {nodeName: string; childNodes?: typeof html.childNodes}) {
      tags.push(node.nodeName);
      if (node.childNodes) for (const child of node.childNodes) visit(child);
    }
    visit(html);
    expect(tags).not.toContain("script");
    expect(tags).toContain("svg");
    if (format === "svg") {
      expect(sanitizeSvg(output).svg).toBe(output);
      expect(readXml(output).root.local).toBe("svg");
    }
  },20000);
}

test("the model rejects external image slots before drawing", async () => {
  const model = await dot();
  model.root.children![0].props!.image = "http://127.0.0.1:9/";
  expect(() => readModel(JSON.stringify(model),{},registry)).toThrow();
  const checked = readModel(JSON.stringify(await dot()),{},registry);
  expect((await modelDotToSvg(writeDot(checked.model))).svg).not.toContain("<image");
});
