import { limitError, RenderError } from "../errors.ts";
import { escapeXml } from "../svg/safe.ts";
import type { BackendSettings } from "../worker/protocol.ts";

/** Supply indexed triangles one mesh at a time, without a second copy of the indices. */
export type ReadMesh = (positions: Float32Array, count: number, next: () => number) => void;

function check(condition: boolean, message = "invalid triangle geometry"): void {
  if (!condition) throw new RenderError("E_INPUT", message);
}

/** Draw the triangles in isometric projection, back to front by centroid. Open surfaces need no solid reconstruction. */
export function triangleView(settings: BackendSettings, visit: (read: ReadMesh) => void, title?: string): string {
  const triangles: { depth: number; points: number[] }[] = [];
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, parts = 0;
  const read: ReadMesh = (positions, count, next) => {
    check(Number.isInteger(count) && count > 0);
    check(positions.every(Number.isFinite), "non-finite mesh coordinate");
    const total = triangles.length + count;
    if (++parts > settings.maxCadNodes) throw limitError("maxCadNodes", "too many mesh parts");
    if (total > settings.maxCadFacets) throw limitError("maxCadFacets", "too many mesh facets");
    if (total > settings.maxDrawingFacets) throw limitError("maxDrawingFacets", "too many drawing facets");
    if (total * 512 + positions.byteLength > settings.maxMemoryMb * 1048576) {
      throw limitError("maxMemoryMb", "triangle view exceeds the memory limit");
    }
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
  visit(read);
  const scale = Math.min(880 / (right - left), 640 / (bottom - top));
  check(scale > 0 && Number.isFinite(scale));
  const cx = (left + right) / 2, cy = (top + bottom) / 2;
  const paths = triangles.sort((a, b) => a.depth - b.depth).map(({ points }) => {
    const p = points.map((v, i) => (i % 2 ? 360 + (v - cy) * scale : 480 + (v - cx) * scale).toFixed(2));
    return '<path d="M' + p.join(" ") + 'Z"/>';
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="720" viewBox="0 0 960 720">' +
    (title ? "<title>" + escapeXml(title) + "</title>" : "") +
    '<rect width="960" height="720" fill="white"/><g fill="#c4e3ed" stroke="#235373" stroke-width="0.8" stroke-linejoin="round">' +
    paths.join("") + "</g></svg>";
}
