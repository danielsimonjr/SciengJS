import { RenderError } from "../errors.ts";
import libraryTable from "./libraries.json" with { type: "json" };
import { count, countRead, indexFrom } from "../scan-work.ts";

/**
 * Package detection of the TeX stage.
 *
 * The method follows the templater of the Upmath renderer (parpalak/i.upmath.me, MIT licence,
 * copyright Roman Parpalak): the scan looks for known environments and commands in the source
 * and names the package that each one needs. This module adds package lines, TikZ and pgf libraries,
 * the xcolor name tables, the comment and verbatim blanking, the bundle tables and the rejection of
 * packages and libraries that no bundle holds. It copies no code of the templater.
 *
 * The table `libraries.json` gives the bundles of each library and the libraries that the engine rejects.
 * `tools/tex/library-table.mjs` writes the table from a render of each library of the pinned PGF archive.
 *
 * The scan is not a security boundary. TeX runs on a virtual file tree that holds only the
 * bundles, so a package that the scan misses fails inside TeX.
 */

/** The name of a TeX bundle. */
export type BundleName = "core" | "diagrams" | "science" | "math" | "tikzlibs" | "tikzlibs-extra" | "color" | "lmodern";

/** The result of a scan. */
export interface Detection {
  /** The bundles that the source needs, sorted, with `core` first. */
  bundles: BundleName[];
  /** The packages that the source names or implies, sorted, each one once. */
  packages: string[];
  /** The TikZ libraries and the pgf libraries (with the prefix `pgf:`) that the source names, sorted, each one once. */
  libraries: string[];
  /** The xcolor name tables that the source asks for, sorted, each one once. */
  colorTables: string[];
  /**
   * Whether the source asks for the T1 or TS1 font encoding. The wrapper then sets the Latin Modern families as the default
   * families before the source loads `fontenc`, because the font of that encoding loads at once.
   */
  latinModern: boolean;
}

/** The allowed package names of each bundle. */
const BUNDLE_PACKAGES: Record<"core" | "diagrams" | "science" | "math" | "lmodern", readonly string[]> = {
  lmodern: ["lmodern"],
  core: [
    "tikz", "pgf", "xcolor", "color", "circuitikz", "standalone", "graphicx", "xkeyval",
    "etoolbox", "ifthen", "array", "calc", "fontenc", "inputenc", "textcomp", "xspace",
  ],
  diagrams: ["tikz-cd", "tikz-3dplot", "smartdiagram"],
  science: ["chemfig", "simplekv", "mhchem", "chemgreek", "l3packages", "bussproofs"],
  math: ["amsmath", "amssymb", "amsfonts", "amsthm", "amscd", "amsbsy", "amsopn", "amstext", "amsgen", "eucal"],
};

/** The xcolor name tables. Each one is a package option, and each one reads a file of the `color` bundle. */
export const COLOR_TABLES: readonly string[] = ["dvipsnames", "svgnames", "x11names"];

/** The packages that take the name tables as options. */
const COLOR_PACKAGES: ReadonlySet<string> = new Set(["xcolor", "color"]);

/** The two kinds of library line: `\usetikzlibrary` and `\usepgflibrary`. */
export type LibraryKind = "tikz" | "pgf";

/** A library of the table, in the case of its file name, with the bundles that it needs besides `core`. */
interface LibraryEntry {
  name: string;
  bundles: readonly BundleName[];
}

const LIBRARY_ENTRIES: Record<LibraryKind, Map<string, LibraryEntry>> = { tikz: new Map(), pgf: new Map() };
for (const kind of ["tikz", "pgf"] as const) {
  for (const [name, bundles] of Object.entries(libraryTable[kind])) {
    LIBRARY_ENTRIES[kind].set(name.toLowerCase(), { name, bundles: bundles as BundleName[] });
  }
}

/** The rules of the engine for a library that no bundle holds: a name, its dotted children and the reason. */
const REJECTED_LIBRARIES: ReadonlyArray<{ prefix: string; reason: string }> = libraryTable.rejected;

/** The packages that each bundle holds, and the packages that the engine rejects with their replacements, for the documents and the tests. */
export function knownPackages(): { bundles: Record<string, string[]>; rejected: Record<string, string> } {
  const bundles: Record<string, string[]> = {};
  for (const [bundle, names] of Object.entries(BUNDLE_PACKAGES)) bundles[bundle] = [...names].sort();
  return { bundles, rejected: { ...GPL_REPLACEMENTS } };
}

