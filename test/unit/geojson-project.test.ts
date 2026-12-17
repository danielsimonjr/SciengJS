import { describe, expect, test } from "bun:test";
import {
  degreeLabel,
  EARTH_RADIUS_KM,
  fitMap,
  graticuleLines,
  graticuleStep,
  KM_PER_UNIT,
  lineMiddle,
  mapBounds,
  MERCATOR_MAX_LAT,
  mercatorY,
  projectX,
  projectY,
  ringCentroid,
  roundLength,
  scaleBar,
} from "../../src/geojson/project.ts";

const RAD = Math.PI / 180;
const BOX = { left: 20, top: 20, width: 760, height: 560 };

/** The great-circle distance of two positions in km, by the haversine formula. It is the second method of the scale bar test. */
function haversineKm(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const a = Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

describe("the projections", () => {
  test("equirectangular: x is the longitude times the cosine of the middle latitude, and y is the latitude", () => {
    expect(projectX("equirectangular", 10, 0)).toBe(10);
    expect(projectX("equirectangular", 10, 60)).toBeCloseTo(5, 12);
    expect(projectX("equirectangular", -120, 60)).toBeCloseTo(-60, 12);
    expect(projectX("equirectangular", 10, -60)).toBeCloseTo(5, 12);
    expect(projectX("equirectangular", 100, 45)).toBeCloseTo(70.71067811865476, 10);
    expect(projectY("equirectangular", 33.5)).toBe(33.5);
    expect(projectY("equirectangular", -89)).toBe(-89);
    expect(projectY("equirectangular", 89)).toBe(89);
  });

  test("mercator: x is the longitude, with no factor", () => {
    expect(projectX("mercator", 10, 60)).toBe(10);
    expect(projectX("mercator", -170, 0)).toBe(-170);
  });

  test("mercator: y has the values of a hand computation", () => {
    expect(mercatorY(0)).toBeCloseTo(0, 12);
    // ln(tan(67.5 degrees)) = ln(1 + sqrt(2)) = 0.881373587 radians = 50.498987 degrees.
    expect(mercatorY(45)).toBeCloseTo(50.498987, 5);
    expect(mercatorY(-45)).toBeCloseTo(-50.498987, 5);
    // ln(tan(75 degrees)) = ln(2 + sqrt(3)) = 1.316957897 radians = 75.456129 degrees.
    expect(mercatorY(60)).toBeCloseTo(75.456129, 5);
    expect(mercatorY(30)).toBeCloseTo(Math.log(Math.sqrt(3)) / RAD, 9);
    expect(projectY("mercator", 60)).toBe(mercatorY(60));
  });

  test("mercator: y agrees with two other forms of the formula", () => {
    for (const lat of [-80, -33.3, -1, 0.5, 12, 47.37, 70, 85]) {
      expect(mercatorY(lat)).toBeCloseTo(Math.asinh(Math.tan(lat * RAD)) / RAD, 8);
      expect(mercatorY(lat)).toBeCloseTo(Math.atanh(Math.sin(lat * RAD)) / RAD, 8);
    }
  });

  test("mercator: the limit latitude gives 180 degrees, so the world is a square", () => {
    expect(MERCATOR_MAX_LAT).toBe(85.05113);
    expect(mercatorY(MERCATOR_MAX_LAT)).toBeCloseTo(180, 4);
    expect(mercatorY(-MERCATOR_MAX_LAT)).toBeCloseTo(-180, 4);
  });

  test("mercator: a latitude beyond the limit is cut to the limit", () => {
    expect(mercatorY(86)).toBe(mercatorY(MERCATOR_MAX_LAT));
    expect(mercatorY(90)).toBe(mercatorY(MERCATOR_MAX_LAT));
    expect(mercatorY(-90)).toBe(mercatorY(-MERCATOR_MAX_LAT));
    expect(mercatorY(-85.5)).toBeCloseTo(-mercatorY(MERCATOR_MAX_LAT), 9);
    expect(mercatorY(85)).toBeLessThan(mercatorY(MERCATOR_MAX_LAT));
    expect(mercatorY(-85)).toBeGreaterThan(mercatorY(-MERCATOR_MAX_LAT));
  });
});

describe("the bounds of a map", () => {
  test("bounds with an extent in the two directions do not change", () => {
    expect(mapBounds({ west: 0, south: 0, east: 10, north: 5 }, "equirectangular")).toEqual({ bounds: { west: 0, south: 0, east: 10, north: 5 }, cut: false });
    expect(mapBounds({ west: -180, south: -90, east: 180, north: 90 }, "equirectangular")).toEqual({
      bounds: { west: -180, south: -90, east: 180, north: 90 },
      cut: false,
    });
  });

  test("one position takes 1 degree in each direction, with the position at the middle", () => {
    expect(mapBounds({ west: 3, south: 4, east: 3, north: 4 }, "equirectangular").bounds).toEqual({ west: 2.5, south: 3.5, east: 3.5, north: 4.5 });
  });

  test("a direction with no extent takes the extent of the other direction", () => {
    expect(mapBounds({ west: 3, south: 0, east: 3, north: 10 }, "equirectangular").bounds).toEqual({ west: -2, south: 0, east: 8, north: 10 });
    expect(mapBounds({ west: 0, south: 7, east: 4, north: 7 }, "equirectangular").bounds).toEqual({ west: 0, south: 5, east: 4, north: 9 });
  });

  test("the padding does not go beyond a pole", () => {
    expect(mapBounds({ west: 0, south: 90, east: 0, north: 90 }, "equirectangular").bounds).toEqual({ west: -0.5, south: 89.5, east: 0.5, north: 90 });
    expect(mapBounds({ west: 0, south: -90, east: 0, north: -90 }, "equirectangular").bounds).toEqual({ west: -0.5, south: -90, east: 0.5, north: -89.5 });
  });

  test("mercator cuts the bounds at the limit latitude and tells it", () => {
    expect(mapBounds({ west: 0, south: 80, east: 10, north: 89 }, "mercator")).toEqual({ bounds: { west: 0, south: 80, east: 10, north: 85.05113 }, cut: true });
    expect(mapBounds({ west: 0, south: -89, east: 10, north: -80 }, "mercator")).toEqual({ bounds: { west: 0, south: -85.05113, east: 10, north: -80 }, cut: true });
    expect(mapBounds({ west: 0, south: -80, east: 10, north: 80 }, "mercator").cut).toBe(false);
    expect(mapBounds({ west: 0, south: -85.05113, east: 10, north: 85.05113 }, "mercator")).toEqual({
      bounds: { west: 0, south: -85.05113, east: 10, north: 85.05113 },
      cut: false,
    });
    expect(mapBounds({ west: 0, south: 80, east: 10, north: 89 }, "equirectangular")).toEqual({ bounds: { west: 0, south: 80, east: 10, north: 89 }, cut: false });
  });

  test("mercator: positions beyond the limit that are cut to one latitude get the padding below the limit", () => {
    const out = mapBounds({ west: 0, south: 86, east: 0, north: 88 }, "mercator");
    expect(out.cut).toBe(true);
    expect(out.bounds.west).toBe(-0.5);
    expect(out.bounds.east).toBe(0.5);
    expect(out.bounds.south).toBeCloseTo(84.55113, 10);
    expect(out.bounds.north).toBe(85.05113);
    const south = mapBounds({ west: 0, south: -88, east: 0, north: -86 }, "mercator");
    expect(south.bounds.south).toBe(-85.05113);
    expect(south.bounds.north).toBeCloseTo(-84.55113, 10);
  });
});

describe("the fit of the bounds to the page", () => {
  test("wide data fills the width, and the data is at the middle of the height", () => {
    const fit = fitMap({ west: 0, south: 0, east: 10, north: 5 }, "equirectangular", 0, BOX);
    expect(fit.scale).toBe(76);
    expect([fit.left, fit.top, fit.right, fit.bottom]).toEqual([20, 110, 780, 490]);
    expect([fit.x(0), fit.x(10), fit.x(2.5)]).toEqual([20, 780, 210]);
    expect([fit.y(5), fit.y(0), fit.y(4)]).toEqual([110, 490, 186]);
  });

  test("tall data fills the height, and the data is at the middle of the width", () => {
    const fit = fitMap({ west: 0, south: 0, east: 2, north: 10 }, "equirectangular", 0, BOX);
    expect(fit.scale).toBe(56);
    expect([fit.left, fit.top, fit.right, fit.bottom]).toEqual([344, 20, 456, 580]);
    expect(fit.x(1)).toBe(400);
    expect(fit.y(10)).toBe(20);
  });

  test("the box position moves the map", () => {
    const fit = fitMap({ west: 0, south: 0, east: 10, north: 5 }, "equirectangular", 0, { left: 40, top: 50, width: 100, height: 100 });
    expect(fit.scale).toBe(10);
    expect([fit.left, fit.top, fit.right, fit.bottom]).toEqual([40, 75, 140, 125]);
  });

  test("the middle latitude makes the x extent smaller, so the aspect ratio is the ratio on the ground", () => {
    const fit = fitMap({ west: 0, south: 58, east: 10, north: 62 }, "equirectangular", 60, BOX);
    // The extents are 10 * cos(60 degrees) = 5 and 4. The scale is the smaller of 760 / 5 and 560 / 4.
    expect(fit.scale).toBeCloseTo(140, 9);
    expect(fit.left).toBeCloseTo(50, 9);
    expect(fit.right).toBeCloseTo(750, 9);
    expect(fit.top).toBeCloseTo(20, 9);
    expect(fit.x(5)).toBeCloseTo(400, 9);
    expect(fit.y(60)).toBeCloseTo(300, 9);
  });

  test("bounds west of zero and south of zero keep north up and east right", () => {
    const fit = fitMap({ west: -20, south: -10, east: -10, north: -5 }, "equirectangular", 0, BOX);
    expect(fit.x(-20)).toBe(20);
    expect(fit.x(-10)).toBe(780);
    expect(fit.y(-5)).toBe(110);
    expect(fit.y(-10)).toBe(490);
  });

  test("mercator: the y extent uses the projected latitudes", () => {
    const fit = fitMap({ west: 0, south: 0, east: 10, north: 60 }, "mercator", 30, BOX);
    const span = mercatorY(60);
    expect(fit.scale).toBeCloseTo(560 / span, 9);
    expect(fit.y(60)).toBeCloseTo(20, 9);
    expect(fit.y(0)).toBeCloseTo(580, 9);
    expect(fit.y(45)).toBeCloseTo(20 + ((span - mercatorY(45)) * 560) / span, 9);
    expect(fit.x(5)).toBeCloseTo(400, 9);
  });

  test("bounds with no extent in one direction use the scale of the other direction", () => {
    const flat = fitMap({ west: 0, south: 3, east: 10, north: 3 }, "equirectangular", 0, BOX);
    expect(flat.scale).toBe(76);
    expect([flat.top, flat.bottom]).toEqual([300, 300]);
    const thin = fitMap({ west: 4, south: 0, east: 4, north: 10 }, "equirectangular", 0, BOX);
    expect(thin.scale).toBe(56);
    expect([thin.left, thin.right]).toEqual([400, 400]);
  });

  test("bounds with no extent at all have the scale 1 and are at the middle", () => {
    const fit = fitMap({ west: 4, south: 3, east: 4, north: 3 }, "equirectangular", 0, BOX);
    expect(fit.scale).toBe(1);
    expect([fit.x(4), fit.y(3)]).toEqual([400, 300]);
  });
});

describe("the graticule", () => {
  test("the step is the smallest that gives no more than 8 steps across the extent", () => {
    const cases: [number, number][] = [
      [360, 45], [241, 45], [240, 30], [121, 30], [120, 15], [81, 15], [80, 10], [41, 10], [40, 5], [17, 5], [16, 2], [9, 2], [8, 1], [5, 1], [4, 0.5],
      [1.7, 0.5], [1.6, 0.2], [0.8, 0.1], [0.4, 0.05], [0.16, 0.02], [0.08, 0.01], [0.04, 0.005], [0.016, 0.002], [0.008, 0.001], [0.0001, 0.001], [0, 0.001],
    ];
    for (const [extent, step] of cases) expect([extent, graticuleStep(extent)]).toEqual([extent, step]);
    // An extent above 360 degrees does not come from a source. The largest step then applies.
    expect(graticuleStep(1000)).toBe(45);
  });

  test("a line is at each multiple of the step inside the limits, with the limits", () => {
    expect(graticuleLines(0, 10, 5)).toEqual([0, 5, 10]);
    expect(graticuleLines(-7, 7, 5)).toEqual([-5, 0, 5]);
    expect(graticuleLines(1, 4, 5)).toEqual([]);
    expect(graticuleLines(-10, -1, 2)).toEqual([-10, -8, -6, -4, -2]);
    expect(graticuleLines(4.9, 5.6, 0.1)).toEqual([4.9, 5, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6]);
  });

  test("the lines are exact decimals, with no noise of the binary fraction", () => {
    expect(graticuleLines(0.3, 0.7, 0.1)).toEqual([0.3, 0.4, 0.5, 0.6, 0.7]);
    expect(graticuleLines(0.001, 0.0035, 0.001)).toEqual([0.001, 0.002, 0.003]);
  });

  test("a degree label has a letter for the side, and zero has none", () => {
    expect(degreeLabel(10, "lon")).toBe("10°E");
    expect(degreeLabel(-10, "lon")).toBe("10°W");
    expect(degreeLabel(0, "lon")).toBe("0°");
    expect(degreeLabel(5.5, "lat")).toBe("5.5°N");
    expect(degreeLabel(-0.25, "lat")).toBe("0.25°S");
    expect(degreeLabel(0, "lat")).toBe("0°");
    expect(degreeLabel(0.001, "lat")).toBe("0.001°N");
  });
});

describe("the scale bar", () => {
  test("a round length is 1, 2 or 5 times a power of 10 and is not above the target", () => {
    const cases: [number, number][] = [[292.6, 200], [500, 500], [499, 200], [200, 200], [199, 100], [100, 100], [1, 1], [0.9, 0.5], [0.03, 0.02], [1999, 1000], [0, 0], [-3, 0]];
    for (const [target, length] of cases) expect([target, roundLength(target)]).toEqual([target, length]);
  });

  test("one unit of the projection is one degree of a great circle of the mean radius", () => {
    expect(EARTH_RADIUS_KM).toBe(6371.0088);
    // 2 * pi * 6371.0088 / 360 = 40030.2299 / 360 = 111.19508 km.
    expect(KM_PER_UNIT).toBeCloseTo(111.19508, 5);
  });

  test("the bar has the largest round length that is not more than the pixel limit", () => {
    // 76 pixels are 111.19508 km, so 200 pixels are 292.6 km. The round length is 200 km: 200 / 111.19508 * 76 pixels.
    const bar = scaleBar(76, 200);
    expect(bar.km).toBe(200);
    expect(bar.pixels).toBeCloseTo(136.697, 3);
    expect(scaleBar(76, 100).km).toBe(100);
    expect(scaleBar(7600, 200).km).toBe(2);
    expect(scaleBar(7600, 200).pixels).toBeCloseTo(136.697, 3);
  });

  test("the bar agrees with the great-circle distance of its ends on the middle parallel", () => {
    for (const [midLat, west, east] of [[0, 10, 14], [47, 5, 11], [60, -3, 2], [-35, 140, 150], [5, 100, 100.02]] as const) {
      const fit = fitMap({ west, south: midLat - 1, east, north: midLat + 1 }, "equirectangular", midLat, BOX);
      const bar = scaleBar(fit.scale, 200);
      // The longitude of the point that is `bar.pixels` to the right of the west limit, by a search on the fit.
      const lonAt = west + ((east - west) * bar.pixels) / (fit.x(east) - fit.x(west));
      const ground = haversineKm(west, midLat, lonAt, midLat);
      expect(bar.km).toBeGreaterThan(0);
      expect(Math.abs(ground - bar.km) / bar.km).toBeLessThan(0.001);
    }
  });
});

describe("the centroid of a ring", () => {
  test("a square has its centroid at the middle", () => {
    expect(ringCentroid([0, 0, 4, 0, 4, 4, 0, 4, 0, 0])).toEqual([2, 2]);
  });

  test("a triangle has its centroid at the mean of its corners", () => {
    expect(ringCentroid([0, 0, 6, 0, 0, 3, 0, 0])).toEqual([2, 1]);
  });

  test("an L shape has the centroid of its two rectangles, with the weight of the areas", () => {
    // The rectangle 4 by 2 has the middle (2, 1) and the area 8. The square 2 by 2 has the middle (1, 3) and the area 4.
    const [x, y] = ringCentroid([0, 0, 4, 0, 4, 2, 2, 2, 2, 4, 0, 4, 0, 0]);
    expect(x).toBeCloseTo(5 / 3, 12);
    expect(y).toBeCloseTo(5 / 3, 12);
  });

  test("a triangle with no side on an axis has its centroid at the mean of its corners", () => {
    const [x, y] = ringCentroid([1, 1, 5, 2, 2, 6, 1, 1]);
    expect(x).toBeCloseTo(8 / 3, 12);
    expect(y).toBeCloseTo(3, 12);
  });

  test("a parallelogram has its centroid at the middle of its diagonals", () => {
    const [x, y] = ringCentroid([1, 2, 5, 3, 6, 7, 2, 6, 1, 2]);
    expect(x).toBeCloseTo(3.5, 12);
    expect(y).toBeCloseTo(4.5, 12);
  });

  test("a ring of four corners with no symmetry has the centroid of its two triangles", () => {
    // The triangle (0,0), (4,1), (6,4) has the area 5 and the centroid (10/3, 5/3).
    // The triangle (0,0), (6,4), (1,5) has the area 13 and the centroid (7/3, 3).
    const [x, y] = ringCentroid([0, 0, 4, 1, 6, 4, 1, 5, 0, 0]);
    expect(x).toBeCloseTo(141 / 54, 12);
    expect(y).toBeCloseTo(142 / 54, 12);
  });

  test("the direction of the ring does not change the centroid", () => {
    const [x, y] = ringCentroid([0, 0, 0, 4, 2, 4, 2, 2, 4, 2, 4, 0, 0, 0]);
    expect(x).toBeCloseTo(5 / 3, 12);
    expect(y).toBeCloseTo(5 / 3, 12);
  });

  test("a ring far from the origin keeps its accuracy", () => {
    const [x, y] = ringCentroid([1000, 2000, 1006, 2000, 1000, 2003, 1000, 2000]);
    expect(x).toBeCloseTo(1002, 12);
    expect(y).toBeCloseTo(2001, 12);
  });

  test("a ring with no area uses the mean of its positions, without the closing position", () => {
    expect(ringCentroid([0, 0, 2, 0, 4, 0, 0, 0])).toEqual([2, 0]);
    expect(ringCentroid([1, 1, 1, 4, 1, 7, 1, 1])).toEqual([1, 4]);
    expect(ringCentroid([5, 6, 5, 6, 5, 6, 5, 6])).toEqual([5, 6]);
  });
});

describe("the middle of a line", () => {
  test("the middle of one segment is its middle", () => {
    expect(lineMiddle([0, 0, 10, 0])).toEqual([5, 0]);
    expect(lineMiddle([2, 2, 2, 8])).toEqual([2, 5]);
  });

  test("the middle is at half of the length along the line", () => {
    expect(lineMiddle([0, 0, 4, 0, 4, 6])).toEqual([4, 1]);
    expect(lineMiddle([0, 0, 6, 0, 6, 4])).toEqual([5, 0]);
    expect(lineMiddle([0, 0, 3, 4, 3, 4, 6, 8])).toEqual([3, 4]);
    expect(lineMiddle([0, 0, 1, 0, 1, 1, 0, 1, 0, 3])).toEqual([0.5, 1]);
  });

  test("a line with no length gives its first position", () => {
    expect(lineMiddle([3, 7, 3, 7])).toEqual([3, 7]);
    expect(lineMiddle([3, 7, 3, 7, 3, 7])).toEqual([3, 7]);
  });
});
