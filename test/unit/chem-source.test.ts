import { describe, expect, test } from "bun:test";
import {
  checkChemGraph,
  checkMolfile,
  checkSmiles,
  MAX_ATOM_BONDS,
  MAX_CHEM_ATOMS,
  MAX_CHEM_RINGS,
  MAX_SMILES_CHARS,
  rejectControlChars,
  trimBlanks,
  type ChemBond,
} from "../../src/chem/source.ts";
import { MAX_NESTING } from "../../src/nesting.ts";
import { rejection } from "../support/rejections.ts";

const ATOM = "    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0";

/** A V2000 Molfile of carbon atoms with the given bonds (one-based atom numbers). */
function molfile(atoms: number, bonds: readonly (readonly [number, number])[], tail = "M  END\n"): string {
  const pad = (n: number): string => String(n).padStart(3);
  const counts = `${pad(atoms)}${pad(bonds.length)}  0  0  0  0  0  0  0  0999 V2000`;
  const bondLines = bonds.map(([a, b]) => `${pad(a)}${pad(b)}  1  0  0  0  0`);
  return ["name", "  program", "", counts, ...Array.from({ length: atoms }, () => ATOM), ...bondLines].join("\n") + "\n" + tail;
}

/** The bonds of a complete graph of n atoms. */
function complete(n: number): [number, number][] {
  const bonds: [number, number][] = [];
  for (let a = 1; a <= n; a++) for (let b = a + 1; b <= n; b++) bonds.push([a, b]);
  return bonds;
}

describe("the limits of the chem stage", () => {
  test("the constants have the values of the design", () => {
    expect([MAX_SMILES_CHARS, MAX_CHEM_ATOMS, MAX_ATOM_BONDS, MAX_CHEM_RINGS]).toEqual([4000, 500, 8, 32]);
  });
});

describe("rejectControlChars", () => {
  test("CR, LF and printable text pass", () => {
    expect(() => rejectControlChars("a b\r\nc~ é", "text")).not.toThrow();
  });

  test.each([0x00, 0x09, 0x0b, 0x1f, 0x7f, 0x80, 0x9f])("the code %d rejects with E_INPUT and its position", (code) => {
    const err = rejection(() => rejectControlChars("ab" + String.fromCharCode(code), "Molfile"));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe(`the Molfile holds the control character U+${code.toString(16).toUpperCase().padStart(4, "0")} at position 3`);
  });

  test.each([0x20, 0x7e, 0xa0])("the code %d next to the control ranges passes", (code) => {
    expect(() => rejectControlChars(String.fromCharCode(code), "text")).not.toThrow();
  });
});

describe("trimBlanks", () => {
  test("removes spaces and line ends at the two ends only", () => {
    expect(trimBlanks(" \r\n C C \n\r ")).toBe("C C");
    expect(trimBlanks("CC")).toBe("CC");
    expect(trimBlanks(" \n ")).toBe("");
    expect(trimBlanks("")).toBe("");
    expect(trimBlanks("\tC\t")).toBe("\tC\t");
  });
});

