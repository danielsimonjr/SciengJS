// The nesting limit of a DOT source (issue 285, design section "graph"). Graphviz WASM has a small stack. A deep nest
// of subgraphs, of the elements of an HTML label or of the fields of a record label fills it, and the module then
// fails with a WASM trap, or writes a wrong output, and its memory stays broken. A scan before Graphviz rejects a
// deeper source with E_LIMIT, with the position of the construct that passes the bound.
import { describe, expect, test } from "bun:test";
import { check, render } from "../../src/index.ts";
import { checkDot, dotToGraph, dotToSvg, modelDotToSvg } from "../../src/graph/dot.ts";
import { scanDotNesting } from "../../src/graph/dot-nesting.ts";
import { render as renderPdf } from "../../src/graph/backend-pdf.ts";
import { render as renderPng } from "../../src/graph/backend-png.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { rejectionOf, resolved } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

/** The bound of the subgraphs and of the elements of an HTML label, in levels. */
const BOUND = 100;
/** The bound of the fields of a record label, in levels. */
const RECORD_BOUND = 1000;
const LIMIT = `the DOT source nests deeper than ${BOUND} levels`;
const RECORD_LIMIT = `the DOT record label nests deeper than ${RECORD_BOUND} levels`;

/** DOT text with n nested subgraphs. The subgraph of level k opens on line k: its brace is at column 22 on line 1, else at column 10. */
function nested(n: number, inner = "a"): string {
  const lines = ["digraph G { subgraph {"];
  for (let k = 2; k <= n; k++) lines.push("subgraph {");
  lines.push(inner + " }".repeat(n) + " }");
  return lines.join("\n");
}

/** DOT text with n nested clusters on one line. */
function clusters(n: number): string {
  let text = "digraph G {";
  for (let k = 0; k < n; k++) text += ` subgraph cluster_${k} {`;
  return text + " a" + " }".repeat(n) + " }";
}

/** DOT text with a node label of n nested tables. The table of nest k opens on line k + 1. */
function tables(n: number, inner = "x"): string {
  return "digraph G { a [label=<\n" + "<table><tr><td>\n".repeat(n) + inner + "</td></tr></table>".repeat(n) + ">] }";
}

/** DOT text with a record label of n nested fields. */
function record(n: number): string {
  return `digraph G { a [shape=record, label="${"{".repeat(n)}x${"}".repeat(n)}"] }`;
}

function request(format: string, source: string): WorkerJob["request"] {
  return { type: "dot", format, source, options: {}, settings: testSettings() } as WorkerJob["request"];
}

describe("the nesting limit of the subgraphs of a DOT source (issue 285)", () => {
  test("json: the bound reads, and one level more rejects with E_LIMIT at the line and the column of its brace", async () => {
    expect((await resolved(dotToGraph(nested(BOUND)))).graph.groups).toHaveLength(BOUND);
    const err = await rejectionOf(dotToGraph(nested(BOUND + 1)));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(LIMIT);
    expect([err.line, err.column]).toEqual([BOUND + 1, 10]);
  });

  test("check: the bound passes, and one level more rejects with E_LIMIT at the line of its brace", async () => {
    expect(await resolved(checkDot(nested(BOUND)))).toEqual([]);
    const err = await rejectionOf(checkDot(nested(BOUND + 1)));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(LIMIT);
    expect([err.line, err.column]).toEqual([BOUND + 1, 10]);
  });

  test("svg: the bound draws, and one level more rejects with E_LIMIT at the line of its brace", async () => {
    expect((await resolved(dotToSvg(nested(BOUND)))).svg).toContain("<title>a</title>");
    const err = await rejectionOf(dotToSvg(nested(BOUND + 1)));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(LIMIT);
    expect([err.line, err.column]).toEqual([BOUND + 1, 10]);
  });

  test("the bound of nested clusters draws with each layout engine, and one level more rejects", async () => {
    for (const engine of ["dot", "neato", "fdp", "circo", "twopi"] as const) {
      expect((await resolved(dotToSvg(clusters(BOUND), undefined, engine))).svg).toContain("<title>a</title>");
      expect((await rejectionOf(dotToSvg(clusters(BOUND + 1), undefined, engine))).code).toBe("E_LIMIT");
    }
  });

  test("the png and pdf backends reject one level more with E_LIMIT before a drawing", async () => {
    for (const backend of [renderPng, renderPdf]) {
      const err = await rejectionOf(backend(request(backend === renderPng ? "png" : "pdf", nested(BOUND + 1))));
      expect([err.code, err.message, err.line]).toEqual(["E_LIMIT", LIMIT, BOUND + 1]);
    }
  });

  test("the column counts from the start of the line of the brace", async () => {
    const err = await rejectionOf(checkDot("digraph G {" + " {".repeat(BOUND + 1) + " }".repeat(BOUND + 2)));
    // "digraph G {" has 11 characters, and the brace of level k is at column 11 + 2 * k.
    expect([err.line, err.column]).toEqual([1, 11 + 2 * (BOUND + 1)]);
  });

  test("a closing brace before the graph does not lower the count", async () => {
    expect((await rejectionOf(checkDot("}".repeat(50) + nested(BOUND + 1)))).code).toBe("E_LIMIT");
  });

  test("many sibling subgraphs are a wide graph, not a deep one", async () => {
    const wide = "digraph G {" + Array.from({ length: 3000 }, (_, k) => ` subgraph { n${k} }`).join("") + " }";
    expect((await resolved(dotToGraph(wide))).graph.groups).toHaveLength(3000);
  });
});

