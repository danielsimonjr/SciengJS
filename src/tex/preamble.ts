/**
 * The preamble of a bare TikZ source.
 *
 * A bare source is the body of a document: the engine adds the document class and the `document` environment. A source can
 * start with lines that LaTeX allows only in the preamble, for example `\usepackage` or `\usetikzlibrary`. This module finds
 * the end of that leading run, so that the wrapper puts `\begin{document}` after the run and not before it.
 *
 * The rule:
 * - The run starts at the start of the source. White space and comments belong to the run.
 * - A statement belongs to the run when its command is in the table below and its arguments match the shape of that command.
 *   The shape names the optional arguments in brackets and the mandatory arguments in braces that follow the command.
 * - The run ends at the first token that is not white space, not a comment and not such a statement. A statement that is
 *   not complete, for example a brace that stays open, ends the run too.
 * - A preamble command after the run belongs to the body, and LaTeX reports it at the line of the source.
 *
 * The wrapper inserts the text of the wrapper on the first and on the last line that the source holds. It adds no line
 * break, so a line number of TeX is a line number of the source.
 */

import { count, countRead } from "../scan-work.ts";

/** The shape letters: `O` one optional argument in brackets, `M` one argument in braces, `N` a control sequence name (bare or in braces), `S` an optional star, `P` a TikZ style assignment (`{name}=[options]`), `D` a macro definition (`\def`), `L` a `\let` assignment. */
const SHAPES: Readonly<Record<string, string>> = {
  usepackage: "OM",
  RequirePackage: "OM",
  RequirePackageWithOptions: "M",
  PassOptionsToPackage: "MM",
  usetikzlibrary: "OM",
  usepgflibrary: "M",
  usepgfmodule: "M",
  tikzset: "M",
  pgfkeys: "M",
  ctikzset: "M",
  tikzstyle: "P",
  pgfdeclarelayer: "M",
  pgfsetlayers: "M",
  definecolor: "OMMM",
  colorlet: "OMOM",
  newcommand: "SNOOM",
  renewcommand: "SNOOM",
  providecommand: "SNOOM",
  DeclareRobustCommand: "SNOOM",
  newenvironment: "SMOOMM",
  renewenvironment: "SMOOMM",
  DeclareMathOperator: "SMM",
  newcounter: "MO",
  setcounter: "MM",
  addtocounter: "MM",
  newlength: "N",
  setlength: "NM",
  newif: "N",
  def: "D",
  gdef: "D",
  edef: "D",
  xdef: "D",
  let: "L",
  makeatletter: "",
  makeatother: "",
};

/** The commands of the table that load packages. Their mandatory argument is a comma list of package names. */
const PACKAGE_COMMANDS: ReadonlySet<string> = new Set(["usepackage", "RequirePackage", "RequirePackageWithOptions"]);

/** The commands that the run accepts, sorted, for the documents and the tests. */
export function preambleCommands(): string[] {
  return Object.keys(SHAPES).sort();
}

/** The result of the split. */
export interface PreambleSplit {
  /** The index in the source where the body starts: the end of the last statement of the run, or 0. */
  bodyStart: number;
  /** The package names that the statements of the run load, each one once, in the order of the source. */
  loaded: string[];
}

const isSpace = (c: string | undefined): boolean => c === " " || c === "\t" || c === "\n" || c === "\r";
const isLetter = (c: string | undefined): boolean => c !== undefined && /[A-Za-z@]/.test(c);

/** Skips white space. Returns the index of the next character that is not white space. */
function skipSpace(text: string, from: number): number {
  let i = from;
  while (i < text.length && isSpace(text[i])) i += 1;
  countRead(from, i + 1);
  return i;
}

/**
 * Returns the index after the group that starts at `from`, or -1 when the group is not complete. A brace group ends at its
 * matching brace. A bracket group ends at the first `]` that is outside braces. A backslash escapes the next character.
 */
function endOfGroup(text: string, from: number, open: "{" | "["): number {
  let depth = 0;
  for (let i = from; i < text.length; i += 1) {
    count(1);
    const c = text[i];
    if (c === "\\") {
      i += 1;
    } else if (c === "{") {
      depth += 1;
    } else if (c === "}") {
      depth -= 1;
      if (depth < 0) return -1;
      if (open === "{" && depth === 0) return i + 1;
    } else if (open === "[" && c === "]" && depth === 0) {
      return i + 1;
    }
  }
  return -1;
}

