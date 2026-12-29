import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { LIMITS } from "../../src/limits.ts";
import { parseYaml } from "../../src/yaml/index.ts";
import { rejection, returned } from "../support/rejections.ts";

const read = (source: string) => returned(() => parseYaml(source));

describe("YAML data documents", () => {
  test("maps, sequences, compact sequence mappings, null and an inline list", () => {
    const sample = readFileSync(new URL("../corpus/yaml/sample.yaml", import.meta.url), "utf8");
    expect(read(sample)).toEqual({
      sensor: "T-07", active: true, unit: "°C", samples: [{ time: 0, value: 21.5 }, { time: 1, value: null }], limits: [0, 50],
    });
  });

  test("a single document with a byte order mark, comments, empty values, CRLF and an indentless list", () => {
    const source = "\ufeff--- # data\r\nn:\r\n# text\r\n- a\r\n-\r\n- - b\r\n  - c\r\nempty: # note\r\n... # end\r\n";
    expect(read(source)).toEqual({ n: ["a", null, ["b", "c"]], empty: null });
    expect(read("---\n...")).toBeNull();
    expect(read("--- [1, 2]")).toEqual([1, 2]);
    expect(read("name:\n  scalar\n")).toEqual({ name: "scalar" });
  });

  test("nested block and flow collections, trailing commas and JSON-style values", () => {
    const source = "point:\n  coords: [0, 1, -2,]\n  meta: {unit: mm, \"scale\":0.5, flags: [true, true],}\nids: [{} , [], {k: }]\n";
    expect(read(source)).toEqual({
      point: { coords: [0, 1, -2], meta: { unit: "mm", scale: 0.5, flags: [true, true] } }, ids: [{}, [], { k: null }],
    });
    const data = { a: [1, [false, 3, null, "#text"]], b: { "": [], "x,y": {} } };
    expect(read(JSON.stringify(data))).toEqual(data);
    expect(read("{x:[1,2], y:}")).toEqual({ x: [1, 2], y: null });
  });

  test("only a separated # starts a comment and only a separated colon ends a plain key", () => {
    expect(read("a:b: http://local:8080/a#b   # c\nx: it's fine\nt: yes # note")).toEqual({
      "a:b": "http://local:8080/a#b", x: "it's fine", t: "yes",
    });
    expect(read("{url: https://example.invalid/#a, text: x:y}")).toEqual({ url: "https://example.invalid/#a", text: "x:y" });
    expect(read("k:v")).toBe("k:v");
    expect(read("name: e\u00a0")).toEqual({ name: "e\u00a0" });
  });

  test("YAML 1.2.2 core scalars preserve dates, non-core words and quoted numbers as strings", () => {
    expect(read("[~, null, Null, NULL, True, TRUE, true, False, FALSE, false, ON, off, nULL, 2026-07-10, 'true', \"17\"]")).toEqual([
      null, null, null, null, true, true, true, false, false, false, "ON", "off", "nULL", "2026-07-10", "true", "17",
    ]);
    expect(read("[-23, +5, 0011, 0o17, 0x1F, -0., +.1, .25, 1.e3, 2e-2, +12e03, 1_0, 0b1]")).toEqual([
      -23, 5, 11, 15, 31, -0, 0.1, 0.25, 1000, 0.02, 12000, "1_0", "0b1",
    ]);
    expect(read("'1': \"42\"\n'': ''")).toEqual({ "1": "42", "": "" });
    expect(read("9007199254740991")).toBe(Number.MAX_SAFE_INTEGER);
  });

  test("doubling a single quote, escapes and Unicode in double quotes", () => {
    expect(read("'a: #': 'Don''t change # or : here' # more")).toEqual({ "a: #": "Don't change # or : here" });
    expect(read(String.raw`"\n\r\t\"\\\/\x41\u03bb\U0001F600\uD83D\uDE00"`)).toBe("\n\r\t\"\\/Aλ😀😀");
    expect(read(String.raw`"\0\a\b\v\f\e\ \N\_\L\P"`)).toBe("\0\x07\b\v\f\x1b \u0085\u00a0\u2028\u2029");
  });

  test("literal and folded block scalars respect blank lines, extra indentation and chomping", () => {
    const source = "x: | # code\n  # literal\n  x: 2\n\ny: >-\n  a\n  b\n\n  c\n    d\n  e\n\nz: |+\n  line\n\n";
    expect(read(source)).toEqual({ x: "# literal\nx: 2\n", y: "a b\nc\n  d\ne", z: "line\n\n" });
    expect(read("- |-\n  one\n- >\n  two\n  three")).toEqual(["one", "two three"]);
    expect(read("x: |\ny: |\n\n  content\n")).toEqual({ x: "", y: "\ncontent\n" });
  });

  test("a trailing comment less indented than scalar content ends the block", () => {
    expect(read("a: |\n  data\n # trailing comment\nb: yes")).toEqual({ a: "data\n", b: "yes" });
    expect(read("a: >-\n  first\n  # same\n   # deeper\n # end\n")).toEqual({ a: "first # same\n # deeper" });
    expect(rejection(() => parseYaml("a: |\n  data\n less\nb: yes"))).toMatchObject({ code: "E_INPUT", line: 3 });
  });

  test("implicit keys allow at most 1024 source characters, including quotes and escapes", () => {
    const key = "🎵".repeat(1022);
    expect(read(key + "ab: ok")).toEqual({ [key + "ab"]: "ok" });
    expect(read('{"' + key + '": 1}')).toEqual({ [key]: 1 });
    for (const source of [key + "abc: fail", '"' + key + 'x": 1', '{"' + key + '\\n": 1}']) {
      expect(rejection(() => parseYaml(source))).toMatchObject({ code: "E_INPUT", line: 1 });
    }
  });

  test("a flow indicator separates explicit key markers from adjacent punctuation", () => {
    for (const source of ["[?]", "[?,value]", "{?}"]) {
      expect(rejection(() => parseYaml(source)).code).toBe("E_UNSUPPORTED");
    }
    expect(read("[?query, '?', -1]")).toEqual(["?query", "?", -1]);
  });
});

