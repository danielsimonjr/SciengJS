/**
 * The USD input types through the public render path (design section "USD input"): the pairs, the registry, the kind
 * of the source, the options, the limits of the configuration, the warnings in each output, and the check.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { check } from "../../src/index.ts";
import * as mesh from "../../src/mesh/index.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { PAIRS } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY, registryKey } from "../../src/registry.ts";
import { BINARY_INPUT_TYPES, type InputType, type OutputFormat } from "../../src/types.ts";
import { stlSummary } from "../support/mesh-file-corpus.ts";
import { dxfPolylines, glbSummary } from "../support/mesh-summary.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";
import { GOOD_USDA } from "../support/usd-corpus.ts";
import { boxPrim, usdaFile } from "../support/usd-files.ts";
import { zipFile } from "../support/usdz-zip-files.ts";

const CORPUS = fileURLToPath(new URL("../corpus/", import.meta.url));
const BOX = usdaFile(boxPrim("box", [10, 20, 30]));
/** A box with a colour, a subdivision scheme by default, and a prim that the reader skips: three warnings of the reader. */
const WARNS = usdaFile(`${boxPrim("box", [10, 20, 30], ["color3f[] primvars:displayColor = [(1, 0, 0)]"]).replace('    uniform token subdivisionScheme = "none"\n', "")}\ndef Camera "c" {}`);
const READER_WARNINGS = ["the reader skips each prim of the type Camera", "1 mesh is a subdivision surface; the reader draws the control mesh"];
const BOX_SUMMARY = { materials: 1, primitives: 1, triangles: 12, min: [0, 0, 0], max: [10, 20, 30] };
const render = (type: InputType, source: string | Uint8Array, format: OutputFormat, options?: Record<string, unknown>, config = {}) =>
  renderWithRegistry({ type, source, format, options }, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
const fault = async (promise: Promise<unknown>): Promise<string> => {
  const err = await rejectionOf(promise);
  return `${err.code}: ${err.message}`;
};
const formatsOf = (type: string): string[] => PAIRS.filter((p) => p.type === type).map((p) => p.format);
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe("the pairs of the usda input", () => {
  test("usda goes to html, png, webp, jpeg, glb, stl, usdz, u3d, pdf3d, prc, dxf, svg, pdf, scng and model", () => {
    expect(formatsOf("usda")).toEqual(["html", "png", "webp", "jpeg", "glb", "stl", "usdz", "u3d", "pdf3d", "prc", "dxf", "svg", "pdf", "scng", "model"]);
  });

  test("each pair has the stage of the same STL pair, a backend and a row of options", () => {
    for (const pair of PAIRS.filter((p) => p.type === "usda")) {
      if (pair.format === "scng" || pair.format === "model") {
        expect(pair.stage).toBe("model");
        expect(DEFAULT_REGISTRY[registryKey(pair.type, pair.format)]?.backend).toBe("model/source");
        expect(OPTION_TABLE[`${pair.type}:${pair.format}`]).toEqual({});
        continue;
      }
      const image = pair.format === "webp" || pair.format === "jpeg";
      expect(`${pair.format} ${pair.stage}`).toBe(`${pair.format} ${pair.format === "png" || pair.format === "pdf" || pair.format === "pdf3d" || image ? "browser" : "mesh"}`);
      const entry = DEFAULT_REGISTRY[registryKey(pair.type, pair.format)];
      expect(entry?.moduleUrl).toContain(`/mesh/backend-${image ? "png" : pair.format}.`);
      expect(entry?.backend.startsWith("mesh/usda+")).toBe(true);
      expect(Object.hasOwn(OPTION_TABLE, registryKey(pair.type, pair.format))).toBe(true);
    }
    expect(DEFAULT_REGISTRY["usda:glb"]!.backend).toBe("mesh/usda+glb");
    expect(DEFAULT_REGISTRY["usda:stl"]!.backend).toBe("mesh/usda+stl");
    expect(DEFAULT_REGISTRY["usda:html"]!.backend).toBe("mesh/usda+viewer");
    expect(DEFAULT_REGISTRY["usda:usdz"]!.backend).toBe("mesh/usda+usdz");
    expect(DEFAULT_REGISTRY["usda:dxf"]!.backend).toBe("mesh/usda+manifold+dxf");
    expect(DEFAULT_REGISTRY["usda:svg"]!.backend).toBe("mesh/usda+manifold+drawing");
    expect(DEFAULT_REGISTRY["usda:pdf"]!.backend).toBe("mesh/usda+manifold+drawing+browser/chromium");
    for (const format of ["png", "webp", "jpeg"]) expect(DEFAULT_REGISTRY[`usda:${format}`]!.backend).toBe("mesh/usda+viewer+browser/chromium");
  });

  test("a file does not go to its own format, and usda is an input type and an output format", async () => {
    expect(await fault(render("usda", BOX, "usda"))).toBe("E_UNSUPPORTED: usda to usda is not a supported pair");
    expect(await fault(render("usda", BOX, "3mf"))).toBe("E_UNSUPPORTED: usda to 3mf is not a supported pair");
    expect(Object.hasOwn(DEFAULT_REGISTRY, "usda:usda")).toBe(false);
    expect(Object.hasOwn(OPTION_TABLE, "usda:usda")).toBe(false);
    // The key of a table is the input type, a colon and the output format, so the two uses of the name do not clash.
    expect(DEFAULT_REGISTRY["stl:usda"]!.backend).toBe("mesh/stl+usda");
    expect(DEFAULT_REGISTRY["usda:stl"]!.backend).toBe("mesh/usda+stl");
    expect(formatsOf("stl")).toContain("usda");
  });

  test("the source is text: bytes reject with E_INPUT", async () => {
    expect(BINARY_INPUT_TYPES).not.toContain("usda");
    expect(await fault(render("usda", new TextEncoder().encode(BOX), "glb"))).toBe("E_INPUT: usda takes text, not bytes");
  });

  test("the mesh subpath exports the reader", () => {
    const { meshes, warnings } = mesh.readUsda(BOX, 12);
    expect(meshes[0]!.indices.length).toBe(36);
    expect(warnings).toEqual([]);
  });
});

describe("a render of a usda file", () => {
  test("usda to glb gives the triangles and the bounds of the file", async () => {
    const out = await render("usda", BOX, "glb");
    expect(out.backend).toBe("mesh/usda+glb");
    expect(out.mime).toBe("model/gltf-binary");
    expect(out.warnings).toEqual([]);
    expect(glbSummary(out.bytes)).toEqual(BOX_SUMMARY);
  }, 60000);

  test("a source with a byte order mark gives the same output", async () => {
    expect(Buffer.from((await render("usda", `\ufeff${BOX}`, "glb")).bytes).equals(Buffer.from((await render("usda", BOX, "glb")).bytes))).toBe(true);
  }, 60000);

  test("usda to stl, html, dxf, svg and usdz", async () => {
    expect(stlSummary((await render("usda", BOX, "stl")).bytes)).toEqual({ triangles: 12, min: [0, 0, 0], max: [10, 20, 30] });
    expect(text((await render("usda", BOX, "html")).bytes)).toContain("<title>usda model</title>");
    expect(dxfPolylines((await render("usda", BOX, "dxf")).bytes)).toBe(1);
    expect(dxfPolylines((await render("usda", BOX, "dxf", { z: 15 })).bytes)).toBe(1);
    expect(await fault(render("usda", BOX, "dxf", { z: 31 }))).toBe("E_INPUT: the drawing at z = 31 holds no contour");
    const svg = await render("usda", BOX, "svg", { title: "a box" });
    expect(svg.mime).toBe("image/svg+xml");
    expect(text(svg.bytes)).toContain("a box");
    const usdz = (await render("usda", BOX, "usdz")).bytes;
    expect(Array.from(usdz.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
  }, 60000);

  test("the warnings of the reader are in each output, before the warnings of the output", async () => {
    expect((await render("usda", WARNS, "glb")).warnings).toEqual(READER_WARNINGS);
    expect((await render("usda", WARNS, "html")).warnings).toEqual(READER_WARNINGS);
    expect((await render("usda", WARNS, "usdz")).warnings).toEqual(READER_WARNINGS);
    expect((await render("usda", WARNS, "stl")).warnings).toEqual([...READER_WARNINGS, "stl holds no colour; the colours of the model are dropped"]);
    expect((await render("usda", WARNS, "dxf")).warnings).toEqual([...READER_WARNINGS, "dxf holds no colour and no name; the colours of the model are dropped"]);
    expect((await render("usda", WARNS, "svg")).warnings).toEqual([...READER_WARNINGS, "the svg drawing holds no colour; the colours of the model are dropped"]);
    // A source with no warning of the reader keeps the warnings of the output only.
    expect((await render("usda", BOX, "dxf")).warnings).toEqual([]);
  }, 60000);

  test("a usda file takes the options of an stl file", async () => {
    expect(await fault(render("usda", BOX, "glb", { linearUnit: "inch" }))).toStartWith("E_INPUT: ");
    expect(await fault(render("usda", BOX, "dxf", { linearUnit: "inch" }))).toStartWith("E_INPUT: ");
    expect(await fault(render("usda", BOX, "stl", { z: 1 }))).toStartWith("E_INPUT: ");
    for (const format of formatsOf("usda")) {
      expect(`${format}: ${Object.keys(OPTION_TABLE[`usda:${format}` as keyof typeof OPTION_TABLE]).sort()}`).toBe(`${format}: ${Object.keys(OPTION_TABLE[`${format === "stl" ? "glb" : "stl"}:${format === "usdz" ? "usdz" : format}` as keyof typeof OPTION_TABLE]).sort()}`);
    }
  });

  test("the reader of a request rejects an option before it reads the source", async () => {
    const { readUsdRequest } = await import("../../src/mesh/read-usd.ts");
    const { testSettings } = await import("../support/settings.ts");
    const request = { type: "usda", format: "glb", source: "not a usda file", options: { z: 1 }, settings: testSettings() } as never;
    expect(() => readUsdRequest(request)).toThrow("usda takes no option z");
    // The reader checks the kind of the source itself, for a caller that does not come through the public call.
    const of = (type: string, source: string | Uint8Array) => ({ type, format: "glb", source, options: {}, settings: testSettings() }) as never;
    const { rejection } = await import("../support/rejections.ts");
    const bytes = rejection(() => readUsdRequest(of("usda", new TextEncoder().encode(BOX))));
    expect([bytes.code, bytes.message]).toEqual(["E_INPUT", "usda takes text, not bytes"]);
    const string = rejection(() => readUsdRequest(of("usdz", BOX)));
    expect([string.code, string.message]).toEqual(["E_INPUT", "usdz takes bytes, not text"]);
    expect(readUsdRequest(of("usda", BOX)).length).toBe(1);
  });

  test("maxCadFacets is the triangle limit, and maxSourceBytes is the size limit", async () => {
    expect(await fault(render("usda", BOX, "glb", undefined, { maxCadFacets: 11 }))).toBe("E_LIMIT: line 10: the usda file has more than 11 triangles");
    expect((await render("usda", BOX, "glb", undefined, { maxCadFacets: 12 })).bytes.byteLength).toBeGreaterThan(0);
    expect(await fault(render("usda", BOX, "glb", undefined, { maxCadFacets: 2 }))).toBe("E_LIMIT: line 9: the usda file has more than 6 points; the limit is three times the facet limit of 2");
    expect(await fault(render("usda", BOX, "glb", undefined, { maxSourceBytes: BOX.length - 1 }))).toBe(`E_LIMIT: source is ${BOX.length} bytes; the limit is ${BOX.length - 1}`);
  }, 60000);

  test("a file with no mesh rejects with E_INPUT", async () => {
    expect(await fault(render("usda", "#usda 1.0\n", "glb"))).toBe("E_INPUT: the usda source holds no triangles");
  }, 60000);

  test("an error of the text has the line and the column", async () => {
    const err = await rejectionOf(render("usda", BOX.replace("(10, 0, 0)", "(10, 0)"), "glb"));
    expect([err.code, err.message, err.line, err.column]).toEqual(["E_INPUT", 'line 9: the usda file has ")" where "," must be', 9, 42]);
  }, 60000);

  test("a file that names other files rejects or gives a warning, and the render opens none of them", async () => {
    const missing = "/tmp/sciengjs-usd-test/this-file-does-not-exist";
    expect(await fault(render("usda", BOX.replace('def Mesh "box"', `def Mesh "box" (\n    references = @${missing}.usda@\n)`), "glb"))).toStartWith("E_UNSUPPORTED: line 8: the usda file has a reference");
    expect(await fault(render("usda", BOX.replace('def Mesh "box"', `def Mesh "box" (\n    payload = @file://${missing}.usdc@\n)`), "glb"))).toStartWith("E_UNSUPPORTED: line 8: the usda file has a payload");
    expect(await fault(render("usda", BOX.replace("upAxis", `subLayers = [@https://example.invalid/a.usda@]\n    upAxis`), "glb"))).toStartWith("E_UNSUPPORTED: line 4: the usda file has a sublayer");
    const out = await render("usda", `${BOX}def Shader "s" { asset inputs:file = @${missing}.png@\n asset other = @https://example.invalid/b.png@ }\n`, "glb");
    expect(out.warnings).toEqual(["the file names 2 asset paths; the reader opens no file"]);
    expect(glbSummary(out.bytes)).toEqual(BOX_SUMMARY);
  }, 60000);
});

describe("the output of the engine comes back through the public path", () => {
  const cad = readFileSync(`${CORPUS}cad/plate-bore.json`, "utf8");

  test("a CAD document to usda and back to glb gives the glb of the CAD document", async () => {
    const direct = glbSummary((await render("cad", cad, "glb")).bytes);
    const usda = text((await render("cad", cad, "usda")).bytes);
    const back = await render("usda", usda, "glb");
    expect(back.warnings).toEqual([]);
    expect(glbSummary(back.bytes)).toEqual(direct);
    expect(stlSummary((await render("usda", usda, "stl")).bytes)).toEqual(stlSummary((await render("cad", cad, "stl")).bytes));
  }, 60000);

  test("a corpus file to usdz is a package of the USD writer", async () => {
    const usdz = (await render("usda", GOOD_USDA["colours.usda"]!, "usdz")).bytes;
    expect(text(usdz.subarray(30, 40))).toBe("model.usda");
  }, 60000);
});

describe("a check of a usda source", () => {
  test("a good file gives no diagnostic, and a warning of the reader is a diagnostic", async () => {
    expect(await check({ type: "usda", source: BOX })).toEqual({ diagnostics: [] });
    expect((await check({ type: "usda", source: WARNS })).diagnostics).toEqual(READER_WARNINGS.map((message) => ({ code: "W_STAGE", severity: "warning", message })));
  });

  test("a fault gives one diagnostic with the line and the column", async () => {
    const out = await check({ type: "usda", source: BOX.replace("(10, 0, 0)", "(10, 0)") });
    expect(out.diagnostics).toEqual([{ code: "E_INPUT", severity: "error", message: 'line 9: the usda file has ")" where "," must be', line: 9, column: 42 }]);
    const arc = await check({ type: "usda", source: BOX.replace('def Mesh "box"', 'def Mesh "box" (\n    payload = @a.usdc@\n)') });
    expect(arc.diagnostics.map((d) => [d.code, d.line, d.column])).toEqual([["E_UNSUPPORTED", 8, 5]]);
  });

  test("the check has the facet limit of the configuration", async () => {
    const out = await check({ type: "usda", source: BOX }, { maxCadFacets: 11 });
    expect(out.diagnostics.map((d) => [d.code, d.message])).toEqual([["E_LIMIT", "line 10: the usda file has more than 11 triangles"]]);
  });
});

describe("the pairs of the usdz input", () => {
  test("usdz goes to html, png, webp, jpeg, glb, stl, usda, u3d, pdf3d, prc, dxf, svg, pdf, scng and model", () => {
    expect(formatsOf("usdz")).toEqual(["html", "png", "webp", "jpeg", "glb", "stl", "usda", "u3d", "pdf3d", "prc", "dxf", "svg", "pdf", "scng", "model"]);
  });

  test("each pair has the stage, the backend module and the options of the same usda pair", () => {
    for (const pair of PAIRS.filter((p) => p.type === "usdz")) {
      if (pair.format === "scng" || pair.format === "model") {
        expect(pair.stage).toBe("model");
        expect(DEFAULT_REGISTRY[registryKey(pair.type, pair.format)]?.backend).toBe("model/source");
        expect(OPTION_TABLE[`${pair.type}:${pair.format}`]).toEqual({});
        continue;
      }
      const image = pair.format === "webp" || pair.format === "jpeg";
      expect(`${pair.format} ${pair.stage}`).toBe(`${pair.format} ${pair.format === "png" || pair.format === "pdf" || pair.format === "pdf3d" || image ? "browser" : "mesh"}`);
      const entry = DEFAULT_REGISTRY[registryKey(pair.type, pair.format)]!;
      expect(entry.moduleUrl).toContain(`/mesh/backend-${image ? "png" : pair.format}.`);
      expect(entry.backend.startsWith("mesh/usdz+")).toBe(true);
      const twin = pair.format === "usda" ? "stl:usda" : `usda:${pair.format}`;
      expect(entry.backend).toBe(DEFAULT_REGISTRY[twin]!.backend.replace(/^mesh\/(usda|stl)\+/, "mesh/usdz+"));
      expect(Object.keys(OPTION_TABLE[`usdz:${pair.format}` as keyof typeof OPTION_TABLE]).sort()).toEqual(Object.keys(OPTION_TABLE[twin as keyof typeof OPTION_TABLE]).sort());
    }
  });

  test("a package does not go to its own format, and usdz is an input type and an output format", async () => {
    const usdz = (await render("usda", BOX, "usdz")).bytes;
    expect(await fault(render("usdz", usdz, "usdz"))).toBe("E_UNSUPPORTED: usdz to usdz is not a supported pair");
    expect(await fault(render("usdz", usdz, "3mf"))).toBe("E_UNSUPPORTED: usdz to 3mf is not a supported pair");
    expect(Object.hasOwn(DEFAULT_REGISTRY, "usdz:usdz")).toBe(false);
    expect(Object.hasOwn(OPTION_TABLE, "usdz:usdz")).toBe(false);
    expect(DEFAULT_REGISTRY["usda:usdz"]!.backend).toBe("mesh/usda+usdz");
    expect(DEFAULT_REGISTRY["usdz:usda"]!.backend).toBe("mesh/usdz+usda");
  }, 60000);

  test("the source is bytes: text rejects with E_INPUT", async () => {
    expect(BINARY_INPUT_TYPES).toContain("usdz");
    expect(await fault(render("usdz", BOX, "glb"))).toBe("E_INPUT: usdz takes bytes, not text");
  });

  test("the mesh subpath exports the reader", async () => {
    const usdz = (await render("usda", BOX, "usdz")).bytes;
    expect(mesh.readUsdz(usdz, 12).meshes[0]!.indices.length).toBe(36);
  }, 60000);
});

describe("a render of a usdz package", () => {
  const pack = async (source: string): Promise<Uint8Array> => (await render("usda", source, "usdz")).bytes;

  test("a package of the engine goes to each mesh output", async () => {
    const usdz = await pack(BOX);
    const glb = await render("usdz", usdz, "glb");
    expect(glb.backend).toBe("mesh/usdz+glb");
    expect(glb.warnings).toEqual([]);
    expect(glbSummary(glb.bytes)).toEqual(BOX_SUMMARY);
    expect(stlSummary((await render("usdz", usdz, "stl")).bytes)).toEqual({ triangles: 12, min: [0, 0, 0], max: [10, 20, 30] });
    expect(text((await render("usdz", usdz, "html")).bytes)).toContain("<title>usdz model</title>");
    expect(dxfPolylines((await render("usdz", usdz, "dxf", { z: 15 })).bytes)).toBe(1);
    expect(text((await render("usdz", usdz, "svg", { title: "a box" })).bytes)).toContain("a box");
  }, 60000);

  test("usdz to usda gives the text of a usda output, and that text gives the same package again", async () => {
    const usdz = await pack(BOX);
    const usda = await render("usdz", usdz, "usda");
    expect(usda.mime).toBe("model/vnd.usda");
    expect(text(usda.bytes).startsWith("#usda 1.0\n")).toBe(true);
    // The first package has the default grey of the writer for a mesh with no colour. From there the text does not change.
    const again = await pack(text(usda.bytes));
    expect(text((await render("usdz", again, "usda")).bytes)).toBe(text(usda.bytes));
    expect(Buffer.from(await pack(text((await render("usdz", again, "usda")).bytes))).equals(Buffer.from(again))).toBe(true);
  }, 60000);

  test("a CAD document to usdz and back to glb gives the glb of the CAD document", async () => {
    const cad = readFileSync(`${CORPUS}cad/plate-bore.json`, "utf8");
    const usdz = (await render("cad", cad, "usdz")).bytes;
    const back = await render("usdz", usdz, "glb");
    expect(back.warnings).toEqual([]);
    expect(glbSummary(back.bytes)).toEqual(glbSummary((await render("cad", cad, "glb")).bytes));
  }, 60000);

  test("the warnings of the two readers are in the output, and the limits of the configuration apply", async () => {
    const usdz = await pack(WARNS);
    // The usdz output of the engine holds the colour as a material too, and the reader skips a material with no warning.
    expect((await render("usdz", usdz, "stl")).warnings).toEqual(["stl holds no colour; the colours of the model are dropped"]);
    // A package with a second entry and a prim that the reader skips: one warning of each reader, then the warning of the output.
    const two = zipFile([{ name: "scene.usda", data: new TextEncoder().encode(WARNS) }, { name: "skin.png", data: new Uint8Array(4) }]);
    expect((await render("usdz", two, "stl")).warnings).toEqual([...READER_WARNINGS, "the package holds 1 other entry; the reader reads the first entry only", "stl holds no colour; the colours of the model are dropped"]);
    expect((await check({ type: "usdz", source: two })).diagnostics.map((d) => d.message)).toEqual([...READER_WARNINGS, "the package holds 1 other entry; the reader reads the first entry only"]);
    expect(await fault(render("usdz", usdz, "glb", { linearUnit: "inch" }))).toBe("E_INPUT: usdz to glb takes no option linearUnit");
    expect(await fault(render("usdz", usdz, "glb", undefined, { maxCadFacets: 11 }))).toStartWith("E_LIMIT: line ");
    expect(await fault(render("usdz", usdz, "glb", undefined, { maxSourceBytes: usdz.length - 1 }))).toBe(`E_LIMIT: source is ${usdz.length} bytes; the limit is ${usdz.length - 1}`);
    expect(await fault(render("usdz", new Uint8Array(100), "glb"))).toBe("E_INPUT: the ZIP archive has no end record in its last 65557 bytes");
  }, 60000);

  test("a check of a usdz source runs the two readers", async () => {
    const usdz = await pack(BOX);
    expect(await check({ type: "usdz", source: usdz })).toEqual({ diagnostics: [] });
    expect((await check({ type: "usdz", source: new Uint8Array(100) })).diagnostics).toEqual([{ code: "E_INPUT", severity: "error", message: "the ZIP archive has no end record in its last 65557 bytes" }]);
    expect((await check({ type: "usdz", source: usdz }, { maxCadFacets: 11 })).diagnostics.map((d) => d.code)).toEqual(["E_LIMIT"]);
    // A source of the other kind rejects, as for a render.
    expect(await fault(check({ type: "usdz", source: BOX }))).toBe("E_INPUT: usdz takes bytes, not text");
    expect(await fault(check({ type: "usda", source: usdz }))).toBe("E_INPUT: usda takes text, not bytes");
  }, 60000);
});
