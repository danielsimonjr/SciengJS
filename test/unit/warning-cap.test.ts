import { describe, expect, test } from "bun:test";
import { checkWithDeps, renderAllWithRegistry, renderWithRegistry } from "../../src/core.ts";
import * as diagnostics from "../../src/diagnostics.ts";
import type { Diagnostic } from "../../src/diagnostics.ts";
import { DEFAULT_REGISTRY, type Registry } from "../../src/registry.ts";
import { runInWorker } from "../../src/worker/run.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

/** A WaveDrom source with `count` top-level keys that the reader does not know. Each key gives one warning. */
const withKeys = (count: number): string =>
  JSON.stringify(Object.fromEntries([["signal", [{ wave: "0" }]], ...Array.from({ length: count }, (_, i) => [`k${i + 1}`, 1])]));

/** The warning of the top-level key `k<n>`. */
const ignored = (n: number): string => `the diagram ignores the top-level key k${n}`;

/** The warnings of the keys k1 to k<count>. */
const ignoredUpTo = (count: number): string[] => Array.from({ length: count }, (_, i) => ignored(i + 1));

/** The W_STAGE diagnostic of a warning text with no line. */
const stage = (message: string): Diagnostic => ({ code: "W_STAGE", severity: "warning", message });

const STUB_URL = new URL("../support/stubs/stub-warnings.ts", import.meta.url).href;
const STUB_REGISTRY: Registry = { "dot:svg": { backend: "test/warnings", moduleUrl: STUB_URL } };

/** The warning texts of the stub for a source of `count` warnings, from the first to the n-th. */
const stubTexts = (count: number): string[] => Array.from({ length: count }, (_, i) => `line ${i + 3}: warning ${i + 1}`);

describe("the cap of a list of warnings", () => {
  test("the cap is 100 warnings", () => {
    expect(diagnostics.MAX_RETURNED_WARNINGS).toBe(100);
  });

  test("a list of 101 warnings or fewer does not change", () => {
    for (const count of [0, 1, 100, 101]) expect(diagnostics.cappedWarnings(stubTexts(count))).toEqual(stubTexts(count));
  });

  test("a longer list keeps its first 100 warnings and ends with the count of the rest", () => {
    expect(diagnostics.cappedWarnings(stubTexts(102))).toEqual([...stubTexts(100), "2 more warnings are not shown"]);
    expect(diagnostics.cappedWarnings(stubTexts(250))).toEqual([...stubTexts(100), "150 more warnings are not shown"]);
    expect(diagnostics.cappedWarnings(stubTexts(100_000))).toEqual([...stubTexts(100), "99900 more warnings are not shown"]);
  });

  test("a second pass does not change a capped list", () => {
    for (const count of [0, 99, 100, 101, 102, 1000]) {
      const once = diagnostics.cappedWarnings(stubTexts(count));
      expect(diagnostics.cappedWarnings(once)).toEqual(once);
    }
  });

  test("the cap of diagnostics counts the warnings only, and puts the count after the last kept warning", () => {
    const error: Diagnostic = { code: "E_INPUT", severity: "error", message: "line 1: a fault", line: 1 };
    const note: Diagnostic = { code: "I_NO_CHECK", severity: "info", message: "a note" };
    const warnings = stubTexts(103).map((message, i): Diagnostic => ({ code: "W_STAGE", severity: "warning", message, line: i + 3 }));
    expect(diagnostics.cappedDiagnostics([error, ...warnings, note])).toEqual([error, ...warnings.slice(0, 100), stage("3 more warnings are not shown"), note]);
    expect(diagnostics.cappedDiagnostics([error, ...warnings.slice(0, 101), note])).toEqual([error, ...warnings.slice(0, 101), note]);
    const errors = Array.from({ length: 150 }, (_, i): Diagnostic => ({ ...error, message: `line ${i + 1}: a fault`, line: i + 1 }));
    expect(diagnostics.cappedDiagnostics(errors)).toEqual(errors);
    const once = diagnostics.cappedDiagnostics([...errors, ...warnings]);
    expect(once.length).toBe(150 + 101);
    expect(diagnostics.cappedDiagnostics(once)).toEqual(once);
  });
});

