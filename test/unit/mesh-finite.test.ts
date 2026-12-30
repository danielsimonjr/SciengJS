// Each writer of the mesh stage writes finite numbers only. A coordinate that is not finite, or that a
// single-precision float cannot hold, rejects with E_INPUT, and the message names the output format.
import { afterAll, describe, expect, test } from "bun:test";
import { RenderError } from "../../src/errors.ts";
import { render as renderDfm, assertMeasuresFinite } from "../../src/mesh/backend-dfm.ts";
import { render as renderGlb } from "../../src/mesh/backend-glb.ts";
import { render as renderHtml } from "../../src/mesh/backend-html.ts";
import { render as renderPng } from "../../src/mesh/backend-png.ts";
import { render as renderStl } from "../../src/mesh/backend-stl.ts";
import { render as render3mf } from "../../src/mesh/backend-3mf.ts";
import { drawCadViews } from "../../src/mesh/cad-build.ts";
import type { CadMeasures, CadViews } from "../../src/mesh/cad-build.ts";
import { checkCadDocument } from "../../src/mesh/cad-document.ts";
import { writeCadDrawingSvg } from "../../src/mesh/drawing.ts";
import { assertFinite } from "../../src/mesh/finite.ts";
import { writeDxf } from "../../src/mesh/dxf.ts";
import { writeGlb } from "../../src/mesh/glb.ts";
import type { CadMesh } from "../../src/mesh/read.ts";
import { writeStl } from "../../src/mesh/stl.ts";
import { write3mf } from "../../src/mesh/threemf.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeScratch, makeFourJSAssetsFolder, removeScratch } from "../support/assets-fixture.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

const root = makeScratch("scieng-finite-");
afterAll(() => removeScratch(root));

/** The values that no output can hold. The last one is a number that a double holds and a float32 does not. */
const BAD: [string, number][] = [
  ["NaN", NaN],
  ["Infinity", Infinity],
  ["-Infinity", -Infinity],
  ["1e39, over the range of a float32", 1e39],
];

/** A closed tetrahedron with normals, as a mesh of the reader. The caller changes one array. */
function tetra(change: (mesh: { positions: number[]; normals: number[]; indices: number[] }) => void = () => {}): CadMesh {
  const data = {
    positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
    normals: [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1],
    indices: [0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2],
  };
  change(data);
  return {
    name: "part",
    positions: Float64Array.from(data.positions) as unknown as Float32Array,
    normals: Float64Array.from(data.normals) as unknown as Float32Array,
    indices: Uint32Array.from(data.indices),
    faces: [],
  };
}

const error = (fn: () => unknown): RenderError => rejection(fn);

describe("the finite guard", () => {
  test("a finite number passes, and so does the largest float32", () => {
    expect(() => assertFinite("glb", "x", [0, -1, 1e-300, 1.5])).not.toThrow();
    expect(() => assertFinite("glb", "x", [3.4028234663852886e38], true)).not.toThrow();
    expect(() => assertFinite("glb", "x", [3.5e38], true)).toThrow();
    expect(() => assertFinite("glb", "x", [3.5e38])).not.toThrow();
  });

  test("the message names the format, the list and the position of the first bad value", () => {
    const e = error(() => assertFinite("stl", "the list", [1, 2, NaN, Infinity]));
    expect(e.code).toBe("E_INPUT");
    expect(e.message).toBe("the stl output cannot hold the list[2] = NaN: each value must be a finite number");
    expect(error(() => assertFinite("stl", "the list", [1e39], true)).message).toBe(
      "the stl output cannot hold the list[0] = 1e+39: each value must be a finite single-precision number",
    );
  });
});

describe("glb", () => {
  for (const [label, value] of BAD) {
    test(`a position of ${label} rejects`, () => {
      const e = error(() => writeGlb([tetra((m) => { m.positions[4] = value; })]));
      expect(e.code).toBe("E_INPUT");
      expect(e.message).toMatch(/^the glb output cannot hold mesh "part" positions\[4\] = /);
    });

    test(`a normal of ${label} rejects`, () => {
      const e = error(() => writeGlb([tetra((m) => { m.normals[7] = value; })]));
      expect(e.message).toMatch(/^the glb output cannot hold mesh "part" normals\[7\] = /);
    });
  }

  test("a mesh with finite numbers writes, and the JSON chunk holds no null", () => {
    const bytes = writeGlb([tetra()]);
    const jsonLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true);
    expect(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength))).not.toContain("null");
  });

  test("the writer names the format of the page that embeds the glb", () => {
    expect(error(() => writeGlb([tetra((m) => { m.positions[0] = NaN; })], "html")).message).toMatch(/^the html output cannot hold /);
  });
});

/** A request for a render with a fake reader. */
const request = (format: string, settings = testSettings()): WorkerJob["request"] =>
  ({ type: "step", format, source: new Uint8Array([1]), options: {}, settings }) as unknown as WorkerJob["request"];
const fake = (mesh: CadMesh) => ({ readCad: async () => [mesh] });
const nan = tetra((m) => { m.positions[5] = NaN; });

