import { expect, test } from "bun:test";
import { checkSource } from "../../src/check/stages.ts";
import { readVcd } from "../../src/vcd/reader.ts";
import { readWaveJson } from "../../src/wavedrom/reader.ts";

const limits = { maxMathChars: 20000, maxChemChars: 2000, maxCadNodes: 10000, maxCadFacets: 2000000 };
const keys = Object.fromEntries(Array.from({ length: 10000 }, (_, i) => ["extra" + i, true]));

test("the reader caps warnings while it reads the keys", () => {
  const warnings = readWaveJson(JSON.stringify({ signal: [{ wave: "0", ...keys }] })).warnings;
  expect(warnings).toHaveLength(101);
  expect(warnings[99]).toContain("extra99");
  expect(warnings[100]).toBe("9900 more warnings are not shown");
});

test("the header keeps the first 100 kinds and counts other occurrences", () => {
  const header = Object.keys(keys).map((name) => "$" + name + " $end ").join("");
  const warnings = readVcd(header + "$extra0 $end $extra9999 $end $var wire 1 ! a $end $enddefinitions $end").warnings;
  expect(warnings).toHaveLength(101);
  expect(warnings[99]).toContain("$extra99 ");
  expect(warnings[100]).toBe("9901 more occurrences of other kinds are not shown");
});

for (const [type, source] of [
  ["mermaid", "classDiagram\nclass A\n" + "???\n".repeat(10000)],
  ["plot", JSON.stringify({ data: [], layout: keys })],
  ["sdf", "bad\nM  END\n$$$$\n".repeat(1000)],
] as const) {
  test(type + " stops at the error limit", async () => {
    const result = await checkSource(type, source, limits);
    expect(result).toHaveLength(101);
    expect(result[99]?.code).toBe("E_INPUT");
    expect(result[100]).toEqual({ code: "E_LIMIT", limit: "maxCheckErrors", severity: "error", message: "the check stopped after 100 errors" });
  });
}

test("100 faults alone give no limit error", async () => {
  const result = await checkSource("mermaid", "classDiagram\nclass A\n" + "???\n".repeat(100), limits);
  expect(result).toHaveLength(100);
  expect(result[99]?.code).toBe("E_INPUT");
});

test("DOT reports removals as it scans and stores none for a callback", async () => {
  const { stripImageAttributes } = await import("../../src/graph/image.ts");
  let count = 0;
  const result = stripImageAttributes("image=x;".repeat(10000), () => { count += 1; });
  expect(count).toBe(10000);
  expect(result.removed).toHaveLength(0);
  expect(result.source.trim()).toBe("");
});

test("the stage keeps warning 101 until it has a second excess warning", () => {
  const signal = [{ wave: "0" }];
  const read = (length: number) => readWaveJson(JSON.stringify({ signal, ...Object.fromEntries(Object.entries(keys).slice(0, length)) })).warnings;
  expect(read(101)[100]).toContain("extra100");
  expect(read(102)[100]).toBe("2 more warnings are not shown");
});
