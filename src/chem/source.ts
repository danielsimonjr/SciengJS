/**
 * The checks of a chemical structure source before the toolkit loads: the control characters, the shape of a SMILES
 * text and of a V2000 Molfile, and the limits of atoms, of bonds of one atom and of rings. Each check is one forward
 * scan. The toolkit pays a cost that grows fast with the ring count, so no source reaches it without these checks.
 */
import { RenderError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";

/** The longest SMILES text, in characters, after the blanks at its two ends are removed. */
export const MAX_SMILES_CHARS = 4000;

/** The largest number of atoms of one source. The layout time of the toolkit grows with the square of this number. */
export const MAX_CHEM_ATOMS = 500;

/** The largest number of bonds of one atom. */
export const MAX_ATOM_BONDS = 8;

/** The largest number of rings of one source: its bonds minus its atoms plus its fragments. */
export const MAX_CHEM_RINGS = 32;

/** One bond of the scan: the zero-based numbers of its two atoms. */
export type ChemBond = readonly [number, number];

/** The result of a source check: the text for the toolkit, and the counts of the scan. */
export interface ChemSource {
  /** The text that the toolkit reads. */
  text: string;
  /** The number of atoms that the scan found. */
  atoms: number;
  /** The number of bonds that the scan found. */
  bonds: number;
}

/** The atoms that SMILES writes with one character outside brackets, and the wildcard. */
const ORGANIC = "BCNOPSFIbcnops*";

/** The bond symbols of SMILES. */
const BOND_SYMBOLS = "-=#$:/\\";

/** The content of a bracket atom: an isotope, a symbol, a chirality mark, a hydrogen count, a charge and a class. */
const BRACKET_CONTENT = /^[A-Za-z0-9@+\-:*]+$/;

/** One coordinate of an atom line: a decimal number in its field of 10 characters. */
const COORDINATE = /^ *[+-]?(?:\d+\.?\d*|\.\d+) *$/;

/** One count or one atom number: digits in a field of 3 characters. */
const COUNT = /^ *\d+ *$/;

/** The symbol of an atom line: one to three letters. */
const SYMBOL = /^[A-Za-z]{1,3}$/;

/** The code of a hexadecimal character name, for a message. */
function codeName(code: number): string {
  return "U+" + code.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Rejects a control character with E_INPUT: U+0000 to U+001F, and U+007F to U+009F. The line ends CR and LF pass.
 * The message names the character and its one-based position in the text.
 */
export function rejectControlChars(text: string, what: string): void {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0x0a || code === 0x0d) continue;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) {
      throw new RenderError("E_INPUT", `the ${what} holds the control character ${codeName(code)} at position ${i + 1}`);
    }
  }
}

/**
 * Checks the graph of a source against the limits. A bond adds one to the count of each of its atoms, and a count over
 * MAX_ATOM_BONDS rejects with E_LIMIT. The ring count is the bonds minus the atoms plus the fragments, and a count
 * over MAX_CHEM_RINGS rejects with E_LIMIT. A union-find over the atoms counts the fragments.
 */
export function checkChemGraph(atoms: number, bonds: readonly ChemBond[]): void {
  const degree = new Array<number>(atoms).fill(0);
  const parent = Array.from({ length: atoms }, (_, i) => i);
  const find = (start: number): number => {
    let root = start;
    while (parent[root] !== root) root = parent[root] as number;
    let node = start;
    while (parent[node] !== root) {
      const next = parent[node] as number;
      parent[node] = root;
      node = next;
    }
    return root;
  };
  let fragments = atoms;
  for (const [a, b] of bonds) {
    for (const atom of [a, b]) {
      degree[atom] = (degree[atom] as number) + 1;
      if ((degree[atom] as number) > MAX_ATOM_BONDS) {
        throw new RenderError("E_LIMIT", `atom ${atom + 1} of the structure has more than ${MAX_ATOM_BONDS} bonds`, { limit: "unregistered" });
      }
    }
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) {
      parent[rootA] = rootB;
      fragments--;
    }
  }
  const rings = bonds.length - atoms + fragments;
  if (rings > MAX_CHEM_RINGS) {
    throw new RenderError("E_LIMIT", `the structure has ${rings} rings; the limit is ${MAX_CHEM_RINGS} rings`, { limit: "unregistered" });
  }
}

