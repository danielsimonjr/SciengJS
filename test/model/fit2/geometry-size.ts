import { Buffer } from "node:buffer";
import { LIMITS } from "../../../src/limits.ts";
import { readGlb } from "../../../src/mesh/read-glb.ts";
import { writeGlb } from "../../../src/mesh/glb.ts";
import { read3mf } from "../../../src/mesh/read-3mf.ts";
import { write3mf } from "../../../src/mesh/threemf.ts";
import { fixture } from "./fixtures.ts";
import { fit } from "./geometry/scale.ts";
import { step, iges, brep } from "./geometry/cad.ts";
import { usdc, usdz } from "./geometry/crate.ts";

const maxFacets = LIMITS.maxCadFacets.default;

function repeat(type: string, target: number, start: string, end: string, copy: (body: string, i: number) => string) {
  const source = new TextDecoder().decode(fixture(type));
  const first = source.indexOf(start);
  const last = end ? source.indexOf(end) : source.length;
  const body = source.slice(first, last);
  const parts = [source.slice(0, first)];
  let size = source.length - body.length;
  for (let i = 0; ; i++) {
    const next = copy(body, i);
    if (size + next.length > target) break;
    parts.push(next);
    size += next.length;
  }
  return new TextEncoder().encode(parts.join("") + source.slice(last));
}

function stl(target: number) {
  return repeat("stl", target, "SOLID", "", (body, i) => body
    .replace(/SOLID (left|right)/g, "SOLID $1_" + i)
    .replace(/VERTEX (\d+)/g, (_, x) => "VERTEX " + (Number(x) + i * 100)));
}

function obj(target: number) {
  return repeat("obj", target, "o left", "", (body, i) => body
    .replace(/^[og] .+$/gm, name => name + "_" + i)
    .replace(/^v (\d+)/gm, (_, x) => "v " + (Number(x) + i * 100))
    .replace(/^(vt|vn) .*\r?\n/gm, row => i === 0 ? row : "")
    .replace(/^f .+$/gm, face => face.replace(/ (\d+)\//g, (_, vertex) => " " + (Number(vertex) + i * 16) + "/")));
}

function usda(target: number) {
  return repeat("usda", target, "def Scope", "over Xform", (body, i) => body
    .replace('"geometry"', '"geometry_' + i + '"')
    .replace(/\((\d+),/g, (_, x) => "(" + (Number(x) + i * 200) + ","));
}

function glb(target: number) {
  const [box] = readGlb(fixture("glb"), maxFacets);
  const { positions, indices } = box;
  return fit(target, positions.byteLength + indices.byteLength, count => {
    const points = new Float32Array(positions.length * count);
    const faces = new Uint32Array(indices.length * count);
    for (let i = 0; i < count; i++) {
      points.set(positions, i * positions.length);
      for (let j = 0; j < positions.length; j += 3) points[i * positions.length + j] += i * 100;
      for (let j = 0; j < indices.length; j++) faces[i * indices.length + j] = indices[j] + i * positions.length / 3;
    }
    return writeGlb([{ ...box, positions: points, indices: faces, faces: [{ ...box.faces[0], last: faces.length / 3 - 1 }] }]);
  });
}

function threeMf(target: number) {
  const { meshes } = read3mf(fixture("3mf"), maxFacets);
  return fit(target, 2000, count => write3mf(Array.from({ length: count }, (_, i) => meshes.map(mesh => ({
    ...mesh,
    name: mesh.name + "_" + i,
    positions: mesh.positions.map((v, k) => k % 3 ? v : v + i * 100),
  }))).flat()));
}

// The pinned square has four RGB,z,x,y vertices and one quad. Each vertex takes 15 bytes.
function ply(target: number) {
  const source = Buffer.from(fixture("ply"));
  const start = source.indexOf("end_header\r\n") + "end_header\r\n".length;
  const header = source.toString("ascii", 0, start);
  const vertices = source.subarray(start, start + 60);
  const face = source.subarray(start + 60);
  return fit(target, vertices.length + face.length, count => {
    const prefix = header.replace("vertex 4", "vertex " + count * 4).replace("face 1", "face " + count);
    const file = Buffer.alloc(prefix.length + count * (vertices.length + face.length));
    file.write(prefix);
    for (let i = 0; i < count; i++) {
      const v = prefix.length + i * vertices.length;
      const f = prefix.length + count * vertices.length + i * face.length;
      vertices.copy(file, v);
      file[f] = face[0];
      for (let j = 0; j < 4; j++) {
        const x = j * 15 + 7;
        file.writeFloatLE(vertices.readFloatLE(x) + i * 100, v + x);
        file.writeUInt32LE(face.readUInt32LE(1 + 4 * j) + i * 4, f + 1 + 4 * j);
      }
    }
    return file;
  });
}

export const geometrySize: Record<string, (targetBytes: number) => Uint8Array | Promise<Uint8Array>> = {
  step, iges, brep, stl, glb, obj, "3mf": threeMf, ply, usda, usdc, usdz,
};
export const geometryCaps: Record<string, {bytes: number; key?: string}> = {};
export const geometryNotes: Record<string, string> = {
  step: "Make a compound of translated solids. Give each copy new entity numbers and names.",
  iges: "Copy the solid with new placement and directory pointers. Write the parameter records again.",
  brep: "Build a compound of translated cylinders. Write the geometry and shape tables again.",
  stl: "Copy the two solids with new names and vertex positions.",
  glb: "Extend the vertex and index buffers with translated boxes. Write the buffer views and accessors again.",
  obj: "Copy the groups with new names, vertex positions and face indices.",
  "3mf": "Copy both objects with new names and positions. Write the package and build references again.",
  ply: "Copy the coloured vertices and quad in the same byte order. Change the positions, indices and counts.",
  usda: "Copy the geometry scope with new names and vertex positions.",
  usdc: "Copy the box under new paths and transforms. Write the binary layer tables again.",
  usdz: "Copy the binary layer boxes with new paths and transforms. Store the layer on a 64-byte boundary.",
};
