import { RenderError } from "../errors.ts";
import { LAS_COLORS, LAS_LIMIT } from "../option-limits.ts";
import type { LasHeader } from "../structure/types.ts";
import type { CadMesh } from "./read.ts";

export { LAS_COLORS, LAS_LIMIT } from "../option-limits.ts";

/** The minimum byte count of each supported point format. Zero marks a waveform format. */
const SIZES = [20, 28, 26, 34, 0, 0, 30, 36, 38];
/** The offset of the first RGB channel in a record. Zero means no colour. */
const RGB = [0, 0, 20, 28, 0, 0, 0, 30, 30];

/** Precomputed RGB colour table for LAS classification codes 0..255. */
const CLASS_R = new Float32Array(256);
const CLASS_G = new Float32Array(256);
const CLASS_B = new Float32Array(256);
for (let id = 0; id < 256; id++) {
  CLASS_R[id] = ((id * 97 + 37) % 256) / 255;
  CLASS_G[id] = ((id * 157 + 157) % 256) / 255;
  CLASS_B[id] = ((id * 53 + 211) % 256) / 255;
}

/** Rejects an invalid LAS field before the reader uses it. */
function reject(field: string): never {
  throw new RenderError("E_INPUT", "invalid or unsupported LAS " + field);
}

/** Gives a view of the source slice only. */
function view(source: string | Uint8Array): DataView {
  if (typeof source === "string") reject("source, expected bytes");
  return new DataView(source.buffer, source.byteOffset, source.byteLength);
}

/** Checks the boundaries of the variable length records. The user ids and the payloads are opaque. */
function records(data: DataView, start: number, end: number, count: number, extended: boolean): void {
  const size = extended ? 60 : 54;
  if (count > Math.floor((end - start) / size)) reject("record count");
  for (let i = 0; i < count; i++) {
    if (start + size > end) reject("record header");
    const length = extended ? Number(data.getBigUint64(start + 20, true)) : data.getUint16(start + 20, true);
    start += size + length;
    if (start > end) reject("record length");
  }
}

/** Reads three finite coordinates of the header. The bounds have an interval of 16 bytes. */
function triple(data: DataView, start: number, step = 8): number[] {
  const values = [0, 1, 2].map(i => data.getFloat64(start + i * step, true));
  if (!values.every(Number.isFinite)) reject("coordinate");
  return values;
}

/** Reads the LAS header and checks all record spans before point allocation. */
export function lasHeader(source: string | Uint8Array): LasHeader {
  const d = view(source);
  if (d.byteLength < 227 || d.getUint32(0) !== 0x4c415346) reject("signature or size");
  const minor = d.getUint8(25);
  if (d.getUint8(24) !== 1 || minor < 2 || minor > 4) reject("version");
  const header = d.getUint16(94, true);
  const pointOffset = d.getUint32(96, true);
  if (header < [227, 235, 375][minor - 2]! || header > pointOffset || pointOffset > d.byteLength) reject("header size or point offset");
  const pointFormat = d.getUint8(104);
  const pointSize = d.getUint16(105, true);
  if (!SIZES[pointFormat] || pointSize < SIZES[pointFormat]! || (minor < 4 && pointFormat > 3)) reject("point format or size");
  const legacy = d.getUint32(107, true);
  const extended = minor === 4 ? Number(d.getBigUint64(247, true)) : 0;
  const pointCount = pointFormat >= 6 ? extended : legacy || extended;
  if (!pointCount || pointCount > Math.floor((d.byteLength - pointOffset) / pointSize)) reject("point count");
  records(d, header, pointOffset, d.getUint32(100, true), false);
  if (minor === 4 && d.getUint32(243, true)) {
    const start = Number(d.getBigUint64(235, true));
    if (start < pointOffset + pointCount * pointSize || start > d.byteLength) reject("extended record offset");
    records(d, start, d.byteLength, d.getUint32(243, true), true);
  }
  const scale = triple(d, 131);
  const offset = triple(d, 155);
  const min = triple(d, 187, 16);
  const max = triple(d, 179, 16);
  if (scale.some(v => v <= 0) || min.some((v, i) => v > max[i]!)) reject("scale or bounds");
  return { lasVersion: "1." + minor, pointFormat, pointSize, pointCount, pointOffset, scale, offset, min, max };
}

