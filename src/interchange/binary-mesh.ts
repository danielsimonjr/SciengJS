import { limitError } from "../errors.ts";
import { EXPONENTS } from "../mesh/prc-bits.ts";
import type { BackendSettings } from "../worker/protocol.ts";
import { check, checkSize, inflate } from "./binary-check.ts";

type ReadMesh = (positions: Float32Array, count: number, next: () => number) => void;

/** The fixed-resolution CLOD base mesh blocks follow the declaration section. */
function u3d(view: DataView, read: ReadMesh): void {
  const word = (at: number) => view.getUint32(at, true);
  check(view.byteLength >= 44 && word(0) === 0x00443355 && word(4) === 32 && word(12) === 0 && word(16) === 12);
  check(view.getBigUint64(24, true) === BigInt(view.byteLength) && word(32) === 106);
  let at = word(20);
  check(at >= 44 && at % 4 === 0);
  while (at < view.byteLength) {
    check(at + 14 <= view.byteLength && word(at) === 0xffffff3b && word(at + 8) === 0);
    const end = at + 12 + word(at + 4);
    at += 14 + view.getUint16(at + 12, true);
    check(at + 28 <= end && end <= view.byteLength && word(at) === 0 && word(at + 16) === 0 && word(at + 20) === 0 && word(at + 24) === 0);
    const count = word(at + 4), vertices = word(at + 8), normals = word(at + 12);
    at += 28;
    check(at + 12 * (vertices + normals) + 28 * count === end);
    const positions = new Float32Array(vertices * 3);
    for (let i = 0; i < positions.length; i++) positions[i] = view.getFloat32(at + 4 * i, true);
    at += 12 * (vertices + normals);
    let corner = 0;
    read(positions, count, () => {
      if (corner++ % 3 === 0) at += 4; // group
      check(word(at + 4) < normals);
      at += 8;
      return word(at - 8);
    });
    at = Math.ceil(end / 4) * 4;
  }
  check(at === view.byteLength);
}

const powers = new Map(EXPONENTS.map((code, index) => [code, 2 ** (index - 149)]));

/** PRC 8137 writes continuation flags before integer bytes and a prefix code before literal mantissas. */
function fields(data: Uint8Array) {
  let pos = 0;
  function bits(width: number): number {
    check(pos + width <= data.length * 8);
    let n = 0;
    for (let i = 0; i < width; i++, pos++) n = n * 2 + ((data[pos >> 3] >> (7 - pos % 8)) & 1);
    return n;
  }
  function uint(): number {
    let n = 0;
    for (let shift = 0; bits(1); shift += 8) {
      check(shift < 32);
      n += bits(8) * 2 ** shift;
    }
    return n;
  }
  function real(): number {
    let code = 1;
    while (!powers.has(code)) {
      check(code < 2 ** 22);
      code = code * 2 + bits(1);
      if (code === 5) return 0;
    }
    const multiplier = powers.get(code)! * (bits(1) ? -1 : 1);
    if (!bits(1)) return multiplier;
    let mantissa = bits(4);
    for (let i = 0; i < 6; i++) {
      check(bits(1));
      mantissa = 256 * mantissa + bits(8);
    }
    return multiplier * (1 + mantissa / 2 ** 52);
  }
  return { bits, uint, real, remaining: () => data.length * 8 - pos };
}

