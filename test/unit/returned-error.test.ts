import { describe, expect, test } from "bun:test";
import { capabilitiesWithRegistry, checkWithDeps, renderAllWithRegistry, renderWithRegistry } from "../../src/core.ts";
import * as diagnostics from "../../src/diagnostics.ts";
import { RenderError } from "../../src/errors.ts";
import { loadConfig } from "../../src/index.ts";
import { DEFAULT_REGISTRY, type Registry } from "../../src/registry.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

/** A math source that names a package that the math stage does not hold. The error message quotes the name. */
const requiring = (name: string): string => `\\require{${name}}`;

/** The start of the message of a package that the math stage does not hold: 41 code points. */
const NOT_HELD = "the math stage does not hold the package ";

/** A package name with a line feed, a right-to-left override and a tag character, and its escaped form. */
const RAW_NAME = "x\ny\u202e\u{e0041}z";
const ESCAPED_NAME = "x\\u000Ay\\u202E\\u{E0041}z";

/** A Mermaid sequence diagram with a line outside the grammar. The error quotes the line and gives its position. */
const MERMAID = "sequenceDiagram\n  A->>B: hi\n  zz\u202e\u{e0041} q";
const MERMAID_MESSAGE = 'line 3: a construct is outside the supported grammar: "zz\\u202E\\u{E0041} q"';

describe("the error messages that the engine returns", () => {
  test("render rejects with the escaped message of a stage error", async () => {
    const err = await rejectionOf(renderIsolated({ type: "math", format: "svg", source: requiring(RAW_NAME) }));
    expect([err.code, err.message]).toEqual(["E_UNSUPPORTED", `${NOT_HELD}${ESCAPED_NAME}`]);
  });

  test("check gives the message of the render error in its error diagnostic", async () => {
    const out = await checkWithDeps({ type: "math", source: requiring(RAW_NAME) }, {}, ISOLATED_CONFIG_DEPS);
    expect(out.diagnostics).toEqual([{ code: "E_UNSUPPORTED", severity: "error", message: `${NOT_HELD}${ESCAPED_NAME}` }]);
  });

  test("renderAll gives the message of the render error in each failed item", async () => {
    const out = await renderAllWithRegistry(
      [
        { type: "math", format: "svg", source: requiring(RAW_NAME) },
        { type: "mermaid", format: "svg", source: MERMAID },
      ],
      {},
      DEFAULT_REGISTRY,
      ISOLATED_CONFIG_DEPS,
    );
    expect(out.map((item) => (item.ok ? "ok" : [item.error instanceof RenderError, item.error.code, item.error.message]))).toEqual([
      [true, "E_UNSUPPORTED", `${NOT_HELD}${ESCAPED_NAME}`],
      [true, "E_INPUT", MERMAID_MESSAGE],
    ]);
  });

  test("the escaped error keeps its class, its code, its line and its column", async () => {
    const err = await rejectionOf(renderIsolated({ type: "mermaid", format: "svg", source: MERMAID }));
    expect([err.code, err.message, err.line, err.column]).toEqual(["E_INPUT", MERMAID_MESSAGE, 3, 3]);
    const out = await checkWithDeps({ type: "mermaid", source: MERMAID }, {}, ISOLATED_CONFIG_DEPS);
    expect(out.diagnostics).toEqual([{ code: "E_INPUT", severity: "error", message: MERMAID_MESSAGE, line: 3, column: 3 }]);
  });

  test("an error message of 2048 code points stays whole, and a longer one keeps its start and its count", async () => {
    const at = "p".repeat(diagnostics.MAX_ERROR_CODE_POINTS - NOT_HELD.length);
    const whole = await rejectionOf(renderIsolated({ type: "math", format: "svg", source: requiring(at) }));
    expect(whole.message).toBe(`${NOT_HELD}${at}`);
    const over = await rejectionOf(renderIsolated({ type: "math", format: "svg", source: requiring(`${at}p`) }));
    expect(over.message).toBe(`${NOT_HELD}${"p".repeat(1997)} [11 more]`);
    // 41 + 6000 = 6041 code points. The start keeps 2036 of them, and the count has four digits.
    const long = requiring("p".repeat(6000));
    const cut = `${NOT_HELD}${"p".repeat(1995)} [4005 more]`;
    expect((await rejectionOf(renderIsolated({ type: "math", format: "svg", source: long }))).message).toBe(cut);
    const checked = await checkWithDeps({ type: "math", source: long }, {}, ISOLATED_CONFIG_DEPS);
    expect(checked.diagnostics).toEqual([{ code: "E_UNSUPPORTED", severity: "error", message: cut }]);
  });

  test("render escapes the message of a bad option of the request", async () => {
    const err = await rejectionOf(renderIsolated({ type: "dot", format: "svg", source: "digraph {}", options: { "a\nb\u202e": true } as never }));
    expect([err.code, err.message]).toEqual(["E_INPUT", "dot to svg takes no option a\\u000Ab\\u202E"]);
  });

  test("render escapes the message of a fault that the engine maps to E_INTERNAL", async () => {
    const registry: Registry = {
      "dot:svg": {
        backend: "test/serve-throws",
        moduleUrl: new URL("../support/stubs/stub-dot.ts", import.meta.url).href,
        serve: () => {
          throw new Error("boom\n\u202e");
        },
      },
    };
    const err = await rejectionOf(renderWithRegistry({ type: "dot", format: "svg", source: "digraph {}" }, {}, registry, ISOLATED_CONFIG_DEPS));
    expect([err.code, err.message]).toEqual(["E_INTERNAL", "the render failed: boom\\u000A\\u202E"]);
  });

  test("check, renderAll, capabilities and loadConfig reject with an escaped message", async () => {
    const checkErr = await rejectionOf(checkWithDeps({ type: "x\n\u202e" as never, source: "" }, {}, ISOLATED_CONFIG_DEPS));
    expect([checkErr.code, checkErr.message]).toEqual(["E_INPUT", "unknown input type: x\\u000A\\u202E"]);
    const badKey = { "k\n\u202e": 1 } as never;
    const batchErr = await rejectionOf(renderAllWithRegistry([], badKey, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS));
    expect([batchErr.code, batchErr.message]).toEqual(["E_CONFIG", "call option: unknown key k\\u000A\\u202E"]);
    const capsErr = await rejectionOf(capabilitiesWithRegistry(badKey, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS));
    expect([capsErr.code, capsErr.message]).toEqual(["E_CONFIG", "call option: unknown key k\\u000A\\u202E"]);
    const configErr = await rejectionOf(loadConfig(badKey, ISOLATED_CONFIG_DEPS));
    expect([configErr.code, configErr.message]).toEqual(["E_CONFIG", "call option: unknown key k\\u000A\\u202E"]);
  });
});