describe("the backends of glb, stl, 3mf and html", () => {
  test("glb rejects a mesh that is not finite", async () => {
    const e = await rejectionOf(renderGlb(request("glb"), fake(nan)));
    expect(e.code).toBe("E_INPUT");
    expect(e.message).toMatch(/^the glb output cannot hold /);
  });

  test("html rejects it and names html", async () => {
    const e = await rejectionOf(renderHtml(request("html"), fake(nan)));
    expect(e.code).toBe("E_INPUT");
    expect(e.message).toMatch(/^the html output cannot hold /);
  });

  test("stl rejects it", async () => {
    const e = await rejectionOf(renderStl(request("stl"), fake(nan)));
    expect(e.code).toBe("E_INPUT");
    expect(e.message).toMatch(/^the stl output cannot hold /);
  });

  test("3mf rejects it", async () => {
    const e = await rejectionOf(render3mf(request("3mf"), fake(nan)));
    expect(e.code).toBe("E_INPUT");
    expect(e.message).toMatch(/^the 3mf output cannot hold /);
  });

  test("png rejects it, after the asset check and before the browser starts", async () => {
    const assetsUrl = makeFourJSAssetsFolder(root);
    const settings = testSettings({ assetsUrl, browser: process.execPath });
    const e = await rejectionOf(renderPng(request("png", settings), fake(nan)));
    expect(e.code).toBe("E_INPUT");
    expect(e.message).toMatch(/^the png output cannot hold /);
  });

  test("a finite mesh renders to glb, stl and 3mf through the same readers", async () => {
    const ok = tetra();
    for (const run of [() => renderGlb(request("glb"), fake(ok)), () => renderStl(request("stl"), fake(ok)), () => render3mf(request("3mf"), fake(ok))]) {
      expect((await run()).bytes.byteLength).toBeGreaterThan(0);
    }
  });
});

describe("stl", () => {
  for (const [label, value] of BAD) {
    test(`a position of ${label} rejects`, () => {
      const e = error(() => writeStl([tetra((m) => { m.positions[3] = value; })]));
      expect(e.code).toBe("E_INPUT");
      expect(e.message).toMatch(/^the stl output cannot hold mesh "part" positions\[3\] = /);
    });
  }

  test("a vertex index outside the mesh rejects, so no facet reads a missing vertex", () => {
    const e = error(() => writeStl([tetra((m) => { m.indices[2] = 4; })]));
    expect(e.message).toBe('the stl output cannot hold mesh "part" indices[2] = 4: the mesh has 4 vertices');
  });

  test("the file holds no non-finite float", () => {
    const bytes = writeStl([tetra()]);
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    for (let t = 0; t < 4; t++) for (let k = 0; k < 12; k++) expect(Number.isFinite(view.getFloat32(84 + t * 50 + k * 4, true))).toBe(true);
  });
});

describe("3mf", () => {
  for (const [label, value] of BAD.slice(0, 3)) {
    test(`a position of ${label} rejects`, () => {
      const e = error(() => write3mf([tetra((m) => { m.positions[8] = value; })]));
      expect(e.code).toBe("E_INPUT");
      expect(e.message).toMatch(/^the 3mf output cannot hold mesh "part" positions\[8\] = /);
    });
  }
});

describe("dxf", () => {
  for (const [label, value] of BAD.slice(0, 3)) {
    test(`an x of ${label} rejects`, () => {
      const e = error(() => writeDxf([[[0, 0], [1, 0], [1, 1]], [[0, 0], [value, 1], [1, 1]]]));
      expect(e.code).toBe("E_INPUT");
      expect(e.message).toMatch(/^the dxf output cannot hold contour 1 point 1\[0\] = /);
    });

    test(`a y of ${label} rejects`, () => {
      expect(error(() => writeDxf([[[0, 0], [1, value], [1, 1]]])).message).toMatch(/^the dxf output cannot hold contour 0 point 1\[1\] = /);
    });
  }
});

