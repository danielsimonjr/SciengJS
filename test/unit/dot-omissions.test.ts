import { expect, test } from "bun:test";
import { checkDot, dotToGraph, dotToSvg } from "../../src/graph/dot.ts";

const warning = (name: string, line: number) => `line ${line}: graph JSON omits DOT attribute "${name}"`;

test("DOT JSON reports each source assignment once, including repeated and inherited names", async () => {
  const result = await dotToGraph(`digraph Test {
    _graph=1; node [_default=2]
    a [_hidden=foo, color=red, _hidden=bar];
    a -> b ["_" + "edge" /* assigned */ = -3];
    subgraph cluster_c { graph [<_group>=4]; c }
  }`);
  expect(result.warnings).toEqual([
    warning("_graph", 2), warning("_default", 2), warning("_hidden", 3),
    warning("_hidden", 3), warning("_edge", 4), warning("_group", 5),
  ]);
  expect(result.graph.nodes[0]).toEqual({ id: "a", attributes: { color: "red" } });
  expect(result.graph.edges).toEqual([{ from: "a", to: "b" }]);
  expect(result.graph.groups[0]).not.toHaveProperty("attributes");
});

test("node names, comments, quoted text, HTML labels and Graphviz fields give no omission", async () => {
  const result = await dotToGraph(String.raw`digraph _id {
    # _ignore=1
    _a [label="quoted \"_key=v\" text", other=_value] // _ignore=2
    _b [label=<<B>_key=value</B>>, ordinary_name=3, "\_keep"=4] /* _ignore=3 */
    _a -> _b
  }`);
  expect(result.warnings).toEqual([]);
  expect(result.graph.nodes[1].attributes).toHaveProperty("\\_keep", "4");
});

test("a quoted name across a physical line is reported at its first line", async () => {
  const source = 'digraph Test { a ["\\\n_hidden" = foo] }';
  expect((await dotToGraph(source)).warnings).toEqual([warning("_hidden", 1)]);
});

test("the JSON warning does not change DOT checks or SVG", async () => {
  const source = "digraph Test { a [_hidden=foo]; }";
  expect(await checkDot(source)).toEqual([]);
  expect((await dotToSvg(source)).warnings).toEqual([]);
  expect((await dotToGraph(source)).warnings).toEqual([warning("_hidden", 1)]);
});

test("the stage bounds counts and long names without reporting values", async () => {
  const assignments = "_x=private ".repeat(104);
  const result = await dotToGraph(`digraph { a [_${"x".repeat(1024)}=private ${assignments}] }`);
  expect(result.warnings).toHaveLength(101);
  expect(result.warnings[0].length).toBeLessThanOrEqual(512);
  expect(result.warnings.at(-1)).toBe("5 more warnings are not shown");
  expect(result.warnings.join(" ")).not.toContain("private");
});

test("only a real equals token assigns a name, and concatenation preserves DOT escapes", async () => {
  const result = await dotToGraph(String.raw`graph { _id "="; a ["\_no" + "drop"=ok, "_yes" + "\q"=1] }`);
  expect(result.warnings).toEqual([warning("_yes\\q", 1)]);
});

test("external resource removals still use the source order and their own line numbers", async () => {
  const { warnings } = await dotToGraph('digraph { a [image="x.png",\n _key=0,\n stylesheet="y.css"] }');
  expect(warnings).toEqual([
    'line 1: image attribute "x.png" removed; the graph stage reads no image file',
    warning("_key", 2),
    'line 3: stylesheet attribute "y.css" removed; the graph stage links no external style sheet',
  ]);
});

test("a joined name keeps the continuation and the literal suffix", async () => {
  const source = 'digraph Test { a ["\\\n_hidden" + "suffix"=foo] }';
  expect((await dotToGraph(source)).warnings).toEqual([warning("_hiddensuffix", 1)]);
});
