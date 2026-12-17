// The notebook reader (issue 230): the JSON, the structure of notebook format 4 and the limits.
import { describe, expect, test } from "bun:test";
import { MAX_NESTING } from "../../src/nesting.ts";
import { rejection } from "../support/rejections.ts";
import type { RenderError } from "../../src/errors.ts";
import { jsonPosition, MAX_CELL_OUTPUTS, MAX_NOTEBOOK_CELLS, MAX_NOTEBOOK_TEXT, readNotebook, type NotebookCell, type NotebookOutput } from "../../src/ipynb/reader.ts";

/** The text of a notebook with these cells and these other top-level keys. */
function notebook(cells: unknown, top: Record<string, unknown> = {}): string {
  return JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells, ...top });
}

const code = (outputs: unknown, extra: Record<string, unknown> = {}): unknown => ({ cell_type: "code", source: "x", outputs, execution_count: 1, ...extra });

/** The outputs of the one code cell of a notebook with these outputs. */
function outputsOf(outputs: unknown): NotebookOutput[] {
  const cell = readNotebook(notebook([code(outputs)])).cells[0] as Extract<NotebookCell, { kind: "code" }>;
  return cell.outputs;
}

const failure = (cells: unknown, top?: Record<string, unknown>): RenderError => rejection(() => readNotebook(notebook(cells, top)));

describe("readNotebook: the JSON", () => {
  test("a text that is not JSON rejects with E_INPUT", () => {
    const err = rejection(() => readNotebook('{ "nbformat": 4, cells }'));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toStartWith("the notebook source must be JSON: ");
    expect(rejection(() => readNotebook("")).code).toBe("E_INPUT");
  });

  test("the position of a parser message becomes a line and a column", () => {
    const source = '{\n  "a": 1,\n  b\n}';
    expect(jsonPosition("Expected double-quoted property name in JSON at position 14 (line 3 column 3)", source)).toEqual({ line: 3, column: 3 });
    expect(jsonPosition("Unexpected token b in JSON at position 14", source)).toEqual({ line: 3, column: 3 });
    expect(jsonPosition("x at position 0", source)).toEqual({ line: 1, column: 1 });
    expect(jsonPosition("x at position 1", source)).toEqual({ line: 1, column: 2 });
    expect(jsonPosition("x at position 2", source)).toEqual({ line: 2, column: 1 });
    expect(jsonPosition("x at position 17", source)).toEqual({ line: 4, column: 2 });
    expect(jsonPosition("x at position 18", source)).toBeUndefined();
    expect(jsonPosition("JSON Parse error: Unexpected identifier", source)).toBeUndefined();
    expect(jsonPosition("x at position 12345678901234567890", source)).toBeUndefined();
    const long = `${"a".repeat(99)}\n${"b".repeat(50)}`;
    expect(jsonPosition("x at position 120", long)).toEqual({ line: 2, column: 21 });
  });

  test("a JSON error has the line and the column when the parser gives a position", () => {
    const source = '{\n  "nbformat": 4,\n  cells\n}';
    const err = rejection(() => readNotebook(source));
    const expected = jsonPosition(err.message, source);
    expect(err.line).toBe(expected?.line);
    expect(err.column).toBe(expected?.column);
    if (process.versions.bun === undefined) expect([err.line, err.column]).toEqual([3, 3]);
    const v8 = rejection(() =>
      readNotebook(source, () => {
        throw new SyntaxError("Expected double-quoted property name in JSON at position 21 (line 3 column 3)");
      }),
    );
    expect(v8.code).toBe("E_INPUT");
    expect(v8.message).toBe("the notebook source must be JSON: Expected double-quoted property name in JSON at position 21 (line 3 column 3)");
    expect([v8.line, v8.column]).toEqual([3, 3]);
    const other = rejection(() =>
      readNotebook(source, () => {
        throw "no position";
      }),
    );
    expect(other.message).toBe("the notebook source must be JSON: no position");
    expect(other.line).toBeUndefined();
  });

  test("a text that nests deeper than the limit rejects with E_LIMIT and its position, before the parse", () => {
    const deep = `{"nbformat":4,"cells":\n${"[".repeat(MAX_NESTING)}`;
    const err = rejection(() => readNotebook(deep));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`the notebook JSON nests deeper than ${MAX_NESTING} levels`);
    expect([err.line, err.column]).toEqual([2, MAX_NESTING]);
    const atLimit = `{"nbformat":4,"cells":${"[".repeat(MAX_NESTING - 1)}`;
    expect(rejection(() => readNotebook(atLimit)).code).toBe("E_INPUT");
    const objects = `${'{"a":'.repeat(MAX_NESTING + 1)}1${"}".repeat(MAX_NESTING + 1)}`;
    expect(rejection(() => readNotebook(objects)).code).toBe("E_LIMIT");
  });

  test("a bracket inside a string and a closed bracket do not count", () => {
    const text = `${"[".repeat(300)}{{{ \\" \\\\`;
    const source = JSON.stringify({ nbformat: 4, cells: [{ cell_type: "raw", source: JSON.parse(`"${text}"`) as string }] });
    expect(readNotebook(source).cells).toHaveLength(1);
    const afterQuote = JSON.stringify({ nbformat: 4, cells: [{ cell_type: "raw", source: `"${"[".repeat(300)}` }] });
    expect(readNotebook(afterQuote).cells).toHaveLength(1);
    const afterBackslash = `{"nbformat":4,"k":"\\\\","cells":${"[".repeat(MAX_NESTING)}`;
    expect(rejection(() => readNotebook(afterBackslash)).code).toBe("E_LIMIT");
    const flat = `{"nbformat":4,"cells":[],"x":[${"[],{},".repeat(400)}1]}`;
    expect(readNotebook(flat).cells).toEqual([]);
  });
});

