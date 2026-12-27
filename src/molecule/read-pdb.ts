/** The reader of a PDB file in the classic fixed columns, of the design section "PDB source". */
import { inputError, RenderError } from "../errors.ts";
import { isKnownElement, normalizeSymbol } from "./elements.ts";
import { checkAtomCount, cutText, lineReader, MAX_ATOMS, MAX_TEXT_CHARS, readCoordinate, unknownElementWarnings, type Molecule, type MoleculeAtom } from "./model.ts";

/** The most explicit bonds for each atom, as a mean. */
export const MAX_EXPLICIT_BONDS_PER_ATOM = 16;

/** An integer with no sign. */
const SERIAL = /^\d+$/;
/** One or two letters: the form of the element columns. */
const ELEMENT = /^[A-Za-z]{1,2}$/;
const isLetter = (char: string): boolean => (char >= "A" && char <= "Z") || (char >= "a" && char <= "z");

/** The element of an ATOM or HETATM line: the columns 77 and 78, or the atom name when these columns are blank. */
function elementOf(text: string, hetero: boolean, line: number): string {
  const field = text.slice(76, 78).trim();
  if (field !== "") {
    if (!ELEMENT.test(field)) throw inputError(line, `the element "${field}" in the columns 77 and 78 is not a symbol`);
    return normalizeSymbol(field);
  }
  const first = text.charAt(12);
  const second = text.charAt(13);
  if (isLetter(first)) {
    const two = normalizeSymbol(first + second);
    return hetero && isLetter(second) && isKnownElement(two) ? two : first.toUpperCase();
  }
  if ((first === " " || (first >= "0" && first <= "9")) && isLetter(second)) return second.toUpperCase();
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
    const record = text.slice(0, 6).trimEnd();
    if (record === "END") break;
    if (record === "ATOM" || record === "HETATM") {
      if (pastModel) continue;
      if (text.length < 54) throw inputError(line, `${record === "ATOM" ? "an" : "a"} ${record} record needs 54 columns; the line has ${text.length}`);
      const location = text.charAt(16);
      if (location !== " " && location !== "A") continue;
      checkAtomCount(atoms.length + 1, line);
      const x = readCoordinate(text.slice(30, 38).trim(), "x", line);
      const y = readCoordinate(text.slice(38, 46).trim(), "y", line);
      const z = readCoordinate(text.slice(46, 54).trim(), "z", line);
      const element = elementOf(text, record === "HETATM", line);
      const label = text.slice(12, 16).trim();
      const residue = text.slice(17, 20).trim();
      const serial = text.slice(6, 11).trim();
      if (SERIAL.test(serial) && !bySerial.has(Number(serial))) bySerial.set(Number(serial), atoms.length);
      atoms.push({ element, x, y, z, ...(label === "" ? {} : { label }), ...(residue === "" ? {} : { residue }) });
    } else if (record === "CONECT") {
      if (text.length < 11) throw inputError(line, `a CONECT record needs 11 columns; the line has ${text.length}`);
      const serials: number[] = [];
      for (let start = 6; start < 31; start += 5) {
        const field = text.slice(start, start + 5).trim();
        if (field === "" && start > 6) continue;
        if (!SERIAL.test(field)) throw inputError(line, `the serial number "${field}" of a CONECT record is not an integer`);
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
  for (const [from, to, line] of pending) {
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
    const key = Math.min(a, b) * atoms.length + Math.max(a, b);
    if (seen.has(key)) continue;
    seen.add(key);
    explicitBonds.push([Math.min(a, b), Math.max(a, b)]);
  }
  if (explicitBonds.length > MAX_EXPLICIT_BONDS_PER_ATOM * atoms.length) {
    throw new RenderError("E_LIMIT", `the CONECT records give more than ${MAX_EXPLICIT_BONDS_PER_ATOM} bonds for each atom`, { limit: "unregistered" });
  }
  explicitBonds.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  warnings.push(...unknownElementWarnings(atoms));
  const title = cutText(titles.join(" "));
  return { type: "pdb", ...(title === "" ? {} : { title }), atoms, explicitBonds, warnings };
}
