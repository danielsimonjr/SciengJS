/** The numeric routines of the FITS image: the percentile, the limits, the four stretches and the grey level. */
import { describe, expect, test } from "bun:test";
import { greyOf, greyPixels, limitsOf, percentileOf, stretchOf } from "../../src/fits/stretch.ts";

const sorted = (...values: number[]) => Float64Array.from(values);

describe("percentileOf", () => {
  test("a rank on a value gives that value", () => {
    expect(percentileOf(sorted(1, 2, 3, 4, 5), 50)).toBe(3);
    expect(percentileOf(sorted(1, 2, 3, 4, 5), 25)).toBe(2);
    expect(percentileOf(sorted(1, 2, 3, 4, 5), 0)).toBe(1);
    expect(percentileOf(sorted(1, 2, 3, 4, 5), 100)).toBe(5);
  });
  test("a rank between two values interpolates linearly", () => {
    // The rank is 0.9 * 4 = 3.6: the value is 4 + 0.6 * (5 - 4).
    expect(percentileOf(sorted(1, 2, 3, 4, 5), 90)).toBeCloseTo(4.6, 12);
    // The rank is 0.995 * 1 = 0.995: the value is 10 + 0.995 * 10.
    expect(percentileOf(sorted(10, 20), 99.5)).toBeCloseTo(19.95, 12);
    expect(percentileOf(sorted(10, 20), 0.5)).toBeCloseTo(10.05, 12);
    // The rank is 0.3 * 2 = 0.6: the value is 0 + 0.6 * 100.
    expect(percentileOf(sorted(0, 100, 1000), 30)).toBeCloseTo(60, 12);
    // The rank is 0.8 * 2 = 1.6: the value is 100 + 0.6 * 900.
    expect(percentileOf(sorted(0, 100, 1000), 80)).toBeCloseTo(640, 12);
  });
  test("one value is each percentile", () => {
    expect(percentileOf(sorted(7), 0)).toBe(7);
    expect(percentileOf(sorted(7), 99.5)).toBe(7);
  });
});

describe("limitsOf", () => {
  const ramp = Float64Array.from({ length: 201 }, (_, i) => 200 - i);
  test("the default limits are the percentiles 0.5 and 99.5 of the values", () => {
    // 201 values from 0 to 200: the ranks are 0.005 * 200 = 1 and 0.995 * 200 = 199.
    expect(limitsOf(ramp, { percentile: 99.5 })).toEqual({ low: 1, high: 199 });
    expect(limitsOf(ramp, { percentile: 100 })).toEqual({ low: 0, high: 200 });
    expect(limitsOf(ramp, { percentile: 75 })).toEqual({ low: 50, high: 150 });
  });
  test("the values keep their order in the input", () => {
    limitsOf(ramp, { percentile: 99.5 });
    expect([ramp[0], ramp[200]]).toEqual([200, 0]);
  });
  test("a value that is not finite is not counted", () => {
    const values = Float64Array.from([Number.NaN, 4, Number.POSITIVE_INFINITY, 0, Number.NEGATIVE_INFINITY, 2, Number.NaN]);
    expect(limitsOf(values, { percentile: 100 })).toEqual({ low: 0, high: 4 });
    expect(limitsOf(values, { percentile: 75 })).toEqual({ low: 1, high: 3 });
  });
  test("min and max replace their side", () => {
    expect(limitsOf(ramp, { percentile: 99.5, min: -5 })).toEqual({ low: -5, high: 199 });
    expect(limitsOf(ramp, { percentile: 99.5, max: 500 })).toEqual({ low: 1, high: 500 });
    expect(limitsOf(ramp, { percentile: 99.5, min: 0, max: 0 })).toEqual({ low: 0, high: 0 });
    expect(limitsOf(Float64Array.from([Number.NaN]), { percentile: 99.5, min: 3, max: 4 })).toEqual({ low: 3, high: 4 });
  });
  test("no finite value gives no limits when a side needs a percentile", () => {
    expect(limitsOf(Float64Array.from([Number.NaN, Number.NaN]), { percentile: 99.5 })).toBeUndefined();
    expect(limitsOf(Float64Array.from([Number.NaN]), { percentile: 99.5, min: 3 })).toBeUndefined();
    expect(limitsOf(Float64Array.from([Number.NaN]), { percentile: 99.5, max: 3 })).toBeUndefined();
    expect(limitsOf(new Float64Array(0), { percentile: 99.5 })).toBeUndefined();
  });
});

