/** The reader of an XYZ file, of the design section "XYZ source". */
import { inputError } from "../errors.ts";
import { symbolOfNumber } from "./elements.ts";
import { checkAtomCount, cutText, lineReader, readCoordinate, symbolOf, unknownElementWarnings, type Molecule, type MoleculeAtom } from "./model.ts";

function isDigits(text: string): boolean {
  const len = text.length;
  if (len === 0) return false;
  for (let i = 0; i < len; i++) {
    const c = text.charCodeAt(i);
    if (c < 48 || c > 57) return false;
  }
  return true;
}

function isSpaceCode(c: number): boolean {
  return c === 32 || (c >= 9 && c <= 13) || (c >= 0xa0 && /\s/.test(String.fromCharCode(c)));
}

/** The element of the first field of an atom line: a symbol, or the symbol of an atomic number. */
function elementOf(field: string, line: number): string {
  if (isDigits(field)) {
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
  if (!isDigits(countText)) throw inputError(1, `the atom count "${countText}" is not an integer`);
  const count = Number(countText);
  if (count === 0) throw inputError(1, "the atom count is 0; a molecule has one atom or more");
  checkAtomCount(count, 1);
  const comment = lines.next();
  if (comment === undefined) throw inputError(2, "the source ends before the comment line");
  const title = cutText(comment.trim());
  const atoms = new Array<MoleculeAtom>(count);
  let filled = 0;
  while (filled < count) {
    const text = lines.next();
    const line = text === undefined ? lines.line + 1 : lines.line;
    if (text === undefined) {
      throw inputError(line, `the atom count is ${count}, but the source has ${filled} atom lines`);
    }
    const len = text.length;
    let p = 0;
    while (p < len && isSpaceCode(text.charCodeAt(p))) p++;
    if (p >= len) {
      throw inputError(line, `the atom count is ${count}, but the source has ${filled} atom lines`);
    }
    const s0 = p;
    while (p < len && !isSpaceCode(text.charCodeAt(p))) p++;
    const f0 = text.slice(s0, p);
    while (p < len && isSpaceCode(text.charCodeAt(p))) p++;
    const s1 = p;
    while (p < len && !isSpaceCode(text.charCodeAt(p))) p++;
    const f1 = text.slice(s1, p);
    while (p < len && isSpaceCode(text.charCodeAt(p))) p++;
    const s2 = p;
    while (p < len && !isSpaceCode(text.charCodeAt(p))) p++;
    const f2 = text.slice(s2, p);
    while (p < len && isSpaceCode(text.charCodeAt(p))) p++;
    const s3 = p;
    while (p < len && !isSpaceCode(text.charCodeAt(p))) p++;
    const f3 = text.slice(s3, p);
    if (f3.length === 0) throw inputError(line, "an atom line needs an element and the x, y and z values");
    const element = elementOf(f0, line);
    const x = readCoordinate(f1, "x", line);
    const y = readCoordinate(f2, "y", line);
    const z = readCoordinate(f3, "z", line);
    atoms[filled++] = { element, x, y, z };
  }
  const warnings = unknownElementWarnings(atoms);
  for (let rest = lines.next(); rest !== undefined; rest = lines.next()) {
    if (rest.trim() === "") continue;
    warnings.push(`line ${lines.line}: the source has text after the first frame; the engine reads the first frame only`);
    break;
  }
  return { type: "xyz", ...(title === "" ? {} : { title }), atoms, explicitBonds: [], warnings };
}
