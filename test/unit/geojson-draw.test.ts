import { describe, expect, test } from "bun:test";
import { drawMap, featureStyle, labelText, MAX_LABEL_CHARS, type MapOptions } from "../../src/geojson/draw.ts";
import { readGeoJson } from "../../src/geojson/reader.ts";
import { readMapOptions, readProjection, renderGeoJsonSvg } from "../../src/geojson/render.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import { rejection } from "../support/rejections.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const DEFAULTS: MapOptions = { projection: "equirectangular", width: 800, height: 600, graticule: false, scaleBar: false };
const draw = (value: unknown, options: Partial<MapOptions> = {}) => drawMap(readGeoJson(JSON.stringify(value)), { ...DEFAULTS, ...options });
const lines = (svg: string): string[] => svg.trimEnd().split("\n");
const feature = (geometry: unknown, properties: unknown = null): unknown => ({ type: "Feature", properties, geometry });
const collection = (...features: unknown[]): unknown => ({ type: "FeatureCollection", features });

/**
 * Two points with the bounds 0 to 10 degrees east and 2.5 degrees south to 2.5 degrees north. The middle latitude is
 * 0, so the factor of the projection is 1. On the default page the scale is 76 pixels for each degree.
 */
const WEST = [0, -2.5];
const EAST = [10, 2.5];
const POINTS = { type: "MultiPoint", coordinates: [WEST, EAST] };
const OUTSIDE = [[0, -2.5], [10, -2.5], [10, 2.5], [0, 2.5], [0, -2.5]];
const HOLE = [[4, -1], [4, 1], [6, 1], [6, -1], [4, -1]];
const HEAD = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">';
const PAPER = '<rect width="800" height="600" fill="#fff"/>';
const circle = (x: number, y: number, fill = "#7e7e7e"): string => `<circle cx="${x}" cy="${y}" r="4" fill="${fill}" stroke="#fff" stroke-width="1"/>`;
const label = (x: number, y: number, anchor: string, value: string): string =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="sans-serif" font-size="11" fill="#000">${value}</text>`;
const small = (x: number, y: number, anchor: string, value: string): string =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="sans-serif" font-size="10" fill="#555">${value}</text>`;

describe("the drawing of a map: the page and the fit", () => {
  test("two points draw as two circles, with a margin of 20 pixels and the data at the middle", () => {
    const out = draw(POINTS);
    expect(lines(out.svg)).toEqual([HEAD, PAPER, circle(20, 490), circle(780, 110), "</svg>"]);
    expect(out.svg.endsWith("</svg>\n")).toBe(true);
    expect([out.width, out.height, out.warnings, out.labels]).toEqual([800, 600, [], []]);
  });

  test("the options width and height give the size of the page", () => {
    const out = draw(POINTS, { width: 400, height: 300 });
    expect(lines(out.svg)).toEqual([
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">',
      '<rect width="400" height="300" fill="#fff"/>',
      circle(20, 240),
      circle(380, 60),
      "</svg>",
    ]);
    expect([out.width, out.height]).toEqual([400, 300]);
  });

  test("one point draws at the middle of the page", () => {
    expect(lines(draw({ type: "Point", coordinates: [12, 34] }).svg)).toEqual([HEAD, PAPER, circle(400, 300), "</svg>"]);
  });

  test("points on one parallel draw on one row at the middle of the height", () => {
    // The latitude takes the extent of the longitude, 10 degrees. The scale is then 560 / 10.
    expect(lines(draw({ type: "MultiPoint", coordinates: [[0, 0], [10, 0]] }).svg)).toEqual([HEAD, PAPER, circle(120, 300), circle(680, 300), "</svg>"]);
  });

  test("points on one meridian draw on one column at the middle of the width", () => {
    expect(lines(draw({ type: "MultiPoint", coordinates: [[7, -5], [7, 5]] }).svg)).toEqual([HEAD, PAPER, circle(400, 580), circle(400, 20), "</svg>"]);
  });

  test("the middle latitude of the data scales the x direction", () => {
    // The bounds are 10 degrees by 4 degrees at 60 degrees north: 5 units by 4 units. The scale is 560 / 4 = 140.
    const out = draw({ type: "MultiPoint", coordinates: [[0, 58], [10, 62]] });
    expect(lines(out.svg)).toEqual([HEAD, PAPER, circle(50, 580), circle(750, 20), "</svg>"]);
  });

  test("a source with no position draws an empty page, also with the graticule and the scale bar", () => {
    const out = draw(collection(), { graticule: true, scaleBar: true });
    expect(lines(out.svg)).toEqual([HEAD, PAPER, "</svg>"]);
    expect(out.warnings).toEqual(["the source has no position; the map is empty"]);
  });

  test("the same source gives the same text", () => {
    expect(draw(POINTS).svg).toBe(draw(POINTS).svg);
  });

  test("a number of the drawing has no more than 2 decimals", () => {
    // The scale is 760 / 3 = 253.333. The top is 20 + (560 - 506.667) / 2 = 46.667.
    const out = draw({ type: "MultiPoint", coordinates: [[0, -1], [3, 1], [1, -0.3333333]] });
    expect(out.svg).toContain(circle(273.33, 384.44));
  });
});

