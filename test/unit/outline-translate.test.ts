import { describe, expect, test } from "bun:test";
import { parseLean } from "../../src/lean/index.ts";
import { LIMITS } from "../../src/limits.ts";
import { isLeanDocument, leanToYaml, writeYaml, yamlToLean } from "../../src/outline/translate.ts";
import { parseYaml, type YamlValue } from "../../src/yaml/index.ts";
import { rejection, returned } from "../support/rejections.ts";

const original = "import Mathlib\r\nnamespace Ω\r\n-- notes: # x\r\ntheorem t : True := by trivial\r\nend Ω\r\n";
const translate = (source: string) => returned(() => leanToYaml(source, parseLean(source)));
const moduleFor = (value: YamlValue) => returned(() => yamlToLean(value));
const plain = { sensor: "T-07", trace: [{ i: 1, value: -0.25 }, { i: 2, value: null }], state: [true, false, [], {}] };

describe("Lean and YAML translation", () => {
  test("the YAML outline keeps the original Lean source, comments, Unicode and CRLF", () => {
    const doc = returned(() => parseYaml(translate(original)));
    expect(isLeanDocument(doc)).toBe(true);
    expect(doc).toEqual({
      sciengLean: 1,
      imports: ["Mathlib"],
      declarations: [{ kind: "theorem", name: "Ω.t", line: 4 }],
      sourceText: original,
    });
    expect(moduleFor(doc)).toBe(original);
    // A mapping has no field order.
    expect(moduleFor({
      declarations: [{ name: "Ω.t", line: 4, kind: "theorem" }], imports: ["Mathlib"], sourceText: original, sciengLean: 1,
    })).toBe(original);
  });

  test("the reserved field requires version 1 and the exact metadata of a valid module", () => {
    const good = parseYaml(translate(original)) as Record<string, YamlValue>;
    const invalid: Record<string, YamlValue>[] = [
      { sciengLean: 2 }, { sciengLean: null }, { sciengLean: "1" }, { sourceText: 1 }, { sourceText: "/- unclosed" },
      { extra: 42 }, { imports: [] }, { declarations: [] }, { declarations: [{ kind: "theorem", name: "t", line: 4 }] },
      { declarations: [{ kind: "theorem", name: "Ω.t", line: 4, ignored: true }] },
    ];
    for (const change of invalid) {
      expect(rejection(() => yamlToLean({ ...good, ...change })).code).toBe("E_INPUT");
    }
    expect(rejection(() => yamlToLean({ sciengLean: 1 })).code).toBe("E_INPUT");
  });

  test("a plain YAML value becomes a single data definition with one JSON string", () => {
    const source = moduleFor(plain);
    const header = "-- SciengJS YAML data v1\nimport Lean.Data.Json\n\ndef sciengData : Except String Lean.Json :=\n  Lean.Json.parse ";
    expect(source).toBe(header + JSON.stringify(JSON.stringify(plain)) + "\n");
    expect(parseLean(source)).toEqual({ imports: ["Lean.Data.Json"], declarations: [{ kind: "def", name: "sciengData", line: 4 }] });
    expect(parseYaml(translate(source))).toEqual(plain);
  });

  test("data never changes the generated commands", () => {
    const text = 'a"\n#eval f\n--" \\ /- x -/ \b\f\u0000\u0085\u009f\u2028\u2029💡';
    const source = moduleFor([text, { [text]: text }]);
    expect(source).not.toMatch(/[\u0000\u0085\u009f\u2028\u2029]/);
    expect(source.split("\n")).toHaveLength(6);
    expect(parseLean(source).declarations).toHaveLength(1);
    expect(parseYaml(translate(source))).toEqual([text, { [text]: text }]);
  });

  test("only an exact generated wrapper is decoded as YAML data", () => {
    const source = moduleFor({ x: 1 });
    for (const changed of [
      source + "-- retain me\n", source.replace("x", "y") + "def keep := 2\n", source.replace("1}", "1 }"),
      source.slice(0, -1) + ' "extra"\n',
      source.replace("1}", "invalid}"), source.replace("1}", "1,\\\"x\\\":2}"), source.replace("1}", "1,\\\"sciengLean\\\":1}"),
    ]) {
      const envelope = parseYaml(translate(changed));
      expect(isLeanDocument(envelope)).toBe(true);
      expect(moduleFor(envelope)).toBe(changed);
    }
  });

  test("both normalized YAML and generated Lean preserve the value of data", () => {
    const data: YamlValue[] = [
      null, [], {}, false, "a: b", "true", "'quoted'", -0, 2e20, 6.02e23, 0.000000001, plain,
      { "null": 1, true: 2, "f#o:o": "x\n", "": [null], "0.1": "0.1", δ: { sciengLean: true } },
    ];
    for (const value of data) {
      expect(isLeanDocument(value)).toBe(false);
      const normalized = returned(() => writeYaml(value));
      expect(returned(() => parseYaml(normalized))).toEqual(value);
      expect(translate(moduleFor(value))).toBe(normalized);
    }
  });

  test("a string crossing an escape buffer boundary remains intact", () => {
    const text = "x".repeat(16382) + "💡\u2028";
    expect(parseYaml(translate(moduleFor(text)))).toBe(text);
    expect(writeYaml(-0)).toBe("-0\n");
    expect(rejection(() => writeYaml("\ud800")).code).toBe("E_INPUT");
    expect(rejection(() => writeYaml(Infinity)).code).toBe("E_INPUT");
  });

  test("the byte limit also covers generated text and escaping", () => {
    const data = "λ".repeat(LIMITS.maxSourceBytes.default / 2);
    for (const write of [writeYaml, yamlToLean]) {
      expect(rejection(() => write(data))).toMatchObject({ code: "E_LIMIT", limit: "maxSourceBytes" });
    }
    expect(rejection(() => yamlToLean(data.slice(32)))).toMatchObject({ code: "E_LIMIT", limit: "maxSourceBytes" });
  });

  test("a quoted output key must still fit the implicit key grammar", () => {
    const key = "🎵".repeat(1022);
    const value = { [key]: true };
    expect(parseYaml(translate(moduleFor(value)))).toEqual(value);
    expect(parseYaml(writeYaml(value))).toEqual(value);
    for (const write of [writeYaml, yamlToLean]) {
      expect(rejection(() => write({ [key + "x"]: 1 })).code).toBe("E_UNSUPPORTED");
    }
    const plainKey = { ["a".repeat(1024)]: 2 };
    expect(parseYaml(writeYaml(plainKey))).toEqual(plainKey);
    expect(rejection(() => yamlToLean(plainKey)).code).toBe("E_UNSUPPORTED");
  });
});
