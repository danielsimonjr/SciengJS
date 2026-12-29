// Invariant I3 of the design: no source can overflow the call stack or turn a deep nest into quadratic work. Each
// stage that walks a nested source with recursion checks the depth in one linear pass and rejects a deeper source with
// E_LIMIT that names the bound. A stack overflow from a third-party parser maps to E_LIMIT at the worker boundary.
import { describe, expect, test } from "bun:test";
import { MAX_NESTING, stackOverflowError } from "../../src/nesting.ts";
import { render } from "../../src/index.ts";
import { htmlToMarkdown, prescanHtmlDepth } from "../../src/html/convert.ts";
import { parseSysml } from "../../src/sysml/parse.ts";
import { parseSequenceDiagram } from "../../src/mermaid/sequence.ts";
import { checkTexNesting } from "../../src/math/tex.ts";
import { scanWork } from "../../src/scan-work.ts";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { runInWorker } from "../../src/worker/run.ts";
import { prepare } from "../../src/mermaid/common.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";

const DEEP = 50000;
const limitMessage = (what: string): string => `the ${what} nests deeper than ${MAX_NESTING} levels`;

// A case with `drawing` draws one cluster for each level. At the reader bound, its drawing passes the drawing bound
// of 128 levels, so the render rejects with that E_LIMIT, not with the E_LIMIT of the reader.
const cases: { name: string; what: string; source: (n: number) => { type: string; format: string; source: string }; perLevel?: number; drawing?: true }[] = [
  { name: "SysML packages", what: "SysML source", source: (n) => ({ type: "sysml", format: "svg", source: "package a { ".repeat(n) + "part def X; " + "}".repeat(n) }) },
  {
    name: "GraphML nested graphs",
    what: "XML source",
    perLevel: 2,
    source: (n) => ({
      type: "graphml",
      format: "svg",
      source: `<graphml xmlns="http://graphml.graphdrawing.org/xmlns"><graph edgedefault="directed">${'<node id="a"><graph>'.repeat(n - 1)}${"</graph></node>".repeat(n - 1)}</graph></graphml>`,
    }),
  },
  {
    name: "GEXF nested nodes",
    what: "XML source",
    perLevel: 2,
    source: (n) => ({
      type: "gexf",
      format: "svg",
      source: `<gexf xmlns="http://gexf.net/1.3"><graph><nodes>${'<node id="a"><nodes>'.repeat(n - 2)}${"</nodes></node>".repeat(n - 2)}</nodes></graph></gexf>`,
    }),
  },
  {
    name: "BPMN sub-processes",
    what: "XML source",
    drawing: true,
    source: (n) => ({
      type: "bpmn",
      format: "svg",
      source: `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process>${"<subProcess>".repeat(n - 2)}${"</subProcess>".repeat(n - 2)}</process></definitions>`,
    }),
  },
  {
    name: "MathML rows",
    what: "XML source",
    source: (n) => ({ type: "mathml", format: "svg", source: `<math xmlns="http://www.w3.org/1998/Math/MathML">${"<mrow>".repeat(n - 2)}<mi>x</mi>${"</mrow>".repeat(n - 2)}</math>` }),
  },
  {
    name: "SCXML states",
    what: "XML source",
    drawing: true,
    source: (n) => ({ type: "scxml", format: "svg", source: `<scxml xmlns="http://www.w3.org/2005/07/scxml">${"<state>".repeat(n - 1)}${"</state>".repeat(n - 1)}</scxml>` }),
  },
  {
    name: "CMMN stages",
    what: "XML source",
    source: (n) => ({ type: "cmmn", format: "svg", source: `<definitions xmlns="http://www.omg.org/spec/CMMN/20151109/MODEL"><case><casePlanModel>${"<stage>".repeat(n - 3)}${"</stage>".repeat(n - 3)}</casePlanModel></case></definitions>` }),
  },
  { name: "Modelica brackets", what: "Modelica brackets", source: (n) => ({ type: "modelica", format: "svg", source: "model a Real x = " + "(".repeat(n) + "1" + ")".repeat(n) + "; end a;" }) },
  { name: "Mermaid sequence blocks", what: "sequence diagram", source: (n) => ({ type: "mermaid", format: "svg", source: "sequenceDiagram\n" + "alt x\n".repeat(n) + "A->>B: m\n" + "end\n".repeat(n) }) },
  { name: "html divs", what: "page", source: (n) => ({ type: "html", format: "md", source: "<div>".repeat(n) + "x" }) },
  { name: "html lists", what: "page", source: (n) => ({ type: "html", format: "md", source: "<ul><li>".repeat(n) + "x" }), perLevel: 2 },
  { name: "html tables", what: "page", source: (n) => ({ type: "html", format: "md", source: "<table><tr><td>".repeat(n) + "x" }), perLevel: 4 },
  { name: "html emphasis", what: "page", source: (n) => ({ type: "html", format: "md", source: "<em>".repeat(n) + "x" }) },
  { name: "math groups", what: "math source", source: (n) => ({ type: "math", format: "svg", source: "{".repeat(n) + "x" + "}".repeat(n) }) },
  { name: "math fractions", what: "math source", source: (n) => ({ type: "math", format: "svg", source: "\\frac{1}{".repeat(n) + "x" + "}".repeat(n) }) },
  { name: "math delimiters", what: "math source", source: (n) => ({ type: "math", format: "svg", source: "\\left(".repeat(n) + "x" + "\\right)".repeat(n) }) },
  { name: "math environments", what: "math source", source: (n) => ({ type: "math", format: "svg", source: "\\begin{matrix}".repeat(n) + "x" + "\\end{matrix}".repeat(n) }) },
];