describe("the drawing of a map: lines and polygons", () => {
  test("a line draws as one open path with the default style", () => {
    const out = draw({ type: "LineString", coordinates: [[0, -2.5], [10, -2.5], [10, 2.5]] });
    expect(lines(out.svg)).toEqual([
      HEAD,
      PAPER,
      '<path d="M20 490L780 490 780 110" fill="none" stroke="#555555" stroke-width="2" stroke-opacity="1" stroke-linejoin="round" stroke-linecap="round"/>',
      "</svg>",
    ]);
  });

  test("a polygon with a hole draws as one path with the even-odd rule", () => {
    const out = draw({ type: "Polygon", coordinates: [OUTSIDE, HOLE] });
    expect(lines(out.svg)).toEqual([
      HEAD,
      PAPER,
      '<path d="M20 490L780 490 780 110 20 110 20 490ZM324 376L324 224 476 224 476 376 324 376Z" fill-rule="evenodd" fill="#555555" fill-opacity="0.6" stroke="#555555" stroke-width="2" stroke-opacity="1" stroke-linejoin="round"/>',
      "</svg>",
    ]);
  });

  test("each part of a Multi type and each member of a collection draws as its own element, in sequence", () => {
    const out = draw({
      type: "GeometryCollection",
      geometries: [
        { type: "MultiLineString", coordinates: [[WEST, EAST], [[0, 2.5], [10, -2.5]]] },
        { type: "MultiPolygon", coordinates: [[OUTSIDE], [HOLE]] },
        { type: "Point", coordinates: [5, 0] },
      ],
    });
    const kinds = lines(out.svg).slice(2, -1).map((line) => line.slice(0, line.indexOf('"', 12)));
    expect(kinds).toEqual(['<path d="M20 490L780 110', '<path d="M20 110L780 490', '<path d="M20 490L780 490 780 110 20 110 20 490Z', '<path d="M324 376L324 224 476 224 476 376 324 376Z', '<circle cx="400']);
  });

  test("the features draw in the sequence of the source", () => {
    const out = draw(collection(feature({ type: "Point", coordinates: WEST }), feature(null), feature({ type: "Polygon", coordinates: [OUTSIDE] }), feature({ type: "Point", coordinates: EAST })));
    expect(lines(out.svg).slice(2, -1).map((line) => line.slice(1, 5))).toEqual(["circ", "path", "circ"]);
  });
});

