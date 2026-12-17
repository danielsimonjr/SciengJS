// The cell matrix of the design section "CIF source": the cell vectors and the conversion of a fractional position.
import { describe, expect, test } from "bun:test";
import { cellVectors, fractionalToCartesian } from "../../src/molecule/cell.ts";

type V = [number, number, number];
const length = (v: V): number => Math.hypot(...v);
const angle = (a: V, b: V): number => (Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (length(a) * length(b))) * 180) / Math.PI;
const close = (received: readonly number[], expected: readonly number[], digits = 5): void => {
  expect(received).toHaveLength(expected.length);
  for (let i = 0; i < expected.length; i++) expect(received[i]!).toBeCloseTo(expected[i]!, digits);
};

describe("the cell vectors", () => {
  test("a cubic cell: three axes of one length along x, y and z, with exact zeros", () => {
    expect(cellVectors(5.64, 5.64, 5.64, 90, 90, 90)).toEqual([[5.64, 0, 0], [0, 5.64, 0], [0, 0, 5.64]]);
  });

  test("an orthorhombic cell: three axes of three lengths", () => {
    expect(cellVectors(3, 4, 5, 90, 90, 90)).toEqual([[3, 0, 0], [0, 4, 0], [0, 0, 5]]);
  });

  test("a monoclinic cell with beta 120: the axis c leans against the axis a", () => {
    // c = 7: x = 7 cos(120) = -3.5, y = 0, z = 7 sin(120) = 6.0621778.
    const cell = cellVectors(5, 6, 7, 90, 120, 90)!;
    expect(cell[0]).toEqual([5, 0, 0]);
    expect(cell[1]).toEqual([0, 6, 0]);
    close(cell[2], [-3.5, 0, 6.0621778], 6);
    expect(cell[2][1]).toBe(0);
  });

  test("a hexagonal cell with gamma 120: the axis b is in the xy plane", () => {
    // b = 3: x = 3 cos(120) = -1.5, y = 3 sin(120) = 2.5980762.
    const cell = cellVectors(3, 3, 5, 90, 90, 120)!;
    expect(cell[0]).toEqual([3, 0, 0]);
    close(cell[1], [-1.5, 2.5980762, 0], 6);
    expect(cell[1][2]).toBe(0);
    close(cell[2], [0, 0, 5], 12);
    expect([cell[2][0], cell[2][1]]).toEqual([0, 0]);
  });

  test("a triclinic cell: the values that the project computed by hand", () => {
    // a = 4, b = 5, c = 6, alpha = 80, beta = 85, gamma = 75.
    // cos(alpha) = 0.173648, cos(beta) = 0.087156, cos(gamma) = 0.258819, sin(gamma) = 0.965926.
    // b: x = 5 * 0.258819 = 1.294095, y = 5 * 0.965926 = 4.829629.
    // c: x = 6 * 0.087156 = 0.522934, y = 6 * (0.173648 - 0.087156 * 0.258819) / 0.965926 = 0.938521.
    // c: z = 6 * sqrt(1 - 0.030154 - 0.007596 - 0.066987 + 2 * 0.173648 * 0.087156 * 0.258819) / 0.965926 = 5.903024.
    const cell = cellVectors(4, 5, 6, 80, 85, 75)!;
    expect(cell[0]).toEqual([4, 0, 0]);
    close(cell[1], [1.294095, 4.829629, 0], 5);
    close(cell[2], [0.522934, 0.938521, 5.903024], 4);
    // The vectors have the lengths and the angles of the cell.
    close([length(cell[0]), length(cell[1]), length(cell[2])], [4, 5, 6], 10);
    close([angle(cell[1], cell[2]), angle(cell[0], cell[2]), angle(cell[0], cell[1])], [80, 85, 75], 10);
  });

  test("each cell has vectors of its lengths and its angles, and a right-handed set", () => {
    for (const [a, b, c, alpha, beta, gamma] of [[3, 4, 5, 60, 70, 80], [10, 2, 7, 100, 95, 110], [5, 5, 5, 60, 60, 60], [2, 9, 4, 91, 133, 47], [1, 1, 1, 30, 40, 50]] as number[][]) {
      const cell = cellVectors(a!, b!, c!, alpha!, beta!, gamma!)!;
      close([length(cell[0]), length(cell[1]), length(cell[2])], [a!, b!, c!], 10);
      close([angle(cell[1], cell[2]), angle(cell[0], cell[2]), angle(cell[0], cell[1])], [alpha!, beta!, gamma!], 9);
      expect(cell[0][1]).toBe(0);
      expect(cell[0][2]).toBe(0);
      expect(cell[1][2]).toBe(0);
      expect(cell[1][1]).toBeGreaterThan(0);
      expect(cell[2][2]).toBeGreaterThan(0);
    }
  });

  test("three angles that make no cell give undefined", () => {
    // Three angles of 120 degrees put the three axes in one plane: the volume is 0.
    expect(cellVectors(4, 5, 6, 120, 120, 120)).toBeUndefined();
    // An angle larger than the sum of the two other angles makes no cell.
    expect(cellVectors(4, 5, 6, 150, 60, 60)).toBeUndefined();
    expect(cellVectors(4, 5, 6, 30, 30, 90)).toBeUndefined();
    expect(cellVectors(4, 5, 6, 119.8, 120, 120)).toBeDefined();
    // An angle gamma outside the range from 0 to 180 degrees has a sine that is not above 0.
    expect(cellVectors(4, 5, 6, 90, 90, 200)).toBeUndefined();
    expect(cellVectors(4, 5, 6, 90, 90, -60)).toBeUndefined();
  });
});

