import { describe, expect, test } from "bun:test";
import { MAX_COLLECTION_NESTING, MAX_FEATURES, MAX_LINE_POSITIONS, MAX_POSITIONS, type GeoData } from "../../src/geojson/reader.ts";
import { MAX_WKT_NUMBER_CHARS, readWkt } from "../../src/geojson/wkt.ts";
import { scanWork } from "../../src/scan-work.ts";

const NO_COUNTS = { Point: 0, MultiPoint: 0, LineString: 0, MultiLineString: 0, Polygon: 0, MultiPolygon: 0, GeometryCollection: 0 };
const TAGS = (count: number): string => `geometries with a Z, M or ZM tag: ${count}; the reader drops each extra ordinate`;
const EMPTY_MAP = "the source has no position; the map is empty";
const WIDE = (count: number): string =>
  `lines and polygons with a longitude span over 180 degrees: ${count}; such a shape can cross the antimeridian and then draws as a band across the page`;

type Fault = { code?: string; message?: string; line?: number; column?: number };

/** The code, the message and the position of the rejection of one source. */
function fault(source: string): Fault {
  try {
    readWkt(source);
  } catch (error) {
    const e = error as { code?: string; message?: string; line?: number; column?: number };
    return { code: e.code, message: e.message, line: e.line, column: e.column };
  }
  return {};
}

/** The expected rejection with E_INPUT at a line and a column. */
const input = (line: number, column: number, message: string): Fault => ({ code: "E_INPUT", message: `line ${line}, column ${column}: ${message}`, line, column });
const limit = (line: number, column: number, message: string): Fault => ({ code: "E_LIMIT", message: `line ${line}, column ${column}: ${message}`, line, column });
const unsupported = (line: number, column: number, message: string): Fault => ({
  code: "E_UNSUPPORTED",
  message: `line ${line}, column ${column}: ${message}`,
  line,
  column,
});

/** The shapes of the features of a source, in the sequence of the source. */
const shapes = (data: GeoData): unknown[] => data.features.map((feature) => feature.shapes);

describe("the WKT reader: each geometry type", () => {
  test("the limit of a number has the value of the design", () => {
    expect(MAX_WKT_NUMBER_CHARS).toBe(64);
  });

  test("a POINT gives one feature with one point, the counts and the bounds", () => {
    expect(readWkt("POINT (30 10)")).toEqual({
      features: [{ properties: null, shapes: [{ kind: "point", rings: [[30, 10]] }] }],
      geometries: { ...NO_COUNTS, Point: 1 },
      positions: 1,
      bounds: { west: 30, south: 10, east: 30, north: 10 },
      warnings: [],
    });
  });

  test("a LINESTRING gives one line and the bounds of its positions", () => {
    const data = readWkt("LINESTRING (30 10, 10 30, 40 40)");
    expect(shapes(data)).toEqual([[{ kind: "line", rings: [[30, 10, 10, 30, 40, 40]] }]]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, LineString: 1 });
    expect(data.positions).toBe(3);
    expect(data.bounds).toEqual({ west: 10, south: 10, east: 40, north: 40 });
  });

  test("a POLYGON gives one shape with its outside ring first, then each hole", () => {
    const data = readWkt("POLYGON ((35 10, 45 45, 15 40, 10 20, 35 10), (20 30, 35 35, 30 20, 20 30))");
    expect(shapes(data)).toEqual([[{ kind: "polygon", rings: [[35, 10, 45, 45, 15, 40, 10, 20, 35, 10], [20, 30, 35, 35, 30, 20, 20, 30]] }]]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, Polygon: 1 });
    expect(data.positions).toBe(9);
  });

  test("a MULTIPOINT takes its positions without parentheses and with them, and a mix of the two forms", () => {
    const want = [[{ kind: "point", rings: [[10, 40]] }, { kind: "point", rings: [[40, 30]] }, { kind: "point", rings: [[20, 20]] }]];
    for (const source of ["MULTIPOINT (10 40, 40 30, 20 20)", "MULTIPOINT ((10 40), (40 30), (20 20))", "MULTIPOINT (10 40, (40 30), 20 20)"]) {
      const data = readWkt(source);
      expect([source, shapes(data)]).toEqual([source, want]);
      expect(data.geometries).toEqual({ ...NO_COUNTS, MultiPoint: 1 });
      expect(data.positions).toBe(3);
    }
  });

  test("a MULTILINESTRING gives one line for each part", () => {
    const data = readWkt("MULTILINESTRING ((10 10, 20 20, 10 40), (40 40, 30 30))");
    expect(shapes(data)).toEqual([[{ kind: "line", rings: [[10, 10, 20, 20, 10, 40]] }, { kind: "line", rings: [[40, 40, 30, 30]] }]]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, MultiLineString: 1 });
  });

  test("a MULTIPOLYGON gives one polygon for each part, with its holes", () => {
    const data = readWkt("MULTIPOLYGON (((0 0, 4 0, 4 4, 0 0)), ((10 10, 14 10, 14 14, 10 10), (11 11, 13 11, 13 12, 11 11)))");
    expect(shapes(data)).toEqual([
      [
        { kind: "polygon", rings: [[0, 0, 4, 0, 4, 4, 0, 0]] },
        { kind: "polygon", rings: [[10, 10, 14, 10, 14, 14, 10, 10], [11, 11, 13, 11, 13, 12, 11, 11]] },
      ],
    ]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, MultiPolygon: 1 });
    expect(data.positions).toBe(12);
  });

  test("a GEOMETRYCOLLECTION gives the shapes of its members in one feature, and counts each member", () => {
    const data = readWkt("GEOMETRYCOLLECTION (POINT (4 6), LINESTRING (4 6, 7 10), GEOMETRYCOLLECTION (POINT (1 1)))");
    expect(shapes(data)).toEqual([[{ kind: "point", rings: [[4, 6]] }, { kind: "line", rings: [[4, 6, 7, 10]] }, { kind: "point", rings: [[1, 1]] }]]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, Point: 2, LineString: 1, GeometryCollection: 2 });
    expect(data.features).toHaveLength(1);
  });

  test("the case of a keyword has no effect", () => {
    expect(shapes(readWkt("point (1 2)"))).toEqual([[{ kind: "point", rings: [[1, 2]] }]]);
    expect(readWkt("GeometryCollection (Point (1 2), lineString (1 2, 3 4))").geometries).toEqual({ ...NO_COUNTS, Point: 1, LineString: 1, GeometryCollection: 1 });
    expect(readWkt("mUlTiPoInT empty").geometries.MultiPoint).toBe(1);
  });

  test("white space is permitted between two tokens, and is not necessary around a parenthesis or a comma", () => {
    expect(shapes(readWkt("LINESTRING(1 2,3 4)"))).toEqual([[{ kind: "line", rings: [[1, 2, 3, 4]] }]]);
    expect(shapes(readWkt(" \t\r\nLINESTRING\n(\n1\t2\r\n,\n3 4\n)\n \t"))).toEqual([[{ kind: "line", rings: [[1, 2, 3, 4]] }]]);
  });
});