/** Tells whether the character is a blank or a line end: a space, CR or LF. */
function isBlank(ch: string): boolean {
  return ch === " " || ch === "\r" || ch === "\n";
}

/** Removes the blanks and the line ends at the two ends of a text, with one loop for each end. */
export function trimBlanks(source: string): string {
  let start = 0;
  let end = source.length;
  while (start < end && isBlank(source.charAt(start))) start++;
  while (end > start && isBlank(source.charAt(end - 1))) end--;
  return source.slice(start, end);
}

/** The E_INPUT error of a SMILES text, with the one-based position of the character that the message names. */
function smilesError(message: string, index: number): RenderError {
  return new RenderError("E_INPUT", `SMILES: ${message} at position ${index + 1}`);
}

/**
 * Checks one SMILES text and returns it without the blanks and the line ends at its two ends. The scan reads the atoms,
 * the branches and the ring bond labels, and it builds the bonds for the limits. It does not check the chemistry: the
 * toolkit does. A text that is not SMILES rejects with E_INPUT, and a text over a limit rejects with E_LIMIT.
 */
export function checkSmiles(source: string): ChemSource {
  const text = trimBlanks(source);
  if (text.length > MAX_SMILES_CHARS) {
    throw new RenderError("E_LIMIT", `the SMILES text has ${text.length} characters; the limit is ${MAX_SMILES_CHARS} characters`, { limit: "unregistered" });
  }
  rejectControlChars(text, "SMILES text");
  let atoms = 0;
  const bonds: ChemBond[] = [];
  let previous = -1;
  const branches: number[] = [];
  const open = new Map<string, { atom: number; index: number }>();
  const addAtom = (): void => {
    const atom = atoms++;
    if (atoms > MAX_CHEM_ATOMS) {
      throw new RenderError("E_LIMIT", `the SMILES text has more than ${MAX_CHEM_ATOMS} atoms`, { limit: "unregistered" });
    }
    if (previous >= 0) bonds.push([previous, atom]);
    previous = atom;
  };
  let i = 0;
  while (i < text.length) {
    const ch = text.charAt(i);
    if (ch === "[") {
      const end = text.indexOf("]", i);
      if (end < 0) throw smilesError("the bracket atom does not close", i);
      if (!BRACKET_CONTENT.test(text.slice(i + 1, end))) throw smilesError("the bracket atom is not valid", i);
      addAtom();
      i = end + 1;
    } else if ((ch === "C" && text.charAt(i + 1) === "l") || (ch === "B" && text.charAt(i + 1) === "r")) {
      addAtom();
      i += 2;
    } else if (ORGANIC.includes(ch)) {
      addAtom();
      i++;
    } else if (BOND_SYMBOLS.includes(ch)) {
      i++;
    } else if (ch === ".") {
      previous = -1;
      i++;
    } else if (ch === "(") {
      if (previous < 0) throw smilesError("a branch has no atom before it", i);
      branches.push(previous);
      if (branches.length > MAX_NESTING) throw nestingError("SMILES branch");
      i++;
    } else if (ch === ")") {
      const before = branches.pop();
      if (before === undefined) throw smilesError("a branch closes with no open branch", i);
      previous = before;
      i++;
    } else if (ch === "%" || (ch >= "0" && ch <= "9")) {
      const label = ch === "%" ? text.slice(i + 1, i + 3) : ch;
      if (ch === "%" && !/^\d\d$/.test(label)) throw smilesError("a ring bond label needs two digits after %", i);
      if (previous < 0) throw smilesError("a ring bond label has no atom before it", i);
      const first = open.get(label);
      if (first === undefined) {
        open.set(label, { atom: previous, index: i });
      } else {
        if (first.atom === previous) throw smilesError("a ring bond joins an atom to itself", i);
        open.delete(label);
        bonds.push([first.atom, previous]);
      }
      i += ch === "%" ? 3 : 1;
    } else if (ch === ">") {
      throw smilesError("a reaction is not supported", i);
    } else {
      throw smilesError(`the character ${JSON.stringify(ch)} is not SMILES`, i);
    }
  }
  if (branches.length > 0) throw new RenderError("E_INPUT", "SMILES: a branch does not close");
  const unclosed = open.values().next().value;
  if (unclosed !== undefined) throw smilesError("the ring bond label does not close", unclosed.index);
  if (atoms === 0) throw new RenderError("E_INPUT", "the SMILES text has no atom");
  checkChemGraph(atoms, bonds);
  return { text, atoms, bonds: bonds.length };
}

