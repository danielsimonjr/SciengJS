// The CIF reader of the design section "CIF source": the tokenizer, the items, the loops and the atom sites.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { moleculeBonds } from "../../src/molecule/bonds.ts";
import { MAX_ATOMS, MAX_TEXT_CHARS } from "../../src/molecule/model.ts";
import { MAX_CIF_LOOP_COLUMNS, MAX_CIF_LOOP_ROWS, MAX_CIF_TEXT_CHARS, cifTokens, parseCifNumber, readCif } from "../../src/molecule/read-cif.ts";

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
const tokens = (source: string): string[] => [...cifTokens(source)].map((token) => `${token.kind}:${token.text}@${token.line}`);
const SYMMETRY = "the file has a space group other than P 1 or a list of symmetry operations; the engine applies no symmetry operation and draws only the atoms that the file lists";
const CELL = "_cell_length_a 4\n_cell_length_b 5\n_cell_length_c 6\n";
const SITES = "loop_\n_atom_site_label\n_atom_site_fract_x\n_atom_site_fract_y\n_atom_site_fract_z\n";
const one = (more = "", sites = "C1 0 0 0\n"): string => `data_x\n${CELL}${more}${SITES}${sites}`;

describe("the limits of the CIF reader", () => {
  test("the constants of the design", () => {
    expect([MAX_CIF_LOOP_ROWS, MAX_CIF_LOOP_COLUMNS, MAX_CIF_TEXT_CHARS]).toEqual([100000, 64, 65536]);
    expect(MAX_CIF_LOOP_ROWS).toBe(MAX_ATOMS);
  });
});

