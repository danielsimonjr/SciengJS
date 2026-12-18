import { RenderError } from "./errors.ts";

/**
 * The codes of a diagnostic. The list is a public contract: the design holds the meaning of each code. A later release
 * can add a code, so a caller must accept a code that it does not know.
 */
export const DIAGNOSTIC_CODES = ["E_INPUT", "E_UNSUPPORTED", "E_LIMIT", "E_TIMEOUT", "W_STAGE", "I_NO_CHECK"] as const;

/** One of the codes of a diagnostic. */
export type DiagnosticCode = (typeof DIAGNOSTIC_CODES)[number];

/** The severity of a diagnostic. An `error` means that a render of the source rejects. */
export type DiagnosticSeverity = "error" | "warning" | "info";

/** One finding about a source: a fault, a warning of a stage, or the note that a stage has no check. */
export interface Diagnostic {
  code: DiagnosticCode;
  /** The message of the render error, or the text of the warning, that a render gives for the same finding. */
  message: string;
  severity: DiagnosticSeverity;
  /** The one-based source line, when the stage knows it. */
  line?: number;
  /** The one-based column on `line`, in UTF-16 code units, when the stage knows it. */
  column?: number;
}

/** The codes of a render error that describe a fault of the source. An error with another code is not a diagnostic. */
const SOURCE_FAULT_CODES: readonly string[] = ["E_INPUT", "E_UNSUPPORTED", "E_LIMIT", "E_TIMEOUT"];

/** Whether a render error describes a fault of the source, so that a check reports it as a diagnostic. */
export function isSourceFault(error: RenderError): boolean {
  return SOURCE_FAULT_CODES.includes(error.code);
}

/** The diagnostic of a render error that describes a fault of the source. It keeps the code, the message and the position. */
export function errorDiagnostic(error: RenderError): Diagnostic {
  const out: Diagnostic = { code: error.code as DiagnosticCode, severity: "error", message: error.message };
  if (error.line !== undefined) {
    out.line = error.line;
    if (error.column !== undefined) out.column = error.column;
  }
  return out;
}

/** The start of a warning text that names its source line. */
const LINE_PREFIX = /^line (\d+):/;

/** The diagnostic of one warning text of a stage. A text that starts with `line <n>:` gives that line. */
export function warningDiagnostic(text: string): Diagnostic {
  const out: Diagnostic = { code: "W_STAGE", severity: "warning", message: text };
  const match = LINE_PREFIX.exec(text);
  if (match !== null) out.line = Number(match[1]);
  return out;
}

/** The most code points of a warning that the engine returns. A longer warning is cut. */
export const MAX_WARNING_CODE_POINTS = 512;

/**
 * The most code points of an error message that the engine returns. A longer message is cut. The engine writes some
 * messages of more than MAX_WARNING_CODE_POINTS, for example a time limit of the browser stage with the time of each step.
 */
export const MAX_ERROR_CODE_POINTS = 2048;

/** The most warnings that a result lists before the last warning with the count of the rest. */
export const MAX_RETURNED_WARNINGS = 100;

/**
 * The characters of a warning that the engine writes as an escape, by Unicode property: each default ignorable code
 * point, each format character (general category Cf), each lone surrogate (general category Cs), each control character
 * (U+0000 to U+001F and U+007F to U+009F), U+2028 and U+2029. A reader does not see these characters, or they change the
 * order or the lines of the text. The bidirectional controls, the zero width characters, the variation selectors and the
 * tag characters are in the set. With the flag `u`, a pair of surrogates is one code point outside the set.
 */
const ESCAPED = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cs}\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;

/** The code points of the count ` [N more]` other than the digits of N. */
const COUNT_CODE_POINTS = " [ more]".length;

/** The escape of one code point: `\uXXXX` in the Basic Multilingual Plane and for a lone surrogate, `\u{XXXXX}` outside it. */
function escapeOf(codePoint: number): string {
  const hex = codePoint.toString(16).toUpperCase();
  return codePoint > 0xffff ? `\\u{${hex}}` : `\\u${hex.padStart(4, "0")}`;
}

/** One character of a warning as the engine returns it: the escape of the character, or the character. */
function pieceOf(char: string): string {
  return ESCAPED.test(char) ? escapeOf(char.codePointAt(0)!) : char;
}

/** The count of the code points of a piece. An escape is ASCII, so its length is its count. Any other piece is one. */
function pieceSize(char: string, piece: string): number {
  return piece === char ? 1 : piece.length;
}

