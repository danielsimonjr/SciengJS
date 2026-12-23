import { rejectionOf } from "../support/rejections.ts";
import { afterAll, describe, expect, test } from "bun:test";
import { render } from "../../src/index.ts";
import { RenderError } from "../../src/errors.ts";
import { svgToPng } from "../../src/raster/index.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { invariantFaults, PAYLOADS } from "../support/svg-invariant.ts";
import { LIMITS } from "../support/limits.ts";
import { svgLabels } from "../support/svg-labels.ts";

// The output safety invariant: every stage that writes SVG from untrusted text gives well-formed XML 1.0 with only
// allow-listed elements and attributes, no script, no event handler, no remote or file reference, no script URL and
// no character that XML forbids, whatever text the source holds.

const scratch = makeScratch("scieng-svg-safety-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));

const dec = new TextDecoder();


const dotStr = (s: string): string => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const htmlEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A DOT source that puts the payload into each text-carrying attribute of a node, an edge, the graph and an HTML label. */
function dotSource(p: string): string {
  const v = dotStr(p);
  const keys = ["label", "xlabel", "fontname", "fontcolor", "color", "fillcolor", "class", "id", "tooltip", "URL", "href", "target", "style", "comment", "labelfontname"];
  const nodes = keys.map((k, i) => `n${i} [${k}=${v}];`).join("\n");
  const edgeKeys = ["label", "headlabel", "taillabel", "fontname", "labelfontname", "headURL", "tailURL", "edgeURL", "labelURL", "edgetooltip", "labeltooltip", "edgetarget"];
  const edges = edgeKeys.map((k, i) => `n${i} -> n${i + 1} [${k}=${v}, headlabel=h, taillabel=t, label=l];`).join("\n");
  const h = htmlEsc(p);
  const html = `hl [label=<<TABLE HREF="${h}" TITLE="${h}" ID="${h}" CLASS="${h}" TOOLTIP="${h}" TARGET="${h}"><TR><TD HREF="${h}" BGCOLOR="${h}"><FONT FACE="${h}" COLOR="${h}">${h}</FONT></TD></TR></TABLE>>];`;
  return `digraph { graph [fontname=${v}, label=${v}, URL=${v}, id=${v}];\n${nodes}\n${edges}\n${html}\n}`;
}

const line = (p: string): string => p.replace(/[\r\n]/g, " ");
/** A SysML string literal: the tokenizer reads only the escapes \" and \\, so each other character goes in as it is. */
const sysmlString = (p: string): string => `"${line(p).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

const SOURCES: Record<string, (p: string) => { type: string; source: string; options?: Record<string, unknown> }> = {
  dot: (p) => ({ type: "dot", source: dotSource(p) }),
  "mermaid sequence": (p) => ({
    type: "mermaid",
    source: `sequenceDiagram\nparticipant A as ${line(p)}\nparticipant B\nA->>B: ${line(p)}\nNote over A,B: ${line(p)}\nloop ${line(p)}\nB-->>A: ${line(p)}\nend`,
    options: { lenient: true },
  }),
  "mermaid class": (p) => ({
    type: "mermaid",
    source: `classDiagram\nclass Order {\n  +${line(p)}\n}\nclass Customer\nCustomer "${line(p).replace(/"/g, "'")}" --> "*" Order : ${line(p)}`,
    options: { lenient: true },
  }),
  "mermaid state": (p) => ({
    type: "mermaid",
    source: `stateDiagram-v2\n[*] --> Still\nStill : ${line(p)}\nStill --> Moving : ${line(p)}\nMoving --> [*]`,
    options: { lenient: true },
  }),
  "sysml bdd": (p) => ({
    type: "sysml",
    source: `part def Vehicle { attribute note = ${sysmlString(p)}; }`,
  }),
  "sysml ibd": (p) => ({
    type: "sysml",
    source: `part def Wheel { attribute w = ${sysmlString(p)}; }\npart def Vehicle { part wheel : Wheel; attribute v = ${sysmlString(p)}; }`,
    options: { view: "ibd", root: "Vehicle" },
  }),
  "sysml requirements": (p) => ({
    type: "sysml",
    source: `requirement def Limit { attribute k = ${sysmlString(p)}; }\nrequirement r : Limit;\npart def V;\nsatisfy r by V;`,
    options: { view: "requirements" },
  }),
  bpmn: (p) => ({ type: "bpmn", source: bpmnSource(p) }),
  "bpmn pools": (p) => ({ type: "bpmn", source: bpmnPoolSource(p, false) }),
  "bpmn positions": (p) => ({ type: "bpmn", source: bpmnPoolSource(p, true) }),
  "dmn diagram": (p) => ({ type: "dmn", source: dmnSource(p), options: { view: "diagram" } }),
  "dmn table": (p) => ({ type: "dmn", source: dmnSource(p), options: { decision: "d" } }),
  graphml: (p) => ({ type: "graphml", source: graphmlSource(p) }),
  "graphml neato": (p) => ({ type: "graphml", source: graphmlSource(p), options: { layout: "neato", label: "name" } }),
  gexf: (p) => ({ type: "gexf", source: gexfSource(p) }),
  scxml: (p) => ({ type: "scxml", source: scxmlSource(p) }),
  cmmn: (p) => ({ type: "cmmn", source: cmmnSource(p) }),
  "modelica connections": (p) => ({ type: "modelica", source: modelicaSource(p) }),
  "modelica placement": (p) => ({ type: "modelica", source: modelicaSource(p), options: { layout: "placement" } }),
  "modelica inheritance": (p) => ({ type: "modelica", source: modelicaSource(p), options: { view: "inheritance" } }),
  "modelica package": (p) => ({ type: "modelica", source: modelicaSource(p), options: { view: "package" } }),
  plot: (p) => ({
    type: "plot",
    source: JSON.stringify({
      data: [{ type: "scatter", mode: "lines+markers", name: p, x: [1, 2], y: [1, 2], text: [p, p], line: { color: p }, marker: { color: p } }],
      layout: {
        title: { text: p }, font: { color: p }, paper_bgcolor: p, plot_bgcolor: p,
        xaxis: { title: { text: p }, gridcolor: p }, yaxis: { title: { text: p } },
        shapes: [{ type: "rect", x0: 0, x1: 1, y0: 0, y1: 1, xref: "x", yref: "y", fillcolor: p, line: { color: p } }],
        annotations: [{ text: p, x: 1, y: 1, xref: "x", yref: "y" }],
      },
    }),
    options: { lenient: true },
  }),
  // A DXF value is one line. The source cuts a long payload below the text limit and the name limit.
  "dxf text": (p) => ({ type: "dxf", source: dxfSource("TEXT", p) }),
  "dxf mtext": (p) => ({ type: "dxf", source: dxfSource("MTEXT", p) }),
  // A name in quotes holds each character. The source cuts a long payload below the name limit.
  "newick rectangular": (p) => ({ type: "newick", source: newickSource(p) }),
  "newick cladogram": (p) => ({ type: "newick", source: newickSource(p), options: { layout: "cladogram" } }),
  // The payload is the label, each style value and a property name. A style value outside its pattern is never written.
  geojson: (p) => ({ type: "geojson", source: geoJsonSource(p), options: { label: "name", graticule: true, scaleBar: true } }),
  // The payload is the name of a waypoint, of a route and of a track. The name is the label of the feature.
  gpx: (p) => ({ type: "gpx", source: gpxSource(p), options: { label: "name", graticule: true, scaleBar: true } }),
  wavedrom: (p) => ({
    type: "wavedrom",
    source: JSON.stringify({ signal: [[p.slice(0, 256), { name: p.slice(0, 256), wave: "=3x", data: [p.slice(0, 256), p.slice(0, 256)] }]], [p.slice(0, 64)]: p }),
  }),
};

