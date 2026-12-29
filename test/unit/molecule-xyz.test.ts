// The XYZ reader of the design section "XYZ source", and the element table.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ELEMENT_COUNT, elementData, isKnownElement, normalizeSymbol, symbolOfNumber } from "../../src/molecule/elements.ts";
import { MAX_ATOMS, MAX_COORDINATE, MAX_LINE_CHARS, MAX_TEXT_CHARS, lineReader, parseDecimal } from "../../src/molecule/model.ts";
import { readXyz } from "../../src/molecule/read-xyz.ts";

const DIR = fileURLToPath(new URL("../corpus/molecule/", import.meta.url));
const read = (file: string): string => readFileSync(join(DIR, file), "utf8");
const fault = (run: () => unknown): { code?: string; message?: string; line?: number } => {
  try {
    run();
  } catch (error) {
    const e = error as { code: string; message: string; line?: number };
    return { code: e.code, message: e.message, ...(e.line === undefined ? {} : { line: e.line }) };
  }
  return {};
};

describe("the element table", () => {
  test("the table holds hydrogen to xenon and 18 heavier elements", () => {
    expect(ELEMENT_COUNT).toBe(72);
    for (let number = 1; number <= 54; number++) expect(symbolOfNumber(number)).toBeDefined();
    for (const symbol of ["Cs", "Ba", "La", "Ce", "Gd", "Hf", "Ta", "W", "Re", "Os", "Ir", "Pt", "Au", "Hg", "Tl", "Pb", "Bi", "U"]) expect(isKnownElement(symbol)).toBe(true);
    expect(symbolOfNumber(60)).toBeUndefined();
    expect(symbolOfNumber(0)).toBeUndefined();
  });

  test("a row gives the textbook values of carbon, oxygen and chlorine", () => {
    expect(elementData("C")).toEqual({ number: 6, symbol: "C", covalent: 0.76, display: 1.7, color: [0x90 / 255, 0x90 / 255, 0x90 / 255] });
    expect(elementData("O")).toEqual({ number: 8, symbol: "O", covalent: 0.66, display: 1.52, color: [1, 0x0d / 255, 0x0d / 255] });
    expect(elementData("Cl").color).toEqual([0x1f / 255, 0xf0 / 255, 0x1f / 255]);
    expect(symbolOfNumber(17)).toBe("Cl");
    expect(symbolOfNumber(92)).toBe("U");
  });

  test("each row has radii above 0 and a colour in the range 0 to 1", () => {
    for (let number = 1; number <= 92; number++) {
      const symbol = symbolOfNumber(number);
      if (symbol === undefined) continue;
      const data = elementData(symbol);
      expect(data.number).toBe(number);
      expect(data.covalent).toBeGreaterThan(0.2);
      expect(data.covalent).toBeLessThan(2.5);
      expect(data.display).toBeGreaterThan(1);
      expect(data.display).toBeLessThan(3.5);
      for (const value of data.color) expect(value >= 0 && value <= 1).toBe(true);
    }
  });

  test("an unknown symbol gets the default radii and the pink colour", () => {
    expect(isKnownElement("Xx")).toBe(false);
    expect(elementData("Xx")).toEqual({ number: 0, symbol: "Xx", covalent: 1.5, display: 2, color: [1, 0x14 / 255, 0x93 / 255] });
  });

  test("a symbol gets its usual form", () => {
    expect(normalizeSymbol("CL")).toBe("Cl");
    expect(normalizeSymbol("cl")).toBe("Cl");
    expect(normalizeSymbol("h")).toBe("H");
    expect(normalizeSymbol("UUO")).toBe("Uuo");
  });
});

describe("the shared helpers of the readers", () => {
  test("a decimal number has an optional sign, fraction and exponent", () => {
    expect(parseDecimal("1")).toBe(1);
    expect(parseDecimal("-1.5")).toBe(-1.5);
    expect(parseDecimal("+.5")).toBe(0.5);
    expect(parseDecimal("2.")).toBe(2);
    expect(parseDecimal("1e3")).toBe(1000);
    expect(parseDecimal("1.5E-2")).toBe(0.015);
    for (const bad of ["", "nan", "inf", "Infinity", "0x10", "1e", "1.2.3", "--1", ".", "1 ", " 1", "1e400", "1d3", "e5"]) expect(parseDecimal(bad)).toBeUndefined();
  });

  test("the line reader gives each line one time, with no line end", () => {
    const lines = lineReader("a\r\nb\n\nc");
    expect(lines.line).toBe(0);
    expect([lines.next(), lines.line]).toEqual(["a", 1]);
    expect([lines.next(), lines.line]).toEqual(["b", 2]);
    expect([lines.next(), lines.line]).toEqual(["", 3]);
    expect([lines.next(), lines.line]).toEqual(["c", 4]);
    expect(lines.next()).toBeUndefined();
    expect(lines.line).toBe(4);
    expect(lineReader("").next()).toBeUndefined();
    const end = lineReader("a\n");
    end.next();
    expect(end.next()).toBeUndefined();
  });

  test("a line of the limit passes and a longer line rejects with its number", () => {
    expect(lineReader("x".repeat(MAX_LINE_CHARS)).next()).toHaveLength(MAX_LINE_CHARS);
    expect(lineReader("x".repeat(MAX_LINE_CHARS) + "\r\n").next()).toHaveLength(MAX_LINE_CHARS);
    expect(fault(() => lineReader("a\n" + "x".repeat(MAX_LINE_CHARS + 1)).next())).toEqual({});
    const lines = lineReader("a\n" + "x".repeat(MAX_LINE_CHARS + 1) + "\nb");
    lines.next();
    expect(fault(() => lines.next())).toEqual({ code: "E_LIMIT", message: "line 2 has more than 1024 characters", line: 2 });
  });
});

