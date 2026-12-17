import { describe, expect, test } from "bun:test";
import { bulgeArc, cubicRange, ellipseCubics, IDENTITY, insertMatrix, multiply, sweepBetween, type Matrix } from "../../src/dxf/geometry.ts";

const near = (actual: number[], expected: number[]): void => {
  expect(actual.length).toBe(expected.length);
  actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index] as number, 9));
};
const apply = (m: Matrix, x: number, y: number): number[] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

describe("the arc of a bulge", () => {
  test("a bulge of 1 is a half circle on the chord, counter-clockwise", () => {
    const arc = bulgeArc(0, 0, 2, 0, 1);
    near([arc.cx, arc.cy, arc.r, arc.start, arc.sweep], [1, 0, 1, Math.PI, Math.PI]);
  });

  test("a bulge of -1 is the half circle on the other side", () => {
    const arc = bulgeArc(0, 0, 2, 0, -1);
    near([arc.cx, arc.cy, arc.r, arc.start, arc.sweep], [1, 0, 1, Math.PI, -Math.PI]);
  });

  test("a bulge of tan(pi/8) is a quarter circle", () => {
    const arc = bulgeArc(1, 0, 0, 1, Math.tan(Math.PI / 8));
    near([arc.cx, arc.cy, arc.r, arc.start, arc.sweep], [0, 0, 1, 0, Math.PI / 2]);
  });

  test("a negative quarter bulge has its centre on the right of the chord", () => {
    const arc = bulgeArc(1, 0, 0, 1, -Math.tan(Math.PI / 8));
    near([arc.cx, arc.cy, arc.r, arc.start, arc.sweep], [1, 1, 1, -Math.PI / 2, -Math.PI / 2]);
  });

  test("a bulge above 1 is more than a half circle", () => {
    // Three quarters of the unit circle, from (0, -1) counter-clockwise to (-1, 0).
    const arc = bulgeArc(0, -1, -1, 0, Math.tan((3 * Math.PI) / 8));
    near([arc.cx, arc.cy, arc.r, arc.start, arc.sweep], [0, 0, 1, -Math.PI / 2, (3 * Math.PI) / 2]);
  });

  test("a chord that is not on an axis, with a centre that is not the origin", () => {
    // A quarter of the circle of radius 2 about (3, 4): from (5, 4) to (3, 6).
    const arc = bulgeArc(5, 4, 3, 6, Math.tan(Math.PI / 8));
    near([arc.cx, arc.cy, arc.r, arc.start, arc.sweep], [3, 4, 2, 0, Math.PI / 2]);
  });
});

describe("the sweep between two angles", () => {
  test("the sweep is counter-clockwise and above 0", () => {
    expect(sweepBetween(0, 90, 360)).toBe(90);
    expect(sweepBetween(90, 0, 360)).toBe(270);
    expect(sweepBetween(350, 10, 360)).toBe(20);
    expect(sweepBetween(-90, 90, 360)).toBe(180);
    expect(sweepBetween(10, 730, 360)).toBe(0 + 360);
  });

  test("the same start and end give a full turn", () => {
    expect(sweepBetween(45, 45, 360)).toBe(360);
    expect(sweepBetween(0, 360, 360)).toBe(360);
    expect(sweepBetween(0, 2 * Math.PI, 2 * Math.PI)).toBe(2 * Math.PI);
  });
});