/** A GPX source that puts the payload into the name of a waypoint, of a route and of a track. */
function gpxSource(p: string): string {
  const name = `<name>${p.replace(/[&<>\r]/g, (c) => `&#${c.charCodeAt(0)};`)}</name>`;
  return (
    `<gpx xmlns="http://www.topografix.com/GPX/1/1"><wpt lat="2" lon="1">${name}</wpt><rte>${name}<rtept lat="0" lon="0"/><rtept lat="4" lon="3"/></rte>` +
    `<trk>${name}<trkseg><trkpt lat="1" lon="0"/><trkpt lat="3" lon="4"/></trkseg></trk></gpx>`
  );
}

/** A GeoJSON source that puts the payload into the label, into each style property and into a property name. */
function geoJsonSource(p: string): string {
  const properties = { name: p, stroke: p, fill: p, "stroke-width": p, "stroke-opacity": p, "fill-opacity": p, "marker-color": p, [p.slice(0, 200)]: p };
  const geometries = [
    { type: "Point", coordinates: [1, 2] },
    { type: "LineString", coordinates: [[0, 0], [3, 4]] },
    { type: "Polygon", coordinates: [[[0, 0], [4, 0], [4, 4], [0, 0]]] },
  ];
  return JSON.stringify({ type: "FeatureCollection", features: geometries.map((geometry) => ({ type: "Feature", id: p, properties, geometry })) });
}

