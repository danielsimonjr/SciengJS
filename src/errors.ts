/** The error codes of a render. Each code names one class of failure. */
export const RENDER_ERROR_CODES = [
  "E_INPUT",
  "E_UNSUPPORTED",
  "E_LIMIT",
  "E_TIMEOUT",
  "E_STAGE_MISSING",
  "E_CONFIG",
  "E_INTEGRITY",
  "E_INTERNAL",
] as const;

/** One of the eight codes of a render error. */
export type RenderErrorCode = (typeof RENDER_ERROR_CODES)[number];

/** The optional position of a render error in its source. */
export interface RenderErrorPosition {
  /** The one-based source line, when the failure has one. A line ends at a line feed. */
  line?: number;
  /**
   * The one-based source column, when the stage knows it. The column counts UTF-16 code units from the start of the line
   * `line`: a tab counts as one unit, and a character outside the Basic Multilingual Plane counts as two. A stage that
   * does not know the column leaves it unset, and a column always comes with a line.
   */
  column?: number;
}

/** The only error type that the engine rejects with. */
export class RenderError extends Error {
  readonly code: RenderErrorCode;
  /** The one-based source line of the failure, or undefined. */
  readonly line: number | undefined;
  /** The one-based column on `line`, in UTF-16 code units, or undefined. */
  readonly column: number | undefined;

  constructor(code: RenderErrorCode, message: string, position: RenderErrorPosition = {}) {
    super(message);
    this.name = "RenderError";
    this.code = code;
    this.line = position.line;
    this.column = position.column;
  }
}

/**
 * Whether the value is a render error, decided structurally instead of by class identity.
 * A bundle can hold more than one copy of the errors module, so an error from another copy
 * fails `instanceof RenderError`. The check matches the name and the code instead.
 */
export function isRenderError(value: unknown): value is RenderError {
  if (!(value instanceof Error) || value.name !== "RenderError") {
    return false;
  }
  const code = (value as { code?: unknown }).code;
  if (typeof code !== "string") {
    return false;
  }
  return (RENDER_ERROR_CODES as readonly string[]).includes(code);
}

/**
 * Adds the failure of a cleanup to the error of a render, so that the cleanup cannot replace the error. The error keeps
 * its code and its message, and the failure becomes its `cause`. A render with no error gives the failure itself. A thrown
 * value that is not an object, and an error that has a cause already, stay as they are.
 */
export function withCleanupFailure(primary: unknown, failure: unknown): unknown {
  if (primary === undefined) return failure;
  if (typeof primary !== "object" || primary === null) return primary;
  const holder = primary as { cause?: unknown };
  if (holder.cause === undefined) holder.cause = failure;
  return primary;
}

/**
 * An input error that names its source line. The message starts with the line. A stage that knows the column gives it
 * as the third argument. The text of the message does not change with the column.
 */
export function inputError(line: number, message: string, column?: number): RenderError {
  return new RenderError("E_INPUT", `line ${line}: ${message}`, column === undefined ? { line } : { line, column });
}
