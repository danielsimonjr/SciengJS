import { describe, expect, test } from "bun:test";
import { checkWithDeps, renderAllWithRegistry } from "../../src/core.ts";
import * as diagnostics from "../../src/diagnostics.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

const bounded = (text: string): string => diagnostics.returnedWarning(text);

/** A WaveDrom source with one top-level key that the reader does not know. Its warning holds the key. */
const withKey = (key: string): string => JSON.stringify({ signal: [{ wave: "0" }], [key]: 1 });

/** The start of the warning of a top-level key that the reader does not know: 38 code points. */
const IGNORED = "the diagram ignores the top-level key ";

describe("the text of a returned warning", () => {
  test("a text with no control character and 512 code points or fewer does not change", () => {
    for (const text of ["", "line 3: skipped the unsupported construct \"???\"", "a \\alpha ü ✓ 😀 \u00a0\u2028", "x".repeat(512)]) {
      expect(bounded(text)).toBe(text);
    }
  });

  test("each control, bidirectional and tag character becomes an escape", () => {
    const escaped: Array<[string, string]> = [
      ["\u0000", "\\u0000"],
      ["\t", "\\u0009"],
      ["\n", "\\u000A"],
      ["\r", "\\u000D"],
      ["\u001b", "\\u001B"],
      ["\u001f", "\\u001F"],
      ["\u007f", "\\u007F"],
      ["\u0080", "\\u0080"],
      ["\u0085", "\\u0085"],
      ["\u009f", "\\u009F"],
      ["\u061c", "\\u061C"],
      ["\u200e", "\\u200E"],
      ["\u200f", "\\u200F"],
      ["\u202a", "\\u202A"],
      ["\u202e", "\\u202E"],
      ["\u2066", "\\u2066"],
      ["\u2069", "\\u2069"],
      ["\u{e0000}", "\\u{E0000}"],
      ["\u{e0041}", "\\u{E0041}"],
      ["\u{e007f}", "\\u{E007F}"],
    ];
    for (const [raw, escape] of escaped) expect(bounded(`a${raw}b`)).toBe(`a${escape}b`);
  });

  test("the neighbours of each escaped range do not change", () => {
    for (const text of [" ", "~", "\u00a0", "\u061b", "\u061d", "\u200d", "\u2010", "\u2029", "\u202f", "\u2065", "\u206a", "\u{dffff}", "\u{e0080}"]) {
      expect(bounded(`a${text}b`)).toBe(`a${text}b`);
    }
  });

  test("a text of 513 code points keeps 512 and names the count of the rest", () => {
    expect(bounded("x".repeat(513))).toBe(`${"x".repeat(512)} [1 more]`);
    expect(bounded("x".repeat(2000))).toBe(`${"x".repeat(512)} [1488 more]`);
  });

  test("the count is in code points, so a character outside the BMP counts once and is never divided", () => {
    expect(bounded(`${"x".repeat(511)}😀`)).toBe(`${"x".repeat(511)}😀`);
    expect(bounded(`${"x".repeat(511)}😀😀`)).toBe(`${"x".repeat(511)}😀 [1 more]`);
  });

  test("the limit counts the escapes, and the cut does not divide an escape", () => {
    expect(bounded(`${"x".repeat(506)}\n`)).toBe(`${"x".repeat(506)}\\u000A`);
    expect(bounded(`${"x".repeat(507)}\n`)).toBe(`${"x".repeat(507)} [6 more]`);
    expect(bounded(`${"x".repeat(510)}\nyz`)).toBe(`${"x".repeat(510)} [8 more]`);
    expect(bounded(`${"x".repeat(503)}\u{e0041}`)).toBe(`${"x".repeat(503)}\\u{E0041}`);
    expect(bounded(`${"x".repeat(504)}\u{e0041}`)).toBe(`${"x".repeat(504)} [9 more]`);
  });
});

