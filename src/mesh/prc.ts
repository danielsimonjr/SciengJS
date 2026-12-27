/** Adobe PRC 8137. All references to parts, tessellations and styles use index + 1. */
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { RenderError } from "../errors.ts";
import { assertFinite } from "./finite.ts";
import { DEFAULT_COLOUR, triangleGroups, type TriangleGroup } from "./glb.ts";
import { PrcBits } from "./prc-bits.ts";
import type { CadMesh, CadProduct } from "./read.ts";

const VERSION = 8137;
const HEADER = 154;

interface Part {
  mesh: CadMesh;
  groups: TriangleGroup[];
}

interface Occurrence {
  name: string;
  part: number;
  children: number[];
}

/** Writes children before parents. Mesh indices can repeat in the product tree. */
function occurrences(meshes: CadMesh[], limit: number, root?: CadProduct): Occurrence[] {
  const nodes: Occurrence[] = [];
  const seen = new Set<number>();
  function add(name: string, part: number, children: number[]): number {
    if (nodes.length * 32 > limit) throw new RenderError("E_LIMIT", "the PRC tree exceeds the byte limit", { limit: "unregistered" });
    return nodes.push({ name, part, children }) - 1;
  }
  function leaf(index: number): number {
    const mesh = meshes[index];
    if (!mesh) throw new RenderError("E_INPUT", "unknown PRC part index");
    seen.add(index);
    return add(mesh.name, index + 1, []);
  }
  function visit(node: CadProduct, depth: number): number {
    if (depth > 256) throw new RenderError("E_LIMIT", "the PRC tree exceeds the depth limit", { limit: "unregistered" });
    const children = node.children.map((child) => visit(child, depth + 1));
    for (const index of node.meshes) children.push(leaf(index));
    return add(node.name, 0, children);
  }
  if (root) {
    visit(root, 0);
    if (seen.size !== meshes.length) throw new RenderError("E_INPUT", "the PRC tree omits a mesh");
  } else {
    const children = meshes.map((_, i) => leaf(i));
    if (children.length > 1) add("model", 0, children);
  }
  return nodes;
}

/** Writes the base fields of a section or an entity. */
function base(w: PrcBits, code: number, name = "", id = 0): void {
  const version = code === 301 || code === 303;
  if (version) w.uint(0); // no extension schemas
  w.uint(code);
  w.uint(version ? 1 : 0);
  if (version) {
    w.uint(201);
    w.bits(0, 1);
    w.text("__PRC_RESERVED_ATTRIBUTE_PRCInternalVersion");
    w.uint(1);
    w.bits(0, 2); // empty string key
    w.uint(1);
    w.uint(VERSION);
  }
  if (id || name || code === 302) {
    w.bits(0, 1);
    w.text(name);
  } else w.bits(1, 1); // initial empty name
  if (id) {
    w.uint(id);
    w.uint(0);
    w.uint(id);
  }
}

/** A solid line pattern and one RGB style for each colour. */
function globals(w: PrcBits, colours: number[][]): void {
  base(w, 303);
  w.uint(0);
  w.real(2000);
  w.real(40);
  w.text("");
  w.uint(0);
  w.uint(colours.length);
  for (const rgb of colours) for (const n of rgb) w.real(n);
  w.bits(0, 3); // no pictures, textures or materials
  w.uint(1);
  base(w, 721, "", 1);
  w.uint(0);
  w.real(0);
  w.bits(0, 1);
  w.uint(colours.length);
  for (let i = 0; i < colours.length; i++) {
    base(w, 701, "", i + 2);
    w.real(0);
    w.bits(0, 1);
    w.uint(1);
    w.bits(0, 1);
    w.uint(3 * i + 1);
    w.bits(0, 4);
  }
  w.bits(0, 3); // no fill patterns, coordinate systems or user data
}

function unit(w: PrcBits, mm: number): void {
  w.bits(1, 1);
  w.real(mm);
}

/** The part definitions, polyhedral representations and product occurrences. */
function tree(w: PrcBits, parts: Part[], nodes: Occurrence[], mm: number, id: number): void {
  base(w, 304);
  w.uint(parts.length);
  for (const [i, { mesh }] of parts.entries()) {
    base(w, 311, mesh.name, id++);
    w.bits(1, 1); // same graphics
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (let j = 0; j < mesh.positions.length; j++) {
      low[j % 3] = Math.min(low[j % 3]!, mesh.positions[j]!);
      high[j % 3] = Math.max(high[j % 3]!, mesh.positions[j]!);
    }
    for (const n of [...low, ...high]) w.real(n);
    w.uint(1);
    base(w, 237, mesh.name, id++);
    w.bits(1, 1);
    w.uint(0); // local coordinate system
    w.uint(i + 1);
    w.bits(0, 8); // open, no user data, annotations or views
  }
  w.uint(nodes.length);
  for (const node of nodes) {
    base(w, 310, node.name, id++);
    w.bits(1, 1);
    w.uint(node.part);
    w.bits(0, 2); // no prototype or external data
    w.uint(node.children.length);
    for (const index of node.children) w.uint(index);
    w.bits(0, 8);
    unit(w, mm);
    w.bits(0, 8);
    w.uint(4); // loaded
    w.bits(0, 11); // no transform, references, annotations, views, filters or user data
  }
  base(w, 302);
  w.uint(id);
  w.uint(nodes.length);
  w.uint(0);
}

