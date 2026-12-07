import { describe, expect, test } from "bun:test";
import { sanitize } from "../../src/tex/detect.ts";
import { preambleCommands, splitPreamble } from "../../src/tex/preamble.ts";
import { wrapSource } from "../../src/tex/stage.ts";

const BODY = "\\begin{tikzpicture}\\draw (0,0)--(1,1);\\end{tikzpicture}";
const split = (source: string) => splitPreamble(sanitize(source));

/** The 1-based line of the first line of a text that holds the marker. */
const lineOf = (text: string, marker: string): number => text.split("\n").findIndex((l) => l.includes(marker)) + 1;

describe("the rule: which statements belong to the preamble", () => {
  const statements = [
    "\\usepackage{amsmath}",
    "\\usepackage[leqno,fleqn]{amsmath}",
    "\\usepackage [a] {b}",
    "\\RequirePackage[x]{mhchem}",
    "\\RequirePackageWithOptions{mhchem}",
    "\\PassOptionsToPackage{svgnames}{xcolor}",
    "\\usetikzlibrary{positioning,shapes.geometric}",
    "\\usepgflibrary{arrows.meta}",
    "\\usepgfmodule{shapes}",
    "\\tikzset{box/.style={draw, rectangle, minimum size={1cm}}}",
    "\\pgfkeys{/tikz/foo/.style={draw}}",
    "\\tikzstyle{box}=[draw]",
    "\\tikzstyle{box}+=[draw=red]",
    "\\pgfdeclarelayer{back}",
    "\\pgfsetlayers{back,main}",
    "\\definecolor{mine}{rgb}{0.1,0.2,0.3}",
    "\\definecolor[named]{mine}{HTML}{FF0000}",
    "\\colorlet{light}{blue!20}",
    "\\colorlet{light}[rgb]{blue!20}",
    "\\newcommand{\\w}[1]{\\textbf{#1}}",
    "\\newcommand\\w[2][x]{#1#2}",
    "\\renewcommand*{\\w}{y}",
    "\\providecommand{\\w}{y}",
    "\\DeclareRobustCommand{\\w}{y}",
    "\\newenvironment{e}[1]{\\begin{center}}{\\end{center}}",
    "\\renewenvironment*{e}{a}{b}",
    "\\DeclareMathOperator*{\\op}{op}",
    "\\newcounter{c}",
    "\\newcounter{c}[section]",
    "\\setcounter{c}{3}",
    "\\addtocounter{c}{3}",
    "\\newlength{\\len}",
    "\\newlength\\len",
    "\\setlength{\\len}{1pt}",
    "\\setlength\\len{1pt}",
    "\\newif\\iffoo",
    "\\def\\a#1#2{x#1#2}",
    "\\def\\a{x}",
    "\\gdef\\a#1.{x}",
    "\\edef\\a{\\b}",
    "\\xdef\\a{\\b}",
    "\\let\\a\\b",
    "\\let\\a=\\b",
    "\\let\\a = \\b",
    "\\let\\a=x",
    "\\makeatletter",
    "\\makeatother",
  ];
  for (const statement of statements) {
    test(`${statement} belongs to the run`, () => {
      const source = `${statement}\n${BODY}`;
      expect(split(source).bodyStart).toBe(statement.length);
    });
  }

  const edgeStatements = [
    "\\newcommand{\\lb}{\\{}",
    "\\let\\a=\\{",
    "\\let\\a@b=x",
    "\\def\\a@b{x}",
    "\\usepackage{a}\r\n\\usetikzlibrary{b}",
  ];
  for (const statement of edgeStatements) {
    test(`${JSON.stringify(statement)} belongs to the run`, () => {
      expect(split(`${statement}\n${BODY}`).bodyStart).toBe(statement.length);
    });
  }

  test("a line break of the type CRLF is white space between statements", () => {
    const source = "\\usepackage{a}\r\n\r\n\\usepackage{b}\r\n" + BODY;
    expect(split(source).loaded).toEqual(["a", "b"]);
  });

  test("a name that Object.prototype holds is no statement", () => {
    for (const name of ["toString", "valueOf", "hasOwnProperty", "constructor", "__proto__"]) {
      expect(split(`\\${name}\n${BODY}`)).toEqual({ bodyStart: 0, loaded: [] });
    }
  });

  test("the table of commands is the documented table", () => {
    expect(preambleCommands()).toEqual(
      [
        "usepackage", "RequirePackage", "RequirePackageWithOptions", "PassOptionsToPackage", "usetikzlibrary", "usepgflibrary", "usepgfmodule",
        "tikzset", "pgfkeys", "ctikzset", "tikzstyle", "pgfdeclarelayer", "pgfsetlayers", "definecolor", "colorlet", "newcommand", "renewcommand",
        "providecommand", "DeclareRobustCommand", "newenvironment", "renewenvironment", "DeclareMathOperator", "newcounter", "setcounter",
        "addtocounter", "newlength", "setlength", "newif", "def", "gdef", "edef", "xdef", "let", "makeatletter", "makeatother",
      ].sort(),
    );
  });

  test("a source with no statement has an empty run", () => {
    expect(split("")).toEqual({ bodyStart: 0, loaded: [] });
    expect(split(BODY)).toEqual({ bodyStart: 0, loaded: [] });
    expect(split("  \n% only a comment\n")).toEqual({ bodyStart: 0, loaded: [] });
  });

  test("the run ends after the last statement, so the text between the run and the body is body text", () => {
    const source = "\\usepackage{a}\n% note\n\n\\usetikzlibrary{b}\n% more\n" + BODY;
    expect(source.slice(0, split(source).bodyStart)).toBe("\\usepackage{a}\n% note\n\n\\usetikzlibrary{b}");
  });

  test("a comment hides a statement and ends no statement", () => {
    const source = "% \\usepackage{hidden}\n\\usepackage{a} % \\usepackage{hidden2}\n" + BODY;
    const result = split(source);
    expect(result.loaded).toEqual(["a"]);
    expect(source.slice(0, result.bodyStart)).toBe("% \\usepackage{hidden}\n\\usepackage{a}");
  });

  test("an escaped percent is no comment", () => {
    const source = "\\newcommand{\\p}{50\\%}\n\\usepackage{a}\n" + BODY;
    expect(split(source).loaded).toEqual(["a"]);
  });

  test("a percent inside the arguments of a statement", () => {
    const source = "\\usepackage[a,% first\n b]{c,% second\n d}\n" + BODY;
    const result = split(source);
    expect(result.loaded).toEqual(["c", "d"]);
    expect(source.slice(result.bodyStart).startsWith("\n\\begin{tikzpicture}")).toBe(true);
  });

  test("a bracket inside braces does not end an optional argument", () => {
    const source = "\\usepackage[x={a]},y]{b}\n" + BODY;
    expect(split(source).loaded).toEqual(["b"]);
  });

  test("a list of packages gives each name once, in the order of the source", () => {
    expect(split("\\usepackage{a, b}\\RequirePackage{b,c}\n" + BODY).loaded).toEqual(["a", "b", "c"]);
    expect(split("\\usetikzlibrary{a}" + BODY).loaded).toEqual([]);
  });

  test("an empty name in a list of packages is no package", () => {
    expect(split("\\usepackage{a,,b,}\n" + BODY).loaded).toEqual(["a", "b"]);
  });

  test("white space before the first statement belongs to the run", () => {
    const source = "\n\n  \\usepackage{a}\n" + BODY;
    expect(source.slice(0, split(source).bodyStart)).toBe("\n\n  \\usepackage{a}");
  });

  test("a text that holds the name of a command is no statement", () => {
    for (const first of ["xmakeatletterz", "xdefz", "xusepackage{a}z"]) {
      expect(split(`\\usepackage{ok}\n${first}\n${BODY}`).bodyStart).toBe("\\usepackage{ok}".length);
    }
    expect(split("xmakeatletterz")).toEqual({ bodyStart: 0, loaded: [] });
  });

  test("a statement with a braced group in a nested position", () => {
    const source = "\\tikzset{a/.style={b={c={d}}}}\n\\definecolor{x}{rgb}{1,0,0}\n" + BODY;
    expect(source.slice(0, split(source).bodyStart).endsWith("{rgb}{1,0,0}")).toBe(true);
  });

  test("the first token that is not a statement starts the body", () => {
    for (const first of ["\\draw", "\\begin{tikzpicture}", "\\begin{document}", "\\node", "text", "\\unknown{x}", "{", "$x$"]) {
      const source = `\\usepackage{a}\n${first}\n\\usepackage{b}\n`;
      const result = split(source);
      expect(result.loaded).toEqual(["a"]);
      expect(source.slice(result.bodyStart)).toBe(`\n${first}\n\\usepackage{b}\n`);
    }
  });

  test("a statement that is not complete ends the run before it", () => {
    for (const bad of ["\\usepackage{amsmath", "\\usepackage", "\\usepackage[x", "\\tikzset", "\\tikzset x", "\\newcommand{\\a}", "\\newcommand{a}{b}", "\\definecolor{a}{b}", "\\tikzstyle{a}", "\\tikzstyle{a}[draw]", "\\tikzstyle{a}x[b]", "\\tikzstyle{a}=x[b]", "\\setlength{x}{1}"]) {
      const source = `\\usepackage{ok}\n${bad}\n${BODY}`;
      expect(split(source).bodyStart).toBe("\\usepackage{ok}".length);
    }
  });

  test("a preamble command after the body belongs to the body", () => {
    expect(split(`${BODY}\n\\usepackage{a}`)).toEqual({ bodyStart: 0, loaded: [] });
  });

  test("a source that holds only statements has the whole text as run", () => {
    const source = "\\usepackage{a}\n\\usetikzlibrary{b}";
    expect(split(source).bodyStart).toBe(source.length);
  });
});

