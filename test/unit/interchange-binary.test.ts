import { describe, expect, test } from "bun:test";
import { deflateSync } from "node:zlib";
import { writeRgbPng } from "../../src/fits/png.ts";
import { renderBinary } from "../../src/interchange/binary.ts";
import { writePdf3d } from "../../src/mesh/pdf3d.ts";
import { writePrc } from "../../src/mesh/prc.ts";
import type { CadMesh } from "../../src/mesh/read.ts";
import { writeU3d } from "../../src/mesh/u3d.ts";
import type { BackendSettings, WorkerJob } from "../../src/worker/protocol.ts";
import { rejectionOf, resolved } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

function request(source: Uint8Array, format: WorkerJob["request"]["format"] = "svg", limits: Partial<BackendSettings> = {}): WorkerJob["request"] {
  return { type: "cad", source, format, options: {}, settings: testSettings(limits) };
}

function triangle(z: number): CadMesh {
  return {
    name: "<script>",
    positions: Float32Array.of(0, 0, z, -1.25, 0, z, 0, 3.5, z),
    indices: Uint32Array.of(0, 1, 2),
    normals: undefined,
    faces: [],
  };
}

function stream(content: string): string {
  const data = deflateSync(Buffer.from(content));
  return "<< /Filter /FlateDecode /Length " + data.length + " >> stream\n" + data.toString("latin1") + "\nendstream";
}

/** A single page in the subset that the browser writer uses. */
function pdf(contents: string): Buffer {
  const bodies = [
    "<< /Type /Catalog /Pages 2 0 R /OpenAction 7 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /MediaBox [0 0 200 300] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    stream(contents),
    "<< /Type /Font /ToUnicode 6 0 R >>",
    stream("1 beginbfchar\n<0001> <003C>\nendbfchar\n1 beginbfrange\n<0002> <0004> <0041>\nendbfrange"),
    "<< /S /JavaScript /JS (alert('secret')) >>",
  ];
  let file = "%PDF-1.4\n";
  let xref = "xref\n0 8\n0000000000 65535 f \n";
  for (const [i, body] of bodies.entries()) {
    xref += String(file.length).padStart(10, "0") + " 00000 n \n";
    file += (i + 1) + " 0 obj\n" + body + "\nendobj\n";
  }
  return Buffer.from(file + xref + "trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n" + file.length + "\n%%EOF\n", "latin1");
}

const mesh = [triangle(-0.375), { ...triangle(1), normals: Float32Array.of(0,0,1,0,0,1,0,0,1) }];
const prc = writePrc(mesh, 1, 1024 * 1024);
const u3d = writeU3d(mesh, 1);
const poster = writeRgbPng(2, 1, Uint8Array.of(70, 80, 90, 100, 20, 30));
const pdf3d = writePdf3d(u3d, poster, { center: [0,0,0], radius: 1 }, 1);
const page = pdf("q 1 0 0 1 1 1 cm 1 0 0 1 1 3 cm 1 0 0 rg 3 5 7 11 re f Q\nBT /F1 12 Tf 1 0 0 1 35 70 Tm <0001000200030004> Tj ET");
const text = (b: Uint8Array) => new TextDecoder().decode(b);

