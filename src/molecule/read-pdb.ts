/** The reader of a PDB file in the classic fixed columns, of the design section "PDB source". */
import { inputError, RenderError } from "../errors.ts";
import { isKnownElement, normalizeSymbol } from "./elements.ts";
import { checkAtomCount, cutText, lineReader, MAX_ATOMS, MAX_TEXT_CHARS, readCoordinate, unknownElementWarnings, type Molecule, type MoleculeAtom } from "./model.ts";

/** The most explicit bonds for each atom, as a mean. */
export const MAX_EXPLICIT_BONDS_PER_ATOM = 16;

function isLetterCode(c: number): boolean {
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
}

function isDigits(text: string): boolean {
  const len = text.length;
  if (len === 0) return false;
  for (let i = 0; i < len; i++) {
    const c = text.charCodeAt(i);
    if (c < 48 || c > 57) return false;
  }
  return true;
}

function isElementField(text: string): boolean {
  const len = text.length;
  if (len !== 1 && len !== 2) return false;
  if (!isLetterCode(text.charCodeAt(0))) return false;
  return len === 1 || isLetterCode(text.charCodeAt(1));
}

/** The element of an ATOM or HETATM line: the columns 77 and 78, or the atom name when these columns are blank. */
function elementOf(text: string, hetero: boolean, line: number): string {
  const field = text.length > 76 ? text.slice(76, 78).trim() : "";
  if (field !== "") {
    if (!isElementField(field)) throw inputError(line, `the element "${field}" in the columns 77 and 78 is not a symbol`);
    return normalizeSymbol(field);
  }
  const c12 = text.charCodeAt(12);
  const c13 = text.charCodeAt(13);
  if (isLetterCode(c12)) {
    const first = text.charAt(12);
    if (hetero && isLetterCode(c13)) {
      const two = normalizeSymbol(text.slice(12, 14));
      if (isKnownElement(two)) return two;
    }
    return c12 >= 65 && c12 <= 90 ? first : first.toUpperCase();
  }
  if ((c12 === 32 || (c12 >= 48 && c12 <= 57)) && isLetterCode(c13)) {
    const second = text.charAt(13);
    return c13 >= 65 && c13 <= 90 ? second : second.toUpperCase();
  }
  throw inputError(line, `the atom name "${text.slice(12, 16)}" gives no element, and the columns 77 and 78 are blank`);
}

/**
 * Reads the first model of a PDB file: the ATOM and HETATM records, and the CONECT records as explicit bonds. A fault
 * of the source rejects with E_INPUT and its line, and a limit with E_LIMIT.
 */
