import { RenderError } from "./errors.ts";

/**
 * The deepest nesting that a source may have, in levels. Each stage that walks a nested source with recursion checks
 * the depth first, in one linear pass, and rejects a deeper source with E_LIMIT before the walk runs. So no source can
 * overflow the call stack of a walk, and no walk pays a cost that grows with the square of the depth.
 */
export const MAX_NESTING = 256;

/**
 * The E_LIMIT error of a source that nests deeper than its bound: MAX_NESTING, or the bound that the caller gives. The
 * text names the construct and the bound. The position is the line and the column of the construct that passes the
 * bound, when the caller knows them.
 */
export function nestingError(what: string, line?: number, column?: number, bound: number = MAX_NESTING): RenderError {
  const position = line === undefined ? {} : column === undefined ? { line } : { line, column };
  return new RenderError("E_LIMIT", `the ${what} nests deeper than ${bound} levels`, { ...position, limit: bound === MAX_NESTING ? "maxNesting" : "unregistered" });
}

/** The text of the RangeError that V8 and JavaScriptCore throw when the call stack is full. */
const STACK_OVERFLOW = /Maximum call stack size exceeded/;

/**
 * Maps a full call stack to E_LIMIT. A third-party parser can recurse on a source construct that no stage counts, so
 * a stack overflow is a resource limit of the source, not a defect. Other values return undefined.
 */
export function stackOverflowError(err: unknown): RenderError | undefined {
  if (err instanceof RangeError && STACK_OVERFLOW.test(err.message)) {
    return new RenderError("E_LIMIT", "the source nests too deep for the call stack", { limit: "unregistered" });
  }
  return undefined;
}
