import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readVcd } from "../../src/vcd/reader.ts";
import { renderVcdSvg } from "../../src/vcd/render.ts";
import { sampleVcd, waveText } from "../../src/vcd/sample.ts";
import { rejection } from "../support/rejections.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const DIR = fileURLToPath(new URL("../corpus/vcd/", import.meta.url));
const SOURCES = readdirSync(DIR).filter((file) => file.endsWith(".vcd")).sort();
const text = (file: string): string => readFileSync(join(DIR, file), "utf8");

describe("vcd corpus", () => {
  test("the corpus has a source for the scalars, the vectors and the nested scopes", () => {
    expect(SOURCES).toEqual(["scalars.vcd", "scopes.vcd", "vectors.vcd"]);
  });

  for (const file of SOURCES) {
    test(`${file}: output is byte-exact with its expected svg and is well formed`, () => {
      const expected = readFileSync(join(DIR, file.replace(/\.vcd$/, ".expected.svg")), "utf8");
      const svg = renderVcdSvg(text(file), {}).svg;
      expect(svg).toBe(expected);
      expect(xmlErrors(svg)).toEqual([]);
    });
  }

  test("scalars.vcd: the four levels and the default window", () => {
    const dump = readVcd(text("scalars.vcd"));
    expect(dump.timescale).toEqual({ value: 1, unit: "ns" });
    expect(dump.window).toEqual({ from: 0, to: 45, step: 5 });
    expect(sampleVcd(dump).rows.map((row) => [row.name, waveText(row).wave])).toEqual([
      ["clk", "010101010"],
      ["rst_n", "0.1......"],
      ["req", "x..1.0..."],
      ["pad", "z...0.1.."],
    ]);
    expect(renderVcdSvg(text("scalars.vcd"), {}).warnings).toEqual([]);
  });

  test("vectors.vcd: the hex labels, the shared code and the warning of the real changes", () => {
    const dump = readVcd(text("vectors.vcd"));
    expect(dump.window).toEqual({ from: 0, to: 90, step: 10 });
    expect(sampleVcd(dump).rows.map((row) => ({ name: row.name, ...waveText(row) }))).toEqual([
      { name: "clk", wave: "010101010" },
      { name: "data[7:0]", wave: "==.=.=...", data: ["xx", "a5", "0x", "ff"] },
      { name: "state[3:0]", wave: "==.=.=...", data: ["0", "1", "2", "1"] },
      { name: "odd", wave: "=.=.=.=..", data: ["zz", "0f", "z0", "xx"] },
      { name: "alias[7:0]", wave: "==.=.=...", data: ["xx", "a5", "0x", "ff"] },
    ]);
    expect(renderVcdSvg(text("vectors.vcd"), {}).warnings).toEqual(["the dump holds real or string value changes; the diagram ignores them"]);
  });

  test("scopes.vcd: the nested scopes, the paths of the rows with one name and the escaped name", () => {
    const dump = readVcd(text("scopes.vcd"));
    expect(dump.scopes.map((scope) => [scope.name, scope.kind, scope.parent])).toEqual([
      ["soc", "module", undefined],
      ["cpu", "module", 0],
      ["fetch", "begin", 1],
      ["<report&log>", "task", 1],
      ["uart", "module", 0],
    ]);
    expect(dump.signals.map((signal) => signal.name)).toEqual(["top_level", "soc.clk", "soc.cpu.clk", "mode[1:0]", "valid", "n<1&2", "soc.uart.clk", "tx"]);
    expect(dump.window).toEqual({ from: 100, to: 107, step: 1 });
    const out = renderVcdSvg(text("scopes.vcd"), {});
    expect(out.svg).toContain(">n&lt;1&amp;2</text>");
    expect(out.warnings).toEqual([]);
  });

  test("the options select a window of scopes.vcd", () => {
    const out = sampleVcd(readVcd(text("scopes.vcd"), { signals: "soc.cpu.<report&log>.n<1&2,tx,mode", from: 101, to: 105, step: 2 }));
    expect(out.rows.map((row) => ({ name: row.name, ...waveText(row) }))).toEqual([
      { name: "n<1&2", wave: "==", data: ["00000000", "0000000c"] },
      { name: "tx", wave: "10" },
      { name: "mode[1:0]", wave: "==", data: ["0", "3"] },
    ]);
  });

  test("each bad source rejects with the code, the message and the position of its row", () => {
    const table = JSON.parse(text("bad/expected.json")) as Record<string, { code: string; message: string; line?: number; column?: number }>;
    const files = readdirSync(join(DIR, "bad")).filter((file) => file.endsWith(".vcd")).sort();
    expect(Object.keys(table).sort()).toEqual(files);
    expect(files).toHaveLength(20);
    for (const file of files) {
      const err = rejection(() => renderVcdSvg(text(`bad/${file}`), {}));
      const got = { code: err.code as string, message: err.message, ...(err.line === undefined ? {} : { line: err.line }), ...(err.column === undefined ? {} : { column: err.column }) };
      expect({ file, ...got }).toEqual({ file, ...table[file]! });
    }
  });
});