describe("the warnings that the engine returns", () => {
  // The key: 20,000 characters, then a line feed, a right-to-left override and a tag character. The escaped warning
  // has 38 + 20,000 + 6 + 6 + 9 = 20,059 code points. The first 512 stay: 38 of the start and 474 of the key.
  const LONG_KEY = `${"k".repeat(20_000)}\n\u202e\u{e0041}`;
  const LONG_WARNING = `${IGNORED}${"k".repeat(474)} [19547 more]`;
  const SHORT_KEY = "a\nb\u202ec\u{e0041}d\u0085e\u061cf\u2066g\u0000h";
  const SHORT_WARNING = `${IGNORED}a\\u000Ab\\u202Ec\\u{E0041}d\\u0085e\\u061Cf\\u2066g\\u0000h`;

  test("render bounds the warning of a long key, in the texts and in the diagnostics", async () => {
    const out = await renderIsolated({ type: "wavedrom", format: "svg", source: withKey(LONG_KEY) });
    expect(out.warnings).toEqual([LONG_WARNING]);
    expect(out.diagnostics).toEqual([{ code: "W_STAGE", severity: "warning", message: LONG_WARNING }]);
  });

  test("render escapes each control character of a key", async () => {
    const out = await renderIsolated({ type: "wavedrom", format: "svg", source: withKey(SHORT_KEY) });
    expect(out.warnings).toEqual([SHORT_WARNING]);
    expect(out.diagnostics).toEqual([{ code: "W_STAGE", severity: "warning", message: SHORT_WARNING }]);
  });

  test("render keeps a warning of 512 code points and cuts one of 513", async () => {
    const at = await renderIsolated({ type: "wavedrom", format: "svg", source: withKey("k".repeat(474)) });
    expect(at.warnings).toEqual([`${IGNORED}${"k".repeat(474)}`]);
    const over = await renderIsolated({ type: "wavedrom", format: "svg", source: withKey("k".repeat(475)) });
    expect(over.warnings).toEqual([`${IGNORED}${"k".repeat(474)} [1 more]`]);
  });

  test("render returns a normal warning as the stage wrote it", async () => {
    const out = await renderIsolated({ type: "wavedrom", format: "svg", source: withKey("reg") });
    expect(out.warnings).toEqual([`${IGNORED}reg`]);
  });

  test("check gives the same text as render in each warning diagnostic", async () => {
    for (const [key, warning] of [
      [LONG_KEY, LONG_WARNING],
      [SHORT_KEY, SHORT_WARNING],
      ["reg", `${IGNORED}reg`],
    ] as const) {
      const out = await checkWithDeps({ type: "wavedrom", source: withKey(key) }, {}, ISOLATED_CONFIG_DEPS);
      expect(out.diagnostics).toEqual([{ code: "W_STAGE", severity: "warning", message: warning }]);
    }
  });

  test("an error diagnostic of check keeps the message of the render error", async () => {
    const source = JSON.stringify({ signal: [{ name: "\u202e".repeat(256), wave: 1 }] });
    const rejected = await rejectionOf(renderIsolated({ type: "wavedrom", format: "svg", source }));
    expect(rejected.message).toContain("\u202e");
    const out = await checkWithDeps({ type: "wavedrom", source }, {}, ISOLATED_CONFIG_DEPS);
    expect(out.diagnostics).toEqual([{ code: "E_INPUT", severity: "error", message: rejected.message }]);
  });

  test("renderAll gives the same text as render", async () => {
    const out = await renderAllWithRegistry(
      [
        { type: "wavedrom", format: "svg", source: withKey(LONG_KEY) },
        { type: "wavedrom", format: "svg", source: withKey(SHORT_KEY) },
      ],
      {},
      DEFAULT_REGISTRY,
      ISOLATED_CONFIG_DEPS,
    );
    expect(out.map((item) => (item.ok ? item.result.warnings : item.error.message))).toEqual([[LONG_WARNING], [SHORT_WARNING]]);
  });
});
