import { afterAll, describe, expect, test } from "bun:test";
import { render } from "../../src/index.ts";
import { RenderError } from "../../src/errors.ts";
import { svgToPng } from "../../src/raster/index.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { invariantFaults } from "../support/svg-invariant.ts";

// The output safety invariant: every stage that writes SVG from untrusted text gives well-formed XML 1.0 with only
// allow-listed elements and attributes, no script, no event handler, no remote or file reference, no script URL and
// no character that XML forbids, whatever text the source holds.

const scratch = makeScratch("scieng-svg-safety-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));

const dec = new TextDecoder();

/** The payloads of the matrix. Each one tries one way out of a text node, an attribute value, a URL or a style. */
const PAYLOADS: readonly string[] = [
  'x"><script>window.__pwn=1</script><text a="',
  "x'><script>alert(1)</script>",
  '"onmouseover="alert(1)" x="',
  "</text><script>alert(1)</script><text>",
  "&#x3c;script&#x3e;alert(1)&#x3c;/script&#x3e;",
  "&lt;script&gt;alert(1)&lt;/script&gt;",
  "]]><script>alert(1)</script><![CDATA[",
  "<![CDATA[x]]>",
  "a\u0000b\u0001c\u0008d\u000bE\u000cf\u000eg\u001fh",
  "x\ufffey\uffffz",
  "x\ud800y\udc00z",
  "javascript:alert(1)",
  " JaVaScRiPt:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "url(http://127.0.0.1:9/x.png)",
  "red;background:url(http://127.0.0.1:9/x.png)",
  "@import 'http://127.0.0.1:9/x.css';",
  "expression(alert(1))",
  '<image href="http://127.0.0.1:9/x.png"/>',
  '<image xlink:href="file:///etc/passwd"/>',
  '<use href="http://127.0.0.1:9/x.svg#a"/>',
  "<foreignObject><iframe src='http://127.0.0.1:9/'></iframe><form action='http://127.0.0.1:9/'></form></foreignObject>",
  "x".repeat(20000) + '"<script>',
];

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
    source: `part def Vehicle { attribute note = ${JSON.stringify(line(p)).replace(/\\u[0-9a-f]{4}/g, "?")}; }`,
  }),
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
};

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
    const png = await render({ type: "dot", format: "png", source });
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
      expect(faults).toEqual([]);
      expect(rendered).toBeGreaterThanOrEqual(PAYLOADS.length - 3);
    }, 240000);
  }
});
