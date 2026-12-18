import { describe, expect, test } from "bun:test";
import { checkWithDeps, renderAllWithRegistry } from "../../src/core.ts";
import * as diagnostics from "../../src/diagnostics.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

const bounded = (text: string): string => diagnostics.returnedText(text, diagnostics.MAX_WARNING_CODE_POINTS);

/** A WaveDrom source with one top-level key that the reader does not know. Its warning holds the key. */
const withKey = (key: string): string => JSON.stringify({ signal: [{ wave: "0" }], [key]: 1 });

/** The start of the warning of a top-level key that the reader does not know: 38 code points. */
const IGNORED = "the diagram ignores the top-level key ";

/**
 * The rule of the escape, by Unicode property: each code point that is a default ignorable code point or a format
 * character (general category Cf), each control character, U+2028, U+2029 and each lone surrogate (general category Cs).
 */
const RULE = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cs}\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;

/** The escape of one code point. */
const escapeOf = (cp: number): string =>
  cp > 0xffff ? `\\u{${cp.toString(16).toUpperCase()}}` : `\\u${cp.toString(16).toUpperCase().padStart(4, "0")}`;

/** A text, with each code point of RULE as its escape. The second value is the end of each piece, in UTF-16 units. */
function escapedPieces(text: string): [string, Set<number>] {
  let out = "";
  const ends = new Set<number>([0]);
  for (const char of text) {
    out += RULE.test(char) ? escapeOf(char.codePointAt(0)!) : char;
    ends.add(out.length);
  }
  return [out, ends];
}