// Each render lifts maxMathChars, so that the nesting check, and not the length check, rejects a deep math source.
describe("a nest deeper than the bound rejects with E_LIMIT through the public render", () => {
  for (const c of cases) {
    test(`${c.name}: ${DEEP} levels reject with E_LIMIT that names the bound`, async () => {
      const err = await rejectionOf(render(c.source(DEEP) as never, { timeoutMs: 60000, maxMathChars: Number.MAX_SAFE_INTEGER }));
      expect(err.code).toBe("E_LIMIT");
      expect(err.message).toContain(limitMessage(c.what));
    }, 70000);
    const per = c.perLevel ?? 1;
    test(`${c.name}: ${MAX_NESTING + 1} levels reject, and ${MAX_NESTING} levels do not reject with E_LIMIT`, async () => {
      expect((await rejectionOf(render(c.source(Math.floor(MAX_NESTING / per) + 1) as never, { timeoutMs: 60000, maxMathChars: Number.MAX_SAFE_INTEGER }))).message).toContain(limitMessage(c.what));
      const at = await render(c.source(Math.floor(MAX_NESTING / per)) as never, { timeoutMs: 60000, maxMathChars: Number.MAX_SAFE_INTEGER }).then(
        () => "OK",
        (e: { code?: string; message?: string }) => (e.code === "E_LIMIT" ? `E_LIMIT: ${e.message}` : e.code),
      );
      if (c.drawing === true) {
        expect(at).toBe("E_LIMIT: the drawing nests deeper than 128 levels");
      } else {
        expect(at).not.toStartWith("E_LIMIT");
        expect(at).not.toBe("E_INTERNAL");
      }
    }, 130000);
  }
});

describe("the depth checks read the source once", () => {
  test("the bound is 256 levels", () => {
    expect(MAX_NESTING).toBe(256);
  });

  test("the math check counts each character once: the work is linear in the size", () => {
    for (const n of [1000, 2000, 4000]) {
      const source = "\\alpha{x}\\{".repeat(n);
      scanWork.characters = 0;
      checkTexNesting(source);
      expect(scanWork.characters).toBe(source.length);
    }
    expect(rejection(() => checkTexNesting("\\left(".repeat(MAX_NESTING + 1))).code).toBe("E_LIMIT");
    expect(() => checkTexNesting("\\left(".repeat(MAX_NESTING) + "x" + "\\right)".repeat(MAX_NESTING))).not.toThrow();
    expect(() => checkTexNesting("\\left(x\\right)".repeat(MAX_NESTING + 10))).not.toThrow();
    // An escaped brace is a character, not a group.
    expect(() => checkTexNesting("\\{".repeat(MAX_NESTING + 10))).not.toThrow();
  });

  test("the parser functions reject a deep nest with E_LIMIT, also when called without the worker", () => {
    expect(rejection(() => parseSysml("package a { ".repeat(DEEP) + "}".repeat(DEEP), false)).code).toBe("E_LIMIT");
    expect(rejection(() => parseSequenceDiagram(prepare("sequenceDiagram\n" + "loop x\n".repeat(DEEP) + "end\n".repeat(DEEP), {}))).code).toBe("E_LIMIT");
    expect(rejection(() => htmlToMarkdown("<div>".repeat(DEEP))).code).toBe("E_LIMIT");
  });

  test("html at the bound converts, and a wide page (many siblings) is not a deep page", () => {
    expect(htmlToMarkdown("<div>".repeat(MAX_NESTING - 2) + "x")).toContain("x");
    expect(htmlToMarkdown("<p>x</p>".repeat(20000)).split("x").length).toBe(20001);
  });
});

