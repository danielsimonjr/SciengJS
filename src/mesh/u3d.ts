import { RenderError } from "../errors.ts";
import { assertFinite } from "./finite.ts";
import type { CadMesh } from "./read.ts";

/** ECMA-363 section 9. A pass without a buffer measures the same blocks before allocation. */
class Stream {
  offset = 0;
  readonly data?: DataView;
  constructor(data?: DataView) {
    this.data = data;
  }

  uint(...values: number[]): void {
    for (const value of values) {
      this.data?.setUint32(this.offset, value, true);
      this.offset += 4;
    }
  }

  floats(...values: number[]): void {
    for (const value of values) {
      this.data?.setFloat32(this.offset, value, true);
      this.offset += 4;
    }
  }

  /** The writer generates short ASCII identifiers, a subset of UTF-8. */
  name(value: string): void {
    this.data?.setUint16(this.offset, value.length, true);
    this.offset += 2;
    for (let i = 0; i < value.length; i++) this.data?.setUint8(this.offset + i, value.charCodeAt(i));
    this.offset += value.length;
  }

  align(): void {
    this.offset = Math.ceil(this.offset / 4) * 4;
  }

  /** The block size excludes the header and padding. There is no metadata. */
  block(type: number, contents: () => void): void {
    this.uint(type, 0, 0);
    const start = this.offset;
    contents();
    const size = this.offset - start;
    if (size > 0xffffffff) throw new RenderError("E_LIMIT", "U3D block size exceeds U32", { limit: "unregistered" });
    this.data?.setUint32(start - 8, size, true);
    this.align();
  }

  chain(name: string, kind: number, count: number, contents: () => void): void {
    this.block(0xffffff14, () => {
      this.name(name);
      this.uint(kind, 0);
      this.align();
      this.uint(count);
      contents();
    });
  }

  /** One parent, the default world node. The matrix is column-major. */
  node(type: number, name: string, x = 0, y = 0, z = 0, extras?: () => void): void {
    this.block(type, () => {
      this.name(name);
      this.uint(1);
      this.name("");
      this.floats(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1);
      this.name(name);
      extras?.();
    });
  }
}

/** Model, shader lists and fixed-resolution CLOD resource (sections 9.5 to 9.8). */
function declare(s: Stream, m: CadMesh, name: string): void {
  const groups = Math.max(1, m.faces.length);
  const vertices = m.positions.length / 3;
  const triangles = m.indices.length / 3;
  for (let i = 0; i < groups; i++) {
    const color = m.faces[i]?.color ?? [0.7, 0.7, 0.7];
    assertFinite("u3d", "face colour", color, true);
    const id = name + "_" + i;
    s.block(0xffffff54, () => {
      s.name(id);
      s.uint(0x3f);
      s.floats(...color, ...color, 0.2, 0.2, 0.2, 0, 0, 0, 0.25, 1);
    });
    s.block(0xffffff53, () => {
      s.name(id);
      s.uint(1, 0, 0x617, 0x606, 1, 0, 0);
      s.name(id);
    });
  }
  s.chain(name, 1, 1, () => {
    s.block(0xffffff31, () => {
      s.name(name);
      s.uint(0, 0, triangles, vertices, m.normals ? vertices : triangles, 0, 0, 0, groups);
      for (let i = 0; i < groups; i++) s.uint(0, 0, i);
      s.uint(vertices, vertices, 1000, 1000, 1000);
      s.floats(1, 1, 1, 1, 1, 1, 1, 1);
      s.uint(0); // No bones
    });
  });
  s.chain(name, 0, 2, () => {
    s.node(0xffffff22, name, 0, 0, 0, () => s.uint(3));
    s.block(0xffffff45, () => {
      s.name(name);
      s.uint(1, 1, groups);
      for (let i = 0; i < groups; i++) {
        s.uint(1);
        s.name(name + "_" + i);
      }
    });
  });
}

/** A unit face normal when a source supplies no vertex normals. */
function normal(s: Stream, m: CadMesh, i: number): void {
  const p = m.positions;
  const a = 3 * m.indices[i],
    b = 3 * m.indices[i + 1],
    c = 3 * m.indices[i + 2];
  const u = p[b] - p[a],
    v = p[b + 1] - p[a + 1],
    w = p[b + 2] - p[a + 2];
  const l = p[c] - p[a],
    j = p[c + 1] - p[a + 1],
    k = p[c + 2] - p[a + 2];
  const x = v * k - w * j,
    y = w * l - u * k,
    z = u * j - v * l;
  const length = Math.hypot(x, y, z);
  if (length === 0) s.floats(0, 0, 1);
  else s.floats(x / length, y / length, z / length);
}

