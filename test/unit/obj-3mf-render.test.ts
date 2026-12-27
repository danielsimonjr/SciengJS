/**
 * The input types `obj` and `3mf` through the public render path (design section "OBJ and 3MF"): the pairs, the
 * registry, the kind of the source, the options, the limits of the configuration, the warnings of the readers in each
 * output, and the round trip of a CAD document through the 3MF writer and the 3MF reader.
 */
import { describe, expect, test } from "bun:test";
import { renderWithRegistry } from "../../src/core.ts";
import { check } from "../../src/index.ts";
import { readMeshes } from "../../src/mesh/backend-glb.ts";
import * as mesh from "../../src/mesh/index.ts";
import { OBJ_FAN_WARNING, OBJ_MATERIAL_WARNING } from "../../src/mesh/read-obj.ts";
import { THREEMF_FALLBACK_WARNING } from "../../src/mesh/read-3mf.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { PAIRS } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY, registryKey } from "../../src/registry.ts";
import { BINARY_INPUT_TYPES, INPUT_TYPES, type InputType, type OutputFormat } from "../../src/types.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { readGlb as readTestGlb } from "../support/glb-reader.ts";
import { stlSummary } from "../support/mesh-file-corpus.ts";
import { dxfPolylines, glbSummary } from "../support/mesh-summary.ts";
import { boxObj, objQuads, objVertices } from "../support/obj-files.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";
import { BOX_MODEL, package3mf } from "../support/threemf-files.ts";

