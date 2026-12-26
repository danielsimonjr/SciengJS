import { describe, expect, test } from "bun:test";
import { GPX_NAMESPACE, MAX_GPX_ELEMENTS, readGpx } from "../../src/geojson/gpx.ts";
import { MAX_FEATURES, MAX_LINE_POSITIONS, MAX_POSITIONS, type GeoData } from "../../src/geojson/reader.ts";
import { MAX_XML_ELEMENTS, readXml } from "../../src/xml/strict.ts";

const NO_COUNTS = { Point: 0, MultiPoint: 0, LineString: 0, MultiLineString: 0, Polygon: 0, MultiPolygon: 0, GeometryCollection: 0 };
const EMPTY_MAP = "the source has no position; the map is empty";
const SHORT = (count: number): string => `routes and track segments with fewer than two points: ${count}; such a line draws nothing`;
const NS = "http://www.topografix.com/GPX/1/1";
const DROPPED = (count: number): string => `points with an elevation or a time: ${count}; the reader drops each elevation and each time`;

/** A GPX 1.1 document with a body. */
const gpx = (body: string): string => `<?xml version="1.0"?>\n<gpx version="1.1" creator="test" xmlns="${NS}">\n${body}\n</gpx>`;
const pt = (tag: string, lat: number | string, lon: number | string, inner = ""): string => `<${tag} lat="${lat}" lon="${lon}">${inner}</${tag}>`;

/** The code, the message and the position of the rejection of one source. */
function fault(source: string): { code?: string; message?: string; line?: number; column?: number } {
  try {
    readGpx(source);
  } catch (error) {
    const e = error as { code?: string; message?: string; line?: number; column?: number };
    return { code: e.code, message: e.message, line: e.line, column: e.column };
  }
  return {};
}
const rejected = (code: string, line: number, column: number, message: string): { code?: string; message?: string; line?: number; column?: number } => ({ code, message: `line ${line}: ${message}`, line, column });
const shapes = (data: GeoData): unknown[] => data.features.map((feature) => feature.shapes);

