import { expect, test } from "bun:test";
import { writePdf3d } from "../../src/mesh/pdf3d.ts";
import { writeRgbPng } from "../../src/fits/png.ts";
const poster = writeRgbPng(4, 3, new Uint8Array(36).fill(215));
const binary = new Uint8Array([85, 51, 68, 0, 255, 128, 5, 10]);
const bounds = { center: [0, 0, 0], radius: 2 };
test("all object offsets and binary stream lengths are byte offsets", () => {
  const file = Buffer.from(writePdf3d(binary, poster, bounds, 1));
  const pdf = file.toString("latin1");
  expect(pdf.startsWith("%PDF-1.7")).toBe(true);
  expect(pdf).not.toContain("/Extensions");
  const start = Number(/startxref\n(\d+)/.exec(pdf)![1]);
  const table = pdf.slice(start).split("\n");
  expect(table[0]).toBe("xref");
  const size = Number(table[1]!.split(" ")[1]);
  expect(size).toBeGreaterThan(10);
  for (let i = 1; i < size; i++) {
    const offset = Number(table[i + 2]!.slice(0, 10));
    expect(pdf.slice(offset)).toStartWith(i + " 0 obj\n");
  }
  const streams = [...pdf.matchAll(/\/Length (\d+) >>\nstream\n/g)];
  expect(streams).toHaveLength(4);
  for (const match of streams) {
    const pos = match.index! + match[0].length;
    expect(pdf.slice(pos + Number(match[1]))).toStartWith("\nendstream");
  }
  expect(file.includes(binary)).toBe(true);
  for (const key of ["/Subtype /3D", "/Subtype /U3D", "/AP << /N", "/Subtype /Image", "/Predictor 15", "(Front)", "(Right)", "(Top)", "(Isometric)", "/3DA << /A /XA"]) expect(pdf).toContain(key);
  expect(pdf).not.toMatch(/JavaScript|\/OpenAction/);
});
test("the output limit includes all PDF objects", () => {
  const size = writePdf3d(binary, poster, bounds, 1).length;
  expect(writePdf3d(binary, poster, bounds, size / 1048576)).toHaveLength(size);
  expect(() => writePdf3d(binary, poster, bounds, (size - 1) / 1048576)).toThrow(expect.objectContaining({ code: "E_LIMIT" }));
});
test("a truncated poster rejects", () => {
  expect(() => writePdf3d(binary, poster.subarray(0, -20), bounds, 1)).toThrow();
});

test("a camera outside the supported range rejects", () => {
  expect(() => writePdf3d(binary, poster, { ...bounds, radius: Infinity }, 1)).toThrow(expect.objectContaining({ code: "E_LIMIT" }));
});

test("a PRC stream declares the Adobe extension in PDF 1.7", () => {
  const bytes = Buffer.from("PRC\0example");
  const pdf = Buffer.from(writePdf3d(bytes, poster, bounds, 1, "prc")).toString("latin1");
  expect(pdf.startsWith("%PDF-1.7")).toBe(true);
  expect(pdf).toContain("/ADBE << /BaseVersion /1.7 /ExtensionLevel 3");
  expect(pdf).toContain("/Subtype /PRC");
  expect(pdf).toContain("PRC\0example");
  expect(pdf).not.toContain("/Subtype /U3D");
});

for (const format of ["u3d", "prc"] as const) {
  test(format + " has four right-handed views aimed at the same off-centre model", () => {
    const scene = { center: [22, -15, 0.25], radius: 3.5 };
    const pdf = Buffer.from(writePdf3d(binary, poster, scene, 1, format)).toString("latin1");
    const views = [...pdf.matchAll(/\/XN \((\w+)\).*?\/C2W \[([^\]]+)\] \/CO ([\d.]+)/g)];
    expect(views.map(v => v[1])).toEqual(["Isometric", "Front", "Top", "Right"]);
    for (const [, name, axes, distance] of views) {
      const values = axes!.split(" ").map(Number);
      const [x, y, z, i, j, k, u, v, w] = values;
      expect(values).toHaveLength(12);
      expect(y*k - z*j).toBeCloseTo(u, 7);
      expect(z*i - x*k).toBeCloseTo(v, 7);
      expect(x*j - y*i).toBeCloseTo(w, 7);
      for (let axis = 0; axis < 3; axis++) {
        expect(values[9 + axis] + Number(distance) * values[6 + axis]).toBeCloseTo(scene.center[axis], 7);
      }
      if (name === "Front") expect([x,y,z,i,j,k,u,v,w]).toEqual([-1,0,0,0,0,1,0,1,0]);
      if (name === "Right") expect([x,y,z,i,j,k,u,v,w]).toEqual([0,-1,0,0,0,1,-1,0,0]);
      if (name === "Top") expect([x,y,z,i,j,k,u,v,w]).toEqual([-1,0,0,0,1,0,0,0,-1]);
    }
  });

  test(format + " gives each perspective view a near plane, a far plane and a short-side field of view", () => {
    const pdf = Buffer.from(writePdf3d(binary, poster, bounds, 1, format)).toString("latin1");
    expect(pdf.match(/\/Subtype \/P \/FOV 45 \/PS \/Min \/CS \/XNF \/N 2 \/F 12\b/g)).toHaveLength(4);
  });
}