describe("readNotebook: the top level", () => {
  test("a small notebook reads", () => {
    const book = readNotebook(notebook([{ cell_type: "markdown", source: "# T" }]));
    expect(book).toEqual({ minor: 5, language: "", cells: [{ kind: "markdown", source: "# T" }], warnings: [] });
  });

  test("the top level must be an object with nbformat and cells", () => {
    for (const bad of ["[]", "null", "4", '"x"']) expect(rejection(() => readNotebook(bad)).message).toBe("the notebook source must be a JSON object");
    expect(rejection(() => readNotebook("{}")).message).toBe("the key nbformat of the notebook must be a whole number");
    expect(rejection(() => readNotebook('{"nbformat":"4","cells":[]}')).message).toBe("the key nbformat of the notebook must be a whole number");
    expect(rejection(() => readNotebook('{"nbformat":4.5,"cells":[]}')).code).toBe("E_INPUT");
    expect(rejection(() => readNotebook('{"nbformat":4}')).message).toBe("the key cells of the notebook must be a list");
    expect(rejection(() => readNotebook('{"nbformat":4,"cells":{}}')).message).toBe("the key cells of the notebook must be a list");
  });

  test("a format other than 4 rejects with E_UNSUPPORTED", () => {
    for (const version of [3, 5, 0, -4]) {
      const err = rejection(() => readNotebook(JSON.stringify({ nbformat: version, worksheets: [] })));
      expect(err.code).toBe("E_UNSUPPORTED");
      expect(err.message).toBe(`the notebook has format ${version}; the engine reads format 4 only`);
    }
  });

  test("the minor format is a whole number or absent", () => {
    expect(readNotebook('{"nbformat":4,"cells":[]}').minor).toBe(0);
    expect(readNotebook('{"nbformat":4,"nbformat_minor":2,"cells":[]}').minor).toBe(2);
    expect(rejection(() => readNotebook('{"nbformat":4,"nbformat_minor":"2","cells":[]}')).message).toBe("the key nbformat_minor of the notebook must be a whole number");
    expect(rejection(() => readNotebook('{"nbformat":4,"nbformat_minor":1.5,"cells":[]}')).code).toBe("E_INPUT");
  });

  test("the metadata must be an object when it is present", () => {
    expect(failure([], { metadata: [] }).message).toBe("the key metadata of the notebook must be an object");
    expect(failure([], { metadata: null }).message).toBe("the key metadata of the notebook must be an object");
    expect(readNotebook('{"nbformat":4,"cells":[]}').language).toBe("");
  });

  test("the language is the kernel language, or else the name of language_info", () => {
    const lang = (metadata: unknown) => readNotebook(notebook([], { metadata }));
    expect(lang({ kernelspec: { language: "python" }, language_info: { name: "ipython" } }).language).toBe("python");
    expect(lang({ kernelspec: { name: "ir" }, language_info: { name: "R" } }).language).toBe("R");
    expect(lang({ kernelspec: { language: 3 }, language_info: { name: "julia" } }).language).toBe("julia");
    expect(lang({ kernelspec: "x", language_info: [] }).language).toBe("");
    expect(lang({ language_info: { name: 7 } }).language).toBe("");
    expect(lang({ kernelspec: { language: "c++" } }).language).toBe("c++");
    expect(lang({ kernelspec: { language: "F#_x.y-z9" } }).language).toBe("F#_x.y-z9");
    expect(lang({ kernelspec: { language: "a".repeat(32) } }).language).toBe("a".repeat(32));
    expect(lang({ kernelspec: { language: "python" } }).warnings).toEqual([]);
  });

  test("a language with other characters or more than 32 characters gives a warning and no language", () => {
    for (const bad of ['py"><script>', "a b", "a".repeat(33), "py\n", "é", "`", " python", "python "]) {
      const book = readNotebook(notebook([], { metadata: { kernelspec: { language: bad } } }));
      expect(book.language).toBe("");
      expect(book.warnings).toEqual(["the language of the notebook is not a plain name; the code blocks get no language"]);
    }
    const empty = readNotebook(notebook([], { metadata: { kernelspec: { language: "" }, language_info: { name: "r" } } }));
    expect(empty.language).toBe("r");
    expect(empty.warnings).toEqual([]);
  });
});