describe("the cubic curves of an arc of an ellipse", () => {
  const K = (4 / 3) * Math.tan(Math.PI / 8);

  test("a quarter of the unit circle is one curve with the known control points", () => {
    const curves = ellipseCubics(0, 0, 1, 0, 0, 1, 0, Math.PI / 2);
    expect(curves.length).toBe(1);
    near(curves[0] as number[], [1, K, K, 1, 0, 1]);
  });

  test("a clockwise quarter goes the other way", () => {
    const curves = ellipseCubics(0, 0, 1, 0, 0, 1, 0, -Math.PI / 2);
    expect(curves.length).toBe(1);
    near(curves[0] as number[], [1, -K, K, -1, 0, -1]);
  });

  test("a full circle is four curves, and a half circle is two", () => {
    const full = ellipseCubics(2, 3, 5, 0, 0, 5, 0, 2 * Math.PI);
    expect(full.length).toBe(4);
    near((full[0] as number[]).slice(4), [2, 8]);
    near((full[1] as number[]).slice(4), [-3, 3]);
    near((full[2] as number[]).slice(4), [2, -2]);
    near((full[3] as number[]).slice(4), [7, 3]);
    expect(ellipseCubics(0, 0, 1, 0, 0, 1, 0, Math.PI).length).toBe(2);
    expect(ellipseCubics(0, 0, 1, 0, 0, 1, 0, Math.PI + 0.01).length).toBe(3);
    expect(ellipseCubics(0, 0, 1, 0, 0, 1, 0, 0.001).length).toBe(1);
  });

  test("the axes of an ellipse can turn and can have two lengths", () => {
    // The major axis (0, 2) and the minor axis (-1, 0), about (10, 20): a quarter from the end of the major axis.
    const curves = ellipseCubics(10, 20, 0, 2, -1, 0, 0, Math.PI / 2);
    near(curves[0] as number[], [10 - K, 22, 9, 20 + 2 * K, 9, 20]);
  });

  test("the start parameter moves the arc", () => {
    const curves = ellipseCubics(0, 0, 2, 0, 0, 1, Math.PI / 2, Math.PI / 2);
    near(curves[0] as number[], [-2 * K, 1, -2, K, -2, 0]);
  });

  test("an arc with no value of 0: each axis, the centre and the start parameter count", () => {
    // The centre (1, 2), the axes u = (4, 1) and v = (-1, 3), from t = pi/6 across pi/3 to t = pi/2.
    // P(t) = c + u cos(t) + v sin(t), and its derivative is -u sin(t) + v cos(t). With S = cos(pi/6):
    // P(pi/6) = (0.5 + 4 S, 3.5 + S) and the derivative there is (-2 - S, -0.5 + 3 S).
    // P(pi/2) = (0, 5) and the derivative there is (-4, -1). The factor is k = 4/3 tan(pi/12).
    const S = Math.sqrt(3) / 2;
    const k = (4 / 3) * Math.tan(Math.PI / 12);
    const curves = ellipseCubics(1, 2, 4, 1, -1, 3, Math.PI / 6, Math.PI / 3);
    expect(curves.length).toBe(1);
    near(curves[0] as number[], [0.5 + 4 * S + k * (-2 - S), 3.5 + S + k * (-0.5 + 3 * S), 0 + 4 * k, 5 + k, 0, 5]);
    // The same arc to t = pi/3 only: P(pi/3) = (3 - S, 2.5 + 3 S), and the derivative there is (-4 S - 0.5, -S + 1.5).
    const j = (4 / 3) * Math.tan(Math.PI / 24);
    const short = ellipseCubics(1, 2, 4, 1, -1, 3, Math.PI / 6, Math.PI / 6);
    near(short[0] as number[], [0.5 + 4 * S + j * (-2 - S), 3.5 + S + j * (-0.5 + 3 * S), 3 - S - j * (-4 * S - 0.5), 2.5 + 3 * S - j * (-S + 1.5), 3 - S, 2.5 + 3 * S]);
    // The same arc in numbers.
    near((curves[0] as number[]).map((value) => Math.round(value * 1e4) / 1e4), [2.9402, 5.1156, 1.4291, 5.3573, 0, 5]);
  });

  test("a sweep that is a quarter turn within the tolerance is one curve", () => {
    expect(ellipseCubics(0, 0, 1, 0, 0, 1, 0, (Math.PI / 2) * (1 + 5e-10)).length).toBe(1);
    expect(ellipseCubics(0, 0, 1, 0, 0, 1, 0, (Math.PI / 2) * (1 + 5e-9)).length).toBe(2);
  });

  test("the middle of a quarter curve is on the circle", () => {
    const [x1, y1, x2, y2, x3, y3] = ellipseCubics(0, 0, 1, 0, 0, 1, 0, Math.PI / 2)[0] as [number, number, number, number, number, number];
    const x = (1 + 3 * x1 + 3 * x2 + x3) / 8;
    const y = (0 + 3 * y1 + 3 * y2 + y3) / 8;
    expect(Math.hypot(x, y)).toBeCloseTo(1, 3);
  });
});