describe("the WKT reader: EMPTY", () => {
  test("EMPTY gives a geometry with no shape for each keyword, and the counts include it", () => {
    const names: [string, keyof typeof NO_COUNTS][] = [
      ["POINT", "Point"],
      ["LINESTRING", "LineString"],
      ["POLYGON", "Polygon"],
      ["MULTIPOINT", "MultiPoint"],
      ["MULTILINESTRING", "MultiLineString"],
      ["MULTIPOLYGON", "MultiPolygon"],
      ["GEOMETRYCOLLECTION", "GeometryCollection"],
    ];
    for (const [keyword, name] of names) {
      const data = readWkt(`${keyword} EMPTY`);
      expect([keyword, data]).toEqual([keyword, { features: [{ properties: null, shapes: [] }], geometries: { ...NO_COUNTS, [name]: 1 }, positions: 0, warnings: [EMPTY_MAP] }]);
    }
    expect(readWkt("point empty").geometries.Point).toBe(1);
  });

  test("an empty member of a collection draws nothing, and the other members draw", () => {
    const data = readWkt("GEOMETRYCOLLECTION (POINT EMPTY, POINT (1 2))");
    expect(shapes(data)).toEqual([[{ kind: "point", rings: [[1, 2]] }]]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, Point: 2, GeometryCollection: 1 });
    expect(data.warnings).toEqual([]);
  });

  test("EMPTY inside a list rejects", () => {
    expect(fault("MULTIPOINT (EMPTY, 1 2)")).toEqual(input(1, 13, 'a number is necessary here, and the source has "EMPTY"'));
    expect(fault("POLYGON (EMPTY)")).toEqual(input(1, 10, '"(" is necessary here, and the source has "EMPTY"'));
    expect(fault("GEOMETRYCOLLECTION (EMPTY)")).toEqual(input(1, 21, 'the word "EMPTY" is not a geometry keyword of WKT'));
  });
});

