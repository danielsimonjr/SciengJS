// The names of the nodes of a CAD document. A face group takes the name of the nearest named node, from the primitive up
// to a child of the root. The glb and 3mf outputs carry the face group name as the name of a material. The html page
// embeds the glb. The stl, dxf, md and pdf outputs carry no face name.
import { describe, expect, test } from "bun:test";
// @ts-expect-error: three ships fflate as plain JavaScript with no types.
import { unzipSync } from "three/examples/jsm/libs/fflate.module.js";
import { render as renderDfm } from "../../src/mesh/backend-dfm.ts";
import { render as renderGlb } from "../../src/mesh/backend-glb.ts";
import { render as renderHtml } from "../../src/mesh/backend-html.ts";
import { render as renderStl } from "../../src/mesh/backend-stl.ts";
import { render as render3mf } from "../../src/mesh/backend-3mf.ts";
import { render as renderDxf } from "../../src/mesh/backend-dxf.ts";
import { buildCad, drawCadViews } from "../../src/mesh/cad-build.ts";
import { checkCadDocument, type SolidNode } from "../../src/mesh/cad-document.ts";
import { writeCadDrawingSvg } from "../../src/mesh/drawing.ts";
import { curvedNotchProfiles } from "../../src/mesh/wall-clearance.ts";
import { threemfByteLength, write3mf } from "../../src/mesh/threemf.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { readGlb } from "../support/glb-reader.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

const LIMITS = { maxNodes: 10000, maxFacets: 2_000_000 };
const RED: [number, number, number] = [0.8, 0.2, 0.2];
const BLUE: [number, number, number] = [0.2, 0.2, 0.8];

type Doc = { version: 1; model: unknown };
const doc = (model: unknown): Doc => ({ version: 1, model });
const built = async (document: Doc) => (await buildCad(checkCadDocument(document, LIMITS).document, LIMITS.maxFacets)).mesh;
const faceNames = async (document: Doc): Promise<(string | undefined)[]> => (await built(document)).faces.map((f) => f.name);
const distinct = (names: (string | undefined)[]): string[] => [...new Set(names)].map(String).sort();

/** A block with a bore. The root has a name, and each primitive has a name and a colour. */
const HOUSING = doc({
  type: "difference",
  name: "housing",
  children: [
    { type: "cube", size: 10, name: "zz-body", color: RED },
    { type: "translate", offset: [5, 5, -1], child: { type: "cylinder", height: 12, radius: 2, segments: 16, name: "zz-bore", color: BLUE } },
  ],
});

/** HOUSING with the names of the primitives removed. The colours and the name of the root stay. */
const UNNAMED = doc({
  type: "difference",
  name: "housing",
  children: [
    { type: "cube", size: 10, color: RED },
    { type: "translate", offset: [5, 5, -1], child: { type: "cylinder", height: 12, radius: 2, segments: 16, color: BLUE } },
  ],
});

const request = (document: unknown, format: string): WorkerJob["request"] =>
  ({ type: "cad", format, source: JSON.stringify(document), options: {}, settings: testSettings() }) as WorkerJob["request"];