describe("readNotebook: the cells", () => {
  test("each cell type reads, and a source list is joined with no separator", () => {
    const book = readNotebook(
      notebook([
        { cell_type: "markdown", source: ["# A\n", "text"] },
        { cell_type: "raw", source: [] },
        { cell_type: "code", source: ["a = 1\n", "a"], outputs: [], execution_count: 7 },
        { cell_type: "code", source: "b", execution_count: null },
        { cell_type: "code", source: "c" },
      ]),
    );
    expect(book.cells).toEqual([
      { kind: "markdown", source: "# A\ntext" },
      { kind: "raw", source: "" },
      { kind: "code", source: "a = 1\na", count: 7, outputs: [] },
      { kind: "code", source: "b", count: null, outputs: [] },
      { kind: "code", source: "c", count: null, outputs: [] },
    ]);
  });

  test("a fault of a cell rejects with the number of the cell", () => {
    const ok = { cell_type: "raw", source: "" };
    expect(failure([ok, 4]).message).toBe("cell 2: a cell must be an object");
    expect(failure([null]).message).toBe("cell 1: a cell must be an object");
    expect(failure([[]]).message).toBe("cell 1: a cell must be an object");
    expect(failure([ok, ok, { cell_type: "heading", source: "" }]).message).toBe("cell 3: the cell_type must be markdown, code or raw");
    expect(failure([{ source: "" }]).message).toBe("cell 1: the cell_type must be markdown, code or raw");
    expect(failure([{ cell_type: "toString", source: "" }]).message).toBe("cell 1: the cell_type must be markdown, code or raw");
    expect(failure([{ cell_type: "raw" }]).message).toBe("cell 1: the source must be a string or a list of strings");
    expect(failure([{ cell_type: "raw", source: 5 }]).message).toBe("cell 1: the source must be a string or a list of strings");
    expect(failure([{ cell_type: "raw", source: ["a", 5] }]).message).toBe("cell 1: the source must be a string or a list of strings");
    expect(failure([{ cell_type: "raw", source: { 0: "a" } }]).code).toBe("E_INPUT");
    expect(failure([code({})]).message).toBe("cell 1: the outputs must be a list");
    expect(failure([code(null)]).message).toBe("cell 1: the outputs must be a list");
    expect(failure([code([], { execution_count: "1" })]).message).toBe("cell 1: the execution_count must be a whole number or null");
    expect(failure([code([], { execution_count: 1.5 })]).message).toBe("cell 1: the execution_count must be a whole number or null");
  });

  test("the outputs and the count of a cell that is not a code cell are not read", () => {
    const book = readNotebook(notebook([{ cell_type: "markdown", source: "a", outputs: 5, execution_count: "x" }]));
    expect(book.cells).toEqual([{ kind: "markdown", source: "a" }]);
  });
});