/** Read only the tessellation section. Ignore names, product structure and appearance. */
function prc(view: DataView, budget: number, read: ReadMesh): void {
  const word = (at: number) => view.getUint32(at, true);
  check(view.byteLength >= 154 && (word(0) & 0xffffff) === 0x435250 && word(3) === 8137 && word(7) === 8137);
  check(word(43) === 1 && word(67) === 6 && word(71) === 107 && word(75) === 154 && word(99) === view.byteLength);
  for (let i = 75; i < 99; i += 4) check(word(i) < word(i + 4));
  const bytes = new Uint8Array(view.buffer, view.byteOffset + word(83), word(87) - word(83));
  const data = inflate(bytes, budget);
  const { bits, uint, real, remaining } = fields(data);
  check(uint() === 305 && uint() === 0 && bits(1) === 1);
  const parts = uint();
  for (let part = 0; part < parts; part++) {
    check(uint() === 172 && bits(1) === 0);
    const length = uint();
    check(length % 3 === 0 && length <= remaining() / 2);
    checkSize(4 * length + data.length, Math.min(budget, 64 * 1024 * 1024));
    const positions = new Float32Array(length);
    for (let i = 0; i < length; i++) positions[i] = real();
    check(bits(3) === 0);
    const normals = uint();
    check(normals % 3 === 0 && normals <= remaining() / 2);
    for (let i = 0; i < normals; i++) real();
    check(uint() === 0);
    const count = uint() / 6;
    read(positions, count, () => {
      const normal = uint();
      check(normal % 3 === 0 && normal < normals);
      return uint() / 3;
    });
    const groups = uint();
    let start = 0;
    for (let i = 0; i < groups; i++) {
      check(uint() === 174 && uint() === 1 && uint() > 0 && bits(2) === 0 && uint() === 2);
      check(uint() === start && uint() === 1);
      start += uint() * 6;
      check(bits(2) === 0 && uint() === 1);
    }
    check(start === count * 6 && uint() === 0);
  }
  check(uint() === 0 && remaining() < 8 && bits(remaining()) === 0);
}

/** Draw the triangles in isometric projection, back to front by centroid. Open surfaces need no solid reconstruction. */
export function meshPreview(type: "prc" | "u3d", bytes: Uint8Array, settings: BackendSettings, budget: number): string {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const triangles: { depth: number; points: number[] }[] = [];
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, parts = 0;
  const read: ReadMesh = (positions, count, next) => {
    check(Number.isInteger(count) && count > 0);
    check(positions.every(Number.isFinite), "non-finite mesh coordinate");
    const total = triangles.length + count;
    if (++parts > settings.maxCadNodes) throw limitError("maxCadNodes", "too many mesh parts");
    if (total > settings.maxCadFacets) throw limitError("maxCadFacets", "too many mesh facets");
    if (total > settings.maxDrawingFacets) throw limitError("maxDrawingFacets", "too many drawing facets");
    checkSize(total * 512 + positions.byteLength, budget);
    for (let i = 0; i < count; i++) {
      const points: number[] = [];
      let depth = 0;
      for (let j = 0; j < 3; j++) {
        const index = next();
        check(Number.isInteger(index) && index < positions.length / 3, "invalid mesh index");
        const [x, y, z] = positions.subarray(3 * index, 3 * index + 3);
        const u = (x + y) * Math.sqrt(3), v = x - y - 2 * z;
        depth += x - y + z;
        points.push(u, v);
        left = Math.min(left, u);
        right = Math.max(right, u);
        top = Math.min(top, v);
        bottom = Math.max(bottom, v);
      }
      triangles.push({ depth, points });
    }
  };
  if (type === "u3d") u3d(view, read);
  else prc(view, budget, read);
  const scale = Math.min(880 / (right - left), 640 / (bottom - top));
  check(scale > 0 && Number.isFinite(scale));
  const cx = (left + right) / 2, cy = (top + bottom) / 2;
  const paths = triangles.sort((a, b) => a.depth - b.depth).map(({ points }) => {
    const p = points.map((v, i) => (i % 2 ? 360 + (v - cy) * scale : 480 + (v - cx) * scale).toFixed(2));
    return '<path d="M' + p.join(" ") + 'Z"/>';
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="720" viewBox="0 0 960 720">' +
    '<rect width="960" height="720" fill="white"/><g fill="#c4e3ed" stroke="#235373" stroke-width="0.8" stroke-linejoin="round">' +
    paths.join("") + "</g></svg>";
}
