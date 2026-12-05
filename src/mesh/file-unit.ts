import { RenderError } from "../errors.ts";
import { count, countCopy, countRead } from "../scan-work.ts";

/**
 * The length unit that a STEP or IGES file declares. The reader of the files (occt-import-js) converts the lengths of a
 * file to the output unit, but it does not report a unit that it cannot convert: an unknown IGES unit name reads as
 * millimeters, an IGES units flag of 0 reads as inches, and an unknown STEP unit reads as an empty model. This module
 * reads the declared unit before the reader runs and rejects each unit that the reader does not convert correctly.
 *
 * The scan reads the bytes of the file in one pass. It copies into a text only the records that name a unit (a STEP
 * record that holds `_UNIT`) and the 72 columns of each line of the IGES global section, so the check holds no text
 * copy of a large model. Each search remembers its last answer, so the work grows in proportion to the file size.
 */

/**
 * The SI prefixes of the metre that a STEP file may use for its length unit, and the reader converts. A file with no
 * prefix (the plain metre) is also accepted.
 */
export const STEP_SI_PREFIXES: readonly string[] = ["EXA", "KILO", "HECTO", "DECA", "DECI", "CENTI", "MILLI", "MICRO", "NANO"];

/** The units flags of the global section of an IGES file, as the format defines them, except 3 (see `IGES_UNIT_NAMES`). */
export const IGES_UNIT_FLAGS: readonly number[] = [1, 2, 4, 5, 6, 7, 8, 9, 10, 11];

/** The unit flag of an IGES file that takes its unit from the unit name (parameter 15). */
const IGES_NAMED_FLAG = 3;

/**
 * The unit names of an IGES file with the units flag 3. The reader compares the name as it is written, so a name in
 * lower case reads as millimeters without a warning, and the check rejects it.
 */
export const IGES_UNIT_NAMES: readonly string[] = ["IN", "INCH", "MM", "FT", "MI", "M", "KM", "MIL", "UM", "CM", "UIN"];

/** The units flag that IGES uses when parameter 14 is empty. */
const IGES_DEFAULT_FLAG = 1;

/** The most characters of a unit text in an error message. */
const MAX_TEXT = 60;

const LATIN1 = new TextDecoder("latin1");

/** The byte values that the scan looks for. */
const SEMICOLON = 0x3b;
const QUOTE = 0x27;
const SLASH = 0x2f;
const STAR = 0x2a;
const UNDERSCORE = 0x5f;
const NEWLINE = 0x0a;
const HASH = 0x23;
const EQUALS = 0x3d;
const LETTER_G = 0x47;

/** The width of a line of an IGES file: the section letter is in column 73. */
const IGES_COLUMNS = 72;

function unsupported(format: string, what: string): RenderError {
  return new RenderError("E_UNSUPPORTED", `the ${format} file has the length unit ${what}, which the reader does not convert`);
}

/** The text of a unit, with the white space made single and the length cut, for an error message. */
function shown(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > MAX_TEXT ? `${flat.slice(0, MAX_TEXT)}...` : flat;
}

/** Copies the bytes from `from` up to `to` into a text, and counts the copy. */
function decode(bytes: Uint8Array, from: number, to: number): string {
  if (to <= from) return "";
  countCopy(to - from);
  return LATIN1.decode(bytes.subarray(from, to));
}

/**
 * The position after the quoted string that starts at `open`. A doubled quote is one quote in the string. A string with
 * no end runs to the end of the bytes. The loop reads each byte of the string once; a search for a quote byte costs more
 * for the short strings of a STEP file.
 */
function skipString(bytes: Uint8Array, open: number): number {
  const size = bytes.length;
  let at = open + 1;
  while (at < size) {
    if (bytes[at] !== QUOTE) at += 1;
    else if (bytes[at + 1] === QUOTE) at += 2;
    else return at + 1;
  }
  return size;
}

/** The position after the comment that starts at `open` (a slash and a star). A comment with no end runs to the end. */
function skipComment(bytes: Uint8Array, open: number): number {
  const size = bytes.length;
  let at = open + 2;
  while (at < size) {
    if (bytes[at] === STAR && bytes[at + 1] === SLASH) return at + 2;
    at += 1;
  }
  return size;
}

/**
 * Calls `visit` with the start and the end of each record of a STEP file that holds the word `_UNIT`. A record is the
 * bytes up to a semicolon. A semicolon in a quoted string or in a comment does not end a record, and a `_UNIT` in a
 * string or in a comment does not count. Only a record with this word can name a unit, so the other records are never
 * copied. The loop moves forward in each step, and a string or a comment is skipped with one search, so the scan reads
 * each byte of the file once.
 */
