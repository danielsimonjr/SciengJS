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