/** The libraries that the table holds, for the documents and the tests. Each list is sorted. */
export function knownLibraries(): { tikz: string[]; pgf: string[]; rejected: ReadonlyArray<{ prefix: string; reason: string }> } {
  const names = (kind: LibraryKind): string[] => [...LIBRARY_ENTRIES[kind].values()].map((e) => e.name).sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));
  return { tikz: names("tikz"), pgf: names("pgf"), rejected: REJECTED_LIBRARIES };
}

/**
 * The entry of a library. `\usetikzlibrary` loads the file `tikzlibrary<name>.code.tex` and, when that file does not
 * exist, the file `pgflibrary<name>.code.tex`. So the lookup of a TikZ library falls back to the pgf libraries.
 */
function lookup(kind: LibraryKind, name: string): LibraryEntry | undefined {
  const key = name.toLowerCase();
  return LIBRARY_ENTRIES[kind].get(key) ?? (kind === "tikz" ? LIBRARY_ENTRIES.pgf.get(key) : undefined);
}

/** The bundles that a library needs besides `core`, or `undefined` for a name that the table does not hold. The case does not matter. */
export function libraryBundles(kind: LibraryKind, name: string): readonly BundleName[] | undefined {
  return lookup(kind, name)?.bundles;
}

/** The packages with the GPL as their only licence, each with its replacement. */
const GPL_REPLACEMENTS: Readonly<Record<string, string>> = {
  pgfplots: "the plotly input type and the plot stage",
  "pgf-umlsd": "a Mermaid sequence diagram",
  xy: "tikz-cd",
  esvect: "\\vec or \\overrightarrow",
  mathrsfs: "\\mathscr from the AMS eucal package",
};

/** Environments that need a package. A starred form matches too. */
const ENVIRONMENT_RULES: ReadonlyArray<readonly [string, string]> = [
  ["tikzpicture", "tikz"],
  ["circuitikz", "circuitikz"],
  ["tikzcd", "tikz-cd"],
  ["prooftree", "bussproofs"],
  ["sequencediagram", "pgf-umlsd"],
  ["axis", "pgfplots"],
  ["xy", "xy"],
  ...[
    "align", "alignat", "flalign", "gather", "multline", "split", "aligned", "gathered", "subequations",
    "cases", "matrix", "pmatrix", "bmatrix", "Bmatrix", "vmatrix", "Vmatrix", "smallmatrix",
  ].map((name): readonly [string, string] => [name, "amsmath"]),
];

/** Commands that need a package. A longer command name never matches. */
const COMMAND_RULES: ReadonlyArray<readonly [string, string]> = [
  ["tikz", "tikz"],
  ["smartdiagram", "smartdiagram"],
  ["tdplotsetmaincoords", "tikz-3dplot"],
  ["tdplotsetrotatedcoords", "tikz-3dplot"],
  ["ce", "mhchem"],
  ["chemfig", "chemfig"],
  ["addplot", "pgfplots"],
  ["xymatrix", "xy"],
  ["vv", "esvect"],
  ["mathscr", "mathrsfs"],
  ...["DisplayProof", "AxiomC", "UnaryInfC", "BinaryInfC", "TrinaryInfC", "QuaternaryInfC", "QuinaryInfC"].map(
    (name): readonly [string, string] => [name, "bussproofs"],
  ),
  ...["color", "textcolor", "colorbox", "pagecolor", "definecolor"].map(
    (name): readonly [string, string] => [name, "xcolor"],
  ),
  ...["mathbb", "mathfrak"].map((name): readonly [string, string] => [name, "amssymb"]),
  ...["text", "dfrac", "tfrac", "binom", "operatorname", "intertext", "substack"].map(
    (name): readonly [string, string] => [name, "amsmath"],
  ),
];

/** Environments whose body the scan blanks. */
const VERBATIM_BEGIN = /^\\begin\s*\{(verbatim\*?|lstlisting|minted)\}/;
const VERB = /^\\verb\*?([^A-Za-z\s*])/;
const PACKAGE_HEAD = /\\(?:usepackage|RequirePackage(?:WithOptions)?)/g;
const LIBRARY_HEAD = /\\(usetikzlibrary|usepgflibrary)/g;
const CLASS_HEAD = /\\documentclass/g;
const PASS_OPTIONS_HEAD = /\\PassOptionsToPackage/g;

/**
 * Returns a function that finds the first `ch` at or after a position. The function keeps what it read: `found` is the
 * first `ch` at or after `low`. A query reads only the characters that no earlier query read, so all queries together
 * read each character of the text at most two times, also when no `ch` follows.
 */