function forEachUnitRecord(bytes: Uint8Array, visit: (start: number, end: number) => void): void {
  const size = bytes.length;
  let start = 0;
  let named = false;
  let at = 0;
  while (at < size) {
    const byte = bytes[at];
    if (byte === SEMICOLON) {
      countRead(start, at + 1);
      if (named) visit(start, at);
      named = false;
      start = at + 1;
      at = start;
    } else if (byte === QUOTE) {
      at = skipString(bytes, at);
    } else if (byte === SLASH && bytes[at + 1] === STAR) {
      at = skipComment(bytes, at);
    } else if (byte === UNDERSCORE && bytes[at + 1] === 0x55 && bytes[at + 2] === 0x4e && bytes[at + 3] === 0x49 && bytes[at + 4] === 0x54) {
      named = true;
      at += 5;
    } else {
      at += 1;
    }
  }
  if (start < size) {
    countRead(start, size);
    if (named) visit(start, size);
  }
}

/** Whether a byte is white space. */
function isBlank(byte: number | undefined): boolean {
  return byte === 0x20 || byte === 0x09 || byte === 0x0a || byte === 0x0d || byte === 0x0b || byte === 0x0c;
}

/** The position of the first byte from `from` that is not white space or a comment, but not past `end`. */
function skipBlank(bytes: Uint8Array, from: number, end: number): number {
  let at = from;
  while (at < end) {
    if (isBlank(bytes[at])) at += 1;
    else if (bytes[at] === SLASH && bytes[at + 1] === STAR) at = Math.min(skipComment(bytes, at), end);
    else break;
  }
  return at;
}

/** The reference number of the entity that a record defines, and the position of the text after its equals sign. */
function entityHeader(bytes: Uint8Array, start: number, end: number): { id: number; bodyStart: number } | undefined {
  let at = skipBlank(bytes, start, end);
  if (at >= end || bytes[at] !== HASH) return undefined;
  at += 1;
  let id = 0;
  const digits = at;
  while (at < end && (bytes[at] as number) >= 0x30 && (bytes[at] as number) <= 0x39) {
    id = id * 10 + ((bytes[at] as number) - 0x30);
    at += 1;
  }
  if (at === digits) return undefined;
  at = skipBlank(bytes, at, end);
  if (at >= end || bytes[at] !== EQUALS) return undefined;
  countRead(start, at + 1);
  return { id, bodyStart: at + 1 };
}

/**
 * The text of the bytes from `from` up to `end` with each quoted string made empty (`'a''b'` is `''`) and each comment
 * made one space. Only this text is searched for a unit word, so a unit word in a string is not read. The strings and
 * the comments are never copied.
 */
function plainText(bytes: Uint8Array, from: number, end: number): string {
  const parts: string[] = [];
  let piece = from;
  let at = from;
  while (at < end) {
    const byte = bytes[at];
    if (byte === QUOTE) {
      parts.push(decode(bytes, piece, at), "''");
      at = Math.min(skipString(bytes, at), end);
      piece = at;
    } else if (byte === SLASH && bytes[at + 1] === STAR) {
      parts.push(decode(bytes, piece, at), " ");
      at = Math.min(skipComment(bytes, at), end);
      piece = at;
    } else {
      at += 1;
    }
  }
  count(end - from);
  parts.push(decode(bytes, piece, end));
  return parts.join("");
}

const LENGTH_UNIT_WORD = /\bLENGTH_UNIT\b/;

/** The list of units of each `GLOBAL_UNIT_ASSIGNED_CONTEXT` of a STEP record. */
const UNIT_CONTEXT = /GLOBAL_UNIT_ASSIGNED_CONTEXT\s*\(\s*\(([^()]*)\)\s*\)/g;