const OBJ = boxObj();
/** A box of faces with four corners and a material: the reader gives two warnings. */
const OBJ_WARNS = "usemtl red\n" + objVertices([10, 20, 30]) + objQuads();
const THREEMF = package3mf(BOX_MODEL, { method: 8 });
/** A package with no relationships part: the reader gives one warning. */
const THREEMF_WARNS = package3mf(BOX_MODEL, { rels: null });
const render = (type: InputType, source: string | Uint8Array, format: OutputFormat, options?: Record<string, unknown>, config = {}) =>
  renderWithRegistry({ type, source, format, options }, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
const fault = async (promise: Promise<unknown>): Promise<string> => {
  const err = await rejectionOf(promise);
  return `${err.code}: ${err.message}`;
};
const formatsOf = (type: string): string[] => PAIRS.filter((p) => p.type === type).map((p) => p.format);
/** The triangles of a glb as sorted texts: the colour of the material, then the nine coordinates with seven digits. The first corner is the lowest one, so a turn of the corners does not change the text. */
function colouredTriangles(bytes: Uint8Array): string[] {
  const doc = readTestGlb(bytes);
  const out: string[] = [];
  for (const primitive of doc.primitives) {
    const colour = (doc.materials[primitive.material ?? -1]?.baseColorFactor ?? []).slice(0, 3).map((c) => c.toFixed(3)).join(",");
    for (let t = 0; t < primitive.indices.length; t += 3) {
      const corners = [0, 1, 2].map((k) => [...primitive.positions.subarray(primitive.indices[t + k]! * 3, primitive.indices[t + k]! * 3 + 3)].map((v) => Number(v.toPrecision(7)) + 0).join(","));
      const first = corners.indexOf([...corners].sort()[0]!);
      out.push(`${colour} | ${corners[first]} ${corners[(first + 1) % 3]} ${corners[(first + 2) % 3]}`);
    }
  }
  return out.sort();
}

const BOX_SUMMARY = { materials: 1, primitives: 1, triangles: 12, min: [0, 0, 0], max: [10, 20, 30] };

describe("the pairs of the obj and 3mf inputs", () => {
  test("each type goes to html, png, webp, jpeg, glb, stl, usda, usdz, u3d, pdf3d, prc, dxf, svg, pdf, scng and model", () => {
    const formats = ["html", "png", "webp", "jpeg", "glb", "stl", "usda", "usdz", "u3d", "pdf3d", "prc", "dxf", "svg", "pdf", "scng", "model"];
    expect(formatsOf("obj")).toEqual(formats);
    expect(formatsOf("3mf")).toEqual(formats);
    expect(INPUT_TYPES).toContain("obj");
    expect(INPUT_TYPES).toContain("3mf");
  });

  test("each pair has the stage of the same stl pair, a backend and a row of options", () => {
    for (const pair of PAIRS.filter((p) => p.type === "obj" || p.type === "3mf")) {
      if (pair.format === "scng" || pair.format === "model") {
        expect(pair.stage).toBe("model");
        expect(DEFAULT_REGISTRY[registryKey(pair.type, pair.format)]?.backend).toBe("model/source");
        expect(OPTION_TABLE[`${pair.type}:${pair.format}`]).toEqual({});
        continue;
      }
      const image = pair.format === "webp" || pair.format === "jpeg";
      expect(`${pair.type}:${pair.format} ${pair.stage}`).toBe(`${pair.type}:${pair.format} ${pair.format === "png" || pair.format === "pdf" || pair.format === "pdf3d" || image ? "browser" : "mesh"}`);
      const entry = DEFAULT_REGISTRY[registryKey(pair.type, pair.format)];
      expect(entry?.moduleUrl).toContain(`/mesh/backend-${image ? "png" : pair.format}.`);
      expect(entry?.backend).toStartWith(`mesh/${pair.type}+`);
      const like = pair.format === "stl" ? "glb:stl" : `stl:${pair.format}`;
      expect(Object.keys(OPTION_TABLE[registryKey(pair.type, pair.format) as keyof typeof OPTION_TABLE])).toEqual(Object.keys(OPTION_TABLE[like as keyof typeof OPTION_TABLE]));
      expect(entry?.backend.slice(`mesh/${pair.type}`.length)).toBe(DEFAULT_REGISTRY[like]!.backend.replace(/^mesh\/(stl|gltf)/, ""));
    }
  });

  test("a 3mf file does not go to 3mf, and an obj file does not go to 3mf or md", async () => {
    expect(await fault(render("3mf", THREEMF, "3mf"))).toBe("E_UNSUPPORTED: 3mf to 3mf is not a supported pair");
    expect(await fault(render("obj", OBJ, "3mf"))).toBe("E_UNSUPPORTED: obj to 3mf is not a supported pair");
    expect(await fault(render("obj", OBJ, "md"))).toBe("E_UNSUPPORTED: obj to md is not a supported pair");
  });

  test("an obj source is text and a 3mf source is bytes", async () => {
    expect([...BINARY_INPUT_TYPES]).toContain("3mf");
    expect([...BINARY_INPUT_TYPES]).not.toContain("obj");
    expect(await fault(render("obj", new TextEncoder().encode(OBJ), "glb"))).toBe("E_INPUT: obj takes text, not bytes");
    expect(await fault(render("3mf", "PK", "glb"))).toBe("E_INPUT: 3mf takes bytes, not text");
  });

  test("the mesh subpath exports the two readers", () => {
    expect([typeof mesh.readObj, typeof mesh.read3mf]).toEqual(["function", "function"]);
    expect(mesh.readObj(OBJ, 12).meshes[0]!.indices.length).toBe(36);
    expect(mesh.read3mf(THREEMF, 12).meshes[0]!.indices.length).toBe(36);
  });
});

describe("a render of an obj file", () => {
  test("obj to glb and obj to stl give the triangles and the bounds of the file", async () => {
    const glb = await render("obj", OBJ, "glb");
    expect(glb.backend).toBe("mesh/obj+glb");
    expect(glb.mime).toBe("model/gltf-binary");
    expect(glb.warnings).toEqual([]);
    expect(glbSummary(glb.bytes)).toEqual(BOX_SUMMARY);
    const stl = await render("obj", OBJ, "stl");
    expect(stl.backend).toBe("mesh/obj+stl");
    expect(stl.warnings).toEqual([]);
    expect(stlSummary(stl.bytes)).toEqual({ triangles: 12, min: [0, 0, 0], max: [10, 20, 30] });
  }, 60000);

  test("a source with a byte order mark is read", async () => {
    expect(glbSummary((await render("obj", "\ufeff" + OBJ, "glb")).bytes)).toEqual(BOX_SUMMARY);
  }, 60000);

  test("the other outputs: html, usda, usdz, dxf and svg", async () => {
    expect(new TextDecoder().decode((await render("obj", OBJ, "html")).bytes)).toContain("<title>obj model</title>");
    expect(new TextDecoder().decode((await render("obj", OBJ, "usda")).bytes)).toStartWith("#usda 1.0");
    expect((await render("obj", OBJ, "usdz")).mime).toBe("model/vnd.usdz+zip");
    expect(dxfPolylines((await render("obj", OBJ, "dxf")).bytes)).toBe(1);
    expect(dxfPolylines((await render("obj", OBJ, "dxf", { z: 15 })).bytes)).toBe(1);
    const svg = new TextDecoder().decode((await render("obj", OBJ, "svg", { title: "A box" })).bytes);
    expect(svg).toStartWith("<svg");
    expect(svg).toContain("A box");
  }, 60000);

  test("the warnings of the reader are warnings of each output", async () => {
    const both = [OBJ_FAN_WARNING, OBJ_MATERIAL_WARNING];
    for (const format of ["glb", "stl", "usda", "usdz", "html", "dxf", "svg"] as const) {
      expect({ format, warnings: (await render("obj", OBJ_WARNS, format)).warnings }).toEqual({ format, warnings: both });
    }
  }, 60000);

  test("an obj file takes no option of a STEP file, and the limits are those of the configuration", async () => {
    expect(await fault(render("obj", OBJ, "glb", { linearUnit: "inch" }))).toStartWith("E_INPUT: ");
    expect(await fault(render("obj", OBJ, "svg", { z: 1 }))).toStartWith("E_INPUT: ");
    expect(await fault(render("obj", OBJ, "glb", undefined, { maxCadFacets: 11 }))).toBe("E_LIMIT: line 20: the obj file has more than 11 triangles; the limit is 11");
    expect((await render("obj", OBJ, "glb", undefined, { maxCadFacets: 12 })).bytes.byteLength).toBeGreaterThan(0);
    expect(await fault(render("obj", OBJ, "glb", undefined, { maxSourceBytes: OBJ.length - 1 }))).toBe(`E_LIMIT: source is ${OBJ.length} bytes; the limit is ${OBJ.length - 1}`);
  }, 60000);

  test("a file with no face rejects with E_INPUT, and an error has its line", async () => {
    expect(await fault(render("obj", "v 0 0 0\n", "glb"))).toBe("E_INPUT: the obj source holds no triangles");
    const err = await rejectionOf(render("obj", "v 0 0 0\nf 1 2 3\n", "glb"));
    expect({ code: err.code, line: err.line }).toEqual({ code: "E_INPUT", line: 2 });
  }, 60000);
});

describe("a render of a 3mf file", () => {
  test("3mf to glb and 3mf to stl give the triangles and the bounds of the file", async () => {
    const glb = await render("3mf", THREEMF, "glb");
    expect(glb.backend).toBe("mesh/3mf+glb");
    expect(glb.warnings).toEqual([]);
    expect(glbSummary(glb.bytes)).toEqual(BOX_SUMMARY);
    const stl = await render("3mf", THREEMF, "stl");
    expect(stl.backend).toBe("mesh/3mf+stl");
    expect(stlSummary(stl.bytes)).toEqual({ triangles: 12, min: [0, 0, 0], max: [10, 20, 30] });
  }, 60000);

  test("the other outputs: html, usda, usdz, dxf and svg", async () => {
    expect(new TextDecoder().decode((await render("3mf", THREEMF, "html")).bytes)).toContain("<title>3mf model</title>");
    expect(new TextDecoder().decode((await render("3mf", THREEMF, "usda")).bytes)).toStartWith("#usda 1.0");
    expect((await render("3mf", THREEMF, "usdz")).bytes.byteLength).toBeGreaterThan(0);
    expect(dxfPolylines((await render("3mf", THREEMF, "dxf")).bytes)).toBe(1);
    expect(new TextDecoder().decode((await render("3mf", THREEMF, "svg")).bytes)).toStartWith("<svg");
  }, 60000);

  test("the warnings of the reader are warnings of each output", async () => {
    for (const format of ["glb", "stl", "usda", "usdz", "html", "dxf", "svg"] as const) {
      expect({ format, warnings: (await render("3mf", THREEMF_WARNS, format)).warnings }).toEqual({ format, warnings: [THREEMF_FALLBACK_WARNING] });
    }
  }, 60000);

  test("a reader warning comes before the colour warning of the stl and dxf outputs", async () => {
    const coloured = BOX_MODEL.replace("<resources>\n", '<resources>\n <basematerials id="5">\n  <base name="red" displaycolor="#FF0000"/>\n </basematerials>\n').replace('name="box"', 'name="box" pid="5" pindex="0"');
    const source = package3mf(coloured, { rels: null });
    expect((await render("3mf", source, "stl")).warnings).toEqual([THREEMF_FALLBACK_WARNING, "stl holds no colour; the colours of the model are dropped"]);
    expect((await render("3mf", source, "dxf")).warnings).toEqual([THREEMF_FALLBACK_WARNING, "dxf holds no colour and no name; the colours of the model are dropped"]);
    expect((await render("3mf", source, "svg")).warnings).toEqual([THREEMF_FALLBACK_WARNING, "the svg drawing holds no colour; the colours of the model are dropped"]);
    expect(glbSummary((await render("3mf", source, "glb")).bytes).materials).toBe(1);
  }, 60000);

  test("a 3mf file takes no option of a STEP file, and the limits are those of the configuration", async () => {
    expect(await fault(render("3mf", THREEMF, "glb", { linearUnit: "inch" }))).toStartWith("E_INPUT: ");
    expect(await fault(render("3mf", THREEMF, "glb", undefined, { maxCadFacets: 11 }))).toBe("E_LIMIT: line 28: the 3mf model has more than 11 triangles; the limit is 11");
    expect((await render("3mf", THREEMF, "glb", undefined, { maxCadFacets: 12 })).bytes.byteLength).toBeGreaterThan(0);
    expect(await fault(render("3mf", THREEMF, "glb", undefined, { maxSourceBytes: THREEMF.length - 1 }))).toBe(`E_LIMIT: source is ${THREEMF.length} bytes; the limit is ${THREEMF.length - 1}`);
  }, 60000);

  test("a file that is not a package rejects with E_INPUT", async () => {
    expect(await fault(render("3mf", new TextEncoder().encode(OBJ + OBJ), "glb"))).toBe("E_INPUT: the ZIP archive has no end record in its last 65557 bytes");
  }, 60000);
});

describe("the round trip of a CAD document through 3mf", () => {
  const CAD = JSON.stringify({
    version: 1,
    model: { type: "difference", name: "plate", children: [{ type: "cube", size: [40, 30, 10], color: [0.2, 0.4, 0.6] }, { type: "cylinder", height: 30, radius: 5, segments: 16, center: true, color: [1, 0, 0] }] },
  });

  test("cad to 3mf, then 3mf to glb, gives the triangles, the bounds and the colours of cad to glb", async () => {
    const direct = glbSummary((await render("cad", CAD, "glb")).bytes);
    const package3 = await render("cad", CAD, "3mf");
    const back = await render("3mf", package3.bytes, "glb");
    expect(back.warnings).toEqual([]);
    expect(direct.triangles).toBeGreaterThan(20);
    expect(glbSummary(back.bytes)).toEqual(direct);
  }, 60000);

  test("each triangle of cad to glb is a triangle of the glb of the 3mf, with the same colour", async () => {
    const direct = (await render("cad", CAD, "glb")).bytes;
    const back = (await render("3mf", (await render("cad", CAD, "3mf")).bytes, "glb")).bytes;
    expect(colouredTriangles(back)).toEqual(colouredTriangles(direct));
    expect(new Set(colouredTriangles(direct).map((t) => t.split(" | ")[0])).size).toBe(2);
  }, 60000);

  test("the stl of the 3mf has the triangles of the stl of the document", async () => {
    const direct = stlSummary((await render("cad", CAD, "stl")).bytes);
    const back = stlSummary((await render("3mf", (await render("cad", CAD, "3mf")).bytes, "stl")).bytes);
    expect(back).toEqual(direct);
  }, 60000);
});

describe("the check and the reader of an obj or a 3mf render", () => {
  const request = (type: string, source: unknown, options: Record<string, unknown> = {}, maxCadFacets = 100) =>
    ({ type, format: "glb", source, options, settings: testSettings({ maxCadFacets }) }) as WorkerJob["request"];

  test("a check of an obj or 3mf source gives one I_NO_CHECK diagnostic", async () => {
    for (const [type, source] of [["obj", OBJ], ["3mf", THREEMF]] as const) {
      const out = await check({ type, source });
      expect(out.diagnostics.map((d) => [d.code, d.severity])).toEqual([["I_NO_CHECK", "info"]]);
    }
  });

  test("the readers get maxCadFacets of the settings", async () => {
    expect((await readMeshes(request("obj", OBJ, {}, 12))).length).toBe(1);
    expect((await readMeshes(request("3mf", THREEMF, {}, 12))).length).toBe(1);
    expect(await fault(readMeshes(request("obj", OBJ, {}, 11)))).toStartWith("E_LIMIT: ");
    expect(await fault(readMeshes(request("3mf", THREEMF, {}, 11)))).toStartWith("E_LIMIT: ");
  });

  test("a source of the wrong kind and an option reject with E_INPUT in the backend too", async () => {
    expect(await fault(readMeshes(request("obj", new TextEncoder().encode(OBJ))))).toBe("E_INPUT: obj takes text, not bytes");
    expect(await fault(readMeshes(request("3mf", "PK")))).toBe("E_INPUT: 3mf takes bytes, not text");
    expect(await fault(readMeshes(request("obj", OBJ, { linearUnit: "inch" })))).toBe("E_INPUT: obj takes no option linearUnit");
    expect(await fault(readMeshes(request("3mf", THREEMF, { z: 1 })))).toBe("E_INPUT: 3mf takes no option z");
  });

  test("readMeshes puts the warnings of the reader into its warnings list, and no warning for a clean file", async () => {
    const warnings: string[] = [];
    await readMeshes(request("obj", OBJ_WARNS), {}, warnings);
    expect(warnings).toEqual([OBJ_FAN_WARNING, OBJ_MATERIAL_WARNING]);
    await readMeshes(request("3mf", THREEMF_WARNS), {}, warnings);
    expect(warnings).toEqual([OBJ_FAN_WARNING, OBJ_MATERIAL_WARNING, THREEMF_FALLBACK_WARNING]);
    const clean: string[] = [];
    await readMeshes(request("obj", OBJ), {}, clean);
    expect(clean).toEqual([]);
  });

  test("a file with no triangle rejects with E_INPUT", async () => {
    expect(await fault(readMeshes(request("obj", "# empty\n")))).toBe("E_INPUT: the obj source holds no triangles");
  });

  test("the STEP reader is not called for an obj or a 3mf file", async () => {
    const readCad = async () => {
      throw new Error("the STEP reader ran");
    };
    expect((await readMeshes(request("obj", OBJ), { readCad })).length).toBe(1);
    expect((await readMeshes(request("3mf", THREEMF), { readCad })).length).toBe(1);
  });
});