export function seeker(text: string, ch: string): (from: number) => number {
  let low = Number.POSITIVE_INFINITY;
  let found = -1;
  return (from) => {
    if (from >= low) {
      if (found < 0 || found >= from) return found;
      low = from;
      found = indexFrom(text, ch, from);
      return found;
    }
    let k = from;
    while (k < low && k < text.length && text[k] !== ch) k += 1;
    countRead(from, k + 1);
    if (k < low && k < text.length) found = k;
    low = from;
    return found;
  };
}

const isBlank = (c: string | undefined): boolean => c !== undefined && /\s/.test(c);

/** One command line: the position of the command, the text of its `[...]` option list or `undefined`, and its `{...}` arguments. */
interface CommandLine {
  index: number;
  head: RegExpExecArray;
  options: string | undefined;
  args: string[];
}

/**
 * Reads each command line that `head` starts: blanks, an option list in brackets when `options` is true, and `argCount`
 * arguments in braces. An argument ends at the first close brace and an option list at the first close bracket, as in
 * the regular expressions of the earlier scan. The scan is linear: the search for a close character never starts again
 * from an earlier position.
 */
function commandLines(text: string, head: RegExp, options: boolean, argCount: number): CommandLine[] {
  const closeBracket = seeker(text, "]");
  const closeBrace = seeker(text, "}");
  const skip = (p: number): number => {
    let q = p;
    while (isBlank(text[q])) q += 1;
    countRead(p, q + 1);
    return q;
  };
  const out: CommandLine[] = [];
  head.lastIndex = 0;
  let searched = 0;
  for (let m = head.exec(text); m !== null; m = head.exec(text)) {
    countRead(searched, m.index + m[0].length);
    searched = Math.max(searched, m.index + m[0].length);
    let at = skip(m.index + m[0].length);
    let list: string | undefined;
    if (options && text[at] === "[") {
      const close = closeBracket(at + 1);
      if (close >= 0) {
        list = text.slice(at + 1, close);
        at = skip(close + 1);
      }
    }
    const args: string[] = [];
    for (let k = 0; k < argCount; k += 1) {
      if (k > 0) at = skip(at);
      if (text[at] !== "{") break;
      const close = closeBrace(at + 1);
      if (close < 0) break;
      args.push(text.slice(at + 1, close));
      at = close + 1;
    }
    if (args.length < argCount) {
      head.lastIndex = m.index + 1;
      continue;
    }
    out.push({ index: m.index, head: m, options: list, args });
    head.lastIndex = Math.max(at, m.index + 1);
  }
  return out;
}

const BUNDLE_OF = new Map<string, BundleName>();
for (const [bundle, names] of Object.entries(BUNDLE_PACKAGES) as Array<[BundleName, readonly string[]]>) {
  for (const name of names) {
    BUNDLE_OF.set(name, bundle);
  }
}

interface Finding {
  name: string;
  index: number;
  /** The kind of library line, or `undefined` for a package name. */
  library?: LibraryKind;
  /** The first font encoding of a `fontenc` line that no bundle holds. */
  encoding?: string;
  /** Whether the `fontenc` line names the T1 or TS1 encoding, which the Latin Modern fonts of the `lmodern` bundle give. */
  latin?: boolean;
}

/** The font encodings of the Latin Modern fonts in the `lmodern` bundle. */
const LATIN_ENCODINGS: readonly string[] = ["T1", "TS1"];

/** The font encodings that the bundles hold: OT1 from the Computer Modern fonts of the core bundle, and the Latin Modern encodings. */
const BUNDLED_ENCODINGS: readonly string[] = ["OT1", ...LATIN_ENCODINGS];

/** The options of a `fontenc` line, trimmed, with no empty option. */
function optionList(options: string | undefined): string[] {
  return (options ?? "")
    .split(",")
    .map((option) => option.trim())
    .filter((option) => option !== "");
}

/** The first option of a `fontenc` line that names an encoding that no bundle holds, or `undefined`. */
function foreignEncoding(options: string | undefined): string | undefined {
  return optionList(options).find((option) => !BUNDLED_ENCODINGS.includes(option));
}

/** Replaces the characters of a range with spaces and keeps the line breaks. */
function blank(chars: string[], from: number, to: number): void {
  countRead(from, to);
  for (let k = from; k < to; k += 1) {
    if (chars[k] !== "\n") {
      chars[k] = " ";
    }
  }
}

/**
 * Blanks the comments, the verbatim bodies, the `\verb` text and each double backslash.
 * The result has the length of the source and the same line breaks.
 */