describe("the style of a feature", () => {
  const style = (properties: Record<string, unknown> | null) => {
    const bad = new Map<string, number>();
    return { style: featureStyle(properties, bad), bad: [...bad.entries()] };
  };
  const DEFAULT_STYLE = { stroke: "#555555", strokeWidth: 2, strokeOpacity: 1, fill: "#555555", fillOpacity: 0.6, markerColor: "#7e7e7e" };

  test("null properties and absent properties give the defaults of simplestyle", () => {
    expect(style(null)).toEqual({ style: DEFAULT_STYLE, bad: [] });
    expect(style({ name: "x" })).toEqual({ style: DEFAULT_STYLE, bad: [] });
  });

  test("each property that matches its pattern applies", () => {
    expect(style({ stroke: "#abc", "stroke-width": 3.5, "stroke-opacity": 0.25, fill: "#A1B2C3", "fill-opacity": 0, "marker-color": "#000000" })).toEqual({
      style: { stroke: "#abc", strokeWidth: 3.5, strokeOpacity: 0.25, fill: "#A1B2C3", fillOpacity: 0, markerColor: "#000000" },
      bad: [],
    });
  });

  test("the limits of each number range are inside the range", () => {
    expect(style({ "stroke-width": 0, "stroke-opacity": 0, "fill-opacity": 1 }).style).toMatchObject({ strokeWidth: 0, strokeOpacity: 0, fillOpacity: 1 });
    expect(style({ "stroke-width": 20, "stroke-opacity": 1 })).toEqual({ style: { ...DEFAULT_STYLE, strokeWidth: 20, strokeOpacity: 1 }, bad: [] });
  });

  test("a colour that is not #rgb or #rrggbb is ignored", () => {
    const values = ["red", "#12", "#1234", "#12345", "#1234567", "#ggg", "abc", " #abc", "#abc ", "#abc\n", "rgb(1,2,3)", "url(#a)", '#abc" onload="x', "", 0x123456, null, true, ["#abc"], { a: 1 }];
    for (const value of values) {
      for (const [name, field] of [["stroke", "stroke"], ["fill", "fill"], ["marker-color", "markerColor"]] as const) {
        const out = style({ [name]: value });
        expect([value, name, out.style[field], out.bad]).toEqual([value, name, DEFAULT_STYLE[field], [[name, 1]]]);
      }
    }
  });

  test("a number outside its range, and a value that is not a JSON number, is ignored", () => {
    const cases: [string, unknown][] = [
      ["stroke-width", -0.1], ["stroke-width", 20.5], ["stroke-width", "3"], ["stroke-width", null], ["stroke-width", [3]], ["stroke-width", true],
      ["stroke-opacity", -0.01], ["stroke-opacity", 1.01], ["stroke-opacity", "0.5"],
      ["fill-opacity", -1], ["fill-opacity", 2], ["fill-opacity", "1"],
    ];
    for (const [name, value] of cases) {
      const out = style({ [name]: value });
      expect([name, value, out.style, out.bad]).toEqual([name, value, DEFAULT_STYLE, [[name, 1]]]);
    }
  });

  test("the count of a bad property name grows with each feature", () => {
    const bad = new Map<string, number>();
    featureStyle({ stroke: "red", fill: "blue" }, bad);
    featureStyle({ stroke: "green" }, bad);
    featureStyle({ stroke: "#fff" }, bad);
    expect([...bad.entries()]).toEqual([["stroke", 2], ["fill", 1]]);
  });

  test("the style of a feature goes into the attributes of its shapes", () => {
    const properties = { stroke: "#123", "stroke-width": 1.5, "stroke-opacity": 0.5, fill: "#abcdef", "fill-opacity": 0.25, "marker-color": "#f00" };
    const out = draw(collection(feature({ type: "GeometryCollection", geometries: [{ type: "Polygon", coordinates: [OUTSIDE] }, { type: "LineString", coordinates: [WEST, EAST] }, { type: "Point", coordinates: WEST }] }, properties)));
    expect(lines(out.svg).slice(2, -1)).toEqual([
      '<path d="M20 490L780 490 780 110 20 110 20 490Z" fill-rule="evenodd" fill="#abcdef" fill-opacity="0.25" stroke="#123" stroke-width="1.5" stroke-opacity="0.5" stroke-linejoin="round"/>',
      '<path d="M20 490L780 110" fill="none" stroke="#123" stroke-width="1.5" stroke-opacity="0.5" stroke-linejoin="round" stroke-linecap="round"/>',
      circle(20, 490, "#f00"),
    ]);
    expect(out.warnings).toEqual([]);
  });

  test("a bad value is never in the output, and each property name gives one warning with its number of features", () => {
    const bad = { stroke: "javascript:alert(1)", fill: 'x" onload="alert(2)', "stroke-width": "9em", "stroke-opacity": 7, "fill-opacity": "<b>", "marker-color": "url(#evil)" };
    const out = draw(collection(feature({ type: "Polygon", coordinates: [OUTSIDE] }, bad), feature({ type: "Point", coordinates: WEST }, { ...bad, "fill-opacity": 0.5 }), feature({ type: "Point", coordinates: EAST }, { stroke: "#000" })));
    expect(out.warnings).toEqual([
      "features with a value of the style property stroke outside its pattern: 2; the default applies",
      "features with a value of the style property stroke-width outside its pattern: 2; the default applies",
      "features with a value of the style property stroke-opacity outside its pattern: 2; the default applies",
      "features with a value of the style property fill outside its pattern: 2; the default applies",
      "features with a value of the style property fill-opacity outside its pattern: 1; the default applies",
      "features with a value of the style property marker-color outside its pattern: 2; the default applies",
    ]);
    for (const part of ["javascript", "alert", "onload", "9em", "evil", "<b>", "url("]) expect([part, out.svg.includes(part)]).toEqual([part, false]);
    expect(out.warnings.join(" ")).not.toContain("alert");
    expect(lines(out.svg)[2]).toContain('fill="#555555" fill-opacity="0.6" stroke="#555555" stroke-width="2" stroke-opacity="1"');
    expect(sanitizeSvg(out.svg).svg).toBe(out.svg);
  });
});

