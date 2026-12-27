/**
 * The record reader of an SD file (structure-data file): many V2000 Molfiles in one text, each with data fields and a
 * line `$$$$` after it. The reader splits the records and reads the fields in one forward scan of the lines. It keeps
 * the text of each Molfile and does not read it: the Molfile check of `source.ts` does, for each record that is used.
 */
import { isRenderError, RenderError, copyError, stageError, type ErrorLimit } from "../errors.ts";
import { checkMolfile, rejectControlChars, type ChemSource } from "./source.ts";

/** The largest number of records of one SD file. */
export const MAX_SDF_RECORDS = 1000;

/** The largest number of data fields of one record. */
export const MAX_SDF_FIELDS = 64;

/** The longest name of a data field, and the longest first line of a Molfile, in characters. */
export const MAX_SDF_NAME_CHARS = 80;

/** The longest value of a data field, in characters. The line feed between two lines of a value counts. */
export const MAX_SDF_VALUE_CHARS = 1000;

/** The largest number of records of one grid. */
export const MAX_SDF_GRID = 64;

/** The largest number of columns of a grid. */
export const MAX_SDF_COLUMNS = 8;

/** One data field of a record. */
export interface SdfField {
  /** The name between the angle brackets of the header line. */
  name: string;
  /** The lines of the value, joined with a line feed. */
  value: string;
  /** The one-based source line of the header line. */
  line: number;
}

/** One record of an SD file. */
export interface SdfRecord {
  /** The number of the record in the file, from 1. */
  number: number;
  /** The one-based source line of the first line of the record. */
  line: number;
  /** The first line of the Molfile without the blanks at its two ends. Absent when that line is empty. */
  name?: string;
  /** The lines of the Molfile to `M  END`, with LF line ends. */
  molfile: string;
  /** The data fields, in the order of the record. */
  fields: SdfField[];
}

/** The error of a line of an SD file. The message starts with the one-based line, and the error holds that line. */
function sdfError(code: "E_INPUT" | ErrorLimit, lineIndex: number, message: string): RenderError {
  return stageError(code, `SDF line ${lineIndex + 1}: ${message}`, { line: lineIndex + 1 });
}

/** Tells whether the line ends a record: `$$$$` at the start of the line, then blanks only. */
function isRecordEnd(line: string): boolean {
  return line.trimEnd() === "$$$$";
}

/** Tells whether the line holds blanks only. */
function isEmpty(line: string): boolean {
  return line.trim() === "";
}

/**
 * Counts the records with no read of a record: the lines `$$$$`, and one more when text follows the last of them. A
 * count over MAX_SDF_RECORDS rejects with E_LIMIT, so a file of very many records rejects before a record is kept.
 */
function checkRecordCount(lines: readonly string[]): void {
  let count = 0;
  let open = false;
  for (const line of lines) {
    if (isRecordEnd(line)) {
      count++;
      open = false;
    } else if (!isEmpty(line)) {
      open = true;
    }
  }
  if (count + (open ? 1 : 0) > MAX_SDF_RECORDS) {
    throw new RenderError("E_LIMIT", `the SD file has more than ${MAX_SDF_RECORDS} records`, { limit: "unregistered" });
  }
}

/**
 * Reads the name of a data field from its header line: the text between the first `<` and the next `>`. A header line
 * starts with `>`. Thus a line with no `<` finds that first character, and the comparison rejects the line.
 */
function fieldName(line: string, lineIndex: number): string {
  const open = line.indexOf("<");
  const close = line.indexOf(">", open + 1);
  if (close <= open + 1) throw sdfError("E_INPUT", lineIndex, "the data header has no field name in angle brackets");
  const name = line.slice(open + 1, close);
  if (name.length > MAX_SDF_NAME_CHARS) {
    throw sdfError("unregistered", lineIndex, `the field name has ${name.length} characters; the limit is ${MAX_SDF_NAME_CHARS} characters`);
  }
  return name;
}