describe("checkChemGraph", () => {
  test("a tree has no ring and passes", () => {
    expect(() => checkChemGraph(3, [[0, 1], [1, 2]])).not.toThrow();
  });

  test("an atom with MAX_ATOM_BONDS bonds passes, and one more bond rejects with E_LIMIT", () => {
    const star = (n: number): ChemBond[] => Array.from({ length: n }, (_, i) => [0, i + 1] as const);
    expect(() => checkChemGraph(MAX_ATOM_BONDS + 1, star(MAX_ATOM_BONDS))).not.toThrow();
    const err = rejection(() => checkChemGraph(MAX_ATOM_BONDS + 2, star(MAX_ATOM_BONDS + 1)));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("atom 1 of the structure has more than 8 bonds");
  });

  test("the second atom of a bond counts too", () => {
    const bonds: ChemBond[] = Array.from({ length: MAX_ATOM_BONDS + 1 }, (_, i) => [i + 1, 0] as const);
    const err = rejection(() => checkChemGraph(MAX_ATOM_BONDS + 2, bonds));
    expect(err.message).toBe("atom 1 of the structure has more than 8 bonds");
  });

  test("the ring count is the bonds minus the atoms plus the fragments", () => {
    // A ladder of n squares has n rings and atoms of 3 bonds at most.
    const ladder = (squares: number): { atoms: number; bonds: ChemBond[] } => {
      const bonds: ChemBond[] = [[0, 1]];
      for (let s = 0; s < squares; s++) bonds.push([2 * s, 2 * s + 2], [2 * s + 1, 2 * s + 3], [2 * s + 2, 2 * s + 3]);
      return { atoms: 2 * squares + 2, bonds };
    };
    const most = ladder(MAX_CHEM_RINGS);
    expect(() => checkChemGraph(most.atoms, most.bonds)).not.toThrow();
    const over = ladder(MAX_CHEM_RINGS + 1);
    const err = rejection(() => checkChemGraph(over.atoms, over.bonds));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the structure has 33 rings; the limit is 32 rings");
  });

  test("atoms with no bond do not hide the rings of another fragment", () => {
    // Two fragments of 17 rings each, and 100 single atoms: 34 rings.
    const bonds: ChemBond[] = [];
    for (const base of [0, 40]) {
      bonds.push([base, base + 1]);
      for (let s = 0; s < 17; s++) bonds.push([base + 2 * s, base + 2 * s + 2], [base + 2 * s + 1, base + 2 * s + 3], [base + 2 * s + 2, base + 2 * s + 3]);
    }
    const err = rejection(() => checkChemGraph(180, bonds));
    expect(err.message).toBe("the structure has 34 rings; the limit is 32 rings");
  });

  test("a bond between two fragments makes no ring, and a second bond between them makes one", () => {
    const squares: ChemBond[] = [];
    for (let s = 0; s < MAX_CHEM_RINGS; s++) squares.push([4 * s, 4 * s + 1], [4 * s + 1, 4 * s + 2], [4 * s + 2, 4 * s + 3], [4 * s + 3, 4 * s]);
    const atoms = 4 * MAX_CHEM_RINGS;
    expect(() => checkChemGraph(atoms, [...squares, [0, 4], [4, 8]])).not.toThrow();
    const err = rejection(() => checkChemGraph(atoms, [...squares, [0, 4], [1, 5]]));
    expect(err.message).toBe("the structure has 33 rings; the limit is 32 rings");
  });

  test("a long path of bonds in each order gives no ring", () => {
    const up: ChemBond[] = Array.from({ length: 400 }, (_, i) => [i, i + 1] as const);
    expect(() => checkChemGraph(401, up)).not.toThrow();
    expect(() => checkChemGraph(401, [...up].reverse())).not.toThrow();
    expect(() => checkChemGraph(401, up.map(([a, b]) => [b, a] as const))).not.toThrow();
  });
});

describe("checkSmiles: a text that passes", () => {
  test.each([
    ["Cn1cnc2c1c(=O)n(C)c(=O)n2C", 14, 15],
    ["c1ccccc1", 6, 6],
    ["CC(=O)[O-].[Na+]", 5, 3],
    ["C[C@H](N)C(=O)O", 6, 5],
    ["ClCBr", 3, 2],
    ["C%12CC%12", 3, 3],
    ["F/C=C\\F", 4, 3],
    ["[13CH4]", 1, 0],
    ["*C#N", 3, 2],
    ["C$C:C-C", 4, 3],
    ["BOPSI", 5, 4],
    ["bcnops", 6, 5],
    ["C1CC1C1CC1", 6, 7],
    ["[C:1]", 1, 0],
    ["C0CC0", 3, 3],
  ])("%s has %d atoms and %d bonds", (smiles, atoms, bonds) => {
    expect(checkSmiles(smiles)).toEqual({ text: smiles, atoms, bonds });
  });

  test("the blanks and the line ends at the two ends are removed", () => {
    expect(checkSmiles("  CCO\r\n").text).toBe("CCO");
  });

  test("a dot starts a fragment with no bond, and a branch returns to its atom", () => {
    expect(checkSmiles("C.C").bonds).toBe(0);
    // With the return, the last atom bonds to the first: the first atom has 8 bonds and passes.
    expect(checkSmiles("C(C)(C)(C)(C)(C)(C)(C)C").bonds).toBe(8);
  });
});