describe("the label of a feature", () => {
  test("a string and a finite number give a label, and each other value gives none", () => {
    expect(labelText({ name: "Well 12" }, "name")).toBe("Well 12");
    expect(labelText({ name: 42 }, "name")).toBe("42");
    expect(labelText({ name: -1.5 }, "name")).toBe("-1.5");
    expect(labelText({ name: 0 }, "name")).toBe("0");
    for (const value of ["", null, true, false, ["a"], { a: 1 }, undefined]) expect([value, labelText({ name: value }, "name")]).toEqual([value, undefined]);
    expect(labelText({ other: "x" }, "name")).toBeUndefined();
    expect(labelText(null, "name")).toBeUndefined();
    expect(labelText({ name: "x" }, undefined)).toBeUndefined();
    expect(labelText({ undefined: "x" }, undefined)).toBeUndefined();
  });

  test("a property of the prototype of an object is not a label", () => {
    expect(labelText({}, "constructor")).toBeUndefined();
    expect(labelText({}, "toString")).toBeUndefined();
  });

  test("a label over 64 characters is cut to 64 characters and the mark", () => {
    expect(MAX_LABEL_CHARS).toBe(64);
    expect(labelText({ name: "a".repeat(64) }, "name")).toBe("a".repeat(64));
    expect(labelText({ name: "a".repeat(65) }, "name")).toBe(`${"a".repeat(64)}…`);
    expect(labelText({ name: "b".repeat(100000) }, "name")).toBe(`${"b".repeat(64)}…`);
  });

  test("the cut counts a character outside the basic plane as one character and does not split it", () => {
    expect(labelText({ name: "😀".repeat(64) }, "name")).toBe("😀".repeat(64));
    expect(labelText({ name: "😀".repeat(65) }, "name")).toBe(`${"😀".repeat(64)}…`);
    expect(labelText({ name: `a${"😀".repeat(70)}` }, "name")).toBe(`a${"😀".repeat(63)}…`);
  });

  test("the label of a point is on its right", () => {
    const out = draw(collection(feature({ type: "Point", coordinates: WEST }, { name: "West" }), feature({ type: "Point", coordinates: EAST }, { name: 7 })), { label: "name" });
    expect(lines(out.svg).slice(2, -1)).toEqual([circle(20, 490), circle(780, 110), label(27, 494, "start", "West"), label(787, 114, "start", "7")]);
    expect(out.labels).toEqual(["West", "7"]);
  });

  test("the label of a line is above the point at half of its length", () => {
    const out = draw(feature({ type: "LineString", coordinates: [[0, -2.5], [10, -2.5], [10, 2.5]] }, { name: "Route" }), { label: "name" });
    expect(lines(out.svg)[3]).toBe(label(590, 484, "middle", "Route"));
  });

  test("the label of a polygon is at the centroid of its outside ring", () => {
    const out = draw(feature({ type: "Polygon", coordinates: [OUTSIDE, HOLE] }, { name: "Area" }), { label: "name" });
    expect(lines(out.svg)[3]).toBe(label(400, 304, "middle", "Area"));
    // An L shape: the centroid is at 5/3 of 4 units from the west and from the south.
    const corner = draw(feature({ type: "Polygon", coordinates: [[[0, -2], [4, -2], [4, 0], [2, 0], [2, 2], [0, 2], [0, -2]]] }, { name: "L" }), { label: "name" });
    expect(lines(corner.svg)[3]).toBe(label(353.33, 350.67, "middle", "L"));
  });

  test("a feature has one label, at the first part of its geometry", () => {
    const out = draw(feature({ type: "MultiPoint", coordinates: [EAST, WEST] }, { name: "Two" }), { label: "name" });
    expect(lines(out.svg).slice(4, -1)).toEqual([label(787, 114, "start", "Two")]);
    const none = draw(collection(feature(null, { name: "Nothing" }), feature({ type: "Point", coordinates: WEST }, { name: "" }), feature({ type: "Point", coordinates: EAST })), { label: "name" });
    expect(none.svg).not.toContain("<text");
    expect(none.labels).toEqual([]);
  });

  test("the labels are above each shape, and no label draws without the option", () => {
    const source = collection(feature({ type: "Point", coordinates: WEST }, { name: "A" }), feature({ type: "Point", coordinates: EAST }, { name: "B" }));
    expect(lines(draw(source, { label: "name" }).svg).slice(2, -1).map((line) => line.slice(1, 5))).toEqual(["circ", "circ", "text", "text"]);
    expect(draw(source).svg).not.toContain("<text");
    expect(draw(source, { label: "title" }).svg).not.toContain("<text");
  });

  test("a label goes through escapeXml", () => {
    const out = draw(feature({ type: "Point", coordinates: WEST }, { name: `<script>&"'</script>` }), { label: "name" });
    expect(out.svg).toContain(">&lt;script&gt;&amp;&quot;&apos;&lt;/script&gt;</text>");
    expect(out.svg).not.toContain("<script");
    expect(xmlErrors(out.svg)).toEqual([]);
  });
});