/** A DXF source that puts the payload into a text, into a layer name and into a block name. */
function dxfSource(kind: string, p: string): string {
  const name = line(p).slice(0, 200);
  const block = `0\nBLOCK\n2\n${name}\n0\n${kind}\n8\n${name}\n10\n0\n20\n0\n40\n5\n1\n${line(p).slice(0, 4000)}\n0\nENDBLK\n`;
  return `0\nSECTION\n2\nBLOCKS\n${block}0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nINSERT\n2\n${name}\n10\n0\n20\n0\n0\n${kind}\n8\n${name}\n10\n0\n20\n9\n40\n5\n1\n${line(p).slice(0, 4000)}\n0\nENDSEC\n0\nEOF\n`;
}

/** A Newick source that puts the payload into the name of a leaf, of a group and of the root. */
function newickSource(p: string): string {
  const name = `'${p.slice(0, 120).replace(/'/g, "''")}'`;
  return `((${name}:1,B:2)${name}:1,C:3)${name};`;
}

/** An XML attribute value that the reader decodes to the payload. A tab and a line end are references, so the name keeps them. */
const xmlValue = (p: string): string =>
  p.replace(/[&<>"\t\r\n]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A DMN source that puts the payload into each name of the diagram and into each text of a decision table. */
function dmnSource(p: string): string {
  const v = xmlValue(p);
  return (
    `<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" name="${v}"><inputData id="i" name="${v}"/>` +
    `<knowledgeSource id="s" name="${v}"/><businessKnowledgeModel id="b" name="${v}"/><decision id="d" name="${v}">` +
    `<informationRequirement><requiredInput href="#i"/></informationRequirement>` +
    `<knowledgeRequirement><requiredKnowledge href="#b"/></knowledgeRequirement>` +
    `<authorityRequirement><requiredAuthority href="#s"/></authorityRequirement>` +
    `<decisionTable><input label="${v}"><inputExpression><text>${v}</text></inputExpression></input><output label="${v}" name="${v}"/>` +
    `<annotation name="${v}"/><rule><inputEntry><text>${v}</text></inputEntry><outputEntry><text>${v}</text></outputEntry>` +
    `<annotationEntry><text>${v}</text></annotationEntry></rule></decisionTable></decision></definitions>`
  );
}

/**
 * The count of the payloads that each stage with the strict XML reader rejects. The reader rejects the three payloads
 * with a character that XML forbids, and the payload that is longer than an attribute value can be.
 */
const XML_REJECTED: Record<string, number> = { bpmn: 4, "bpmn pools": 4, "bpmn positions": 4, "dmn diagram": 4, "dmn table": 4, graphml: 4, "graphml neato": 4, gexf: 4 };

/** A GraphML source that puts the payload into each text that the stage draws: an id, a label, a name and an edge label. */
function graphmlSource(p: string): string {
  const v = xmlValue(p);
  return (
    `<graphml xmlns="http://graphml.graphdrawing.org/xmlns"><key id="l" for="all" attr.name="label"/><key id="n" for="node" attr.name="name"/>` +
    `<graph edgedefault="directed"><node id="a"><data key="l">${v}</data><data key="n">${v}</data></node><node id="${v}"/>` +
    `<node id="g"><data key="l">${v}</data><graph><node id="i"><data key="n">${v}</data></node></graph></node>` +
    `<edge source="a" target="g"><data key="l">${v}</data></edge><edge source="${v}" target="i"/></graph></graphml>`
  );
}

/** A GEXF source that puts the payload into each text that the stage draws: an id, a node label and an edge label. */
function gexfSource(p: string): string {
  const v = xmlValue(p);
  return (
    `<gexf xmlns="http://gexf.net/1.3"><graph defaultedgetype="mutual"><nodes><node id="a" label="${v}"/><node id="${v}"/>` +
    `<node id="g" label="${v}"><nodes><node id="i" label="${v}"/></nodes></node></nodes>` +
    `<edges><edge source="a" target="g" label="${v}" weight="${v}"/><edge source="${v}" target="i"/></edges></graph></gexf>`
  );
}

/** A BPMN source that puts the payload into each name that the stage draws. A payload with a character that XML forbids rejects. */
function bpmnSource(p: string): string {
  const v = xmlValue(p);
  return (
    `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process id="p" name="${v}">` +
    `<startEvent id="s" name="${v}"/><task id="t" name="${v}"/><callActivity id="c" name="${v}"/><exclusiveGateway id="g" name="${v}"/>` +
    `<subProcess id="u" name="${v}"><task id="i" name="${v}"/></subProcess><subProcess id="e" name="${v}"/>` +
    `<boundaryEvent id="b" name="${v}" attachedToRef="t"/><endEvent id="x" name="${v}"/>` +
    `<sequenceFlow name="${v}" sourceRef="s" targetRef="t"/><sequenceFlow name="${v}" sourceRef="t" targetRef="u"/>` +
    `<sequenceFlow name="${v}" sourceRef="g" targetRef="x"/></process></definitions>`
  );
}

/**
 * A BPMN source with pools, lanes and a message flow, which puts the payload into each name that the stage draws. With
 * `positions`, the source has complete diagram positions, so the SVG writer of the stage draws it. Without them, the
 * graph stage draws it.
 */
function bpmnPoolSource(p: string, positions: boolean): string {
  const v = xmlValue(p);
  const shape = (id: string, x: number, y: number, width: number, height: number, more = ""): string =>
    `<bpmndi:BPMNShape bpmnElement="${id}"${more}><dc:Bounds x="${x}" y="${y}" width="${width}" height="${height}"/></bpmndi:BPMNShape>`;
  const edge = (id: string, points: string): string => `<bpmndi:BPMNEdge bpmnElement="${id}">${points}</bpmndi:BPMNEdge>`;
  const diagram =
    `<bpmndi:BPMNDiagram><bpmndi:BPMNPlane>${shape("a", 0, 0, 800, 300)}${shape("l", 30, 0, 770, 300)}${shape("b", 0, 400, 800, 100, ` isHorizontal="false"`)}` +
    `${shape("s", 60, 60, 36, 36)}${shape("t", 150, 40, 120, 80)}${shape("g", 320, 55, 50, 50)}${shape("u", 420, 30, 300, 200, ` isExpanded="true"`)}${shape("i", 450, 80, 100, 80)}` +
    `${shape("c", 150, 180, 120, 80)}${edge("f", `<di:waypoint x="96" y="78"/><di:waypoint x="150" y="78"/>`)}${edge("m", `<di:waypoint x="210" y="260"/><di:waypoint x="210" y="400"/>`)}` +
    `</bpmndi:BPMNPlane></bpmndi:BPMNDiagram>`;
  return (
    `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI">` +
    `<collaboration name="${v}"><participant id="a" name="${v}" processRef="p"/><participant id="b" name="${v}"/><messageFlow id="m" name="${v}" sourceRef="c" targetRef="b"/></collaboration>` +
    `<process id="p" name="${v}"><laneSet><lane id="l" name="${v}"><flowNodeRef>t</flowNodeRef></lane></laneSet>` +
    `<startEvent id="s" name="${v}"/><task id="t" name="${v}"/><exclusiveGateway id="g" name="${v}"/><subProcess id="u" name="${v}"><task id="i" name="${v}"/></subProcess>` +
    `<subProcess id="c" name="${v}"><task name="${v}"/></subProcess><sequenceFlow id="f" name="${v}" sourceRef="s" targetRef="t"/></process>${positions ? diagram : ""}</definitions>`
  );
}

/**
 * A CMMN source that puts the payload into each text that the stage draws: each name, an event and a condition. The
 * condition of a rule takes the payload also. The source cuts a long payload below the label limit.
 */
function cmmnSource(p: string): string {
  const v = xmlValue(p.slice(0, 200));
  const text = v.replace(/]]>/g, "");
  return (
    `<definitions xmlns="http://www.omg.org/spec/CMMN/20151109/MODEL"><case name="${v}"><caseFileModel><caseFileItem id="f" name="${v}"/></caseFileModel><casePlanModel name="${v}">` +
    `<planItem id="a" name="${v}" definitionRef="t"><itemControl><repetitionRule><condition>${text}</condition></repetitionRule></itemControl></planItem>` +
    `<planItem id="b" definitionRef="s"><entryCriterion sentryRef="y"/><exitCriterion sentryRef="z"/></planItem><planItem id="c" definitionRef="l"/><planItem definitionRef="m"/>` +
    `<humanTask id="t"/><stage id="s" name="${v}"><planItem definitionRef="t"/></stage><userEventListener id="l" name="${v}"/><milestone id="m" name="${v}"/>` +
    `<sentry id="y"><planItemOnPart sourceRef="a"><standardEvent>${text}</standardEvent></planItemOnPart><caseFileItemOnPart sourceRef="f"/><ifPart><condition>${text}</condition></ifPart></sentry>` +
    `<sentry id="z"><ifPart><condition>${text}</condition></ifPart></sentry></casePlanModel></case></definitions>`
  );
}