export function readPdb(source: string): Molecule {
  const lines = lineReader(source);
  const atoms: MoleculeAtom[] = [];
  /** The position of the first atom of each serial number. */
  const bySerial = new Map<number, number>();
  /** The pairs of serial numbers of the CONECT records, with the line of each pair. */
  const pending: [number, number, number][] = [];
  const warnings: string[] = [];
  const titles: string[] = [];
  let titleChars = 0;
  let models = 0;
  let pastModel = false;
  for (let text = lines.next(); text !== undefined; text = lines.next()) {
    const line = lines.line;
    const len = text.length;
    if (len < 3) continue;
    const c0 = text.charCodeAt(0);
    // Quick dispatch by first character before slicing the 6-column record tag.
    if (c0 === 65 /* A */ && text.startsWith("ATOM") && (len === 4 || (text.charCodeAt(4) === 32 && (len === 5 || text.charCodeAt(5) === 32)))) {
      if (pastModel) continue;
      if (len < 54) throw inputError(line, `an ATOM record needs 54 columns; the line has ${len}`);
      const loc = text.charCodeAt(16);
      if (loc !== 32 && loc !== 65) continue;
      checkAtomCount(atoms.length + 1, line);
      const x = readCoordinate(text.slice(30, 38).trim(), "x", line);
      const y = readCoordinate(text.slice(38, 46).trim(), "y", line);
      const z = readCoordinate(text.slice(46, 54).trim(), "z", line);
      const element = elementOf(text, false, line);
      const label = text.slice(12, 16).trim();
      const residue = text.slice(17, 20).trim();
      const serial = text.slice(6, 11).trim();
      if (isDigits(serial)) {
        const num = Number(serial);
        if (!bySerial.has(num)) bySerial.set(num, atoms.length);
      }
      const atom: MoleculeAtom = { element, x, y, z };
      if (label !== "") atom.label = label;
      if (residue !== "") atom.residue = residue;
      atoms.push(atom);
      continue;
    }
    if (c0 === 72 /* H */ && text.startsWith("HETATM")) {
      if (pastModel) continue;
      if (len < 54) throw inputError(line, `a HETATM record needs 54 columns; the line has ${len}`);
      const loc = text.charCodeAt(16);
      if (loc !== 32 && loc !== 65) continue;
      checkAtomCount(atoms.length + 1, line);
      const x = readCoordinate(text.slice(30, 38).trim(), "x", line);
      const y = readCoordinate(text.slice(38, 46).trim(), "y", line);
      const z = readCoordinate(text.slice(46, 54).trim(), "z", line);
      const element = elementOf(text, true, line);
      const label = text.slice(12, 16).trim();
      const residue = text.slice(17, 20).trim();
      const serial = text.slice(6, 11).trim();
      if (isDigits(serial)) {
        const num = Number(serial);
        if (!bySerial.has(num)) bySerial.set(num, atoms.length);
      }
      const atom: MoleculeAtom = { element, x, y, z };
      if (label !== "") atom.label = label;
      if (residue !== "") atom.residue = residue;
      atoms.push(atom);
      continue;
    }
    if (c0 !== 69 /* E */ && c0 !== 67 /* C */ && c0 !== 77 /* M */ && c0 !== 84 /* T */) continue;
    const record = text.slice(0, 6).trimEnd();
    if (record === "END") break;
    if (record === "CONECT") {
      if (len < 11) throw inputError(line, `a CONECT record needs 11 columns; the line has ${len}`);
      const serials: number[] = [];
      for (let start = 6; start < 31; start += 5) {
        const field = text.slice(start, start + 5).trim();
        if (field === "" && start > 6) continue;
        if (!isDigits(field)) throw inputError(line, `the serial number "${field}" of a CONECT record is not an integer`);
        serials.push(Number(field));
      }
      for (let i = 1; i < serials.length; i++) pending.push([serials[0]!, serials[i]!, line]);
      if (pending.length > MAX_EXPLICIT_BONDS_PER_ATOM * MAX_ATOMS) {
        throw new RenderError("E_LIMIT", `line ${line}: the source has more than ${MAX_EXPLICIT_BONDS_PER_ATOM * MAX_ATOMS} bonds in its CONECT records`, { limit: "unregistered", line });
      }
    } else if (record === "MODEL") {
      models += 1;
      if (models === 2) warnings.push(`line ${line}: the file has more than one model; the engine reads the first model only`);
      if (models > 1) pastModel = true;
    } else if (record === "ENDMDL") {
      pastModel = true;
    } else if (record === "TITLE" && titleChars < MAX_TEXT_CHARS) {
      const part = text.slice(10).trim();
      if (part !== "") {
        titles.push(part);
        titleChars += part.length + 1;
      }
    }
  }
  if (atoms.length === 0) throw inputError(Math.max(1, lines.line), "the source has no ATOM or HETATM record that the engine reads");

  /** The bonds by the number of their pair, so that each pair gives one bond. */
  const seen = new Set<number>();
  const explicitBonds: [number, number][] = [];
  let unknown = false;
  for (let i = 0; i < pending.length; i++) {
    const [from, to, line] = pending[i]!;
    const a = bySerial.get(from);
    const b = bySerial.get(to);
    if (a === undefined || b === undefined) {
      if (!unknown) {
        warnings.push(`line ${line}: a CONECT record names the serial number ${a === undefined ? from : to}, which is no atom that the engine read; the engine ignores each such bond`);
      }
      unknown = true;
      continue;
    }
    if (a === b) continue;
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    const key = lo * atoms.length + hi;
    if (seen.has(key)) continue;
    seen.add(key);
    explicitBonds.push([lo, hi]);
  }
  if (explicitBonds.length > MAX_EXPLICIT_BONDS_PER_ATOM * atoms.length) {
    throw new RenderError("E_LIMIT", `the CONECT records give more than ${MAX_EXPLICIT_BONDS_PER_ATOM} bonds for each atom`, { limit: "unregistered" });
  }
  explicitBonds.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  warnings.push(...unknownElementWarnings(atoms));
  const title = cutText(titles.join(" "));
  return { type: "pdb", ...(title === "" ? {} : { title }), atoms, explicitBonds, warnings };
}