describe("the graticule and the scale bar", () => {
  test("the graticule has a margin of 40 pixels, a frame at the bounds, lines at a round step and degree labels", () => {
    const out = draw(POINTS, { graticule: true });
    expect(lines(out.svg)).toEqual([
      HEAD,
      PAPER,
      '<path d="M40 120V480M184 120V480M328 120V480M472 120V480M616 120V480M760 120V480M40 444H760M40 300H760M40 156H760" fill="none" stroke="#ccc" stroke-width="0.5"/>',
      '<rect x="40" y="120" width="720" height="360" fill="none" stroke="#999" stroke-width="1"/>',
      small(40, 494, "middle", "0°"),
      small(184, 494, "middle", "2°E"),
      small(328, 494, "middle", "4°E"),
      small(472, 494, "middle", "6°E"),
      small(616, 494, "middle", "8°E"),
      small(760, 494, "middle", "10°E"),
      small(35, 447.5, "end", "2°S"),
      small(35, 303.5, "end", "0°"),
      small(35, 159.5, "end", "2°N"),
      circle(40, 480),
      circle(760, 120),
      "</svg>",
    ]);
  });

  test("a graticule with no line inside the bounds has the frame only", () => {
    // The extent is 0.0008 degrees, so the step is 0.001. No multiple of 0.001 is from 0.0011 to 0.0019.
    const out = draw({ type: "MultiPoint", coordinates: [[0.0011, 0.0011], [0.0019, 0.0019]] }, { graticule: true });
    expect(out.svg).not.toContain('stroke="#ccc"');
    expect(out.svg).toContain('stroke="#999"');
    expect(out.svg).not.toContain("<text");
  });

  test("the graticule of one point shows the padded bounds", () => {
    const out = draw({ type: "Point", coordinates: [10, 20] }, { graticule: true });
    expect(out.svg).toContain(">9.6°E</text>");
    expect(out.svg).toContain(">10.4°E</text>");
    expect(out.svg).toContain(">19.6°N</text>");
    expect(out.svg).toContain(">20.4°N</text>");
    expect(out.svg.match(/<text /g)).toHaveLength(10);
  });

  test("the scale bar has 40 pixels below the data, a round length and its text", () => {
    const out = draw(POINTS, { scaleBar: true });
    expect(lines(out.svg)).toEqual([
      HEAD,
      PAPER,
      circle(20, 470),
      circle(780, 90),
      '<path d="M20 570H156.7M20 566V574M156.7 566V574" fill="none" stroke="#000" stroke-width="1.5"/>',
      '<text x="88.35" y="586" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#000">200 km</text>',
      "</svg>",
    ]);
    expect(out.warnings).toEqual([]);
  });

  test("the graticule and the scale bar together keep their spaces", () => {
    const out = draw(POINTS, { graticule: true, scaleBar: true });
    expect(out.svg).toContain('<rect x="40" y="100" width="720" height="360" fill="none" stroke="#999" stroke-width="1"/>');
    expect(out.svg).toContain(small(40, 474, "middle", "0°"));
    // 72 pixels are 111.19508 km. A quarter of the page is 200 pixels, or 308.9 km. The bar has 200 km, or 129.5 pixels.
    expect(out.svg).toContain('<path d="M40 550H169.5M40 546V554M169.5 546V554" fill="none" stroke="#000" stroke-width="1.5"/>');
    expect(out.svg).toContain(">200 km</text>");
  });

  test("the scale bar of a small area has a length under 1 km", () => {
    const out = draw({ type: "MultiPoint", coordinates: [[0, -0.001], [0.004, 0.001]] }, { scaleBar: true });
    // 0.004 degrees are 760 pixels, so 200 pixels are 0.11705 km. The bar has 0.1 km.
    expect(out.svg).toContain(">0.1 km</text>");
  });

  test("mercator has no scale bar: the render gives one warning and keeps no space for the bar", () => {
    const out = draw(POINTS, { projection: "mercator", scaleBar: true });
    expect(out.warnings).toEqual(["the scale bar needs the projection equirectangular; the map has no scale bar"]);
    expect(out.svg).not.toContain("km");
    expect(out.svg).toBe(draw(POINTS, { projection: "mercator" }).svg);
  });
});