describe("a second cap pass after warnings were added (review of the warning cap)", () => {
  test("the count of an earlier pass adds to the count of the second pass", () => {
    expect(diagnostics.cappedWarnings([...stubTexts(100), "50 more warnings are not shown", "a cleanup warning"])).toEqual([...stubTexts(100), "51 more warnings are not shown"]);
    expect(diagnostics.cappedWarnings(["a", ...stubTexts(100), "50 more warnings are not shown", "b"])).toEqual(["a", ...stubTexts(99), "52 more warnings are not shown"]);
    expect(diagnostics.cappedWarnings([...stubTexts(10), "5 more warnings are not shown", "c"])).toEqual([...stubTexts(10), "c", "5 more warnings are not shown"]);
  });

  test("the singular count of a document stays, and a count with no warning after it stays", () => {
    expect(diagnostics.cappedWarnings([...stubTexts(100), "1 more warning is not shown"])).toEqual([...stubTexts(100), "1 more warning is not shown"]);
    expect(diagnostics.cappedWarnings([...stubTexts(99), "1 more warning is not shown", "d"])).toEqual([...stubTexts(99), "d", "1 more warning is not shown"]);
    expect(diagnostics.cappedWarnings(["7 more warnings are not shown"])).toEqual(["7 more warnings are not shown"]);
  });

  test("the cap of diagnostics also adds the count of an earlier pass", () => {
    const warnings = stubTexts(101).map((message): Diagnostic => ({ code: "W_STAGE", severity: "warning", message }));
    const extra: Diagnostic = { code: "W_STAGE", severity: "warning", message: "a cleanup warning" };
    expect(diagnostics.cappedDiagnostics([...warnings.slice(0, 100), stage("3 more warnings are not shown"), extra])).toEqual([...warnings.slice(0, 100), stage("4 more warnings are not shown")]);
  });

  test("withAddedWarnings keeps the added warnings ahead of a capped list, and the count stays true", () => {
    const capped = [...stubTexts(100), "40 more warnings are not shown"];
    const added = ["the page requested https://example.test/x; the browser stage refused the request", "the browser stage refused 7 more requests"];
    expect(diagnostics.withAddedWarnings(capped, added)).toEqual([...added, ...stubTexts(98), "42 more warnings are not shown"]);
    expect(diagnostics.withAddedWarnings(stubTexts(3), ["x"])).toEqual(["x", ...stubTexts(3)]);
    const twice = diagnostics.withAddedWarnings(capped, added);
    expect(diagnostics.cappedWarnings(twice)).toEqual(twice);
  });
});

describe("the warnings that a result holds", () => {
  test("render keeps 101 warnings of a source, and caps 102 warnings at 100 and a count", async () => {
    const at = await renderIsolated({ type: "wavedrom", format: "svg", source: withKeys(101) });
    expect(at.warnings).toEqual(ignoredUpTo(101));
    const over = await renderIsolated({ type: "wavedrom", format: "svg", source: withKeys(102) });
    expect(over.warnings).toEqual([...ignoredUpTo(100), "2 more warnings are not shown"]);
  });

  test("render caps the warnings and the diagnostics of a source with 150 warnings of one kind", async () => {
    const out = await renderIsolated({ type: "wavedrom", format: "svg", source: withKeys(150) });
    const expected = [...ignoredUpTo(100), "50 more warnings are not shown"];
    expect(out.warnings).toEqual(expected);
    expect(out.diagnostics).toEqual(expected.map(stage));
  });

  test("renderAll caps the warnings of each item", async () => {
    const out = await renderAllWithRegistry(
      [
        { type: "wavedrom", format: "svg", source: withKeys(150) },
        { type: "wavedrom", format: "svg", source: withKeys(3) },
      ],
      {},
      DEFAULT_REGISTRY,
      ISOLATED_CONFIG_DEPS,
    );
    expect(out.map((item) => (item.ok ? item.result.warnings : item.error.message))).toEqual([
      [...ignoredUpTo(100), "50 more warnings are not shown"],
      ignoredUpTo(3),
    ]);
  });

  test("check caps the warning diagnostics of a source with 150 warnings of one kind", async () => {
    const out = await checkWithDeps({ type: "wavedrom", source: withKeys(150) }, {}, ISOLATED_CONFIG_DEPS);
    expect(out.diagnostics).toEqual([...ignoredUpTo(100), "50 more warnings are not shown"].map(stage));
  });

  test("check keeps each error and each info diagnostic", async () => {
    const out = await checkWithDeps({ type: "dot", source: "500" }, {}, ISOLATED_CONFIG_DEPS, STUB_URL);
    expect(out.diagnostics.map((d) => [d.severity, d.message])).toEqual([
      ["error", "line 1: the first fault"],
      ["error", "line 2: the second fault"],
      ...stubTexts(100).map((text) => ["warning", text]),
      ["warning", "400 more warnings are not shown"],
      ["info", "a note after the warnings"],
    ]);
  });

  test("render through a backend with 100000 warnings returns 100 warnings and a count", async () => {
    const out = await renderWithRegistry({ type: "dot", format: "svg", source: "100000" }, {}, STUB_REGISTRY, ISOLATED_CONFIG_DEPS);
    expect(out.warnings).toEqual([...stubTexts(100), "99900 more warnings are not shown"]);
    expect(out.diagnostics?.length).toBe(101);
  });
});

describe("the warnings that the worker posts", () => {
  const SETTINGS = testSettings({ maxMemoryMb: 512 });
  const job = (source: string, call?: "check") => ({
    moduleUrl: STUB_URL,
    backend: "test/warnings",
    ...(call === undefined ? {} : { call }),
    request: { type: "dot" as const, format: "svg" as const, source, options: {}, settings: SETTINGS },
  });

  test("the worker caps the warnings of a render before it posts them", async () => {
    const out = await runInWorker(job("5000"), { timeoutMs: 20_000, maxMemoryMb: 512 });
    expect(out.warnings).toEqual([...stubTexts(100), "4900 more warnings are not shown"]);
  });

  test("the worker caps the warning diagnostics of a check before it posts them", async () => {
    const out = await runInWorker(job("5000", "check"), { timeoutMs: 20_000, maxMemoryMb: 512 });
    expect(out.diagnostics?.length).toBe(2 + 101 + 1);
    expect(out.diagnostics?.[102]).toEqual(stage("4900 more warnings are not shown"));
  });
});