/**
 * A Modelica source that puts the payload into each text that the stage draws. A quoted identifier takes the printable
 * ASCII characters of the payload: it is the name of the class, of a type, of a component, of a port and of a base. A
 * string in the subscripts takes the whole payload, and the label of the component shows it. The description, the
 * modification and the annotation also hold the payload, and the stage draws none of them.
 */
function modelicaSource(p: string): string {
  const name = `'${p.replace(/[^ -~]/g, "").slice(0, 100).replace(/[\\']/g, "\\$&")}x'`;
  const text = `"${p.replace(/[\\"]/g, "\\$&")}"`;
  const at = "annotation(Placement(transformation(extent = {{0, 0}, {10, 10}})), Documentation(info = " + text + "))";
  return (
    `package ${name} model ${name} ${text} extends ${name}.${name}; ${name} ${name}[size(${text}, 1)](v = ${text}) ${text} ${at}; ${name} b[2] ${at};\n` +
    `equation connect(${name}.${name}[1], b[f(${text})].${name}); end ${name}; end ${name};`
  );
}

/**
 * An SCXML source that puts the payload into each text that the stage draws: the name, an event and a condition. An id
 * takes the payload with each blank removed. The source cuts a long payload below the label limit.
 */
function scxmlSource(p: string): string {
  const v = xmlValue(p.slice(0, 200));
  const id = xmlValue(p.slice(0, 200).replace(/[ \t\r\n]/g, "")) || "a";
  return (
    `<scxml xmlns="http://www.w3.org/2005/07/scxml" name="${v}"><state id="${id}"><onentry><script>${v.replace(/]]>/g, "")}</script></onentry>` +
    `<transition event="${v}" cond="${v}" target="f"/><transition cond="${v}"/></state><state id="g"><state id="h"><transition event="${v}" target="g"/></state></state><final id="f"/></scxml>`
  );
}