export function sanitize(source: string): string {
  const chars = source.split("");
  // Each search below goes forward only. An environment with no end once has no end later, so the scan remembers it.
  const noEnd = new Set<string>();
  const delimiters = new Map<string, (from: number) => number>();
  const newline = seeker(source, "\n");
  let i = 0;
  count(source.length);
  while (i < source.length) {
    count(1);
    const c = source[i];
    if (c === "%") {
      const end = indexFrom(source, "\n", i);
      const stop = end < 0 ? source.length : end;
      blank(chars, i, stop);
      i = stop;
    } else if (c === "\\") {
      const rest = source.slice(i, i + 40);
      const begin = VERBATIM_BEGIN.exec(rest);
      const verb = VERB.exec(rest);
      const next = source[i + 1];
      if (begin !== null) {
        const bodyStart = i + begin[0].length;
        const name = begin[1] as string;
        const end = noEnd.has(name) ? -1 : indexFrom(source, `\\end{${name}}`, bodyStart);
        if (end < 0) noEnd.add(name);
        if (end >= 0) {
          blank(chars, bodyStart, end);
          i = end;
        } else {
          i = bodyStart;
        }
      } else if (verb !== null) {
        const textStart = i + verb[0].length;
        const delimiter = verb[1] as string;
        let find = delimiters.get(delimiter);
        if (find === undefined) {
          find = seeker(source, delimiter);
          delimiters.set(delimiter, find);
        }
        const close = find(textStart);
        const lineEnd = newline(textStart);
        if (close >= 0 && (lineEnd < 0 || close < lineEnd)) {
          blank(chars, i, close + 1);
          i = close + 1;
        } else {
          i += verb[0].length;
        }
      } else if (next === "\\") {
        blank(chars, i, i + 2);
        i += 2;
      } else {
        i += 2;
      }
    } else {
      i += 1;
    }
  }
  return chars.join("");
}

/** The name tables in a list of options. A star after a name (`svgnames*`) does not change the table. */
function colorTablesOf(options: string | undefined): string[] {
  return (options ?? "")
    .split(",")
    .map((option) => option.trim().replace(/\*$/, ""))
    .filter((option) => COLOR_TABLES.includes(option));
}

/** Collects the first position of each package and library that the clean text names or implies, and the name tables. */
function findPackages(text: string): { findings: Finding[]; tables: Set<string> } {
  const findings: Finding[] = [];
  const tables = new Set<string>();
  for (const m of commandLines(text, CLASS_HEAD, true, 0)) {
    for (const table of colorTablesOf(m.options)) tables.add(table);
  }
  for (const m of commandLines(text, PASS_OPTIONS_HEAD, false, 2)) {
    if (COLOR_PACKAGES.has((m.args[1] as string).trim())) {
      for (const table of colorTablesOf(m.args[0])) tables.add(table);
    }
  }
  for (const m of commandLines(text, PACKAGE_HEAD, true, 1)) {
    const names = m.args[0] as string;
    if (names.split(",").some((part) => COLOR_PACKAGES.has(part.trim()))) {
      for (const table of colorTablesOf(m.options)) tables.add(table);
    }
    for (const part of names.split(",")) {
      const name = part.trim();
      if (name !== "") {
        const encoding = name === "fontenc" ? foreignEncoding(m.options) : undefined;
        const latin = name === "fontenc" && optionList(m.options).some((option) => LATIN_ENCODINGS.includes(option));
        findings.push({ name, index: m.index, ...(encoding === undefined ? {} : { encoding }), ...(latin ? { latin } : {}) });
      }
    }
  }
  for (const m of commandLines(text, LIBRARY_HEAD, true, 1)) {
    const library: LibraryKind = m.head[1] === "usepgflibrary" ? "pgf" : "tikz";
    for (const part of (m.args[0] as string).split(",")) {
      const name = part.trim();
      if (name !== "") {
        findings.push({ name, index: m.index, library });
      }
    }
  }
  for (const [env, name] of ENVIRONMENT_RULES) {
    const hit = new RegExp(`\\\\begin\\s*\\{${env}\\*?\\}`).exec(text);
    if (hit !== null) {
      findings.push({ name, index: hit.index });
    }
  }
  for (const [command, name] of COMMAND_RULES) {
    const hit = new RegExp(`\\\\${command}(?![A-Za-z])`).exec(text);
    if (hit !== null) {
      findings.push({ name, index: hit.index });
    }
  }
  return { findings, tables };
}