describe("the conversion of a fractional position", () => {
  test("a cubic cell: each value times the edge", () => {
    close(fractionalToCartesian(cellVectors(5.64, 5.64, 5.64, 90, 90, 90)!, 0.5, 0.5, 0.5), [2.82, 2.82, 2.82], 12);
    expect(fractionalToCartesian(cellVectors(5.64, 5.64, 5.64, 90, 90, 90)!, 0, 0, 0)).toEqual([0, 0, 0]);
    expect(fractionalToCartesian(cellVectors(2, 2, 2, 90, 90, 90)!, 1, -0.25, 1.5)).toEqual([2, -0.5, 3]);
  });

  test("an orthorhombic cell: each value times its own edge", () => {
    expect(fractionalToCartesian(cellVectors(3, 4, 5, 90, 90, 90)!, 0.25, 0.5, 0.75)).toEqual([0.75, 2, 3.75]);
  });

  test("a monoclinic cell with beta 120", () => {
    // x = 5 * 0.5 - 3.5 * 0.5 = 0.75, y = 6 * 0.5 = 3, z = 6.0621778 * 0.5 = 3.0310889.
    close(fractionalToCartesian(cellVectors(5, 6, 7, 90, 120, 90)!, 0.5, 0.5, 0.5), [0.75, 3, 3.0310889], 6);
    // x = 5 * 0.1 - 3.5 * 0.3 = -0.55, y = 6 * 0.2 = 1.2, z = 6.0621778 * 0.3 = 1.8186533.
    close(fractionalToCartesian(cellVectors(5, 6, 7, 90, 120, 90)!, 0.1, 0.2, 0.3), [-0.55, 1.2, 1.8186533], 6);
  });

  test("a hexagonal cell with gamma 120", () => {
    // x = 3 / 3 - 1.5 * 2 / 3 = 0, y = 2.5980762 * 2 / 3 = 1.7320508, z = 2.5.
    close(fractionalToCartesian(cellVectors(3, 3, 5, 90, 90, 120)!, 1 / 3, 2 / 3, 0.5), [0, 1.7320508, 2.5], 6);
  });

  test("the conversion adds each value times its vector, for each three vectors", () => {
    expect(fractionalToCartesian([[1, 2, 3], [4, 5, 6], [7, 8, 10]], 1, 10, 100)).toEqual([741, 852, 1063]);
  });

  test("a triclinic cell: each axis adds its part", () => {
    // x = 4 * 0.1 + 1.294095 * 0.2 + 0.522934 * 0.3 = 0.815699.
    // y = 4.829629 * 0.2 + 0.938521 * 0.3 = 1.247482. z = 5.903024 * 0.3 = 1.770907.
    close(fractionalToCartesian(cellVectors(4, 5, 6, 80, 85, 75)!, 0.1, 0.2, 0.3), [0.815699, 1.247482, 1.770907], 4);
    const cell = cellVectors(4, 5, 6, 80, 85, 75)!;
    expect(fractionalToCartesian(cell, 1, 0, 0)).toEqual(cell[0]);
    expect(fractionalToCartesian(cell, 0, 1, 0)).toEqual(cell[1]);
    expect(fractionalToCartesian(cell, 0, 0, 1)).toEqual(cell[2]);
  });
});