describe("the CIF tokenizer", () => {
  test("a block header, tags, the word loop_ and bare values, with their lines", () => {
    expect(tokens("data_NaCl\n_cell_length_a 5.64\nloop_\n _a _b\n 1 2\n")).toEqual(["data:NaCl@1", "tag:_cell_length_a@2", "value:5.64@2", "loop:@3", "tag:_a@4", "tag:_b@4", "value:1@5", "value:2@5"]);
  });

  test("a tag and a reserved word are read without regard to the case", () => {
    expect(tokens("DATA_Ab\n_Cell_Length_A 1\nLOOP_\nLoop_")).toEqual(["data:Ab@1", "tag:_cell_length_a@2", "value:1@2", "loop:@3", "loop:@4"]);
  });

  test("blanks, tabs and CR LF divide the tokens", () => {
    expect(tokens("data_x\r\n\t_a\t 1 \r\n  _b   2\r\n")).toEqual(["data:x@1", "tag:_a@2", "value:1@2", "tag:_b@3", "value:2@3"]);
  });

  test("a # at the start of a token starts a comment, and a # inside a word does not", () => {
    expect(tokens("# first\ndata_x # the block\n_a 1#2 #3\n_b x # y")).toEqual(["data:x@2", "tag:_a@3", "value:1#2@3", "tag:_b@4", "value:x@4"]);
  });

  test("a string in single quotes or in double quotes keeps its blanks and its # sign", () => {
    expect(tokens(`data_x\n_a 'F m -3 m'\n_b "a # b"\n_c ''\n_d "it's"`)).toEqual(["data:x@1", "tag:_a@2", "string:F m -3 m@2", "tag:_b@3", "string:a # b@3", "tag:_c@4", "string:@4", "tag:_d@5", "string:it's@5"]);
  });

  test("a quote closes a string only when whitespace or the end of the line follows it", () => {
    expect(tokens(`data_x\n_a 'it's a 'b' c' 'd'\n_e "a"b" "c"`)).toEqual(["data:x@1", "tag:_a@2", "string:it's a 'b@2", "value:c'@2", "string:d@2", "tag:_e@3", 'string:a"b@3', "string:c@3"]);
    expect(tokens("data_x\n_a 'a'\t'b'")).toEqual(["data:x@1", "tag:_a@2", "string:a@2", "string:b@2"]);
  });

  test("a quoted text that looks like a tag, a header or a placeholder is a string", () => {
    expect(tokens(`data_x\n_a '_b'\n_c 'loop_'\n_d "data_y"\n_e '?'\n_f ?\n_g .`)).toEqual(["data:x@1", "tag:_a@2", "string:_b@2", "tag:_c@3", "string:loop_@3", "tag:_d@4", "string:data_y@4", "tag:_e@5", "string:?@5", "tag:_f@6", "value:?@6", "tag:_g@7", "value:.@7"]);
  });

  test("a text field starts with ; in the first column and ends at the next line that starts with ;", () => {
    const source = "data_x\n_a\n;first line\n second ; line\n_not_a_tag 'x\n;\n_b 1\n";
    expect(tokens(source)).toEqual(["data:x@1", "tag:_a@2", "string:first line\n second ; line\n_not_a_tag 'x@3", "tag:_b@7", "value:1@7"]);
    // A ; that is not in the first column is a bare value. Tokens can follow the end of a text field on its line.
    expect(tokens("data_x\n_a ;b\n_c\n;\nt\n; _d 2\n")).toEqual(["data:x@1", "tag:_a@2", "value:;b@2", "tag:_c@3", "string:\nt@4", "tag:_d@6", "value:2@6"]);
    expect(tokens("data_x\n_a\n;\n;\n")).toEqual(["data:x@1", "tag:_a@2", "string:@3"]);
    expect(tokens("data_x\n_a\n ;b\n_c 1")).toEqual(["data:x@1", "tag:_a@2", "value:;b@3", "tag:_c@4", "value:1@4"]);
  });

  test("a text field of the limit passes, and a longer field rejects with the line of its start", () => {
    const body = (chars: number): string => `data_x\n_a\n;${"t".repeat(1000)}\n${("t".repeat(999) + "\n").repeat(Math.floor((chars - 1000) / 1000))}${"t".repeat(((chars - 1000) % 1000) - 1)}\n;\n`;
    const longest = [...cifTokens(body(MAX_CIF_TEXT_CHARS))][2]!;
    expect(longest.text).toHaveLength(MAX_CIF_TEXT_CHARS);
    expect(fault(() => [...cifTokens(body(MAX_CIF_TEXT_CHARS + 1))])).toEqual({ code: "E_LIMIT", message: "line 3: a text field has more than 65536 characters", line: 3 });
  });

  test("a string with no end and a text field with no end reject with the line of the start", () => {
    expect(fault(() => tokens("data_x\n_a 'open\n_b 1"))).toEqual({ code: "E_INPUT", message: "line 2: a string in quotes has no end on its line", line: 2 });
    expect(fault(() => tokens('data_x\n_a "open\'')).line).toBe(2);
    expect(fault(() => tokens("data_x\n_a 'open'x")).code).toBe("E_INPUT");
    expect(fault(() => tokens("data_x\n_a\n;open\nmore\n"))).toEqual({ code: "E_INPUT", message: "line 3: a text field has no end", line: 3 });
  });

  test("a save frame, global_ and stop_ reject with E_UNSUPPORTED", () => {
    expect(fault(() => tokens("data_x\nsave_frame\n"))).toEqual({ code: "E_UNSUPPORTED", message: "line 2: a CIF save frame is not supported", line: 2 });
    expect(fault(() => tokens("data_x\nSAVE_\n")).code).toBe("E_UNSUPPORTED");
    expect(fault(() => tokens("global_\n"))).toEqual({ code: "E_UNSUPPORTED", message: "line 1: the CIF word global_ is not supported", line: 1 });
    expect(fault(() => tokens("data_x\nloop_ _a 1 stop_\n"))).toEqual({ code: "E_UNSUPPORTED", message: "line 2: the CIF word stop_ is not supported", line: 2 });
    // A longer word is a bare value.
    expect(tokens("data_x\n_a global_x\n_b stop_it\n_c loop_x")).toEqual(["data:x@1", "tag:_a@2", "value:global_x@2", "tag:_b@3", "value:stop_it@3", "tag:_c@4", "value:loop_x@4"]);
  });
});

