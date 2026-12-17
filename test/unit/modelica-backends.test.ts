import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "../../src/index.ts";
import * as surface from "../../src/modelica/index.ts";
import { renderModelicaSvg } from "../../src/modelica/render.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { rejectionOf } from "../support/rejections.ts";
import { renderIsolated } from "../support/test-registry.ts";

const SOURCE = "model Filter \"a filter\"\n  Resistor r1(R = 10);\n  Capacitor c1;\nequation\n  connect(r1.n, c1.p);\nend Filter;";
const NONE = { allowNetwork: "none" } as const;
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-modelica-png-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/** A model with each text that a tool can run or open. The engine must keep each text as text, or skip it. */
const ACTIVE = `package Active
  function probe
    input Real u;
    output Real y;
    external "C" y = system("touch /tmp/scieng-modelica-external") annotation(Library = "/tmp/scieng-modelica-library", Include = "#include \\"/etc/hostname\\"");
  end probe;
  model Plant
    parameter String file = Modelica.Utilities.Files.loadResource("modelica://Active/secret.txt");
    parameter String page = loadResource("http://127.0.0.1:9/modelica-resource");
    parameter Real sum = 1 + 2 "three";
    Real x = probe(4) if 1 > 0;
    Tank tank annotation(Placement(transformation(extent = {{2 * 5, 0}, {20, 20}})));
  equation
    x = probe(1 / 0);
    connect(tank.a, tank.b);
  algorithm
    while true loop
      x := x + 1;
    end while;
    annotation(Documentation(info = "<html><script>alert(1)</script><img src=\\"http://127.0.0.1:9/modelica-doc.png\\"/></html>"), Icon(graphics = {Bitmap(fileName = "file:///etc/hostname")}));
  end Plant;
end Active;
`;

