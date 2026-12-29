// The PDB reader of the design section "PDB source".
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { moleculeBonds } from "../../src/molecule/bonds.ts";
import { MAX_ATOMS, MAX_TEXT_CHARS } from "../../src/molecule/model.ts";
import { readPdb } from "../../src/molecule/read-pdb.ts";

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

/** One ATOM or HETATM line in the fixed columns. The element columns are absent when `element` is undefined. */
function atomLine(serial: number | string, name: string, x: number, y: number, z: number, more: { record?: string; alt?: string; residue?: string; element?: string } = {}): string {
  const fixed = (value: number): string => value.toFixed(3).padStart(8);
  const line = `${(more.record ?? "ATOM").padEnd(6)}${String(serial).padStart(5)} ${name.padEnd(4)}${more.alt ?? " "}${(more.residue ?? "ALA").padStart(3)} A   1    ${fixed(x)}${fixed(y)}${fixed(z)}  1.00  0.00`;
  return more.element === undefined ? line : `${line}          ${more.element.padStart(2)}`;
}
const conect = (...serials: (number | string)[]): string => `CONECT${serials.map((serial) => String(serial).padStart(5)).join("")}`;

describe("the PDB reader", () => {
  test("white space can pad the ATOM record name in columns 5 and 6", () => {
    const line = atomLine(1, " C  ", 1, 2, 3);
    expect(readPdb(line.replace("ATOM  ", "ATOM\t\u00a0")).atoms).toEqual(readPdb(line).atoms);
    expect(fault(() => readPdb(line.replace("ATOM  ", "ATOM X"))).code).toBe("E_INPUT");
  });

  test("the helper writes the columns of the format", () => {
    const line = atomLine(7, " CA ", 1.5, -2.25, 30, { element: "C" });
    expect(line).toBe("ATOM      7  CA  ALA A   1       1.500  -2.250  30.000  1.00  0.00           C");
    expect([line.slice(30, 38), line.slice(38, 46), line.slice(46, 54), line.slice(76, 78), line.length]).toEqual(["   1.500", "  -2.250", "  30.000", " C", 78]);
  });

  test("the peptide: the atoms, the labels, the residues and the title", () => {
    const out = readPdb(read("peptide.pdb"));
    expect(out.type).toBe("pdb");
    expect(out.title).toBe("ALANYLGLYCINE WITH A ZINC ION AND A WATER MOLECULE, WRITTEN BY HAND FOR THE CORPUS");
    expect(out.atoms.map((a) => `${a.element}:${a.label}:${a.residue}`)).toEqual([
      "N:N:ALA", "H:H:ALA", "C:CA:ALA", "C:C:ALA", "O:O:ALA", "C:CB:ALA", "N:N:GLY", "C:CA:GLY", "C:C:GLY", "O:O:GLY", "O:OXT:GLY", "Zn:ZN:ZN", "O:O:HOH",
    ]);
    expect(out.atoms[5]).toEqual({ element: "C", x: 1.988, y: -0.773, z: -1.199, label: "CB", residue: "ALA" });
    expect(out.warnings).toEqual([]);
  });

  test("the peptide: the CONECT records give two explicit bonds, and each other bond is computed", () => {
    const out = readPdb(read("peptide.pdb"));
    expect(out.explicitBonds).toEqual([[10, 11], [11, 12]]);
    const bonds = moleculeBonds(out);
    expect(bonds.explicit).toBe(2);
    expect(bonds.bonds).toEqual([[10, 11], [11, 12], [0, 1], [0, 2], [2, 3], [2, 5], [3, 4], [3, 6], [6, 7], [7, 8], [8, 9], [8, 10]]);
  });

  test("the coordinates come from the columns 31 to 54, also when the fields touch", () => {
    const out = readPdb("ATOM      1  N   ALA A   1    -123.456-234.5671234.567\n");
    expect(out.atoms).toEqual([{ element: "N", x: -123.456, y: -234.567, z: 1234.567, label: "N", residue: "ALA" }]);
    // The z value ends at column 54, also when a digit follows it. The residue name ends at column 20.
    expect(readPdb("ATOM      1  N   ALAXA   1       1.000   2.000   3.0009.99").atoms[0]).toEqual({ element: "N", x: 1, y: 2, z: 3, label: "N", residue: "ALA" });
    expect(fault(() => readPdb("ATOM      1  N   ALA A   1       1.000   2.000   3.0x0")).message).toBe('line 1: the z value "3.0x0" is not a decimal number');
    // A line of exactly 54 columns is long enough.
    expect(readPdb(atomLine(1, " C  ", 1, 2, 3).slice(0, 54)).atoms[0]).toEqual({ element: "C", x: 1, y: 2, z: 3, label: "C", residue: "ALA" });
    expect(fault(() => readPdb(atomLine(1, " C  ", 1, 2, 3).slice(0, 53)))).toEqual({ code: "E_INPUT", message: "line 1: an ATOM record needs 54 columns; the line has 53", line: 1 });
    expect(fault(() => readPdb("HETATM    1")).message).toBe("line 1: a HETATM record needs 54 columns; the line has 11");
  });

  test("the element comes from the columns 77 and 78, in each case of the letters", () => {
    expect(readPdb(atomLine(1, " X  ", 0, 0, 0, { element: "FE" })).atoms[0]!.element).toBe("Fe");
    expect(readPdb(atomLine(1, " X  ", 0, 0, 0, { element: "c" })).atoms[0]!.element).toBe("C");
    expect(readPdb(atomLine(1, " CA ", 0, 0, 0, { element: "Ca" })).atoms[0]!.element).toBe("Ca");
    expect(readPdb(`${atomLine(1, " O  ", 0, 0, 0)}           N1+`).atoms[0]!.element).toBe("N");
    // A line that ends at column 77 holds a symbol of one letter.
    expect(readPdb(`${atomLine(1, " O  ", 0, 0, 0)}          S`).atoms[0]!.element).toBe("S");
    expect(fault(() => readPdb(atomLine(1, " C  ", 0, 0, 0, { element: "C1" })))).toEqual({ code: "E_INPUT", message: 'line 1: the element "C1" in the columns 77 and 78 is not a symbol', line: 1 });
  });

  test("with blank element columns, the element comes from the atom name", () => {
    const element = (name: string, record = "ATOM", element?: string): string => readPdb(atomLine(1, name, 0, 0, 0, { record, element })).atoms[0]!.element;
    // Column 13 is a blank or a digit: the letter in column 14.
    expect(element(" CA ")).toBe("C");
    expect(element(" N  ")).toBe("N");
    expect(element("1HB ")).toBe("H");
    expect(element(" OXT")).toBe("O");
    expect(element(" CA ", "HETATM")).toBe("C");
    // Column 13 is a letter in an ATOM record: that letter.
    expect(element("HG11")).toBe("H");
    expect(element("CA  ")).toBe("C");
    expect(element("FE  ")).toBe("F");
    // Column 13 is a letter in a HETATM record: the two letters, when the table holds the symbol.
    expect(element("CA  ", "HETATM")).toBe("Ca");
    expect(element("FE  ", "HETATM")).toBe("Fe");
    expect(element("ZN  ", "HETATM")).toBe("Zn");
    expect(element("HG11", "HETATM")).toBe("Hg");
    expect(element("CX  ", "HETATM")).toBe("C");
    expect(element("C1  ", "HETATM")).toBe("C");
    expect(element("c1  ", "HETATM")).toBe("C");
    // Blank element columns count as absent.
    expect(element(" CA ", "ATOM", "  ")).toBe("C");
    expect(fault(() => element(" 1  "))).toEqual({ code: "E_INPUT", message: 'line 1: the atom name " 1  " gives no element, and the columns 77 and 78 are blank', line: 1 });
    expect(fault(() => element("    ")).code).toBe("E_INPUT");
    expect(fault(() => element("11  ")).code).toBe("E_INPUT");
  });

  test("an atom with the alternate location blank or A is kept, and each other location is dropped", () => {
    const lines = [atomLine(1, " CA ", 0, 0, 0), atomLine(2, " CB ", 1, 0, 0, { alt: "A" }), atomLine(3, " CB ", 2, 0, 0, { alt: "B" }), atomLine(4, " CB ", 3, 0, 0, { alt: "1" }), atomLine(5, " CG ", 4, 0, 0, { alt: "a" })];
    expect(readPdb(lines.join("\n")).atoms.map((a) => a.x)).toEqual([0, 1]);
    // A dropped line is not read: its bad number gives no fault.
    expect(readPdb(`${lines[0]}\n${atomLine(2, " CB ", 0, 0, 0, { alt: "B" }).replace("0.000", "x.000")}`).atoms).toHaveLength(1);
  });

  test("a blank label and a blank residue are absent", () => {
    const line = atomLine(1, "    ", 0, 0, 0, { residue: "   ", element: "C" });
    expect(readPdb(line).atoms[0]).toEqual({ element: "C", x: 0, y: 0, z: 0 });
  });

  test("the first model only is read, with one warning", () => {
    const out = readPdb(read("two-models.pdb"));
    expect(out.atoms).toHaveLength(3);
    expect(out.atoms[0]!.x).toBe(0);
    expect(out.warnings).toEqual(["line 7: the file has more than one model; the engine reads the first model only"]);
    // Three models give one warning.
    const three = ["MODEL 1", atomLine(1, " C  ", 0, 0, 0), "ENDMDL", "MODEL 2", atomLine(1, " C  ", 1, 0, 0), "ENDMDL", "MODEL 3", atomLine(1, " C  ", 2, 0, 0), "ENDMDL"];
    expect(readPdb(three.join("\n")).warnings).toEqual(["line 4: the file has more than one model; the engine reads the first model only"]);
    expect(readPdb(three.join("\n")).atoms).toHaveLength(1);
    // One model gives no warning. An atom after ENDMDL is not read, and its line is not checked.
    const one = ["MODEL 1", atomLine(1, " C  ", 0, 0, 0), "ENDMDL", atomLine(2, " C  ", 5, 0, 0), "ATOM short"];
    expect(readPdb(one.join("\n"))).toMatchObject({ warnings: [], atoms: [{ x: 0 }] });
    // A second MODEL record with no ENDMDL record before it also ends the first model.
    expect(readPdb(["MODEL 1", atomLine(1, " C  ", 0, 0, 0), "MODEL 2", atomLine(1, " C  ", 5, 0, 0)].join("\n")).atoms).toHaveLength(1);
    // A file with no MODEL record is one model.
    expect(readPdb([atomLine(1, " C  ", 0, 0, 0), atomLine(2, " C  ", 5, 0, 0)].join("\n")).atoms).toHaveLength(2);
  });

  test("END stops the reader, and ENDMDL is not END", () => {
    const lines = [atomLine(1, " C  ", 0, 0, 0), "END", atomLine(2, " C  ", 5, 0, 0), "ATOM short", conect(1, 2)];
    const out = readPdb(lines.join("\n"));
    expect(out.atoms).toHaveLength(1);
    expect(out.explicitBonds).toEqual([]);
    expect(out.warnings).toEqual([]);
    // ENDMDL does not stop the reader: the CONECT record after it is read.
    expect(readPdb([atomLine(1, " N  ", 0, 0, 0), atomLine(2, " C  ", 3, 0, 0), "ENDMDL", conect(1, 2)].join("\n")).explicitBonds).toEqual([[0, 1]]);
    expect(readPdb(`${atomLine(1, " C  ", 0, 0, 0)}\nEND   trailing blanks\n${atomLine(2, " C  ", 0, 0, 0)}`).atoms).toHaveLength(1);
  });

  test("CONECT gives one bond for each pair, the smaller position first, in a sorted list", () => {
    const atoms = [atomLine(10, " C1 ", 0, 0, 0), atomLine(20, " C2 ", 1.5, 0, 0), atomLine(30, " C3 ", 3, 0, 0), atomLine(40, " C4 ", 4.5, 0, 0), atomLine(50, " C5 ", 6, 0, 0)];
    const out = readPdb([...atoms, conect(30, 20, 40), conect(20, 30, 10), conect(10, 20), conect(50, 10, 20, 30, 40), conect(40, 40)].join("\n"));
    expect(out.explicitBonds).toEqual([[0, 1], [0, 4], [1, 2], [1, 4], [2, 3], [2, 4], [3, 4]]);
    expect(out.warnings).toEqual([]);
    expect(readPdb([...atoms, conect(10, 50, 20)].join("\n")).explicitBonds).toEqual([[0, 1], [0, 4]]);
    // A CONECT record before its atoms and a record after ENDMDL are read.
    expect(readPdb([conect(10, 20), "MODEL 1", ...atoms.slice(0, 2), "ENDMDL", conect(20, 10)].join("\n")).explicitBonds).toEqual([[0, 1]]);
    // A record with the first atom only gives no bond.
    expect(readPdb([...atoms, conect(10)].join("\n")).explicitBonds).toEqual([]);
    // The fifth field is in the columns 27 to 31, and text after column 31 is not read.
    expect(readPdb([...atoms, `${conect(10, "", "", "", 50)}   20   30`].join("\n")).explicitBonds).toEqual([[0, 4]]);
  });

  test("a serial number that names no kept atom gives one warning, and the bond is ignored", () => {
    const atoms = [atomLine(1, " C1 ", 0, 0, 0), atomLine(2, " C2 ", 1.5, 0, 0, { alt: "B" }), atomLine(3, " C3 ", 3, 0, 0)];
    const out = readPdb([...atoms, conect(1, 2, 3), conect(7, 1), conect(3, 99)].join("\n"));
    expect(out.explicitBonds).toEqual([[0, 1]]);
    expect(out.warnings).toEqual(["line 4: a CONECT record names the serial number 2, which is no atom that the engine read; the engine ignores each such bond"]);
  });

  test("two atoms with one serial number: the first atom has the number", () => {
    const out = readPdb([atomLine(1, " C1 ", 0, 0, 0), atomLine(1, " C2 ", 1.5, 0, 0), atomLine(2, " C3 ", 3, 0, 0), conect(1, 2)].join("\n"));
    expect(out.explicitBonds).toEqual([[0, 2]]);
  });

  test("a serial number that is not an integer gives an atom with no number", () => {
    const out = readPdb([atomLine("*****", " C1 ", 0, 0, 0), atomLine("", " C2 ", 1.5, 0, 0), atomLine(3, " C3 ", 3, 0, 0), conect(3, 3)].join("\n"));
    expect(out.atoms).toHaveLength(3);
    expect(out.explicitBonds).toEqual([]);
    // A blank serial number is not the number 0.
    const zero = readPdb([atomLine("", " C1 ", 0, 0, 0), atomLine(3, " C3 ", 3, 0, 0), conect(0, 3)].join("\n"));
    expect(zero.explicitBonds).toEqual([]);
    expect(zero.warnings).toHaveLength(1);
  });

  test("the faults of a CONECT record give the line", () => {
    const atom = atomLine(1, " C  ", 0, 0, 0);
    expect(fault(() => readPdb(`${atom}\nCONECT   1`))).toEqual({ code: "E_INPUT", message: "line 2: a CONECT record needs 11 columns; the line has 10", line: 2 });
    expect(fault(() => readPdb(`${atom}\n${conect(1, "x")}`))).toEqual({ code: "E_INPUT", message: 'line 2: the serial number "x" of a CONECT record is not an integer', line: 2 });
    expect(fault(() => readPdb(`${atom}\n${conect("", 1)}`))).toEqual({ code: "E_INPUT", message: 'line 2: the serial number "" of a CONECT record is not an integer', line: 2 });
    expect(fault(() => readPdb(`${atom}\n${conect(1, "1.5")}`)).code).toBe("E_INPUT");
    expect(fault(() => readPdb(`${atom}\n${conect(1, "-1")}`)).code).toBe("E_INPUT");
  });

  test("more than 16 explicit bonds for each atom reject with E_LIMIT", () => {
    // 40 atoms with a bond for each pair: 780 bonds, and the limit is 640.
    const atoms = Array.from({ length: 40 }, (_, i) => atomLine(i + 1, " C  ", i * 1.5, 0, 0));
    const records: string[] = [];
    for (let a = 1; a <= 40; a++) for (let b = a + 1; b <= 40; b += 4) records.push(conect(a, b, b + 1 <= 40 ? b + 1 : "", b + 2 <= 40 ? b + 2 : "", b + 3 <= 40 ? b + 3 : ""));
    const error = fault(() => readPdb([...atoms, ...records].join("\n")));
    expect(error.code).toBe("E_LIMIT");
    expect(error.message).toBe("the CONECT records give more than 16 bonds for each atom");
    // 33 atoms with a bond for each pair have 528 bonds: exactly 16 for each atom.
    const few = Array.from({ length: 33 }, (_, i) => atomLine(i + 1, " C  ", i * 1.5, 0, 0));
    const all: string[] = [];
    for (let a = 1; a <= 33; a++) for (let b = a + 1; b <= 33; b++) all.push(conect(a, b));
    expect(readPdb([...few, ...all].join("\n")).explicitBonds).toHaveLength(528);
  });

  test("the title joins the TITLE lines and keeps its first characters", () => {
    expect(readPdb(`TITLE     ONE\n${atomLine(1, " C  ", 0, 0, 0)}`).title).toBe("ONE");
    expect("title" in readPdb(`TITLE\nTITLE     \n${atomLine(1, " C  ", 0, 0, 0)}`)).toBe(false);
    const long = Array.from({ length: 8 }, (_, i) => `TITLE   ${i === 0 ? "  " : ` ${i + 1}`}${i === 0 ? "" : " "}${"T".repeat(59)}`);
    const title = readPdb([...long, atomLine(1, " C  ", 0, 0, 0)].join("\n")).title!;
    expect(title).toHaveLength(MAX_TEXT_CHARS);
    expect(title.startsWith(`${"T".repeat(59)} ${"T".repeat(59)} `)).toBe(true);
    // The header and each other record are not the title.
    expect("title" in readPdb(`HEADER    X\nCOMPND    Y\nTITLES    Z\n${atomLine(1, " C  ", 0, 0, 0)}`)).toBe(false);
  });

  test("an unknown element gives one warning, after the warnings of the records", () => {
    const lines = ["MODEL 1", atomLine(1, " X  ", 0, 0, 0, { element: "Xx" }), atomLine(2, " X  ", 0, 0, 0, { element: "XX" }), "ENDMDL", "MODEL 2", "ENDMDL", conect(1, 5)];
    expect(readPdb(lines.join("\n")).warnings).toEqual([
      "line 5: the file has more than one model; the engine reads the first model only",
      "line 7: a CONECT record names the serial number 5, which is no atom that the engine read; the engine ignores each such bond",
      "the element table has no symbol Xx; the atom draws with a default radius and colour",
    ]);
  });

  test("CR LF line ends, record names in lower case and other records", () => {
    const out = readPdb(`REMARK 1\r\nANISOU    1  N   ALA A   1     2406   1892   1614    198    519   -328       N\r\n${atomLine(1, " N  ", 1, 2, 3)}\r\nTER\r\natom      2  C   ALA A   1       0.000   0.000   0.000\r\nEND\r\n`);
    expect(out.atoms).toEqual([{ element: "N", x: 1, y: 2, z: 3, label: "N", residue: "ALA" }]);
  });

  test("the atom limit: the atom after the limit rejects with its line", () => {
    const line = atomLine(1, " C  ", 0, 0, 0);
    const error = fault(() => readPdb(`${line}\n`.repeat(MAX_ATOMS + 1)));
    expect(error).toEqual({ code: "E_LIMIT", message: `line ${MAX_ATOMS + 1}: the source has more than ${MAX_ATOMS} atoms`, line: MAX_ATOMS + 1 });
    expect(readPdb(`${line}\n`.repeat(MAX_ATOMS)).atoms).toHaveLength(MAX_ATOMS);
  });

  const expected = JSON.parse(read("bad/expected.json")) as Record<string, { code: string; message: string; line?: number }>;
  const bad = readdirSync(join(DIR, "bad")).filter((file) => file.endsWith(".pdb")).sort();
  test("the corpus has a bad file for each rejection", () => {
    expect(bad).toEqual(Object.keys(expected).filter((file) => file.endsWith(".pdb")).sort());
    expect(bad).toHaveLength(14);
  });
  for (const file of bad) {
    test(`bad/${file} rejects with its code, its message and its line`, () => {
      expect(fault(() => readPdb(read(`bad/${file}`)))).toEqual(expected[file]!);
    });
  }
});