describe("the GPX mapper: the elements", () => {
  test("the namespace and the element limit have the values of the design", () => {
    expect([GPX_NAMESPACE, MAX_GPX_ELEMENTS]).toEqual([NS, 200000]);
  });

  test("a waypoint gives one feature with one point: the longitude first, then the latitude", () => {
    expect(readGpx(gpx(pt("wpt", 47.5, 8.25)))).toEqual({
      features: [{ properties: null, shapes: [{ kind: "point", rings: [[8.25, 47.5]] }] }],
      geometries: { ...NO_COUNTS, Point: 1 },
      positions: 1,
      bounds: { west: 8.25, south: 47.5, east: 8.25, north: 47.5 },
      warnings: [],
    });
  });

  test("a route gives one feature with one line from its points, in their sequence", () => {
    const data = readGpx(gpx(`<rte>${pt("rtept", 1, 2)}${pt("rtept", 3, 4)}${pt("rtept", -5, -6)}</rte>`));
    expect(shapes(data)).toEqual([[{ kind: "line", rings: [[2, 1, 4, 3, -6, -5]] }]]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, LineString: 1 });
    expect(data.positions).toBe(3);
    expect(data.bounds).toEqual({ west: -6, south: -5, east: 4, north: 3 });
  });

  test("a track gives one feature with one line for each segment, and counts as one MultiLineString", () => {
    const data = readGpx(gpx(`<trk><trkseg>${pt("trkpt", 1, 2)}${pt("trkpt", 3, 4)}</trkseg><trkseg>${pt("trkpt", 5, 6)}${pt("trkpt", 7, 8)}${pt("trkpt", 9, 10)}</trkseg></trk>`));
    expect(shapes(data)).toEqual([[{ kind: "line", rings: [[2, 1, 4, 3]] }, { kind: "line", rings: [[6, 5, 8, 7, 10, 9]] }]]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, MultiLineString: 1 });
    expect(data.positions).toBe(5);
  });

  test("the features are in the sequence of the source", () => {
    const data = readGpx(gpx(`<trk><trkseg>${pt("trkpt", 1, 1)}${pt("trkpt", 2, 2)}</trkseg></trk>${pt("wpt", 3, 3)}<rte>${pt("rtept", 4, 4)}${pt("rtept", 5, 5)}</rte>${pt("wpt", 6, 6)}`));
    expect(data.features.map((feature) => feature.shapes.map((shape) => shape.kind).join())).toEqual(["line", "point", "line", "point"]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, Point: 2, LineString: 1, MultiLineString: 1 });
  });

  test("the first name of a waypoint, of a route and of a track is the property name, with no white space at its ends", () => {
    const data = readGpx(
      gpx(
        `${pt("wpt", 1, 1, "<ele>5</ele><name>  Hut &amp; lake \n</name><name>Second</name>")}` +
          `<rte><name>Way</name>${pt("rtept", 1, 1, "<name>Inner</name>")}${pt("rtept", 2, 2)}</rte>` +
          `<trk><name><![CDATA[Loop <1>]]></name><trkseg>${pt("trkpt", 1, 1)}${pt("trkpt", 2, 2)}</trkseg></trk>`,
      ),
    );
    expect(data.features.map((feature) => feature.properties)).toEqual([{ name: "Hut & lake" }, { name: "Way" }, { name: "Loop <1>" }]);
  });

  test("an absent name and an empty name give no properties", () => {
    const data = readGpx(gpx(`${pt("wpt", 1, 1)}${pt("wpt", 2, 2, "<name></name>")}${pt("wpt", 3, 3, "<name>  \n </name>")}${pt("wpt", 4, 4, "<desc>Text</desc>")}`));
    expect(data.features.map((feature) => feature.properties)).toEqual([null, null, null, null]);
  });

  test("a name in another namespace and a name of a deeper element are not the name of the feature", () => {
    const data = readGpx(
      `<gpx xmlns="${NS}" xmlns:x="urn:other">${pt("wpt", 1, 1, "<x:name>Other</x:name><extensions><name>Deep</name></extensions>")}${pt("wpt", 2, 2, "<x:name>Other</x:name><name>Own</name>")}</gpx>`,
    );
    expect(data.features.map((feature) => feature.properties)).toEqual([null, { name: "Own" }]);
  });

  test("the mapper ignores each other element and each other attribute, with no fault", () => {
    const body =
      `<metadata><name>File</name><link href="https://example.invalid/a"><text>Link</text></link><time>2026-01-01T00:00:00Z</time><bounds minlat="-999" minlon="x" maxlat="1" maxlon="1"/></metadata>` +
      `<unknown lat="999" lon="999"><wpt lat="1" lon="1"/></unknown>` +
      `${pt("wpt", 10, 20, '<ele>1234.5</ele><time>2026-01-01T00:00:00Z</time><sym>Flag</sym><link href="https://example.invalid/b"/><extensions><any lat="x"/></extensions>').replace("<wpt ", '<wpt other="1" ')}` +
      `<rte><number>1</number>${pt("rtept", 1, 2)}<wpt lat="55" lon="55"/><trkpt lat="56" lon="56"/>${pt("rtept", 3, 4)}</rte>` +
      `<trk><type>hike</type><rtept lat="57" lon="57"/><trkseg><extensions/>${pt("trkpt", 5, 6, "<ele>7</ele>")}<rtept lat="58" lon="58"/>${pt("trkpt", 7, 8)}</trkseg></trk>` +
      `<extensions><wpt lat="1" lon="1"/></extensions>`;
    const data = readGpx(gpx(body));
    expect(shapes(data)).toEqual([[{ kind: "point", rings: [[20, 10]] }], [{ kind: "line", rings: [[2, 1, 4, 3]] }], [{ kind: "line", rings: [[6, 5, 8, 7]] }]]);
    expect(data.positions).toBe(5);
    // The waypoint has an elevation and a time, and one track point has an elevation. The time of the metadata is not
    // the time of a point.
    expect(data.warnings).toEqual([DROPPED(2), "the reader ignores metadata name (1 in the file)", "the reader ignores metadata link (1 in the file)", "the reader ignores metadata time (1 in the file)", "the reader ignores metadata bounds (1 in the file)", "the reader ignores extensions (3 in the file)"]);
    expect(JSON.stringify(data)).not.toContain("1234.5");
    expect(JSON.stringify(data)).not.toContain("example.invalid");
  });

  test("the elevation and the time of a point give one warning with the number of such points", () => {
    const body =
      `${pt("wpt", 1, 1, "<ele>5</ele>")}${pt("wpt", 2, 2, "<time>2026-01-01T00:00:00Z</time>")}${pt("wpt", 3, 3)}` +
      `<rte>${pt("rtept", 1, 1, "<ele>1</ele><time>2026-01-01T00:00:00Z</time>")}${pt("rtept", 2, 2)}</rte>` +
      `<trk><trkseg>${pt("trkpt", 1, 1, "<ele>1</ele>")}${pt("trkpt", 2, 2, "<extensions><ele>9</ele></extensions>")}</trkseg></trk>`;
    expect(readGpx(gpx(body)).warnings).toEqual([DROPPED(4), "the reader ignores extensions (1 in the file)"]);
    // An elevation of another namespace does not count, a point of a short line counts, and with no such point there is no warning.
    expect(readGpx(`<gpx xmlns="${NS}" xmlns:x="urn:other">${pt("wpt", 1, 1, "<x:ele>5</x:ele>")}<rte>${pt("rtept", 1, 1, "<ele>2</ele>")}</rte></gpx>`).warnings).toEqual([SHORT(1), DROPPED(1)]);
    expect(readGpx(gpx(`${pt("wpt", 1, 1, "<name>A</name>")}`)).warnings).toEqual([]);
  });

  test("an element of another namespace with a GPX name is not read", () => {
    const data = readGpx(`<gpx xmlns="${NS}" xmlns:x="urn:other"><x:wpt lat="1" lon="1"/><x:rte/><x:trk/><trk><x:trkseg><trkpt lat="1" lon="1"/></x:trkseg></trk><rte><x:rtept lat="999" lon="1"/></rte></gpx>`);
    expect(data.features.map((feature) => feature.shapes)).toEqual([[], []]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, MultiLineString: 1 });
    expect(data.warnings).toEqual([EMPTY_MAP, SHORT(1)]);
  });

  test("a prefix for the GPX namespace is the same as the default namespace", () => {
    const data = readGpx(`<g:gpx xmlns:g="${NS}"><g:wpt lat="1" lon="2"><g:name>A</g:name></g:wpt></g:gpx>`);
    expect(data.features).toEqual([{ properties: { name: "A" }, shapes: [{ kind: "point", rings: [[2, 1]] }] }]);
  });

  test("a source with no feature gives an empty map and one warning", () => {
    expect(readGpx(`<gpx xmlns="${NS}"/>`)).toEqual({ features: [], geometries: NO_COUNTS, positions: 0, warnings: [EMPTY_MAP] });
    expect(readGpx(gpx("<metadata/>")).warnings).toEqual([EMPTY_MAP]);
  });

  test("a warning of the XML reader comes first", () => {
    const data = readGpx(`<?xml version="1.0" encoding="latin1"?><gpx xmlns="${NS}"/>`);
    expect(data.warnings).toEqual(["line 1: the XML declaration names the encoding latin1; the reader does not decode the source and reads it as text", EMPTY_MAP]);
  });
});