describe("readNotebook: the outputs", () => {
  test("a stream reads with its name and its joined text", () => {
    expect(outputsOf([{ output_type: "stream", name: "stdout", text: ["a\n", "b"] }, { output_type: "stream", name: "stderr", text: "e" }])).toEqual([
      { kind: "stream", name: "stdout", text: "a\nb" },
      { kind: "stream", name: "stderr", text: "e" },
    ]);
  });

  test("a fault of a stream rejects with the cell and the output", () => {
    expect(failure([code([{ output_type: "stream", name: "stdlog", text: "" }])]).message).toBe("cell 1, output 1: the name of a stream must be stdout or stderr");
    expect(failure([code([{ output_type: "stream", text: "" }])]).message).toBe("cell 1, output 1: the name of a stream must be stdout or stderr");
    expect(failure([code([{ output_type: "stream", name: "stdout" }])]).message).toBe("cell 1, output 1: the text must be a string or a list of strings");
    expect(failure([code([{ output_type: "stream", name: "stdout", text: "" }, 5])]).message).toBe("cell 1, output 2: an output must be an object");
    expect(failure([code([null])]).message).toBe("cell 1, output 1: an output must be an object");
    expect(failure([code([{}])]).message).toBe("cell 1, output 1: the output_type must be a string");
    expect(failure([code([{ output_type: 4 }])]).message).toBe("cell 1, output 1: the output_type must be a string");
  });

  test("an error reads, and its absent keys are empty", () => {
    expect(outputsOf([{ output_type: "error", ename: "E", evalue: "v", traceback: ["t1", "t2"] }, { output_type: "error" }])).toEqual([
      { kind: "error", ename: "E", evalue: "v", traceback: ["t1", "t2"] },
      { kind: "error", ename: "", evalue: "", traceback: [] },
    ]);
  });

  test("a fault of an error rejects", () => {
    expect(failure([code([{ output_type: "error", ename: 5 }])]).message).toBe("cell 1, output 1: the ename must be a string");
    expect(failure([code([{ output_type: "error", evalue: [] }])]).message).toBe("cell 1, output 1: the evalue must be a string");
    expect(failure([code([{ output_type: "error", traceback: "line" }])]).message).toBe("cell 1, output 1: the traceback must be a list of strings");
    expect(failure([code([{ output_type: "error", traceback: ["a", 1] }])]).message).toBe("cell 1, output 1: the traceback must be a list of strings");
  });

  test("a result keeps the forms that the engine uses and the names of the others", () => {
    const data = { "text/plain": ["<Figure>", ""], "image/png": "AAAA\n", "text/html": "<b>x</b>", "application/json": { a: [1] }, "image/jpeg": ["/9j/", "AA=="], "image/svg+xml": ["<svg/>"], "text/latex": "$x$" };
    expect(outputsOf([{ output_type: "execute_result", execution_count: 3, data, metadata: {} }])).toEqual([
      { kind: "result", count: 3, data: { "text/plain": "<Figure>", "image/png": "AAAA\n", "image/jpeg": "/9j/AA==", "image/svg+xml": "<svg/>", "text/latex": "$x$" }, other: ["text/html", "application/json"] },
    ]);
  });

  test("a display_data has no count, and its execution_count is not read", () => {
    expect(outputsOf([{ output_type: "display_data", data: {}, execution_count: "x" }])).toEqual([{ kind: "result", count: null, data: {}, other: [] }]);
    expect(outputsOf([{ output_type: "execute_result", data: {} }])).toEqual([{ kind: "result", count: null, data: {}, other: [] }]);
    expect(outputsOf([{ output_type: "execute_result", data: {}, execution_count: null }])).toEqual([{ kind: "result", count: null, data: {}, other: [] }]);
  });

  test("a fault of a result rejects", () => {
    expect(failure([code([{ output_type: "display_data" }])]).message).toBe("cell 1, output 1: the data of a result must be an object");
    expect(failure([code([{ output_type: "display_data", data: [] }])]).message).toBe("cell 1, output 1: the data of a result must be an object");
    expect(failure([code([{ output_type: "execute_result", data: {}, execution_count: 1.5 }])]).message).toBe("cell 1, output 1: the execution_count must be a whole number or null");
    for (const mime of ["text/plain", "image/png", "image/jpeg", "image/svg+xml", "text/latex"]) {
      expect(failure([code([{ output_type: "display_data", data: { [mime]: { a: 1 } } }])]).message).toBe(`cell 1, output 1: the value of ${mime} must be a string or a list of strings`);
    }
  });

  test("a key of the object prototype is not a form of a result", () => {
    const out = outputsOf(JSON.parse('[{"output_type":"display_data","data":{"__proto__":{"text/plain":"x"},"constructor":"c"}}]'));
    expect(out).toEqual([{ kind: "result", count: null, data: {}, other: ["__proto__", "constructor"] }]);
  });

  test("a long MIME name of another form is cut", () => {
    const out = outputsOf([{ output_type: "display_data", data: { [`application/${"x".repeat(200)}`]: 1 } }]);
    expect(out).toEqual([{ kind: "result", count: null, data: {}, other: [`application/${"x".repeat(52)}...`] }]);
    const short = `a/${"x".repeat(62)}`;
    expect(outputsOf([{ output_type: "display_data", data: { [short]: 1 } }])).toEqual([{ kind: "result", count: null, data: {}, other: [short] }]);
  });

  test("an output of another type is kept as unknown, with a cut name", () => {
    expect(outputsOf([{ output_type: "pyout", text: 5 }, { output_type: "x".repeat(70) }])).toEqual([
      { kind: "unknown", type: "pyout" },
      { kind: "unknown", type: `${"x".repeat(64)}...` },
    ]);
  });
});