describe("md", () => {
  const measures = (): CadMeasures => ({
    min: [0, 0, 0],
    max: [1, 1, 1],
    volume: 1,
    area: 6,
    positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    triangles: Uint32Array.from([0, 1, 2]),
    thin: [{ axis: "X", at: 1, area: 2 }],
    narrow: [{ axis: "Y", at: 1, area: 2 }],
  });

  test("finite measures pass", () => {
    expect(() => assertMeasuresFinite(measures())).not.toThrow();
  });

  const cases: [string, (m: CadMeasures) => void, RegExp][] = [
    ["a minimum", (m) => { m.min[1] = NaN; }, /^the md output cannot hold the bounding box minimum\[1\] = NaN/],
    ["a maximum", (m) => { m.max[2] = Infinity; }, /^the md output cannot hold the bounding box maximum\[2\] = Infinity/],
    ["the volume", (m) => { m.volume = NaN; }, /^the md output cannot hold the volume and the area\[0\] = NaN/],
    ["the area", (m) => { m.area = Infinity; }, /^the md output cannot hold the volume and the area\[1\] = Infinity/],
    ["a position", (m) => { m.positions[4] = NaN; }, /^the md output cannot hold the vertex positions\[4\] = NaN/],
    ["a thin section position", (m) => { m.thin[0]!.at = NaN; }, /^the md output cannot hold thin sections\[0\]\[0\] = NaN/],
    ["a thin section area", (m) => { m.thin[0]!.area = Infinity; }, /^the md output cannot hold thin sections\[0\]\[1\] = Infinity/],
    ["a narrow section position", (m) => { m.narrow[0]!.at = NaN; }, /^the md output cannot hold narrow sections\[0\]\[0\] = NaN/],
    ["a narrow section area", (m) => { m.narrow[0]!.area = NaN; }, /^the md output cannot hold narrow sections\[0\]\[1\] = NaN/],
  ];
  for (const [label, change, message] of cases) {
    test(`${label} that is not finite rejects`, () => {
      const m = measures();
      change(m);
      const e = error(() => assertMeasuresFinite(m));
      expect(e.code).toBe("E_INPUT");
      expect(e.message).toMatch(message);
    });
  }

  test("the md render rejects measures that are not finite, before it writes the report", async () => {
    const request = { type: "cad", format: "md", source: JSON.stringify({ version: 1, model: { type: "cube", size: 5 } }), options: {}, settings: testSettings() } as unknown as WorkerJob["request"];
    const bad = { ...measures(), volume: NaN };
    const e = await rejectionOf(renderDfm(request, { measure: async () => bad }));
    expect(e.code).toBe("E_INPUT");
    expect(e.message).toMatch(/^the md output cannot hold the volume and the area\[0\] = NaN/);
    const ok = await renderDfm(request, { measure: async () => measures() });
    expect(new TextDecoder().decode(ok.bytes)).toContain("Minimum wall");
  });

  test("the md render of a real model runs the guard and renders", async () => {
    const source = JSON.stringify({ version: 1, model: { type: "cube", size: 5 } });
    const out = await renderDfm({ type: "cad", format: "md", source, options: {}, settings: testSettings() } as unknown as WorkerJob["request"]);
    expect(new TextDecoder().decode(out.bytes)).toContain("Minimum wall");
  });
});

describe("pdf", () => {
  async function realViews(): Promise<CadViews> {
    const document = checkCadDocument({ version: 1, model: { type: "difference", children: [{ type: "cube", size: 10 }, { type: "translate", offset: [5, 5, -1], child: { type: "cylinder", height: 12, radius: 2, segments: 16 } }] } }, { maxNodes: 100, maxFacets: 100000 }).document;
    return drawCadViews(document, 100000);
  }

  test("the views of a real model write", async () => {
    expect(writeCadDrawingSvg(await realViews(), { title: "part" })).toContain("<svg");
  });

  const cases: [string, (v: CadViews) => void, RegExp][] = [
    ["a minimum", (v) => { v.min[0] = NaN; }, /^the pdf output cannot hold the bounding box minimum\[0\] = NaN/],
    ["a maximum", (v) => { v.max[1] = Infinity; }, /^the pdf output cannot hold the bounding box maximum\[1\] = Infinity/],
    ["a point of the top view", (v) => { v.top[0]![0]![1] = NaN; }, /^the pdf output cannot hold top contour 0 point 0\[1\] = NaN/],
    ["a point of the front view", (v) => { v.front[0]![1]![0] = Infinity; }, /^the pdf output cannot hold front contour 0 point 1\[0\] = Infinity/],
    ["a point of the right view", (v) => { v.right[0]![0]![0] = NaN; }, /^the pdf output cannot hold right contour 0 point 0\[0\] = NaN/],
    ["a visible edge", (v) => { v.edges.front.visible[0]![1]![1] = NaN; }, /^the pdf output cannot hold front visible edge 0 point 1\[1\] = NaN/],
    ["a hidden edge", (v) => { v.edges.top.hidden.push([[0, 0], [NaN, 1]]); }, /^the pdf output cannot hold top hidden edge \d+ point 1\[0\] = NaN/],
    ["a hole centre", (v) => { v.holes[0]!.centre[1] = NaN; }, /^the pdf output cannot hold hole 0\[1\] = NaN/],
    ["a hole diameter", (v) => { v.holes[0]!.diameter = Infinity; }, /^the pdf output cannot hold hole 0\[2\] = Infinity/],
    ["a hole depth", (v) => { v.holes[0]!.depth = NaN; }, /^the pdf output cannot hold hole 0\[3\] = NaN/],
  ];
  for (const [label, change, message] of cases) {
    test(`${label} that is not finite rejects`, async () => {
      const views = await realViews();
      expect(views.holes.length).toBeGreaterThan(0);
      change(views);
      const e = error(() => writeCadDrawingSvg(views, { title: "part" }));
      expect(e.code).toBe("E_INPUT");
      expect(e.message).toMatch(message);
    });
  }
});