async function resvgError(svg: string): Promise<string> {
  try {
    await svgToPng(svg, { scale: 1, maxMemoryMb: 1024, assetsUrl: ASSETS });
    return "";
  } catch (err) {
    return String(err);
  }
}

describe("the reviewer payloads", () => {
  test("a DOT fontname that closes its attribute gives no script and no injected attribute", async () => {
    const out = await render({ type: "dot", format: "svg", source: 'digraph { n [label=x, fontname="x\\"><script>window.__pwn=1</script><text a=\\""] }' });
    const svg = dec.decode(out.bytes);
    expect(svg).not.toContain("<script");
    expect(svg).not.toMatch(/\sa=""/);
    expect(invariantFaults(svg)).toEqual([]);
    expect(out.warnings.some((w) => w.includes("fontname"))).toBe(true);
  });

  test("a quote in a DOT fontname gives a well-formed SVG", async () => {
    const out = await render({ type: "dot", format: "svg", source: 'digraph { a -> b [fontname="g\\"x", label=l, labelfontname="e\\"f", headlabel=h] }' });
    const svg = dec.decode(out.bytes);
    expect(invariantFaults(svg)).toEqual([]);
    expect(await resvgError(svg)).toBe("");
  });

  test("an HTML FONT FACE that decodes to markup gives no script", async () => {
    const out = await render({ type: "dot", format: "svg", source: 'digraph { n [label=<<FONT FACE="q&quot;&gt;&lt;script&gt;">x</FONT>>] }' });
    const svg = dec.decode(out.bytes);
    expect(svg).not.toContain("<script");
    expect(invariantFaults(svg)).toEqual([]);
  });

  test("a DOT URL with a script scheme keeps no script URL", async () => {
    const out = await render({ type: "dot", format: "svg", source: 'digraph { n [URL="javascript:alert(1)"] m [URL="https://example.org/a"] }' });
    const svg = dec.decode(out.bytes);
    expect(svg.toLowerCase()).not.toContain("javascript:");
    expect(svg).toContain("https://example.org/a");
  });

  test("F15: a DOT label with characters that XML forbids gives a valid SVG with U+FFFD, and a png", async () => {
    const source = 'digraph { a [label="a\u0001b\u0008c\u000bd\ufffee"] }';
    const out = await render({ type: "dot", format: "svg", source });
    const svg = dec.decode(out.bytes);
    expect(svg).not.toMatch(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/);
    expect(svg).toContain("a\ufffdb\ufffdc\ufffdd\ufffde");
    expect(out.warnings).toContain("each character outside the XML 1.0 range is shown as U+FFFD");
    const png = await render({ type: "dot", format: "png", source }, { assetsUrl: ASSETS });
    expect([...png.bytes.slice(1, 4)]).toEqual([0x50, 0x4e, 0x47]);
  });

  test("a plot marker symbol outside the list rejects with E_INPUT before any SVG is written", async () => {
    const source = JSON.stringify({ data: [{ type: "scatter", mode: "markers", x: [1], y: [1], marker: { symbol: "\"><script>alert(1)</script><x a=\"" } }] });
    let code = "";
    try {
      await render({ type: "plot", format: "svg", source, options: { lenient: true } });
    } catch (err) {
      code = err instanceof RenderError ? err.code : String(err);
    }
    expect(code).toBe("E_INPUT");
  });

  test("a plot colour with a remote url() keeps no remote reference", async () => {
    const source = JSON.stringify({ data: [{ type: "scatter", mode: "lines", x: [1, 2], y: [1, 2], line: { color: "url(http://127.0.0.1:9/x)" } }] });
    const out = await render({ type: "plot", format: "svg", source });
    expect(dec.decode(out.bytes)).not.toContain("127.0.0.1");
  });
});