describe("the Latin Modern defaults of the wrapper", () => {
  const DEFAULTS = "\\renewcommand{\\rmdefault}{lmr}\\renewcommand{\\sfdefault}{lmss}\\renewcommand{\\ttdefault}{lmtt}";

  test("a bare source gets the defaults after the class and before the packages and the source", () => {
    expect(wrapSource("\\usepackage[T1]{fontenc}\n" + BODY, ["fontenc"], [], true)).toBe(
      `\\documentclass[dvisvgm]{standalone}${DEFAULTS}\\usepackage[T1]{fontenc}\\begin{document}\n${BODY}\n\\end{document}\n`,
    );
  });

  test("the defaults come after the colour tables and before another package", () => {
    expect(wrapSource(BODY, ["amsmath"], ["svgnames"], true).startsWith(`\\documentclass[dvisvgm]{standalone}\\usepackage[svgnames]{xcolor}${DEFAULTS}\\usepackage{amsmath}`)).toBe(true);
  });

  test("a document gets the defaults on the class line and keeps its line numbers", () => {
    const source = "\\documentclass{article}\n\\usepackage[T1]{fontenc}\n\\begin{document}x\\end{document}";
    const out = wrapSource(source, ["fontenc"], [], true);
    expect(out).toBe(`\\documentclass[dvisvgm]{article}${DEFAULTS}\n\\usepackage[T1]{fontenc}\n\\begin{document}x\\end{document}`);
    expect(out.split("\n").length).toBe(source.split("\n").length);
  });

  test("a source with no T1 request gets no defaults", () => {
    expect(wrapSource(BODY, [], [], false)).not.toContain("rmdefault");
    expect(wrapSource(BODY, [])).not.toContain("rmdefault");
  });
});