describe("modelica: the engine runs nothing and opens nothing", () => {
  test("an expression is text: the json output holds it with no evaluation", async () => {
    const result = await renderIsolated({ type: "modelica", source: ACTIVE, format: "json", options: { class: "Active.Plant" } }, NONE);
    const value = JSON.parse(text(result.bytes)) as { nodes: { id: string; attributes: Record<string, string> }[] };
    const attributes = Object.fromEntries(value.nodes.map((node) => [node.id, node.attributes]));
    expect(attributes.sum).toEqual({ type: "Real", prefixes: "parameter", modification: "= 1 + 2", description: "three" });
    expect(attributes.x).toEqual({ type: "Real", modification: "= probe(4)", condition: "1 > 0" });
    expect(attributes.file!.modification).toBe('= Modelica.Utilities.Files.loadResource("modelica://Active/secret.txt")');
    expect(attributes.page!.modification).toBe('= loadResource("http://127.0.0.1:9/modelica-resource")');
    expect(attributes.tank).toEqual({ type: "Tank" });
  });

  test("the drawing holds no text of an equation, of an algorithm, of an external clause and of an annotation", async () => {
    const result = await renderModelicaSvg(ACTIVE, { class: "Active.Plant" });
    for (const hidden of ["probe", "script", "alert", "127.0.0.1", "hostname", "loadResource", "secret", "system", "touch", "while", "three", "1 + 2"]) {
      expect([hidden, result.svg.includes(hidden)]).toEqual([hidden, false]);
    }
    for (const shown of [">file : String</text>", ">x : Real</text>", ">tank : Tank</text>", ">Active.Plant</text>"]) expect(result.svg).toContain(shown);
    expect(result.warnings).toEqual([
      "line 14: the engine skips each equation that is not a connect (1 in the source)",
      "line 16: the engine skips each algorithm section (1 in the source)",
      "line 5: the engine skips each external clause and opens no library (1 in the source)",
      "line 12: the engine reads only the Placement of an annotation (2 in the source)",
      "line 12: the engine cannot read the Placement of a component (1 in the source)",
    ]);
  });

  test("no file of the external clause exists after a render and after a check", async () => {
    await renderIsolated({ type: "modelica", source: ACTIVE, format: "svg", options: { class: "Active.Plant" } }, NONE);
    await check({ type: "modelica", source: ACTIVE }, NONE);
    expect(existsSync("/tmp/scieng-modelica-external")).toBe(false);
    expect(existsSync("/tmp/scieng-modelica-library")).toBe(false);
  });

  test("the files of the stage import no file module and no network module, and hold no evaluator", () => {
    const dir = fileURLToPath(new URL("../../src/modelica", import.meta.url));
    const files = readdirSync(dir).filter((file) => file.endsWith(".ts"));
    expect(files.sort()).toEqual(["annotation.ts", "backend-json.ts", "backend-pdf.ts", "backend-png.ts", "backend-svg.ts", "dot.ts", "index.ts", "layout.ts", "parse.ts", "render.ts", "structure.ts", "tokens.ts"]);
    for (const file of files) {
      const code = readFileSync(join(dir, file), "utf8");
      for (const banned of [/from "node:/, /\bfetch\(/, /\beval\(/, /new Function\b/, /\bimport\(/, /\brequire\(/, /child_process/, /WebSocket/, /XMLHttpRequest/]) {
        expect([file, String(banned), banned.test(code)]).toEqual([file, String(banned), false]);
      }
    }
  });
});

describe("modelica through render", () => {
  test("svg goes through the graph stage and holds each label and each port", async () => {
    const result = await renderIsolated({ type: "modelica", source: SOURCE, format: "svg" }, NONE);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("modelica/graph");
    const svg = text(result.bytes);
    for (const shown of [">r1 : Resistor</text>", ">c1 : Capacitor</text>", ">n</text>", ">p</text>", ">Filter</text>"]) expect(svg).toContain(shown);
    expect(svg).not.toContain("R = 10");
    expect(svg).not.toContain("a filter");
    expect(result.warnings).toEqual([]);
  });

  test("each view and the placement layout draw through the worker", async () => {
    const source = "package P\n model A extends B; C c annotation(Placement(transformation(extent = {{0, 0}, {10, 10}})));\n end A;\n model B end B;\nend P;";
    const inheritance = await renderIsolated({ type: "modelica", source, format: "svg", options: { view: "inheritance" } }, NONE);
    expect(text(inheritance.bytes)).toContain(">P.B</text>");
    const packages = await renderIsolated({ type: "modelica", source, format: "svg", options: { view: "package" } }, NONE);
    expect(text(packages.bytes)).toContain(">package</text>");
    const placed = await renderIsolated({ type: "modelica", source, format: "svg", options: { layout: "placement", class: "P.A" } }, NONE);
    expect(text(placed.bytes)).toContain(">c : C</text>");
    expect(placed.warnings).toEqual(["line 2: the engine reads only the Placement of an annotation (1 in the source)"]);
  });

  test("the placement layout keeps the order of the positions of the source, with the y axis up", async () => {
    const at = (x: number, y: number): string => `annotation(Placement(transformation(extent = {{${x - 10}, ${y - 10}}, {${x + 10}, ${y + 10}}})))`;
    const source = `model M\n A left ${at(-100, 0)};\n A right ${at(100, 0)};\n A top ${at(0, 80)};\n A low ${at(0, -80)};\nequation\n connect(left.p, right.p);\nend M;`;
    const { svg, warnings } = await renderModelicaSvg(source, { layout: "placement" });
    const centre = (name: string): [number, number] => {
      const found = new RegExp(`<text[^>]*x="([-0-9.]+)" y="([-0-9.]+)"[^>]*>${name} : A</text>`).exec(svg)!;
      return [Number(found[1]), Number(found[2])];
    };
    const [left, right, top, low] = [centre("left"), centre("right"), centre("top"), centre("low")];
    expect(left[0]).toBeLessThan(top[0]);
    expect(top[0]).toBeLessThan(right[0]);
    expect(top[0]).toBeCloseTo(low[0], 1);
    expect(left[1]).toBeCloseTo(right[1], 1);
    expect(top[1]).toBeLessThan(left[1]);
    expect(left[1]).toBeLessThan(low[1]);
    expect((right[0] - left[0]) / (low[1] - top[1])).toBeCloseTo(200 / 160, 2);
    expect(svg).toContain(">p</text>");
    expect(warnings).toEqual(["line 2: the engine reads only the Placement of an annotation (4 in the source)"]);
  });

  test("a byte source rejects, because the input type takes text", async () => {
    const err = await rejectionOf(renderIsolated({ type: "modelica", source: new TextEncoder().encode(SOURCE), format: "svg" }, NONE));
    expect([err.code, err.message]).toEqual(["E_INPUT", "modelica takes text, not bytes"]);
  });

  test("json gives the graph schema with no layout", async () => {
    const result = await renderIsolated({ type: "modelica", source: SOURCE, format: "json" }, NONE);
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("modelica/structure");
    expect(JSON.parse(text(result.bytes))).toEqual({
      schema: "graph",
      version: 1,
      source: "modelica",
      name: "Filter",
      diagram: "connections",
      directed: false,
      nodes: [
        { id: "r1", label: "r1 : Resistor", kind: "component", members: ["n"], attributes: { type: "Resistor", modification: "(R = 10)" }, line: 2 },
        { id: "c1", label: "c1 : Capacitor", kind: "component", members: ["p"], attributes: { type: "Capacitor" }, line: 3 },
      ],
      edges: [{ from: "r1", to: "c1", kind: "connect", fromPort: "n", toPort: "p", line: 5 }],
      groups: [{ id: "Filter", label: "Filter", nodes: ["r1", "c1"] }],
    });
  });

  test("json takes the options of the drawing and keeps the warnings of the parser and of the view", async () => {
    const source = "model M\n A a annotation(Placement(transformation(extent = {{0, 0}, {2, 2}})));\n Real k;\nequation\n k = 1;\nend M;";
    const result = await renderIsolated({ type: "modelica", source, format: "json", options: { layout: "placement" } }, NONE);
    const value = JSON.parse(text(result.bytes)) as { nodes: { id: string }[] };
    expect(value.nodes.map((node) => node.id)).toEqual(["a"]);
    expect(result.warnings).toEqual([
      "line 5: the engine skips each equation that is not a connect (1 in the source)",
      "line 2: the engine reads only the Placement of an annotation (1 in the source)",
      "the placement layout does not draw each component with no readable placement (1 in the class)",
    ]);
    const packages = await renderIsolated({ type: "modelica", source, format: "json", options: { view: "package" } }, NONE);
    expect((JSON.parse(text(packages.bytes)) as { diagram: string }).diagram).toBe("package");
  });

  test("png has the PNG signature and keeps the warnings of the parser", async () => {
    const source = SOURCE.replace("equation", "equation\n  der(x) = 1;");
    const result = await renderIsolated({ type: "modelica", source, format: "png", options: { scale: 2, view: "connections" } }, { ...NONE, assetsUrl: ASSETS });
    expect([...result.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(result.backend).toBe("modelica/graph+raster/resvg");
    expect(result.warnings).toContain("line 5: the engine skips each equation that is not a connect (1 in the source)");
  });

  test("a fault keeps its code, its line and its column through the worker, for svg and for json", async () => {
    for (const format of ["svg", "json"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "modelica", source: SOURCE.replace("c1.p", "c2.p"), format }, NONE));
      expect([err.code, err.line, err.column]).toEqual(["E_INPUT", 5, 17]);
      expect(err.message).toBe("line 5: the connect names the component c2, and the class Filter does not declare it");
    }
    const unsupported = await rejectionOf(renderIsolated({ type: "modelica", source: "operator record C end C;", format: "svg" }, NONE));
    expect([unsupported.code, unsupported.line, unsupported.column]).toEqual(["E_UNSUPPORTED", 1, 1]);
    const limit = await rejectionOf(renderIsolated({ type: "modelica", source: `model M Real x = ${"(".repeat(300)}`, format: "svg" }, NONE));
    expect([limit.code, limit.line, limit.column]).toEqual(["E_LIMIT", 1, 274]);
  });

  test("a fault of an option rejects with E_INPUT", async () => {
    const named = await rejectionOf(renderIsolated({ type: "modelica", source: SOURCE, format: "svg", options: { class: "Other" } }, NONE));
    expect([named.code, named.message]).toEqual(["E_INPUT", "the option class: Other names no class of the source"]);
    const view = await rejectionOf(renderIsolated({ type: "modelica", source: SOURCE, format: "svg", options: { view: "inheritance" } }, NONE));
    expect([view.code, view.message]).toEqual(["E_INPUT", "the source holds no extends clause"]);
    const pair = await rejectionOf(renderIsolated({ type: "modelica", source: SOURCE, format: "json", options: { view: "package", class: "Filter" } }, NONE));
    expect([pair.code, pair.message]).toEqual(["E_INPUT", "the option class is only for the view connections"]);
    const placed = await rejectionOf(renderIsolated({ type: "modelica", source: SOURCE, format: "svg", options: { layout: "placement" } }, NONE));
    expect([placed.code, placed.line, placed.column]).toEqual(["E_INPUT", 2, 12]);
    const scale = await rejectionOf(renderIsolated({ type: "modelica", source: SOURCE, format: "svg", options: { scale: 2 } }, NONE));
    expect(scale.message).toContain("takes no option scale");
  });

  test("a view over the node limit is E_LIMIT through the worker", async () => {
    const source = `model M ${Array.from({ length: 501 }, (_, i) => `A b${i};`).join(" ")} end M;`;
    const err = await rejectionOf(renderIsolated({ type: "modelica", source, format: "svg" }, NONE));
    expect([err.code, err.message]).toEqual(["E_LIMIT", "the view has more than 500 nodes"]);
  });

  test.skipIf(!haveBrowser)("pdf has the pdf signature", async () => {
    const result = await renderIsolated({ type: "modelica", source: SOURCE, format: "pdf" }, { ...NONE, browser: BROWSER });
    expect(text(result.bytes.slice(0, 5))).toBe("%PDF-");
    expect(result.backend).toBe("modelica/graph+browser/chromium");
  }, 60000);

  test.skipIf(!haveBrowser)("webp and jpeg come from the browser stage", async () => {
    const webp = await renderIsolated({ type: "modelica", source: SOURCE, format: "webp", options: { view: "package" } }, { ...NONE, browser: BROWSER, assetsUrl: ASSETS });
    expect(text(webp.bytes.slice(8, 12))).toBe("WEBP");
    const jpeg = await renderIsolated({ type: "modelica", source: SOURCE, format: "jpeg" }, { ...NONE, browser: BROWSER, assetsUrl: ASSETS });
    expect([...jpeg.bytes.slice(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(jpeg.backend).toBe("modelica/graph+browser/chromium");
  }, 60000);
});

describe("modelica through check", () => {
  test("a good model gives no diagnostic, and a warning of the parser is a W_STAGE diagnostic", async () => {
    expect((await check({ type: "modelica", source: SOURCE }, NONE)).diagnostics).toEqual([]);
    const out = await check({ type: "modelica", source: SOURCE.replace("equation", "equation\n  der(x) = 1;") }, NONE);
    expect(out.diagnostics.map((d) => [d.code, d.severity, d.line])).toEqual([["W_STAGE", "warning", 5]]);
  });

  test("a connect to a name that the class does not declare gives one error with its position", async () => {
    const out = await check({ type: "modelica", source: SOURCE.replace("c1.p", "c2.p") }, NONE);
    expect(out.diagnostics).toHaveLength(1);
    expect(out.diagnostics[0]).toMatchObject({ code: "E_INPUT", severity: "error", line: 5, column: 17, message: "line 5: the connect names the component c2, and the class Filter does not declare it" });
  });

  test("the check reads each class, and not only the class that a view draws", async () => {
    const source = "model A Real x; equation connect(x, x); end A;\nmodel B\n Real y;\nequation\n connect(y, z);\nend B;";
    expect((await check({ type: "modelica", source }, NONE)).diagnostics.map((d) => [d.code, d.line, d.column])).toEqual([["E_INPUT", 5, 13]]);
  });

  test("a fault of the tokenizer, a construct outside the subset and a limit give their code and position", async () => {
    const token = await check({ type: "modelica", source: "model M\n Real x # 1;\nend M;" }, NONE);
    expect(token.diagnostics.map((d) => [d.code, d.line, d.column])).toEqual([["E_INPUT", 2, 9]]);
    const unsupported = await check({ type: "modelica", source: "package P\n model extends M end M;\nend P;" }, NONE);
    expect(unsupported.diagnostics.map((d) => [d.code, d.line, d.column])).toEqual([["E_UNSUPPORTED", 2, 8]]);
    const limit = await check({ type: "modelica", source: `model M\n Real ${"x".repeat(300)};\nend M;` }, NONE);
    expect(limit.diagnostics.map((d) => [d.code, d.line, d.column])).toEqual([["E_LIMIT", 2, 7]]);
  });

  test("the check runs no layout: a model that is slow to draw checks fast", async () => {
    const components = Array.from({ length: 450 }, (_, i) => `A a${i};`).join("\n");
    const connects = Array.from({ length: 900 }, (_, i) => `connect(a${i % 450}.p, a${(i * 7 + 1) % 450}.n);`).join("\n");
    const start = performance.now();
    const out = await check({ type: "modelica", source: `model M\n${components}\nequation\n${connects}\nend M;` }, NONE);
    expect(out.diagnostics).toEqual([]);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});

describe("modelica: the work is linear in the size of the source", () => {
  test("a source that is 8 times larger takes not more than 8 times the tokens, and a large source parses fast", () => {
    const component = (i: number): string => `  A a${i}(p = f({1, 2}, [3; 4])) "d" annotation(Placement(transformation(extent = {{0, 0}, {1, 1}})));\n`;
    const body = (n: number): string => `model M\n${Array.from({ length: n }, (_, i) => component(i)).join("")}equation\n${"  y = if a then b else c;\n".repeat(n)}end M;`;
    expect(surface.tokenize(body(800)).length).toBeLessThan(8 * surface.tokenize(body(100)).length);
    const start = performance.now();
    const model = surface.parseModelica(body(3000));
    expect(model.classes[0]!.components).toHaveLength(3000);
    expect(performance.now() - start).toBeLessThan(3000);
  });

  test("the subpath surface holds the reader, the views and the render", () => {
    expect(Object.keys(surface).sort()).toEqual([
      "CLASS_KINDS",
      "KEYWORDS",
      "MAX_DRAWING_SIDE",
      "MAX_MODELICA_EDGES",
      "MAX_MODELICA_NAME",
      "MAX_MODELICA_NODES",
      "MAX_MODELICA_PATH",
      "MAX_MODELICA_TEXT",
      "MAX_MODELICA_TOKENS",
      "MAX_PLACEMENT_VALUE",
      "OVERLAP_WARNING",
      "UNREADABLE",
      "modelicaToDot",
      "modelicaToGraph",
      "parseModelica",
      "placementFactor",
      "readModelicaOptions",
      "readPlacement",
      "renderModelicaSvg",
      "stringValue",
      "tokenize",
    ]);
  });
});