describe("the GPX mapper: short routes and segments", () => {
  test("a route or a segment with fewer than two points draws nothing, and is not part of the counts or of the bounds", () => {
    const data = readGpx(gpx(`<rte>${pt("rtept", 80, 170)}</rte><rte/><trk><trkseg>${pt("trkpt", -80, -170)}</trkseg><trkseg/><trkseg>${pt("trkpt", 1, 2)}${pt("trkpt", 3, 4)}</trkseg></trk><trk/>`));
    expect(shapes(data)).toEqual([[], [], [{ kind: "line", rings: [[2, 1, 4, 3]] }], []]);
    expect(data.geometries).toEqual({ ...NO_COUNTS, MultiLineString: 2 });
    expect(data.positions).toBe(2);
    expect(data.bounds).toEqual({ west: 2, south: 1, east: 4, north: 3 });
    expect(data.warnings).toEqual([SHORT(4)]);
  });

  test("the point of a short route is checked", () => {
    expect(fault(gpx(`<rte>${pt("rtept", 91, 0)}</rte>`))).toEqual(rejected("E_INPUT", 3, 6, "the latitude 91 is outside the range from -90 to 90"));
    expect(fault(gpx(`<trk><trkseg><trkpt lat="1"/></trkseg></trk>`))).toEqual(rejected("E_INPUT", 3, 14, "the element trkpt needs the attributes lat and lon"));
  });

  test("a line with a longitude span over 180 degrees gives the warning of the GeoJSON reader", () => {
    const data = readGpx(gpx(`<rte>${pt("rtept", 0, -170)}${pt("rtept", 0, 170)}</rte><trk><trkseg>${pt("trkpt", 0, -90)}${pt("trkpt", 0, 90.5)}</trkseg><trkseg>${pt("trkpt", 0, -90)}${pt("trkpt", 0, 90)}</trkseg></trk>`));
    expect(data.warnings).toEqual(["lines and polygons with a longitude span over 180 degrees: 2; such a shape can cross the antimeridian and then draws as a band across the page"]);
  });
});