describe("the error object that leaves the API", () => {
  test("an error with a clean message is the same object", () => {
    const err = new RenderError("E_INPUT", "line 2: a clean message", { line: 2, column: 4 });
    expect(diagnostics.returnedError(err)).toBe(err);
  });

  test("an error with an escaped message is a new RenderError with the same code, line, column and cause", () => {
    const cause = new Error("cleanup of the render job failed: a reason");
    const err = new RenderError("E_INPUT", "line 2: a\nb", { line: 2, column: 4 });
    err.cause = cause;
    const out = diagnostics.returnedError(err);
    expect(out).not.toBe(err);
    expect(out).toBeInstanceOf(RenderError);
    expect([out.name, out.code, out.message, out.line, out.column, out.cause]).toEqual(["RenderError", "E_INPUT", "line 2: a\\u000Ab", 2, 4, cause]);
    expect(Object.hasOwn(diagnostics.returnedError(new RenderError("E_INPUT", "a\nb")), "cause")).toBe(false);
  });

  test("an error of another copy of the errors module becomes a RenderError of this copy", () => {
    class ForeignError extends Error {
      readonly code = "E_LIMIT";
      readonly line = 7;
      readonly column = undefined;
    }
    const foreign = new ForeignError("a clean message");
    foreign.name = "RenderError";
    const out = diagnostics.returnedError(foreign as unknown as RenderError);
    expect(out).toBeInstanceOf(RenderError);
    expect([out.code, out.message, out.line, out.column]).toEqual(["E_LIMIT", "a clean message", 7, undefined]);
  });
});