/** The place of a Molfile line in a larger source: the one-based source line of the first line of the Molfile, or nothing. */
type MolfilePlace = number | undefined;

/**
 * The E_INPUT error of a Molfile, with the one-based line that the message names. When the Molfile has a place in a
 * larger source, the error also holds the source line.
 */
function molError(message: string, lineIndex: number, place: MolfilePlace): RenderError {
  return new RenderError("E_INPUT", `Molfile line ${lineIndex + 1}: ${message}`, place === undefined ? {} : { line: place + lineIndex });
}

/** Reads a count from a field of 3 characters of a Molfile line. A field that is not digits rejects with E_INPUT. */
function readCount(line: string, start: number, lineIndex: number, what: string, place: MolfilePlace): number {
  const field = line.slice(start, start + 3);
  if (!COUNT.test(field)) throw molError(`${what} is not a number`, lineIndex, place);
  return Number.parseInt(field, 10);
}

/**
 * Checks one V2000 Molfile and returns its lines to `M  END`, with LF line ends. The scan reads the counts line, each
 * atom line and each bond line, and it builds the bonds for the limits. It does not read the property block: the
 * toolkit does. A text that is not a V2000 Molfile rejects with E_INPUT, and a text over a limit rejects with E_LIMIT.
 * With `firstLine`, the one-based line of the Molfile in a larger source, an error of a Molfile line holds its source line.
 */
export function checkMolfile(source: string, firstLine?: number): ChemSource {
  rejectControlChars(source, "Molfile");
  const lines = source.split(/\r\n|\n|\r/);
  const counts = lines[3];
  if (counts === undefined) throw new RenderError("E_INPUT", "a Molfile needs a counts line on line 4");
  if (counts.includes("V3000")) throw molError("a V3000 Molfile is not supported", 3, firstLine);
  if (!counts.trimEnd().endsWith("V2000")) throw molError("the counts line does not end with V2000", 3, firstLine);
  const atoms = readCount(counts, 0, 3, "the atom count", firstLine);
  const bondCount = readCount(counts, 3, 3, "the bond count", firstLine);
  if (atoms === 0) throw molError("the Molfile has no atom", 3, firstLine);
  if (atoms > MAX_CHEM_ATOMS) {
    throw new RenderError("E_LIMIT", `the Molfile has ${atoms} atoms; the limit is ${MAX_CHEM_ATOMS} atoms`, { limit: "unregistered" });
  }
  const firstBond = 4 + atoms;
  const afterBonds = firstBond + bondCount;
  if (lines.length < afterBonds) {
    throw new RenderError("E_INPUT", `the Molfile ends before its ${atoms} atom lines and ${bondCount} bond lines`);
  }
  for (let index = 4; index < firstBond; index++) {
    const line = lines[index] as string;
    for (const start of [0, 10, 20]) {
      if (!COORDINATE.test(line.slice(start, start + 10))) throw molError("an atom coordinate is not a number", index, firstLine);
    }
    if (!SYMBOL.test(line.slice(31, 34).trim())) throw molError("the atom symbol is not one to three letters", index, firstLine);
  }
  const bonds: ChemBond[] = [];
  for (let index = firstBond; index < afterBonds; index++) {
    const line = lines[index] as string;
    const a = readCount(line, 0, index, "the first atom of the bond", firstLine);
    const b = readCount(line, 3, index, "the second atom of the bond", firstLine);
    if (a < 1 || a > atoms || b < 1 || b > atoms) throw molError("the bond names an atom outside the atom block", index, firstLine);
    if (a === b) throw molError("the bond joins an atom to itself", index, firstLine);
    bonds.push([a - 1, b - 1]);
  }
  let end = afterBonds;
  while (end < lines.length && (lines[end] as string).trimEnd() !== "M  END") end++;
  if (end === lines.length) throw new RenderError("E_INPUT", "the Molfile has no line M  END");
  checkChemGraph(atoms, bonds);
  return { text: lines.slice(0, end + 1).join("\n") + "\n", atoms, bonds: bonds.length };
}