describe("the XYZ reader", () => {
  test("Unicode white space separates fields and can surround the atom line", () => {
    expect(readXyz("1\nTitle\n\ufeffH\u00a00\u20031\u202f2\u3000").atoms).toEqual([{ element: "H", x: 0, y: 1, z: 2 }]);
    expect(fault(() => readXyz("1\nTitle\nH\u200b0 1 2")).code).toBe("E_INPUT");
  });

  test("water: three atoms, the comment as the title and no warning", () => {
    expect(readXyz(read("water.xyz"))).toEqual({
      type: "xyz",
      title: "water",
      atoms: [
        { element: "O", x: 0, y: 0, z: 0.1173 },
        { element: "H", x: 0, y: 0.7572, z: -0.4692 },
        { element: "H", x: 0, y: -0.7572, z: -0.4692 },
      ],
      explicitBonds: [],
      warnings: [],
    });
  });

  test("methane and benzene have the atoms of their count", () => {
    expect(readXyz(read("methane.xyz")).atoms.map((a) => a.element).join("")).toBe("CHHHH");
    const benzene = readXyz(read("benzene.xyz"));
    expect(benzene.atoms).toHaveLength(12);
    expect(benzene.atoms[7]).toEqual({ element: "H", x: 1.2405, y: 2.1486, z: 0 });
  });

  test("an atomic number, a symbol in lower case, CR LF line ends and further columns", () => {
    const out = readXyz(read("frames.xyz"));
    expect(out.atoms).toEqual([
      { element: "H", x: 0, y: 0, z: 0 },
      { element: "Cl", x: 1.275, y: 0, z: 0 },
    ]);
    expect(out.title).toBe("hydrogen chloride, by atomic number; a second frame follows");
  });

  test("only the first frame is read, with one warning that gives the line", () => {
    expect(readXyz(read("frames.xyz")).warnings).toEqual(["line 6: the source has text after the first frame; the engine reads the first frame only"]);
    expect(readXyz("1\n\nH 0 0 0\n\n \n\t\n").warnings).toEqual([]);
    expect(readXyz("1\n\nH 0 0 0\nx\ny\nz\n").warnings).toHaveLength(1);
  });

  test("a blank comment gives no title, and a long comment keeps its first characters", () => {
    expect("title" in readXyz("1\n  \nH 0 0 0\n")).toBe(false);
    expect(readXyz(`1\n  ${"t".repeat(MAX_TEXT_CHARS + 40)}\nH 0 0 0\n`).title).toBe("t".repeat(MAX_TEXT_CHARS));
    expect(readXyz(`1\n${"t".repeat(MAX_TEXT_CHARS)}\nH 0 0 0\n`).title).toHaveLength(MAX_TEXT_CHARS);
  });

  test("an unknown symbol gives one warning for each symbol", () => {
    const out = readXyz("4\n\nXx 0 0 0\nxx 1 0 0\nQ 2 0 0\nH 3 0 0\n");
    expect(out.atoms.map((a) => a.element)).toEqual(["Xx", "Xx", "Q", "H"]);
    expect(out.warnings).toEqual([
      "the element table has no symbol Xx; the atom draws with a default radius and colour",
      "the element table has no symbol Q; the atom draws with a default radius and colour",
    ]);
  });

  test("a count with text after it rejects, and a symbol has one to three letters", () => {
    expect(fault(() => readXyz("3 atoms\n\nH 0 0 0\n"))).toEqual({ code: "E_INPUT", message: 'line 1: the atom count "3 atoms" is not an integer', line: 1 });
    expect(readXyz("1\n\nUUO 0 0 0\n").atoms[0]!.element).toBe("Uuo");
    expect(fault(() => readXyz("1\n\nUuoo 0 0 0\n")).message).toBe('line 3: "Uuoo" is not an element symbol or an atomic number');
    expect(fault(() => readXyz("1\n\n1x 0 0 0\n")).message).toBe('line 3: "1x" is not an element symbol or an atomic number');
  });

  test("the count of line 1 can have blanks around it, and tabs divide the fields", () => {
    expect(readXyz("  2 \t\nc\n\tH\t0\t0\t0\nH 0 0 0.74   \n").atoms).toHaveLength(2);
  });

  test("the limits: the atom count and the coordinate at the limit pass", () => {
    expect(readXyz(`1\n\nH ${MAX_COORDINATE} -${MAX_COORDINATE} 0\n`).atoms[0]).toEqual({ element: "H", x: MAX_COORDINATE, y: -MAX_COORDINATE, z: 0 });
    expect(fault(() => readXyz(`${MAX_ATOMS}\n\nH 0 0 0\n`))).toEqual({ code: "E_INPUT", message: `line 4: the atom count is ${MAX_ATOMS}, but the source has 1 atom lines`, line: 4 });
    expect(fault(() => readXyz(`1\n\nH 0 0 -${MAX_COORDINATE + 1}\n`)).code).toBe("E_LIMIT");
  });

  const expected = JSON.parse(read("bad/expected.json")) as Record<string, { code: string; message: string; line?: number }>;
  const bad = readdirSync(join(DIR, "bad")).filter((file) => file.endsWith(".xyz")).sort();
  test("the corpus has a bad file for each rejection", () => {
    expect(bad).toEqual(Object.keys(expected).filter((file) => file.endsWith(".xyz")).sort());
    expect(bad).toHaveLength(14);
  });
  for (const file of bad) {
    test(`bad/${file} rejects with its code, its message and its line`, () => {
      expect(fault(() => readXyz(read(`bad/${file}`)))).toEqual(expected[file]!);
    });
  }
});