const REFERENCE = /#(\d+)/g;
const CONVERSION_BASED = /CONVERSION_BASED_UNIT\s*\(/;
const SI_METRE = /SI_UNIT\s*\(\s*(?:\$|\.([A-Z_]+)\.)\s*,\s*\.METRE\.\s*\)/;

/**
 * Checks one length unit entity of a STEP file. Throws E_UNSUPPORTED for a unit that the reader does not convert. A
 * conversion based unit (inch, foot, yard or any other name) is converted by the factor that the file gives, whatever
 * its name, so the check accepts each of them.
 */
function checkStepUnit(entity: string): void {
  if (CONVERSION_BASED.test(entity)) return;
  const si = SI_METRE.exec(entity);
  if (si !== null) {
    const prefix = si[1];
    if (prefix !== undefined && !STEP_SI_PREFIXES.includes(prefix)) throw unsupported("step", `"${prefix}" metre (an SI prefix)`);
    return;
  }
  throw unsupported("step", `"${shown(entity)}"`);
}

/**
 * Checks the length units that the unit contexts of a STEP file name. The scan splits the file into records once. A
 * record that holds `_UNIT` is read as text with its strings removed: an entity with a `LENGTH_UNIT` is a unit, and
 * each `GLOBAL_UNIT_ASSIGNED_CONTEXT` names the units that it uses. A file with no unit context is left to the reader.
 */
function checkStep(bytes: Uint8Array): void {
  const units = new Map<number, string>();
  const used = new Set<number>();
  forEachUnitRecord(bytes, (start, end) => {
    const header = entityHeader(bytes, start, end);
    if (header === undefined) return;
    const body = plainText(bytes, header.bodyStart, end);
    count(2 * body.length);
    if (LENGTH_UNIT_WORD.test(body)) units.set(header.id, body);
    for (const context of body.matchAll(UNIT_CONTEXT)) {
      for (const ref of (context[1] as string).matchAll(REFERENCE)) used.add(Number(ref[1]));
    }
  });
  for (const id of used) {
    const entity = units.get(id);
    if (entity !== undefined) checkStepUnit(entity);
  }
}

/**
 * The global section of an IGES file in fixed format: columns 1 to 72 of each line that has G in column 73. The scan
 * stops at the first line after the section, so it reads no data of the model.
 */
function igesGlobalSection(bytes: Uint8Array): string | undefined {
  const parts: string[] = [];
  for (let position = 0; position < bytes.length; ) {
    const end = bytes.indexOf(NEWLINE, position);
    const stop = end < 0 ? bytes.length : end;
    countRead(position, stop + 1);
    const section = stop - position > IGES_COLUMNS ? bytes[position + IGES_COLUMNS] : undefined;
    if (section === LETTER_G) parts.push(decode(bytes, position, position + IGES_COLUMNS));
    else if (parts.length > 0) break;
    position = stop + 1;
  }
  return parts.length > 0 ? parts.join("") : undefined;
}

/**
 * The parameters of the global section from parameter 3 on, as text. A Hollerith string (`5HINCH`) gives its text, so
 * a delimiter inside it does not split it. Parameters 1 and 2 give the delimiters; an empty one is the default. The
 * loop moves forward in each step and reads each character of the section once (a failed Hollerith match reads only
 * the digits that the loop then reads again as one parameter), so its work is in proportion to the length of the section.
 */
function igesParameters(global: string): string[] {
  let delimiter = ",";
  let record = ";";
  let i = 0;
  if (global.startsWith("1H")) {
    delimiter = global[2] ?? ",";
    i = 3;
  }
  if (global[i] === delimiter) i += 1;
  if (global.startsWith("1H", i)) {
    record = global[i + 2] ?? ";";
    i += 3;
  }
  if (global[i] === delimiter) i += 1;
  const out: string[] = [];
  const hollerith = /(\d+)H/y;
  while (i < global.length && global[i] !== record) {
    const tokenStart = i;
    hollerith.lastIndex = i;
    const string = hollerith.exec(global);
    if (string !== null) {
      const start = i + string[0].length;
      out.push(global.slice(start, start + Number(string[1])));
      i = start + Number(string[1]);
    } else {
      let j = i;
      while (j < global.length && global[j] !== delimiter && global[j] !== record) j += 1;
      out.push(global.slice(i, j).trim());
      i = j;
    }
    countRead(tokenStart, Math.min(i, global.length));
    if (global[i] === delimiter) i += 1;
    else break;
  }
  return out;
}

/** The index of parameter 14 (the units flag) in the list that `igesParameters` gives; parameter 15 follows it. */
const IGES_FLAG_INDEX = 11;

/** Checks the unit of an IGES file. A file with no fixed format global section is left to the reader. */
function checkIges(bytes: Uint8Array): void {
  const global = igesGlobalSection(bytes);
  if (global === undefined) return;
  const parameters = igesParameters(global);
  if (parameters.length <= IGES_FLAG_INDEX) return;
  const flagText = parameters[IGES_FLAG_INDEX] as string;
  const flag = flagText === "" ? IGES_DEFAULT_FLAG : Number(flagText);
  if (!Number.isInteger(flag)) throw unsupported("iges", `flag "${shown(flagText)}"`);
  if (flag === IGES_NAMED_FLAG) {
    const name = (parameters[IGES_FLAG_INDEX + 1] ?? "").trim();
    if (!IGES_UNIT_NAMES.includes(name)) {
      throw unsupported("iges", name === "" ? "flag 3 with no unit name" : `"${shown(name)}" (units flag 3)`);
    }
    return;
  }
  if (!IGES_UNIT_FLAGS.includes(flag)) throw unsupported("iges", `flag ${flag}`);
}

/**
 * Checks the length unit that a STEP or IGES file declares. Throws E_UNSUPPORTED, with the unit in the message, for a
 * unit that the reader does not convert. A file that declares no unit in a form that this check knows is left to the
 * reader. The check reads the bytes and copies only the records that name a unit.
 */
export function checkFileUnit(format: "step" | "iges", bytes: Uint8Array): void {
  if (format === "step") checkStep(bytes);
  else checkIges(bytes);
}