describe("readNotebook: the limits", () => {
  const raw = { cell_type: "raw", source: "" };

  test("a notebook holds MAX_NOTEBOOK_CELLS cells at most", () => {
    expect(MAX_NOTEBOOK_CELLS).toBe(2000);
    expect(readNotebook(notebook(new Array(MAX_NOTEBOOK_CELLS).fill(raw))).cells).toHaveLength(MAX_NOTEBOOK_CELLS);
    const err = failure(new Array(MAX_NOTEBOOK_CELLS + 1).fill(raw));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`the notebook holds ${MAX_NOTEBOOK_CELLS + 1} cells; the limit is ${MAX_NOTEBOOK_CELLS} (MAX_NOTEBOOK_CELLS)`);
  });

  test("the cell limit is checked before the first cell is read", () => {
    const cells = [5, ...new Array(MAX_NOTEBOOK_CELLS).fill(raw)];
    expect(failure(cells).code).toBe("E_LIMIT");
  });

  test("a cell holds MAX_CELL_OUTPUTS outputs at most", () => {
    expect(MAX_CELL_OUTPUTS).toBe(200);
    const stream = { output_type: "stream", name: "stdout", text: "" };
    expect(outputsOf(new Array(MAX_CELL_OUTPUTS).fill(stream))).toHaveLength(MAX_CELL_OUTPUTS);
    const err = failure([raw, code([5, ...new Array(MAX_CELL_OUTPUTS).fill(stream)])]);
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`cell 2: the cell holds ${MAX_CELL_OUTPUTS + 1} outputs; the limit is ${MAX_CELL_OUTPUTS} (MAX_CELL_OUTPUTS)`);
  });

  test("the text of the notebook is MAX_NOTEBOOK_TEXT characters at most", () => {
    expect(MAX_NOTEBOOK_TEXT).toBe(8388608);
    const half = "x".repeat(MAX_NOTEBOOK_TEXT / 2);
    const full = [{ cell_type: "markdown", source: half }, { cell_type: "raw", source: [half] }];
    expect(readNotebook(notebook(full)).cells).toHaveLength(2);
    const err = failure([...full, { cell_type: "code", source: ["", "y"] }]);
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`cell 3: the text of the notebook is more than ${MAX_NOTEBOOK_TEXT} characters (MAX_NOTEBOOK_TEXT)`);
  });

  test("each text of an output that the engine can show counts, and the image forms do not", () => {
    const fill = "x".repeat(MAX_NOTEBOOK_TEXT - 7);
    const outputs = (last: unknown) => [
      code([
        { output_type: "stream", name: "stdout", text: "s" },
        { output_type: "error", ename: "n", evalue: "v", traceback: ["t"] },
        { output_type: "display_data", data: { "text/plain": "p", "text/latex": "l", "image/png": "AAAA", "image/jpeg": "AAAA", "image/svg+xml": "<svg/>", "text/html": "hhhh" } },
        last,
      ]),
    ];
    const book = (last: unknown) => notebook([{ cell_type: "raw", source: fill }, ...outputs(last)]);
    expect(readNotebook(book({ output_type: "stream", name: "stdout", text: "" })).cells).toHaveLength(2);
    for (const last of [
      { output_type: "stream", name: "stderr", text: ["z"] },
      { output_type: "error", ename: "z" },
      { output_type: "error", evalue: "z" },
      { output_type: "error", traceback: ["", "z"] },
      { output_type: "display_data", data: { "text/plain": "z" } },
      { output_type: "display_data", data: { "text/latex": ["z"] } },
    ]) {
      const err = rejection(() => readNotebook(book(last)));
      expect(err.code).toBe("E_LIMIT");
      expect(err.message).toBe(`cell 2, output 4: the text of the notebook is more than ${MAX_NOTEBOOK_TEXT} characters (MAX_NOTEBOOK_TEXT)`);
    }
    expect(readNotebook(book({ output_type: "display_data", data: { "image/png": "zzzz", "image/jpeg": "zzzz", "image/svg+xml": "zzzz", "text/html": "zzzz" } })).cells).toHaveLength(2);
  });
});
