// The column of a render error (design: "Error positions"). Each test goes through the public render call, so the
// position also crosses the worker boundary. The column is one-based and counts UTF-16 code units of the source line.
import { describe, expect, test } from "bun:test";
import { RenderError } from "../../src/errors.ts";
import { prepare } from "../../src/mermaid/common.ts";
import { rejectionOf } from "../support/rejections.ts";
import { renderIsolated } from "../support/test-registry.ts";
import type { InputType } from "../../src/types.ts";

/** Renders a source to svg and returns the rejection. */
function failure(type: InputType, source: string): Promise<RenderError> {
  return rejectionOf(renderIsolated({ type, format: "svg", source }, { allowNetwork: "none" }));
}

/** The code and the position of a rejection, so that one assertion shows all of them. */
function where(err: RenderError): { code: string; line: number | undefined; column: number | undefined } {
  return { code: err.code, line: err.line, column: err.column };
}

const ASTRAL = "\u{1F600}";

describe("sysml: the column of the token where the parser stops", () => {
  test("a token after a tab counts the tab as one unit", async () => {
    // line 2 is: tab, "part x : ;" -> the semicolon is the 11th unit
    const err = await failure("sysml", "part def A {\n\tpart x : ;\n}");
    expect(where(err)).toEqual({ code: "E_INPUT", line: 2, column: 11 });
    expect(err.message).toContain("line 2:");
  });

  test("a character outside the Basic Multilingual Plane before the error counts as two units", async () => {
    const err = await failure("sysml", `part def A { attribute s = "${ASTRAL}"; part x : ; }`);
    expect(where(err)).toEqual({ code: "E_INPUT", line: 1, column: 43 });
  });

  test("a character inside the Basic Multilingual Plane before the error counts as one unit", async () => {
    const err = await failure("sysml", 'part def A { attribute s = "\u00e9"; part x : ; }');
    expect(where(err)).toEqual({ code: "E_INPUT", line: 1, column: 42 });
  });

  test("a carriage return before the line feed does not move the column", async () => {
    const err = await failure("sysml", "part def A {\r\n\tpart x : ;\r\n}");
    expect(where(err)).toEqual({ code: "E_INPUT", line: 2, column: 11 });
  });

  test("the column counts in the source after the byte order mark is removed", async () => {
    const err = await failure("sysml", "\uFEFFpart def A { part x : ; }");
    expect(where(err)).toEqual({ code: "E_INPUT", line: 1, column: 23 });
  });

  test("a block comment that ends on the line of the error moves the column by its width", async () => {
    const err = await failure("sysml", "part def A {\n/* c\nd */ part x : ; }");
    expect(where(err)).toEqual({ code: "E_INPUT", line: 3, column: 15 });
  });

  test("an unknown keyword and a statement in a wrong place give the column of the keyword", async () => {
    expect(where(await failure("sysml", "part def A;\n\t\taction x;"))).toEqual({ code: "E_INPUT", line: 2, column: 3 });
    expect(where(await failure("sysml", "part def A;\n  attribute y;"))).toEqual({ code: "E_INPUT", line: 2, column: 3 });
  });

  test("an unexpected symbol and a bad literal give the column of that token", async () => {
    expect(where(await failure("sysml", "part def A;\n;"))).toEqual({ code: "E_INPUT", line: 2, column: 1 });
    expect(where(await failure("sysml", "part def A { attribute n = ; }"))).toEqual({ code: "E_INPUT", line: 1, column: 28 });
  });

  test("an unknown character, an unclosed comment and an unclosed string give the column where each starts", async () => {
    expect(where(await failure("sysml", "part def A;\n\t$"))).toEqual({ code: "E_INPUT", line: 2, column: 2 });
    expect(where(await failure("sysml", "part def A;\n  /* open"))).toEqual({ code: "E_INPUT", line: 2, column: 3 });
    expect(where(await failure("sysml", 'part def A { attribute s = "abc\n}'))).toEqual({ code: "E_INPUT", line: 1, column: 28 });
  });

  test("an unclosed block gives the position of its open brace", async () => {
    const err = await failure("sysml", "part def A {\n\tattribute x;\n");
    expect(where(err)).toEqual({ code: "E_INPUT", line: 1, column: 12 });
  });

  test("a name that is defined twice gives the position of the second name", async () => {
    expect(where(await failure("sysml", "part def A;\n\tpart def A;"))).toEqual({ code: "E_INPUT", line: 2, column: 11 });
    expect(where(await failure("sysml", "part def A {\n\tattribute x;\n\t\tattribute x;\n}"))).toEqual({ code: "E_INPUT", line: 3, column: 13 });
  });

  test("a failure found after the whole source is read gives the position of its statement", async () => {
    expect(where(await failure("sysml", "part def A {\n\tpart x : Missing;\n}"))).toEqual({ code: "E_INPUT", line: 2, column: 2 });
    expect(where(await failure("sysml", "part def A :> B;\n\tpart def B :> A;"))).toEqual({ code: "E_INPUT", line: 1, column: 1 });
    expect(where(await failure("sysml", "part def A {\n\tport p : Nope;\n}"))).toEqual({ code: "E_INPUT", line: 2, column: 2 });
  });

  test("a token that is not the expected one gives its own column for by, to and connect", async () => {
    // line 2: tab, "satisfy R foo A;" -> foo is the 12th unit
    expect(where(await failure("sysml", "requirement def R;\n\tsatisfy R foo A;"))).toEqual({ code: "E_INPUT", line: 2, column: 12 });
    // line 2: tab, "connect a.p x b.q;" -> x is the 14th unit
    expect(where(await failure("sysml", "part def A {\n\tconnect a.p x b.q;\n}"))).toEqual({ code: "E_INPUT", line: 2, column: 14 });
    // line 3: tab, "interface l : I foo;" -> foo is the 18th unit
    expect(where(await failure("sysml", "interface def I;\npart def A {\n\tinterface l : I foo;\n}"))).toEqual({ code: "E_INPUT", line: 3, column: 18 });
  });

  test("an error at the end of the source and an empty source give a line and no column", async () => {
    const end = await failure("sysml", "part def A {\n\tpart x :");
    expect(end.line).toBe(2);
    expect(end.column).toBeUndefined();
    const empty = await failure("sysml", "// nothing\n");
    expect(where(empty)).toEqual({ code: "E_INPUT", line: 1, column: undefined });
  });

  test("a nesting that is too deep gives the position of the brace that passes the bound", async () => {
    const err = await failure("sysml", "package p {\n".repeat(257));
    expect(where(err)).toEqual({ code: "E_LIMIT", line: 257, column: 11 });
  });
});