describe("the WKT reader: the tags Z, M and ZM", () => {
  test("a tag takes one or two more ordinates, and the reader drops them with one warning", () => {
    for (const source of ["POINT Z (1 2 3)", "POINT M (1 2 3)", "POINT ZM (1 2 3 4)", "POINTZ (1 2 3)", "pointzm(1 2 3 4)", "Point z (1 2 3)", "POINTM (1 2 9)"]) {
      const data = readWkt(source);
      expect([source, shapes(data), data.warnings]).toEqual([source, [[{ kind: "point", rings: [[1, 2]] }]], [TAGS(1)]]);
      expect(data.bounds).toEqual({ west: 1, south: 2, east: 1, north: 2 });
    }
  });

  test("each geometry type takes a tag", () => {
    expect(shapes(readWkt("LINESTRING Z (1 2 3, 4 5 6)"))).toEqual([[{ kind: "line", rings: [[1, 2, 4, 5]] }]]);
    expect(shapes(readWkt("POLYGON ZM ((0 0 1 1, 4 0 1 1, 4 4 1 1, 0 0 1 1))"))).toEqual([[{ kind: "polygon", rings: [[0, 0, 4, 0, 4, 4, 0, 0]] }]]);
    expect(shapes(readWkt("MULTIPOINT M (1 2 3, (4 5 6))"))).toEqual([[{ kind: "point", rings: [[1, 2]] }, { kind: "point", rings: [[4, 5]] }]]);
    expect(shapes(readWkt("MULTILINESTRINGZ ((1 2 3, 4 5 6))"))).toEqual([[{ kind: "line", rings: [[1, 2, 4, 5]] }]]);
    expect(shapes(readWkt("MULTIPOLYGON Z (((0 0 9, 4 0 9, 4 4 9, 0 0 9)))"))).toEqual([[{ kind: "polygon", rings: [[0, 0, 4, 0, 4, 4, 0, 0]] }]]);
    expect(readWkt("LINESTRING Z EMPTY").warnings).toEqual([EMPTY_MAP, TAGS(1)]);
  });

  test("the warning counts each geometry with a tag, and each member of a collection has its own tag", () => {
    const data = readWkt("GEOMETRYCOLLECTION Z (POINT Z (1 2 3), POINT (4 5), POINT M (6 7 8))\nPOINT ZM (1 1 1 1)\nPOINT (2 2)");
    expect(data.warnings).toEqual([TAGS(4)]);
    expect(data.positions).toBe(5);
  });

  test("the extra ordinate is a number of the grammar, with no range", () => {
    expect(readWkt("POINT Z (1 2 -99999.5e3)").positions).toBe(1);
    expect(fault("POINT Z (1 2 0x10)")).toEqual(input(1, 14, 'the text "0x10" is not a number of WKT'));
  });

  test("a position has exactly the number of ordinates of its tag", () => {
    expect(fault("POINT (1 2 3)")).toEqual(input(1, 12, "a position of this geometry has exactly 2 numbers"));
    expect(fault("POINT (1)")).toEqual(input(1, 9, "a position of this geometry has exactly 2 numbers"));
    expect(fault("POINT Z (1 2)")).toEqual(input(1, 13, "a position of this geometry has exactly 3 numbers"));
    expect(fault("POINT M (1 2 3 4)")).toEqual(input(1, 16, "a position of this geometry has exactly 3 numbers"));
    expect(fault("POINT ZM (1 2 3)")).toEqual(input(1, 16, "a position of this geometry has exactly 4 numbers"));
    expect(fault("POINT ZM (1 2 3 4 5)")).toEqual(input(1, 19, "a position of this geometry has exactly 4 numbers"));
    expect(fault("LINESTRING (1 2, 3 4 5)")).toEqual(input(1, 22, "a position of this geometry has exactly 2 numbers"));
    expect(fault("LINESTRING (1, 2 3)")).toEqual(input(1, 14, "a position of this geometry has exactly 2 numbers"));
  });

  test("a keyword has no more than one tag, and another word after it rejects", () => {
    expect(fault("POINTZ M (1 2 3)")).toEqual(input(1, 8, '"(" or EMPTY is necessary here, and the source has "M"'));
    expect(fault("POINT Z Z (1 2 3)")).toEqual(input(1, 9, '"(" or EMPTY is necessary here, and the source has "Z"'));
    expect(fault("POINT MZ (1 2 3 4)")).toEqual(input(1, 7, '"(" or EMPTY is necessary here, and the source has "MZ"'));
    expect(fault("POINT 5")).toEqual(input(1, 7, '"(" or EMPTY is necessary here, and the source has "5"'));
    expect(fault("POINT")).toEqual(input(1, 6, '"(" or EMPTY is necessary here, and the source has the end of the source'));
  });
});