describe("the text that the DOT lexer does not read as code adds no subgraph level", () => {
  const deep = "{".repeat(500);
  test("braces in a quoted string, an HTML string and each kind of comment add no level", async () => {
    const inner = [`a [label="${deep}"]`, `b [label=<${deep}>]`, `// ${deep}`, `/* ${deep} */`, `# ${deep}`, `c # ${deep}`, ""].join("\n");
    expect((await resolved(dotToSvg(nested(BOUND, inner)))).svg).toContain("<title>b</title>");
    expect((await resolved(dotToGraph(nested(BOUND, inner)))).graph.groups).toHaveLength(BOUND);
  });

  test("a line comment ends at the line feed, and a block comment ends at its end mark", async () => {
    for (const before of ["// c\n", "# c\n", "x # c\n", "/* { */ "]) {
      const err = await rejectionOf(checkDot(before + nested(BOUND + 1)));
      expect([err.code, err.line]).toEqual(["E_LIMIT", BOUND + 1 + (before.endsWith("\n") ? 1 : 0)]);
    }
  });

  test("a line feed in a string, an HTML string or a comment counts for the line of the error", async () => {
    const before = 'digraph P { p [label="1\n2", q=<3\n4>] /* 5\n6 */ }\n';
    const err = await rejectionOf(checkDot(before + nested(BOUND + 1)));
    expect(err.line).toBe(BOUND + 1 + 4);
  });

  test("a backslash in a quoted string escapes the next character, also a backslash", async () => {
    // "x\\" ends at its second quote character, so the braces after it count.
    expect((await rejectionOf(checkDot('a [label="x\\\\"] ' + nested(BOUND + 1)))).code).toBe("E_LIMIT");
    // "\"" holds an escaped quote, so the string goes on to the next quote and holds the braces.
    expect(await resolved(checkDot(`digraph G { a [label="\\"${" subgraph {".repeat(BOUND + 1)}"] }`))).toEqual([]);
  });

  test("an HTML string ends at the angle bracket that closes its first one", async () => {
    expect(await resolved(checkDot(`digraph G { a [label=<<b>x</b>${deep}<i>y</i>>] }`))).toEqual([]);
    expect((await rejectionOf(checkDot(`digraph G { a [label=<<b>x</b>>] }` + nested(BOUND + 1)))).code).toBe("E_LIMIT");
  });
});

describe("the elements of an HTML label add levels", () => {
  test("33 nested tables (99 levels) draw, and the element of level 101 rejects at its line and column", async () => {
    expect((await resolved(dotToSvg(tables(33)))).svg).toContain("<title>a</title>");
    const err = await rejectionOf(dotToSvg(tables(34)));
    expect([err.code, err.message]).toEqual(["E_LIMIT", LIMIT]);
    // Nest 34 opens on line 35: its <table> is level 100 and its <tr>, at column 8, is level 101.
    expect([err.line, err.column]).toEqual([35, 8]);
  });

  test("the elements of an HTML label count on top of the subgraphs around it", async () => {
    const label = "x [label=<" + "<b>".repeat(10) + "y" + "</b>".repeat(10) + ">]";
    expect(await resolved(checkDot(nested(BOUND - 10, label)))).toEqual([]);
    expect((await rejectionOf(checkDot(nested(BOUND - 9, label)))).code).toBe("E_LIMIT");
  });

  test("an end tag gives its level back, and a self-closing element adds no level", async () => {
    expect(await resolved(checkDot(`digraph G { a [label=<${"<b>x</b><br/><i>y</i>".repeat(2000)}>] }`))).toEqual([]);
  });

  test("an end tag before an open element does not lower the count", async () => {
    expect((await rejectionOf(checkDot(tables(34).replace("<\n", "<" + "</b>".repeat(50) + "\n")))).code).toBe("E_LIMIT");
  });

  test("an end tag in a comment, a CDATA section or a processing instruction closes no element", async () => {
    for (const hidden of ["<!-- </td></tr></table> -->", "<![CDATA[ </td></tr></table> ]]>", "<?pi </td></tr></table> ?>"]) {
      const label = "<table><tr><td>".repeat(33) + hidden.repeat(5) + "<table><tr><td>x" + "</td></tr></table>".repeat(34);
      const err = await rejectionOf(checkDot(`digraph G { a [label=<${label}>] }`));
      expect([err.code, err.message]).toEqual(["E_LIMIT", LIMIT]);
    }
  });
});