/** One unit normal per triangle when the source has no vertex normals. */
function faceNormals(w: PrcBits, mesh: CadMesh): void {
  const { positions: p, indices } = mesh;
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * indices[i]!, b = 3 * indices[i + 1]!, c = 3 * indices[i + 2]!;
    const u = p[b]! - p[a]!, v = p[b + 1]! - p[a + 1]!, s = p[b + 2]! - p[a + 2]!;
    const l = p[c]! - p[a]!, m = p[c + 1]! - p[a + 1]!, n = p[c + 2]! - p[a + 2]!;
    const x = v * n - s * m, y = s * l - u * n, z = u * m - v * l;
    const length = Math.hypot(x, y, z) || 1;
    w.real(Math.fround(x / length));
    w.real(Math.fround(y / length));
    w.real(Math.fround(z / length));
  }
}

/** PRC3dTess uses scalar offsets into flat coordinate arrays. */
function tessellation(w: PrcBits, parts: Part[], styles: Map<string, number>): void {
  base(w, 305);
  w.uint(parts.length);
  for (const { mesh, groups } of parts) {
    w.uint(172);
    w.bits(0, 1);
    w.uint(mesh.positions.length);
    for (const n of mesh.positions) w.real(n);
    w.bits(0, 3);
    w.uint(mesh.normals?.length ?? mesh.indices.length);
    if (mesh.normals) {
      for (const n of mesh.normals) w.real(n);
    } else faceNormals(w, mesh);
    w.uint(0); // no wires
    w.uint(mesh.indices.length * 2);
    for (const group of groups) {
      for (const triangle of group.triangles) {
        for (let i = 0; i < 3; i++) {
          const vertex = mesh.indices[triangle * 3 + i]!;
          w.uint(3 * (mesh.normals ? vertex : triangle));
          w.uint(3 * vertex);
        }
      }
    }
    w.uint(groups.length);
    let start = 0;
    for (const group of groups) {
      w.uint(174);
      w.uint(1);
      w.uint(styles.get((group.colour ?? DEFAULT_COLOUR).join(","))!);
      w.bits(0, 2);
      w.uint(2); // untextured triangles
      w.uint(start);
      w.uint(1);
      w.uint(group.triangles.length);
      w.bits(0, 2);
      w.uint(1); // visible
      start += 6 * group.triangles.length;
    }
    w.uint(0);
  }
  w.uint(0);
}

/** Builds the offset table, file header and file structure header. */
function pack(streams: Uint8Array[], hash: Uint8Array, length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  const view = new DataView(bytes.buffer);
  const word = (offset: number, value: number) => view.setUint32(offset, value, true);
  const structure = hash.subarray(0, 16);
  for (const offset of [0, 107]) {
    bytes.set([80, 82, 67], offset);
    word(offset + 3, VERSION);
    word(offset + 7, VERSION);
    bytes.set(offset ? structure : hash.subarray(16), offset + 11);
  }
  word(43, 1);
  bytes.set(structure, 47);
  word(67, 6);
  word(71, 107);
  let pos = HEADER;
  for (const [i, stream] of streams.entries()) {
    word(75 + 4 * i, pos);
    bytes.set(stream, pos);
    pos += stream.length;
  }
  word(99, length);
  return bytes;
}

/** Writes a PRC 8137 model with a stable file identifier derived from the geometry and tree. */
export function writePrc(meshes: CadMesh[], mm: number, maxBytes: number, root?: CadProduct): Uint8Array {
  const limit = Math.min(0xffffffff, maxBytes);
  let budget = HEADER;
  for (const mesh of meshes) {
    assertFinite("prc", "position", mesh.positions);
    if (mesh.normals) assertFinite("prc", "normal", mesh.normals);
    budget += 11 * (mesh.positions.length + (mesh.normals?.length ?? mesh.indices.length)) + 10 * mesh.indices.length + 128 * (mesh.faces.length + 1);
    if (budget > limit) throw new RenderError("E_LIMIT", "the PRC geometry exceeds the byte limit", { limit: "unregistered" });
  }
  const nodes = occurrences(meshes, limit, root);
  const parts = meshes.map(mesh => ({ mesh, groups: triangleGroups(mesh) }));
  const styles = new Map<string, number>();
  const colours: number[][] = [];
  for (const part of parts) {
    for (const group of part.groups) {
      const rgb = group.colour ?? DEFAULT_COLOUR;
      const key = rgb.join(",");
      if (!styles.has(key)) styles.set(key, colours.push(rgb));
    }
  }
  const streams: Uint8Array[] = [];
  let length = HEADER;
  function section(write: (w: PrcBits) => void): void {
    const w = new PrcBits(limit - length);
    write(w);
    const stream = deflateSync(w.bytes());
    length += stream.length;
    if (length > limit) throw new RenderError("E_LIMIT", "the PRC output exceeds the byte limit", { limit: "unregistered" });
    streams.push(stream);
  }
  section(w => globals(w, colours));
  section(w => tree(w, parts, nodes, mm, colours.length + 2));
  section(w => tessellation(w, parts, styles));
  for (const code of [306, 307]) section(w => {
    base(w, code);
    w.bits(0, 2);
  });
  const hash = createHash("sha256");
  for (const stream of streams) hash.update(stream);
  const ids = hash.digest();
  section(w => {
    base(w, 301, "model");
    unit(w, mm);
    w.uint(1);
    for (let i = 0; i < 16; i += 4) w.uint(ids.readUInt32LE(i));
    w.uint(nodes.length);
    w.bits(1, 1);
    w.bits(0, 2);
  });
  return pack(streams, ids, length);
}