/**
 * Reads the records of an SD file. A control character rejects with E_INPUT. The record count is checked first. Then
 * one forward scan reads each record: the Molfile to its line `M  END`, the data fields and the line `$$$$`. The last
 * record needs no line `$$$$`. A line outside this shape rejects with E_INPUT, and a text over a limit rejects with
 * E_LIMIT. Each error of a line holds that line. The Molfile of a record is not checked here.
 */
export function readSdf(source: string): SdfRecord[] {
  rejectControlChars(source, "SD file");
  const lines = source.split(/\r\n|\n|\r/);
  checkRecordCount(lines);
  const records: SdfRecord[] = [];
  let index = 0;
  while (index < lines.length) {
    const start = index;
    const number = records.length + 1;
    let blank = true;
    while (index < lines.length && !isRecordEnd(lines[index] as string) && (lines[index] as string).trimEnd() !== "M  END") {
      if (!isEmpty(lines[index] as string)) blank = false;
      index++;
    }
    if (index === lines.length && blank) break;
    if (index === lines.length || isRecordEnd(lines[index] as string)) {
      throw sdfError("E_INPUT", start, blank ? `record ${number} holds no Molfile` : `record ${number} has no line M  END`);
    }
    const name = (lines[start] as string).trim();
    if (name.length > MAX_SDF_NAME_CHARS) {
      throw sdfError("unregistered", start, `the first line of record ${number} has ${name.length} characters; the limit is ${MAX_SDF_NAME_CHARS} characters`);
    }
    const molfile = lines.slice(start, index + 1).join("\n") + "\n";
    index++;
    const fields: SdfField[] = [];
    const names = new Set<string>();
    while (index < lines.length && !isRecordEnd(lines[index] as string)) {
      const header = lines[index] as string;
      if (isEmpty(header)) {
        index++;
        continue;
      }
      if (!header.startsWith(">")) throw sdfError("E_INPUT", index, "the line is not a data header, an empty line or $$$$");
      const field = fieldName(header, index);
      if (names.has(field)) throw sdfError("E_INPUT", index, `record ${number} has two data fields with the name ${field}`);
      if (fields.length === MAX_SDF_FIELDS) throw sdfError("unregistered", index, `record ${number} has more than ${MAX_SDF_FIELDS} data fields`);
      names.add(field);
      const headerIndex = index++;
      const value: string[] = [];
      let length = 0;
      while (index < lines.length && !isEmpty(lines[index] as string) && !isRecordEnd(lines[index] as string)) {
        length += (lines[index] as string).length + (value.length > 0 ? 1 : 0);
        if (length > MAX_SDF_VALUE_CHARS) {
          throw sdfError("unregistered", index, `the value of the field ${field} has more than ${MAX_SDF_VALUE_CHARS} characters`);
        }
        value.push(lines[index] as string);
        index++;
      }
      fields.push({ name: field, value: value.join("\n"), line: headerIndex + 1 });
    }
    index++;
    records.push({ number, line: start + 1, ...(name === "" ? {} : { name }), molfile, fields });
  }
  if (records.length === 0) throw new RenderError("E_INPUT", "the SD file holds no record");
  return records;
}

/** Selects the record with the number, from 1. A number over the record count rejects with E_INPUT and the two numbers. */
export function selectSdfRecord(records: readonly SdfRecord[], number: number): SdfRecord {
  const record = records[number - 1];
  if (record === undefined) {
    throw new RenderError("E_INPUT", `the option record is ${number}; the SD file has ${records.length} ${records.length === 1 ? "record" : "records"}`);
  }
  return record;
}

/**
 * Checks the Molfile of one record with the Molfile check and its limits. An error keeps its code. Its message starts
 * with the number of the record. Its line is the source line of the fault when the scan knows it, and the first line
 * of the record if not.
 */
export function checkSdfRecord(record: SdfRecord): ChemSource {
  try {
    return checkMolfile(record.molfile, record.line);
  } catch (error) {
    if (!isRenderError(error)) throw error;
    throw copyError(error, `SDF record ${record.number}: ${error.message}`, { line: error.line ?? record.line });
  }
}
