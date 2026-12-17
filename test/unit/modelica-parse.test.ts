import { describe, expect, test } from "bun:test";
import { rejection } from "../support/rejections.ts";
import { MAX_NESTING } from "../../src/nesting.ts";
import { MAX_MODELICA_PATH, MAX_MODELICA_TEXT, parseModelica, type ModelicaClass, type ModelicaModel } from "../../src/modelica/parse.ts";

/** Parses a source that must be accepted. A rejection fails the test with its message. */
function accepted(source: string): ModelicaModel {
  let model: ModelicaModel | undefined;
  let message = "";
  try {
    model = parseModelica(source);
  } catch (err) {
    message = (err as Error).message;
  }
  expect(message).toBe("");
  return model!;
}

/** The first class of an accepted source. */
const first = (source: string): ModelicaClass => accepted(source).classes[0]!;

/** Asserts a rejection with its code, its line, its column and a part of its message. */
function rejects(source: string, code: string, line: number, column: number, part: string): void {
  const err = rejection(() => parseModelica(source));
  expect([err.code, err.line, err.column, err.message]).toEqual([code, line, column, expect.stringContaining(part)]);
}

describe("modelica parser: the source and the classes", () => {
  test("a source with no class rejects", () => {
    rejects("", "E_INPUT", 1, 1, "the source holds no class");
    rejects("// a comment\n", "E_INPUT", 1, 1, "the source holds no class");
    rejects("within A.B;", "E_INPUT", 1, 11, "the source holds no class");
  });

  test("the within clause is read with and without a name", () => {
    expect(accepted("within A.B;\nmodel M end M;").within).toBe("A.B");
    expect(accepted("within ;\nmodel M end M;").within).toBe("");
    expect(accepted("model M end M;").within).toBeUndefined();
    rejects("within A model M end M;", "E_INPUT", 1, 10, 'expected ";"');
  });

  test("each kind is read, with its prefixes as text", () => {
    const source = "class A end A; model B end B; block C end C; connector D end D; package E end E; record F end F; function G end G; type H end H;";
    expect(accepted(source).classes.map((c) => [c.kind, c.name, c.prefixes])).toEqual([
      ["class", "A", []],
      ["model", "B", []],
      ["block", "C", []],
      ["connector", "D", []],
      ["package", "E", []],
      ["record", "F", []],
      ["function", "G", []],
      ["type", "H", []],
    ]);
    const prefixed = "encapsulated partial model A end A; expandable connector B end B; pure function C end C; impure function D end D; final partial block E end E;";
    expect(accepted(prefixed).classes.map((c) => [c.kind, c.prefixes])).toEqual([
      ["model", ["encapsulated", "partial"]],
      ["connector", ["expandable"]],
      ["function", ["pure"]],
      ["function", ["impure"]],
      ["block", ["partial"]],
    ]);
  });

  test("a prefix before a wrong kind rejects at the kind", () => {
    rejects("expandable model A end A;", "E_INPUT", 1, 12, 'expected the keyword "connector"');
    rejects("pure model A end A;", "E_INPUT", 1, 6, 'expected the keyword "function"');
    rejects("impure record A end A;", "E_INPUT", 1, 8, 'expected the keyword "function"');
    rejects("partial A end A;", "E_INPUT", 1, 9, "expected the kind of a class");
    rejects("x", "E_INPUT", 1, 1, "expected the kind of a class");
  });

  test("a class has its line, its column, its description and its full name", () => {
    const model = accepted('package P "a " + "pack"\n  model M "inner" end M;\nend P;');
    const p = model.classes[0]!;
    expect([p.name, p.qualified, p.line, p.column, p.description]).toEqual(["P", "P", 1, 1, "a pack"]);
    const m = p.classes[0]!;
    expect([m.name, m.qualified, m.line, m.column, m.description]).toEqual(["M", "P.M", 2, 3, "inner"]);
    expect(first("model M end M;").description).toBeUndefined();
  });

  test("a quoted identifier is a name, and the end must repeat it", () => {
    expect(first("model 'a b' end 'a b';").name).toBe("'a b'");
    rejects("model 'a' end a;", "E_INPUT", 1, 15, "the end names a, and the class is 'a'");
  });

  test("the end must name its class, and a class must be closed", () => {
    rejects("model M\nend N;", "E_INPUT", 2, 5, "the end names N, and the class is M");
    rejects("model M\n  Real x;\n", "E_INPUT", 2, 9, "the class M is not closed by end");
    rejects("model M end;", "E_INPUT", 1, 12, "expected the name of the class after end");
    rejects("model M end M", "E_INPUT", 1, 13, 'expected ";"');
    rejects("model M end M model N end N;", "E_INPUT", 1, 15, 'expected ";"');
  });

  test("a keyword in the place of a class name rejects", () => {
    rejects("model end end;", "E_INPUT", 1, 7, "the keyword end cannot be the name of a class");
    rejects("model 1 end;", "E_INPUT", 1, 7, "expected the name of a class");
  });

  test("a short class keeps the text after the equals sign", () => {
    const model = accepted('type Voltage = Real(unit = "V", min=0) "a voltage";\nconnector In=input Real;\ntype E = enumeration(a, b);');
    expect(model.classes.map((c) => [c.kind, c.name, c.definition])).toEqual([
      ["type", "Voltage", 'Real(unit = "V", min=0) "a voltage"'],
      ["connector", "In", "input Real"],
      ["type", "E", "enumeration(a, b)"],
    ]);
    expect(first("model M end M;").definition).toBeUndefined();
    rejects("type T = ;", "E_INPUT", 1, 10, "expected the definition of the class T");
    rejects("type T = Real", "E_INPUT", 1, 8, "the statement is not closed by ;");
  });

  test("the operator prefix and class extends are outside the subset", () => {
    rejects("operator record C end C;", "E_UNSUPPORTED", 1, 1, "the engine reads no operator class");
    rejects("package P\n operator function f end f;\nend P;", "E_UNSUPPORTED", 2, 2, "the engine reads no operator class");
    rejects("model extends M end M;", "E_UNSUPPORTED", 1, 7, "the engine reads no class extends");
  });

  test("a class in a class is read, with the element prefixes dropped", () => {
    const p = first("package P\n replaceable model A end A;\n redeclare final inner outer model B end B;\n protected record C end C;\nend P;");
    expect(p.classes.map((c) => [c.kind, c.qualified])).toEqual([
      ["model", "P.A"],
      ["model", "P.B"],
      ["record", "P.C"],
    ]);
  });

  test("a class in a class can have each class prefix", () => {
    const p = first("package P partial model A end A; encapsulated package B end B; expandable connector C end C; pure function f end f; impure function g end g; end P;");
    expect(p.classes.map((c) => [c.name, c.prefixes])).toEqual([
      ["A", ["partial"]],
      ["B", ["encapsulated"]],
      ["C", ["expandable"]],
      ["f", ["pure"]],
      ["g", ["impure"]],
    ]);
  });

  test("a class in a class that is not closed names the class and not its full name", () => {
    const err = rejection(() => parseModelica("package P\n model M\n"));
    expect([err.code, err.line, err.column, err.message]).toEqual(["E_INPUT", 2, 8, "line 2: the class M is not closed by end"]);
  });

  test("a constrainedby clause after a class or a component is skipped", () => {
    const p = first("package P\n replaceable model A end A constrainedby B(x = 1) \"d\";\n replaceable Real x constrainedby Y;\n replaceable model C = D constrainedby E;\n replaceable Real y = 1 constrainedby Z;\nend P;");
    expect(p.components[1]!.modification).toBe("= 1");
    expect(p.classes.map((c) => c.name)).toEqual(["A", "C"]);
    expect(p.classes[1]!.definition).toBe("D constrainedby E");
    expect(p.components.map((c) => c.name)).toEqual(["x", "y"]);
    rejects("package P replaceable model A end A constrainedby B end P;", "E_INPUT", 1, 58, "the class P is not closed by end");
    rejects("package P replaceable model A end A constrainedby B", "E_INPUT", 1, 37, "the statement is not closed by ;");
  });

  test("the class limit of the nesting is MAX_NESTING", () => {
    const nested = (n: number): string => {
      let text = "";
      for (let i = 0; i < n; i += 1) text += "package a\n";
      for (let i = 0; i < n; i += 1) text += "end a;\n";
      return text;
    };
    expect(accepted(nested(MAX_NESTING)).classes).toHaveLength(1);
    const err = rejection(() => parseModelica(nested(MAX_NESTING + 1)));
    expect([err.code, err.line, err.column]).toEqual(["E_LIMIT", MAX_NESTING + 1, 1]);
    expect(err.message).toBe(`the Modelica classes nests deeper than ${MAX_NESTING} levels`);
  });

  test("a full name longer than the limit rejects at the class", () => {
    const part = "a".repeat(255);
    const deep = (n: number, tail: string): string => {
      let text = "";
      for (let i = 0; i < n; i += 1) text += `package ${part} `;
      text += tail;
      for (let i = 0; i < n; i += 1) text += ` end ${part};`;
      return text;
    };
    expect(MAX_MODELICA_PATH).toBe(1024);
    expect(accepted(deep(3, `model ${"b".repeat(256)} end ${"b".repeat(256)};`)).classes).toHaveLength(1);
    const long = rejection(() => parseModelica(deep(4, "model m end m;")));
    expect([long.code, long.line, long.column, long.message]).toEqual(["E_LIMIT", 1, 4 * 264 + 7, "a name is longer than 1024 characters"]);
  });

  test("a name declared two times in one class rejects at the second", () => {
    rejects("model M\n Real x;\n Real x;\nend M;", "E_INPUT", 3, 7, "the class M declares x two times");
    rejects("model M\n Real x, x;\nend M;", "E_INPUT", 2, 10, "the class M declares x two times");
    rejects("package P\n model A end A;\n model A end A;\nend P;", "E_INPUT", 3, 8, "the class P declares A two times");
    rejects("package P\n model A end A;\n Real A;\nend P;", "E_INPUT", 3, 7, "the class P declares A two times");
    rejects("model A end A;\nmodel A end A;", "E_INPUT", 2, 7, "the source declares A two times");
    expect(accepted("package P model A Real x; end A; model B Real x; end B; end P;").classes).toHaveLength(1);
  });
});