describe("a CIF number", () => {
  test("a decimal number, with an optional uncertainty in parentheses", () => {
    expect(parseCifNumber("5.4307(2)")).toBe(5.4307);
    expect(parseCifNumber("90")).toBe(90);
    expect(parseCifNumber("-0.25(13)")).toBe(-0.25);
    expect(parseCifNumber("1.5e1(3)")).toBe(15);
    expect(parseCifNumber(".5")).toBe(0.5);
    expect(parseCifNumber("+3.")).toBe(3);
    for (const bad of ["", "?", ".", "5.4(2", "5.4()", "5.4(a)", "5.4(2)x", "(2)", "5.4 (2)", "nan", "1e999", "five", "5.4(2)(3)"]) expect(parseCifNumber(bad)).toBeUndefined();
  });
});

describe("the CIF reader", () => {
  test("sodium chloride: the cell, the two listed atoms and the symmetry warning", () => {
    const out = readCif(read("nacl.cif"));
    expect(out.type).toBe("cif");
    expect(out.title).toBe("NaCl");
    expect(out.cell).toEqual({ a: 5.6402, b: 5.6402, c: 5.6402, alpha: 90, beta: 90, gamma: 90, vectors: [[5.6402, 0, 0], [0, 5.6402, 0], [0, 0, 5.6402]] });
    expect(out.atoms).toEqual([
      { element: "Na", x: 0, y: 0, z: 0, label: "Na1" },
      { element: "Cl", x: 2.8201, y: 2.8201, z: 2.8201, label: "Cl1" },
    ]);
    expect(out.explicitBonds).toEqual([]);
    expect(out.warnings).toEqual([SYMMETRY]);
  });

  test("sodium chloride in P 1: eight atoms, twelve bonds and no warning", () => {
    const out = readCif(read("nacl-p1.cif"));
    expect(out.title).toBe("NaCl_full_cell");
    expect(out.atoms.map((a) => a.element).join(" ")).toBe("Na Na Na Na Cl Cl Cl Cl");
    expect(out.atoms[1]).toEqual({ element: "Na", x: 2.8201, y: 2.8201, z: 0, label: "Na2" });
    expect(out.warnings).toEqual([]);
    expect(moleculeBonds(out).bonds).toHaveLength(12);
  });

  test("diamond: a text field, a second block with one warning, and the symmetry warning", () => {
    const out = readCif(read("diamond.cif"));
    expect(out.title).toBe("diamond");
    expect(out.cell!.a).toBe(3.56679);
    expect(out.atoms).toHaveLength(2);
    expect(out.atoms[1]!.label).toBe("C2");
    expect(out.atoms[1]!.x).toBeCloseTo(0.8916975, 10);
    expect(out.warnings).toEqual(["line 29: the file has a second data block; the engine reads the first block only", SYMMETRY]);
    expect(moleculeBonds(out).bonds).toEqual([[0, 1]]);
  });

  test("a monoclinic cell: the positions of the cell matrix, and the element of each site", () => {
    const out = readCif(read("monoclinic.cif"));
    expect(out.atoms.map((a) => `${a.element}:${a.label}`)).toEqual(["C:C1", "O:O1", "O:OW", "H:H1", "H:H2"]);
    // beta = 105: the axis c is (8 cos(105), 0, 8 sin(105)) = (-2.070552, 0, 7.727407).
    // C1 at (0.25, 0.25, 0.25): x = 1.5 - 0.517638 = 0.982362, y = 1.75, z = 1.931852.
    expect(out.atoms[0]!.x).toBeCloseTo(0.982362, 5);
    expect(out.atoms[0]!.y).toBeCloseTo(1.75, 10);
    expect(out.atoms[0]!.z).toBeCloseTo(1.931852, 5);
    // OW at (0.75, 0.75, 0.5): x = 4.5 - 1.035276 = 3.464724, y = 5.25, z = 3.863703.
    expect(out.atoms[2]!.x).toBeCloseTo(3.464724, 5);
    expect(out.atoms[2]!.z).toBeCloseTo(3.863703, 5);
    expect(out.cell).toMatchObject({ a: 6, b: 7, c: 8, alpha: 90, beta: 105, gamma: 90 });
    expect(out.warnings).toEqual([]);
    expect(moleculeBonds(out).bonds).toEqual([[0, 1], [2, 3], [2, 4]]);
  });

  test("Cartesian positions need no cell", () => {
    const out = readCif(read("cartesian.cif"));
    expect(out).toEqual({
      type: "cif",
      title: "water",
      atoms: [
        { element: "O", x: 0, y: 0, z: 0.1173, label: "O1" },
        { element: "H", x: 0, y: 0.7572, z: -0.4692, label: "H1" },
        { element: "H", x: 0, y: -0.7572, z: -0.4692, label: "H2" },
      ],
      explicitBonds: [],
      warnings: [],
    });
  });

  test("a loop with fractional and Cartesian positions uses the fractional positions", () => {
    const source = `data_x\n${CELL}loop_\n_atom_site_label\n_atom_site_Cartn_x\n_atom_site_Cartn_y\n_atom_site_Cartn_z\n_atom_site_fract_x\n_atom_site_fract_y\n_atom_site_fract_z\nC1 9 9 9 0.5 0.5 0.5\n`;
    expect(readCif(source).atoms[0]).toEqual({ element: "C", x: 2, y: 2.5, z: 3, label: "C1" });
  });

  test("Cartesian positions with a cell keep the cell for the drawing", () => {
    const source = `data_x\n${CELL}loop_\n_atom_site_label\n_atom_site_Cartn_x\n_atom_site_Cartn_y\n_atom_site_Cartn_z\nC1 1 2 3\n`;
    const out = readCif(source);
    expect(out.atoms[0]).toEqual({ element: "C", x: 1, y: 2, z: 3, label: "C1" });
    expect(out.cell!.vectors).toEqual([[4, 0, 0], [0, 5, 0], [0, 0, 6]]);
  });

  test("an angle that the file does not give is 90 degrees", () => {
    expect(readCif(one("_cell_angle_gamma 120\n")).cell).toMatchObject({ alpha: 90, beta: 90, gamma: 120 });
    expect(readCif(one()).cell).toMatchObject({ alpha: 90, beta: 90, gamma: 90 });
    expect(readCif(one("_cell_angle_alpha ?\n_cell_angle_beta .\n")).cell).toMatchObject({ alpha: 90, beta: 90 });
  });

  test("the element: the letters at the start of the type symbol, or of the label", () => {
    const element = (symbol: string, label: string): string => readCif(`data_x\n${CELL}loop_\n_atom_site_type_symbol\n_atom_site_label\n_atom_site_fract_x\n_atom_site_fract_y\n_atom_site_fract_z\n${symbol} ${label} 0 0 0\n`).atoms[0]!.element;
    expect(element("Fe3+", "X1")).toBe("Fe");
    expect(element("O2-", "X1")).toBe("O");
    expect(element("CL", "X1")).toBe("Cl");
    expect(element("?", "Na1")).toBe("Na");
    expect(element(".", "C12")).toBe("C");
    expect(element("'?'", "N1")).toBe("N");
    // Two letters that are no symbol of the table: the first letter, when the table holds it.
    expect(element("?", "OW")).toBe("O");
    expect(element("?", "HA")).toBe("H");
    expect(element("?", "CA")).toBe("Ca");
    expect(element("Cx", "X1")).toBe("C");
    // No letter of the two is a symbol: an unknown element of the two letters.
    expect(element("Qx", "X1")).toBe("Qx");
    expect(element("q", "X1")).toBe("Q");
    expect(element("D", "X1")).toBe("D");
    expect(element("Wat", "X1")).toBe("W");
    expect(element("Nax", "X1")).toBe("Na");
  });

  test("a loop with a type symbol and no label, and a long label", () => {
    const out = readCif(`data_x\n${CELL}loop_\n_atom_site_type_symbol\n_atom_site_fract_x\n_atom_site_fract_y\n_atom_site_fract_z\nSi 0 0 0\n`);
    expect(out.atoms).toEqual([{ element: "Si", x: 0, y: 0, z: 0 }]);
    const long = readCif(one("", `C${"1".repeat(300)} 0 0 0\n`));
    expect(long.atoms[0]!.label).toBe(`C${"1".repeat(MAX_TEXT_CHARS - 1)}`);
    expect(readCif(`data_${"n".repeat(300)}\n${CELL}${SITES}C 0 0 0\n`).title).toHaveLength(MAX_TEXT_CHARS);
    expect("title" in readCif(`data_\n${CELL}${SITES}C 0 0 0\n`)).toBe(false);
    // A placeholder in quotes is a text. An empty label is absent.
    expect(readCif(one("", "'.' 0 0 0\n").replace("_atom_site_label\n", "_atom_site_label\n_atom_site_type_symbol\n").replace("'.' 0", "'.' C 0")).atoms[0]).toEqual({ element: "C", x: 0, y: 0, z: 0, label: "." });
    const empty = readCif(one("", "'' 0 0 0\n").replace("_atom_site_label\n", "_atom_site_label\n_atom_site_type_symbol\n").replace("'' 0", "'' C 0")).atoms[0]!;
    expect("label" in empty).toBe(false);
    expect("cell" in readCif(read("cartesian.cif"))).toBe(false);
  });

  test("a number with an uncertainty, in a cell item and in a position", () => {
    const out = readCif("data_x\n_cell_length_a 4.00(1)\n_cell_length_b 5.0(2)\n_cell_length_c 6(1)\n_cell_angle_beta 90.00(3)\n" + SITES + "C1 0.2500(4) 0.5(1) 0.75(12)\n");
    expect(out.atoms[0]).toEqual({ element: "C", x: 1, y: 2.5, z: 4.5, label: "C1" });
  });

  test("the symmetry warning: a space group name, a group number or an operation", () => {
    const warnings = (more: string): string[] => readCif(one(more)).warnings;
    expect(warnings("")).toEqual([]);
    for (const name of ["'P 1'", "P1", "'p 1'", '"P  1"', "?", "."]) expect(warnings(`_symmetry_space_group_name_H-M ${name}\n`)).toEqual([]);
    for (const name of ["'P -1'", "'P 21/c'", "'F m -3 m'", "P11", "'P 1 1 1'"]) expect(warnings(`_symmetry_space_group_name_H-M ${name}\n`)).toEqual([SYMMETRY]);
    expect(warnings("_space_group_name_H-M_alt 'P 21'\n")).toEqual([SYMMETRY]);
    expect(warnings("_space_group_name_H-M_alt '?'\n")).toEqual([SYMMETRY]);
    expect(warnings("_space_group_name_H-M_alt 'P 1'\n")).toEqual([]);
    expect(warnings("_symmetry_Int_Tables_number 2\n")).toEqual([SYMMETRY]);
    expect(warnings("_symmetry_Int_Tables_number 1\n")).toEqual([]);
    expect(warnings("_space_group_IT_number 14\n")).toEqual([SYMMETRY]);
    expect(warnings("_space_group_IT_number 1\n_symmetry_Int_Tables_number ?\n")).toEqual([]);
    expect(warnings("loop_\n_symmetry_equiv_pos_as_xyz\n'x, y, z'\n")).toEqual([]);
    expect(warnings("loop_\n_symmetry_equiv_pos_as_xyz\nX,Y,Z\n")).toEqual([]);
    expect(warnings("loop_\n_symmetry_equiv_pos_as_xyz\n'x,y,z'\n'-x,-y,-z'\n")).toEqual([SYMMETRY]);
    expect(warnings("loop_\n_symmetry_equiv_pos_site_id\n_symmetry_equiv_pos_as_xyz\n1 'x,y,z'\n2 'x,-y,z'\n")).toEqual([SYMMETRY]);
    expect(warnings("loop_\n_space_group_symop_id\n_space_group_symop_operation_xyz\n1 'x,y,z'\n")).toEqual([]);
    expect(warnings("loop_\n_space_group_symop_operation_xyz\n'-x,y,-z'\n")).toEqual([SYMMETRY]);
    expect(warnings("_space_group_symop_operation_xyz '-x,y,-z'\n")).toEqual([SYMMETRY]);
    // Each cause together gives one warning.
    expect(warnings("_symmetry_space_group_name_H-M 'P -1'\n_symmetry_Int_Tables_number 2\nloop_\n_symmetry_equiv_pos_as_xyz\n'x,y,z'\n'-x,-y,-z'\n")).toEqual([SYMMETRY]);
  });

  test("an unknown element gives a warning after the symmetry warning", () => {
    expect(readCif(one("_symmetry_Int_Tables_number 2\n", "Qx1 0 0 0\n")).warnings).toEqual([SYMMETRY, "the element table has no symbol Qx; the atom draws with a default radius and colour"]);
  });

  test("the items of a second block are not read, and text before the second block is", () => {
    const out = readCif(`${one()}data_y\n_cell_length_a zero\nloop_\n`);
    expect(out.warnings).toEqual(["line 11: the file has a second data block; the engine reads the first block only"]);
    expect(out.cell!.a).toBe(4);
    // Three blocks give one warning.
    expect(readCif(`${one()}data_y\ndata_z\n`).warnings).toHaveLength(1);
  });

  test("other items, other loops and comments are read and ignored", () => {
    const source = `# header\ndata_x\n_journal_year 2026\n${CELL}loop_\n_refln_index_h\n_refln_index_k\n1 2\n3 4\n_exptl_crystal_colour 'colourless' # comment\n${SITES}C1 0 0 0\n_trailing_item 1\n`;
    expect(readCif(source).atoms).toHaveLength(1);
  });

  test("a loop of the row limit passes, and one more row rejects with its line", () => {
    const rows = (count: number): string => `data_x\nloop_\n_atom_site_label\n_atom_site_Cartn_x\n_atom_site_Cartn_y\n_atom_site_Cartn_z\n${"C 1 2 3\n".repeat(count)}`;
    expect(readCif(rows(MAX_CIF_LOOP_ROWS)).atoms).toHaveLength(MAX_CIF_LOOP_ROWS);
    expect(fault(() => readCif(rows(MAX_CIF_LOOP_ROWS + 1)))).toEqual({ code: "E_LIMIT", message: `line ${MAX_CIF_LOOP_ROWS + 7}: a loop has more than ${MAX_CIF_LOOP_ROWS} rows`, line: MAX_CIF_LOOP_ROWS + 7 });
    // The limit holds for a loop that the reader does not keep.
    expect(fault(() => readCif(`data_x\nloop_\n_refln_index_h\n${"1\n".repeat(MAX_CIF_LOOP_ROWS + 1)}`)).code).toBe("E_LIMIT");
  });

  test("a loop of 64 columns passes", () => {
    const tags = Array.from({ length: MAX_CIF_LOOP_COLUMNS }, (_, i) => `_column_${i}\n`).join("");
    expect(readCif(`data_x\n${CELL}loop_\n${tags}${"1 ".repeat(MAX_CIF_LOOP_COLUMNS)}\n${SITES}C1 0 0 0\n`).atoms).toHaveLength(1);
  });

  test("the faults of the items and of the loops give the line", () => {
    expect(fault(() => readCif(`${one()}_last`))).toEqual({ code: "E_INPUT", message: "line 11: the tag _last has no value", line: 11 });
    expect(fault(() => readCif(`${one()}_x 1 2\n`))).toEqual({ code: "E_INPUT", message: 'line 11: the value "2" has no tag', line: 11 });
    expect(fault(() => readCif(`${one()}loop_\n`))).toEqual({ code: "E_INPUT", message: "line 11: a loop has no tag", line: 11 });
    expect(fault(() => readCif(`${one()}loop_\nloop_\n_a\n1\n`)).message).toBe("line 11: a loop has no tag");
    expect(fault(() => readCif(`${one()}_a\nloop_\n1\n`)).message).toBe("line 11: the tag _a has no value");
    expect(fault(() => readCif(`${one()}_a\nloop_\n_b\n1\n`)).message).toBe("line 11: the tag _a has no value");
  });

  test("the faults of Cartesian positions", () => {
    const cartn = (tags: string, row: string): string => `data_x\nloop_\n_atom_site_label\n${tags}${row}\n`;
    expect(fault(() => readCif(cartn("_atom_site_Cartn_x\n_atom_site_Cartn_y\n", "C1 0 0"))).message).toBe("line 2: the loop of atom sites has no position: it needs the three fract tags or the three Cartn tags");
    expect(fault(() => readCif(cartn("_atom_site_Cartn_x\n_atom_site_Cartn_y\n_atom_site_Cartn_z\n", "C1 0 1,5 0"))).message).toBe('line 7: the value "1,5" of _atom_site_Cartn_y is not a number');
    expect(fault(() => readCif(cartn("_atom_site_cartn_x\n_atom_site_cartn_y\n_atom_site_cartn_z\n", "C1 bad 0 0"))).message).toBe('line 7: the value "bad" of _atom_site_Cartn_x is not a number');
    expect(fault(() => readCif(cartn("_atom_site_Cartn_x\n_atom_site_Cartn_y\n_atom_site_Cartn_z\n", "C1 0 0 -200000")))).toEqual({ code: "E_LIMIT", message: "line 7: the position of the atom site is over the limit of 100000", line: 7 });
    expect(readCif(cartn("_atom_site_Cartn_x\n_atom_site_Cartn_y\n_atom_site_Cartn_z\n", "C1 0 0 -100000")).atoms[0]!.z).toBe(-100000);
  });

  test("the faults of the cell give the line of the item", () => {
    expect(fault(() => readCif(one("_cell_angle_alpha 0\n")))).toEqual({ code: "E_INPUT", message: "line 5: the cell angle alpha must be above 0 and under 180 degrees", line: 5 });
    expect(fault(() => readCif(one("_cell_angle_beta 180\n"))).message).toBe("line 5: the cell angle beta must be above 0 and under 180 degrees");
    expect(fault(() => readCif(one("_cell_angle_gamma -90\n"))).message).toBe("line 5: the cell angle gamma must be above 0 and under 180 degrees");
    expect(fault(() => readCif(one("_cell_angle_gamma ninety\n"))).message).toBe('line 5: the value "ninety" of _cell_angle_gamma is not a number');
    expect(fault(() => readCif(one().replace("_cell_length_c 6", "_cell_length_c -6")))).toEqual({ code: "E_INPUT", message: "line 4: the cell length c must be above 0", line: 4 });
    expect(fault(() => readCif(one().replace("_cell_length_a 4", "_cell_length_a ?"))).message).toBe("line 10: fractional positions need the three cell lengths");
  });

  test("the faults of an atom site give the line of the value, or the line of the row", () => {
    expect(fault(() => readCif(one("", "C1 0 0 0\nC2 0.5 x 0.5\n")))).toEqual({ code: "E_INPUT", message: 'line 11: the value "x" of _atom_site_fract_y is not a number', line: 11 });
    expect(fault(() => readCif(one("", "C1 0 0\n 0\nC2 0.5 0.5\n .\n")))).toEqual({ code: "E_INPUT", message: 'line 13: the value "." of _atom_site_fract_z is not a number', line: 13 });
    expect(fault(() => readCif(one("", "'12' 0 0 0\n"))).message).toBe('line 10: the atom site "12" gives no element');
    expect(fault(() => readCif(one("", "? 0 0 0\n"))).message).toBe("line 10: the atom site has no type symbol and no label");
  });

  const expected = JSON.parse(read("bad/expected.json")) as Record<string, { code: string; message: string; line?: number }>;
  const bad = readdirSync(join(DIR, "bad")).filter((file) => file.endsWith(".cif")).sort();
  test("the corpus has a bad file for each rejection", () => {
    expect(bad).toEqual(Object.keys(expected).filter((file) => file.endsWith(".cif")).sort());
    expect(bad).toHaveLength(29);
  });
  for (const file of bad) {
    test(`bad/${file} rejects with its code, its message and its line`, () => {
      expect(fault(() => readCif(read(`bad/${file}`)))).toEqual(expected[file]!);
    });
  }
});