/** Profile bit 4 replaces all context-coded U32 fields with U32 (section 9.4.1.2). */
function baseMesh(s: Stream, m: CadMesh, name: string): void {
  s.block(0xffffff3b, () => {
    const normals = m.normals?.length ?? m.indices.length;
    s.name(name);
    s.uint(0, m.indices.length / 3, m.positions.length / 3, normals / 3, 0, 0, 0);
    if (!s.data) {
      s.offset += 4 * (m.positions.length + normals) + 28 * (m.indices.length / 3);
      return;
    }
    for (const value of m.positions) s.floats(value);
    if (m.normals) {
      for (const value of m.normals) s.floats(value);
    } else {
      for (let i = 0; i < m.indices.length; i += 3) normal(s, m, i);
    }
    let group = 0;
    for (let i = 0; i < m.indices.length; i += 3) {
      while (group + 1 < m.faces.length && m.faces[group].last < i / 3) group++;
      s.uint(group);
      for (let j = i; j < i + 3; j++) {
        const vertex = m.indices[j];
        s.uint(vertex, m.normals ? vertex : i / 3);
      }
    }
  });
}

/** Fit the scene to a perspective view with a directional light. */
function camera(s: Stream, center: number[], radius: number): void {
  const z = center[2] + 3 * radius;
  assertFinite("u3d", "view", [z, 5 * radius], true);
  s.block(0xffffff52, () => {
    s.name("View");
    s.uint(1);
    s.name("");
    s.uint(0, 0);
    s.floats(0, 0, 0, 1, 0, 5 * radius);
  });
  s.chain("View", 0, 1, () => {
    s.node(0xffffff24, "View", center[0], center[1], z, () => {
      s.uint(1);
      s.floats(radius, 5 * radius, 45, 1, 1, 0, 0);
      s.uint(0, 0);
    });
  });
  s.block(0xffffff51, () => {
    s.name("Light");
    s.uint(3);
    s.data?.setUint8(s.offset, 1);
    s.offset++;
    s.floats(1, 1, 1, 1, 1, 0, 0, 45, 1);
  });
  s.chain("Light", 0, 1, () => s.node(0xffffff23, "Light"));
}

/** Write a bounded ECMA-363 third edition file with one static model per triangle mesh. */
export function writeU3d(meshes: CadMesh[], maxMemoryMb: number, metersPerUnit = 0.001): Uint8Array {
  if (!meshes.length) throw new RenderError("E_INPUT", "U3D needs a triangle mesh");
  if (!(metersPerUnit > 0) || !Number.isFinite(metersPerUnit)) throw new RenderError("E_INPUT", "invalid U3D unit scale");
  if (!Number.isFinite(maxMemoryMb)) throw new RenderError("E_LIMIT", "invalid U3D memory limit", { limit: "maxMemoryMb" });
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of meshes) {
    const { positions, indices, normals } = mesh;
    assertFinite("u3d", "positions", positions, true);
    if (normals) assertFinite("u3d", "normals", normals, true);
    if (!indices.length || indices.length % 3 || positions.length % 3 || (normals && normals.length !== positions.length)) {
      throw new RenderError("E_INPUT", "invalid U3D triangle or vertex count");
    }
    for (const index of indices) {
      if (index >= positions.length / 3) throw new RenderError("E_INPUT", "invalid U3D position index " + index);
    }
    for (let i = 0; i < positions.length; i++) {
      min[i % 3] = Math.min(min[i % 3], positions[i]);
      max[i % 3] = Math.max(max[i % 3], positions[i]);
    }
  }
  const center = min.map((x, i) => (x + max[i]) / 2);
  const radius = Math.hypot(...max.map((x, i) => x - center[i])) || 1;
  function file(s: Stream): number {
    s.block(0x00443355, () => {
      // Version 0, uncompressed indices and defined units, UTF-8.
      s.uint(0, 12, 0, 0, 0, 106);
      s.data?.setFloat64(s.offset, metersPerUnit, true);
      s.offset += 8;
    });
    camera(s, center, radius);
    meshes.forEach((mesh, i) => declare(s, mesh, "Model" + i));
    if (s.offset > 0xffffffff) throw new RenderError("E_LIMIT", "U3D declaration size exceeds U32", { limit: "unregistered" });
    s.data?.setUint32(20, s.offset, true);
    meshes.forEach((mesh, i) => baseMesh(s, mesh, "Model" + i));
    s.data?.setBigUint64(24, BigInt(s.offset), true);
    return s.offset;
  }
  const size = file(new Stream());
  const limit = Math.floor(maxMemoryMb * 1048576);
  if (size > limit) throw new RenderError("E_LIMIT", "U3D output needs " + size + " bytes, limit " + limit, { limit: "unregistered" });
  const bytes = new Uint8Array(size);
  file(new Stream(new DataView(bytes.buffer)));
  return bytes;
}