describe("the WKT reader: more than one geometry", () => {
  test("each geometry on its own line gives one feature, in the sequence of the source", () => {
    const data = readWkt("POINT (1 2)\nLINESTRING (3 4, 5 6)\n\n\nPOINT EMPTY\r\nPOLYGON ((0 0, 4 0, 4 4, 0 0))\n");
    expect(shapes(data)).toEqual([
      [{ kind: "point", rings: [[1, 2]] }],
      [{ kind: "line", rings: [[3, 4, 5, 6]] }],
      [],
      [{ kind: "polygon", rings: [[0, 0, 4, 0, 4, 4, 0, 0]] }],
    ]);
    expect(data.features.every((feature) => feature.properties === null)).toBe(true);
    expect(data.geometries).toEqual({ ...NO_COUNTS, Point: 2, LineString: 1, Polygon: 1 });
    expect(data.bounds).toEqual({ west: 0, south: 0, east: 5, north: 6 });
  });

  test("a geometry over more than one line is one geometry, and the next starts after its last line", () => {
    expect(readWkt("LINESTRING (\n1 2,\n3 4\n)\nPOINT (5 6)").features).toHaveLength(2);
    expect(fault("LINESTRING (\n1 2,\n3 4\n) POINT (5 6)")).toEqual(input(4, 3, "a geometry must start on a new line"));
  });

  test("two geometries on one line reject", () => {
    expect(fault("POINT (1 2) POINT (3 4)")).toEqual(input(1, 13, "a geometry must start on a new line"));
    expect(fault("POINT EMPTY POINT EMPTY")).toEqual(input(1, 13, "a geometry must start on a new line"));
    expect(fault("POINT (1 2) SRID=4326;POINT (3 4)")).toEqual(input(1, 13, "a geometry must start on a new line"));
    expect(fault("POINT (1 2), POINT (3 4)")).toEqual(input(1, 12, 'a geometry keyword is necessary here, and the source has ","'));
    expect(fault("POINT (1 2)\n)")).toEqual(input(2, 1, 'a geometry keyword is necessary here, and the source has ")"'));
    expect(fault("POINT (1 2)\n7")).toEqual(input(2, 1, 'a geometry keyword is necessary here, and the source has "7"'));
  });

  test("a source with no geometry rejects at its end", () => {
    expect(fault("")).toEqual(input(1, 1, "the wkt source has no geometry"));
    expect(fault("  \n\n ")).toEqual(input(3, 2, "the wkt source has no geometry"));
  });

  test(`${MAX_FEATURES} geometries pass, and one more rejects before its keyword is read`, () => {
    const lines = "POINT EMPTY\n".repeat(MAX_FEATURES);
    expect(readWkt(lines).features).toHaveLength(MAX_FEATURES);
    expect(fault(`${lines}POINT EMPTY`)).toEqual(limit(MAX_FEATURES + 1, 1, `the source has more than ${MAX_FEATURES} geometries`));
    expect(fault(`${lines}SRID=4326;POINT EMPTY`)).toEqual(limit(MAX_FEATURES + 1, 1, `the source has more than ${MAX_FEATURES} geometries`));
  });
});

describe("the WKT reader: the SRID prefix", () => {
  test("the prefix SRID=4326; is permitted before each top-level geometry", () => {
    expect(shapes(readWkt("SRID=4326;POINT (1 2)"))).toEqual([[{ kind: "point", rings: [[1, 2]] }]]);
    expect(shapes(readWkt("srid = 4326 ;\nPOINT (1 2)\nSRID=4326;POINT (3 4)"))).toEqual([[{ kind: "point", rings: [[1, 2]] }], [{ kind: "point", rings: [[3, 4]] }]]);
    expect(readWkt("SRID=04326;POINT EMPTY").features).toHaveLength(1);
  });

  test("another SRID rejects with E_UNSUPPORTED at its number", () => {
    const message = (srid: string): string => `the SRID ${srid} is not supported; the engine reads the SRID 4326 only, and it does not change coordinates`;
    expect(fault("SRID=3857;POINT (1 2)")).toEqual(unsupported(1, 6, message("3857")));
    expect(fault("POINT (1 2)\nSRID=0;POINT (1 2)")).toEqual(unsupported(2, 6, message("0")));
    expect(fault("SRID=43260;POINT (1 2)")).toEqual(unsupported(1, 6, message("43260")));
    expect(fault("SRID=432;POINT (1 2)")).toEqual(unsupported(1, 6, message("432")));
    expect(fault("SRID=999999999;POINT (1 2)")).toEqual(unsupported(1, 6, message("999999999")));
  });

  test("a prefix with a wrong form rejects", () => {
    const form = "the SRID prefix must have the form SRID=4326;";
    expect(fault("SRID 4326;POINT (1 2)")).toEqual(input(1, 6, form));
    expect(fault("SRID=;POINT (1 2)")).toEqual(input(1, 6, form));
    expect(fault("SRID=4326 POINT (1 2)")).toEqual(input(1, 11, form));
    expect(fault("SRID=-4326;POINT (1 2)")).toEqual(input(1, 6, form));
    expect(fault("SRID=4326.0;POINT (1 2)")).toEqual(input(1, 6, form));
    expect(fault("SRID=4e3;POINT (1 2)")).toEqual(input(1, 6, form));
    expect(fault("SRID=1234567890;POINT (1 2)")).toEqual(input(1, 6, form));
    expect(fault("SRID=4326;")).toEqual(input(1, 11, 'a geometry keyword is necessary here, and the source has the end of the source'));
    expect(fault("SRID=4326;SRID=4326;POINT (1 2)")).toEqual(input(1, 11, "a geometry has no more than one SRID prefix"));
  });

  test("a prefix before a member of a collection rejects", () => {
    expect(fault("GEOMETRYCOLLECTION (SRID=4326;POINT (1 2))")).toEqual(input(1, 21, "an SRID prefix is permitted only before a geometry of the top level"));
  });
});

