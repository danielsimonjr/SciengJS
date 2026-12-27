import { RenderError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { count } from "../scan-work.ts";

/** The most cells of one notebook. One more cell rejects with E_LIMIT. */
export const MAX_NOTEBOOK_CELLS = 2000;

/** The most outputs of one cell. One more output rejects with E_LIMIT. */
export const MAX_CELL_OUTPUTS = 200;

/** The most characters of the text of one notebook: each cell source and each text of an output that the engine can show. */
export const MAX_NOTEBOOK_TEXT = 8388608;

/** The longest name of a MIME type or of an output type that a warning shows, in characters. */
const MAX_NAME_CHARS = 64;

/** The language of a notebook: a plain name of 32 characters at most. The name goes into a class name and into a fence. */
const LANGUAGE = /^[A-Za-z0-9_+#.-]{1,32}$/;

/** The MIME types of a result that the engine uses. The reader keeps the text of these types only. */
export const USED_MIME_TYPES = ["image/png", "image/jpeg", "image/svg+xml", "text/latex", "text/plain"] as const;

/** One MIME type that the engine uses. */
export type UsedMime = (typeof USED_MIME_TYPES)[number];

/** The MIME types whose text counts in `MAX_NOTEBOOK_TEXT`. The image limits bound the other types. */
const TEXT_MIME_TYPES: readonly UsedMime[] = ["text/latex", "text/plain"];

/** One stored output of a code cell. `other` holds the names of the MIME types that the engine does not use. */
export type NotebookOutput =
  | { kind: "stream"; name: "stdout" | "stderr"; text: string }
  | { kind: "error"; ename: string; evalue: string; traceback: string[] }
  | { kind: "result"; count: number | null; data: Partial<Record<UsedMime, string>>; other: string[] }
  | { kind: "unknown"; type: string };

/** One cell of a notebook. */
export type NotebookCell = { kind: "markdown" | "raw"; source: string } | { kind: "code"; source: string; count: number | null; outputs: NotebookOutput[] };

/** A notebook that the reader read. `language` is the empty text when the notebook names no plain language. */
export interface Notebook {
  minor: number;
  language: string;
  cells: NotebookCell[];
  warnings: string[];
}

const fault = (message: string): RenderError => new RenderError("E_INPUT", message);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The value of an own key of an object. A key of the prototype gives undefined. */
function own(record: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/** A name for a message: the first `MAX_NAME_CHARS` characters. */
function cut(name: string): string {
  return name.length > MAX_NAME_CHARS ? `${name.slice(0, MAX_NAME_CHARS)}...` : name;
}

/**
 * Checks the nesting of a JSON text in one linear scan, before JSON.parse reads the text. Each `[` and each `{` outside
 * a string adds a level. A text that nests deeper than MAX_NESTING rejects with E_LIMIT, with the line and the column
 * of the bracket that passes the bound.
 */
function checkNesting(text: string): void {
  let depth = 0;
  let inString = false;
  let line = 1;
  let lineStart = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 10) {
      line += 1;
      lineStart = index + 1;
    } else if (inString) {
      if (code === 92) index += 1;
      else if (code === 34) inString = false;
    } else if (code === 34) {
      inString = true;
    } else if (code === 91 || code === 123) {
      depth += 1;
      if (depth > MAX_NESTING) throw nestingError("notebook JSON", line, index - lineStart + 1);
    } else if (code === 93 || code === 125) {
      depth -= 1;
    }
  }
  count(text.length);
}

/**
 * The line and the column of the position that a message of the JSON parser gives, as `at position N`. V8 writes the
 * position in most messages. A message with no position gives undefined, and so does a position after the end.
 */
export function jsonPosition(message: string, source: string): { line: number; column: number } | undefined {
  const match = /at position (\d{1,15})/.exec(message);
  if (match === null) return undefined;
  const position = Number(match[1]);
  if (position > source.length) return undefined;
  let line = 1;
  let lineStart = 0;
  for (let index = source.indexOf("\n"); index >= 0 && index < position; index = source.indexOf("\n", index + 1)) {
    line += 1;
    lineStart = index + 1;
  }
  count(position);
  return { line, column: position - lineStart + 1 };
}

/** The count of the text of the notebook during a read. */
interface ReadState {
  text: number;
}

/** Reads a text value: a string, or a list of strings that are joined with no separator. `counted` adds its length to the text of the notebook. */
function readText(value: unknown, place: string, what: string, state: ReadState, counted = true): string {
  const parts = typeof value === "string" ? [value] : value;
  if (!Array.isArray(parts) || parts.some((part) => typeof part !== "string")) throw fault(`${place}: ${what} must be a string or a list of strings`);
  if (counted) {
    for (const part of parts as string[]) state.text += part.length;
    if (state.text > MAX_NOTEBOOK_TEXT) throw new RenderError("E_LIMIT", `${place}: the text of the notebook is more than ${MAX_NOTEBOOK_TEXT} characters (MAX_NOTEBOOK_TEXT)`, { limit: "unregistered" });
  }
  return (parts as string[]).join("");
}

/** Reads an execution count: a whole number, or null when the key is null or absent. */
function readCount(value: unknown, place: string): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value)) throw fault(`${place}: the execution_count must be a whole number or null`);
  return value;
}

/** Reads an optional string key of an error output. Its length counts in the text of the notebook. */
function readName(value: unknown, place: string, key: string, state: ReadState): string {
  if (value === undefined) return "";
  if (typeof value !== "string") throw fault(`${place}: the ${key} must be a string`);
  return readText(value, place, `the ${key}`, state);
}