describe("the mercator projection of a map", () => {
  test("the y positions use the mercator formula", () => {
    // The bounds are 0 to 60 degrees north: y is 0 to 75.456129. The scale is 560 / 75.456129. The parallel of 45 degrees has y 50.498987.
    const out = draw({ type: "MultiPoint", coordinates: [[0, 0], [10, 60], [5, 45]] }, { projection: "mercator" });
    expect(lines(out.svg).slice(2, -1)).toEqual([circle(362.89, 580), circle(437.11, 20), circle(400, 205.22)]);
    expect(out.warnings).toEqual([]);
  });

  test("a latitude beyond the limit is cut, with one warning", () => {
    const out = draw({ type: "MultiPoint", coordinates: [[0, 0], [10, 89], [5, 87]] }, { projection: "mercator" });
    expect(out.warnings).toEqual(["the mercator projection has no value near a pole; each latitude beyond 85.05113 degrees is cut to that value"]);
    const rows = lines(out.svg).slice(2, -1);
    expect(rows[1]).toContain('cy="20"');
    expect(rows[2]).toContain('cy="20"');
    expect(draw({ type: "MultiPoint", coordinates: [[0, 0], [10, -89]] }, { projection: "mercator" }).warnings).toHaveLength(1);
    expect(draw({ type: "MultiPoint", coordinates: [[0, 0], [10, 89]] }).warnings).toEqual([]);
  });

  test("the warning of the reader is before the warning of the projection, and the style warnings are after it", () => {
    const out = draw(feature({ type: "LineString", coordinates: [[-100, 0], [100, 88]] }, { stroke: "red" }), { projection: "mercator", scaleBar: true });
    expect(out.warnings.map((text) => text.slice(0, 24))).toEqual(["lines and polygons with ", "the mercator projection ", "features with a value of", "the scale bar needs the "]);
  });
});

