import { expect, test } from "bun:test";
import { Buffer } from "node:buffer";
import { modelDigest } from "../../../../src/model/digest.ts";
import { readFileSync } from "node:fs";
import { GPX_NAMESPACE, readGpx } from "../../../../src/geojson/gpx.ts";
import { readMapOptions, renderGeoJsonSvg } from "../../../../src/geojson/render.ts";
import { readModel, type Element } from "../../../../src/model/reader.ts";
import { normalizeSvg } from "../../../support/svg-compare.ts";
import { elevationProfile, gpxToModel, inspectGpx, modelToMap, modelToSvg, registry } from "./route.ts";

const corpus = (file: string) => readFileSync(new URL("../../../corpus/gpx/" + file, import.meta.url), "utf8");
const wrap = (body: string) => '<gpx xmlns="' + GPX_NAMESPACE + '">' + body + "</gpx>";
const full = { projection: "mercator", label: "name", graticule: true, scaleBar: true, width: 640, height: 480 };
const losses: Record<string, [string, number][]> = {
  mixed: [["metadataName", 1], ["metadataLink", 1], ["metadataTime", 1], ["metadataBounds", 1], ["extensions", 1]],
  route: [["elevationOrTime", 1], ["routePointName", 2]],
  track: [["elevationOrTime", 7], ["extensions", 1]],
  short: [["shortLine", 2]],
  waypoints: [["elevationOrTime", 1]],
};