describe("the name of a face group", () => {
  test("a primitive keeps its own name, and the cut face of a difference has the name of the cutter", async () => {
    const mesh = await built(HOUSING);
    expect(mesh.name).toBe("housing");
    expect(distinct(mesh.faces.map((f) => f.name))).toEqual(["zz-body", "zz-bore"]);
    // The colour and the name belong to the same primitive.
    for (const face of mesh.faces) expect(face.color).toEqual(face.name === "zz-body" ? RED : BLUE);
  });

  test("the root name is the name of the mesh and not a face name", async () => {
    const mesh = await built(doc({ type: "cube", size: 2, name: "only-root" }));
    expect(mesh.name).toBe("only-root");
    expect(mesh.faces.every((f) => f.name === undefined)).toBe(true);
    const inner = await faceNames(doc({ type: "union", name: "only-root", children: [{ type: "cube", size: 1 }, { type: "sphere", radius: 1, segments: 8 }] }));
    expect(inner.every((n) => n === undefined)).toBe(true);
  });

  test("a primitive takes the name of the nearest named node above it, up to a child of the root", async () => {
    const names = await faceNames(
      doc({
        type: "union",
        name: "root",
        children: [
          { type: "translate", offset: [0, 0, 0], name: "arm", child: { type: "rotate", angles: [0, 0, 10], child: { type: "cube", size: 1 } } },
          { type: "translate", offset: [5, 0, 0], name: "outer", child: { type: "scale", factor: 1, name: "inner", child: { type: "cube", size: 1 } } },
          { type: "translate", offset: [0, 5, 0], name: "outer2", child: { type: "cube", size: 1, name: "leaf" } },
          { type: "translate", offset: [0, 9, 0], child: { type: "cube", size: 1 } },
        ],
      }),
    );
    expect(distinct(names)).toEqual(["arm", "inner", "leaf", "undefined"]);
  });

  test("a profile of an extrude or a revolve names the solid, and the profile name wins over the solid name", async () => {
    const extrudeOwn = await faceNames(doc({ type: "union", children: [{ type: "extrude", height: 2, name: "boss", child: { type: "circle", radius: 1, segments: 8 } }] }));
    expect(distinct(extrudeOwn)).toEqual(["boss"]);
    const extrudeProfile = await faceNames(doc({ type: "union", children: [{ type: "extrude", height: 2, name: "boss", child: { type: "circle", radius: 1, segments: 8, name: "outline" } }] }));
    expect(distinct(extrudeProfile)).toEqual(["outline"]);
    const revolveProfile = await faceNames(doc({ type: "union", children: [{ type: "revolve", segments: 8, name: "ring", child: { type: "rectangle", size: [1, 1], name: "section" } }] }));
    expect(distinct(revolveProfile)).toEqual(["section"]);
  });

  test("an empty name is no name, so the name above it passes down", async () => {
    const names = await faceNames(doc({ type: "union", children: [{ type: "translate", offset: [0, 0, 0], name: "arm", child: { type: "cube", size: 1, name: "" } }] }));
    expect(distinct(names)).toEqual(["arm"]);
  });

  test("a name of 256 characters is accepted, and a name of 257 characters rejects with E_INPUT at its path", async () => {
    expect(distinct(await faceNames(doc({ type: "union", children: [{ type: "cube", size: 1, name: "n".repeat(256) }] })))).toEqual(["n".repeat(256)]);
    for (const [model, path] of [
      [{ type: "cube", size: 1, name: "n".repeat(257) }, "model.name"],
      [{ type: "union", children: [{ type: "cube", size: 1, name: "n".repeat(257) }] }, "model.children[0].name"],
      [{ type: "extrude", height: 1, child: { type: "circle", radius: 1, name: "n".repeat(257) } }, "model.child.name"],
    ] as const) {
      const error = await rejectionOf(renderGlb(request(doc(model), "glb")));
      expect(error.code).toBe("E_INPUT");
      expect(error.message).toContain(path);
    }
  });

  test("the mesh stays one closed solid: the names do not split it", async () => {
    const named = await built(HOUSING);
    const plain = await built(UNNAMED);
    expect(named.indices.length).toBeGreaterThan(0);
    expect(Array.from(named.indices)).toEqual(Array.from(plain.indices));
    expect(Array.from(named.positions)).toEqual(Array.from(plain.positions));
    expect(named.faces.map(({ first, last, color }) => ({ first, last, color }))).toEqual(plain.faces.map(({ first, last, color }) => ({ first, last, color })));
  });

  test("the size bound counts a name once for each material, not once for each face", async () => {
    // The cube is a child of the root, so its name is a face name. The name of the root is not.
    const mesh = await built(doc({ type: "union", children: [{ type: "cube", size: 1, name: '"'.repeat(256), color: RED }] }));
    expect(mesh.faces).toHaveLength(1);
    expect(mesh.faces[0]!.name).toBe('"'.repeat(256));
    const twice = { ...mesh, faces: [...mesh.faces, ...mesh.faces] };
    // The second face adds the bytes of one colour entry, and no bytes of the name: 256 characters of 6 bytes each.
    expect(threemfByteLength([twice]) - threemfByteLength([mesh])).toBeLessThan(256 * 6);
  });

  test("the size bound of the 3mf output holds with the longest escapes in the names", async () => {
    const name = '"'.repeat(256);
    const mesh = await built(doc({ type: "union", children: [{ type: "cube", size: 1, name, color: RED }, { type: "translate", offset: [3, 0, 0], child: { type: "cube", size: 1, name: "<".repeat(256), color: BLUE } }] }));
    const written = write3mf([mesh]);
    expect(threemfByteLength([mesh])).toBeGreaterThanOrEqual(written.byteLength);
    const unnamed = { ...mesh, faces: mesh.faces.map(({ first, last, color }) => ({ first, last, color })) };
    expect(threemfByteLength([mesh])).toBeGreaterThan(threemfByteLength([unnamed]) + 2 * 256 * 6 - 1);
  });
});