describe("YAML errors", () => {
  test("an extra document after an explicit end is not ignored", () => {
    expect(rejection(() => parseYaml("a: 1\n...\n---\nb: 2"))).toMatchObject({ line: 3, column: 1, code: "E_UNSUPPORTED" });
  });

  test("duplicate keys are compared after escape decoding in each block and flow map", () => {
    const error = rejection(() => parseYaml("row:\n  value: 1\n  \"v\\u0061lue\": 2"));
    expect(error).toMatchObject({ code: "E_INPUT", line: 3, column: 3 });
    expect(error.message).toContain("duplicate");
    expect(rejection(() => parseYaml("{x: 1, 'x': 2}")).code).toBe("E_INPUT");
    expect(read("toString: safe\nhasOwnProperty: ok")).toEqual({ toString: "safe", hasOwnProperty: "ok" });
  });

  test("unsupported features are refused without expansion or type coercion", () => {
    for (const source of [
      "k: &anchor hi", "v: *anchor", "a: [!custom x]", "row: !!str ok", "a: {<<: {x: 1}}", "a: 1\n---\nb: 2", "%YAML 1.2\n---\nx",
      "1: x", "true: x", "{null: y}", "? [a, b]\n: c", ".NaN", "-.Inf", "+.INF", "1e400", "9007199254740992", "0x20000000000000",
      "__proto__: {bad: true}", "a: {prototype: x}", "constructor: {x: 1}", "a: [\"k\", {\"__pro\\u0074o__\": 0}]",
      "---\n---\n", "---\n--- 2\n", "x: 1e-5000", "x: -1e-5000", "a: |2\n  x",
    ]) {
      expect(rejection(() => parseYaml(source)).code, source).toBe("E_UNSUPPORTED");
    }
    expect(Object.hasOwn(Object.prototype, "bad")).toBe(false);
  });

  test("malformed input fails with a line and column", () => {
    for (const source of [
      "", "  # only", "a:\n\tb: 2", "a:\n   x: y\n  z: 2", "a: b\n  x: y", "a: b: c", "a: - x", ": x", "- a\nk: b",
      "[1,,2]", "[a, b", "{key: 1", "[}", "{a}", "[,]", "{a: 2 b: 1}", "'x' oops", "\"bad\\q\"", "\"unfinished", "'x'#no",
      "a: \"\\xG0\"", "a: \"\\U00110000\"", "a: \"\\ud800\"", "bad\0x", "x: \u0002", "a: 'unterminated", "a: 'ok' junk",
      "a: |oops\n  x", "a: x\n... trailing", "[x]#bad", "a: @x", "[-]", "{:}",
    ]) {
      const err = rejection(() => parseYaml(source));
      expect(err.code, source).toBe("E_INPUT");
      expect(err.line, source).toBeGreaterThanOrEqual(1);
      expect(err.column, source).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("YAML limits", () => {
  test("flow and block collections share the nesting limit", () => {
    const n = LIMITS.maxNesting.default;
    const nested = (depth: number) => "[".repeat(depth) + "1" + "]".repeat(depth);
    expect(returned(() => parseYaml(nested(n)))).toHaveLength(1);
    expect(returned(() => parseYaml("- ".repeat(n) + "x"))).toHaveLength(1);
    for (const text of [nested(n + 1), "- ".repeat(n + 1) + "x", "a: " + nested(n)]) {
      expect(rejection(() => parseYaml(text))).toMatchObject({ code: "E_LIMIT", limit: "maxNesting" });
    }
  });

  test("a value counts once, even when empty", () => {
    const n = LIMITS.maxYamlNodes.default;
    const list = (size: number) => "[" + "0,".repeat(size) + "]";
    expect(read(list(n - 1))).toHaveLength(n - 1);
    expect(rejection(() => parseYaml(list(n)))).toMatchObject({ code: "E_LIMIT", limit: "maxYamlNodes" });
    expect(rejection(() => parseYaml("-\n".repeat(n)))).toMatchObject({ code: "E_LIMIT", limit: "maxYamlNodes" });
  });

  test("line and UTF-8 limits apply before a document is read", () => {
    const rows = "\n".repeat(LIMITS.maxYamlLines.default - 1) + "42\n";
    expect(read(rows)).toBe(42);
    expect(rejection(() => parseYaml(rows + "\n"))).toMatchObject({ code: "E_LIMIT", limit: "maxYamlLines" });
    expect(read("a: |\r  b\r\n  c\r")).toEqual({ a: "b\nc\n" });
    expect(rejection(() => parseYaml("\r".repeat(LIMITS.maxYamlLines.default + 1)))).toMatchObject({ code: "E_LIMIT", limit: "maxYamlLines" });
    const text = "λ".repeat(LIMITS.maxSourceBytes.default / 2);
    expect(rejection(() => parseYaml(text + "x"))).toMatchObject({ code: "E_LIMIT", limit: "maxSourceBytes" });
  });
});