describe("mermaid: the column of the first character of the construct", () => {
  test("a class line after a tab and spaces", async () => {
    expect(where(await failure("mermaid", "classDiagram\n\tclass A\n\t  ???"))).toEqual({ code: "E_INPUT", line: 3, column: 4 });
  });

  test("white space that is not ASCII counts one unit for each character that trim removes", async () => {
    const err = await failure("mermaid", "classDiagram\n\tclass A\n\u00a0\ufeff\u3000???");
    expect(where(err)).toEqual({ code: "E_INPUT", line: 3, column: 4 });
  });

  test("the unclosed body of a class gives the position of its class line", async () => {
    expect(where(await failure("mermaid", "classDiagram\n\tclass A {\n\t\tint x"))).toEqual({ code: "E_INPUT", line: 2, column: 2 });
  });

  test("a diagram with no class gives the position of its header", async () => {
    expect(where(await failure("mermaid", "\tclassDiagram\n"))).toEqual({ code: "E_INPUT", line: 1, column: 2 });
  });

  test("a state line after a tab", async () => {
    expect(where(await failure("mermaid", "stateDiagram-v2\n\t[*] --> A\n\t\t???"))).toEqual({ code: "E_INPUT", line: 3, column: 3 });
  });

  test("a state diagram with no state gives the position of its header", async () => {
    expect(where(await failure("mermaid", "  stateDiagram-v2"))).toEqual({ code: "E_INPUT", line: 1, column: 3 });
  });

  test("a sequence line that is not active, after two tabs", async () => {
    const err = await failure("mermaid", "sequenceDiagram\n\tparticipant A\n\t\tdeactivate A");
    expect(where(err)).toEqual({ code: "E_INPUT", line: 3, column: 3 });
  });

  test("an unclosed sequence block gives the position of its opener", async () => {
    const err = await failure("mermaid", "sequenceDiagram\n\t\tloop again\n\t\tA->>B: hi");
    expect(where(err)).toEqual({ code: "E_INPUT", line: 2, column: 3 });
  });

  test("a sequence diagram with no participant gives the position of its header", async () => {
    expect(where(await failure("mermaid", "  sequenceDiagram"))).toEqual({ code: "E_INPUT", line: 1, column: 3 });
  });

  test("a sequence that nests too deep gives the position of the opener that passes the bound", async () => {
    const err = await failure("mermaid", `sequenceDiagram\n${"\tloop x\n".repeat(257)}`);
    expect(where(err)).toEqual({ code: "E_LIMIT", line: 258, column: 2 });
  });

  test("a directive and a front matter block give the position of their first line", async () => {
    expect(where(await failure("mermaid", "classDiagram\n\t\t%%{init: {}}%%\nclass A"))).toEqual({ code: "E_INPUT", line: 2, column: 3 });
    expect(where(await failure("mermaid", "\t---\ntitle: x\n---\nclassDiagram\nclass A"))).toEqual({ code: "E_INPUT", line: 1, column: 2 });
    expect(where(await failure("mermaid", "  ---\ntitle: x\nclassDiagram"))).toEqual({ code: "E_INPUT", line: 1, column: 3 });
  });

  test("a header with more text on its line and an unknown header give the position of the header", async () => {
    expect(where(await failure("mermaid", "\tclassDiagram extra"))).toEqual({ code: "E_INPUT", line: 1, column: 2 });
    expect(where(await failure("mermaid", "\t\tnotADiagram"))).toEqual({ code: "E_INPUT", line: 1, column: 3 });
  });

  test("a diagram type that the native layouts do not draw gives its header position (E_UNSUPPORTED)", () => {
    let caught: unknown;
    try {
      prepare("\n\t flowchart TD\n", {});
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(RenderError);
    expect(where(caught as RenderError)).toEqual({ code: "E_UNSUPPORTED", line: 2, column: 3 });
  });
});

describe("tikz: the column of the command that names the package or the library", () => {
  test("a package that no bundle holds, at the start of a line", async () => {
    expect(where(await failure("tikz", "\\usepackage{pgfplots}\n\\begin{tikzpicture}\\end{tikzpicture}"))).toEqual({
      code: "E_UNSUPPORTED",
      line: 1,
      column: 1,
    });
  });

  test("a command after a tab", async () => {
    expect(where(await failure("tikz", "\n\t\\usepackage{pgfplots}"))).toEqual({ code: "E_UNSUPPORTED", line: 2, column: 2 });
  });

  test("a command after a character outside the Basic Multilingual Plane counts two units for it", async () => {
    const err = await failure("tikz", `\\newcommand{\\x}{${ASTRAL}} \\usepackage{pgfplots}\n`);
    expect(where(err)).toEqual({ code: "E_UNSUPPORTED", line: 1, column: 21 });
  });

  test("a comment before the command does not move the column", async () => {
    expect(where(await failure("tikz", "% a comment, with \\usepackage{x}\n  \\usepackage{pgfplots}"))).toEqual({ code: "E_UNSUPPORTED", line: 2, column: 3 });
  });

  test("a package that is in no bundle and has no replacement", async () => {
    expect(where(await failure("tikz", "\n\t\\usepackage{nosuchpackagexyz}"))).toEqual({ code: "E_UNSUPPORTED", line: 2, column: 2 });
  });

  test("a library that the engine rejects by rule", async () => {
    expect(where(await failure("tikz", "\n    \\usetikzlibrary{graphdrawing}"))).toEqual({ code: "E_UNSUPPORTED", line: 2, column: 5 });
  });

  test("a library that no bundle holds, and a font encoding other than OT1", async () => {
    expect(where(await failure("tikz", "\n  \\usetikzlibrary{nosuchlibrary}"))).toEqual({ code: "E_UNSUPPORTED", line: 2, column: 3 });
    expect(where(await failure("tikz", "\\usepackage[T2A]{fontenc}"))).toEqual({ code: "E_UNSUPPORTED", line: 1, column: 1 });
  });
});

describe("dot: the line from Graphviz and no column", () => {
  test("a syntax error gives the line of the message and no column", async () => {
    const err = await failure("dot", "digraph {\n\t\u00e9 -> b [ x= ;\n}");
    expect(where(err)).toEqual({ code: "E_INPUT", line: 2, column: undefined });
  });
});