/** The end of a control sequence that starts at `from` (a backslash), or -1. */
function endOfControlSequence(text: string, from: number): number {
  if (text[from] !== "\\" || from + 1 >= text.length) return -1;
  let i = from + 1;
  if (!isLetter(text[i])) return i + 1;
  while (isLetter(text[i])) i += 1;
  return i;
}

interface Cursor {
  /** The index after what the shape has read. */
  at: number;
  /** The text of the first mandatory argument, without its braces. */
  first: string | undefined;
}

/** Reads the arguments of a statement by its shape. Returns the cursor, or `undefined` when the arguments do not match. */
function readArguments(text: string, from: number, shape: string): Cursor | undefined {
  let at = from;
  let first: string | undefined;
  for (let k = 0; k < shape.length; k += 1) {
    const letter = shape[k] as string;
    const next = skipSpace(text, at);
    if (letter === "S") {
      if (text[next] === "*") at = next + 1;
    } else if (letter === "O") {
      if (text[next] === "[") {
        const end = endOfGroup(text, next, "[");
        if (end < 0) return undefined;
        at = end;
      }
    } else if (letter === "M") {
      if (text[next] !== "{") return undefined;
      const end = endOfGroup(text, next, "{");
      if (end < 0) return undefined;
      first ??= text.slice(next + 1, end - 1);
      at = end;
    } else if (letter === "N") {
      if (text[next] === "{") {
        const end = endOfGroup(text, next, "{");
        if (end < 0 || text[skipSpace(text, next + 1)] !== "\\") return undefined;
        at = end;
      } else {
        const end = endOfControlSequence(text, next);
        if (end < 0) return undefined;
        at = end;
      }
    } else if (letter === "P") {
      const cursor = readArguments(text, at, "M");
      if (cursor === undefined) return undefined;
      let i = skipSpace(text, cursor.at);
      if (text[i] === "+") i = skipSpace(text, i + 1);
      if (text[i] !== "=") return undefined;
      i = skipSpace(text, i + 1);
      if (text[i] !== "[") return undefined;
      const end = endOfGroup(text, i, "[");
      if (end < 0) return undefined;
      at = end;
    } else if (letter === "D") {
      const end = endOfControlSequence(text, next);
      if (end < 0) return undefined;
      let i = end;
      while (i < text.length && text[i] !== "{" && text[i] !== "}") i += 1;
      if (text[i] !== "{") return undefined;
      const close = endOfGroup(text, i, "{");
      if (close < 0) return undefined;
      at = close;
    } else {
      // L: \let\a=\b or \let\a\b
      const end = endOfControlSequence(text, next);
      if (end < 0) return undefined;
      let i = skipSpace(text, end);
      if (text[i] === "=") i = skipSpace(text, i + 1);
      if (text[i] === "\\") {
        const tail = endOfControlSequence(text, i);
        if (tail < 0) return undefined;
        at = tail;
      } else if (i < text.length && text[i] !== "{" && text[i] !== "}") {
        at = i + 1;
      } else {
        return undefined;
      }
    }
  }
  return { at, first };
}

/**
 * Finds the end of the leading run of preamble statements.
 * @param clean The source after `sanitize`: the comments, the verbatim text and each double backslash are blank. The result
 *   is an index into the source, because `sanitize` keeps the length.
 */
export function splitPreamble(clean: string): PreambleSplit {
  const loaded: string[] = [];
  let bodyStart = 0;
  let i = 0;
  for (;;) {
    i = skipSpace(clean, i);
    if (clean[i] !== "\\") break;
    const nameEnd = endOfControlSequence(clean, i);
    const name = clean.slice(i + 1, nameEnd);
    const shape = Object.hasOwn(SHAPES, name) ? SHAPES[name] : undefined;
    if (shape === undefined) break;
    const cursor = readArguments(clean, nameEnd, shape);
    if (cursor === undefined) break;
    if (PACKAGE_COMMANDS.has(name) && cursor.first !== undefined) {
      for (const part of cursor.first.split(",")) {
        const pkg = part.trim();
        if (pkg !== "" && !loaded.includes(pkg)) loaded.push(pkg);
      }
    }
    i = cursor.at;
    bodyStart = i;
  }
  return { bodyStart, loaded };
}