describe("the outputs", () => {
  test("glb: the material of a face group has the name of the group, and a group with no name keeps the colour name", async () => {
    const document = doc({
      type: "union",
      name: "housing",
      children: [
        { type: "cube", size: 2, name: "zz-red", color: RED },
        { type: "translate", offset: [5, 0, 0], child: { type: "cube", size: 2, color: BLUE } },
        { type: "translate", offset: [10, 0, 0], child: { type: "cube", size: 2 } },
        { type: "translate", offset: [15, 0, 0], child: { type: "cube", size: 2, name: "zz-grey" } },
      ],
    });
    const glb = readGlb((await renderGlb(request(document, "glb"))).bytes);
    expect(glb.materials.map((m) => m.name).sort()).toEqual(["default", "face 0.2,0.2,0.8", "zz-grey", "zz-red"]);
    expect(glb.json.nodes.map((n: { name: string }) => n.name)).toEqual(["housing"]);
  });

  test("glb: one colour with two names gives two materials, and two primitives with one colour and one name give one", async () => {
    const document = doc({
      type: "union",
      children: [
        { type: "cube", size: 1, name: "a", color: RED },
        { type: "translate", offset: [3, 0, 0], child: { type: "cube", size: 1, name: "b", color: RED } },
        { type: "translate", offset: [6, 0, 0], child: { type: "cube", size: 1, name: "a", color: RED } },
      ],
    });
    const glb = readGlb((await renderGlb(request(document, "glb"))).bytes);
    expect(glb.materials.map((m) => m.name).sort()).toEqual(["a", "b"]);
  });

  test("3mf: one object with the root name, and one base material with the name of each face group, escaped", async () => {
    const document = doc({
      type: "union",
      name: "housing",
      children: [
        { type: "cube", size: 2, name: 'a<b&"c', color: RED },
        { type: "translate", offset: [5, 0, 0], child: { type: "cube", size: 2, color: BLUE } },
      ],
    });
    const files = unzipSync((await render3mf(request(document, "3mf"))).bytes) as Record<string, Uint8Array>;
    const model = new TextDecoder().decode(files["3D/3dmodel.model"]!);
    expect(model.match(/<object /g)).toHaveLength(1);
    expect(model).toContain('name="housing"');
    expect([...model.matchAll(/<base name="([^"]*)"/g)].map((m) => m[1]).sort()).toEqual(["a&lt;b&amp;&quot;c", "face 0.2,0.2,0.8"]);
    // A reader that parses the XML gets the names back, so the escape is complete.
    const baseNames = [...model.matchAll(/<base name="([^"]*)"/g)].map((m) => m[1]!.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
    expect(baseNames).toContain('a<b&"c');
  });

  test("html: the page embeds a glb with the face group names", async () => {
    const page = new TextDecoder().decode((await renderHtml(request(HOUSING, "html"), {})).bytes);
    const match = /const GLB_BASE64 = "([A-Za-z0-9+/=]+)";/.exec(page);
    expect(match).not.toBeNull();
    const glb = readGlb(new Uint8Array(Buffer.from(match![1]!, "base64")));
    expect(glb.materials.map((m) => m.name).sort()).toEqual(["zz-body", "zz-bore"]);
  });

  const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));
  const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

  test("stl: the bytes do not change with the face names", async () => {
    const named = (await renderStl(request(HOUSING, "stl"))).bytes;
    expect(same(named, (await renderStl(request(UNNAMED, "stl"))).bytes)).toBe(true);
  });

  test("dxf: the bytes do not change with the face names, and the file holds no face name", async () => {
    const named = (await renderDxf(request(HOUSING, "dxf"))).bytes;
    expect(same(named, (await renderDxf(request(UNNAMED, "dxf"))).bytes)).toBe(true);
    expect(text(named)).not.toContain("zz-");
  });

  test("md: the report does not change with the face names, and it holds no face name", async () => {
    const named = (await renderDfm(request(HOUSING, "md"))).bytes;
    expect(same(named, (await renderDfm(request(UNNAMED, "md"))).bytes)).toBe(true);
    expect(text(named)).not.toContain("zz-");
  }, 60000);

  test("md: the wall check of a turned notch reads no name, so a name on any node leaves the report unchanged", async () => {
    // A thin curved wall makes the wall check build the stock again from the node under the turn, which is not the root. Its names go nowhere.
    const turned = (names: boolean) => ({ ...doc({
      type: "rotate",
      angles: [10, 40, 32],
      ...(names ? { name: "zz-root" } : {}),
      child: {
        type: "difference",
        ...(names ? { name: "zz-stock", color: RED } : {}),
        children: [
          { type: "cylinder", radius: 10, height: 5, ...(names ? { name: "zz-body" } : {}) },
          { type: "translate", offset: [0, 0, 2], ...(names ? { name: "zz-move" } : {}), child: { type: "cylinder", radius: 9.21, height: 4, ...(names ? { name: "zz-cut", color: BLUE } : {}) } },
        ],
      },
    }), segments: 64 });
    expect(curvedNotchProfiles(turned(false).model as SolidNode, 0.8)).not.toBeNull();
    const named = (await renderDfm(request(turned(true), "md"))).bytes;
    expect(text(named)).toContain("31 of 96 sections have a thin region");
    expect(same(named, (await renderDfm(request(turned(false), "md"))).bytes)).toBe(true);
    expect(text(named)).not.toContain("zz-");
  }, 60000);

  test("pdf: the drawing does not change with the face names, and it holds no face name", async () => {
    const draw = async (document: Doc) => writeCadDrawingSvg(await drawCadViews(checkCadDocument(document, LIMITS).document, LIMITS.maxFacets), { title: "part" });
    const named = await draw(HOUSING);
    expect(named).toBe(await draw(UNNAMED));
    expect(named).not.toContain("zz-");
  });
});