describe("the GPX mapper: lat and lon", () => {
  test("a value is a decimal number with an optional sign", () => {
    const cases: [string, number][] = [["7", 7], ["-7.5", -7.5], ["+7.5", 7.5], [".5", 0.5], ["-.5", -0.5], ["5.", 5], ["007", 7], ["-0", -0], ["47.123456789", 47.123456789]];
    for (const [text, value] of cases) {
      expect([text, readGpx(gpx(pt("wpt", text, text))).features[0]?.shapes[0]?.rings[0]]).toEqual([text, [value, value]]);
    }
  });

  test("a value outside the decimal pattern rejects, and the message names the attribute", () => {
    for (const text of ["", " ", "1e1", "1E1", "0x10", "Infinity", "NaN", "1,5", " 1", "1 ", "1\t", "--1", "+-1", ".", "-", "1.2.3", "1_0", "١", "1d"]) {
      const lat = fault(gpx(`<wpt lat="${text}" lon="1"/>`));
      expect([text, lat]).toEqual([text, rejected("E_INPUT", 3, 1, "the attribute lat of the element wpt must be a decimal number")]);
      const lon = fault(gpx(`<wpt lat="1" lon="${text}"/>`));
      expect([text, lon]).toEqual([text, rejected("E_INPUT", 3, 1, "the attribute lon of the element wpt must be a decimal number")]);
    }
    expect(fault(gpx(`<rte><rtept lat="1" lon="1"/>\n  <rtept lat="x" lon="1"/></rte>`))).toEqual(rejected("E_INPUT", 4, 3, "the attribute lat of the element rtept must be a decimal number"));
    expect(fault(gpx(`<trk><trkseg><trkpt lat="1" lon="y"/></trkseg></trk>`))).toEqual(rejected("E_INPUT", 3, 14, "the attribute lon of the element trkpt must be a decimal number"));
  });

  test("an absent lat or lon rejects, and an attribute in a namespace is not the attribute", () => {
    const message = "the element wpt needs the attributes lat and lon";
    expect(fault(gpx(`<wpt lon="1"/>`))).toEqual(rejected("E_INPUT", 3, 1, message));
    expect(fault(gpx(`<wpt lat="1"/>`))).toEqual(rejected("E_INPUT", 3, 1, message));
    expect(fault(gpx(`<wpt/>`))).toEqual(rejected("E_INPUT", 3, 1, message));
    expect(fault(`<gpx xmlns="${NS}" xmlns:x="urn:other"><wpt x:lat="1" lon="1"/></gpx>`).message).toBe(`line 1: ${message}`);
    expect(fault(`<gpx xmlns="${NS}" xmlns:x="urn:other"><wpt lat="1" x:lon="1"/></gpx>`).message).toBe(`line 1: ${message}`);
  });

  test("each value has its range, and the limits of the range pass", () => {
    expect(readGpx(gpx(`${pt("wpt", -90, -180)}${pt("wpt", 90, 180)}`)).bounds).toEqual({ west: -180, south: -90, east: 180, north: 90 });
    expect(fault(gpx(pt("wpt", 90.5, 0)))).toEqual(rejected("E_INPUT", 3, 1, "the latitude 90.5 is outside the range from -90 to 90"));
    expect(fault(gpx(pt("wpt", -90.5, 0)))).toEqual(rejected("E_INPUT", 3, 1, "the latitude -90.5 is outside the range from -90 to 90"));
    expect(fault(gpx(pt("wpt", 0, 180.5)))).toEqual(rejected("E_INPUT", 3, 1, "the longitude 180.5 is outside the range from -180 to 180"));
    expect(fault(gpx(pt("wpt", 0, -180.5)))).toEqual(rejected("E_INPUT", 3, 1, "the longitude -180.5 is outside the range from -180 to 180"));
    expect(fault(gpx(pt("wpt", 120, 45)))).toEqual(rejected("E_INPUT", 3, 1, "the latitude 120 is outside the range from -90 to 90"));
    expect(fault(gpx(pt("wpt", "9".repeat(400), 0))).code).toBe("E_INPUT");
  });
});