describe("the WKT reader: the numbers", () => {
  test("a number has an optional sign, digits with an optional point, and an optional exponent", () => {
    const cases: [string, number][] = [
      ["7", 7],
      ["-7.5", -7.5],
      ["+7.5", 7.5],
      [".5", 0.5],
      ["-.5", -0.5],
      ["5.", 5],
      ["1e1", 10],
      ["1E1", 10],
      ["1.5e+1", 15],
      ["250e-1", 25],
      ["0012", 12],
      ["-0", -0],
    ];
    for (const [text, value] of cases) {
      const data = readWkt(`POINT (${text} 0)`);
      expect([text, data.features[0]?.shapes[0]?.rings[0]]).toEqual([text, [value, 0]]);
    }
  });

  test("a text outside the grammar rejects at its first character", () => {
    for (const text of ["0x1F", "1e", "1e+", "1.2.3", "--1", "+-1", ".", "-", "+", "1e5.5", "1f", "e5x", "0b1", "١"]) {
      const result = fault(`POINT (10 ${text})`);
      expect([text, result.code, result.line, result.column]).toEqual([text, "E_INPUT", 1, 11]);
    }
    expect(fault("POINT (0x1F 2)")).toEqual(input(1, 8, 'the text "0x1F" is not a number of WKT'));
    expect(fault("POINT (1 .)")).toEqual(input(1, 10, 'the text "." is not a number of WKT'));
    expect(fault("POINT (1 1e)")).toEqual(input(1, 10, 'the text "1e" is not a number of WKT'));
    expect(fault("POINT (1 5e5.5)")).toEqual(input(1, 10, 'the text "5e5.5" is not a number of WKT'));
    expect(fault("POINT (1 --1)")).toEqual(input(1, 10, 'the text "--1" is not a number of WKT'));
    expect(fault("POINT (1 1.2.3)")).toEqual(input(1, 10, 'the text "1.2.3" is not a number of WKT'));
  });

  test("Infinity and NaN are words, and they reject where a number is necessary", () => {
    expect(fault("POINT (Infinity 2)")).toEqual(input(1, 8, 'a number is necessary here, and the source has "Infinity"'));
    expect(fault("POINT (1 NaN)")).toEqual(input(1, 10, 'a number is necessary here, and the source has "NaN"'));
    expect(fault("POINT (1 -Infinity)")).toEqual(input(1, 10, 'the text "-Infinity" is not a number of WKT'));
  });

  test("a number that a double holds as an infinite value rejects", () => {
    expect(fault("POINT (1e999 2)")).toEqual(input(1, 8, "the number 1e999 is not finite"));
    expect(fault("POINT Z (1 2 -1e999)")).toEqual(input(1, 14, "the number -1e999 is not finite"));
  });

  test(`a number of ${MAX_WKT_NUMBER_CHARS} characters passes, and one more character rejects`, () => {
    const digits = `0.${"0".repeat(MAX_WKT_NUMBER_CHARS - 3)}5`;
    expect(digits).toHaveLength(MAX_WKT_NUMBER_CHARS);
    expect(readWkt(`POINT (${digits} 2)`).positions).toBe(1);
    expect(fault(`POINT (${digits}0 2)`)).toEqual(limit(1, 8, `a number is longer than ${MAX_WKT_NUMBER_CHARS} characters`));
    expect(fault(`POINT (${"9".repeat(5000)} 2)`).code).toBe("E_LIMIT");
  });

  test("X is the longitude and Y is the latitude, and each has its range", () => {
    expect(readWkt("MULTIPOINT (-180 -90, 180 90)").bounds).toEqual({ west: -180, south: -90, east: 180, north: 90 });
    expect(shapes(readWkt("POINT (120 45)"))).toEqual([[{ kind: "point", rings: [[120, 45]] }]]);
    expect(readWkt("POINT (-30 -10)").bounds).toEqual({ west: -30, south: -10, east: -30, north: -10 });
    expect(fault("POINT (180.5 0)")).toEqual(input(1, 8, "the longitude 180.5 is outside the range from -180 to 180"));
    expect(fault("POINT (-180.5 0)")).toEqual(input(1, 8, "the longitude -180.5 is outside the range from -180 to 180"));
    expect(fault("POINT (0 90.5)")).toEqual(input(1, 8, "the latitude 90.5 is outside the range from -90 to 90"));
    expect(fault("POINT (0 -90.5)")).toEqual(input(1, 8, "the latitude -90.5 is outside the range from -90 to 90"));
    expect(fault("LINESTRING (0 0,\n  45 120)")).toEqual(input(2, 3, "the latitude 120 is outside the range from -90 to 90"));
  });
});

