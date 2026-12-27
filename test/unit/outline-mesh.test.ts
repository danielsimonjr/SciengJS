import { describe, expect, test } from "bun:test";
import { read3mf } from "../../src/mesh/read-3mf.ts";
import { readUsda } from "../../src/mesh/usda-mesh.ts";
import { readUsdz } from "../../src/mesh/usdz-read.ts";
import { renderOutlineMesh } from "../../src/outline/mesh.ts";
import type { OutlineRow } from "../../src/outline/rows.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { readGlb, type GlbPrimitive } from "../support/glb-reader.ts";
import { sections } from "../support/prc-reader.ts";
import { rejectionOf, resolved } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

const rows: OutlineRow[] = [
  { label: "Sample", kind: "map", depth: 0, value: "" },
  { label: "size", kind: "number", depth: 1, value: "123" },
];

function request(format: WorkerJob["request"]["format"], options: Record<string, unknown> = {}, settings = testSettings()) {
  return { type: "yaml" as WorkerJob["request"]["type"], source: "Sample:\n  size: 123", format, options, settings };
}

/** The primitives of the GLB can share one position buffer. Measure just the referenced points. */
function bounds(primitive: GlbPrimitive) {
  return [0, 1, 2].map((axis) => {
    const values = Array.from(primitive.indices, (index) => primitive.positions[index * 3 + axis]!);
    return [Math.min(...values), Math.max(...values)];
  });
}

describe("outline relief", () => {
  test("one named, coloured bar per row, with depth, order and text lengths in the geometry", async () => {
    const result = await resolved(renderOutlineMesh(request("glb"), rows));
    expect(result.warnings?.[0]).toContain("cannot recover the source");
    const { primitives, materials } = readGlb(result.bytes);
    expect(primitives).toHaveLength(2);
    const bars = Object.fromEntries(primitives.map((p) => [materials[p.material!]!.name, bounds(p)]));
    expect(bars).toEqual({
      "1 map Sample": [[0, 10], [4, 7], [0, 2]],
      "2 number size": [[3, 11], [0, 3], [0, 5]],
    });
    expect(materials[0]!.baseColorFactor).not.toEqual(materials[1]!.baseColorFactor);
  });

  test("a single bar caps both lengths, clips the name safely and omits raw values", async () => {
    const label = "Δ\u0000\r\n" + "x".repeat(123) + "🌱".repeat(40);
    const value = "SECRET".repeat(20);
    const result = await resolved(renderOutlineMesh(request("glb"), [{ kind: "theorem", label, depth: 2, value }]));
    const { primitives, materials } = readGlb(result.bytes);
    expect(bounds(primitives[0]!)).toEqual([[6, 74], [0, 3], [0, 34]]);
    expect(materials[0]!.name).toBe("1 theorem Δ   " + "x".repeat(123) + " ");
    expect(new TextDecoder().decode(result.bytes)).not.toContain("SECRET");
  });

  test("binary STL carries all 200 separate boxes and keeps the writer's colour warning", async () => {
    const result = await resolved(renderOutlineMesh(request("stl"), Array(200).fill(rows[0])));
    const { bytes, warnings } = result;
    expect(new DataView(bytes.buffer, bytes.byteOffset).getUint32(80, true)).toBe(2400);
    expect(bytes.length).toBe(84 + 2400 * 50);
    expect(warnings).toHaveLength(2);
    expect(warnings?.[1]).toContain("stl holds no colour");
  });

  test("DXF can draw the full plan or a section through only the taller bar", async () => {
    const plan = await resolved(renderOutlineMesh(request("dxf"), rows));
    const section = await resolved(renderOutlineMesh(request("dxf", { z: 3 }), rows));
    expect(new TextDecoder().decode(plan.bytes).match(/POLYLINE/g)).toHaveLength(2);
    expect(new TextDecoder().decode(section.bytes).match(/POLYLINE/g)).toHaveLength(1);
    const above = await rejectionOf(renderOutlineMesh(request("dxf", { z: 6 }), rows));
    expect(above.code).toBe("E_INPUT");
  });

  test("3MF and both USD containers preserve the two solids", async () => {
    const mf = await resolved(renderOutlineMesh(request("3mf"), rows));
    const text = await resolved(renderOutlineMesh(request("usda"), rows));
    const archive = await resolved(renderOutlineMesh(request("usdz"), rows));
    expect(read3mf(mf.bytes, 24).meshes[0]!.indices.length).toBe(72);
    expect(readUsda(new TextDecoder().decode(text.bytes), 24).meshes[0]!.indices.length).toBe(72);
    expect(readUsdz(archive.bytes, 24).meshes[0]!.indices.length).toBe(72);
  });

  test("U3D and PRC use the native writers and interactive PDF needs a browser", async () => {
    const u3d = await resolved(renderOutlineMesh(request("u3d"), rows));
    const prc = await resolved(renderOutlineMesh(request("prc"), rows));
    expect(new TextDecoder().decode(u3d.bytes.subarray(0, 4))).toBe("U3D\0");
    expect(sections(prc.bytes)).toHaveLength(6);
    const pdf = await rejectionOf(renderOutlineMesh(request("pdf3d", { modelFormat: "prc" }), rows));
    expect(pdf.code).toBe("E_STAGE_MISSING");
  });

  test("respects CAD budgets, validates options and rejects other formats", async () => {
    for (const limit of ["maxCadNodes", "maxCadFacets"]) {
      const small = request("glb", {}, testSettings({ [limit]: 1 }));
      expect(await rejectionOf(renderOutlineMesh(small, rows))).toMatchObject({ code: "E_LIMIT", limit });
    }
    expect((await rejectionOf(renderOutlineMesh(request("glb", { z: 1 }), rows))).code).toBe("E_INPUT");
    expect((await rejectionOf(renderOutlineMesh(request("png"), rows))).code).toBe("E_UNSUPPORTED");
  });
});