describe("stretchOf", () => {
  test("linear gives t and sqrt gives the square root", () => {
    expect(stretchOf(0.3, "linear")).toBe(0.3);
    expect(stretchOf(0.25, "sqrt")).toBe(0.5);
    expect(stretchOf(0.81, "sqrt")).toBeCloseTo(0.9, 12);
  });
  test("log gives log10(1 + 1000 t) / log10(1001)", () => {
    // log10(1001) = 3.000434077. At t = 0.009 the numerator is log10(10) = 1. At 0.099 it is 2, and at 0.999 it is 3.
    expect(stretchOf(0.009, "log")).toBeCloseTo(0.3332851, 6);
    expect(stretchOf(0.099, "log")).toBeCloseTo(0.6665702, 6);
    expect(stretchOf(0.999, "log")).toBeCloseTo(0.9998553, 6);
    // A second method: natural logarithms.
    expect(stretchOf(0.37, "log")).toBeCloseTo(Math.log(371) / Math.log(1001), 12);
  });
  test("asinh gives asinh(10 t) / asinh(10)", () => {
    // asinh(10) = ln(10 + sqrt(101)) = 2.998223. asinh(1) = 0.881374. asinh(5) = ln(5 + sqrt(26)) = 2.312438.
    expect(stretchOf(0.1, "asinh")).toBeCloseTo(0.293965, 5);
    expect(stretchOf(0.5, "asinh")).toBeCloseTo(0.771270, 5);
    // A second method: the logarithm form of asinh.
    expect(stretchOf(0.37, "asinh")).toBeCloseTo(Math.log(3.7 + Math.sqrt(3.7 * 3.7 + 1)) / Math.log(10 + Math.sqrt(101)), 12);
  });
  test("each stretch maps 0 to 0 and 1 to 1", () => {
    for (const kind of ["linear", "log", "sqrt", "asinh"] as const) {
      expect(stretchOf(0, kind)).toBe(0);
      expect(stretchOf(1, kind)).toBeCloseTo(1, 15);
    }
  });
});

describe("greyOf", () => {
  const limits = { low: 0, high: 10 };
  test("the limits map to 0 and 255, and a value outside is clamped", () => {
    expect(greyOf(0, limits, "linear")).toBe(0);
    expect(greyOf(10, limits, "linear")).toBe(255);
    expect(greyOf(-1, limits, "linear")).toBe(0);
    expect(greyOf(11, limits, "linear")).toBe(255);
    expect(greyOf(-1, limits, "log")).toBe(0);
    expect(greyOf(1e300, limits, "sqrt")).toBe(255);
  });
  test("the level is the stretch times 255, rounded to the nearest integer", () => {
    // 0.5 * 255 = 127.5, which rounds to 128. 0.2 * 255 = 51. 0.3 * 255 = 76.5, which rounds to 77.
    expect(greyOf(5, limits, "linear")).toBe(128);
    expect(greyOf(2, limits, "linear")).toBe(51);
    expect(greyOf(3, limits, "linear")).toBe(77);
    // 0.04 * 255 = 10.2, which rounds down to 10.
    expect(greyOf(0.4, limits, "linear")).toBe(10);
    // sqrt(0.25) * 255 = 127.5.
    expect(greyOf(2.5, limits, "sqrt")).toBe(128);
    // 0.3332851 * 255 = 84.99, 0.6665702 * 255 = 169.98.
    expect(greyOf(0.09, limits, "log")).toBe(85);
    expect(greyOf(0.99, limits, "log")).toBe(170);
    // 0.293965 * 255 = 74.96, 0.771270 * 255 = 196.67.
    expect(greyOf(1, limits, "asinh")).toBe(75);
    expect(greyOf(5, limits, "asinh")).toBe(197);
  });
  test("limits with an offset use the range", () => {
    expect(greyOf(150, { low: 100, high: 200 }, "linear")).toBe(128);
    expect(greyOf(100, { low: 100, high: 200 }, "linear")).toBe(0);
    expect(greyOf(-150, { low: -200, high: -100 }, "linear")).toBe(128);
  });
  test("a value that is not a number, and limits with no range, give 0", () => {
    expect(greyOf(Number.NaN, limits, "linear")).toBe(0);
    expect(greyOf(5, { low: 5, high: 5 }, "linear")).toBe(0);
    expect(greyOf(9, { low: 5, high: 5 }, "linear")).toBe(0);
    expect(greyOf(9, { low: 5, high: 4 }, "linear")).toBe(0);
  });
});