describe("the WKT reader: the faults of the grammar", () => {
  test("a character that is not part of a token rejects with its code point", () => {
    expect(fault("POINT (1 2) # a comment")).toEqual(input(1, 13, "the character U+0023 is not part of a WKT token"));
    expect(fault("POINT [1 2]")).toEqual(input(1, 7, "the character U+005B is not part of a WKT token"));
    expect(fault('POINT ("1" 2)')).toEqual(input(1, 8, "the character U+0022 is not part of a WKT token"));
    expect(fault("POINT (1 2)\u00a0")).toEqual(input(1, 12, "the character U+00A0 is not part of a WKT token"));
    expect(fault("\ufeffPOINT (1 2)")).toEqual(input(1, 1, "the character U+FEFF is not part of a WKT token"));
    expect(fault("POINT\u0000(1 2)")).toEqual(input(1, 6, "the character U+0000 is not part of a WKT token"));
    expect(fault("POINT_Z (1 2 3)")).toEqual(input(1, 6, "the character U+005F is not part of a WKT token"));
  });

  test("a word that is not a keyword rejects, and a long word is cut in the message", () => {
    expect(fault("PONT (1 2)")).toEqual(input(1, 1, 'the word "PONT" is not a geometry keyword of WKT'));
    expect(fault("Z (1 2)")).toEqual(input(1, 1, 'the word "Z" is not a geometry keyword of WKT'));
    expect(fault("EMPTY")).toEqual(input(1, 1, 'the word "EMPTY" is not a geometry keyword of WKT'));
    expect(fault("POINTZZ (1 2)")).toEqual(input(1, 1, 'the word "POINTZZ" is not a geometry keyword of WKT'));
    expect(fault("POINTS (1 2)")).toEqual(input(1, 1, 'the word "POINTS" is not a geometry keyword of WKT'));
    expect(fault(`${"A".repeat(300)} (1 2)`)).toEqual(input(1, 1, `the word "${"A".repeat(40)}..." is not a geometry keyword of WKT`));
    expect(fault("POINT (1 2)\nfoo")).toEqual(input(2, 1, 'the word "foo" is not a geometry keyword of WKT'));
  });

  test("a geometry type that the stage does not draw rejects with E_UNSUPPORTED", () => {
    for (const keyword of ["CIRCULARSTRING", "COMPOUNDCURVE", "CURVEPOLYGON", "MULTICURVE", "MULTISURFACE", "POLYHEDRALSURFACE", "TIN", "TRIANGLE"]) {
      expect(fault(`${keyword} (0 0, 1 1, 2 0)`)).toEqual(unsupported(1, 1, `the geometry type ${keyword} is not supported`));
    }
    expect(fault("POINT EMPTY\n  triangle z ((0 0 0, 1 1 0, 2 0 0, 0 0 0))")).toEqual(unsupported(2, 3, "the geometry type TRIANGLE is not supported"));
    expect(fault("TINZ EMPTY")).toEqual(unsupported(1, 1, "the geometry type TIN is not supported"));
    expect(fault("GEOMETRYCOLLECTION (TIN EMPTY)")).toEqual(unsupported(1, 21, "the geometry type TIN is not supported"));
  });

  test("an absent parenthesis or an absent comma rejects at the token that is there", () => {
    expect(fault("POINT (1 2")).toEqual(input(1, 11, '")" is necessary here, and the source has the end of the source'));
    expect(fault("POINT (1 2,")).toEqual(input(1, 11, '")" is necessary here, and the source has ","'));
    expect(fault("POINT ((1 2))")).toEqual(input(1, 8, 'a number is necessary here, and the source has "("'));
    expect(fault("LINESTRING (1 2 3 4)")).toEqual(input(1, 17, "a position of this geometry has exactly 2 numbers"));
    expect(fault("LINESTRING (1 2, 3 4")).toEqual(input(1, 21, '"," or ")" is necessary here, and the source has the end of the source'));
    expect(fault("LINESTRING (1 2; 3 4)")).toEqual(input(1, 16, '"," or ")" is necessary here, and the source has ";"'));
    expect(fault("LINESTRING (1 2, 3 4,)")).toEqual(input(1, 22, 'a number is necessary here, and the source has ")"'));
    expect(fault("LINESTRING ((1 2), (3 4))")).toEqual(input(1, 13, 'a number is necessary here, and the source has "("'));
    expect(fault("POLYGON (0 0, 4 0, 4 4, 0 0)")).toEqual(input(1, 10, '"(" is necessary here, and the source has "0"'));
    expect(fault("POLYGON ((0 0, 4 0, 4 4, 0 0) (1 1, 2 1, 2 2, 1 1))")).toEqual(input(1, 31, '"," or ")" is necessary here, and the source has "("'));
    expect(fault("POLYGON ()")).toEqual(input(1, 10, '"(" is necessary here, and the source has ")"'));
    expect(fault("MULTIPOINT ()")).toEqual(input(1, 13, 'a number is necessary here, and the source has ")"'));
    expect(fault("MULTIPOINT ((1 2)")).toEqual(input(1, 18, '"," or ")" is necessary here, and the source has the end of the source'));
    expect(fault("MULTIPOINT ((1 2, 3 4))")).toEqual(input(1, 17, '")" is necessary here, and the source has ","'));
    expect(fault("MULTILINESTRING (1 2, 3 4)")).toEqual(input(1, 18, '"(" is necessary here, and the source has "1"'));
    expect(fault("MULTIPOLYGON ((0 0, 4 0, 4 4, 0 0))")).toEqual(input(1, 16, '"(" is necessary here, and the source has "0"'));
    expect(fault("GEOMETRYCOLLECTION ()")).toEqual(input(1, 21, 'a geometry keyword is necessary here, and the source has ")"'));
    expect(fault("GEOMETRYCOLLECTION (POINT (1 2) POINT (3 4))")).toEqual(input(1, 33, '"," or ")" is necessary here, and the source has "POINT"'));
    expect(fault("GEOMETRYCOLLECTION (POINT (1 2),)")).toEqual(input(1, 33, 'a geometry keyword is necessary here, and the source has ")"'));
    expect(fault("GEOMETRYCOLLECTION (POINT (1 2)")).toEqual(input(1, 32, '"," or ")" is necessary here, and the source has the end of the source'));
    expect(fault("POINT = (1 2)")).toEqual(input(1, 7, '"(" or EMPTY is necessary here, and the source has "="'));
  });

  test("a long token of the source is cut in the message", () => {
    expect(fault(`POINT ${"B".repeat(41)}`)).toEqual(input(1, 7, `"(" or EMPTY is necessary here, and the source has "${"B".repeat(40)}..."`));
    expect(fault(`POINT ${"B".repeat(40)}`)).toEqual(input(1, 7, `"(" or EMPTY is necessary here, and the source has "${"B".repeat(40)}"`));
  });

  test("a line needs two positions, and a ring needs four positions and must be closed", () => {
    expect(fault("LINESTRING (1 2)")).toEqual(input(1, 12, "a line needs two or more positions"));
    expect(fault("MULTILINESTRING ((1 2, 3 4),\n (5 6))")).toEqual(input(2, 2, "a line needs two or more positions"));
    expect(fault("POLYGON ((0 0, 4 0, 0 0))")).toEqual(input(1, 10, "a ring needs four or more positions"));
    expect(fault("POLYGON ((0 0, 4 0, 4 4, 0 0), (1 1, 2 2, 1 1))")).toEqual(input(1, 32, "a ring needs four or more positions"));
    expect(fault("POLYGON ((0 0, 4 0, 4 4, 0 1))")).toEqual(input(1, 10, "the first position of a ring must be equal to its last position"));
    expect(fault("POLYGON ((0 0, 4 0, 4 4, 1 0))")).toEqual(input(1, 10, "the first position of a ring must be equal to its last position"));
    expect(fault("MULTIPOLYGON (((0 0, 4 0, 4 4, 0 0)), ((0 0, 4 0, 4 4, 4 0)))")).toEqual(input(1, 40, "the first position of a ring must be equal to its last position"));
    expect(readWkt("LINESTRING (1 2, 1 2)").positions).toBe(2);
    expect(readWkt("POLYGON ((0 0, 0 0, 0 0, 0 0))").positions).toBe(4);
  });

  test("the column counts UTF-16 code units from the start of the line, and a tab is one unit", () => {
    expect(fault("POINT\t(\t1\t2\t]")).toEqual(input(1, 13, "the character U+005D is not part of a WKT token"));
    expect(fault("POINT (1 2)\r\nPOINT (\r\n 1 x)")).toEqual(input(3, 4, 'a number is necessary here, and the source has "x"'));
    expect(fault("POINT (1 \ud83d\ude00)")).toEqual(input(1, 10, "the character U+D83D is not part of a WKT token"));
  });
});