/** A generator of numbers from 0 to 1 with a fixed seed, so that each run checks the same texts. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

describe("the text of a returned warning", () => {
  test("a text with no control character and 512 code points or fewer does not change", () => {
    for (const text of ["", "line 3: skipped the unsupported construct \"???\"", "a \\alpha ü ✓ 😀 \u00a0", "x".repeat(512)]) {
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
      ["\u00ad", "\\u00AD"],
      ["\u115f", "\\u115F"],
      ["\u180e", "\\u180E"],
      ["\u200b", "\\u200B"],
      ["\u200c", "\\u200C"],
      ["\u200d", "\\u200D"],
      ["\u2028", "\\u2028"],
      ["\u2029", "\\u2029"],
      ["\u2060", "\\u2060"],
      ["\u2061", "\\u2061"],
      ["\u2062", "\\u2062"],
      ["\u2063", "\\u2063"],
      ["\u2064", "\\u2064"],
      ["\u3164", "\\u3164"],
      ["\ufe00", "\\uFE00"],
      ["\ufe0f", "\\uFE0F"],
      ["\ufeff", "\\uFEFF"],
      ["\u{e0100}", "\\u{E0100}"],
      ["\u{e01ef}", "\\u{E01EF}"],
    ];
    for (const [raw, escape] of escaped) expect(bounded(`a${raw}b`)).toBe(`a${escape}b`);
  });

  test("each code point is an escape exactly when it is a default ignorable code point, a format character, a control character, U+2028, U+2029 or a lone surrogate", () => {
    const wrong: string[] = [];
    for (let cp = 0; cp <= 0x10ffff; cp += 1) {
      // From U+D800 to U+DFFF, the text is one lone surrogate.
      const char = String.fromCodePoint(cp);
      if (bounded(char) !== (RULE.test(char) ? escapeOf(cp) : char)) wrong.push(cp.toString(16));
    }
    expect(wrong).toEqual([]);
  });

  test("each lone surrogate becomes an escape in the BMP form, and a pair stays one character", () => {
    expect(bounded("\ud800")).toBe("\\uD800");
    expect(bounded("a\ud800b")).toBe("a\\uD800b");
    expect(bounded("a\udbffb")).toBe("a\\uDBFFb");
    expect(bounded("a\udc00b")).toBe("a\\uDC00b");
    expect(bounded("a\udfffb")).toBe("a\\uDFFFb");
    expect(bounded("x\ud83d")).toBe("x\\uD83D");
    expect(bounded("\ude00x")).toBe("\\uDE00x");
    // A low surrogate before a high surrogate is not a pair: each one is lone.
    expect(bounded("a\ude00\ud83db")).toBe("a\\uDE00\\uD83Db");
    // Two high surrogates and then a low one: the first is lone, the second and the low one are a pair.
    expect(bounded("\ud83d\ud83d\ude00")).toBe("\\uD83D\ud83d\ude00");
    for (const pair of ["\ud83d\ude00", "\ud800\udc00", "\udbff\udfff"]) expect(bounded(`a${pair}b`)).toBe(`a${pair}b`);
  });

  test("the limit counts the escape of a lone surrogate, and the cut does not divide it", () => {
    expect(bounded(`${"x".repeat(506)}\ud800`)).toBe(`${"x".repeat(506)}\\uD800`);
    expect(bounded(`${"x".repeat(507)}\ud800`)).toBe(`${"x".repeat(502)} [11 more]`);
    expect(bounded(`${"x".repeat(497)}\udfff${"y".repeat(10)}`)).toBe(`${"x".repeat(497)} [16 more]`);
  });

  test("the neighbours of each escaped range do not change", () => {
    for (const text of [" ", "~", "\u00a0", "\u061b", "\u115e", "\u1161", "\u200a", "\u2010", "\u2027", "\u202f", "\u205f", "\u2070", "\u3163", "\u3165", "\ufdff", "\ufe10", "\ufefc", "\uff01", "\u{dffff}", "\u{e1000}"]) {
      expect(bounded(`a${text}b`)).toBe(`a${text}b`);
    }
  });

  test("a cut text with its count has 512 code points or fewer", () => {
    expect(bounded("x".repeat(513))).toBe(`${"x".repeat(502)} [11 more]`);
    expect(bounded("x".repeat(622))).toBe(`${"x".repeat(501)} [121 more]`);
    expect(bounded("x".repeat(2000))).toBe(`${"x".repeat(500)} [1500 more]`);
  });

  test("the count is in code points, so a character outside the BMP counts once and is never divided", () => {
    expect(bounded(`${"x".repeat(511)}😀`)).toBe(`${"x".repeat(511)}😀`);
    expect(bounded(`${"x".repeat(501)}${"😀".repeat(12)}`)).toBe(`${"x".repeat(501)}😀 [11 more]`);
  });

  test("the limit counts the escapes, and the cut does not divide an escape", () => {
    expect(bounded(`${"x".repeat(506)}\n`)).toBe(`${"x".repeat(506)}\\u000A`);
    expect(bounded(`${"x".repeat(503)}\u{e0041}`)).toBe(`${"x".repeat(503)}\\u{E0041}`);
    expect(bounded(`${"x".repeat(497)}\n${"y".repeat(10)}`)).toBe(`${"x".repeat(497)} [16 more]`);
    expect(bounded(`${"x".repeat(494)}\u{e0041}${"y".repeat(10)}`)).toBe(`${"x".repeat(494)} [19 more]`);
  });

  test("a second pass does not change a returned text", () => {
    const parts = ["x", "y", " ", "\\", "[", "]", "1", "\n", "\u202e", "\u200b", "\ufe0f", "😀", "\u{e0041}", "\u{e0100}", "ü", "\ud83d", "\ude00", "\ud800", "\udfff"];
    const random = seeded(131);
    for (let run = 0; run < 400; run += 1) {
      const length = Math.floor(random() * 1300);
      let text = "";
      for (let i = 0; i < length; i += 1) text += parts[Math.floor(random() * parts.length)];
      const once = bounded(text);
      expect([text, bounded(once)]).toEqual([text, once]);
      expect([text, [...once].length <= 512]).toEqual([text, true]);
      expect([text, RULE.test(once)]).toEqual([text, false]);
      const [full, ends] = escapedPieces(text);
      const total = [...full].length;
      if (total <= 512) {
        expect([text, once]).toEqual([text, full]);
        continue;
      }
      const cut = / \[(\d+) more\]$/.exec(once);
      expect([text, cut !== null]).toEqual([text, true]);
      const kept = once.slice(0, cut!.index);
      // The kept text is the start of the escaped text, at the end of a piece, and its count and N give the total.
      expect([text, full.startsWith(kept), ends.has(kept.length), [...kept].length + Number(cut![1])]).toEqual([text, true, true, total]);
      // A piece is at most 10 code points, so the kept text is at most 9 code points under its room.
      expect([text, [...kept].length >= 512 - cut![0].length - 9]).toEqual([text, true]);
    }
  });
});

describe("the warnings that the engine returns", () => {
  // The key: 20,000 characters, then a line feed, a right-to-left override and a tag character. The escaped warning
  // has 38 + 20,000 + 6 + 6 + 9 = 20,059 code points. The first 499 stay: 38 of the start and 461 of the key. With
  // " [19560 more]", the text has 512 code points.
  const LONG_KEY = `${"k".repeat(20_000)}\n\u202e\u{e0041}`;
  const LONG_WARNING = `${IGNORED}${"k".repeat(461)} [19560 more]`;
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
    expect(over.warnings).toEqual([`${IGNORED}${"k".repeat(464)} [11 more]`]);
  });

  test("render and check escape a lone surrogate of a key, and keep a pair", async () => {
    const lone = withKey("a\ud800b\udc00c\ud83d\ude00d");
    const expected = `${IGNORED}a\\uD800b\\uDC00c\ud83d\ude00d`;
    const out = await renderIsolated({ type: "wavedrom", format: "svg", source: lone });
    expect(out.warnings).toEqual([expected]);
    expect(out.diagnostics).toEqual([{ code: "W_STAGE", severity: "warning", message: expected }]);
    const checked = await checkWithDeps({ type: "wavedrom", source: lone }, {}, ISOLATED_CONFIG_DEPS);
    expect(checked.diagnostics).toEqual([{ code: "W_STAGE", severity: "warning", message: expected }]);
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

  test("an error diagnostic of check has the escaped message of the render error", async () => {
    // The message quotes the name: 8 + 256 * 6 escaped code points + 35 = 1579 code points, under the bound of an error.
    const source = JSON.stringify({ signal: [{ name: "\u202e".repeat(256), wave: 1 }] });
    const message = `signal "${"\\u202E".repeat(256)}" at signal[0]: wave must be a text`;
    const rejected = await rejectionOf(renderIsolated({ type: "wavedrom", format: "svg", source }));
    expect([rejected.code, rejected.message]).toEqual(["E_INPUT", message]);
    const out = await checkWithDeps({ type: "wavedrom", source }, {}, ISOLATED_CONFIG_DEPS);
    expect(out.diagnostics).toEqual([{ code: "E_INPUT", severity: "error", message }]);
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