describe("checkSmiles: a text that is not SMILES rejects with E_INPUT", () => {
  test.each([
    ["", "the SMILES text has no atom"],
    [" \n", "the SMILES text has no atom"],
    ["=", "the SMILES text has no atom"],
    ["C C", 'SMILES: the character " " is not SMILES at position 2'],
    ["CC\nCC", 'SMILES: the character "\\n" is not SMILES at position 3'],
    ["CC>>CO", "SMILES: a reaction is not supported at position 3"],
    ["Xx", 'SMILES: the character "X" is not SMILES at position 1'],
    ["CH", 'SMILES: the character "H" is not SMILES at position 2'],
    ["Cé", 'SMILES: the character "é" is not SMILES at position 2'],
    ["C[", "SMILES: the bracket atom does not close at position 2"],
    ["C[]", "SMILES: the bracket atom is not valid at position 2"],
    ["C[C<]", "SMILES: the bracket atom is not valid at position 2"],
    ["C[[C]]", "SMILES: the bracket atom is not valid at position 2"],
    ["C[<C]", "SMILES: the bracket atom is not valid at position 2"],
    ["C]", 'SMILES: the character "]" is not SMILES at position 2'],
    ["C(", "SMILES: a branch does not close"],
    ["C(C", "SMILES: a branch does not close"],
    ["C)", "SMILES: a branch closes with no open branch at position 2"],
    ["(C)", "SMILES: a branch has no atom before it at position 1"],
    ["C.(C)", "SMILES: a branch has no atom before it at position 3"],
    ["1CC1", "SMILES: a ring bond label has no atom before it at position 1"],
    ["C.1CC1", "SMILES: a ring bond label has no atom before it at position 3"],
    ["C1CC", "SMILES: the ring bond label does not close at position 2"],
    ["CC2CC1CC2", "SMILES: the ring bond label does not close at position 6"],
    ["C11", "SMILES: a ring bond joins an atom to itself at position 3"],
    ["C%1C", "SMILES: a ring bond label needs two digits after % at position 2"],
    ["C%", "SMILES: a ring bond label needs two digits after % at position 2"],
    ["C%123", "SMILES: the ring bond label does not close at position 2"],
  ])("%j: %s", (smiles, message) => {
    const err = rejection(() => checkSmiles(smiles));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe(message);
  });

  test("a control character rejects with its code", () => {
    const err = rejection(() => checkSmiles("CC\u0007C"));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("the SMILES text holds the control character U+0007 at position 3");
  });

  test("a tab at an end is a control character, not a blank", () => {
    expect(rejection(() => checkSmiles("CC\t")).message).toContain("U+0009");
  });
});

describe("checkSmiles: the limits reject with E_LIMIT", () => {
  test("a text of MAX_SMILES_CHARS characters passes the length check, and one more rejects", () => {
    // Bond symbols add length and no atom.
    const most = "C" + "-".repeat(MAX_SMILES_CHARS - 2) + "C";
    expect(checkSmiles(most).atoms).toBe(2);
    const err = rejection(() => checkSmiles(most + "C"));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the SMILES text has 4001 characters; the limit is 4000 characters");
  });

  test("the length is the length without the blanks at the ends, and the check comes before the scan", () => {
    expect(checkSmiles(" ".repeat(50) + "C".repeat(MAX_CHEM_ATOMS) + "\n".repeat(5000)).atoms).toBe(MAX_CHEM_ATOMS);
    expect(rejection(() => checkSmiles("?".repeat(MAX_SMILES_CHARS + 1))).code).toBe("E_LIMIT");
  });

  test("MAX_CHEM_ATOMS atoms pass, and one more rejects", () => {
    expect(checkSmiles("C".repeat(MAX_CHEM_ATOMS)).bonds).toBe(MAX_CHEM_ATOMS - 1);
    const err = rejection(() => checkSmiles("C".repeat(MAX_CHEM_ATOMS + 1)));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the SMILES text has more than 500 atoms");
  });

  test("a bracket atom and a two-letter atom count as one atom each", () => {
    expect(checkSmiles("[CH3]".repeat(MAX_CHEM_ATOMS)).atoms).toBe(MAX_CHEM_ATOMS);
    expect(checkSmiles("Cl".repeat(MAX_CHEM_ATOMS)).atoms).toBe(MAX_CHEM_ATOMS);
    expect(checkSmiles("Br".repeat(MAX_CHEM_ATOMS)).atoms).toBe(MAX_CHEM_ATOMS);
    expect(rejection(() => checkSmiles("[CH3]".repeat(MAX_CHEM_ATOMS + 1))).code).toBe("E_LIMIT");
  });

  test("branches nest to MAX_NESTING levels, and one more rejects", () => {
    const nest = (depth: number): string => "C(".repeat(depth) + "C" + ")".repeat(depth);
    expect(checkSmiles(nest(MAX_NESTING)).atoms).toBe(MAX_NESTING + 1);
    const err = rejection(() => checkSmiles(nest(MAX_NESTING + 1)));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the SMILES branch nests deeper than 256 levels");
  });

  test("an atom with 9 bonds rejects: 8 branches and the next atom of the chain", () => {
    const err = rejection(() => checkSmiles("C" + "(C)".repeat(8) + "C"));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("atom 1 of the structure has more than 8 bonds");
  });

  test("ring bonds count for each of their two atoms", () => {
    // The first atom opens 9 ring bonds, and 9 atoms close them.
    const err = rejection(() => checkSmiles("C123456789C1C2C3C4C5C6C7C8C9"));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("atom 1 of the structure has more than 8 bonds");
  });

  test("32 rings pass and 33 rings reject", () => {
    expect(checkSmiles("C1CC1".repeat(MAX_CHEM_RINGS)).bonds).toBe(4 * MAX_CHEM_RINGS - 1);
    const err = rejection(() => checkSmiles("C1CC1".repeat(MAX_CHEM_RINGS + 1)));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the structure has 33 rings; the limit is 32 rings");
  });

  test("a ring bond between two fragments is a bond and not a ring", () => {
    expect(checkSmiles("C1CC1".repeat(MAX_CHEM_RINGS) + ".C5.C5")).toMatchObject({ atoms: 98, bonds: 128 });
  });
});

