import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  GEOMETRY_TYPES,
  MAX_COLLECTION_NESTING,
  MAX_FEATURES,
  MAX_LINE_POSITIONS,
  MAX_POSITIONS,
  MAX_PROPERTY_NAME_CHARS,
  readGeoJson,
  type GeoData,
} from "../../src/geojson/reader.ts";

const DIR = fileURLToPath(new URL("../corpus/geojson/", import.meta.url));
const read = (value: unknown): GeoData => readGeoJson(JSON.stringify(value));
const NO_COUNTS = { Point: 0, MultiPoint: 0, LineString: 0, MultiLineString: 0, Polygon: 0, MultiPolygon: 0, GeometryCollection: 0 };

/** The code and the message of the rejection of one source. */
function fault(source: unknown): { code?: string; message?: string; line?: number; column?: number } {
  try {
    readGeoJson(typeof source === "string" ? source : JSON.stringify(source));
  } catch (error) {
    const e = error as { code?: string; message?: string; line?: number; column?: number };
    return { code: e.code, message: e.message, line: e.line, column: e.column };
  }
  return {};
}

const feature = (geometry: unknown, properties: unknown = null): unknown => ({ type: "Feature", properties, geometry });
const collection = (...features: unknown[]): unknown => ({ type: "FeatureCollection", features });
const SQUARE = [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]];
const HOLE = [[1, 1], [1, 2], [2, 2], [2, 1], [1, 1]];

describe("the limits of the GeoJSON reader", () => {
  test("the limits have the values of the design", () => {
    expect([MAX_FEATURES, MAX_POSITIONS, MAX_LINE_POSITIONS, MAX_COLLECTION_NESTING, MAX_PROPERTY_NAME_CHARS]).toEqual([5000, 100000, 20000, 8, 256]);
    expect([...GEOMETRY_TYPES]).toEqual(["Point", "MultiPoint", "LineString", "MultiLineString", "Polygon", "MultiPolygon", "GeometryCollection"]);
  });
});