/** Reads only the selected points. The vertex arrays of one point need six floats. */
export function lasPoints(source: string | Uint8Array, options: Record<string, unknown>, memoryMb: number, warnings: string[]): CadMesh {
  const { color = "class", maxPoints = 100000 } = options;
  if (Object.keys(options).some(k => k !== "color" && k !== "maxPoints")) reject("option");
  if (typeof maxPoints !== "number" || !Number.isInteger(maxPoints) || maxPoints < 1 || maxPoints > LAS_LIMIT) reject("maxPoints");
  if (!(LAS_COLORS as readonly unknown[]).includes(color)) reject("color");
  const h = lasHeader(source);
  const rgb = RGB[h.pointFormat]!;
  if (color === "rgb" && !rgb) reject("rgb option for a format without colour");
  const d = view(source);
  const stride = Math.ceil(h.pointCount / maxPoints);
  const count = Math.ceil(h.pointCount / stride);
  if (count * 24 * 4 > memoryMb * 1048576) throw new RenderError("E_LIMIT", "LAS points exceed the memory limit", { limit: "maxMemoryMb" });
  if (stride > 1) warnings.push(`LAS output keeps ${count} of ${h.pointCount} points`);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sx = h.scale[0]!, sy = h.scale[1]!, sz = h.scale[2]!;
  const ox = h.offset[0]!, oy = h.offset[1]!, oz = h.offset[2]!;
  const step = stride * h.pointSize;
  let p = h.pointOffset;
  let k = 0;
  if (color === "rgb") {
    for (let i = 0; i < count; i++) {
      const px = d.getInt32(p, true) * sx + ox;
      const py = d.getInt32(p + 4, true) * sy + oy;
      const pz = d.getInt32(p + 8, true) * sz + oz;
      positions[k] = px;
      positions[k + 1] = py;
      positions[k + 2] = pz;
      if (!Number.isFinite(positions[k]! + positions[k + 1]! + positions[k + 2]!)) reject("point coordinate");
      colors[k] = d.getUint16(p + rgb, true) / 65535;
      colors[k + 1] = d.getUint16(p + rgb + 2, true) / 65535;
      colors[k + 2] = d.getUint16(p + rgb + 4, true) / 65535;
      p += step;
      k += 3;
    }
  } else if (color === "elevation") {
    const minZ = h.min[2]!;
    const spanZ = h.max[2]! - minZ || 1;
    for (let i = 0; i < count; i++) {
      const px = d.getInt32(p, true) * sx + ox;
      const py = d.getInt32(p + 4, true) * sy + oy;
      const pz = d.getInt32(p + 8, true) * sz + oz;
      positions[k] = px;
      positions[k + 1] = py;
      positions[k + 2] = pz;
      if (!Number.isFinite(positions[k]! + positions[k + 1]! + positions[k + 2]!)) reject("point coordinate");
      let t = (pz - minZ) / spanZ;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      if (!Number.isFinite(t)) reject("elevation");
      colors[k] = t;
      colors[k + 2] = 1 - t;
      p += step;
      k += 3;
    }
  } else {
    const classOff = h.pointFormat < 6 ? 15 : 16;
    const classMask = h.pointFormat < 6 ? 31 : 255;
    for (let i = 0; i < count; i++) {
      const px = d.getInt32(p, true) * sx + ox;
      const py = d.getInt32(p + 4, true) * sy + oy;
      const pz = d.getInt32(p + 8, true) * sz + oz;
      positions[k] = px;
      positions[k + 1] = py;
      positions[k + 2] = pz;
      if (!Number.isFinite(positions[k]! + positions[k + 1]! + positions[k + 2]!)) reject("point coordinate");
      const id = d.getUint8(p + classOff) & classMask;
      colors[k] = CLASS_R[id]!;
      colors[k + 1] = CLASS_G[id]!;
      colors[k + 2] = CLASS_B[id]!;
      p += step;
      k += 3;
    }
  }
  return { name: "LAS", positions, colors, points: true, normals: undefined, indices: new Uint32Array(), faces: [] };
}