describe("the WKT reader: the limits and the warnings", () => {
  const line = (count: number): string => Array.from({ length: count }, (_, index) => `${(index % 100) / 10} ${(index % 50) / 10}`).join(", ");

  test(`a line of ${MAX_LINE_POSITIONS} positions passes, and one more rejects at that position`, () => {
    const positions = line(MAX_LINE_POSITIONS);
    expect(readWkt(`LINESTRING (${positions})`).positions).toBe(MAX_LINE_POSITIONS);
    const result = fault(`LINESTRING (${positions},\n7 7)`);
    expect(result).toEqual(limit(2, 1, `a ring or a line has more than ${MAX_LINE_POSITIONS} positions`));
    const ring = fault(`POLYGON ((${positions},\n0 0))`);
    expect(ring).toEqual(limit(2, 1, `a ring or a line has more than ${MAX_LINE_POSITIONS} positions`));
  });

  test(`${MAX_POSITIONS} positions pass, and one more rejects at that position`, () => {
    const part = `(${line(MAX_LINE_POSITIONS)})`;
    const parts = Array.from({ length: MAX_POSITIONS / MAX_LINE_POSITIONS }, () => part).join(",\n");
    expect(readWkt(`MULTILINESTRING (${parts})`).positions).toBe(MAX_POSITIONS);
    expect(fault(`MULTILINESTRING (${parts})\nPOINT (1 2)`)).toEqual(limit(6, 8, `the source has more than ${MAX_POSITIONS} positions`));
    expect(fault(`MULTILINESTRING (${parts})\nMULTIPOINT (1 2)`)).toEqual(limit(6, 13, `the source has more than ${MAX_POSITIONS} positions`));
  });

  test(`${MAX_COLLECTION_NESTING} levels of GEOMETRYCOLLECTION pass, and one more rejects at its keyword`, () => {
    const nest = (levels: number): string => `${"GEOMETRYCOLLECTION (".repeat(levels)}POINT (1 2)${")".repeat(levels)}`;
    expect(readWkt(nest(MAX_COLLECTION_NESTING)).geometries.GeometryCollection).toBe(MAX_COLLECTION_NESTING);
    expect(fault(nest(MAX_COLLECTION_NESTING + 1))).toEqual(
      limit(1, 20 * MAX_COLLECTION_NESTING + 1, `the GEOMETRYCOLLECTION geometries nest deeper than ${MAX_COLLECTION_NESTING} levels`),
    );
    expect(fault(`${"GEOMETRYCOLLECTION (".repeat(5000)}`).code).toBe("E_LIMIT");
  });

  test("a line or a polygon with a longitude span over 180 degrees gives one warning with the count", () => {
    expect(readWkt("LINESTRING (-170 0, 170 0)").warnings).toEqual([WIDE(1)]);
    expect(readWkt("LINESTRING (-90 0, 90 0)").warnings).toEqual([]);
    expect(readWkt("LINESTRING (100 -85, 101 85)").warnings).toEqual([]);
    expect(readWkt("LINESTRING (-90 0, 90.5 0)\nPOLYGON ((-100 0, 100 0, 100 5, -100 0), (0 1, 1 1, 1 2, 0 1))\nMULTIPOINT (-170 0, 170 0)").warnings).toEqual([WIDE(2)]);
    expect(readWkt("POLYGON ((0 0, 4 0, 4 4, 0 0), (-170 1, 170 1, 170 2, -170 1))").warnings).toEqual([]);
    expect(readWkt("LINESTRING Z (-170 0 1, 170 0 1)").warnings).toEqual([WIDE(1), TAGS(1)]);
  });

  test("the reader adds the characters of the source to the count of the scan work", () => {
    const source = "LINESTRING (1 2, 3 4)\nPOINT EMPTY\n";
    scanWork.characters = 0;
    readWkt(source);
    expect(scanWork.characters).toBe(source.length);
  });

  test("the reader does the same work for the same source, and the work is linear", () => {
    const small = `LINESTRING (${line(1000)})`;
    const large = `LINESTRING (${line(10000)})`;
    const time = (source: string): number => {
      const start = performance.now();
      for (let run = 0; run < 5; run += 1) readWkt(source);
      return performance.now() - start;
    };
    time(small);
    expect(time(large)).toBeLessThan(Math.max(50, time(small) * 60));
    expect(readWkt(small)).toEqual(readWkt(small));
  });
});
