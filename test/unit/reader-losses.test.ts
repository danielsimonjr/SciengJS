import { expect, test } from "bun:test";
import { BPMN_NAMESPACE, readBpmn } from "../../src/bpmn/model.ts";
import { DMN_NAMESPACES, readDmn } from "../../src/dmn/model.ts";
import { GPX_NAMESPACE, readGpx } from "../../src/geojson/gpx.ts";
import { convertHtml } from "../../src/html/convert.ts";
import { readStl } from "../../src/mesh/read-stl.ts";
import { GRAPHML_NAMESPACE, readGraphml } from "../../src/network/graphml.ts";
import { SCXML_NAMESPACE, readScxml } from "../../src/scxml/model.ts";

const ignored = (name: string, count = 1) => `the reader ignores ${name} (${count} in the file)`;

test("GPX keeps feature names but reports metadata, extensions and route point names", () => {
  const source = `<gpx xmlns="${GPX_NAMESPACE}"><metadata><name>a</name><link/><link/><time>b</time><bounds/></metadata><rte><name>route</name><rtept lat="1" lon="2"><name>point</name></rtept><rtept lat="2" lon="1"><extensions/></rtept></rte></gpx>`;
  expect(readGpx(source).warnings).toEqual([ignored("metadata name"), ignored("metadata link", 2), ignored("metadata time"), ignored("metadata bounds"), ignored("route point name"), ignored("extensions")]);
});

test("HTML counts omitted elements, with no script text or SVG title", () => {
  const result = convertHtml("<title>page</title><style>a</style><script>secret</script><p>text</p><script>secret</script><svg><title>image</title></svg>");
  expect(result.warnings).toEqual([ignored("title"), ignored("style"), ignored("script without execution", 2)]);
  expect(result.markdown).not.toContain("secret");
});

test("binary STL reports only nonempty header, normals and attribute words", () => {
  const bytes = new Uint8Array(184);
  bytes[80] = 2;
  const warnings: string[] = [];
  readStl(bytes, 2, warnings);
  expect(warnings).toEqual([]);
  bytes[79] = bytes[95] = bytes[134] = bytes[183] = 1;
  readStl(bytes, 2, warnings);
  expect(warnings).toEqual([ignored("binary STL header"), ignored("facet normal", 2), ignored("attribute word")]);
});

test("BPMN reports documentation and extension elements on a task and its process", () => {
  const source = `<definitions xmlns="${BPMN_NAMESPACE}"><process><documentation>a</documentation><task><documentation>b</documentation><extensionElements/></task></process></definitions>`;
  expect(readBpmn(source).warnings).toEqual([ignored("documentation", 2), ignored("extensionElements")]);
});

test("SCXML keeps an entry marker and never evaluates its content", () => {
  const source = `<scxml xmlns="${SCXML_NAMESPACE}"><datamodel/><state id="a"><onentry><script>secret</script></onentry></state><script>secret</script></scxml>`;
  const model = readScxml(source);
  expect(model.states[0]?.entry).toBe(true);
  expect(model.warnings).toEqual([ignored("datamodel"), ignored("onentry content"), ignored("script without execution", 2)]);
});

test("DMN reports descriptions but no names from another namespace", () => {
  const source = `<definitions xmlns="${DMN_NAMESPACES["1.3"]}"><description/><decision id="x"><description/><description xmlns="urn:other"/></decision></definitions>`;
  expect(readDmn(source).warnings).toEqual([ignored("description", 2)]);
});

test("GraphML distinguishes ignored graph data from values and defaults for nodes", () => {
  const source = `<graphml xmlns="${GRAPHML_NAMESPACE}"><key id="k" for="node"><default>default</default></key><key id="g" for="graph"><default>other</default></key><graph edgedefault="directed"><desc>test</desc><data key="g">a</data><node id="a"><data key="k">value</data></node><node id="b"/></graph></graphml>`;
  const graph = readGraphml(source);
  expect(graph.warnings).toEqual(["default", "desc", "data"].map((name) => `line 1: the engine ignores the element ${name} (1 in the file)`));
  expect(graph.nodes.map((node) => node.attributes.get("k"))).toEqual(["value", "default"]);
});

test("clean input gives no warning for an SVG title, a GPX feature name or an empty SCXML marker", () => {
  expect(convertHtml("<svg><title>icon</title></svg>").warnings).toEqual([]);
  expect(readGpx(`<gpx xmlns="${GPX_NAMESPACE}"><wpt lat="1" lon="2"><name>station</name></wpt></gpx>`).warnings).toEqual([]);
  expect(readScxml(`<scxml xmlns="${SCXML_NAMESPACE}"><state id="a"><onentry/></state></scxml>`).warnings).toEqual([]);
});

test("many omissions of one kind need one warning and reveal no source text", () => {
  const result = convertHtml("<script>secret</script>".repeat(1000));
  expect(result.warnings).toEqual([ignored("script without execution", 1000)]);
});
