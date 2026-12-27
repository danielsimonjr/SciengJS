import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseLean } from "../../src/lean/index.ts";
import { rejection, returned } from "../support/rejections.ts";

const read = (source: string) => returned(() => parseLean(source));

describe("Lean 4 module outline", () => {
  test("the sample lists its imports and qualified declarations in source order", () => {
    const sample = readFileSync(new URL("../corpus/lean/sample.lean", import.meta.url), "utf8");
    expect(read(sample)).toEqual({
      imports: ["Std"],
      declarations: [
        { kind: "def", name: "Demo.succOf", line: 6 },
        { kind: "theorem", name: "Demo.succOf_zero", line: 8 },
      ],
    });
  });

  test("module imports stay inert and a section label adds no prefix", () => {
    const source = [
      "module", "prelude", "public meta import all Missing.Module", "import Std", "public section",
      "namespace Delta.Δ", "section Results", "  @[simp, inline] private noncomputable def α₁' := 1",
      "  lemma «name with spaces» : True := by trivial", "end Results", "end Δ",
      "protected unsafe partial def run! := run!", "end Delta", "end", "axiom ok? : Prop",
    ].join("\r\n");
    expect(read(source)).toEqual({
      imports: ["Missing.Module", "Std"],
      declarations: [
        { kind: "def", name: "Delta.Δ.α₁'", line: 8 },
        { kind: "lemma", name: "Delta.Δ.«name with spaces»", line: 9 },
        { kind: "def", name: "Delta.run!", line: 12 },
        { kind: "axiom", name: "ok?", line: 15 },
      ],
    });
  });

  test("mutual, class inductive, named instances, root names and universe arguments", () => {
    const source = [
      "namespace X", "namespace Y", "mutual", "inductive A : Type where", "| mk : A",
      "inductive B : Type where", "| mk : B", "end", "class inductive C : Prop where",
      "class D.{u} (α : Type u) where", "structure E where", "abbrev F := A", "opaque G : Nat",
      "local instance (priority := high) named : Inhabited A := ⟨.mk⟩",
      "instance : Inhabited B := ⟨.mk⟩", "example : True := by trivial", "def _root_.outside := 2",
      "end X.Y", "coinductive Big : Nat → Prop where",
    ].join("\n");
    expect(read(source).declarations.map((d) => [d.kind, d.name])).toEqual([
      ["inductive", "X.Y.A"], ["inductive", "X.Y.B"], ["class inductive", "X.Y.C"],
      ["class", "X.Y.D"], ["structure", "X.Y.E"], ["abbrev", "X.Y.F"], ["opaque", "X.Y.G"],
      ["instance", "X.Y.named"], ["def", "outside"], ["coinductive", "Big"],
    ]);
  });

  test("nested comments, line comments, strings, characters and syntax quotes hide commands", () => {
    const source = [
      "-- import Fake", "/- x /- nested -/", "theorem hidden : True", "-/",
      "def text := \"escaped \\\" -- /-", "def bogus := 42\"", "def quote := '\"'",
      'def raw := r##"multi "r#', "axiom fake : Prop", '"##', 'macro "dummy" : command => `(',
      "def generated := 42)", "#eval IO.println \"do not run\"", "@[", "simp", "] theorem ok : True := by trivial",
    ].join("\n");
    expect(read(source)).toEqual({ imports: [], declarations: [
      { kind: "def", name: "text", line: 5 }, { kind: "def", name: "quote", line: 7 },
      { kind: "def", name: "raw", line: 8 }, { kind: "theorem", name: "ok", line: 16 },
    ] });
  });

  test("imports alone and an implicit scope end at the end of the file", () => {
    expect(read("import A.B")).toEqual({ imports: ["A.B"], declarations: [] });
    expect(read("namespace «Dot.Inside».X\ndef f.x := 1").declarations[0]!.name).toBe("«Dot.Inside».X.f.x");
  });
  test("the generated Lean JSON data module keeps its large escaped string opaque", () => {
    const data = JSON.stringify(JSON.stringify({ x: 'def hidden := "/- --'.repeat(10000) }));
    const source = "-- SciengJS YAML data v1\nimport Lean.Data.Json\n\ndef sciengData : Except String Lean.Json :=\n  Lean.Json.parse " + data;
    expect(read(source)).toEqual({ imports: ["Lean.Data.Json"], declarations: [{ kind: "def", name: "sciengData", line: 4 }] });
  });
  test("a dotted section closes by its label and does not change declaration names", () => {
    expect(read("section Test.Label\ndef value := 1\nend Test.Label").declarations[0]!.name).toBe("value");
  });

  for (const [source, line] of [
    ["", 1], ["-- nothing here", 1], ["import", 1], ["import A\nnamespace", 2],
    ["end A", 1], ["namespace A\nend B", 2], ["def : Nat := 1", 1],
    ["def ok := 1\n/- unterminated", 2], ['import A\ndef a := "oops', 2], ['import A\nr#"oops"', 2],
    ["def «oops := 1", 1], ["def ok := «missing", 1], ["import A\n(]", 2], ["import A\n(", 2],
    ["import A.", 1], ["import A B", 1], ["namespace N extra\ndef x := 0", 1],
    ["section :\ndef x := 0", 1], ["import A\nsection\nend : ", 3],
  ] as const) {
    test(`reports the source line for ${JSON.stringify(source)}`, () => {
      expect(rejection(() => parseLean(source))).toMatchObject({ code: "E_INPUT", line });
    });
  }
});

describe("Lean input bounds", () => {
  test("a repeated namespace prefix counts towards each full name", () => {
    expect(read("import " + "A".repeat(512)).imports[0]).toHaveLength(512);
    for (const source of ["namespace ABC\ndef " + "x".repeat(509), "import " + "A".repeat(513)]) {
      expect(rejection(() => parseLean(source))).toMatchObject({ code: "E_LIMIT", limit: "maxLeanName" });
    }
  });
  test("a single bound covers imports and declarations together", () => {
    const source = "import Std\n" + "def a := 0\n".repeat(9999);
    expect(read(source).declarations).toHaveLength(9999);
    expect(rejection(() => parseLean(source + "def b := 1"))).toMatchObject({ code: "E_LIMIT", limit: "maxLeanEntries", line: 10001 });
  });
  test("comments, delimiters and scopes all have a finite depth", () => {
    for (const [opening, closing] of [["/- ", " -/"], ["(", ")"], ["section\n", "end\n"]]) {
      const source = (n: number) => opening.repeat(n) + closing.repeat(n) + "\ndef x := 0";
      expect(read(source(256)).declarations).toHaveLength(1);
      expect(rejection(() => parseLean(source(257)))).toMatchObject({ code: "E_LIMIT", limit: "maxNesting" });
    }
  });
  test("bounds the UTF-8 input before scanning it", () => {
    const source = "import A\n--" + "α".repeat(5 * 1024 * 1024);
    expect(rejection(() => parseLean(source))).toMatchObject({ code: "E_LIMIT", limit: "maxSourceBytes" });
  });
});
