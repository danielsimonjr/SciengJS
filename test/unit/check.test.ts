// The public call check: the input checks and the limits of render, a worker for the reader, and diagnostics for the faults.
import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import * as index from "../../src/index.ts";
import { checkWithDeps, warningDiagnostics } from "../../src/core.ts";
import { DIAGNOSTIC_CODES } from "../../src/diagnostics.ts";
import { INPUT_TYPES } from "../../src/types.ts";
import { CHECKED_TYPES } from "../../src/check/stages.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

const check = (req: unknown, config = {}) => checkWithDeps(req as index.CheckRequest, config, ISOLATED_CONFIG_DEPS);

/** The end of a check as a value, so that a rejection fails an assertion and not the test run. */
const settled = (req: unknown, config = {}): Promise<unknown> =>
  check(req, config).then(
    (value) => ({ value }),
    (error: unknown) => ({ rejected: String(error) }),
  );

describe("the public call check", () => {
  test("the package exports check and the list of codes", () => {
    expect(typeof index.check).toBe("function");
    expect(index.DIAGNOSTIC_CODES).toBe(DIAGNOSTIC_CODES);
    expect([...DIAGNOSTIC_CODES]).toEqual(["E_INPUT", "E_UNSUPPORTED", "E_LIMIT", "E_TIMEOUT", "W_STAGE", "I_NO_CHECK"]);
  });

  test("the types with a check are a part of the input types", () => {
    expect([...CHECKED_TYPES]).toEqual(["dot", "mermaid", "math", "mathml", "plot", "jcamp", "sdf", "sysml", "bpmn", "scxml", "cmmn", "modelica", "dmn", "graphml", "gexf", "touchstone", "newick", "wavedrom", "vcd", "geojson", "wkt", "gpx", "dxf", "cad", "xyz", "pdb", "cif", "mdz", "ipynb", "lean", "yaml", "fits", "cdf", "usda", "usdc", "usdz", "ply", "las", "dicom", "netcdf", "hdf5", "netcdf4"]);
    for (const type of CHECKED_TYPES) expect(INPUT_TYPES).toContain(type);
  });

  test("a source with two faults gives two diagnostics through the worker, with the positions", async () => {
    const out = await settled({ type: "mermaid", source: "classDiagram\n  ??? one\n  class A\n  !!! two\n" });
    expect(out).toEqual({
      value: {
        diagnostics: [
          { code: "E_INPUT", severity: "error", message: 'line 2: a construct is outside the supported grammar: "??? one"', line: 2, column: 3 },
          { code: "E_INPUT", severity: "error", message: 'line 4: a construct is outside the supported grammar: "!!! two"', line: 4, column: 3 },
        ],
      },
    });
  });

  test("a good source gives an empty list", async () => {
    expect(await check({ type: "sysml", source: "part def A { }\n" })).toEqual({ diagnostics: [] });
  });

  test("a fault that a reader throws is a diagnostic with its position", async () => {
    const out = await check({ type: "sysml", source: "part def A { }\n  /* open" });
    expect(out.diagnostics).toEqual([{ code: "E_INPUT", severity: "error", message: "line 2: the comment is not closed by */", line: 2, column: 3 }]);
  });

  test("a render request is a check request: check reads the type and the source only", async () => {
    const out = await check({ type: "dot", source: "digraph { a -> }", format: "nothing", options: { bogus: 1 } });
    expect(out.diagnostics.map((d) => d.code)).toEqual(["E_INPUT"]);
  });

  test("check removes one byte order mark before the reader", async () => {
    expect(await check({ type: "mermaid", source: "﻿classDiagram\nclass A\n" })).toEqual({ diagnostics: [] });
  });

  test("a request that is not an object, an unknown type and a source of the wrong kind reject with E_INPUT", async () => {
    for (const req of [undefined, null, 7, "dot", []]) {
      const err = await rejectionOf(check(req));
      expect([err.code, err.message]).toEqual(["E_INPUT", "the request must be an object with type and source"]);
    }
    const unknown = await rejectionOf(check({ type: "nope", source: "x" }));
    expect([unknown.code, unknown.message]).toEqual(["E_INPUT", "unknown input type: nope"]);
    const bytes = await rejectionOf(check({ type: "dot", source: new Uint8Array(1) }));
    expect([bytes.code, bytes.message]).toEqual(["E_INPUT", "dot takes text, not bytes"]);
    const text = await rejectionOf(check({ type: "step", source: "x" }));
    expect([text.code, text.message]).toEqual(["E_INPUT", "step takes bytes, not text"]);
    const none = await rejectionOf(check({ type: "dot" }));
    expect([none.code, none.message]).toEqual(["E_INPUT", "dot takes text, not undefined"]);
  });

  test("a request with a field that cannot be read rejects with E_INPUT", async () => {
    const req = { type: "dot", get source(): string { throw new Error("no"); } };
    expect((await rejectionOf(check(req))).code).toBe("E_INPUT");
  });

  test("a bad configuration rejects with E_CONFIG", async () => {
    expect((await rejectionOf(check({ type: "dot", source: "digraph {}" }, { timeoutMs: 0 }))).code).toBe("E_CONFIG");
  });

  test("a source over maxSourceBytes gives one E_LIMIT diagnostic and starts no worker", async () => {
    const before = readdirSync(tmpdir()).length;
    const out = await check({ type: "dot", source: "digraph { a -> b }" }, { maxSourceBytes: 5, timeoutMs: 1 });
    expect(out).toEqual({ diagnostics: [{ code: "E_LIMIT", limit: "maxSourceBytes", severity: "error", message: "source is 18 bytes; the limit is 5" }] });
    expect(readdirSync(tmpdir()).length).toBe(before);
  });

  test("the size limit counts the bytes after the byte order mark, also for a type with no check", async () => {
    expect((await check({ type: "tikz", source: "﻿abcde" }, { maxSourceBytes: 5 })).diagnostics.map((d) => d.code)).toEqual(["I_NO_CHECK"]);
    expect((await check({ type: "tikz", source: "abcdef" }, { maxSourceBytes: 5 })).diagnostics.map((d) => d.code)).toEqual(["E_LIMIT"]);
    expect((await check({ type: "step", source: new Uint8Array(6) }, { maxSourceBytes: 5 })).diagnostics.map((d) => d.code)).toEqual(["E_LIMIT"]);
  });

  test("a check over the time limit gives one E_TIMEOUT diagnostic", async () => {
    const out = await settled({ type: "math", source: "x^2" }, { timeoutMs: 1 });
    expect(out).toEqual({ value: { diagnostics: [{ code: "E_TIMEOUT", severity: "error", message: "check did not finish within 1 ms" }] } });
  });

  test("a limit of a stage comes from the configuration", async () => {
    const out = await check({ type: "math", source: "x".repeat(11) }, { maxMathChars: 10 });
    expect(out.diagnostics.map((d) => d.code)).toEqual(["E_LIMIT"]);
  });

  test("a type with no check gives I_NO_CHECK", async () => {
    const out = await check({ type: "step", source: new Uint8Array(3) });
    expect(out.diagnostics.map((d) => [d.code, d.severity])).toEqual([["I_NO_CHECK", "info"]]);
  });

  test("a worker module that fails rejects with E_INTERNAL", async () => {
    const err = await rejectionOf(checkWithDeps({ type: "dot", source: "digraph {}" }, {}, ISOLATED_CONFIG_DEPS, "file:///nonexistent/check-backend.ts"));
    expect(err.code).toBe("E_INTERNAL");
  });
});