describe("the GPX mapper: the root", () => {
  test("another root rejects with E_INPUT", () => {
    const message = `the root element must be gpx in the namespace ${NS}`;
    expect(fault(`<kml xmlns="${NS}"/>`)).toEqual(rejected("E_INPUT", 1, 1, message));
    expect(fault(`<?xml version="1.0"?>\n  <gpx/>`)).toEqual(rejected("E_INPUT", 2, 3, message));
    expect(fault(`<gpx xmlns="urn:other"/>`)).toEqual(rejected("E_INPUT", 1, 1, message));
    expect(fault(`<GPX xmlns="${NS}"/>`)).toEqual(rejected("E_INPUT", 1, 1, message));
    expect(fault(`<svg xmlns="http://www.w3.org/2000/svg"><gpx xmlns="${NS}"><wpt lat="1" lon="1"/></gpx></svg>`)).toEqual(rejected("E_INPUT", 1, 1, message));
  });

  test("a GPX 1.0 root rejects with E_UNSUPPORTED", () => {
    expect(fault(`<gpx version="1.0" xmlns="http://www.topografix.com/GPX/1/0"/>`)).toEqual(rejected("E_UNSUPPORTED", 1, 1, "the source is GPX 1.0; the reader takes GPX 1.1 only"));
    expect(fault(`<kml xmlns="http://www.topografix.com/GPX/1/0"/>`).code).toBe("E_INPUT");
  });

  test("a fault of the XML reader rejects as that reader states", () => {
    expect(fault("not xml").code).toBe("E_INPUT");
    expect(fault("").code).toBe("E_INPUT");
    const doctype = fault(`<!DOCTYPE gpx [<!ENTITY a "b">]><gpx xmlns="${NS}"/>`);
    expect([doctype.code, doctype.line, doctype.message?.includes("DOCTYPE")]).toEqual(["E_INPUT", 1, true]);
    expect(fault(`<gpx xmlns="${NS}"><wpt lat="1" lon="1"><name>&unknown;</name></wpt></gpx>`).code).toBe("E_INPUT");
    expect(fault(`<?xml-stylesheet href="a.xsl"?><gpx xmlns="${NS}"/>`).code).toBe("E_INPUT");
    expect(fault(`<gpx xmlns="${NS}"><wpt lat="1" lon="1"></gpx>`).code).toBe("E_INPUT");
  });
});