/** The rejection rule that names a library, or `undefined`. A rule names a library and its dotted children. */
function rejectionOf(name: string): { prefix: string; reason: string } | undefined {
  const lower = name.toLowerCase();
  return REJECTED_LIBRARIES.find((r) => lower === r.prefix.toLowerCase() || lower.startsWith(`${r.prefix.toLowerCase()}.`));
}

/** Checks one library name against the table. Returns the entry, or throws `E_UNSUPPORTED` with the line. */
function checkLibrary(kind: LibraryKind, name: string, at: Position): LibraryEntry {
  const label = kind === "tikz" ? "TikZ library" : "pgf library";
  const rule = rejectionOf(name);
  if (rule !== undefined) {
    throw new RenderError("E_UNSUPPORTED", `The ${label} "${name}" is not available: ${rule.reason}.`, at);
  }
  const entry = lookup(kind, name);
  if (entry === undefined) {
    throw new RenderError(
      "E_UNSUPPORTED",
      `The ${label} "${name}" is not in any bundle. The bundles hold the libraries of the pinned PGF release and the libraries of the bundled packages.`,
      at,
    );
  }
  return entry;
}

/** A position in the source: the one-based line, and the one-based column in UTF-16 code units of that line. */
interface Position {
  line: number;
  column: number;
}

/**
 * Returns a function that gives the line and the column of an index. The indexes come in order, so the function counts
 * the line breaks from the last index only. The scan text has the length of the source, so an index of the scan text
 * is an index of the source.
 */
function positionCounter(text: string): (index: number) => Position {
  let at = 0;
  let line = 1;
  let lineStart = 0;
  return (index) => {
    if (index < at) {
      at = 0;
      line = 1;
      lineStart = 0;
    }
    countRead(at, index);
    for (; at < index; at += 1) {
      if (text[at] === "\n") {
        line += 1;
        lineStart = at + 1;
      }
    }
    return { line, column: index - lineStart + 1 };
  };
}

/**
 * Scans a TeX source and names the bundles that it needs.
 * Throws E_UNSUPPORTED for a package with the GPL as its only licence, for a package that no bundle holds,
 * for a TikZ or pgf library that no bundle holds or that needs LuaTeX or a second program, and for a `fontenc`
 * option other than OT1, T1 and TS1. The error names the package or library, the line of the source and the column of its command.
 * The T1 and TS1 options, and the `lmodern` package, add the `lmodern` bundle. The two encodings also set `latinModern`.
 */
export function detectBundles(source: string): Detection {
  const text = sanitize(source);
  const { findings, tables } = findPackages(text);
  findings.sort((a, b) => a.index - b.index);
  const bundles = new Set<BundleName>(["core"]);
  const packages = new Set<string>();
  const libraries = new Set<string>();
  const positionOf = positionCounter(text);
  let latinModern = false;
  for (const { name, index, encoding, library, latin } of findings) {
    if (library !== undefined) {
      const entry = checkLibrary(library, name, positionOf(index));
      for (const bundle of entry.bundles) bundles.add(bundle);
      libraries.add(library === "pgf" ? `pgf:${entry.name}` : entry.name);
      continue;
    }
    if (encoding !== undefined) {
      throw new RenderError(
        "E_UNSUPPORTED",
        `Font encoding "${encoding}" is not available: only the OT1, T1 and TS1 encodings are bundled. Use one of them or remove the fontenc option.`,
        positionOf(index),
      );
    }
    if (latin === true) {
      bundles.add("lmodern");
      latinModern = true;
    }
    const replacement = Object.hasOwn(GPL_REPLACEMENTS, name) ? GPL_REPLACEMENTS[name] : undefined;
    const bundle = BUNDLE_OF.get(name);
    if (replacement !== undefined) {
      throw new RenderError(
        "E_UNSUPPORTED",
        `TeX package "${name}" has the GPL as its only licence, so no bundle holds it. Replacement: ${replacement}.`,
        positionOf(index),
      );
    }
    if (bundle === undefined) {
      throw new RenderError("E_UNSUPPORTED", `TeX package "${name}" is not in any bundle.`, positionOf(index));
    }
    bundles.add(bundle);
    packages.add(name);
  }
  if (tables.size > 0) bundles.add("color");
  const rest = [...bundles].filter((b) => b !== "core").sort();
  return {
    bundles: ["core", ...rest] as BundleName[],
    packages: [...packages].sort(),
    libraries: [...libraries].sort(),
    colorTables: [...tables].sort(),
    latinModern,
  };
}