describe("the diagnostics of a render", () => {
  test("each warning text becomes one W_STAGE diagnostic, with the line of its prefix", () => {
    expect(warningDiagnostics(["line 12: skipped", "no line here", "line x: not a number", "a line 3: in the middle"])).toEqual([
      { code: "W_STAGE", severity: "warning", message: "line 12: skipped", line: 12 },
      { code: "W_STAGE", severity: "warning", message: "no line here" },
      { code: "W_STAGE", severity: "warning", message: "line x: not a number" },
      { code: "W_STAGE", severity: "warning", message: "a line 3: in the middle" },
    ]);
  });

  test("render returns the warnings as texts and as diagnostics", async () => {
    const out = await renderIsolated({ type: "mermaid", format: "svg", source: "classDiagram\nclass A\n???\n", options: { lenient: true } });
    expect(out.warnings).toEqual(['line 3: skipped the unsupported construct "???"']);
    expect(out.diagnostics).toEqual([{ code: "W_STAGE", severity: "warning", message: 'line 3: skipped the unsupported construct "???"', line: 3 }]);
  });

  test("a render with no warning has an empty list of diagnostics", async () => {
    const out = await renderIsolated({ type: "dot", format: "svg", source: "digraph { a -> b }" });
    expect(out.diagnostics).toEqual([]);
  });
});