function readOutput(value: unknown, place: string, state: ReadState): NotebookOutput {
  if (!isRecord(value)) throw fault(`${place}: an output must be an object`);
  const type = own(value, "output_type");
  if (typeof type !== "string") throw fault(`${place}: the output_type must be a string`);
  if (type === "stream") {
    const name = own(value, "name");
    if (name !== "stdout" && name !== "stderr") throw fault(`${place}: the name of a stream must be stdout or stderr`);
    return { kind: "stream", name, text: readText(own(value, "text"), place, "the text", state) };
  }
  if (type === "error") {
    const ename = readName(own(value, "ename"), place, "ename", state);
    const evalue = readName(own(value, "evalue"), place, "evalue", state);
    const lines = Object.hasOwn(value, "traceback") ? value.traceback : [];
    if (!Array.isArray(lines) || lines.some((line) => typeof line !== "string")) throw fault(`${place}: the traceback must be a list of strings`);
    readText(lines, place, "the traceback", state);
    return { kind: "error", ename, evalue, traceback: lines as string[] };
  }
  if (type === "execute_result" || type === "display_data") {
    const data = own(value, "data");
    if (!isRecord(data)) throw fault(`${place}: the data of a result must be an object`);
    const used: Partial<Record<UsedMime, string>> = {};
    const other: string[] = [];
    for (const key of Object.keys(data)) {
      const mime = USED_MIME_TYPES.find((name) => name === key);
      if (mime === undefined) other.push(cut(key));
      else used[mime] = readText(data[key], place, `the value of ${mime}`, state, TEXT_MIME_TYPES.includes(mime));
    }
    return { kind: "result", count: type === "execute_result" ? readCount(own(value, "execution_count"), place) : null, data: used, other };
  }
  return { kind: "unknown", type: cut(type) };
}

function readCell(value: unknown, number: number, state: ReadState): NotebookCell {
  const place = `cell ${number}`;
  if (!isRecord(value)) throw fault(`${place}: a cell must be an object`);
  const type = own(value, "cell_type");
  if (type !== "markdown" && type !== "code" && type !== "raw") throw fault(`${place}: the cell_type must be markdown, code or raw`);
  const source = readText(own(value, "source"), place, "the source", state);
  if (type !== "code") return { kind: type, source };
  const outputs = Object.hasOwn(value, "outputs") ? value.outputs : [];
  if (!Array.isArray(outputs)) throw fault(`${place}: the outputs must be a list`);
  if (outputs.length > MAX_CELL_OUTPUTS) {
    throw new RenderError("E_LIMIT", `${place}: the cell holds ${outputs.length} outputs; the limit is ${MAX_CELL_OUTPUTS} (MAX_CELL_OUTPUTS)`, { limit: "unregistered" });
  }
  const count = readCount(own(value, "execution_count"), place);
  return { kind: "code", source, count, outputs: outputs.map((output, index) => readOutput(output, `${place}, output ${index + 1}`, state)) };
}

/** The first plain string of the two places that name the language of a notebook, or undefined. */
function languageOf(metadata: Record<string, unknown>): string | undefined {
  const kernel = own(metadata, "kernelspec");
  const info = own(metadata, "language_info");
  const names = [isRecord(kernel) ? own(kernel, "language") : undefined, isRecord(info) ? own(info, "name") : undefined];
  return names.find((name): name is string => typeof name === "string" && name !== "");
}

/**
 * Reads a Jupyter notebook of format 4. The source is strict JSON: a text that JSON.parse refuses rejects with E_INPUT,
 * with the line and the column when the parser gives a position. A fault of the structure rejects with E_INPUT and the
 * number of the cell. A format other than 4 rejects with E_UNSUPPORTED. A notebook over a limit rejects with E_LIMIT.
 * The reader runs no code and reads no image. `parse` is the JSON parser: a test gives another one.
 */
export function readNotebook(source: string, parse: (text: string) => unknown = JSON.parse): Notebook {
  checkNesting(source);
  let parsed: unknown;
  try {
    parsed = parse(source);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new RenderError("E_INPUT", `the notebook source must be JSON: ${detail}`, jsonPosition(detail, source) ?? {});
  }
  if (!isRecord(parsed)) throw fault("the notebook source must be a JSON object");
  const format = own(parsed, "nbformat");
  if (typeof format !== "number" || !Number.isInteger(format)) throw fault("the key nbformat of the notebook must be a whole number");
  if (format !== 4) throw new RenderError("E_UNSUPPORTED", `the notebook has format ${format}; the engine reads format 4 only`);
  const minor = Object.hasOwn(parsed, "nbformat_minor") ? parsed.nbformat_minor : 0;
  if (typeof minor !== "number" || !Number.isInteger(minor)) throw fault("the key nbformat_minor of the notebook must be a whole number");
  const metadata = Object.hasOwn(parsed, "metadata") ? parsed.metadata : {};
  if (!isRecord(metadata)) throw fault("the key metadata of the notebook must be an object");
  const cells = own(parsed, "cells");
  if (!Array.isArray(cells)) throw fault("the key cells of the notebook must be a list");
  if (cells.length > MAX_NOTEBOOK_CELLS) {
    throw new RenderError("E_LIMIT", `the notebook holds ${cells.length} cells; the limit is ${MAX_NOTEBOOK_CELLS} (MAX_NOTEBOOK_CELLS)`, { limit: "unregistered" });
  }
  const warnings: string[] = [];
  const named = languageOf(metadata);
  const plain = named !== undefined && LANGUAGE.test(named);
  if (named !== undefined && !plain) warnings.push("the language of the notebook is not a plain name; the code blocks get no language");
  const state: ReadState = { text: 0 };
  return { minor, language: plain ? named : "", cells: cells.map((cell, index) => readCell(cell, index + 1, state)), warnings };
}