describe("the fields of a record label add levels of their own", () => {
  test(`${RECORD_BOUND} nested fields draw, and one more rejects with E_LIMIT at the position of its brace`, async () => {
    expect((await resolved(dotToSvg(record(RECORD_BOUND)))).svg).toContain("<title>a</title>");
    const err = await rejectionOf(dotToGraph(record(RECORD_BOUND + 1)));
    // The brace of level k is k characters after the quote that opens the label.
    expect([err.code, err.message, err.line, err.column]).toEqual(["E_LIMIT", RECORD_LIMIT, 1, record(RECORD_BOUND + 1).indexOf('"') + RECORD_BOUND + 2]);
  });

  test("a closing brace before an open brace does not lower the count", async () => {
    expect((await rejectionOf(checkDot(`digraph G { a [label="${"}".repeat(50)}${"{".repeat(RECORD_BOUND + 1)}"] }`))).message).toBe(RECORD_LIMIT);
  });

  test("an escaped brace is a character, and a closing brace gives a level back", async () => {
    expect(await resolved(checkDot(`digraph G { a [shape=record, label="${"\\{".repeat(3000)}"] }`))).toEqual([]);
    expect(await resolved(checkDot(`digraph G { a [shape=record, label="${"{x}|".repeat(3000)}y"] }`))).toEqual([]);
  });

  test("strings that + joins are one label, and other strings each start at level 0", async () => {
    const half = "{".repeat(600);
    expect((await rejectionOf(checkDot(`digraph G { a [shape=record, label="${half}" + /* c */ "${half}x"] }`))).message).toBe(RECORD_LIMIT);
    expect((await rejectionOf(checkDot(`digraph G { a [label="${half}"\n+\n"${half}"] }`))).message).toBe(RECORD_LIMIT);
    expect(await resolved(checkDot(`digraph G { a [label="${half}"]; b [label="${half}"]; "${half}" -> "${half}" }`))).toEqual([]);
  });
});

describe("the public render and check of a deep DOT source", () => {
  test("dot:json with 3000 nested subgraphs rejects with E_LIMIT, not E_INTERNAL", async () => {
    const source = "digraph G {" + "subgraph { ".repeat(3000) + "a" + " }".repeat(3000) + "}";
    const err = await rejectionOf(render({ type: "dot", format: "json", source }));
    expect([err.code, err.message, err.line]).toEqual(["E_LIMIT", LIMIT, 1]);
  }, 30000);

  test("dot:svg with 300 nested clusters rejects with E_LIMIT, not E_INTERNAL", async () => {
    const err = await rejectionOf(render({ type: "dot", format: "svg", source: clusters(300) }));
    expect([err.code, err.message]).toEqual(["E_LIMIT", LIMIT]);
  }, 30000);

  test("check gives one E_LIMIT diagnostic with the line of the brace", async () => {
    const result = await check({ type: "dot", source: nested(BOUND + 1) });
    expect(result.diagnostics).toEqual([{ code: "E_LIMIT", limit: "unregistered", severity: "error", message: LIMIT, line: BOUND + 1, column: 10 }]);
  }, 30000);
});

describe("the DOT text that a stage writes from its model", () => {
  const MODEL_BOUND = 128;
  const DRAWING_LIMIT = `the drawing nests deeper than ${MODEL_BOUND} levels`;
  test(`${MODEL_BOUND} nested clusters draw, and one more rejects with E_LIMIT that names the drawing and gives no position`, async () => {
    expect((await resolved(modelDotToSvg(clusters(MODEL_BOUND)))).svg).toContain("<title>a</title>");
    const err = await rejectionOf(modelDotToSvg(clusters(MODEL_BOUND + 1)));
    expect([err.code, err.message, err.line, err.column]).toEqual(["E_LIMIT", DRAWING_LIMIT, undefined, undefined]);
  });

  test("the elements of an HTML label and the record fields of the model text count too", async () => {
    const label = "x [label=<" + "<b>".repeat(30) + "y" + "</b>".repeat(30) + ">]";
    expect((await resolved(modelDotToSvg(nested(MODEL_BOUND - 30, label)))).svg).toContain("<title>x</title>");
    expect((await rejectionOf(modelDotToSvg(nested(MODEL_BOUND - 29, label)))).message).toBe(DRAWING_LIMIT);
    expect((await rejectionOf(modelDotToSvg(record(RECORD_BOUND + 1)))).message).toBe(DRAWING_LIMIT);
  });
});