// Count a dropped point only once, even if both its height and time have a
// source range. All omission counts must have evidence in the typed tree.
function coveredLosses(root: Element, typed: Set<string>) {
  const counts = new Map<string, number>();
  function visit(node: Element, path: string, parent?: string) {
    function add(code: string, field = "type") {
      expect(typed.has(path + "/" + field)).toBe(true);
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    const children = node.children ?? [];
    if (node.type === "gpx:extensions") add("extensions");
    if (parent === "gpx:metadata") {
      if (node.type === "gpx:metadataName") add("metadataName", "props/value");
      if (node.type === "gpx:metadataTime") add("metadataTime", "props/value");
      if (node.type === "gpx:link") add("metadataLink", "props/href");
      if (node.type === "gpx:bounds") add("metadataBounds", "props/bounds/values/0");
    }
    if (node.type === "gpx:routePoint" && node.props?.name !== undefined) add("routePointName", "props/name");
    if (node.props?.elevation !== undefined || node.props?.time !== undefined) {
      if (node.props.time !== undefined) expect(typed.has(path + "/props/time")).toBe(true);
      add("elevationOrTime", node.props.elevation === undefined ? "props/time" : "props/elevation/value");
    }
    if ((node.type === "gpx:route" || node.type === "gpx:segment") && children.length < 2) add("shortLine");
    children.forEach((child, i) => visit(child, path + "/children/" + i, node.type));
  }
  visit(root, "/root");
  return counts;
}

function warning(code: string, count: number) {
  if (code === "shortLine") return `routes and track segments with fewer than two points: ${count}; such a line draws nothing`;
  if (code === "elevationOrTime") return `points with an elevation or a time: ${count}; the reader drops each elevation and each time`;
  const label = code.replace(/[A-Z]/g, letter => " " + letter.toLowerCase());
  return `the reader ignores ${label} (${count} in the file)`;
}

for (const [file, expected] of Object.entries(losses)) {
  test(file + " preserves the native map, reports the losses and renders both SVG variants", () => {
    const source = corpus(file + ".gpx");
    const { wire: model, coverage } = inspectGpx(source);
    const parsed = JSON.parse(model);
    let at = 0;
    const typed = new Set<string>();
    for (const range of coverage) {
      expect(range.start).toBe(at);
      expect(range.end).toBeGreaterThan(at);
      at = range.end;
      if (range.kind === "typed") {
        const value = range.pointer.slice(1).split("/").reduce((v, k) => v[k], parsed);
        expect(value).toBeDefined();
        typed.add(range.pointer);
      } else expect(range.kind).toBe("syntax");
    }
    expect(at).toBe(Buffer.byteLength(source));
    expect(typed.size).toBeGreaterThan(0);
    const checked = readModel(model, {}, registry);
    expect(checked.warnings).toEqual([]);
    expect(checked.model.source).toEqual({ type: "gpx", bytes: Buffer.byteLength(source) });
    expect(checked.model.root.type).toBe("gpx:document");
    expect(checked.model.root.levels?.[0]).toMatchObject({
      name: "meaning", origin: "lowering", node: { type: "geom:geography", id: "map", from: [{ id: "#root" }] },
    });
    expect(parsed.root.levels[0].digest).toBe(modelDigest(checked));
    expect(model).not.toContain("<gpx");
    expect(model).not.toContain("core:opaque");
    expect(modelToSvg(model).svg).not.toContain("example.invalid/never-read");
    const native = readGpx(source);
    expect(coveredLosses(checked.model.root, typed)).toEqual(new Map(expected));
    expect(native.warnings).toEqual(expected.map(([code, count]) => warning(code, count)));
    expect(checked.model.losses).toEqual(expected.map(([code, count]) => ({
      code: "gpx:" + code, kind: "loss", stage: "lower", level: "map", count, path: { id: "#root" },
      detail: { target: "map" },
    })));
    expect(modelToMap(model)).toEqual(native);
    for (const options of [{}, full]) {
      const direct = renderGeoJsonSvg(source, readMapOptions(options), "gpx");
      const result = modelToSvg(model, options);
      expect(normalizeSvg(result.svg)).toBe(normalizeSvg(direct.svg));
      expect(result.warnings).toEqual(direct.warnings);
    }
  });
}

test("editing a stored coordinate and name moves the waypoint and changes its label", () => {
  const source = corpus("waypoints.gpx");
  const model = JSON.parse(gpxToModel(source));
  const city = model.root.children[0];
  expect(city.position.start).toMatchObject({ line: 3, offset: source.indexOf("<wpt") });
  expect(city.props.coordinates).toMatchObject({ dtype: "float64", shape: [1, 2], unit: "deg", values: [8.5417, 47.3769] });
  city.props.coordinates.values[0] = 8.4;
  city.props.name = "Other city";
  const edited = modelToSvg(JSON.stringify(model), full);
  const original = renderGeoJsonSvg(source, readMapOptions(full), "gpx");
  const changed = renderGeoJsonSvg(source.replace("8.5417", "8.4").replace("City", "Other city"), readMapOptions(full), "gpx");
  expect(normalizeSvg(edited.svg)).not.toBe(normalizeSvg(original.svg));
  expect(normalizeSvg(edited.svg)).toBe(normalizeSvg(changed.svg));
});

test("a waypoint label stays text through XML, the model and SVG", () => {
  const name = "&lt;/text&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;text&gt;";
  const source = wrap('<wpt lat="-0" lon="2"><name>' + name + "</name></wpt>");
  const model = gpxToModel(source);
  const data = modelToMap(model);
  expect(data.features[0].properties?.name).toBe("</text><script>alert(1)</script><text>");
  expect(Object.is(data.features[0].shapes[0].rings[0][1], -0)).toBe(true);
  const { svg } = modelToSvg(model, { label: "name" });
  expect(svg).toContain("&lt;script&gt;");
  expect(svg).not.toContain("<script");
});

test("the GPX producer preserves every native failure, including hostile XML declarations", () => {
  const cases: Record<string, object> = JSON.parse(corpus("bad/expected.json"));
  for (const [name, failure] of Object.entries(cases)) {
    expect(() => gpxToModel(corpus("bad/" + name))).toThrow(expect.objectContaining(failure));
  }
});

test("the SVG route validates the P1 model and the GPX coordinate semantics on every read", () => {
  const model = gpxToModel(corpus("waypoints.gpx"));
  const alter = (edit: (doc: ReturnType<typeof JSON.parse>) => void) => {
    const doc = JSON.parse(model);
    edit(doc);
    return JSON.stringify(doc);
  };
  expect(() => modelToSvg(alter(doc => { doc.root.props = { markup: "<svg/>" }; }))).toThrow();
  expect(() => modelToSvg(alter(doc => { doc.vocabularies.gpx.id = "unknown"; }))).toThrow();
  expect(() => modelToSvg(alter(doc => { doc.losses[0].count = 0; }))).toThrow();
  const hostile = alter(doc => { doc.losses[0].detail = { warning: "<script>alert(1)</script>" }; });
  expect(modelToSvg(hostile).warnings).toEqual(modelToSvg(model).warnings);
  expect(() => modelToSvg(alter(doc => { doc.root.children[0].props.coordinates.values.pop(); }))).toThrow();
  const falseSummary = alter(doc => { doc.root.levels[0].node.props.positions = 9000; });
  expect(() => modelToSvg(falseSummary)).toThrow("GPX summary differs");
  const outside = alter(doc => { doc.root.children[0].props.coordinates.values[1] = 91; });
  expect(readModel(outside, {}, registry).warnings).toEqual([]);
  expect(() => modelToSvg(outside)).toThrow();
  expect(() => modelToSvg(alter(doc => { doc.root.children[0].props.coordinates.unit = "m"; }))).toThrow();
});

test("empty and wide maps retain their native drawing warnings", () => {
  const line = '<rte><rtept lat="1" lon="-170"/><rtept lat="2" lon="170"/></rte>';
  for (const source of [wrap(""), wrap(line)]) {
    const model = gpxToModel(source);
    expect(readModel(model, {}, registry).model.losses).toEqual([]);
    expect(modelToMap(model)).toEqual(readGpx(source));
  }
});

test("source facts survive every map omission including a short line", () => {
  const doc = (file: string) => JSON.parse(gpxToModel(corpus(file + ".gpx"))).root;
  const meta = doc("mixed").children[0];
  expect(meta.children[0].props.value).toBe("A file name that is not a feature");
  expect(meta.children[1].props).toEqual({ href: "https://example.invalid/never-read", text: "A link that the engine does not follow" });
  expect(meta.children[2].props.value).toBe("2026-06-01T08:00:00Z");
  expect(meta.children[3].props.bounds.values).toEqual([8.1, 46.7, 8.4, 46.9]);
  const route = doc("route").children[0];
  expect(route.props.number).toBe(1);
  expect(route.children[0].props.name).toBe("Start");
  const segment = doc("track").children[0].children[0];
  expect(segment.children[0].props).toMatchObject({
    elevation: { value: 1200.5, unit: "m" }, time: "2026-06-01T08:00:00Z",
  });
  expect(segment.children[2].children[0].children[0].props.bpm).toBe(141);
  expect(doc("short").children[0].children[0].props.coordinates.values).toEqual([10, 10]);
  expect(doc("waypoints").children[2].props.description).toBe("The text of a description.");
});

test("UTF-8 byte coverage points at typed model values and rejects an unknown GPX field", () => {
  const source = wrap('<wpt lat="1" lon="2"><name>Ü &amp; π</name></wpt>');
  const { coverage, wire } = inspectGpx(source);
  const name = coverage.find(r => r.kind === "typed" && r.pointer.endsWith("/props/name"))!;
  expect(Buffer.from(source).subarray(name.start, name.end).toString()).toBe("Ü &amp; π");
  const longitude = coverage.find(r => r.kind === "typed" && r.pointer.endsWith("/coordinates/values/0"))!;
  expect(Buffer.from(source).subarray(longitude.start, longitude.end).toString()).toBe("2");
  expect(coverage.at(-1)?.end).toBe(Buffer.byteLength(source));
  expect(modelToMap(wire).features[0].properties?.name).toBe("Ü & π");
  expect(() => gpxToModel(wrap("<other>hidden</other>"))).toThrow();
});

test("the coverage walk keeps quoted delimiters in an inert link and rejects unsupported subtrees", () => {
  const source = wrap(`<metadata><link href='https://example.invalid/?a=>b' /></metadata>`);
  const { wire, coverage } = inspectGpx(source);
  const href = coverage.find(r => r.kind === "typed" && r.pointer.endsWith("/props/href"))!;
  expect(Buffer.from(source).subarray(href.start, href.end).toString()).toBe("https://example.invalid/?a=>b");
  expect(modelToSvg(wire).svg).not.toContain("example.invalid");
  for (const body of [
    '<wpt lat="1" lon="0" discarded="true"/>',
    '<wpt lat="1" lon="0"><name>one</name><name>two</name></wpt>',
    '<wpt lat="1" lon="0"><ele>abc</ele></wpt>',
    '<wpt lat="1" lon="0"><name><script>hidden</script></name></wpt>',
    '<extensions><hr xmlns="urn:unknown">141</hr></extensions>',
    '<metadata>unmapped text</metadata>',
    '<wpt lat="1" lon="2"><name><![CDATA[hidden]]></name></wpt>',
    '<extensions><html xmlns="urn:unknown">hidden</html></extensions>',
  ]) expect(() => gpxToModel(wrap(body))).toThrow();
});

test("the elevation profile reads heights in metres from the checked points on each segment", () => {
  const read = (file: string) => readModel(gpxToModel(corpus(file + ".gpx")), {}, registry).model.root;
  const track = read("track");
  const samples = elevationProfile(track);
  expect(samples.map(s => s.metres)).toEqual([1200.5, 1310, 1422, 1420, 1380, 1290, 1205]);
  expect(samples[0]).toMatchObject({ name: "Ridge walk", segment: 0, point: 0, longitude: 8.2,
    latitude: 46.8, time: "2026-06-01T08:00:00Z", line: 7 });
  expect(samples[3]).toMatchObject({ segment: 1, point: 0, metres: 1420 });
  expect(elevationProfile(read("route"))).toMatchObject([{ point: 2, metres: 434 }]);
  expect(elevationProfile(read("waypoints"))).toMatchObject([{ name: "City", metres: 408 }]);
  expect(elevationProfile(read("mixed"))).toEqual([]);
  const first = track.children![0].children![0].children![0];
  first.props!.elevation = { unit: "m", value: 800 };
  expect(elevationProfile(track)[0].metres).toBe(800);
  first.props!.elevation = { unit: "ft", value: 800 };
  expect(() => elevationProfile(track)).toThrow("metres");
});