describe("the range of a cubic curve", () => {
  test("a curve with no turning point has the range of its ends", () => {
    expect(cubicRange(0, 1, 2, 3)).toEqual([0, 3]);
    expect(cubicRange(3, 2, 1, 0)).toEqual([0, 3]);
  });

  test("a turning point inside the curve widens the range", () => {
    // The curve 3 t (1 - t) has its top value 0.75 at t = 0.5.
    near(cubicRange(0, 1, 1, 0), [0, 0.75]);
    near(cubicRange(0, -1, -1, 0), [-0.75, 0]);
  });

  test("a derivative of degree 1 has one turning point", () => {
    // The control values 0, 2, 2, 0 give a = 0, b = -4 and c = 2, so t = 0.5 and the value is 1.5.
    near(cubicRange(0, 2, 2, 0), [0, 1.5]);
  });

  test("a derivative of degree 2 with one root inside", () => {
    // The control values 0, 3, 0, 0 give a = 9, b = -12 and c = 3, so t = 1/3 and t = 1. The value at 1/3 is 4/3.
    near(cubicRange(0, 3, 0, 0), [0, 4 / 3]);
    near(cubicRange(0, 0, 3, 0), [0, 4 / 3]);
    near(cubicRange(1, -2, 1, 1), [-1 / 3, 1]);
  });

  test("a derivative of degree 1 with the factor 1", () => {
    // The control values 0, -0.25, 0, 0.75 give a = 0, b = 1 and c = -0.25, so t = 0.25 and the value is -0.09375.
    near(cubicRange(0, -0.25, 0, 0.75), [-0.09375, 0.75]);
  });

  test("a turning point after the end of the curve does not count", () => {
    // The control values 0, 3, 5, 6 give a = 0, b = -2 and c = 3, so t = 1.5. The value there is 6.75.
    expect(cubicRange(0, 3, 5, 6)).toEqual([0, 6]);
  });

  test("a constant curve has one value", () => {
    expect(cubicRange(4, 4, 4, 4)).toEqual([4, 4]);
  });

  test("two turning points widen the two ends, as a fine sampling of the curve shows", () => {
    const control = [0, 4, -3, 1] as const;
    let low = Infinity;
    let high = -Infinity;
    for (let step = 0; step <= 100000; step += 1) {
      const t = step / 100000;
      const u = 1 - t;
      const value = u * u * u * control[0] + 3 * u * u * t * control[1] + 3 * u * t * t * control[2] + t * t * t * control[3];
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    const range = cubicRange(...control);
    expect(range[0]).toBeCloseTo(low, 6);
    expect(range[1]).toBeCloseTo(high, 6);
    expect(high).toBeGreaterThan(1.2);
    expect(low).toBeLessThan(-0.2);
  });

  test("a turning point outside the curve does not count", () => {
    // The control values 0, 1, 3, 6: a = 0, b = 2, c = 1, so t = -0.5.
    expect(cubicRange(0, 1, 3, 6)).toEqual([0, 6]);
  });
});

describe("the matrix of an insert", () => {
  test("the product applies the inner matrix first", () => {
    const scale: Matrix = [2, 0, 0, 3, 0, 0];
    const move: Matrix = [1, 0, 0, 1, 10, 20];
    near(apply(multiply(move, scale), 1, 1), [12, 23]);
    near(apply(multiply(scale, move), 1, 1), [22, 63]);
    const turn: Matrix = [0, 1, -1, 0, 5, 7];
    expect(multiply(turn, IDENTITY)).toEqual([0, 1, -1, 0, 5, 7]);
    expect(multiply(IDENTITY, turn)).toEqual([0, 1, -1, 0, 5, 7]);
    near([...multiply(turn, [1, 2, 3, 4, 5, 6])], [-2, 1, -4, 3, -1, 12]);
  });

  test("an insert moves a point to the insert point", () => {
    near(apply(insertMatrix(10, 20, 1, 1, 0, 0, 0, 0, 0), 1, 2), [11, 22]);
  });

  test("the base point of the block goes to the insert point", () => {
    near(apply(insertMatrix(10, 20, 2, 3, 30, 4, 5, 0, 0), 4, 5), [10, 20]);
  });

  test("the scale comes before the rotation", () => {
    // The point (1, 0) with the scale (2, 3) is (2, 0). A turn of 90 degrees gives (0, 2).
    near(apply(insertMatrix(0, 0, 2, 3, 90, 0, 0, 0, 0), 1, 0), [0, 2]);
    near(apply(insertMatrix(0, 0, 2, 3, 90, 0, 0, 0, 0), 0, 1), [-3, 0]);
    near(apply(insertMatrix(1, 1, 2, 3, 90, 1, 1, 0, 0), 2, 3), [-5, 3]);
  });

  test("the cell of the grid turns with the rotation and does not take the scale", () => {
    near(apply(insertMatrix(0, 0, 2, 2, 0, 0, 0, 10, 20), 1, 1), [12, 22]);
    near(apply(insertMatrix(0, 0, 2, 2, 90, 0, 0, 10, 20), 1, 1), [-22, 12]);
    near(apply(insertMatrix(5, 6, 1, 1, 90, 0, 0, 10, 0), 0, 0), [5, 16]);
  });
});