describe("modelica parser: the elements", () => {
  test("a component has its type, its prefixes, its position and its visibility", () => {
    const m = first("model M\n  parameter Real k;\n  flow discrete input .A.B.C x;\nprotected\n  constant output stream Real y;\npublic\n  D z;\nend M;");
    expect(m.components.map((c) => [c.name, c.type, c.prefixes, c.protected, c.line, c.column])).toEqual([
      ["k", "Real", ["parameter"], false, 2, 18],
      ["x", ".A.B.C", ["flow", "discrete", "input"], false, 3, 30],
      ["y", "Real", ["constant", "output", "stream"], true, 5, 31],
      ["z", "D", [], false, 7, 5],
    ]);
  });

  test("subscripts of the type and of the component are text, and an array is one component", () => {
    const m = first("model M\n Real[3, n] a;\n Resistor r[10](each R = 1), s[:];\nend M;");
    expect(m.components.map((c) => [c.name, c.type, c.subscripts, c.modification])).toEqual([
      ["a", "Real[3, n]", undefined, undefined],
      ["r", "Resistor", "[10]", "(each R = 1)"],
      ["s", "Resistor", "[:]", undefined],
    ]);
  });

  test("a modification is one text: the brackets, then the expression", () => {
    const m = first('model M\n Real a = 1 + 2, b(start = 0, fixed=true) = f(x, y), c := {1, 2; 3, 4}, d(unit="V");\nend M;');
    expect(m.components.map((c) => [c.name, c.modification])).toEqual([
      ["a", "= 1 + 2"],
      ["b", "(start = 0, fixed=true) = f(x, y)"],
      ["c", ":= {1, 2; 3, 4}"],
      ["d", '(unit="V")'],
    ]);
  });

  test("an expression must hold a token", () => {
    rejects("model M Real a = ; end M;", "E_INPUT", 1, 18, "expected an expression");
    rejects("model M Real a if ; end M;", "E_INPUT", 1, 19, "expected an expression");
    rejects("model M Real a = 1 + 2", "E_INPUT", 1, 18, "the statement is not closed by ;");
  });

  test("an if at the start of an expression, and after then or else, is a part of the expression", () => {
    const m = first("model M\n Real a = if p then 1 else if q then 2 else 3;\n Real b = if p then if q then 1 else 2 else 3 if useB;\nend M;");
    expect(m.components.map((c) => [c.modification, c.condition])).toEqual([
      ["= if p then 1 else if q then 2 else 3", undefined],
      ["= if p then if q then 1 else 2 else 3", "useB"],
    ]);
  });

  test("an if after an operand starts the condition, and the condition is text", () => {
    const m = first("model M\n Resistor r if useR and (if a then b else c);\n Real x(start = 1) = 2 if not off \"cond\";\n Real y = (if a then 1 else 2) if z;\nend M;");
    expect(m.components.map((c) => [c.name, c.modification, c.condition, c.description])).toEqual([
      ["r", undefined, "useR and (if a then b else c)", undefined],
      ["x", "(start = 1) = 2", "not off", "cond"],
      ["y", "= (if a then 1 else 2)", "z", undefined],
    ]);
  });

  test("a string after an operand is the description, and a string after an operator is a part of the expression", () => {
    const m = first('model M\n String s = "a" + "b" "the " + "text";\n Real x = 1 "one";\n Real y = f("p") "call";\n String t = "only";\n Real z "plain";\n Boolean b = true "flag", c = not "x";\nend M;');
    expect(m.components.map((c) => [c.name, c.modification, c.description])).toEqual([
      ["s", '= "a" + "b"', "the text"],
      ["x", "= 1", "one"],
      ["y", '= f("p")', "call"],
      ["t", '= "only"', undefined],
      ["z", undefined, "plain"],
      ["b", "= true", "flag"],
      ["c", '= not "x"', undefined],
    ]);
  });

  test("a description is strings only: a sum with another token rejects", () => {
    rejects('model M Real x "d" + 1; end M;', "E_INPUT", 1, 20, 'expected ";"');
  });

  test("an annotation ends an expression and is skipped", () => {
    const m = first("model M\n Real x = 1 annotation(Evaluate = true);\n Real y annotation(Dialog(group = \"g\")), z;\nend M;");
    expect(m.components.map((c) => [c.name, c.modification])).toEqual([
      ["x", "= 1"],
      ["y", undefined],
      ["z", undefined],
    ]);
    rejects("model M Real x annotation; end M;", "E_INPUT", 1, 26, 'expected "("');
  });

  test("a component clause must end with a semicolon and must name a type", () => {
    rejects("model M Real x end M;", "E_INPUT", 1, 16, 'expected ";"');
    rejects("model M Real; end M;", "E_INPUT", 1, 13, "expected the name of a component");
    rejects("model M parameter; end M;", "E_INPUT", 1, 18, 'the token ";" cannot start an element');
    rejects("model M der x; end M;", "E_INPUT", 1, 9, 'the token "der" cannot start an element');
    rejects("model M Real model; end M;", "E_INPUT", 1, 14, "the keyword model cannot be the name of a component");
    rejects("model M A. x; end M;", "E_INPUT", 1, 13, "expected the name of a component");
    rejects("model M A.; end M;", "E_INPUT", 1, 11, "expected a part of a name");
  });

  test("an extends clause keeps its name and its modification", () => {
    const m = first("model M\n extends A.B(x = 1, redeclare Real y);\n extends .C annotation(Icon());\n extends D;\nend M;");
    expect(m.bases.map((b) => [b.name, b.modification, b.line, b.column])).toEqual([
      ["A.B", "(x = 1, redeclare Real y)", 2, 10],
      [".C", undefined, 3, 10],
      ["D", undefined, 4, 10],
    ]);
    rejects("model M extends; end M;", "E_INPUT", 1, 16, "expected the name of a base class");
    rejects("model M extends A B; end M;", "E_INPUT", 1, 19, 'expected ";"');
  });

  test("a kept text is cut at the limit and ends with three points", () => {
    expect(MAX_MODELICA_TEXT).toBe(256);
    const m = first(`model M\n Real a = ${"1+".repeat(126)}11;\n Real b = ${"1+".repeat(126)}111;\n Real c "${"d".repeat(300)}";\n Real e = ${"1+".repeat(127)}1;\nend M;`);
    expect(m.components[3]!.modification).toBe("= " + "1+".repeat(127) + "...");
    expect(m.components[0]!.modification).toBe("= " + "1+".repeat(126) + "11");
    expect(m.components[0]!.modification).toHaveLength(256);
    expect(m.components[1]!.modification).toBe("= " + "1+".repeat(126) + "11...");
    expect(m.components[2]!.description).toBe("d".repeat(256) + "...");
  });

  test("a control character of a string is a space in a kept text", () => {
    const m = first('model M\n Real a = f("x\ny\tz\u007f");\nend M;');
    expect(m.components[0]!.modification).toBe('= f("x y z ")');
  });

  test("a dotted name longer than the limit rejects at its start", () => {
    const part = "a".repeat(255);
    const name = (n: number): string => Array.from({ length: n }, () => part).join(".");
    expect(first(`model M ${name(4)}a x; end M;`).components[0]!.type).toHaveLength(1024);
    const err = rejection(() => parseModelica(`model M ${name(4)}a.b x; end M;`));
    expect(rejection(() => parseModelica(`model M ${name(4)}ab x; end M;`)).code).toBe("E_LIMIT");
    expect([err.code, err.line, err.column, err.message]).toEqual(["E_LIMIT", 1, 9, "a name is longer than 1024 characters"]);
  });
});

