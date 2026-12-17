/**
 * Every pdf that the browser stage prints from one SVG has one page. The test counts the page objects of the pdf
 * and reads the media box of the page. A cad drawing gives one A4 landscape page.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";
import type { RenderRequest } from "../../src/index.ts";
import { mermaidAssets } from "../support/assets-fixture.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`pdf page tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

/** The number of page objects of a pdf, and the media box of each page in points. */
function pagesOf(bytes: Uint8Array): { count: number; boxes: number[][] } {
  const text = Buffer.from(bytes).toString("latin1");
  const count = (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  const boxes = [...text.matchAll(/\/MediaBox\s*\[([^\]]*)\]/g)].map((m) => m[1]!.trim().split(/\s+/).map(Number));
  return { count, boxes };
}

const cube = (size: number[]): string => JSON.stringify({ version: 1, model: { type: "cube", size } });

const CASES: { name: string; request: RenderRequest }[] = [
  { name: "cad", request: { type: "cad", format: "pdf", source: cube([20, 10, 5]) } },
  { name: "dot", request: { type: "dot", format: "pdf", source: "digraph G { a -> b }" } },
  { name: "mermaid", request: { type: "mermaid", format: "pdf", source: "graph TD; A-->B" } },
  { name: "sysml", request: { type: "sysml", format: "pdf", source: "part def A { part b : B; } part def B;" } },
  { name: "geojson", request: { type: "geojson", format: "pdf", source: '{"type":"Polygon","coordinates":[[[0,0],[10,0],[10,5],[0,0]]]}', options: { graticule: true } } },
  { name: "wkt", request: { type: "wkt", format: "pdf", source: "POLYGON ((0 0, 10 0, 10 5, 0 0))", options: { graticule: true } } },
  { name: "gpx", request: { type: "gpx", format: "pdf", source: '<gpx xmlns="http://www.topografix.com/GPX/1/1"><wpt lat="5" lon="10"><name>A</name></wpt><rte><rtept lat="0" lon="0"/><rtept lat="5" lon="10"/></rte></gpx>', options: { graticule: true, label: "name" } } },
  { name: "dxf", request: { type: "dxf", format: "pdf", source: "0\nSECTION\n2\nENTITIES\n0\nCIRCLE\n10\n0\n20\n0\n40\n5\n0\nENDSEC\n0\nEOF\n" } },
  { name: "newick", request: { type: "newick", format: "pdf", source: "((A:1,B:2)95:1,C:4)root;" } },
  { name: "wavedrom", request: { type: "wavedrom", format: "pdf", source: JSON.stringify({ signal: [{ name: "clk", wave: "p.." }, { name: "d", wave: "x=x", data: ["a"] }] }) } },
  { name: "vcd", request: { type: "vcd", format: "pdf", source: "$var wire 1 ! clk $end $var wire 4 # d $end $enddefinitions $end #0 0! b0 # #5 1! b1010 # #10 0!" } },
  { name: "modelica", request: { type: "modelica", format: "pdf", source: "model M A a; B b; equation connect(a.p, b.n); end M;" } },
  { name: "scxml", request: { type: "scxml", format: "pdf", source: '<scxml xmlns="http://www.w3.org/2005/07/scxml"><state id="a"><transition event="go" target="b"/></state><state id="b"><state id="c"/></state></scxml>' } },
  { name: "cmmn", request: { type: "cmmn", format: "pdf", source: '<definitions xmlns="http://www.omg.org/spec/CMMN/20151109/MODEL"><case><casePlanModel name="Plan"><planItem id="a" definitionRef="t"/><planItem id="b" definitionRef="s"><entryCriterion sentryRef="y"/></planItem><task id="t" name="Work"/><stage id="s"><planItem definitionRef="t"/></stage><sentry id="y"><planItemOnPart sourceRef="a"><standardEvent>complete</standardEvent></planItemOnPart></sentry></casePlanModel></case></definitions>' } },
  {
    name: "bpmn",
    request: {
      type: "bpmn",
      format: "pdf",
      source: '<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process><task id="a" name="A"/><task id="b" name="B"/><sequenceFlow sourceRef="a" targetRef="b"/></process></definitions>',
    },
  },
  { name: "dmn table", request: { type: "dmn", format: "pdf", source: '<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/"><decision id="d" name="D"><decisionTable><output name="o"/><rule><outputEntry><text>1 + 1</text></outputEntry></rule></decisionTable></decision></definitions>' } },
  { name: "dmn diagram", request: { type: "dmn", format: "pdf", options: { view: "diagram" }, source: '<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/"><decision id="d" name="D"><decisionTable><output name="o"/><rule><outputEntry><text>1 + 1</text></outputEntry></rule></decisionTable></decision></definitions>' } },
  {
    name: "mathml",
    request: { type: "mathml", format: "pdf", source: '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mfrac><mi>a</mi><mn>2</mn></mfrac></math>' },
  },
  { name: "graphml", request: { type: "graphml", format: "pdf", source: '<graphml xmlns="http://graphml.graphdrawing.org/xmlns"><graph edgedefault="directed"><node id="a"/><node id="b"/><edge source="a" target="b"/></graph></graphml>', options: { layout: "neato" } } },
  { name: "gexf", request: { type: "gexf", format: "pdf", source: '<gexf xmlns="http://gexf.net/1.3"><graph><nodes><node id="a" label="A"/><node id="b" label="B"/></nodes><edges><edge source="a" target="b"/></edges></graph></gexf>' } },
  { name: "math", request: { type: "math", format: "pdf", source: String.raw`\frac{a+b}{c-d}` } },
  { name: "math with a tag", request: { type: "math", format: "pdf", source: String.raw`E = mc^2 \tag{1}` } },
  { name: "math with a starred tag", request: { type: "math", format: "pdf", source: String.raw`E = mc^2 \tag*{A}` } },
  { name: "math with two tags", request: { type: "math", format: "pdf", source: String.raw`\begin{align} a&=b \tag{2} \\ c&=d+e+f \tag{3} \end{align}` } },
  { name: "plot", request: { type: "plot", format: "pdf", source: JSON.stringify({ data: [{ type: "scatter", x: [0, 1, 2], y: [0, 1, 4] }], layout: {} }) } },
  { name: "touchstone", request: { type: "touchstone", format: "pdf", source: "# GHz S MA R 50\n1 0.5 10\n2 0.4 20\n3 0.2 40\n", options: { view: "vswr" } } },
  {
    name: "jcamp",
    request: {
      type: "jcamp",
      format: "pdf",
      source: "##TITLE=T\n##JCAMP-DX=4.24\n##DATA TYPE=INFRARED SPECTRUM\n##XUNITS=1/CM\n##YUNITS=A\n##FIRSTX=3\n##LASTX=1\n##XFACTOR=1\n##YFACTOR=1\n##NPOINTS=3\n##XYDATA=(X++(Y..Y))\n3 2 1 3\n##END=",
    },
  },
];

describe.skipIf(!haveBrowser)("pdf of one SVG", () => {
  const assets = mermaidAssets("sciengjs-pdf-assets-");
  beforeAll(() => assets.create());
  afterAll(() => assets.remove());
  for (const c of CASES) {
    test(`${c.name} to pdf gives one page`, async () => {
      const out = await render(c.request, { browser: browserPath, assetsUrl: assets.url });
      const pages = pagesOf(out.bytes);
      expect(pages.count).toBe(1);
      expect(pages.boxes.length).toBe(1);
    }, 120000);
  }

  test("a cad drawing is one A4 landscape page, 297 x 210 mm within 0.5 mm", async () => {
    const out = await render(CASES[0]!.request, { browser: browserPath });
    const [box] = pagesOf(out.bytes).boxes;
    const mm = (pt: number): number => (pt * 25.4) / 72;
    expect(Math.abs(mm(box![2]! - box![0]!) - 297)).toBeLessThan(0.5);
    expect(Math.abs(mm(box![3]! - box![1]!) - 210)).toBeLessThan(0.5);
  }, 120000);
});