describe("the wrapper of a bare source", () => {
  test("a source with no preamble statement", () => {
    expect(wrapSource(BODY, [])).toBe(`\\documentclass[dvisvgm]{standalone}\\begin{document}${BODY}\n\\end{document}\n`);
  });

  test("the statements of the source stay before the begin of the document", () => {
    const source = "\\usepackage{amsmath}\n\\usetikzlibrary{positioning}\n" + BODY;
    expect(wrapSource(source, ["amsmath"])).toBe(
      "\\documentclass[dvisvgm]{standalone}\\usepackage{amsmath}\n\\usetikzlibrary{positioning}\\begin{document}\n" + BODY + "\n\\end{document}\n",
    );
  });

  test("a package that the source loads is not loaded twice, so options do not clash", () => {
    const out = wrapSource("\\usepackage[leqno]{amsmath}\n\\begin{align}a\\end{align}", ["amsmath", "tikz-cd"]);
    expect(out.match(/\\usepackage\{amsmath\}/g)).toBeNull();
    expect(out).toContain("\\usepackage[leqno]{amsmath}");
    expect(out).toContain("\\usepackage{tikz-cd}");
  });

  test("a package that the source loads after the body still gets the line of the wrapper", () => {
    const out = wrapSource(`${BODY}\n\\usepackage{amsmath}`, ["amsmath"]);
    expect(out.startsWith("\\documentclass[dvisvgm]{standalone}\\usepackage{amsmath}\\begin{document}")).toBe(true);
  });

  test("a format package gets no line", () => {
    expect(wrapSource(BODY, ["tikz", "pgf", "xcolor", "circuitikz", "standalone"])).not.toContain("\\usepackage");
  });

  test("the xcolor tables load xcolor again with the tables", () => {
    expect(wrapSource(BODY, [], ["dvipsnames", "svgnames"]).startsWith("\\documentclass[dvisvgm]{standalone}\\usepackage[dvipsnames,svgnames]{xcolor}\\begin{document}")).toBe(true);
  });

  test("a comment before the statements does not stop the hoisting", () => {
    const source = "% note\n\\usepackage{amsmath} % again\n" + BODY;
    expect(wrapSource(source, ["amsmath"])).toBe(
      "\\documentclass[dvisvgm]{standalone}% note\n\\usepackage{amsmath}\\begin{document} % again\n" + BODY + "\n\\end{document}\n",
    );
  });

  test("a comment that names a document class does not make a document", () => {
    const out = wrapSource("% \\documentclass{article}\n" + BODY, []);
    expect(out.startsWith("\\documentclass[dvisvgm]{standalone}\\begin{document}% \\documentclass{article}\n")).toBe(true);
  });

  const SOURCES: Array<[string, string]> = [
    ["no statement", `\n\n${BODY.replace("\\draw", "\\draw % MARK\n\\draw")}`],
    ["one statement", "\\usepackage{amsmath}\n\n\\begin{tikzpicture}\n\\node {MARK};\n\\end{tikzpicture}"],
    ["comments between statements", "% a\n\\usetikzlibrary{positioning} % b\n% c\n\\tikzset{x/.style={draw}}\n\n% d\n\\begin{tikzpicture}\n\\node {MARK};\n\\end{tikzpicture}"],
    ["a statement over three lines", "\\usepackage[\n  leqno,\n  fleqn\n]{amsmath}\n\\newcommand{\\w}[1]{\n  \\textbf{#1}\n}\n\\begin{tikzpicture}\n\\node {MARK};\n\\end{tikzpicture}"],
    ["a statement and the picture on one line", "\\usepackage{amsmath}\\begin{tikzpicture}\n\\node {MARK};\n\\end{tikzpicture}"],
    ["only statements", "\\usepackage{amsmath}\n\\usetikzlibrary{positioning}\n% MARK"],
  ];
  for (const [name, source] of SOURCES) {
    test(`a line of TeX is a line of the source: ${name}`, () => {
      const out = wrapSource(source, ["amsmath", "tikz-cd"], ["svgnames"]);
      expect(lineOf(out, "MARK")).toBe(lineOf(source, "MARK"));
      expect(out.split("\n").length).toBe(source.split("\n").length + 1 + 1);
    });
  }
});

