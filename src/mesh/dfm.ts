import type { CadMeasures } from "./cad-build.ts";
import type { ThinSection } from "./cad-build.ts";
import { WALL_SECTIONS } from "./cad-build.ts";

/** The options of the report of the design for manufacture. */
export interface DfmOptions {
  /** The overhang angle in degrees from the vertical. */
  overhang: number;
  /** The minimum wall in millimetres. */
  minWall: number;
  /** The minimum gap in millimetres. */
  minGap: number;
}

/** The default options of the report. */
export const DFM_DEFAULTS: DfmOptions = { overhang: 45, minWall: 0.8, minGap: 0.5 };

/** The largest number of thin or narrow sections that the report lists on each axis. */
const LISTED_SECTIONS = 10;
const TEXT_ENCODER = new TextEncoder();

/**
 * The area of the faces that need support when the model is printed upwards along +Z. A face needs support when
 * its normal points down and the face is more than the overhang angle from the vertical. A face with each vertex
 * on the lowest plane stands on the bed and needs no support.
 */
export function supportArea(positions: Float32Array, triangles: Uint32Array, minZ: number, overhang: number): number {
  const limit = -Math.sin((overhang * Math.PI) / 180);
  const bed = minZ + 1e-6 * Math.max(1, Math.abs(minZ));
  const len = triangles.length;
  let total = 0;
  for (let t = 0; t < len; t += 3) {
    const a = triangles[t]! * 3;
    const b = triangles[t + 1]! * 3;
    const c = triangles[t + 2]! * 3;
    const az = positions[a + 2]!;
    const bz = positions[b + 2]!;
    const cz = positions[c + 2]!;
    if (az <= bed && bz <= bed && cz <= bed) continue;
    const ax = positions[a]!;
    const ay = positions[a + 1]!;
    const bx = positions[b]!;
    const by = positions[b + 1]!;
    const cx = positions[c]!;
    const cy = positions[c + 1]!;
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    const nz = ux * vy - uy * vx;
    if (limit <= 0 && nz >= 0) continue;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (length > 0) {
      const nzUnit = nz / length;
      if (nzUnit < limit) {
        const largest = Math.max(
          Math.abs(ax), Math.abs(ay), Math.abs(az),
          Math.abs(bx), Math.abs(by), Math.abs(bz),
          Math.abs(cx), Math.abs(cy), Math.abs(cz),
        );
        const tol = (8 * FLOAT32_ROUNDING * largest * (Math.sqrt(ux * ux + uy * uy + uz * uz) + Math.sqrt(vx * vx + vy * vy + vz * vz))) / length;
        if (nzUnit < limit - tol) total += length * 0.5;
      }
    }
  }
  return total;
}

/** The relative rounding error of a single-precision coordinate: half of one unit in the last place. */
const FLOAT32_ROUNDING = 2 ** -24;

/** A number with at most three decimals, and no negative zero. */
function fixed(value: number): string {
  const rounded = Number(value.toFixed(3));
  return String(rounded === 0 ? 0 : rounded);
}

/** Writes the list of the sections with a found region, under a heading, at most LISTED_SECTIONS on each axis. */
function listSections(lines: string[], heading: string, sections: ThinSection[], word: string): void {
  lines.push("", `## ${heading}`, "");
  for (const axis of ["X", "Y", "Z"] as const) {
    const onAxis = sections.filter((section) => section.axis === axis);
    for (const s of onAxis.slice(0, LISTED_SECTIONS)) lines.push(`- ${axis} = ${fixed(s.at)} mm: ${fixed(s.area)} mm² ${word}`);
    if (onAxis.length > LISTED_SECTIONS) lines.push(`- and ${onAxis.length - LISTED_SECTIONS} more sections on ${axis}`);
  }
}

/** Writes the report of the design for manufacture as GitHub Flavored Markdown. The report gives three checks. */
export function writeDfmReport(measures: CadMeasures, options: DfmOptions): Uint8Array {
  const size = measures.max.map((high, i) => fixed(high - measures.min[i]!)).join(" x ");
  const support = supportArea(measures.positions, measures.triangles, measures.min[2]!, options.overhang);
  const supportText = fixed(support);
  const sections = 3 * WALL_SECTIONS;
  const lines = [
    "# Design for manufacture",
    "",
    "| Measure | Value |",
    "| --- | --- |",
    `| Size (X x Y x Z) | ${size} mm |`,
    `| Volume | ${fixed(measures.volume)} mm³ |`,
    `| Surface area | ${fixed(measures.area)} mm² |`,
    "",
    "| Check | Result | Value | Limit |",
    "| --- | --- | --- | --- |",
    `| Overhang | ${support > 0 ? "fail" : "pass"} | ${supportText} mm² needs support | ${fixed(options.overhang)}° from the vertical |`,
    `| Minimum wall | ${measures.thin.length === 0 ? "pass" : "fail"} | ${measures.thin.length} of ${sections} sections have a thin region | ${fixed(options.minWall)} mm |`,
    `| Minimum gap | ${measures.narrow.length === 0 ? "pass" : "fail"} | ${measures.narrow.length} of ${sections} sections have a narrow gap | ${fixed(options.minGap)} mm |`,
  ];
  if (measures.thin.length > 0) listSections(lines, "Thin walls", measures.thin, "thin");
  if (measures.narrow.length > 0) listSections(lines, "Narrow gaps", measures.narrow, "narrow");
  return TEXT_ENCODER.encode(lines.join("\n") + "\n");
}