describe("constructs that Graphviz reads as deep record fields or deep elements (review of issue 285)", () => {
  const h = "{".repeat(1000);
  const close = "}".repeat(3000);
  const open = `<!--<--><table title="/>"><!--<--><tr title="/>"><!--<--><td title="/>">`;
  const cases: [string, string, string][] = [
    ["record braces in an HTML string", `digraph { a [shape=record, label=<${"{".repeat(3000)}x${close}>] }`, RECORD_LIMIT],
    ["a + join through an HTML string", `digraph { a [shape=record, label="${h}" + <${h}> + "${h}x${close}"] }`, RECORD_LIMIT],
    ["a byte order mark next to +", `digraph { a [shape=record, label="${h}" \uFEFF+ "${h}" +\uFEFF "${h}x${close}"] }`, RECORD_LIMIT],
    ["a > in a quoted attribute value", `digraph { a [shape=plain, label=<${open.repeat(150)}x${"</td></tr></table>".repeat(150)}>] }`, LIMIT],
    ["a > in a single-quoted attribute value", `digraph { a [shape=plain, label=<${open.replaceAll('"', "'").repeat(150)}x${"</td></tr></table>".repeat(150)}>] }`, LIMIT],
  ];
  for (const [name, source, message] of cases) {
    test(`${name}: dot:json, dot:svg and check reject with E_LIMIT`, async () => {
      for (const format of ["json", "svg"] as const) {
        const err = await rejectionOf(render({ type: "dot", format, source }));
        expect([err.code, err.message]).toEqual(["E_LIMIT", message]);
      }
      const result = await check({ type: "dot", source });
      expect(result.diagnostics.map((d) => [d.code, d.message])).toEqual([["E_LIMIT", message]]);
    }, 60000);
  }

  test("the ./graph functions reject each construct, and the shared module draws afterward", async () => {
    for (const [, source] of cases) {
      expect((await rejectionOf(dotToSvg(source))).code).toBe("E_LIMIT");
      expect((await rejectionOf(dotToGraph(source))).code).toBe("E_LIMIT");
    }
    expect((await resolved(dotToSvg("digraph { p -> q }"))).svg).toContain("<title>q</title>");
  });

  // The DOT lexer counts each angle bracket, also in a quoted value. A `<` in a comment before a tag puts the count back,
  // and Graphviz then warns of an unclosed comment.
  test("small forms of the constructs pass, and an escaped brace in an HTML string adds no level", async () => {
    expect(await resolved(checkDot(`digraph { a [shape=record, label=<{a|{b|c}}>] }`))).toEqual([]);
    expect(await resolved(checkDot(`digraph { a [shape=record, label=<${"\\{".repeat(3000)}>] }`))).toEqual([]);
    expect(await resolved(checkDot(`digraph { a [shape=record, label=<${"{x}|".repeat(3000)}y>] }`))).toEqual([]);
    await resolved(checkDot(`digraph { a [label=<${'<!--<--><b title="/>">x</b>'.repeat(200)}>] }`));
    await resolved(checkDot(`digraph { a [label=<${"<!--<--><b title='/>'>x</b>".repeat(200)}>] }`));
    expect(await resolved(checkDot(`digraph { a [label=<${'<br align="left"/>'.repeat(200)}>] }`))).toEqual([]);
  });

  test("a quote with no end in a tag runs to the end of the HTML string, so the text after it holds no tag", () => {
    expect(() => scanDotNesting(`digraph { a [label=<<b x="${"<b>".repeat(150)}>>] }`)).not.toThrow();
    expect(() => scanDotNesting(`digraph { a [label=<<b x="1">${"<b>".repeat(150)}>>] }`)).toThrow(LIMIT);
  });

  test("the record level of an HTML string carries on through +, and a string after other text starts at 0", async () => {
    const half = "{".repeat(600);
    expect((await rejectionOf(checkDot(`digraph { a [shape=record, label=<${half}> + "${half}"] }`))).message).toBe(RECORD_LIMIT);
    expect((await rejectionOf(checkDot(`digraph { a [shape=record, label="${half}" + <${half}>] }`))).message).toBe(RECORD_LIMIT);
    expect(await resolved(checkDot(`digraph { a [label=<${half}>]; b [label=<${half}>] }`))).toEqual([]);
    expect(await resolved(checkDot(`digraph { a [label="${half}"]; b [label=<${half}>] }`))).toEqual([]);
  });
});

test("a brace immediately after a closing quote contributes to the depth", () => {
  expect(() => scanDotNesting('"graph"' + "{".repeat(BOUND + 2))).toThrow(LIMIT);
});