describe("the GPX mapper: the limits", () => {
  const points = (tag: string, count: number): string => `<${tag} lat="1.5" lon="2.5"/>`.repeat(count);

  test(`${MAX_FEATURES} features pass, and one more rejects at its element`, () => {
    const many = `${"<wpt lat=\"1\" lon=\"2\"/>".repeat(MAX_FEATURES - 2)}<rte/><trk/>`;
    expect(readGpx(gpx(many)).features).toHaveLength(MAX_FEATURES);
    for (const more of [`<wpt lat="1" lon="2"/>`, "<rte/>", "<trk/>"]) {
      expect([more, fault(gpx(`${many}\n${more}`))]).toEqual([more, rejected("E_LIMIT", 4, 1, `the source has more than ${MAX_FEATURES} waypoints, routes and tracks`)]);
    }
    expect(readGpx(gpx(`${many}\n<metadata/><x xmlns="urn:other"/>`)).features).toHaveLength(MAX_FEATURES);
  });

  test(`a route of ${MAX_LINE_POSITIONS} points passes, and one more rejects before a point is read`, () => {
    expect(readGpx(gpx(`<rte>${points("rtept", MAX_LINE_POSITIONS)}</rte>`)).positions).toBe(MAX_LINE_POSITIONS);
    const message = `a route or a track segment has ${MAX_LINE_POSITIONS + 1} points; the limit is ${MAX_LINE_POSITIONS}`;
    expect(fault(gpx(`<rte>${points("rtept", MAX_LINE_POSITIONS)}<rtept lat="x" lon="y"/></rte>`))).toEqual(rejected("E_LIMIT", 3, 1, message));
    expect(fault(gpx(`<trk>\n <trkseg>${points("trkpt", MAX_LINE_POSITIONS + 1)}</trkseg></trk>`))).toEqual(rejected("E_LIMIT", 4, 2, message));
    expect(readGpx(gpx(`<trk><trkseg>${points("trkpt", MAX_LINE_POSITIONS)}<extensions/></trkseg></trk>`)).positions).toBe(MAX_LINE_POSITIONS);
  });

  test(`${MAX_POSITIONS} points pass, and one more rejects at its element`, () => {
    const segment = `<trkseg>${points("trkpt", MAX_LINE_POSITIONS)}</trkseg>`;
    const full = `<trk>${segment.repeat(MAX_POSITIONS / MAX_LINE_POSITIONS)}</trk>`;
    expect(readGpx(gpx(full)).positions).toBe(MAX_POSITIONS);
    const message = `the source has more than ${MAX_POSITIONS} points`;
    expect(fault(gpx(`${full}\n<wpt lat="1" lon="2"/>`))).toEqual(rejected("E_LIMIT", 4, 1, message));
    expect(fault(gpx(`${full}\n<rte><rtept lat="1" lon="2"/><rtept lat="x" lon="2"/></rte>`))).toEqual(rejected("E_LIMIT", 4, 1, message));
    expect(fault(gpx(`${full}\n<trk><trkseg><trkpt lat="1" lon="2"/><trkpt lat="1" lon="2"/></trkseg></trk>`))).toEqual(rejected("E_LIMIT", 4, 6, message));
    expect(readGpx(gpx(`${full}<rte><rtept lat="1" lon="2"/></rte>`)).positions).toBe(MAX_POSITIONS);
  });

  test(`a GPX source takes ${MAX_GPX_ELEMENTS} elements, and one more rejects`, () => {
    const inner = "<ele>1</ele>".repeat(MAX_GPX_ELEMENTS - 2);
    expect(readGpx(`<gpx xmlns="${NS}"><wpt lat="1" lon="2">${inner}</wpt></gpx>`).positions).toBe(1);
    const over = fault(`<gpx xmlns="${NS}"><wpt lat="1" lon="2">${inner}<ele/></wpt></gpx>`);
    expect([over.code, over.message]).toEqual(["E_LIMIT", `line 1: the XML source holds more than ${MAX_GPX_ELEMENTS} elements`]);
  });

  test("the larger element limit is for a GPX source only", () => {
    const source = `<a>${"<b/>".repeat(MAX_XML_ELEMENTS)}</a>`;
    expect(() => readXml(source)).toThrow(`the XML source holds more than ${MAX_XML_ELEMENTS} elements`);
    expect(readXml(source, { maxElements: MAX_XML_ELEMENTS + 1 }).root.children).toHaveLength(MAX_XML_ELEMENTS);
  });

  test("a deep nesting of elements rejects with E_LIMIT", () => {
    expect(fault(`<gpx xmlns="${NS}">${"<a>".repeat(300)}${"</a>".repeat(300)}</gpx>`).code).toBe("E_LIMIT");
  });
});