describe("checkMolfile: a file that passes", () => {
  test("gives the lines to M  END with LF line ends, and the counts", () => {
    const source = molfile(3, [[1, 2], [2, 3]]);
    expect(checkMolfile(source)).toEqual({ text: source, atoms: 3, bonds: 2 });
    expect(checkMolfile(source.replace(/\n/g, "\r\n")).text).toBe(source);
    expect(checkMolfile(source.replace(/\n/g, "\r")).text).toBe(source);
  });

  test("the lines after M  END are not in the text", () => {
    const source = molfile(1, []);
    expect(checkMolfile(source + ">  <name>\nsecret\n\n$$$$\n").text).toBe(source);
  });

  test("the property block before M  END stays, and M  END can have blanks after it", () => {
    const source = molfile(1, [], "M  CHG  1   1   1\nM  END  \n");
    expect(checkMolfile(source).text).toBe(source.replace("M  END  \n", "M  END  \n"));
    expect(checkMolfile(source).text).toContain("M  CHG  1   1   1\n");
  });

  test("a file with no line end after M  END passes", () => {
    const source = molfile(2, [[1, 2]]);
    expect(checkMolfile(source.slice(0, -1)).text).toBe(source);
  });

  test("a coordinate can have a sign, no fraction or no digit before the point", () => {
    const line = "   -1.5000    +2           .25 Cl  0  0  0  0  0  0  0  0  0  0  0  0";
    expect(checkMolfile(molfile(1, []).replace(ATOM, line)).atoms).toBe(1);
  });

  test("a symbol of three letters passes", () => {
    expect(checkMolfile(molfile(1, []).replace(" C   0", " Uuo 0")).atoms).toBe(1);
  });

  test("the counts line can have blanks after V2000", () => {
    expect(checkMolfile(molfile(1, []).replace("V2000", "V2000  ")).atoms).toBe(1);
  });

  test("a short atom line with the symbol at its column passes", () => {
    expect(checkMolfile(molfile(1, []).replace(ATOM, ATOM.slice(0, 32))).atoms).toBe(1);
  });
});

