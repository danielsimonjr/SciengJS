/** The reader of an XYZ file, of the design section "XYZ source". */
import { inputError } from "../errors.ts";
import { symbolOfNumber } from "./elements.ts";
import { checkAtomCount, cutText, lineReader, readCoordinate, symbolOf, unknownElementWarnings, type Molecule, type MoleculeAtom } from "./model.ts";

/** An integer with no sign. */
const COUNT = /^\d+$/;
const AXES = ["x", "y", "z"] as const;

/** The element of the first field of an atom line: a symbol, or the symbol of an atomic number. */
function elementOf(field: string, line: number): string {
  if (COUNT.test(field)) {
    const symbol = symbolOfNumber(Number(field));
    if (symbol === undefined) throw inputError(line, `the element table has no atomic number ${field}`);
    return symbol;
  }
  const symbol = symbolOf(field);
  if (symbol === undefined) throw inputError(line, `"${field}" is not an element symbol or an atomic number`);
  return symbol;
}

/**
 * Reads the first frame of an XYZ file. A fault of the source rejects with E_INPUT and its line, and a limit with
 * E_LIMIT. Text after the first frame gives one warning.
 */
export function readXyz(source: string): Molecule {
  const lines = lineReader(source);
  const first = lines.next();
  if (first === undefined) throw inputError(1, "the source is empty; line 1 holds the atom count");
  const countText = first.trim();
  if (!COUNT.test(countText)) throw inputError(1, `the atom count "${countText}" is not an integer`);
  const count = Number(countText);
  if (count === 0) throw inputError(1, "the atom count is 0; a molecule has one atom or more");
  checkAtomCount(count, 1);
  const comment = lines.next();
  if (comment === undefined) throw inputError(2, "the source ends before the comment line");
  const title = cutText(comment.trim());
  const atoms: MoleculeAtom[] = [];
  while (atoms.length < count) {
    const text = lines.next();
    const line = text === undefined ? lines.line + 1 : lines.line;
    if (text === undefined || text.trim() === "") {
      throw inputError(line, `the atom count is ${count}, but the source has ${atoms.length} atom lines`);
    }
    const fields = text.trim().split(/\s+/);
    if (fields.length < 4) throw inputError(line, "an atom line needs an element and the x, y and z values");
    const element = elementOf(fields[0]!, line);
    const [x, y, z] = AXES.map((axis, i) => readCoordinate(fields[i + 1]!, axis, line)) as [number, number, number];
    atoms.push({ element, x, y, z });
  }
  const warnings = unknownElementWarnings(atoms);
  for (let rest = lines.next(); rest !== undefined; rest = lines.next()) {
    if (rest.trim() === "") continue;
    warnings.push(`line ${lines.line}: the source has text after the first frame; the engine reads the first frame only`);
    break;
  }
  return { type: "xyz", ...(title === "" ? {} : { title }), atoms, explicitBonds: [], warnings };
}