describe("F15: one rule for a character that XML 1.0 forbids, in every stage", () => {
  const C1 = String.fromCharCode(1);
  const REPLACEMENT = String.fromCharCode(0xfffd);
  const WARNING = "each character outside the XML 1.0 range is shown as U+FFFD";
  const cases: Array<[string, { type: string; source: string; options?: Record<string, unknown> }]> = [
    ["dot", { type: "dot", source: `digraph { a [label="a${C1}b"] }` }],
    ["mermaid sequence", { type: "mermaid", source: `sequenceDiagram\nA->>B: a${C1}b` }],
    ["mermaid class", { type: "mermaid", source: `classDiagram\nclass Order {\n  +a${C1}b\n}` }],
    ["mermaid state", { type: "mermaid", source: `stateDiagram-v2\n[*] --> S\nS --> T : a${C1}b` }],
    ["sysml", { type: "sysml", source: `part def V { attribute n = "a${C1}b"; }` }],
    ["plot", { type: "plot", source: JSON.stringify({ data: [{ type: "scatter", x: [1], y: [1] }], layout: { title: { text: `a${C1}b` } } }) }],
    ["wavedrom", { type: "wavedrom", source: JSON.stringify({ signal: [{ name: `a${C1}b`, wave: "0" }] }) }],
    ["newick", { type: "newick", source: `('a${C1}b':1,C:2);` }],
    ["geojson", { type: "geojson", source: JSON.stringify({ type: "Feature", properties: { name: `a${C1}b` }, geometry: { type: "Point", coordinates: [1, 2] } }), options: { label: "name" } }],
    ["dxf", { type: "dxf", source: `0\nSECTION\n2\nENTITIES\n0\nTEXT\n10\n0\n20\n0\n40\n5\n1\na${C1}b\n0\nENDSEC\n0\nEOF\n` }],
  ];
  for (const [stage, req] of cases) {
    test(`${stage}: the character becomes U+FFFD with one warning`, async () => {
      const out = await render({ type: req.type, format: "svg", source: req.source, options: req.options } as never);
      const svg = dec.decode(out.bytes);
      expect(svg).toContain(`a${REPLACEMENT}b`);
      expect(svg).not.toContain(C1);
      expect(out.warnings.filter((w) => w.endsWith(WARNING))).toHaveLength(1);
    });
  }

  // The math stage draws each character as a glyph of the math font. The font holds no glyph for a forbidden
  // character, so the stage rejects and writes no SVG.
  for (const [name, bad] of [["a C0 control", C1], ["U+FFFE", String.fromCharCode(0xfffe)], ["a lone surrogate", String.fromCharCode(0xd800)]] as const) {
    test(`math: ${name} rejects with E_UNSUPPORTED, bare and in a text box`, async () => {
      for (const source of [`x${bad}y`, `\\text{a${bad}b}`]) {
        const err = await rejectionOf(render({ type: "math", format: "svg", source } as never));
        expect(err.code).toBe("E_UNSUPPORTED");
        expect(err.message).toContain("the math font holds no glyph for");
      }
    });
  }
});