describe("modelica parser: the skip list", () => {
  test("a model with no skipped construct has no warning", () => {
    expect(accepted("model M Real x; equation connect(x, x); end M;").warnings).toEqual([]);
  });

  test("an import clause is skipped with one warning for the kind", () => {
    const model = accepted('model M\n import A.B;\n import C = D.E;\n import F.{g, h};\n import I.*;\n Real x;\nend M;');
    expect(model.warnings).toEqual(["line 2: the engine skips each import clause (4 in the source)"]);
    expect(model.classes[0]!.components).toHaveLength(1);
    rejects("model M import A end M;", "E_INPUT", 1, 23, "the class M is not closed by end");
    rejects("model M import A", "E_INPUT", 1, 9, "the statement is not closed by ;");
  });

  test("an equation that is not a connect is skipped, and the count is in one warning", () => {
    const model = accepted("model M\n Real x;\nequation\n x = 1;\n der(x) = [1, 2; 3, 4] * x;\n x = if a then 1 else 2;\ninitial equation\n x = 0;\nend M;");
    expect(model.warnings).toEqual(["line 4: the engine skips each equation that is not a connect (4 in the source)"]);
  });

  test("an algorithm section is skipped with its statements", () => {
    const model = accepted("model M\n Real x;\nalgorithm\n x := 1;\n while x < 3 loop\n  x := x + 1;\n end while;\n connect(a, b);\ninitial algorithm\n x := 0;\nequation\n x = 1;\nend M;");
    expect(model.warnings).toEqual([
      "line 12: the engine skips each equation that is not a connect (1 in the source)",
      "line 3: the engine skips each algorithm section (2 in the source)",
    ]);
    expect(model.classes[0]!.connects).toEqual([]);
  });

  test("an external clause is skipped up to its semicolon", () => {
    const model = accepted('function f\n input Real x;\n output Real y;\n external "C" y = f_impl(x) annotation(Library = "evil", Include = "#include \\"evil.h\\"");\nend f;');
    expect(model.warnings).toEqual(["line 4: the engine skips each external clause and opens no library (1 in the source)"]);
    expect(model.classes[0]!.components.map((c) => c.name)).toEqual(["x", "y"]);
    rejects("function f external end f;", "E_INPUT", 1, 26, "the class f is not closed by end");
    rejects("function f external", "E_INPUT", 1, 12, "the statement is not closed by ;");
  });

  test("each annotation counts in one warning", () => {
    const model = accepted("model M\n Real x annotation(a = 1);\n extends B annotation(b);\nequation\n connect(x, x) annotation(Line(points = {{0, 0}}));\n annotation(Icon());\nend M;");
    expect(model.warnings).toEqual(["line 2: the engine reads only the Placement of an annotation (4 in the source)"]);
    rejects("model M annotation(a) end M;", "E_INPUT", 1, 23, 'expected ";"');
  });

  test("the warnings have a fixed order", () => {
    const model = accepted('model M\n extends B;\n Real x annotation(Placement(transformation(extent = {{a, 0}, {1, 1}})));\nalgorithm\n x := 1;\nequation\n for i in 1:2 loop\n  connect(x, q);\n end for;\n x = 1;\n external;\n import A;\nend M;');
    expect(model.warnings.map((w) => w.replace(/ \(.*/, ""))).toEqual([
      "line 12: the engine skips each import clause",
      "line 10: the engine skips each equation that is not a connect",
      "line 4: the engine skips each algorithm section",
      "line 11: the engine skips each external clause and opens no library",
      "line 3: the engine reads only the Placement of an annotation",
      "line 8: a connect in a for, if or when equation gives one edge",
      "line 8: a connect names a component that its class does not declare, and a base class can declare it",
      "line 3: the engine cannot read the Placement of a component",
    ]);
  });

  test("an initial with no section keyword rejects", () => {
    rejects("model M initial x; end M;", "E_INPUT", 1, 17, "expected equation or algorithm after initial");
    expect(accepted("model M equation initial x; end M;").warnings).toEqual(["line 1: the engine skips each equation that is not a connect (1 in the source)"]);
  });

  test("a section ends at each section keyword and at the end of the class", () => {
    const model = accepted("model M\n Real x;\nequation\n x = 1;\npublic\n Real y;\nequation\n x = 2;\nprotected\n Real z;\nequation\n annotation(a);\nend M;");
    expect(model.classes[0]!.components.map((c) => [c.name, c.protected])).toEqual([
      ["x", false],
      ["y", false],
      ["z", true],
    ]);
  });
});

describe("modelica parser: connect and the frames", () => {
  test("a connect has two references with the component, the port and the position", () => {
    const m = first("model M\n A a; B b;\nequation\n connect(a.p, b.n[2].q) \"wire\" annotation(Line());\n connect(a[1].p, b);\nend M;");
    expect(m.connects).toEqual([
      {
        from: { component: "a", port: "p", declared: true, line: 4, column: 10 },
        to: { component: "b", port: "n[2].q", declared: true, line: 4, column: 15 },
        conditional: false,
        line: 4,
        column: 2,
      },
      {
        from: { component: "a", port: "[1].p", declared: true, line: 5, column: 10 },
        to: { component: "b", port: "", declared: true, line: 5, column: 18 },
        conditional: false,
        line: 5,
        column: 2,
      },
    ]);
  });

  test("a connect with a wrong form rejects at the token", () => {
    rejects("model M A a; equation connect(a.p); end M;", "E_INPUT", 1, 34, 'expected ","');
    rejects("model M A a; equation connect(a.p, a.n, a.q); end M;", "E_INPUT", 1, 39, 'expected ")"');
    rejects("model M A a; equation connect(a.p, 1); end M;", "E_INPUT", 1, 36, "expected a component of a connect");
    rejects("model M A a; equation connect(a., a); end M;", "E_INPUT", 1, 33, "expected a port of a connect");
    rejects("model M A a; equation connect(a, a) end M;", "E_INPUT", 1, 37, 'expected ";"');
    rejects("model M A a; equation connect(a, end); end M;", "E_INPUT", 1, 34, "the keyword end cannot be a component of a connect");
  });

  test("a connect outside an equation section is not read as a connect", () => {
    rejects("model M A a; connect(a, a); end M;", "E_INPUT", 1, 14, 'the token "connect" cannot start an element');
  });

  test("a connect to a name that the class does not declare rejects when the class has no base", () => {
    rejects("model M\n A a;\nequation\n connect(a.p, b.n);\nend M;", "E_INPUT", 4, 15, "the connect names the component b, and the class M does not declare it");
    rejects("model M\n A a;\nequation\n connect(c, a);\nend M;", "E_INPUT", 4, 10, "the connect names the component c, and the class M does not declare it");
    rejects("package P model A end A; model M equation connect(A, A); end M; end P;", "E_INPUT", 1, 51, "the class M does not declare it");
  });

  test("a component that follows the equation section is declared", () => {
    expect(first("model M\nequation\n connect(a, a);\npublic\n A a;\nend M;").connects[0]!.from.declared).toBe(true);
  });

  test("a class with a base accepts an undeclared name with one warning for the kind", () => {
    const model = accepted("model M\n extends Base;\n A a;\nequation\n connect(a.p, p);\n connect(n, a.n);\nend M;");
    expect(model.classes[0]!.connects.map((c) => [c.from.declared, c.to.declared])).toEqual([
      [true, false],
      [false, true],
    ]);
    expect(model.warnings).toEqual(["line 5: a connect names a component that its class does not declare, and a base class can declare it (2 in the source)"]);
  });

  test("a connect in a frame is conditional, with one warning for the kind", () => {
    const model = accepted(
      "model M\n A a[3]; B b;\nequation\n for i in 1:2 loop\n  connect(a[i].n, a[i + 1].p);\n  if i > 1 then\n   connect(a[i].p, b.x);\n  elseif (if c then d else e) then\n   x = 1;\n  else\n   connect(b.y, b.z);\n  end if;\n end for;\n when sample(0, 1) then\n  connect(b.u, b.v);\n elsewhen t > 2 then\n  y = 2;\n end when;\n connect(b.p, b.q);\nend M;",
    );
    expect(model.classes[0]!.connects.map((c) => [c.line, c.conditional])).toEqual([
      [5, true],
      [7, true],
      [11, true],
      [15, true],
      [19, false],
    ]);
    expect(model.warnings).toEqual([
      "line 9: the engine skips each equation that is not a connect (2 in the source)",
      "line 5: a connect in a for, if or when equation gives one edge (4 in the source)",
    ]);
  });

  test("an if expression in the condition of an if equation is a part of the condition", () => {
    const m = first("model M\n B b;\nequation\n if if a then b else c then\n  connect(b.p, b.q);\n end if;\n if a then\n elseif if p then q elseif r then s else t then\n  connect(b.x, b.y);\n end if;\nend M;");
    expect(m.connects.map((c) => c.line)).toEqual([5, 9]);
  });

  test("a frame that is not closed, and an end of another frame, reject", () => {
    rejects("model M\nequation\n for i in 1:2 loop\n  x = 1;\nend M;", "E_INPUT", 5, 1, "the for of line 3 is not closed");
    rejects("model M\nequation\n if a then\n  x = 1;\n end for;\nend M;", "E_INPUT", 5, 2, "the end for does not close the if of line 3");
    rejects("model M\nequation\n end if;\nend M;", "E_INPUT", 3, 2, "the end if closes no frame");
    rejects("model M\nequation\n if a then\n  x = 1;\n", "E_INPUT", 4, 8, "the if of line 3 is not closed");
    rejects("model M\nequation\n for i loop\n equation\n end for;\nend M;", "E_INPUT", 4, 2, "the for of line 3 is not closed");
    rejects("model M\nequation\n when a then\n initial equation\n end when;\nend M;", "E_INPUT", 4, 2, "the when of line 3 is not closed");
    rejects("model M\nequation\n if a then\n end if\nend M;", "E_INPUT", 5, 1, 'expected ";"');
  });

  test("a frame with no loop or no then rejects at the frame", () => {
    rejects("model M\nequation\n for i in 1:2\n  x = 1;\n end for;\nend M;", "E_INPUT", 3, 2, "the for has no loop");
    rejects("model M\nequation\n if a\n  x = 1;\n end if;\nend M;", "E_INPUT", 3, 2, "the if has no then");
    rejects("model M\nequation\n when a", "E_INPUT", 3, 2, "the when has no then");
    rejects("model M\nequation\n if if a then b else c\n x = 1;\n end if;\nend M;", "E_INPUT", 3, 2, "the if has no then");
    rejects("model M\nalgorithm\n while x", "E_INPUT", 3, 2, "the while has no loop");
  });

  test("a frame header ends at a semicolon: a later loop or then is not its own", () => {
    rejects("model M\nequation\n for i in 1:2\n  x = 1;\n for j in 1:2 loop\n end for;\nend M;", "E_INPUT", 3, 2, "the for has no loop");
    rejects("model M\nequation\n if a\n  x = 1;\n if b then\n end if;\nend M;", "E_INPUT", 3, 2, "the if has no then");
    rejects("model M\nequation\n if a\n  x = 1;\n when b then\n end when;\n end if;\nend M;", "E_INPUT", 3, 2, "the if has no then");
  });

  test("an else, an elseif and an elsewhen need their frame", () => {
    rejects("model M\nequation\n else\n x = 1;\nend M;", "E_INPUT", 3, 2, "the else has no if");
    rejects("model M\nequation\n for i loop\n elseif a then\n end for;\nend M;", "E_INPUT", 4, 2, "the elseif has no if");
    rejects("model M\nequation\n if a then\n elsewhen b then\n end if;\nend M;", "E_INPUT", 4, 2, "the elsewhen has no when");
    rejects("model M\nequation\n when a then\n else\n end when;\nend M;", "E_INPUT", 4, 2, "the else has no if");
  });

  test("a loop header and a condition can hold brackets with a semicolon", () => {
    const m = first("model M\n B b;\nequation\n for i in f([1; 2]) loop\n  connect(b.p, b.q);\n end for;\n if g({1, 2}, [3; 4]) then\n  connect(b.r, b.s);\n end if;\nend M;");
    expect(m.connects).toHaveLength(2);
  });
});

describe("modelica parser: the placement of a component", () => {
  const placed = (annotation: string) => accepted(`model M\n A a annotation(${annotation});\nend M;`);

  test("the centre is the middle of the extent plus the origin", () => {
    const c = placed("Placement(transformation(extent = {{-10, -20}, {30, 40}}, origin = {100, -50}, rotation = 90))").classes[0]!.components[0]!;
    expect(c.placement).toEqual({ x: 110, y: -40, width: 40, height: 60 });
  });

  test("the origin is optional, and each number can have a sign and a fraction", () => {
    expect(placed("Placement(transformation(extent={{+1.5,-2.5e1},{.5,5.}}))").classes[0]!.components[0]!.placement).toEqual({ x: 1, y: -10, width: 1, height: 30 });
  });

  test("an annotation with no Placement gives no placement and no placement warning", () => {
    const model = placed("Dialog(group = \"g\"), Other(Placement(transformation(extent = {{0, 0}, {1, 1}})))");
    expect(model.classes[0]!.components[0]!.placement).toBeUndefined();
    expect(model.warnings).toEqual(["line 2: the engine reads only the Placement of an annotation (1 in the source)"]);
  });

  test("a Placement with an expression in the place of a number is not readable", () => {
    for (const bad of [
      "Placement(transformation(extent = {{-10 * s, 0}, {1, 1}}))",
      "Placement(transformation(extent = {{a, 0}, {1, 1}}))",
      "Placement(transformation(extent = {{0, 0}, {1, 1}} * 2))",
      "Placement(transformation(extent = {{0, 0}, {1, 1}}, origin = {x, 0}))",
      "Placement(transformation(extent = {{0, 0}, {1, 1}}, origin = {1, 2} + {3, 4}))",
      "Placement(transformation(extent = {{0, 0}, {1, 1, 1}}))",
      "Placement(transformation(extent = {{0, 0}}))",
      "Placement(transformation(extent = {{0, 0}; {1, 1}}))",
      "Placement(transformation(extent = [{0, 0}, {1, 1}]))",
      "Placement(transformation(extent = {{0, 0}, {1, 1}}, origin = [1, 2]))",
      "Placement(transformation(extent = {0, 0, 1, 1}))",
      "Placement(transformation(origin = {1, 2}))",
      "Placement(visible = true)",
      "Placement(transformation(extent = {{0, 0}, {1, 1000001}}))",
      "Placement(transformation(extent = {{0, 0}, {1, 1}}, origin = {-1000001, 0}))",
      "Placement(transformation(extent = {{0, 0}, {1, - -1}}))",
      "Placement(transformation(extent = {{0, 0}, {1, 1e999}}))",
    ]) {
      const model = placed(bad);
      expect([bad, model.classes[0]!.components[0]!.placement]).toEqual([bad, undefined]);
      expect(model.warnings).toContain("line 2: the engine cannot read the Placement of a component (1 in the source)");
    }
  });

  test("the warning of a Placement that is not readable has the line of the component", () => {
    const model = accepted("model M\n A a\n  annotation(Placement(visible = true));\nend M;");
    expect(model.warnings).toEqual([
      "line 3: the engine reads only the Placement of an annotation (1 in the source)",
      "line 2: the engine cannot read the Placement of a component (1 in the source)",
    ]);
  });

  test("the size is positive for an extent with its corners in each order", () => {
    expect(placed("Placement(transformation(extent = {{10, 20}, {-10, -20}}))").classes[0]!.components[0]!.placement).toEqual({ x: 0, y: 0, width: 20, height: 40 });
  });

  test("a name with no bracket after it is not the Placement, and a name with no equals sign is not the extent", () => {
    expect(placed("Placement = 1, Placement(transformation(extent, extent = {{0, 0}, {2, 2}}))").classes[0]!.components[0]!.placement).toEqual({ x: 1, y: 1, width: 2, height: 2 });
  });

  test("the limit of a value is included, and the first Placement wins", () => {
    expect(placed("Placement(transformation(extent = {{-1000000, 0}, {1000000, 2}}))").classes[0]!.components[0]!.placement).toEqual({ x: 0, y: 1, width: 2000000, height: 2 });
    const c = placed("Placement(visible = true, transformation(origin = {1, 1}, extent = {{0, 0}, {2, 2}}), iconTransformation(extent = {{5, 5}, {7, 7}})), Placement(transformation(extent = {{8, 8}, {9, 9}}))");
    expect(c.classes[0]!.components[0]!.placement).toEqual({ x: 2, y: 2, width: 2, height: 2 });
  });

  test("an argument in brackets of another argument is not an argument of the transformation", () => {
    const c = placed("Placement(transformation(f(extent = {{0, 0}, {2, 2}}), extent = {{4, 4}, {6, 6}}))");
    expect(c.classes[0]!.components[0]!.placement).toEqual({ x: 5, y: 5, width: 2, height: 2 });
  });
});