describe("the worker boundary", () => {
  test("a full call stack maps to E_LIMIT, and other errors do not", () => {
    let overflow: unknown;
    const recurse = (n: number): number => recurse(n + 1) + 1;
    try {
      recurse(0);
    } catch (err) {
      overflow = err;
    }
    expect(stackOverflowError(overflow)?.code).toBe("E_LIMIT");
    expect(stackOverflowError(new RangeError("Invalid array length"))).toBeUndefined();
    expect(stackOverflowError(new Error("Maximum call stack size exceeded"))).toBeUndefined();
  });
});


describe("the html scan before the parser", () => {
  test("it reads each character a bounded number of times: the work is linear in the size", () => {
    const per: number[] = [];
    for (const n of [2000, 4000, 8000]) {
      const html = "<div>x</div><p>y".repeat(n);
      scanWork.characters = 0;
      prescanHtmlDepth(html);
      per.push(scanWork.characters / html.length);
    }
    expect(per[0]).toBeLessThanOrEqual(1);
    expect(per[2]).toBe(per[0]);
  });

  test("it rejects a deep page before the parser runs, and counts only elements that add a level", () => {
    expect(rejection(() => prescanHtmlDepth("<div>".repeat(MAX_NESTING + 1))).message).toBe(limitMessage("page"));
    expect(() => prescanHtmlDepth("<div>".repeat(MAX_NESTING))).not.toThrow();
    expect(() => prescanHtmlDepth("<p>a<li>b<br><img src=x><td>".repeat(10000))).not.toThrow();
    expect(() => prescanHtmlDepth("<div></div>".repeat(10000))).not.toThrow();
    expect(() => prescanHtmlDepth("<span/>".repeat(1000))).not.toThrow();
  });

  test("text in a script, a style or a comment is not markup, also with an end tag in upper case", () => {
    expect(() => prescanHtmlDepth(`<script>${"<div>".repeat(1000)}</script>`)).not.toThrow();
    expect(() => prescanHtmlDepth(`<!--${"<div>".repeat(1000)}-->`)).not.toThrow();
    expect(rejection(() => prescanHtmlDepth(`<script></SCRIPT>${"<div>".repeat(MAX_NESTING + 1)}`)).code).toBe("E_LIMIT");
    expect(rejection(() => prescanHtmlDepth(`<STYLE></style>${"<DIV>".repeat(MAX_NESTING + 1)}`)).code).toBe("E_LIMIT");
  });

  test("an end tag closes only an open element of its name", () => {
    expect(rejection(() => prescanHtmlDepth("</div>".repeat(500) + "<div>".repeat(MAX_NESTING + 1))).code).toBe("E_LIMIT");
    expect(() => prescanHtmlDepth("<div><span></span></div>".repeat(5000))).not.toThrow();
  });
});

describe("the worker boundary maps a full call stack", () => {
  test("a backend that overflows the call stack rejects with E_LIMIT through the worker", async () => {
    const moduleUrl = pathToFileURL(join(import.meta.dir, "..", "node", "backends", "overflow.mjs")).href;
    const job = { moduleUrl, backend: "test/overflow", request: { type: "dot", format: "svg", source: "", options: {}, settings: {} } };
    const err = await rejectionOf(runInWorker(job as never, { timeoutMs: 30000, maxMemoryMb: 256 }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the source nests too deep for the call stack");
  }, 40000);
});

test("the descendants of a scieng block are read in document order", () => {
  const html = '<div data-scieng-source="s"><div><div><span class="latex-block"></span></div><pre class="mermaid"></pre></div></div>';
  expect(htmlToMarkdown(html)).toContain("```latex");
});

test("a page of 257 levels that the scan before the parser passes is rejected by the check of the tree", () => {
  const page = "<ul><li>".repeat(MAX_NESTING / 2) + "<span>x";
  expect(() => prescanHtmlDepth(page)).not.toThrow();
  expect(rejection(() => htmlToMarkdown(page)).message).toBe(limitMessage("page"));
  expect(htmlToMarkdown("<ul><li>".repeat(MAX_NESTING / 2) + "x")).toContain("x");
});

test("sibling SysML blocks are not a nest", () => {
  const source = Array.from({ length: MAX_NESTING + 10 }, (_, i) => `package p${i} { part def A${i}; }`).join("\n");
  expect(() => parseSysml(source, false)).not.toThrow();
});

test("a closing tag with no matching opener does not lower the scan depth", () => {
  const page = "<div>".repeat(MAX_NESTING) + "</span><div>";
  expect(rejection(() => prescanHtmlDepth(page)).code).toBe("E_LIMIT");
});
