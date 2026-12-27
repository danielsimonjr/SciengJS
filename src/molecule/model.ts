/**
 * The atom model that the XYZ, PDB and CIF readers share, with the limits and the line reader of the design section
 * "Molecules and crystals: XYZ, PDB and CIF".
 */
import { inputError, RenderError } from "../errors.ts";
import type { CellVectors } from "./cell.ts";
import { isKnownElement, normalizeSymbol } from "./elements.ts";

/** The input types of the molecule readers. */
export const MOLECULE_TYPES = ["xyz", "pdb", "cif"] as const;
/** One input type of the molecule readers. */
export type MoleculeType = (typeof MOLECULE_TYPES)[number];

/** The most atoms of a source. */
export const MAX_ATOMS = 100000;
/** The most characters of one line, in UTF-16 code units. */
export const MAX_LINE_CHARS = 1024;
/** The most characters of a title, of a label or of a residue name. A longer text keeps its first characters. */
export const MAX_TEXT_CHARS = 256;
/** The largest size of a coordinate on each axis, in angstrom. */
export const MAX_COORDINATE = 100000;

/** One atom. The position is in angstrom. */
export interface MoleculeAtom {
  /** The symbol of the element in its usual form, for example `Cl`. */
  element: string;
  x: number;
  y: number;
  z: number;
  /** The atom name of a PDB file or the label of a CIF file. */
  label?: string;
  /** The residue name of a PDB file. */
  residue?: string;
}

/** The unit cell of a crystal. The lengths are in angstrom and the angles in degrees. */
export interface MoleculeCell {
  a: number;
  b: number;
  c: number;
  alpha: number;
  beta: number;
  gamma: number;
  /** The three cell vectors in angstrom. */
  vectors: CellVectors;
}

/** The result of a reader. */
export interface Molecule {
  type: MoleculeType;
  /** The title of the source, when the source gives one. */
  title?: string;
  atoms: MoleculeAtom[];
  /** The bonds that the source gives, as pairs of positions in `atoms`, the smaller position first. */
  explicitBonds: [number, number][];
  cell?: MoleculeCell;
  warnings: string[];
}

/** A reader of the lines of a source. It goes forward only. */
export interface LineReader {
  /** The one-based number of the line that `next` gave last. Before the first line, the number is 0. */
  readonly line: number;
  /** The next line with no line end, or undefined at the end of the source. A line over the limit rejects with E_LIMIT. */
  next(): string | undefined;
}

/** Makes the line reader of a source. A line ends at a line feed, and a carriage return before it is dropped. */
export function lineReader(source: string): LineReader {
  let at = 0;
  let line = 0;
  return {
    get line() {
      return line;
    },
    next() {
      if (at >= source.length) return undefined;
      const found = source.indexOf("\n", at);
      const end = found === -1 ? source.length : found;
      line += 1;
      const stop = end > at && source.charCodeAt(end - 1) === 13 ? end - 1 : end;
      if (stop - at > MAX_LINE_CHARS) {
        throw new RenderError("E_LIMIT", `line ${line} has more than ${MAX_LINE_CHARS} characters`, { limit: "unregistered", line });
      }
      const text = source.slice(at, stop);
      at = end + 1;
      return text;
    },
  };
}

/** A decimal number and nothing else: an optional sign, digits with an optional fraction, and an optional exponent. */
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** The value of a decimal number, or undefined when the text is not a decimal number or its value is not finite. */
export function parseDecimal(text: string): number | undefined {
  if (!DECIMAL.test(text)) return undefined;
  const value = Number(text);
  return Number.isFinite(value) ? value : undefined;
}

/** Reads one coordinate. Text that is not a decimal number rejects with E_INPUT, and a size over the limit with E_LIMIT. */
export function readCoordinate(text: string, axis: string, line: number): number {
  const value = parseDecimal(text);
  if (value === undefined) throw inputError(line, `the ${axis} value "${text}" is not a decimal number`);
  if (Math.abs(value) > MAX_COORDINATE) {
    throw new RenderError("E_LIMIT", `line ${line}: the ${axis} value ${text} is over the limit of ${MAX_COORDINATE}`, { limit: "unregistered", line });
  }
  return value;
}

/** The first characters of a text, up to the limit of a title. */
export function cutText(text: string): string {
  return text.length > MAX_TEXT_CHARS ? text.slice(0, MAX_TEXT_CHARS) : text;
}

/** Rejects an atom count over the limit with E_LIMIT. */
export function checkAtomCount(count: number, line: number): void {
  if (count > MAX_ATOMS) {
    throw new RenderError("E_LIMIT", `line ${line}: the source has more than ${MAX_ATOMS} atoms`, { limit: "unregistered", line });
  }
}

/** Collects the unknown symbols of a source and gives one warning for each. */
export function unknownElementWarnings(atoms: readonly MoleculeAtom[]): string[] {
  const seen = new Set<string>();
  for (const atom of atoms) if (!isKnownElement(atom.element)) seen.add(atom.element);
  return [...seen].map((symbol) => `the element table has no symbol ${symbol}; the atom draws with a default radius and colour`);
}

/** One to three letters: the form of an element symbol. */
const LETTERS = /^[A-Za-z]{1,3}$/;

/** The usual form of a symbol of one to three letters, or undefined when the text has another form. */
export function symbolOf(text: string): string | undefined {
  return LETTERS.test(text) ? normalizeSymbol(text) : undefined;
}