/** The escaped start of a text with `room` code points or fewer, and its count. The start ends at the first piece that does not fit. */
function escapedStart(text: string, room: number): { kept: string; count: number } {
  let kept = "";
  let count = 0;
  for (const char of text) {
    const piece = pieceOf(char);
    const size = pieceSize(char, piece);
    if (count + size > room) break;
    kept += piece;
    count += size;
  }
  return { kept, count };
}

/**
 * A text of a warning or of an error message as the engine returns it, with at most `limit` code points. Each warning
 * of a render, of `renderAll` and of `check` goes through this function at the API boundary. Each character of ESCAPED
 * becomes an escape. Then a text of more than `limit` code points keeps its start and gets ` [N more]`, where N is the
 * count of the code points that were cut. The start keeps room for the count, so the text with the count has `limit`
 * code points or fewer. The cut does not divide an escape. A text with no such character and no more code points is
 * returned as it is. The result holds no character of ESCAPED and is not too long, so a second pass does not change it.
 */
export function returnedText(text: string, limit: number): string {
  if (text.length <= limit && !ESCAPED.test(text)) return text;
  let total = 0;
  for (const char of text) total += pieceSize(char, pieceOf(char));
  if (total <= limit) return escapedStart(text, total).kept;
  // N has at most as many digits as the total. The first count of digits that holds N gives the longest start.
  for (let digits = 1; ; digits += 1) {
    const { kept, count } = escapedStart(text, limit - COUNT_CODE_POINTS - digits);
    const more = total - count;
    if (String(more).length <= digits) return `${kept} [${more} more]`;
  }
}

/**
 * A render error as the engine returns it. The message goes through `returnedText` with MAX_ERROR_CODE_POINTS. An error
 * of this module with a message that does not change is returned as it is. Any other error becomes a new RenderError with
 * the new message and with the code, the line, the column and the cause of the error. Thus `instanceof RenderError` holds
 * for the caller, also for an error of another copy of the errors module.
 */
export function returnedError(error: RenderError): RenderError {
  const message = returnedText(error.message, MAX_ERROR_CODE_POINTS);
  if (message === error.message && error instanceof RenderError) return error;
  const out = new RenderError(error.code, message, { line: error.line, column: error.column });
  if (error.cause !== undefined) out.cause = error.cause;
  return out;
}

/**
 * A diagnostic of `check` as the engine returns it. The message of an error goes through `returnedText` with the bound of
 * an error message, so that it equals the message of the render error. Each other message has the bound of a warning.
 */
export function returnedDiagnostic(diagnostic: Diagnostic): Diagnostic {
  const limit = diagnostic.severity === "error" ? MAX_ERROR_CODE_POINTS : MAX_WARNING_CODE_POINTS;
  return { ...diagnostic, message: returnedText(diagnostic.message, limit) };
}

/**
 * Caps the warnings of a list. A list with MAX_RETURNED_WARNINGS + 1 warnings or fewer does not change: a count in place
 * of the last warning does not make the list shorter. A longer list keeps each item that is not a warning, and its first
 * MAX_RETURNED_WARNINGS warnings. Directly after the last kept warning, one item from `countItem` gives the text
 * `N more warnings are not shown`, where N is the number of the warnings that the cap removed. N is 2 or more. A capped
 * list holds MAX_RETURNED_WARNINGS + 1 warnings, so a second pass does not change it.
 */
function capped<T>(items: readonly T[], isWarning: (item: T) => boolean, countItem: (text: string) => T): T[] {
  let total = 0;
  for (const item of items) if (isWarning(item)) total += 1;
  if (total <= MAX_RETURNED_WARNINGS + 1) return [...items];
  const out: T[] = [];
  let kept = 0;
  for (const item of items) {
    if (!isWarning(item)) {
      out.push(item);
    } else if (kept < MAX_RETURNED_WARNINGS) {
      out.push(item);
      kept += 1;
      if (kept === MAX_RETURNED_WARNINGS) out.push(countItem(`${total - MAX_RETURNED_WARNINGS} more warnings are not shown`));
    }
  }
  return out;
}

/**
 * The warning texts of a render with the cap of the engine. The worker applies it before it posts its result, and the API
 * boundary applies it again after it adds the warnings of a failed cleanup.
 */
export function cappedWarnings(warnings: readonly string[]): string[] {
  return capped(warnings, () => true, (text) => text);
}

/**
 * The diagnostics of a check with the cap of the engine on the warning diagnostics. Each error and each info diagnostic
 * stays. The count is a `W_STAGE` diagnostic with no line.
 */
export function cappedDiagnostics(diagnostics: readonly Diagnostic[]): Diagnostic[] {
  return capped(diagnostics, (diagnostic) => diagnostic.severity === "warning", warningDiagnostic);
}