describe("the drawing shows the text of the source", () => {
  // An entity reference, a markup symbol, a record symbol and a Graphviz escape (\N, \G, \\) of the source are text.
  const TEXT = String.raw`&lt;b&gt; &#65; &amp; & <i> {a|b} \N \G \\ z`;
  const literal = sysmlString(TEXT);
  const v = xmlValue(TEXT);
  const cases: Array<[string, { type: string; source: string; options?: Record<string, unknown> }, string]> = [
    ["sysml bdd", { type: "sysml", source: `part def A { attribute k = ${literal}; }` }, `k = ${literal}`],
    ["sysml bdd, inherited", { type: "sysml", source: `part def A { attribute k = ${literal}; } part def B :> A;` }, `k = ${literal} (from A)`],
    ["sysml requirements", { type: "sysml", source: `requirement def R { attribute k = ${literal}; }`, options: { view: "requirements" } }, `k = ${literal}`],
    ["mermaid sequence", { type: "mermaid", source: `sequenceDiagram\nA->>B: ${TEXT}` }, TEXT],
    ["bpmn", { type: "bpmn", source: `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process id="p"><task id="t" name="${v}"/></process></definitions>` }, TEXT],
    ["dmn", { type: "dmn", source: `<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/"><inputData id="i" name="${v}"/></definitions>`, options: { view: "diagram" } }, TEXT],
    ["cmmn", { type: "cmmn", source: `<definitions xmlns="http://www.omg.org/spec/CMMN/20151109/MODEL"><case><casePlanModel name="${v}"><planItem definitionRef="m"/><milestone id="m" name="m"/></casePlanModel></case></definitions>` }, TEXT],
    ["scxml", { type: "scxml", source: `<scxml xmlns="http://www.w3.org/2005/07/scxml" name="${v}"><state id="a"/></scxml>` }, TEXT],
    ["graphml", { type: "graphml", source: `<graphml xmlns="http://graphml.graphdrawing.org/xmlns"><graph edgedefault="directed"><node id="${v}"/></graph></graphml>` }, TEXT],
    ["gexf", { type: "gexf", source: `<gexf xmlns="http://gexf.net/1.3"><graph><nodes><node id="a" label="${v}"/></nodes></graph></gexf>` }, TEXT],
    ["newick", { type: "newick", source: `('${TEXT}':1,b:2);` }, TEXT],
    ["geojson", { type: "geojson", source: JSON.stringify({ type: "Feature", properties: { name: TEXT }, geometry: { type: "Point", coordinates: [1, 2] } }), options: { label: "name" } }, TEXT],
    ["wavedrom", { type: "wavedrom", source: JSON.stringify({ signal: [{ name: TEXT, wave: "0" }] }) }, TEXT],
    ["plot", { type: "plot", source: JSON.stringify({ data: [{ type: "scatter", x: [1], y: [1] }], layout: { title: { text: TEXT } } }) }, TEXT],
  ];
  for (const [stage, req, shown] of cases) {
    test(`${stage}: an entity reference, a record symbol and a backslash stay as written`, async () => {
      const out = await render({ type: req.type, format: "svg", source: req.source, options: req.options } as never);
      expect(svgLabels(dec.decode(out.bytes))).toContain(shown);
    });
  }
});

