/**
 * The input types `stl` and `glb` through the public render path (design section "STL and glTF binary"): the pairs, the
 * registry, the kind of the source, the options and the limits of the configuration.
 */
import { describe, expect, test } from "bun:test";
import { renderWithRegistry } from "../../src/core.ts";
import { check } from "../../src/index.ts";
import { readMeshes } from "../../src/mesh/backend-glb.ts";
import * as mesh from "../../src/mesh/index.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { PAIRS } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY, registryKey } from "../../src/registry.ts";
import { BINARY_INPUT_TYPES, type InputType, type OutputFormat } from "../../src/types.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { stlSummary } from "../support/mesh-file-corpus.ts";
import { asciiSolid, binaryStl, boxGlb, boxTriangles, bytesOf } from "../support/mesh-files.ts";
import { dxfPolylines, glbSummary } from "../support/mesh-summary.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const BOX = boxTriangles([10, 20, 30]);
const STL = binaryStl(BOX);
const GLB = boxGlb();
const render = (type: InputType, source: string | Uint8Array, format: OutputFormat, options?: Record<string, unknown>, config = {}) =>
  renderWithRegistry({ type, source, format, options }, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
const fault = async (promise: Promise<unknown>): Promise<string> => {
  const err = await rejectionOf(promise);
  return `${err.code}: ${err.message}`;
};
const formatsOf = (type: string): string[] => PAIRS.filter((p) => p.type === type).map((p) => p.format);

describe("the pairs of the mesh file inputs", () => {
  test("stl goes to html, png, webp, jpeg, glb, usda, usdz, u3d, pdf3d, prc, dxf, svg, pdf, scng and model, and glb goes to stl in the place of glb", () => {
    expect(formatsOf("stl")).toEqual(["html", "png", "webp", "jpeg", "glb", "usda", "usdz", "u3d", "pdf3d", "prc", "dxf", "svg", "pdf", "scng", "model"]);
    expect(formatsOf("glb")).toEqual(["html", "png", "webp", "jpeg", "stl", "usda", "usdz", "u3d", "pdf3d", "prc", "dxf", "svg", "pdf", "scng", "model"]);
  });

  test("each pair has the stage of the same STEP pair, a backend and a row of options", () => {
    for (const pair of PAIRS.filter((p) => p.type === "stl" || p.type === "glb")) {
      if (pair.format === "scng" || pair.format === "model") {
        expect(pair.stage).toBe("model");
        expect(DEFAULT_REGISTRY[registryKey(pair.type, pair.format)]?.backend).toBe("model/source");
        expect(OPTION_TABLE[`${pair.type}:${pair.format}`]).toEqual({});
        continue;
      }
      // A webp or a jpeg is a screenshot of the viewer page, so the png backend serves it on the browser stage.
      const image = pair.format === "webp" || pair.format === "jpeg";
      expect(`${pair.type}:${pair.format} ${pair.stage}`).toBe(`${pair.type}:${pair.format} ${pair.format === "png" || pair.format === "pdf" || pair.format === "pdf3d" || image ? "browser" : "mesh"}`);
      const entry = DEFAULT_REGISTRY[registryKey(pair.type, pair.format)];
      expect(entry?.moduleUrl).toContain(`/mesh/backend-${image ? "png" : pair.format}.`);
      expect(Object.hasOwn(OPTION_TABLE, registryKey(pair.type, pair.format))).toBe(true);
    }
    expect(DEFAULT_REGISTRY["stl:glb"]!.backend).toBe("mesh/stl+glb");
    expect(DEFAULT_REGISTRY["glb:stl"]!.backend).toBe("mesh/gltf+stl");
    expect(DEFAULT_REGISTRY["stl:dxf"]!.backend).toBe("mesh/stl+manifold+dxf");
    expect(DEFAULT_REGISTRY["stl:svg"]!.backend).toBe("mesh/stl+manifold+drawing");
    expect(DEFAULT_REGISTRY["glb:pdf"]!.backend).toBe("mesh/gltf+manifold+drawing+browser/chromium");
    expect(DEFAULT_REGISTRY["glb:png"]!.backend).toBe("mesh/gltf+viewer+browser/chromium");
  });

  test("a file does not go to its own format, and no other output is a pair", async () => {
    expect(await fault(render("stl", STL, "stl"))).toBe("E_UNSUPPORTED: stl to stl is not a supported pair");
    expect(await fault(render("glb", GLB, "glb"))).toBe("E_UNSUPPORTED: glb to glb is not a supported pair");
    expect(await fault(render("stl", STL, "3mf"))).toBe("E_UNSUPPORTED: stl to 3mf is not a supported pair");
  });

  test("the sources are bytes: text rejects with E_INPUT", async () => {
    expect([...BINARY_INPUT_TYPES]).toEqual(["step", "iges", "brep", "stl", "glb", "3mf", "ply", "usdc", "usdz", "mdz", "fits", "cdf", "las", "dicom", "netcdf", "hdf5", "netcdf4"]);
    expect(await fault(render("stl", asciiSolid("box", BOX), "glb"))).toBe("E_INPUT: stl takes bytes, not text");
    expect(await fault(render("glb", "glTF", "stl"))).toBe("E_INPUT: glb takes bytes, not text");
  });

  test("the mesh subpath exports the two readers", () => {
    expect(mesh.readStl(STL, 12)[0]!.indices.length).toBe(36);
    expect(mesh.readGlb(GLB, 12)[0]!.indices.length).toBe(36);
  });
});

describe("a render of an stl file", () => {
  test("stl to glb gives the triangles and the bounds of the file", async () => {
    const out = await render("stl", STL, "glb");
    expect(out.backend).toBe("mesh/stl+glb");
    expect(out.warnings).toEqual(["the reader ignores binary STL header (1 in the file)", "the reader ignores facet normal (12 in the file)"]);
    expect(glbSummary(out.bytes)).toEqual({ materials: 1, primitives: 1, triangles: 12, min: [0, 0, 0], max: [10, 20, 30] });
  }, 60000);

  test("an ASCII file gives the same glb summary as the binary file", async () => {
    const out = await render("stl", bytesOf(asciiSolid("box", BOX)), "glb");
    expect(glbSummary(out.bytes)).toEqual({ materials: 1, primitives: 1, triangles: 12, min: [0, 0, 0], max: [10, 20, 30] });
  }, 60000);

  test("stl to html gives the viewer page", async () => {
    const html = new TextDecoder().decode((await render("stl", STL, "html")).bytes);
    expect(html).toContain("<title>stl model</title>");
  }, 60000);

  test("stl to dxf welds the triangles and gives one contour, and z gives the section", async () => {
    expect(dxfPolylines((await render("stl", STL, "dxf")).bytes)).toBe(1);
    expect(dxfPolylines((await render("stl", STL, "dxf", { z: 15 })).bytes)).toBe(1);
    expect(await fault(render("stl", STL, "dxf", { z: 31 }))).toBe("E_INPUT: the drawing at z = 31 holds no contour");
  }, 60000);

  test("an open mesh rejects the dxf output with E_INPUT", async () => {
    expect(await fault(render("stl", binaryStl(BOX.slice(0, 11)), "dxf"))).toStartWith("E_INPUT: mesh ");
  }, 60000);

  test("the options of a STEP file are not options of an stl file", async () => {
    expect(await fault(render("stl", STL, "glb", { linearUnit: "inch" }))).toStartWith("E_INPUT: ");
    expect(await fault(render("stl", STL, "dxf", { linearUnit: "inch" }))).toStartWith("E_INPUT: ");
    expect(Object.keys(OPTION_TABLE["stl:glb"])).toEqual([]);
    expect(Object.keys(OPTION_TABLE["stl:html"])).toEqual([]);
    expect(Object.keys(OPTION_TABLE["stl:dxf"])).toEqual(["z"]);
    expect(Object.keys(OPTION_TABLE["stl:png"]).sort()).toEqual(["height", "scale", "width"]);
  });

  test("maxCadFacets is the triangle limit, and maxSourceBytes is the size limit", async () => {
    expect(await fault(render("stl", STL, "glb", undefined, { maxCadFacets: 11 }))).toBe("E_LIMIT: the stl file has 12 facets; the limit is 11");
    expect((await render("stl", STL, "glb", undefined, { maxCadFacets: 12 })).bytes.byteLength).toBeGreaterThan(0);
    expect(await fault(render("stl", STL, "glb", undefined, { maxSourceBytes: 683 }))).toBe("E_LIMIT: source is 684 bytes; the limit is 683");
  }, 60000);

  test("a file with no facet rejects with E_INPUT", async () => {
    expect(await fault(render("stl", binaryStl([]), "glb"))).toBe("E_INPUT: the stl source holds no triangles");
    expect(await fault(render("stl", bytesOf("solid empty\nendsolid empty\n"), "glb"))).toBe("E_INPUT: the stl source holds no triangles");
  }, 60000);
});

describe("a render of a glb file", () => {
  test("glb to stl gives the triangles and the bounds, and warns that stl holds no colour", async () => {
    const out = await render("glb", GLB, "stl");
    expect(out.backend).toBe("mesh/gltf+stl");
    expect(stlSummary(out.bytes)).toEqual({ triangles: 12, min: [0, 0, 0], max: [10, 20, 30] });
    expect(out.warnings).toEqual(["stl holds no colour; the colours of the model are dropped"]);
  }, 60000);

  test("glb to html gives the viewer page, and glb to dxf gives one contour", async () => {
    expect(new TextDecoder().decode((await render("glb", GLB, "html")).bytes)).toContain("<title>glb model</title>");
    expect(dxfPolylines((await render("glb", GLB, "dxf")).bytes)).toBe(1);
  }, 60000);

  test("a file with a remote buffer rejects with E_INPUT and no request", async () => {
    const remote = boxGlb((box) => (box.json.buffers[0]!.uri = "http://127.0.0.1:9/box.bin"));
    for (const format of ["stl", "html", "dxf"] as const) {
      expect(await fault(render("glb", remote, format))).toBe("E_INPUT: the glb file has a uri in buffer 0; the reader reads the binary chunk only");
    }
  }, 60000);

  test("maxCadFacets is the triangle limit, and a glb file takes no option", async () => {
    expect(await fault(render("glb", GLB, "stl", undefined, { maxCadFacets: 11 }))).toBe("E_LIMIT: the glb file has more than 11 triangles; the limit is 11");
    expect(await fault(render("glb", GLB, "stl", { linearUnit: "inch" }))).toStartWith("E_INPUT: ");
    expect(Object.keys(OPTION_TABLE["glb:stl"])).toEqual([]);
    expect(Object.keys(OPTION_TABLE["glb:dxf"])).toEqual(["z"]);
  }, 60000);

  test("a file whose scene has no mesh rejects with E_INPUT", async () => {
    expect(await fault(render("glb", boxGlb((box) => delete box.json.nodes[0]!.mesh), "stl"))).toBe("E_INPUT: the glb source holds no triangles");
  }, 60000);
});

describe("the drawing and the check of a mesh file", () => {
  test("stl to svg and glb to svg give the third-angle drawing with the title", async () => {
    for (const [type, source] of [["stl", STL], ["glb", GLB]] as const) {
      const out = await render(type, source, "svg", { title: "A box" });
      const svg = new TextDecoder().decode(out.bytes);
      expect(out.mime).toBe("image/svg+xml");
      expect(svg).toStartWith("<svg");
      expect(svg).toContain("A box");
      expect(svg).toContain("<path");
    }
    expect(Object.keys(OPTION_TABLE["stl:svg"])).toEqual(["title"]);
    expect(Object.keys(OPTION_TABLE["glb:pdf"])).toEqual(["title"]);
    expect(await fault(render("stl", STL, "svg", { z: 1 }))).toStartWith("E_INPUT: ");
  }, 60000);

  test("an open mesh rejects the svg drawing with E_INPUT", async () => {
    expect(await fault(render("stl", binaryStl(BOX.slice(0, 11)), "svg"))).toStartWith("E_INPUT: mesh ");
  }, 60000);

  test("a check of an stl or glb source gives one I_NO_CHECK diagnostic", async () => {
    for (const [type, source] of [["stl", STL], ["glb", GLB]] as const) {
      const out = await check({ type, source });
      expect(out.diagnostics.map((d) => [d.code, d.severity])).toEqual([["I_NO_CHECK", "info"]]);
    }
  });
});

describe("the reader of a mesh render", () => {
  const request = (type: string, source: unknown, options: Record<string, unknown> = {}, maxCadFacets = 100) =>
    ({ type, format: "glb", source, options, settings: testSettings({ maxCadFacets }) }) as WorkerJob["request"];

  test("the readers get maxCadFacets of the settings", async () => {
    expect((await readMeshes(request("stl", STL, {}, 12))).length).toBe(1);
    expect(await fault(readMeshes(request("stl", STL, {}, 11)))).toStartWith("E_LIMIT: ");
    expect(await fault(readMeshes(request("glb", GLB, {}, 11)))).toStartWith("E_LIMIT: ");
  });

  test("a text source and an option reject with E_INPUT in the backend too", async () => {
    expect(await fault(readMeshes(request("stl", "solid a")))).toBe("E_INPUT: stl takes bytes, not text");
    expect(await fault(readMeshes(request("glb", "glTF")))).toBe("E_INPUT: glb takes bytes, not text");
    expect(await fault(readMeshes(request("stl", STL, { linearUnit: "inch" })))).toBe("E_INPUT: stl takes no option linearUnit");
    expect(await fault(readMeshes(request("glb", GLB, { z: 1 })))).toBe("E_INPUT: glb takes no option z");
  });

  test("the STEP reader is not called for a mesh file", async () => {
    const readCad = async () => {
      throw new Error("the STEP reader ran");
    };
    expect((await readMeshes(request("stl", STL), { readCad })).length).toBe(1);
    expect((await readMeshes(request("glb", GLB), { readCad })).length).toBe(1);
  });
});