describe("the GeoJSON reader: each object type", () => {
  test("a Point at the top level is one feature with one point", () => {
    const data = read({ type: "Point", coordinates: [10, 20] });
    expect(data.features).toEqual([{ properties: null, shapes: [{ kind: "point", rings: [[10, 20]] }] }]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, Point: 1 });
    expect(data.positions).toBe(1);
    expect(data.bounds).toEqual({ west: 10, south: 20, east: 10, north: 20 });
    expect(data.warnings).toEqual([]);
  });

  test("the third number of a position is ignored", () => {
    const data = read({ type: "Point", coordinates: [10, 20, 9000] });
    expect(data.features[0]?.shapes).toEqual([{ kind: "point", rings: [[10, 20]] }]);
  });

  test("a MultiPoint gives one point for each position, and one count of its own type", () => {
    const data = read({ type: "MultiPoint", coordinates: [[1, 2], [3, 4, 5], [-6, -7]] });
    expect(data.features[0]?.shapes).toEqual([
      { kind: "point", rings: [[1, 2]] },
      { kind: "point", rings: [[3, 4]] },
      { kind: "point", rings: [[-6, -7]] },
    ]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, MultiPoint: 1 });
    expect(data.positions).toBe(3);
    expect(data.bounds).toEqual({ west: -6, south: -7, east: 3, north: 4 });
  });

  test("a LineString gives one line with flat numbers", () => {
    const data = read({ type: "LineString", coordinates: [[1, 2], [3, 4], [5, 1]] });
    expect(data.features[0]?.shapes).toEqual([{ kind: "line", rings: [[1, 2, 3, 4, 5, 1]] }]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, LineString: 1 });
    expect(data.positions).toBe(3);
    expect(data.bounds).toEqual({ west: 1, south: 1, east: 5, north: 4 });
  });

  test("a MultiLineString gives one line for each part", () => {
    const data = read({ type: "MultiLineString", coordinates: [[[1, 2], [3, 4]], [[5, 6], [7, 8]]] });
    expect(data.features[0]?.shapes).toEqual([
      { kind: "line", rings: [[1, 2, 3, 4]] },
      { kind: "line", rings: [[5, 6, 7, 8]] },
    ]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, MultiLineString: 1 });
    expect(data.positions).toBe(4);
  });

  test("a Polygon gives one shape that holds the outside and each hole", () => {
    const data = read({ type: "Polygon", coordinates: [SQUARE, HOLE] });
    expect(data.features[0]?.shapes).toEqual([{ kind: "polygon", rings: [[0, 0, 4, 0, 4, 4, 0, 4, 0, 0], [1, 1, 1, 2, 2, 2, 2, 1, 1, 1]] }]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, Polygon: 1 });
    expect(data.positions).toBe(10);
    expect(data.bounds).toEqual({ west: 0, south: 0, east: 4, north: 4 });
  });

  test("a MultiPolygon gives one shape for each polygon", () => {
    const data = read({ type: "MultiPolygon", coordinates: [[SQUARE, HOLE], [[[10, 10], [11, 10], [11, 11], [10, 10]]]] });
    expect(data.features[0]?.shapes.map((shape) => [shape.kind, shape.rings.length])).toEqual([["polygon", 2], ["polygon", 1]]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, MultiPolygon: 1 });
    expect(data.positions).toBe(14);
  });

  test("a GeometryCollection gives the shapes of its members in sequence, also of a collection inside it", () => {
    const data = read({
      type: "GeometryCollection",
      geometries: [
        { type: "Point", coordinates: [1, 1] },
        { type: "GeometryCollection", geometries: [{ type: "LineString", coordinates: [[0, 0], [2, 2]] }] },
        { type: "Point", coordinates: [3, 3] },
      ],
    });
    expect(data.features).toHaveLength(1);
    expect(data.features[0]?.shapes.map((shape) => shape.kind)).toEqual(["point", "line", "point"]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, Point: 2, LineString: 1, GeometryCollection: 2 });
  });

  test("a Feature keeps its properties, and the member id and the member bbox are ignored", () => {
    const data = read({ type: "Feature", id: "a", bbox: [0, 0, 1, 1], properties: { name: "A", n: 1 }, geometry: { type: "Point", coordinates: [1, 2] } });
    expect(data.features).toEqual([{ properties: { name: "A", n: 1 }, shapes: [{ kind: "point", rings: [[1, 2]] }] }]);
  });

  test("a Feature with a null geometry counts as a feature and has no shape", () => {
    const data = read(collection(feature(null, { a: 1 }), feature({ type: "Point", coordinates: [5, 6] })));
    expect(data.features).toHaveLength(2);
    expect(data.features[0]).toEqual({ properties: { a: 1 }, shapes: [] });
    expect(data.geometries).toEqual({ ...NO_COUNTS, Point: 1 });
  });

  test("an absent properties member is the same as null", () => {
    expect(read({ type: "Feature", geometry: null }).features).toEqual([{ properties: null, shapes: [] }]);
  });

  test("a source with no position has no bounds and gives one warning", () => {
    const data = read(collection());
    expect(data.features).toEqual([]);
    expect(data.bounds).toBeUndefined();
    expect(data.positions).toBe(0);
    expect(data.warnings).toEqual(["the source has no position; the map is empty"]);
    expect(read(feature(null)).warnings).toEqual(["the source has no position; the map is empty"]);
  });

  test("a Polygon and each Multi type can have an empty list", () => {
    for (const type of ["MultiPoint", "MultiLineString", "Polygon", "MultiPolygon"]) {
      const data = read({ type, coordinates: [] });
      expect([type, data.features[0]?.shapes]).toEqual([type, []]);
      expect(data.geometries[type as "Polygon"]).toBe(1);
    }
    expect(read({ type: "GeometryCollection", geometries: [] }).geometries.GeometryCollection).toBe(1);
  });

  test("the range limits of a position are inside the range", () => {
    const data = read({ type: "MultiPoint", coordinates: [[-180, -90], [180, 90]] });
    expect(data.bounds).toEqual({ west: -180, south: -90, east: 180, north: 90 });
  });

  test("the bounds are the smallest and the largest values of all features", () => {
    const data = read(collection(feature({ type: "Point", coordinates: [-3, 7] }), feature({ type: "LineString", coordinates: [[5, -2], [1, 9]] })));
    expect(data.bounds).toEqual({ west: -3, south: -2, east: 5, north: 9 });
    expect(data.positions).toBe(3);
  });

  test("a member that the design does not name is ignored", () => {
    expect(read({ type: "Point", coordinates: [1, 2], name: "x", extra: { deep: [1] } }).positions).toBe(1);
  });
});

