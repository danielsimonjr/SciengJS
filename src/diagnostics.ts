import type { RenderError } from "./errors.ts";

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
 * The characters of a warning that the engine writes as an escape, by Unicode property: each default ignorable code
 * point, each format character (general category Cf), each control character (U+0000 to U+001F and U+007F to U+009F),
 * U+2028 and U+2029. A reader does not see these characters, or they change the order or the lines of the text. The
 * bidirectional controls, the zero width characters, the variation selectors and the tag characters are in the set.
 */
const ESCAPED = /[\p{Default_Ignorable_Code_Point}\p{Cf}\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;

/** The code points of the count ` [N more]` other than the digits of N. */
const COUNT_CODE_POINTS = " [ more]".length;

/** The escape of one code point: `\uXXXX` in the Basic Multilingual Plane, `\u{XXXXX}` outside it. */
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
 * The text of a warning as the engine returns it. Each warning of a render, of `renderAll` and of `check` goes through
 * this function at the API boundary. Each character of ESCAPED becomes an escape. Then a text of more than
 * MAX_WARNING_CODE_POINTS code points keeps its start and gets ` [N more]`, where N is the count of the code points
 * that were cut. The start keeps room for the count, so the text with the count has MAX_WARNING_CODE_POINTS code points
 * or fewer. The cut does not divide an escape. A text with no such character and no more code points is returned as it
 * is. The result holds no character of ESCAPED and is not too long, so a second pass does not change it.
 */
export function returnedWarning(text: string): string {
  if (text.length <= MAX_WARNING_CODE_POINTS && !ESCAPED.test(text)) return text;
  let total = 0;
  for (const char of text) total += pieceSize(char, pieceOf(char));
  if (total <= MAX_WARNING_CODE_POINTS) return escapedStart(text, total).kept;
  // N has at most as many digits as the total. The first count of digits that holds N gives the longest start.
  for (let digits = 1; ; digits += 1) {
    const { kept, count } = escapedStart(text, MAX_WARNING_CODE_POINTS - COUNT_CODE_POINTS - digits);
    const more = total - count;
    if (String(more).length <= digits) return `${kept} [${more} more]`;
  }
}
