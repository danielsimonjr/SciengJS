import { RenderError } from "../errors.ts";

/**
 * The length unit that a STEP or IGES file declares. The reader of the files (occt-import-js) converts the lengths of a
 * file to the output unit, but it does not report a unit that it cannot convert: an unknown IGES unit name reads as
 * millimeters, an IGES units flag of 0 reads as inches, and an unknown STEP unit reads as an empty model. This module
 * reads the declared unit before the reader runs and rejects each unit that the reader does not convert correctly.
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

function unsupported(format: string, what: string): RenderError {
  return new RenderError("E_UNSUPPORTED", `the ${format} file has the length unit ${what}, which the reader does not convert`);
}

/** The text of a unit, with the white space made single and the length cut, for an error message. */
function shown(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > MAX_TEXT ? `${flat.slice(0, MAX_TEXT)}...` : flat;
}

/** Each entity of a STEP file whose text holds a `LENGTH_UNIT`. A search that stays inside one entity is linear. */
const LENGTH_UNIT_ENTITY = /#(\d+)\s*=\s*([^;]*?\bLENGTH_UNIT\b[^;]*);/g;

/** The list of units of each `GLOBAL_UNIT_ASSIGNED_CONTEXT` of a STEP file. */
const UNIT_CONTEXT = /GLOBAL_UNIT_ASSIGNED_CONTEXT\s*\(\s*\(([^()]*)\)\s*\)/g;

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

/** Checks the length units that the unit contexts of a STEP file name. A file with no unit context is left to the reader. */
function checkStep(text: string): void {
  const entities = new Map<number, string>();
  for (const match of text.matchAll(LENGTH_UNIT_ENTITY)) entities.set(Number(match[1]), match[2] as string);
  if (entities.size === 0) return;
  const checked = new Set<string>();
  for (const context of text.matchAll(UNIT_CONTEXT)) {
    for (const ref of (context[1] as string).matchAll(/#(\d+)/g)) {
      const entity = entities.get(Number(ref[1]));
      if (entity === undefined || checked.has(entity)) continue;
      checked.add(entity);
      checkStepUnit(entity);
    }
  }
}

/** The global section of an IGES file in fixed format: columns 1 to 72 of each line that has G in column 73. */
function igesGlobalSection(text: string): string | undefined {
  let found = "";
  let seen = false;
  for (let position = 0; position < text.length; ) {
    const end = text.indexOf("\n", position);
    const stop = end < 0 ? text.length : end;
    const section = stop - position > 72 ? text[position + 72] : undefined;
    if (section === "G") {
      found += text.slice(position, position + 72);
      seen = true;
    } else if (seen) {
      break;
    }
    position = stop + 1;
  }
  return seen ? found : undefined;
}

/**
 * The parameters of the global section from parameter 3 on, as text. A Hollerith string (`5HINCH`) gives its text, so
 * a delimiter inside it does not split it. Parameters 1 and 2 give the delimiters; an empty one is the default.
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
    if (global[i] === delimiter) i += 1;
    else break;
  }
  return out;
}

/** The index of parameter 14 (the units flag) in the list that `igesParameters` gives; parameter 15 follows it. */
const IGES_FLAG_INDEX = 11;

/** Checks the unit of an IGES file. A file with no fixed format global section is left to the reader. */
function checkIges(text: string): void {
  const global = igesGlobalSection(text);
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
 * reader.
 */
export function checkFileUnit(format: "step" | "iges", bytes: Uint8Array): void {
  const text = new TextDecoder("latin1").decode(bytes);
  if (format === "step") checkStep(text);
  else checkIges(text);
}