describe("the GeoJSON reader: the antimeridian warning", () => {
  const WARNING = (count: number): string =>
    `lines and polygons with a longitude span over 180 degrees: ${count}; such a shape can cross the antimeridian and then draws as a band across the page`;

  test("a line and a polygon with a span over 180 degrees give one warning with their number", () => {
    const data = read(
      collection(
        feature({ type: "LineString", coordinates: [[170, 0], [-170, 1]] }),
        feature({ type: "Polygon", coordinates: [[[-100, 0], [100, 0], [100, 10], [-100, 0]]] }),
        feature({ type: "LineString", coordinates: [[0, 0], [10, 1]] }),
      ),
    );
    expect(data.warnings).toEqual([WARNING(2)]);
  });

  test("a span of 180 degrees gives no warning, and a span above it gives one", () => {
    expect(read({ type: "LineString", coordinates: [[-90, 0], [90, 0]] }).warnings).toEqual([]);
    expect(read({ type: "LineString", coordinates: [[-90, 0], [90.5, 0]] }).warnings).toEqual([WARNING(1)]);
  });

  test("the span of a line uses its smallest and its largest longitude, not its ends", () => {
    expect(read({ type: "LineString", coordinates: [[0, 0], [-95, 0], [95, 0], [0, 0]] }).warnings).toEqual([WARNING(1)]);
    expect(read({ type: "LineString", coordinates: [[95, 0], [0, 0], [-95, 0]] }).warnings).toEqual([WARNING(1)]);
  });

  test("points far from each other give no warning, and each part of a Multi type counts alone", () => {
    expect(read({ type: "MultiPoint", coordinates: [[-170, 0], [170, 0]] }).warnings).toEqual([]);
    expect(read({ type: "MultiLineString", coordinates: [[[-170, 0], [-160, 0]], [[160, 0], [170, 0]]] }).warnings).toEqual([]);
  });
});