describe("the wrapper of a document", () => {
  test("the line of the class stays", () => {
    const source = "% c\n\\documentclass[border=2pt]{standalone}\n\\usepackage{tikz}\n\\begin{document}\nMARK\n\\end{document}";
    const out = wrapSource(source, []);
    expect(out).toBe(source.replace("[border=2pt]", "[border=2pt,dvisvgm]"));
    expect(lineOf(out, "MARK")).toBe(5);
  });

  test("a class that has no option gets one, and the option is not added twice", () => {
    expect(wrapSource("\\documentclass{article}\nx", [])).toBe("\\documentclass[dvisvgm]{article}\nx");
    expect(wrapSource("\\documentclass[dvisvgm,12pt]{article}\nx", [])).toBe("\\documentclass[dvisvgm,12pt]{article}\nx");
  });

  test("white space between the options and the class name is dropped", () => {
    expect(wrapSource("\\documentclass[a] {standalone}\nx", [])).toBe("\\documentclass[a,dvisvgm]{standalone}\nx");
    expect(wrapSource("\\documentclass [a]\n{standalone}\nx", [])).toBe("\\documentclass[a,dvisvgm]{standalone}\n\nx");
  });

  test("a class that spans lines keeps the line count", () => {
    const source = "\\documentclass[a,\n b]{standalone}\nMARK";
    const out = wrapSource(source, []);
    expect(lineOf(out, "MARK")).toBe(lineOf(source, "MARK"));
  });

  test("a comment before the class does not take the class option", () => {
    const out = wrapSource("% \\documentclass{x}\n\\documentclass{standalone}\n", []);
    expect(out).toBe("% \\documentclass{x}\n\\documentclass[dvisvgm]{standalone}\n");
  });

  test("the tables load xcolor again right after the class, on the same line", () => {
    const out = wrapSource("\\documentclass[svgnames]{article}\n\\usepackage{tikz}\n", [], ["svgnames"]);
    expect(out).toBe("\\documentclass[svgnames,dvisvgm]{article}\\usepackage[svgnames]{xcolor}\n\\usepackage{tikz}\n");
  });

  test("a document gets no package line, because the document loads its own packages", () => {
    expect(wrapSource("\\documentclass{article}\\begin{document}\\end{document}", ["amsmath"])).not.toContain("\\usepackage");
  });
});
