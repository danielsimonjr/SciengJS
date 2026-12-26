import { addFault, addSkip, addWarning } from "../diagnostics.ts";
import { inputError, RenderError } from "../errors.ts";
import { FORBIDDEN_CHAR_WARNING, xmlSafe } from "../svg/safe.ts";
import { BROWSER_HEADERS, NATIVE_HEADERS, type DiagramKind } from "./diagrams.ts";

export type { DiagramKind };

/**
 * One content line of a source: its one-based number, the one-based column of the first character of its text in the
 * source line (in UTF-16 code units, after the white space that `trim` removes), and its trimmed text.
 */
export interface ContentLine {
  readonly number: number;
  readonly column: number;
  readonly text: string;
}

/** The lenient flag and the warnings that a parse shares. A skipped construct adds a warning. */
export interface Context {
  readonly lenient: boolean;
  readonly warnings: string[];
  /**
   * The faults of a check. When the list is present, a reader adds each fault to it and continues, as it does with
   * lenient, and it throws for no fault of a line. A render has no list. A check does not set lenient.
   */
  readonly faults?: RenderError[];
}

/** A source after the header. Comments, blank lines and skipped constructs are absent from `lines`. */
export interface Source extends Context {
  readonly kind: DiagramKind;
  readonly headerLine: number;
  /** The column of the header on its line, as the column of a content line. */
  readonly headerColumn: number;
  readonly lines: ContentLine[];
}

/** The header words of the Mermaid types that the native layouts do not draw. They route to the browser stage. */
const BROWSER_TYPES: ReadonlySet<string> = new Set(BROWSER_HEADERS);

/**
 * Reads the option `lenient` and checks the other keys. A key outside `lenient` and `extra` rejects with E_INPUT.
 * An undefined value counts as an absent key.
 */
export function readLenient(options: Record<string, unknown>, extra: readonly string[]): boolean {
  let lenient = false;
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue;
    if (key === "lenient") {
      if (typeof value !== "boolean") {
        throw new RenderError("E_INPUT", "option lenient must be true or false");
      }
      lenient = value;
    } else if (!extra.includes(key)) {
      throw new RenderError("E_INPUT", `mermaid takes no option ${key}`);
    }
  }
  return lenient;
}

/**
 * Handles a construct that the grammar does not accept. Without lenient it rejects with E_INPUT on the line and at the
 * column of the construct. With lenient it records a warning on its line and returns, so that the caller can skip the
 * construct.
 */
export function outside(ctx: Context, row: ContentLine, why: string): void {
  if (!ctx.lenient) {
    fault(ctx, inputError(row.number, `${why}: "${row.text}"`, row.column));
    return;
  }
  addSkip(ctx.warnings, `line ${row.number}: skipped the unsupported construct "${row.text}"`);
}

/** Reports one fault of the source. A check adds it to its list of faults and the reader continues. A render throws it. */
export function fault(ctx: Context, error: RenderError): void {
  if (ctx.faults === undefined) throw error;
  addFault(ctx.faults, error);
}

/**
 * Reports a diagram that holds no element, on the line of its header. A check that has a fault already does not add
 * this one: the fault of a line is the cause of the empty diagram.
 */
export function emptyDiagram(src: Source, what: string): void {
  if (src.faults !== undefined && src.faults.length > 0) return;
  fault(src, inputError(src.headerLine, `the diagram holds no ${what}`, src.headerColumn));
}

/**
 * Prepares a source. It reads the options, removes blank lines, comment lines, directives and front matter,
 * and reads the header. A whole Mermaid type that the native layouts do not draw rejects with E_UNSUPPORTED.
 * With a list `faults`, the readers add each fault of a line to the list and continue. A fault of the header still throws.
 */
export function prepare(source: string, options: Record<string, unknown>, extra: readonly string[] = [], faults?: RenderError[]): Source {
  const ctx: Context = { lenient: readLenient(options, extra), warnings: [], ...(faults === undefined ? {} : { faults }) };
  const content = scanContent(source, ctx);
  return headerOf(content, ctx);
}

/**
 * Tells whether a source routes to the browser stage. A source routes there when the first word of its first
 * content line is a Mermaid type of BROWSER_HEADERS. The scan skips blank lines, comment lines, directives and a
 * leading front matter block, and it never throws: an unclosed front matter or an unknown header stays on the
 * native path, which rejects it with E_INPUT.
 */
export function routesToBrowser(source: string): boolean {
  const raw = source.split(/\r?\n/);
  for (let index = 0; index < raw.length; index += 1) {
    const text = (raw[index] ?? "").trim();
    if (text === "" || text.startsWith("%%")) continue;
    if (text === "---") {
      const close = raw.findIndex((line, at) => at > index && line.trim() === "---");
      if (close < 0) return false;
      index = close;
      continue;
    }
    return BROWSER_TYPES.has(text.split(/\s+/)[0] ?? "");
  }
  return false;
}

/** Removes blank lines, comment lines and directives, and keeps the content lines with their line numbers. */
function scanContent(source: string, ctx: Context): ContentLine[] {
  const raw = source.split(/\r?\n/);
  const content: ContentLine[] = [];

  for (let index = 0; index < raw.length; index += 1) {
    const number = index + 1;
    const full = raw[index] ?? "";
    const text = full.trim();
    const column = full.length - full.trimStart().length + 1;
    if (text === "") continue;
    if (content.length === 0 && text === "---") {
      const close = raw.findIndex((line, at) => at > index && line.trim() === "---");
      if (close < 0) {
        throw inputError(number, "the front matter is not closed by a line of three dashes", column);
      }
      outside(ctx, { number, column, text }, "the front matter is outside the supported grammar");
      index = close;
      continue;
    }
    if (text.startsWith("%%{")) {
      outside(ctx, { number, column, text }, "a directive is outside the supported grammar");
      continue;
    }
    if (text.startsWith("%%")) continue;
    if (xmlSafe(text) !== text) {
      addWarning(ctx.warnings, `line ${number}: ${FORBIDDEN_CHAR_WARNING}`);
    }
    content.push({ number, column, text });
  }
  return content;
}

/** Reads the header of the content lines and returns the source. A type that the native layouts do not draw rejects. */
function headerOf(content: ContentLine[], ctx: Context): Source {
  const head = content[0];
  if (head === undefined) {
    throw new RenderError("E_INPUT", "the source names no Mermaid diagram type");
  }
  const word = head.text.split(/\s+/)[0] ?? "";
  const kind = NATIVE_HEADERS.get(head.text);
  if (kind !== undefined) {
    return { kind, headerLine: head.number, headerColumn: head.column, lines: content.slice(1), lenient: ctx.lenient, warnings: ctx.warnings, ...(ctx.faults === undefined ? {} : { faults: ctx.faults }) };
  }
  if (BROWSER_TYPES.has(word)) {
    throw new RenderError(
      "E_UNSUPPORTED",
      `line ${head.number}: ${word} diagrams need the browser stage; ` +
        "the native layouts draw classDiagram, stateDiagram-v2 and sequenceDiagram",
      { line: head.number, column: head.column },
    );
  }
  if (NATIVE_HEADERS.has(word)) {
    throw inputError(head.number, `the header ${word} takes no other text on its line`, head.column);
  }
  throw inputError(head.number, `"${head.text}" does not name a Mermaid diagram type that this release draws`, head.column);
}