describe("the GeoJSON reader: rejections", () => {
  const dir = join(DIR, "bad");
  const expected = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; message: string }>;

  test("each bad source of the corpus has an expected error", () => {
    expect(Object.keys(expected).sort()).toEqual(readdirSync(dir).filter((file) => file.endsWith(".geojson")).sort());
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file} rejects with ${want.code}, with no line and no column`, () => {
      expect(fault(readFileSync(join(dir, file), "utf8"))).toEqual({ ...want, line: undefined, column: undefined });
    });
  }

  test("null, a number and a text at the top level reject", () => {
    for (const source of ["null", "7", '"Point"']) {
      expect(fault(source)).toMatchObject({ code: "E_INPUT", message: "the geojson source must be a JSON object with the member type" });
    }
    expect(fault("")).toMatchObject({ code: "E_INPUT", message: "the geojson source is not a JSON text" });
  });

  test("the nesting scan ignores a bracket in a string, also after an escaped quote", () => {
    const text = "[".repeat(300);
    expect(read({ type: "Point", coordinates: [1, 2], note: text, other: `\\"${text}` }).positions).toBe(1);
    expect(read({ type: "Point", coordinates: [1, 2], note: `a"${text}` }).positions).toBe(1);
  });

  test("a text with 256 levels passes the nesting scan and a text with 257 levels rejects", () => {
    const nested = (levels: number): string => `{"type":"Point","coordinates":[1,2],"x":${"[".repeat(levels - 1)}${"]".repeat(levels - 1)}}`;
    expect(readGeoJson(nested(256)).positions).toBe(1);
    expect(fault(nested(257))).toMatchObject({ code: "E_LIMIT", message: "the GeoJSON source nests deeper than 256 levels" });
    const braces = (levels: number): string => `{"type":"Point","coordinates":[1,2],"x":${'{"a":'.repeat(levels - 1)}1${"}".repeat(levels - 1)}}`;
    expect(readGeoJson(braces(256)).positions).toBe(1);
    expect(fault(braces(257))).toMatchObject({ code: "E_LIMIT" });
  });

  test("closed brackets lower the depth of the nesting scan", () => {
    const flat = `{"type":"Point","coordinates":[1,2],"x":[${"[[]],".repeat(300)}0]}`;
    expect(readGeoJson(flat).positions).toBe(1);
    const objects = `{"type":"Point","coordinates":[1,2],"x":[${'{"a":{}},'.repeat(300)}0]}`;
    expect(readGeoJson(objects).positions).toBe(1);
  });

  test("5000 features pass and 5001 features reject", () => {
    const many = (count: number): unknown => collection(...new Array(count).fill(feature(null)));
    expect(read(many(5000)).features).toHaveLength(5000);
    expect(fault(many(5001))).toEqual({ code: "E_LIMIT", message: "features: the source has 5001 features; the limit is 5000", line: undefined, column: undefined });
  });

  test("100000 positions in total pass and one more rejects", () => {
    const points = (count: number): unknown => ({ type: "MultiPoint", coordinates: new Array(count).fill([1, 2]) });
    const full = collection(feature(points(60000)), feature(points(40000)));
    expect(read(full).positions).toBe(100000);
    const over = collection(feature(points(60000)), feature(points(40000)), feature({ type: "Point", coordinates: [0, 0] }));
    expect(fault(over)).toMatchObject({ code: "E_LIMIT", message: "features[2].geometry.coordinates: the source has more than 100000 positions" });
    expect(fault(collection(feature(points(60000)), feature(points(40001))))).toMatchObject({
      code: "E_LIMIT",
      message: "features[1].geometry.coordinates: the source has more than 100000 positions",
    });
  });

  test("a line of 20000 positions passes and a line of 20001 positions rejects", () => {
    const line = (count: number): unknown => ({ type: "LineString", coordinates: new Array(count).fill([1, 2]) });
    expect(read(line(20000)).positions).toBe(20000);
    expect(fault(line(20001))).toMatchObject({ code: "E_LIMIT", message: "coordinates: a ring or a line has 20001 positions; the limit is 20000" });
  });

  test("a ring of 20001 positions rejects at its path", () => {
    const ring = new Array(20001).fill([1, 2]);
    expect(fault({ type: "Polygon", coordinates: [SQUARE, ring] })).toMatchObject({
      code: "E_LIMIT",
      message: "coordinates[1]: a ring or a line has 20001 positions; the limit is 20000",
    });
  });

  test("8 levels of GeometryCollection pass", () => {
    let geometry: unknown = { type: "Point", coordinates: [0, 0] };
    for (let level = 0; level < 8; level += 1) geometry = { type: "GeometryCollection", geometries: [geometry] };
    expect(read(geometry).geometries).toEqual({ ...NO_COUNTS, Point: 1, GeometryCollection: 8 });
  });

  test("a collection in a feature has the same limit of 8 levels", () => {
    let geometry: unknown = { type: "Point", coordinates: [0, 0] };
    for (let level = 0; level < 8; level += 1) geometry = { type: "GeometryCollection", geometries: [geometry] };
    expect(read(feature(geometry)).geometries.GeometryCollection).toBe(8);
    expect(read(collection(feature(geometry))).geometries.GeometryCollection).toBe(8);
    const deeper = { type: "GeometryCollection", geometries: [geometry] };
    expect(fault(feature(deeper))).toMatchObject({ code: "E_LIMIT" });
    expect(fault(collection(feature(deeper))).message).toBe(
      `features[0].geometry${".geometries[0]".repeat(8)}: the GeometryCollection objects nest deeper than 8 levels`,
    );
  });

  test("a property name of 256 characters passes", () => {
    expect(read(feature(null, { ["n".repeat(256)]: 1 })).features).toHaveLength(1);
  });

  test("the path of a fault names each member on the way", () => {
    const at = (geometry: unknown): string | undefined => fault(collection(feature(null), feature(geometry))).message;
    expect(at({ type: "Point", coordinates: [181, 0] })).toBe("features[1].geometry.coordinates: the longitude 181 is outside the range from -180 to 180");
    expect(at({ type: "MultiPoint", coordinates: [[0, 0], [0, 91]] })).toBe("features[1].geometry.coordinates[1]: the latitude 91 is outside the range from -90 to 90");
    expect(at({ type: "LineString", coordinates: [[0, 0], [-181, 0]] })).toBe("features[1].geometry.coordinates[1]: the longitude -181 is outside the range from -180 to 180");
    expect(at({ type: "MultiLineString", coordinates: [[[0, 0], [1, 1]], [[0, 0], [0, -91]]] })).toBe(
      "features[1].geometry.coordinates[1][1]: the latitude -91 is outside the range from -90 to 90",
    );
    expect(at({ type: "MultiPolygon", coordinates: [[SQUARE], [SQUARE, [[1, 1], [2, 1], [2, 200], [1, 1]]]] })).toBe(
      "features[1].geometry.coordinates[1][1][2]: the latitude 200 is outside the range from -90 to 90",
    );
    expect(at({ type: "GeometryCollection", geometries: [{ type: "Point", coordinates: [0, 0] }, { type: "Point", coordinates: [] }] })).toBe(
      "features[1].geometry.geometries[1].coordinates: a position must be a list of two or three finite numbers",
    );
    expect(at(7)).toBe("features[1].geometry: a Feature needs the member geometry, an object or null");
    expect(at([])).toBe("features[1].geometry: a Feature needs the member geometry, an object or null");
  });

  test("a fault of a member of a list of features or of geometries has its index", () => {
    expect(fault(collection(feature(null), 7)).message).toBe("features[1]: a member of features must be an object of the type Feature");
    expect(fault(collection(null)).message).toBe("features[0]: a member of features must be an object of the type Feature");
    expect(fault({ type: "GeometryCollection", geometries: [null] }).message).toBe("geometries[0]: a geometry must be an object");
    expect(fault({ type: "GeometryCollection", geometries: [{ type: 7 }] }).message).toBe("geometries[0].type: the type must be a geometry type of RFC 7946");
    expect(fault(collection(feature(null, "text"))).message).toBe("features[0].properties: the member must be an object or null");
    expect(fault(collection({ type: "Feature", crs: {}, geometry: null }))).toMatchObject({ code: "E_UNSUPPORTED" });
  });

  test("a position needs numbers: a boolean, null and NaN text reject", () => {
    for (const position of [[true, 1], [1, null], [1], [], "1,2", [1, 2, "3"], [[1, 2]]]) {
      expect([position, fault({ type: "Point", coordinates: position }).message]).toEqual([position, "coordinates: a position must be a list of two or three finite numbers"]);
    }
  });

  test("a ring closes when the longitude and the latitude are equal; the height does not count", () => {
    expect(read({ type: "Polygon", coordinates: [[[0, 0, 1], [1, 0], [1, 1], [0, 0, 2]]] }).positions).toBe(4);
    expect(fault({ type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0.5]]] }).message).toBe("coordinates[0]: the first position of a ring must be equal to its last position");
    expect(fault({ type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0.5, 0]]] }).message).toBe("coordinates[0]: the first position of a ring must be equal to its last position");
  });

  test("a line of two positions and a ring of four positions pass", () => {
    expect(read({ type: "LineString", coordinates: [[0, 0], [1, 1]] }).positions).toBe(2);
    expect(read({ type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] }).positions).toBe(4);
    expect(fault({ type: "LineString", coordinates: [] }).message).toBe("coordinates: a line needs two or more positions");
  });

  test("a parts list that is not a list rejects at its path", () => {
    expect(fault({ type: "MultiPoint", coordinates: 7 }).message).toBe("coordinates: the member must be a list");
    expect(fault({ type: "LineString", coordinates: {} }).message).toBe("coordinates: the member must be a list");
    expect(fault({ type: "MultiLineString", coordinates: [7] }).message).toBe("coordinates[0]: the member must be a list");
    expect(fault({ type: "MultiPolygon", coordinates: [7] }).message).toBe("coordinates[0]: the member must be a list");
    expect(fault({ type: "MultiPolygon", coordinates: [[7]] }).message).toBe("coordinates[0][0]: the member must be a list");
  });
});