describe("greyPixels", () => {
  test("row 1 of the values becomes the last row of the pixels", () => {
    // Three columns and two rows. Row 1 is 0, 5, 10. Row 2 is 10, 2, NaN.
    const values = Float64Array.from([0, 5, 10, 10, 2, Number.NaN]);
    expect([...greyPixels(values, 3, 2, { low: 0, high: 10 }, "linear")]).toEqual([255, 51, 0, 0, 128, 255]);
  });
  test("the stretch of the call maps each pixel", () => {
    // sqrt(0.25) * 255 = 127.5 and sqrt(0.81) * 255 = 229.5.
    expect([...greyPixels(Float64Array.from([2.5, 8.1]), 2, 1, { low: 0, high: 10 }, "sqrt")]).toEqual([128, 230]);
  });
  test("no limits give a black image", () => {
    expect([...greyPixels(Float64Array.from([1, 2, 3, 4]), 2, 2, undefined, "linear")]).toEqual([0, 0, 0, 0]);
  });
  test("one row and one column keep their order", () => {
    expect([...greyPixels(Float64Array.from([0, 10, 5]), 3, 1, { low: 0, high: 10 }, "linear")]).toEqual([0, 255, 128]);
    expect([...greyPixels(Float64Array.from([0, 10, 5]), 1, 3, { low: 0, high: 10 }, "linear")]).toEqual([128, 255, 0]);
  });
  test("matches per-pixel greyOf bit-for-bit across all stretches, boundaries and special values", () => {
    const low = -13.7;
    const high = 942.3;
    const span = high - low;
    const sample: number[] = [
      Number.NaN,
      Number.NEGATIVE_INFINITY,
      Number.POSITIVE_INFINITY,
      low - 10,
      low,
      high,
      high + 10,
      low + span * (1 / 64),
      low + span * (1 / 64 - 1e-16),
      low + span * (1 / 64 + 1e-16),
      high - Number.EPSILON * high,
    ];
    // Include exact and perturbed half-integer rounding boundaries for all 4 stretches.
    for (let k = 0; k < 255; k++) {
      const y = (k + 0.5) / 255;
      const ts = [
        y,
        y * y,
        (Math.pow(10, y * Math.log10(1001)) - 1) / 1000,
        Math.sinh(y * Math.asinh(10)) / 10,
      ];
      for (const t of ts) {
        const v = low + t * span;
        sample.push(v, v * (1 - 1e-15), v * (1 + 1e-15));
      }
    }
    const width = sample.length;
    const values = Float64Array.from(sample);
    const limits = { low, high };
    for (const kind of ["linear", "sqrt", "log", "asinh"] as const) {
      const got = greyPixels(values, width, 1, limits, kind);
      for (let i = 0; i < width; i++) {
        expect(got[i]).toBe(greyOf(values[i]!, limits, kind));
      }
    }
    // Extreme spans where 1 / span overflows or underflows fall back cleanly.
    const huge = Float64Array.from([-1e308, 0, 1e308, Number.NaN]);
    for (const kind of ["linear", "sqrt", "log", "asinh"] as const) {
      const got = greyPixels(huge, 4, 1, { low: -1e308, high: 1e308 }, kind);
      for (let i = 0; i < 4; i++) expect(got[i]).toBe(new Uint8Array([greyOf(huge[i]!, { low: -1e308, high: 1e308 }, kind)])[0]);
    }
  });
});

describe("limitsOf equivalence with full sort", () => {
  const reference = (values: Float64Array, options: { min?: number; max?: number; percentile: number }) => {
    if (options.min !== undefined && options.max !== undefined) return { low: options.min, high: options.max };
    const finite = Float64Array.from([...values].filter((v) => Number.isFinite(v))).sort();
    if (finite.length === 0) return undefined;
    return {
      low: options.min ?? percentileOf(finite, 100 - options.percentile),
      high: options.max ?? percentileOf(finite, options.percentile),
    };
  };

  test("matches full sort across sizes, distributions and percentile options", () => {
    let seed = 0x12345678;
    const nextRand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const cases: Float64Array[] = [
      Float64Array.from([42]),
      Float64Array.from([5, 1]),
      Float64Array.from({ length: 17 }, (_, i) => (i * 7) % 17),
      Float64Array.from({ length: 100 }, () => nextRand() * 1000 - 500),
      Float64Array.from({ length: 5000 }, (_, i) => i), // sorted
      Float64Array.from({ length: 5000 }, (_, i) => 5000 - i), // reverse sorted
      Float64Array.from({ length: 5000 }, () => 9), // all equal
      Float64Array.from({ length: 6000 }, (_, i) => (i % 10 === 0 ? Number.NaN : i < 4500 ? 100 + (i % 7) : nextRand() * 50000)),
      Float64Array.from({ length: 5000 }, () => (nextRand() < 0.98 ? Number.NaN : nextRand() * 100)), // mostly NaN
      Float64Array.from({ length: 5000 }, (_, i) => (i < 50 ? i : i < 4950 ? 500 : 1000 + i)), // sharp steps
    ];
    for (const values of cases) {
      const before = Float64Array.from(values);
      for (const opts of [
        { percentile: 99.5 },
        { percentile: 99.9 },
        { percentile: 90 },
        { percentile: 75 },
        { percentile: 50.5 },
        { percentile: 100 },
        { percentile: 99.5, min: 0 },
        { percentile: 99.5, max: 100 },
      ]) {
        expect(limitsOf(values, opts)).toEqual(reference(values, opts));
      }
      // Input must not be mutated.
      expect(Buffer.from(values.buffer).equals(Buffer.from(before.buffer))).toBe(true);
    }
  });
});