describe("the payload matrix", () => {
  for (const [stage, make] of Object.entries(SOURCES)) {
    test(`${stage}: every payload gives an SVG that holds the invariant, or a clean rejection`, async () => {
      let rendered = 0;
      const faults: string[] = [];
      for (const p of PAYLOADS) {
        const req = make(p);
        try {
          const out = await render({ type: req.type, format: "svg", source: req.source, options: req.options } as never);
          const svg = dec.decode(out.bytes);
          rendered++;
          for (const f of invariantFaults(svg)) faults.push(`${JSON.stringify(p.slice(0, 40))}: ${f}`);
          const resvg = await resvgError(svg);
          if (resvg !== "" && !resvg.includes("E_LIMIT") && !/the limit is/.test(resvg)) faults.push(`${JSON.stringify(p.slice(0, 40))}: resvg ${resvg.slice(0, 120)}`);
        } catch (err) {
          if (!(err instanceof RenderError) || !["E_INPUT", "E_LIMIT"].includes(err.code)) {
            faults.push(`${JSON.stringify(p.slice(0, 40))}: unexpected ${String(err).slice(0, 160)}`);
          }
        }
      }
      if (process.env.SVG_SAFETY_COUNTS) console.log(`${stage}: ${rendered} rendered, ${PAYLOADS.length - rendered} rejected`);
      expect(faults).toEqual([]);
      // The strict XML reader of the BPMN stage rejects the three payloads with a character that XML forbids, and the
      // payload that is longer than an attribute value can be.
      expect(rendered).toBeGreaterThanOrEqual(PAYLOADS.length - (XML_REJECTED[stage] ?? 3));
    }, LIMITS.payloadMatrixTestMs);
  }
});