describe("the options of a map", () => {
  test("no option gives the defaults", () => {
    expect(readMapOptions({})).toEqual({ projection: "equirectangular", width: 800, height: 600, graticule: false, scaleBar: false });
  });

  test("each option is read", () => {
    expect(readMapOptions({ projection: "mercator", width: 200, height: 4096, label: "name", graticule: true, scaleBar: true })).toEqual({
      projection: "mercator",
      width: 200,
      height: 4096,
      label: "name",
      graticule: true,
      scaleBar: true,
    });
    expect(readMapOptions({ width: 4096, height: 200, graticule: false, scaleBar: false, label: "n".repeat(256) })).toMatchObject({ width: 4096, height: 200, graticule: false, scaleBar: false });
    expect(readProjection({})).toBe("equirectangular");
    expect(readProjection({ projection: "mercator" })).toBe("mercator");
    expect(readProjection({ projection: "equirectangular" })).toBe("equirectangular");
  });

  test("a bad value rejects with E_INPUT and names the option", () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ projection: "robinson" }, "option projection must be equirectangular or mercator"],
      [{ projection: 1 }, "option projection must be equirectangular or mercator"],
      [{ width: 199 }, "option width must be a whole number from 200 to 4096"],
      [{ width: 4097 }, "option width must be a whole number from 200 to 4096"],
      [{ width: 300.5 }, "option width must be a whole number from 200 to 4096"],
      [{ width: "800" }, "option width must be a whole number from 200 to 4096"],
      [{ height: 199 }, "option height must be a whole number from 200 to 4096"],
      [{ height: 4097 }, "option height must be a whole number from 200 to 4096"],
      [{ height: Number.NaN }, "option height must be a whole number from 200 to 4096"],
      [{ label: "" }, "option label must be a string of 1 to 256 characters"],
      [{ label: "n".repeat(257) }, "option label must be a string of 1 to 256 characters"],
      [{ label: 7 }, "option label must be a string of 1 to 256 characters"],
      [{ graticule: "yes" }, "option graticule must be true or false"],
      [{ graticule: 1 }, "option graticule must be true or false"],
      [{ scaleBar: "yes" }, "option scaleBar must be true or false"],
      [{ scaleBar: 0 }, "option scaleBar must be true or false"],
    ];
    for (const [options, message] of cases) {
      const err = rejection(() => readMapOptions(options));
      expect([options, err.code, err.message]).toEqual([options, "E_INPUT", message]);
    }
    expect(rejection(() => readProjection({ projection: "x" })).message).toBe("option projection must be equirectangular or mercator");
  });
});

describe("the render of a GeoJSON source to SVG", () => {
  const SOURCE = JSON.stringify(collection(feature({ type: "Polygon", coordinates: [OUTSIDE, HOLE] }, { name: "Area <1>", fill: "#0a0" }), feature({ type: "Point", coordinates: [5, 0] }, { name: "P" })));

  test("the output is the drawing after the sanitiser, and the sanitiser changes nothing", () => {
    const options = { ...DEFAULTS, label: "name", graticule: true, scaleBar: true };
    const out = renderGeoJsonSvg(SOURCE, options);
    expect(out.svg).toBe(drawMap(readGeoJson(SOURCE), options).svg);
    expect([out.width, out.height, out.warnings]).toEqual([800, 600, []]);
    expect(xmlErrors(out.svg)).toEqual([]);
    expect(out.svg).toContain('fill-rule="evenodd"');
    expect(out.svg).toContain(">Area &lt;1&gt;</text>");
  });

  test("a label with a character that XML forbids gives the warning of the engine, and a property that is not drawn gives none", () => {
    const source = (name: string, other: string): string => JSON.stringify(feature({ type: "Point", coordinates: [1, 2] }, { name, other }));
    const out = renderGeoJsonSvg(source("a\u0001b", "x"), { ...DEFAULTS, label: "name" });
    expect(out.warnings).toEqual(["each character outside the XML 1.0 range is shown as U+FFFD"]);
    expect(out.svg).toContain(">a\uFFFDb</text>");
    expect(renderGeoJsonSvg(source("ab", "x\u0001"), { ...DEFAULTS, label: "name" }).warnings).toEqual([]);
    expect(renderGeoJsonSvg(source("a\u0001b", "x"), DEFAULTS).warnings).toEqual([]);
  });

  test("the warnings of the reader and of the drawing are in the result", () => {
    const source = JSON.stringify(feature({ type: "LineString", coordinates: [[-100, 0], [100, 1]] }, { stroke: "red" }));
    expect(renderGeoJsonSvg(source, DEFAULTS).warnings).toEqual(drawMap(readGeoJson(source), DEFAULTS).warnings);
    expect(renderGeoJsonSvg(source, DEFAULTS).warnings).toHaveLength(2);
  });

  test("a fault of the source rejects before the drawing", () => {
    const err = rejection(() => renderGeoJsonSvg('{"type":"Point","coordinates":[200,0]}', DEFAULTS));
    expect([err.code, err.message]).toEqual(["E_INPUT", "coordinates: the longitude 200 is outside the range from -180 to 180"]);
  });
});
