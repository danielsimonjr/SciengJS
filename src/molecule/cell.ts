/** The cell matrix of a crystal, of the design section "CIF source": the cell vectors and the conversion of a fractional position. */

/** The three cell vectors in angstrom: the axes a, b and c. */
export type CellVectors = [[number, number, number], [number, number, number], [number, number, number]];

/** The cosine of an angle in degrees. The cosine of exactly 90 degrees is exactly 0. */
function cosine(degrees: number): number {
  return degrees === 90 ? 0 : Math.cos((degrees * Math.PI) / 180);
}

/** The sine of an angle in degrees. The sine of exactly 90 degrees is exactly 1. */
function sine(degrees: number): number {
  return degrees === 90 ? 1 : Math.sin((degrees * Math.PI) / 180);
}

/**
 * The vectors of a cell with the lengths a, b and c and the angles alpha, beta and gamma in degrees. The axis a is along
 * x, and the axis b is in the xy plane. Three angles that make no cell, with a volume of 0 or less, give undefined.
 */
export function cellVectors(a: number, b: number, c: number, alpha: number, beta: number, gamma: number): CellVectors | undefined {
  const cosAlpha = cosine(alpha);
  const cosBeta = cosine(beta);
  const cosGamma = cosine(gamma);
  const sinGamma = sine(gamma);
  // The square of the volume of the cell with edges of the length 1.
  const square = 1 - cosAlpha * cosAlpha - cosBeta * cosBeta - cosGamma * cosGamma + 2 * cosAlpha * cosBeta * cosGamma;
  if (!(square > 1e-12) || !(sinGamma > 0)) return undefined;
  return [
    [a, 0, 0],
    [b * cosGamma, b * sinGamma, 0],
    [c * cosBeta, (c * (cosAlpha - cosBeta * cosGamma)) / sinGamma, (c * Math.sqrt(square)) / sinGamma],
  ];
}

/** The Cartesian position of the fractional position (u, v, w) in a cell: u times the axis a, v times b and w times c. */
export function fractionalToCartesian(vectors: CellVectors, u: number, v: number, w: number): [number, number, number] {
  return [
    u * vectors[0][0] + v * vectors[1][0] + w * vectors[2][0],
    u * vectors[0][1] + v * vectors[1][1] + w * vectors[2][1],
    u * vectors[0][2] + v * vectors[1][2] + w * vectors[2][2],
  ];
}
