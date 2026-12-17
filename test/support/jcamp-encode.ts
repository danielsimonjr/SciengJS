/**
 * Writes JCAMP-DX test files. The encoder is test support only: the engine reads JCAMP-DX and does not write it.
 * Each form of the same Y values must decode to the same points.
 */

/** The data forms of an XYDATA table that the encoder writes. */
export const ASDF_FORMS = ["affn", "pac", "sqz", "dif", "difdup"] as const;
/** One data form. */
export type AsdfForm = (typeof ASDF_FORMS)[number];

const SQZ_POSITIVE = "@ABCDEFGHI";
const SQZ_NEGATIVE = "abcdefghi";
const DIF_POSITIVE = "%JKLMNOPQR";
const DIF_NEGATIVE = "jklmnopqr";
const DUP = "STUVWXYZs";

function squeeze(value: number, positive: string, negative: string): string {
  const digits = String(Math.abs(value));
  const first = Number(digits[0]);
  return (value < 0 ? negative[first - 1]! : positive[first]!) + digits.slice(1);
}

/** The SQZ form of an integer. */
export function sqz(value: number): string {
  return squeeze(value, SQZ_POSITIVE, SQZ_NEGATIVE);
}

/** The DIF form of an integer difference. */
export function dif(value: number): string {
  return squeeze(value, DIF_POSITIVE, DIF_NEGATIVE);
}

/** The DUP form of a count from 1. */
export function dup(count: number): string {
  const digits = String(count);
  return DUP[Number(digits[0]) - 1]! + digits.slice(1);
}

/**
 * The data lines of an XYDATA table. `ys` holds integers. `perLine` is the count of new points of one line.
 * `xOf` gives the X text of a point. A DIF line starts with the check value of the line before it, and a last line
 * holds the check value only.
 */
export function encodeXyData(ys: readonly number[], form: AsdfForm, perLine: number, xOf: (index: number) => string): string[] {
  const lines: string[] = [];
  if (form === "affn" || form === "pac" || form === "sqz") {
    for (let i = 0; i < ys.length; i += perLine) {
      const part = ys.slice(i, i + perLine);
      if (form === "affn") lines.push(`${xOf(i)} ${part.join(" ")}`);
      else if (form === "pac") lines.push(xOf(i) + part.map((y) => (y < 0 ? String(y) : `+${y}`)).join(""));
      else lines.push(xOf(i) + part.map(sqz).join(""));
    }
    return lines;
  }
  // Whether the line before ends with a DIF form, so that the next line starts with its check value.
  let checked = false;
  for (let i = 0; i < ys.length; i += perLine) {
    // The line starts at the last point of the line before it: that value is the Y check.
    const start: number = checked ? i - 1 : i;
    const end = Math.min(ys.length, i + perLine);
    let text = xOf(start) + sqz(ys[start]!);
    let k = start + 1;
    while (k < end) {
      const step = ys[k]! - ys[k - 1]!;
      let run = 1;
      while (form === "difdup" && k + run < end && ys[k + run]! - ys[k + run - 1]! === step) run += 1;
      text += dif(step) + (run > 1 ? dup(run) : "");
      k += run;
    }
    lines.push(text);
    checked = end - start > 1;
  }
  if (checked) lines.push(xOf(ys.length - 1) + sqz(ys[ys.length - 1]!));
  return lines;
}

/** The fields of a test spectrum. */
export interface TestSpectrum {
  title: string;
  dataType: string;
  xUnits: string;
  yUnits: string;
  firstX: number;
  lastX: number;
  xFactor: number;
  yFactor: number;
  /** The Y values of the file, as integers before the factor. */
  ys: readonly number[];
}

/** A JCAMP-DX file of one XYDATA table in the given form. */
export function jcampFile(spectrum: TestSpectrum, form: AsdfForm, perLine = 8): string {
  const n = spectrum.ys.length;
  const step = n > 1 ? (spectrum.lastX - spectrum.firstX) / (n - 1) : 0;
  const xOf = (index: number): string => String(Number(((spectrum.firstX + index * step) / spectrum.xFactor).toPrecision(10)));
  return [
    `##TITLE=${spectrum.title}`,
    "##JCAMP-DX=4.24",
    `##DATA TYPE=${spectrum.dataType}`,
    `##XUNITS=${spectrum.xUnits}`,
    `##YUNITS=${spectrum.yUnits}`,
    `##FIRSTX=${spectrum.firstX}`,
    `##LASTX=${spectrum.lastX}`,
    `##XFACTOR=${spectrum.xFactor}`,
    `##YFACTOR=${spectrum.yFactor}`,
    `##NPOINTS=${n}`,
    "##XYDATA=(X++(Y..Y))",
    ...encodeXyData(spectrum.ys, form, perLine, xOf),
    "##END=",
    "",
  ].join("\n");
}

/** An infrared test spectrum: a base line with three absorption bands, a flat part, a ramp and noise. */
export function infraredSpectrum(points = 61): TestSpectrum {
  const ys: number[] = [];
  for (let i = 0; i < points; i += 1) {
    const x = 4000 - i * 50;
    const band = (center: number, width: number, depth: number): number => depth * Math.exp(-(((x - center) / width) ** 2));
    const flat = Math.round(30 * Math.sin(i * 1.7));
    if (i >= 20 && i < 28) ys.push(9000);
    else if (i >= 40 && i < 46) ys.push(5000 + (i - 40) * 100);
    else ys.push(Math.round(9500 - band(2950, 120, 6000) - band(1700, 80, 8000) - band(1100, 150, 9700)) + flat);
  }
  return { title: "Test ester, liquid film", dataType: "INFRARED SPECTRUM", xUnits: "1/CM", yUnits: "TRANSMITTANCE", firstX: 4000, lastX: 4000 - (points - 1) * 50, xFactor: 1, yFactor: 0.0001, ys };
}