describe("checkMolfile: a file that is not a V2000 Molfile rejects with E_INPUT", () => {
  const one = molfile(2, [[1, 2]]);
  test.each([
    ["an empty source", "", "a Molfile needs a counts line on line 4"],
    ["three lines", "a\nb\nc", "a Molfile needs a counts line on line 4"],
    ["a V3000 file", one.replace("V2000", "V3000"), "Molfile line 4: a V3000 Molfile is not supported"],
    ["no version", one.replace(" V2000", ""), "Molfile line 4: the counts line does not end with V2000"],
    ["text after the version", one.replace("V2000", "V2000 x"), "Molfile line 4: the counts line does not end with V2000"],
    ["an atom count of letters", one.replace("  2  1", " ab  1"), "Molfile line 4: the atom count is not a number"],
    ["an atom count with a sign", one.replace("  2  1", " -2  1"), "Molfile line 4: the atom count is not a number"],
    ["a bond count of letters", one.replace("  2  1", "  2  x"), "Molfile line 4: the bond count is not a number"],
    ["no atom", one.replace("  2  1", "  0  0"), "Molfile line 4: the Molfile has no atom"],
    ["missing bond lines", one.replace("  2  1", "  2  4"), "the Molfile ends before its 2 atom lines and 4 bond lines"],
    ["a file that ends at its last bond line", molfile(2, [[1, 2]], "").slice(0, -1), "the Molfile has no line M  END"],
    ["a file that ends one line before its last bond line", molfile(2, [[1, 2], [1, 2]], "").split("\n").slice(0, 7).join("\n"), "the Molfile ends before its 2 atom lines and 2 bond lines"],
    ["a coordinate of letters", one.replace("    0.0000", "    abc   "), "Molfile line 5: an atom coordinate is not a number"],
    ["a second coordinate of letters", one.replace(ATOM, ATOM.replace("    0.0000    0.0000", "    0.0000    0.00x0")), "Molfile line 5: an atom coordinate is not a number"],
    ["a third coordinate that is empty", one.replace(ATOM, ATOM.replace("0.0000 C", "       C")), "Molfile line 5: an atom coordinate is not a number"],
    ["a letter at the last place of a coordinate", one.replace("    0.0000", "    0.000x"), "Molfile line 5: an atom coordinate is not a number"],
    ["a letter before a coordinate", one.replace("    0.0000", " x  0.0000"), "Molfile line 5: an atom coordinate is not a number"],
    ["a digit at the third place of the symbol", one.replace(" C   0", " C 7 0"), "Molfile line 5: the atom symbol is not one to three letters"],
    ["a bond count with a letter after the digit", one.replace("  2  1", "  2 1x"), "Molfile line 4: the bond count is not a number"],
    ["a coordinate of one point", one.replace(ATOM, ATOM.replace("    0.0000", "         .")), "Molfile line 5: an atom coordinate is not a number"],
    ["a symbol with markup", one.replace(" C   0", " <a> 0"), "Molfile line 5: the atom symbol is not one to three letters"],
    ["an empty symbol", one.replace(" C   0", "     0"), "Molfile line 5: the atom symbol is not one to three letters"],
    ["a bad second atom line", one.replace(ATOM + "\n" + ATOM, ATOM + "\n" + ATOM.replace(" C ", " 7 ")), "Molfile line 6: the atom symbol is not one to three letters"],
    ["a bond to atom 0", one.replace("  1  2  1", "  0  2  1"), "Molfile line 7: the bond names an atom outside the atom block"],
    ["a bond from an atom over the count", one.replace("  1  2  1", "  3  2  1"), "Molfile line 7: the bond names an atom outside the atom block"],
    ["a bond to an atom over the count", one.replace("  1  2  1", "  1  3  1"), "Molfile line 7: the bond names an atom outside the atom block"],
    ["a bond to atom 0 at the second place", one.replace("  1  2  1", "  1  0  1"), "Molfile line 7: the bond names an atom outside the atom block"],
    ["a bond of an atom to itself", one.replace("  1  2  1", "  2  2  1"), "Molfile line 7: the bond joins an atom to itself"],
    ["a bond atom of letters", one.replace("  1  2  1", "  a  2  1"), "Molfile line 7: the first atom of the bond is not a number"],
    ["a second bond atom of letters", one.replace("  1  2  1", "  1  b  1"), "Molfile line 7: the second atom of the bond is not a number"],
    ["no M  END", one.replace("M  END\n", ""), "the Molfile has no line M  END"],
    ["M  END with text before it", one.replace("M  END", " M  END"), "the Molfile has no line M  END"],
  ])("%s", (_name, source, message) => {
    const err = rejection(() => checkMolfile(source));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe(message);
  });

  test("a control character rejects before the scan", () => {
    const err = rejection(() => checkMolfile("na\u0000me\n" + one));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("the Molfile holds the control character U+0000 at position 3");
  });

  test("M  END inside the atom block or the bond block is not the end", () => {
    const err = rejection(() => checkMolfile(molfile(2, [[1, 2]], "").replace("name", "M  END")));
    expect(err.message).toBe("the Molfile has no line M  END");
  });
});

describe("checkMolfile: the limits reject with E_LIMIT", () => {
  test("MAX_CHEM_ATOMS atoms pass, and one more rejects before the atom lines are read", () => {
    expect(checkMolfile(molfile(MAX_CHEM_ATOMS, [])).atoms).toBe(MAX_CHEM_ATOMS);
    const err = rejection(() => checkMolfile(molfile(1, []).replace("  1  0", "501  0")));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the Molfile has 501 atoms; the limit is 500 atoms");
  });

  test("an atom with 9 bonds rejects", () => {
    const star = Array.from({ length: 9 }, (_, i) => [1, i + 2] as const);
    expect(checkMolfile(molfile(10, star.slice(0, 8))).bonds).toBe(8);
    const err = rejection(() => checkMolfile(molfile(10, star)));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("atom 1 of the structure has more than 8 bonds");
  });

  test("a complete graph of 9 atoms has 28 rings and passes; two of them reject", () => {
    expect(checkMolfile(molfile(9, complete(9))).bonds).toBe(36);
    const two = [...complete(9), ...complete(9).map(([a, b]) => [a + 9, b + 9] as const)];
    const err = rejection(() => checkMolfile(molfile(18, two)));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the structure has 56 rings; the limit is 32 rings");
  });
});
