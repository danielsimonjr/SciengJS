// The graphml and gexf pairs through the public render: each output, each option, each limit and each layout engine.
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { dotToSvg } from "../../src/graph/dot.ts";
import { LAYOUT_LIMITS, NETWORK_LAYOUTS } from "../../src/network/options.ts";
import { renderNetworkSvg } from "../../src/network/render.ts";
import { check } from "../../src/index.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { gexf, graphml } from "../support/network-fixture.ts";
import { rejectionOf } from "../support/rejections.ts";
import { renderIsolated } from "../support/test-registry.ts";

const KEYS = `<key id="l" for="node" attr.name="label"/><key id="n" for="node" attr.name="name"/>`;
const GRAPHML = graphml(`\n<node id="a"><data key="l">Pump</data><data key="n">P1</data></node><node id="b"><data key="l">Tank</data><data key="n">T2</data></node>\n<edge source="a" target="b"/>`, KEYS);
const GEXF = gexf(`\n<node id="a" label="Ada"/><node id="b" label="Ben"/>`, `\n<edge source="a" target="b" label="knows"/>`);
const NONE = { allowNetwork: "none" } as const;
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-network-png-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe("graphml and gexf through render", () => {
  test("svg goes through the graph stage and holds each label", async () => {
    const one = await renderIsolated({ type: "graphml", source: GRAPHML, format: "svg" }, NONE);
    expect([one.mime, one.backend, one.warnings]).toEqual(["image/svg+xml", "network/graph", []]);
    expect(text(one.bytes)).toContain(">Pump</text>");
    expect(text(one.bytes)).toContain(">Tank</text>");
    const two = await renderIsolated({ type: "gexf", source: GEXF, format: "svg" }, NONE);
    expect([two.mime, two.backend, two.warnings]).toEqual(["image/svg+xml", "network/graph", []]);
    expect(text(two.bytes)).toContain(">Ada</text>");
    expect(text(two.bytes)).toContain(">knows</text>");
  });

  test("the option label selects the attribute that each node shows", async () => {
    const svg = text((await renderIsolated({ type: "graphml", source: GRAPHML, format: "svg", options: { label: "name" } }, NONE)).bytes);
    expect(svg).toContain(">P1</text>");
    expect(svg).not.toContain(">Pump</text>");
    const ids = text((await renderIsolated({ type: "gexf", source: GEXF, format: "svg", options: { label: "id" } }, NONE)).bytes);
    expect(ids).toContain(">a</text>");
    expect(ids).not.toContain(">Ada</text>");
    const err = await rejectionOf(renderIsolated({ type: "graphml", source: GRAPHML, format: "svg", options: { label: "title" } }, NONE));
    expect([err.code, err.line]).toEqual(["E_INPUT", undefined]);
    expect(err.message).toContain('the option label names no node attribute of the file: "title"');
  });

  test("each layout engine of the option draws the graph, with no warning", async () => {
    const drawings = new Set<string>();
    for (const layout of NETWORK_LAYOUTS) {
      const out = await renderIsolated({ type: "graphml", source: GRAPHML, format: "svg", options: { layout } }, NONE);
      expect({ layout, warnings: out.warnings }).toEqual({ layout, warnings: [] });
      expect(text(out.bytes)).toContain(">Pump</text>");
      drawings.add(text(out.bytes));
    }
    expect(drawings.size).toBeGreaterThan(1);
  });

  test("rankdir changes the direction of the drawing, and rejects with another layout", async () => {
    const size = async (options: Record<string, unknown>): Promise<number[]> => {
      const svg = text((await renderIsolated({ type: "gexf", source: GEXF.replace("<graph>", '<graph defaultedgetype="directed">'), format: "svg", options }, NONE)).bytes);
      const match = /<svg width="(\d+)pt" height="(\d+)pt"/.exec(svg)!;
      return [Number(match[1]), Number(match[2])];
    };
    const [width, height] = await size({});
    expect(height).toBeGreaterThan(width!);
    const [wide, low] = await size({ rankdir: "LR" });
    expect(wide).toBeGreaterThan(low!);
    const err = await rejectionOf(renderIsolated({ type: "gexf", source: GEXF, format: "svg", options: { layout: "neato", rankdir: "LR" } }, NONE));
    expect([err.code, err.message]).toEqual(["E_INPUT", "the option rankdir is only for the layout dot"]);
  });

  test("a bad option value rejects with E_INPUT before the reader", async () => {
    for (const options of [{ layout: "sfdp" }, { layout: "osage" }, { rankdir: "up" }, { label: "" }, { view: "bdd" }]) {
      const err = await rejectionOf(renderIsolated({ type: "graphml", source: "not xml", format: "svg", options }, NONE));
      expect({ options, code: err.code, line: err.line }).toEqual({ options, code: "E_INPUT", line: undefined });
    }
  });

  test("a byte source rejects, because the input types take text", async () => {
    for (const type of ["graphml", "gexf"] as const) {
      const err = await rejectionOf(renderIsolated({ type, source: new TextEncoder().encode(GRAPHML), format: "svg" }, NONE));
      expect([err.code, err.message]).toEqual(["E_INPUT", `${type} takes text, not bytes`]);
    }
  });

  test("an error of the XML reader and of the format reader keeps its code, line and column through the worker", async () => {
    const doctype = await rejectionOf(renderIsolated({ type: "graphml", source: `<?xml version="1.0"?>\n  <!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/hostname">]>\n${GRAPHML}`, format: "svg" }, NONE));
    expect([doctype.code, doctype.line, doctype.column]).toEqual(["E_INPUT", 2, 3]);
    const edge = await rejectionOf(renderIsolated({ type: "graphml", source: GRAPHML.replace(`target="b"`, `target="c"`), format: "svg" }, NONE));
    expect([edge.code, edge.line, edge.column, edge.message]).toEqual(["E_INPUT", 3, 1, 'line 3: the target "c" of the edge names no node']);
    const gexfEdge = await rejectionOf(renderIsolated({ type: "gexf", source: GEXF.replace(`source="a"`, `source="zz"`), format: "png" }, { ...NONE, assetsUrl: ASSETS }));
    expect([gexfEdge.code, gexfEdge.line, gexfEdge.column, gexfEdge.message]).toEqual(["E_INPUT", 3, 1, 'line 3: the source "zz" of the edge names no node']);
    const nest = await rejectionOf(renderIsolated({ type: "gexf", source: "<a>".repeat(300), format: "svg" }, NONE));
    expect([nest.code, nest.line]).toEqual(["E_LIMIT", 1]);
  });

  test("the two types do not read the format of each other", async () => {
    expect((await rejectionOf(renderIsolated({ type: "gexf", source: GRAPHML, format: "svg" }, NONE))).message).toContain("the root element must be gexf");
    expect((await rejectionOf(renderIsolated({ type: "graphml", source: GEXF, format: "svg" }, NONE))).message).toContain("the root element must be graphml");
  });

  test("png has the PNG signature, takes the options of the drawing and keeps the warnings of the reader", async () => {
    const source = GRAPHML.replace("</graph>", "<hyperedge/></graph>");
    const result = await renderIsolated({ type: "graphml", source, format: "png", options: { scale: 2, layout: "neato", label: "name" } }, { ...NONE, assetsUrl: ASSETS });
    expect([...result.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(result.backend).toBe("network/graph+raster/resvg");
    expect(result.warnings).toEqual(["line 3: the engine ignores each hyperedge (1 in the file)"]);
    const small = await renderIsolated({ type: "gexf", source: GEXF, format: "png" }, { ...NONE, assetsUrl: ASSETS });
    const large = await renderIsolated({ type: "gexf", source: GEXF, format: "png", options: { scale: 3 } }, { ...NONE, assetsUrl: ASSETS });
    expect(large.bytes.length).toBeGreaterThan(small.bytes.length);
    const scale = await rejectionOf(renderIsolated({ type: "gexf", source: GEXF, format: "png", options: { scale: 1000 } }, { ...NONE, assetsUrl: ASSETS }));
    expect(scale.code).toBe("E_INPUT");
    const option = await rejectionOf(renderIsolated({ type: "gexf", source: GEXF, format: "svg", options: { scale: 2 } }, NONE));
    expect(option.message).toContain("takes no option scale");
  });

  test("json is the graph schema, through the worker", async () => {
    const result = await renderIsolated({ type: "gexf", source: GEXF, format: "json", options: { label: "id" } }, NONE);
    expect([result.mime, result.backend]).toEqual(["application/json", "network/structure"]);
    const value = JSON.parse(text(result.bytes)) as { source: string; nodes: { id: string; label?: string }[]; edges: object[] };
    expect(value.source).toBe("gexf");
    expect(value.nodes.map((node) => [node.id, node.label])).toEqual([["a", undefined], ["b", undefined]]);
    expect(value.edges).toEqual([{ from: "a", to: "b", label: "knows", attributes: { label: "knows" }, line: 3 }]);
    const err = await rejectionOf(renderIsolated({ type: "graphml", source: GRAPHML, format: "json", options: { layout: "dot" } }, NONE));
    expect(err.code).toBe("E_INPUT");
  });

  test.skipIf(!haveBrowser)("pdf, webp and jpeg come from the browser stage", async () => {
    const pdf = await renderIsolated({ type: "graphml", source: GRAPHML, format: "pdf", options: { layout: "circo" } }, { ...NONE, browser: BROWSER });
    expect(text(pdf.bytes.slice(0, 5))).toBe("%PDF-");
    expect(pdf.backend).toBe("network/graph+browser/chromium");
    const webp = await renderIsolated({ type: "gexf", source: GEXF, format: "webp", options: { layout: "twopi", quality: 80 } }, { ...NONE, browser: BROWSER, assetsUrl: ASSETS });
    expect(text(webp.bytes.slice(0, 4))).toBe("RIFF");
    const jpeg = await renderIsolated({ type: "graphml", source: GRAPHML, format: "jpeg", options: { label: "name", scale: 2 } }, { ...NONE, browser: BROWSER, assetsUrl: ASSETS });
    expect([...jpeg.bytes.slice(0, 2)]).toEqual([0xff, 0xd8]);
  }, 120000);
});

describe("the limits of a layout engine reject before the graph stage", () => {
  const nodes = (count: number): string => Array.from({ length: count }, (_, i) => `<node id="n${i}"/>`).join("");
  const loops = (count: number): string => '<edge source="n0" target="n0"/>'.repeat(count);

  test("a graph above the node limit of its engine rejects with E_LIMIT in a short time", async () => {
    const started = Date.now();
    for (const layout of ["dot", "circo", "fdp"] as const) {
      const err = await rejectionOf(renderNetworkSvg("graphml", graphml(nodes(LAYOUT_LIMITS[layout].nodes + 1)), { layout }));
      expect({ layout, code: err.code, line: err.line }).toEqual({ layout, code: "E_LIMIT", line: undefined });
      expect(err.message).toContain(`the layout ${layout} takes ${LAYOUT_LIMITS[layout].nodes} nodes`);
    }
    expect(Date.now() - started).toBeLessThan(5000);
  });

  test("a graph above the edge limit of its engine rejects with E_LIMIT", async () => {
    const err = await rejectionOf(renderNetworkSvg("graphml", graphml(nodes(1) + loops(401))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the graph has 1 nodes and 401 edges; the layout dot takes 300 nodes and 400 edges; the layouts that take this graph: neato, fdp, twopi");
  });

  test("the limit rejects through the public render, with the default layout", async () => {
    const err = await rejectionOf(renderIsolated({ type: "gexf", source: gexf(nodes(301)), format: "svg" }, NONE));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("the layouts that take this graph: neato, twopi");
  });

  test("the reader and the label selection reject before the limit of the engine", async () => {
    const err = await rejectionOf(renderNetworkSvg("graphml", graphml(nodes(301) + `<edge source="n0" target="none"/>`)));
    expect(err.code).toBe("E_INPUT");
    const label = await rejectionOf(renderNetworkSvg("graphml", graphml(nodes(301)), { label: "none" }));
    expect(label.code).toBe("E_INPUT");
  });

  test("a graph at the node limit of dot draws", async () => {
    const out = await renderNetworkSvg("graphml", graphml(nodes(300)));
    expect(out.svg.match(/class="node"/g)).toHaveLength(300);
  }, 30000);

  test("the call check finds a fault of the reader, and no limit of an engine", async () => {
    expect(await check({ type: "graphml", source: graphml(nodes(301)) })).toEqual({ diagnostics: [] });
    const out = await check({ type: "gexf", source: gexf(`<node id="a"/>`, `\n<edge source="a" target="b"/>`) });
    expect(out.diagnostics.map((d) => [d.code, d.severity, d.line, d.column])).toEqual([["E_INPUT", "error", 2, 1]]);
  });
});

describe("the layout engine of the graph stage", () => {
  /** A viz instance that records the options of each render. */
  const recorder = () => {
    const calls: unknown[] = [];
    const viz = { render: (_source: string, options: unknown) => (calls.push(options), { status: "success", output: "<svg xmlns=\"http://www.w3.org/2000/svg\"/>", errors: [] }) };
    return { calls, getViz: async () => viz as never };
  };

  test("dotToSvg draws with dot when no engine is given, and with the given engine", async () => {
    const one = recorder();
    await dotToSvg("graph { a }", one.getViz);
    expect(one.calls).toEqual([{ format: "svg", engine: "dot" }]);
    const two = recorder();
    await dotToSvg("graph { a }", two.getViz, "neato");
    expect(two.calls).toEqual([{ format: "svg", engine: "neato" }]);
  });

  test("an engine other than dot gives another drawing of the same DOT text", async () => {
    const source = "graph { a -- b -- c -- d -- a }";
    const dot = await dotToSvg(source);
    const circo = await dotToSvg(source, undefined, "circo");
    expect(dot.svg).toBe((await dotToSvg(source, undefined, "dot")).svg);
    expect(circo.svg).not.toBe(dot.svg);
    expect(circo.warnings).toEqual([]);
  });

  test("the network stage passes the layout of the option to the graph stage", async () => {
    const circo = await renderNetworkSvg("graphml", graphml(`<node id="a"/><node id="b"/><node id="c"/><node id="d"/><edge source="a" target="b"/><edge source="b" target="c"/><edge source="c" target="d"/><edge source="d" target="a"/>`), { layout: "circo" });
    const dot = await renderNetworkSvg("graphml", graphml(`<node id="a"/><node id="b"/><node id="c"/><node id="d"/><edge source="a" target="b"/><edge source="b" target="c"/><edge source="c" target="d"/><edge source="d" target="a"/>`));
    const size = (svg: string): string => /<svg width="\d+pt" height="\d+pt"/.exec(svg)![0];
    expect(size(circo.svg)).not.toBe(size(dot.svg));
  });
});