describe("static views of binary files in a source model", () => {
  test("decodes the same triangles from the PRC and U3D writers, including negative fractions and multiple parts", async () => {
    const a = await resolved(renderBinary("u3d", request(u3d)));
    const b = await resolved(renderBinary("prc", request(prc)));
    expect(text(a.bytes)).toEqual(text(b.bytes));
    expect(text(a.bytes).match(/<path /g)).toHaveLength(2);
    expect(text(a.bytes)).not.toContain("<script>");
    expect(a.warnings?.join(" ")).toContain("triangles");
    expect(b.warnings?.join(" ")).toContain("triangles");
  });

  test("retains subnormal coordinates and the exponent of the smallest float32", async () => {
    const tiny = { ...triangle(0), positions: Float32Array.of(0, 0, 0, 2 ** -149, 0, 0, 0, 2 ** -149, 0) };
    const result = await resolved(renderBinary("prc", request(writePrc([tiny], 1, 1024 * 1024))));
    expect(text(result.bytes)).toContain("<path ");
  });

  test("applies drawing, part, facet and byte limits across meshes", async () => {
    for (const [type, source] of [["prc", prc], ["u3d", u3d]] as const) {
      for (const limit of ["maxCadNodes", "maxCadFacets", "maxDrawingFacets", "maxMemoryMb"]) {
        const req = request(source, "svg", { [limit]: limit === "maxMemoryMb" ? 0.0001 : 1 });
        expect(await rejectionOf(renderBinary(type, req))).toMatchObject({ code: "E_LIMIT", limit });
      }
    }
  });

  test("rejects bad offsets, non-finite coordinates and out-of-bounds indices", async () => {
    const offset = new DataView(u3d.buffer).getUint32(20, true);
    const first = offset + 12 + 2 + 6 + 28;
    for (const [at, value] of [[20, 12], [offset + 4, 0xffffffff], [first, 0x7f800000], [first + 36 + 12 + 4, 3]]) {
      const bad = u3d.slice();
      new DataView(bad.buffer).setUint32(at, value, true);
      const error = await rejectionOf(renderBinary("u3d", request(bad)));
      expect(error.code).toBe("E_INPUT");
      if (at === first) expect(error.message).toContain("coordinate");
      if (at > first) expect(error.message).toContain("index");
    }
    for (const at of [3, 87, new DataView(prc.buffer).getUint32(83, true)]) {
      const bad = prc.slice();
      bad[at] ^= 127;
      expect((await rejectionOf(renderBinary("prc", request(bad)))).code).toBe("E_INPUT");
    }
  });

  test("extracts a PDF3D poster without embedding the model", async () => {
    const out = await resolved(renderBinary("pdf3d", request(pdf3d)));
    expect(text(out.bytes)).toContain("data:image/png;base64," + Buffer.from(poster).toString("base64"));
    expect(text(out.bytes)).not.toContain(Buffer.from(u3d).toString("base64"));
    expect(out.warnings?.[0]).toContain("poster");
    expect((await rejectionOf(renderBinary("pdf3d", request(page)))).code).toBe("E_INPUT");
  });

  test("maps page coordinates, paint and Unicode text and skips PDF actions", async () => {
    const out = await resolved(renderBinary("pdf", request(page)));
    const svg = text(out.bytes);
    expect(svg).toContain('viewBox="0 0 200 300"');
    expect(svg).toContain('fill="rgb(255,0,0)"');
    expect(svg).toContain("M3 5h7v11h-7Z");
    expect(svg).toContain("matrix(1 0 0 1 2 4)");
    expect(svg).toContain("matrix(1 0 0 1 35 70) scale(1 -1)");
    expect(svg).toContain("&lt;ABC");
    expect(svg).not.toContain("secret");
    expect(out.warnings?.[0]).toContain("first page");
  });

  test("limits PDF streams, validates image size and skips invisible contents", async () => {
    const over = request(pdf(" ".repeat(20000)), "svg", { maxMemoryMb: 0.01 });
    expect(await rejectionOf(renderBinary("pdf", over))).toMatchObject({ code: "E_LIMIT", limit: "maxMemoryMb" });
    const oversized = Buffer.from(Buffer.from(pdf3d).toString("latin1").replace("/Width 2 /Height", "/Width 9 /Height"), "latin1");
    expect((await rejectionOf(renderBinary("pdf3d", request(oversized)))).code).toBe("E_INPUT");
    const corrupt = Buffer.from(page);
    corrupt[corrupt.indexOf("stream\n") + 7] ^= 127;
    expect((await rejectionOf(renderBinary("pdf", request(corrupt)))).code).toBe("E_INPUT");
    const empty = await resolved(renderBinary("pdf", request(pdf("/Unused Do"))));
    expect(text(empty.bytes)).toContain("200 × 300");
    expect(empty.warnings?.[0]).toContain("inspection");
  });

  test("projects curves, strokes and escaped literal text to inert HTML", async () => {
    const source = pdf("0 1 0 RG 2 w 1 2 m 20 30 l 1 2 3 4 5 6 c S BT 10 15 Td (<script>&) Tj ET");
    const out = await resolved(renderBinary("pdf", request(source, "html")));
    const html = text(out.bytes);
    expect(html).toContain("M1 2L20 30C1 2 3 4 5 6");
    expect(html).toContain('stroke="rgb(0,255,0)" stroke-width="2"');
    expect(html).toContain("&lt;script&gt;&amp;");
    expect(html).not.toContain("secret");
  });

  test("returns original PDF bytes only on explicit PDF output, with a warning", async () => {
    for (const [type, source] of [["pdf", page], ["pdf3d", pdf3d]] as const) {
      const out = await resolved(renderBinary(type, request(source, "pdf")));
      expect(out.bytes).toEqual(source);
      expect(out.warnings?.[0]).toContain("untrusted");
    }
  });

  test("rejects damaged or mislabeled sources before rendering or passing a PDF through", async () => {
    for (const [type, source] of [["prc", prc], ["u3d", u3d], ["pdf", page], ["pdf3d", pdf3d]] as const) {
      const bad = source.subarray(0, source.length - 20);
      expect((await rejectionOf(renderBinary(type, request(bad, "pdf")))).code).toBe("E_INPUT");
      expect((await rejectionOf(renderBinary(type, request(Uint8Array.of(0))))).code).toBe("E_INPUT");
    }
  });
});
