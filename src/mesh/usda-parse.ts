/**
 * The parser of the USD text reader (design sections "USD text grammar", "USD stage data and prims" and "USD
 * transforms"). It reads the tokens one time and gives the prims that the reader needs, with their attributes as
 * numbers. A value that the reader does not need is skipped and takes no memory. The parser opens no file: a
 * composition arc rejects, and an asset path is counted only.
 */
import { WarningKinds } from "../diagnostics.ts";
import { RenderError, inputError, type ErrorLimit, stageError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { parseStringFloat } from "./ascii-number.ts";
import { decodeUsdaString, nextToken, skipUsdaBlanks, usdaScanner, type UsdaScanner, type UsdaToken } from "./usda-tokens.ts";

/** The largest number of names of one `xformOpOrder`. */
export const MAX_USDA_OPS = 64;

/** A position in the text: the line and the column, from 1. */
export interface UsdaPosition {
  line: number;
  column: number;
}

/** The numbers of one array attribute, flat, with the position of the attribute name. */
export interface UsdaArray extends UsdaPosition {
  values: number[];
}

/** One transform op attribute. The values are undefined for an op type that the reader does not know. */
export interface UsdaOp extends UsdaPosition {
  values: number[] | undefined;
}

/** The names of one `xformOpOrder`, with the position of the attribute name. */
export interface UsdaOpOrder extends UsdaPosition {
  names: string[];
}

/** The attributes of one `Mesh` prim. An attribute with no value is undefined. */
export interface UsdaMesh {
  /** Three numbers for each point. */
  points: UsdaArray | undefined;
  counts: UsdaArray | undefined;
  indices: UsdaArray | undefined;
  /** Three numbers for each colour of `primvars:displayColor`. */
  colours: UsdaArray | undefined;
  /** The interpolation of the colours. */
  interpolation: string;
  /** Whether `primvars:displayColor:indices` has a value. */
  colourIndexed: boolean;
  leftHanded: boolean;
  /** Whether `subdivisionScheme` is not "none". The default of USD is a subdivision surface. */
  subdivided: boolean;
}

/** The prim types that the reader reads. The empty type is a prim with no type. */
export type UsdaPrimType = "Xform" | "Mesh" | "Scope" | "";

/** One prim that the reader reads, with the position of its first word. */
export interface UsdaPrim extends UsdaPosition {
  type: UsdaPrimType;
  name: string;
  displayName: string | undefined;
  invisible: boolean;
  opOrder: UsdaOpOrder | undefined;
  /** The transform op attributes with a value, by attribute name. */
  ops: Map<string, UsdaOp>;
  /** The mesh attributes of a `Mesh` prim. */
  mesh: UsdaMesh | undefined;
  children: UsdaPrim[];
}

/** One USD text file after the parse. */
export interface UsdaLayer {
  metersPerUnit: number;
  upAxis: "Y" | "Z";
  prims: UsdaPrim[];
  /** The number of asset paths of the file. The reader opens none of them. */
  assets: number;
  /** The types of the skipped prims that can hold a shape, each one time, in the sequence of the file. */
  skippedTypes: string[];
  /** A warning for prim types outside the list. */
  skippedSummary?: string;
}

/** The four counts that have a bound from the facet limit. */
type Budget = "points" | "indices" | "counts" | "colours";

/** The state of one parse. */
interface Parser {
  scan: UsdaScanner;
  /** The token that `peek` read and `next` did not take yet. */
  peeked: UsdaToken | undefined;
  /** The open prims and brackets. */
  depth: number;
  maxFacets: number;
  used: Record<Budget, number>;
  skippedTypes: WarningKinds;
}

/** The types of the prims that the reader reads. */
const READ_TYPES: readonly string[] = ["Xform", "Mesh", "Scope", ""];
/** The types of the prims that hold no shape. The reader skips them with no warning. */
const QUIET_TYPES: readonly string[] = ["Material", "Shader", "NodeGraph", "GeomSubset"];
/** The words that can come before a key or a property. */
const LIST_WORDS: readonly string[] = ["add", "prepend", "append", "delete", "reorder"];
const PROPERTY_WORDS: readonly string[] = ["custom", "uniform", "varying", "config", ...LIST_WORDS];
const PRIM_WORDS: readonly string[] = ["def", "over", "class"];
const PRIM_EXPECTED = '"def", "over" or "class"';
/** The composition arcs of the prim data, by key. */
const ARCS: Readonly<Record<string, string>> = {
  references: "a reference",
  payload: "a payload",
  inherits: "an inherit arc",
  specializes: "a specialize arc",
  variantSets: "a variant set",
  variants: "a variant set",
};
const NO_COMPOSITION = "the reader reads one file with no composition";
/** The number of values of each op type that the reader knows. */
const OP_VALUES: Readonly<Record<string, 1 | 3 | 16>> = {
  translate: 3,
  scale: 3,
  rotateX: 1,
  rotateY: 1,
  rotateZ: 1,
  rotateXYZ: 3,
  rotateXZY: 3,
  rotateYXZ: 3,
  rotateYZX: 3,
  rotateZXY: 3,
  rotateZYX: 3,
  transform: 16,
};
/** The attributes of a `Mesh` that the reader needs. */
const MESH_ATTRIBUTES: readonly string[] = [
  "points",
  "faceVertexCounts",
  "faceVertexIndices",
  "holeIndices",
  "orientation",
  "subdivisionScheme",
  "primvars:displayColor",
  "primvars:displayColor:indices",
];
const CLOSER: Readonly<Record<string, string>> = { "(": ")", "[": "]", "{": "}" };

/** An error with the line and the column of a position. */
function fault(code: "E_INPUT" | "E_UNSUPPORTED" | ErrorLimit, at: UsdaPosition, message: string): RenderError {
  return code === "E_INPUT" ? inputError(at.line, message, at.column) : stageError(code, `line ${at.line}: ${message}`, { line: at.line, column: at.column });
}

/** The E_INPUT error of a token that is not the expected one. */
function unexpected(token: UsdaToken, expected: string): RenderError {
  if (token.kind === "end") return fault("E_INPUT", token, `the usda file ends where ${expected} must be`);
  const found = token.kind === "string" ? "a string" : token.kind === "asset" ? "an asset path" : token.kind === "path" ? "a scene path" : `"${token.text}"`;
  return fault("E_INPUT", token, `the usda file has ${found} where ${expected} must be`);
}

/** Takes the next token. */
function next(p: Parser): UsdaToken {
  const token = p.peeked ?? nextToken(p.scan);
  p.peeked = undefined;
  return token;
}

/** Reads the next token and does not take it. */
function peek(p: Parser): UsdaToken {
  p.peeked ??= nextToken(p.scan);
  return p.peeked;
}

/** Whether the token is the given punctuation character. */
function isPunct(token: UsdaToken, text: string): boolean {
  return token.kind === "punct" && token.text === text;
}

/** Whether the token is a word: an identifier that is not `inf` or `nan` with a sign. */
function isWord(token: UsdaToken): boolean {
  return token.kind === "ident" && token.text[0] !== "-" && token.text[0] !== "+";
}

/** Whether the token is one of the given words. */
function isOneOf(token: UsdaToken, words: readonly string[]): boolean {
  return token.kind === "ident" && words.includes(token.text);
}

/** Takes the given punctuation character. Any other token rejects with E_INPUT. */
function expectPunct(p: Parser, text: string): UsdaToken {
  const token = next(p);
  if (!isPunct(token, text)) throw unexpected(token, `"${text}"`);
  return token;
}

/** Opens one level of a prim or of a bracket. A level over MAX_NESTING rejects with E_LIMIT at the token. */
function enter(p: Parser, at: UsdaPosition): void {
  if (++p.depth > MAX_NESTING) throw nestingError("usda file", at.line, at.column);
}

/** Takes one finite number. */
function finiteNumber(p: Parser): number {
  const token = next(p);
  if (token.kind !== "number" || !Number.isFinite(token.value)) throw unexpected(token, "a finite number");
  return token.value;
}

/** Takes one integer that a number holds exactly. */
function integer(p: Parser): UsdaToken {
  const token = next(p);
  if (token.kind !== "number" || !token.integer || !Number.isSafeInteger(token.value)) throw unexpected(token, "an integer");
  return token;
}

/** Takes one string and gives its text. */
function stringValue(p: Parser): string {
  const token = next(p);
  if (token.kind !== "string") throw unexpected(token, "a string");
  return decodeUsdaString(token.text);
}

/** Takes a tuple of `count` finite numbers and adds them to `out`. */
function tuple(p: Parser, count: number, out: number[]): void {
  expectPunct(p, "(");
  for (let i = 0; i < count; i++) {
    if (i > 0) expectPunct(p, ",");
    out.push(finiteNumber(p));
  }
  expectPunct(p, ")");
}

/** Takes an array. The function `item` takes one value. A comma before the closing bracket rejects, because `item` then finds the bracket. */
function array(p: Parser, item: () => void): void {
  expectPunct(p, "[");
  if (isPunct(peek(p), "]")) {
    next(p);
    return;
  }
  for (;;) {
    item();
    const token = next(p);
    if (isPunct(token, "]")) return;
    if (!isPunct(token, ",")) throw unexpected(token, '"," or "]"');
  }
}

/** Counts one value of a bounded kind, before the parser reads the value. A count over the bound rejects with E_LIMIT at the value. */
function spend(p: Parser, kind: Budget): void {
  const limit = kind === "counts" ? p.maxFacets : 3 * p.maxFacets;
  if (++p.used[kind] <= limit) return;
  const what = { points: "points", indices: "indexes", counts: "faces", colours: "colours" }[kind];
  const bound = kind === "counts" ? "the facet limit" : "three times the facet limit";
  throw fault("maxCadFacets", peek(p), `the usda file has more than ${limit} ${what}; the limit is ${bound} of ${p.maxFacets}`);
}

/**
 * Fast-scans a plain decimal number directly on `scan` without allocating a `UsdaToken` or substring.
 * Returns the parsed finite number and advances `scan.at` & `scan.tokens`, or returns `NaN` leaving `scan` unchanged
 * so the caller falls back to `nextToken` for exact error reporting.
 */
function scanFastFiniteNumber(scan: UsdaScanner): number {
  skipUsdaBlanks(scan);
  const text = scan.text;
  const len = text.length;
  const at = scan.at;
  if (at >= len || scan.tokens >= scan.maxTokens) return NaN;
  const c0 = text.charCodeAt(at);
  let i = c0 === 43 || c0 === 45 ? at + 1 : at;
  if (i >= len) return NaN;
  const first = text.charCodeAt(i);
  if (!((first >= 48 && first <= 57) || (first === 46 && i + 1 < len && text.charCodeAt(i + 1) >= 48 && text.charCodeAt(i + 1) <= 57))) return NaN;
  while (i < len) {
    const d = text.charCodeAt(i) - 48;
    if (d < 0 || d > 9) break;
    i++;
  }
  if (i < len && text.charCodeAt(i) === 46) {
    i++;
    while (i < len) {
      const d = text.charCodeAt(i) - 48;
      if (d < 0 || d > 9) break;
      i++;
    }
  }
  if (i < len) {
    const e = text.charCodeAt(i);
    if (e === 69 || e === 101) {
      i++;
      if (i < len && (text.charCodeAt(i) === 43 || text.charCodeAt(i) === 45)) i++;
      const dStart = i;
      while (i < len) {
        const d = text.charCodeAt(i) - 48;
        if (d < 0 || d > 9) break;
        i++;
      }
      if (i === dStart) return NaN;
    }
  }
  if (i < len) {
    const after = text.charCodeAt(i);
    if ((after >= 65 && after <= 90) || (after >= 97 && after <= 122) || (after >= 48 && after <= 57) || after === 95 || after === 46) return NaN;
  }
  const value = parseStringFloat(text, at, i);
  if (!Number.isFinite(value)) return NaN;
  scan.at = i;
  scan.tokens++;
  return value;
}

/**
 * Fast-reads a `[ (x, y, z), ... ]` numeric tuple array directly from `p.scan` with zero token-object allocations.
 * Falls back to the exact `nextToken`/`unexpected`/`spend` path on any anomaly or limit hit.
 */
function readTuple3Array(p: Parser, kind: "points" | "colours"): number[] {
  const values: number[] = [];
  expectPunct(p, "[");
  if (p.peeked !== undefined) {
    if (isPunct(p.peeked, "]")) {
      p.peeked = undefined;
      return values;
    }
    for (;;) {
      spend(p, kind);
      tuple(p, 3, values);
      const token = next(p);
      if (isPunct(token, "]")) return values;
      if (!isPunct(token, ",")) throw unexpected(token, '"," or "]"');
    }
  }
  const scan = p.scan;
  const text = scan.text;
  const len = text.length;
  const limit = 3 * p.maxFacets;
  skipUsdaBlanks(scan);
  if (scan.at < len && text.charCodeAt(scan.at) === 93 /* ']' */ && scan.tokens < scan.maxTokens) {
    scan.at++;
    scan.tokens++;
    return values;
  }
  for (;;) {
    if (p.used[kind] >= limit) {
      spend(p, kind);
    }
    skipUsdaBlanks(scan);
    if (scan.at >= len || text.charCodeAt(scan.at) !== 40 /* '(' */ || scan.tokens >= scan.maxTokens) {
      // Exact fallback for error/limit reporting
      spend(p, kind);
      tuple(p, 3, values);
      const token = next(p);
      if (isPunct(token, "]")) return values;
      if (!isPunct(token, ",")) throw unexpected(token, '"," or "]"');
      continue;
    }
    p.used[kind]++;
    scan.at++;
    scan.tokens++;
    const x = scanFastFiniteNumber(scan);
    if (Number.isNaN(x)) {
      values.push(finiteNumber(p));
      expectPunct(p, ",");
      values.push(finiteNumber(p));
      expectPunct(p, ",");
      values.push(finiteNumber(p));
      expectPunct(p, ")");
    } else {
      skipUsdaBlanks(scan);
      if (scan.at < len && text.charCodeAt(scan.at) === 44 /* ',' */ && scan.tokens < scan.maxTokens) {
        scan.at++;
        scan.tokens++;
      } else {
        expectPunct(p, ",");
      }
      const y = scanFastFiniteNumber(scan);
      if (Number.isNaN(y)) {
        values.push(x, finiteNumber(p));
        expectPunct(p, ",");
        values.push(finiteNumber(p));
        expectPunct(p, ")");
      } else {
        skipUsdaBlanks(scan);
        if (scan.at < len && text.charCodeAt(scan.at) === 44 /* ',' */ && scan.tokens < scan.maxTokens) {
          scan.at++;
          scan.tokens++;
        } else {
          expectPunct(p, ",");
        }
        const z = scanFastFiniteNumber(scan);
        if (Number.isNaN(z)) {
          values.push(x, y, finiteNumber(p));
          expectPunct(p, ")");
        } else {
          values.push(x, y, z);
          skipUsdaBlanks(scan);
          if (scan.at < len && text.charCodeAt(scan.at) === 41 /* ')' */ && scan.tokens < scan.maxTokens) {
            scan.at++;
            scan.tokens++;
          } else {
            expectPunct(p, ")");
          }
        }
      }
    }
    skipUsdaBlanks(scan);
    if (scan.at < len && scan.tokens < scan.maxTokens) {
      const ch = text.charCodeAt(scan.at);
      if (ch === 44 /* ',' */) {
        scan.at++;
        scan.tokens++;
        continue;
      }
      if (ch === 93 /* ']' */) {
        scan.at++;
        scan.tokens++;
        return values;
      }
    }
    const token = next(p);
    if (isPunct(token, "]")) return values;
    if (!isPunct(token, ",")) throw unexpected(token, '"," or "]"');
  }
}

/**
 * Fast-reads a `[ i0, i1, ... ]` non-negative integer array (`faceVertexCounts` or `faceVertexIndices`) directly from
 * `p.scan` with zero token-object allocations, falling back to `nextToken` on any error or limit.
 */
function readIntArray(p: Parser, kind: "counts" | "indices", minVal: number): number[] {
  const values: number[] = [];
  expectPunct(p, "[");
  const scan = p.scan;
  const text = scan.text;
  const len = text.length;
  const limit = kind === "counts" ? p.maxFacets : 3 * p.maxFacets;
  if (p.peeked === undefined) {
    skipUsdaBlanks(scan);
    if (scan.at < len && text.charCodeAt(scan.at) === 93 /* ']' */ && scan.tokens < scan.maxTokens) {
      scan.at++;
      scan.tokens++;
      return values;
    }
  } else if (isPunct(p.peeked, "]")) {
    p.peeked = undefined;
    return values;
  }
  for (;;) {
    if (p.peeked === undefined && p.used[kind] < limit) {
      skipUsdaBlanks(scan);
      const at = scan.at;
      if (at < len && scan.tokens < scan.maxTokens) {
        const d0 = text.charCodeAt(at) - 48;
        if (d0 >= 0 && d0 <= 9) {
          let i = at + 1;
          let val = d0;
          while (i < len) {
            const d = text.charCodeAt(i) - 48;
            if (d < 0 || d > 9) break;
            val = val * 10 + d;
            i++;
          }
          const after = i < len ? text.charCodeAt(i) : 0;
          const cleanEnd =
            i - at <= 15 &&
            val >= minVal &&
            !(after === 46 || after === 69 || after === 101 || after === 95 || (after >= 65 && after <= 90) || (after >= 97 && after <= 122));
          if (cleanEnd) {
            p.used[kind]++;
            scan.at = i;
            scan.tokens++;
            values.push(val);
            skipUsdaBlanks(scan);
            if (scan.at < len && scan.tokens < scan.maxTokens) {
              const sep = text.charCodeAt(scan.at);
              if (sep === 44 /* ',' */) {
                scan.at++;
                scan.tokens++;
                continue;
              }
              if (sep === 93 /* ']' */) {
                scan.at++;
                scan.tokens++;
                return values;
              }
            }
            const token = next(p);
            if (isPunct(token, "]")) return values;
            if (!isPunct(token, ",")) throw unexpected(token, '"," or "]"');
            continue;
          }
        }
      }
    }
    // Exact fallback for negative numbers, bad tokens, large integers, or limits.
    spend(p, kind);
    const token = integer(p);
    if (kind === "counts") {
      if (token.value < 3) throw fault("E_INPUT", token, `a face has ${token.value} points; a face has 3 points or more`);
      values.push(token.value);
    } else {
      if (token.value < 0) throw fault("E_INPUT", token, `the index ${token.value} is less than 0`);
      values.push(token.value + 0);
    }
    const sep = next(p);
    if (isPunct(sep, "]")) return values;
    if (!isPunct(sep, ",")) throw unexpected(sep, '"," or "]"');
  }
}

/**
 * Skips one value: one token, or one group in brackets. The function checks the tokens and the pairs of the brackets
 * of the group, and no more. It keeps no part of the value.
 */
function skipValue(p: Parser): void {
  const first = next(p);
  if (first.kind !== "punct") {
    if (first.kind === "end") throw unexpected(first, "a value");
    return;
  }
  if (!Object.hasOwn(CLOSER, first.text)) throw unexpected(first, "a value");
  const open: number[] = [CLOSER[first.text]!.charCodeAt(0)];
  enter(p, first);
  const scan = p.scan;
  const text = scan.text;
  const len = text.length;
  while (open.length > 0) {
    if (p.peeked === undefined) {
      skipUsdaBlanks(scan);
      const at = scan.at;
      if (at < len && scan.tokens < scan.maxTokens) {
        const c = text.charCodeAt(at);
        // Fast path for punctuation and plain numbers inside skipped arrays (e.g. normals).
        if (c === 44 /* ',' */ || c === 59 /* ';' */ || c === 58 /* ':' */ || c === 61 /* '=' */) {
          scan.at = at + 1;
          scan.tokens++;
          continue;
        }
        if (c === 40 /* '(' */) {
          scan.at = at + 1;
          scan.tokens++;
          if (++p.depth > MAX_NESTING) throw nestingError("usda file", scan.line, at - scan.lineStart + 1);
          open.push(41);
          continue;
        }
        if (c === 91 /* '[' */) {
          scan.at = at + 1;
          scan.tokens++;
          if (++p.depth > MAX_NESTING) throw nestingError("usda file", scan.line, at - scan.lineStart + 1);
          open.push(93);
          continue;
        }
        if (c === 123 /* '{' */) {
          scan.at = at + 1;
          scan.tokens++;
          if (++p.depth > MAX_NESTING) throw nestingError("usda file", scan.line, at - scan.lineStart + 1);
          open.push(125);
          continue;
        }
        if (c === 41 || c === 93 || c === 125) {
          if (c === open[open.length - 1]) {
            scan.at = at + 1;
            scan.tokens++;
            open.pop();
            p.depth--;
            continue;
          }
        }
        // Fast skip of valid numbers (digits, optional sign, dot, exponent) without allocating a token or parsing.
        const signed = c === 43 || c === 45;
        let i = signed ? at + 1 : at;
        if (i < len) {
          const f = text.charCodeAt(i);
          if ((f >= 48 && f <= 57) || (f === 46 && i + 1 < len && text.charCodeAt(i + 1) >= 48 && text.charCodeAt(i + 1) <= 57)) {
            while (i < len) {
              const d = text.charCodeAt(i) - 48;
              if (d < 0 || d > 9) break;
              i++;
            }
            if (i < len && text.charCodeAt(i) === 46) {
              i++;
              while (i < len) {
                const d = text.charCodeAt(i) - 48;
                if (d < 0 || d > 9) break;
                i++;
              }
            }
            let ok = true;
            if (i < len && (text.charCodeAt(i) === 69 || text.charCodeAt(i) === 101)) {
              i++;
              if (i < len && (text.charCodeAt(i) === 43 || text.charCodeAt(i) === 45)) i++;
              const dStart = i;
              while (i < len) {
                const d = text.charCodeAt(i) - 48;
                if (d < 0 || d > 9) break;
                i++;
              }
              if (i === dStart) ok = false;
            }
            if (ok && i < len) {
              const after = text.charCodeAt(i);
              if ((after >= 65 && after <= 90) || (after >= 97 && after <= 122) || (after >= 48 && after <= 57) || after === 95 || after === 46) ok = false;
            }
            if (ok) {
              scan.at = i;
              scan.tokens++;
              continue;
            }
          }
        }
      }
    }
    const token = next(p);
    const closer = String.fromCharCode(open[open.length - 1]!);
    if (token.kind === "end") throw unexpected(token, `"${closer}"`);
    if (token.kind !== "punct") continue;
    if (Object.hasOwn(CLOSER, token.text)) {
      open.push(CLOSER[token.text]!.charCodeAt(0));
      enter(p, token);
    } else if (token.text === ")" || token.text === "]" || token.text === "}") {
      if (token.text !== closer) throw unexpected(token, `"${closer}"`);
      open.pop();
      p.depth--;
    }
  }
}

/**
 * Reads the entries of stage data, of prim data or of the data of an attribute, after the opening bracket `open`. The
 * function `entry` gets each key. It takes the value and returns true, or it returns false and the value is skipped.
 */
function metadata(p: Parser, open: UsdaToken, entry: (key: UsdaToken) => boolean): void {
  enter(p, open);
  for (;;) {
    let key = next(p);
    if (isPunct(key, ")")) break;
    if (isPunct(key, ";") || key.kind === "string") continue;
    if (!isWord(key)) throw unexpected(key, 'a key or ")"');
    if (LIST_WORDS.includes(key.text) && isWord(peek(p))) key = next(p);
    expectPunct(p, "=");
    if (!entry(key)) skipValue(p);
  }
  p.depth--;
}

/** Reads the data in round brackets when it is next. */
function optionalMetadata(p: Parser, entry: (key: UsdaToken) => boolean): void {
  if (isPunct(peek(p), "(")) metadata(p, next(p), entry);
}

/** Takes one of the given strings. Any other string rejects with E_INPUT at the value. */
function choice<T extends string>(p: Parser, name: string, values: readonly [T, T]): T {
  const at = peek(p);
  const value = stringValue(p);
  if (value !== values[0] && value !== values[1]) {
    throw fault("E_INPUT", at, `${name} is "${value}"; the value must be "${values[0]}" or "${values[1]}"`);
  }
  return value as T;
}

/** Takes the value of a transform op attribute. The value of an op type that the reader does not know is skipped. */
function opValue(p: Parser, name: string, at: UsdaPosition): UsdaOp {
  const type = name.split(":")[1]!;
  if (!Object.hasOwn(OP_VALUES, type)) {
    skipValue(p);
    return { values: undefined, line: at.line, column: at.column };
  }
  const count = OP_VALUES[type]!;
  const values: number[] = [];
  if (count === 1) values.push(finiteNumber(p));
  else if (count === 3) tuple(p, 3, values);
  else {
    expectPunct(p, "(");
    for (let row = 0; row < 4; row++) {
      if (row > 0) expectPunct(p, ",");
      tuple(p, 4, values);
    }
    expectPunct(p, ")");
    if (values[3] !== 0 || values[7] !== 0 || values[11] !== 0 || values[15] !== 1) {
      throw fault("E_INPUT", at, `the matrix of ${name} is not an affine transform; its last column must be 0, 0, 0 and 1`);
    }
  }
  return { values, line: at.line, column: at.column };
}

/** Whether the prim needs the attribute with the given name. */
function needs(prim: UsdaPrim, name: string): boolean {
  if (name === "visibility") return prim.type !== "";
  if (prim.type !== "Xform" && prim.type !== "Mesh") return false;
  return name === "xformOpOrder" || name.startsWith("xformOp:") || (prim.mesh !== undefined && MESH_ATTRIBUTES.includes(name));
}

/** Takes the value of an attribute that the prim needs. The token `at` is the attribute name. */
function readAttribute(p: Parser, prim: UsdaPrim, name: string, at: UsdaToken): void {
  const here = { line: at.line, column: at.column };
  const mesh = prim.mesh;
  if (name === "visibility") {
    prim.invisible = choice(p, name, ["inherited", "invisible"]) === "invisible";
  } else if (name === "xformOpOrder") {
    const names: string[] = [];
    array(p, () => {
      if (names.length === MAX_USDA_OPS) throw fault("unregistered", peek(p), `xformOpOrder has more than ${MAX_USDA_OPS} names`);
      names.push(stringValue(p));
    });
    prim.opOrder = { names, ...here };
  } else if (mesh === undefined || name.startsWith("xformOp:")) {
    prim.ops.set(name, opValue(p, name, here));
  } else if (name === "points" || name === "primvars:displayColor") {
    const kind = name === "points" ? "points" : "colours";
    mesh[kind] = { values: readTuple3Array(p, kind), ...here };
  } else if (name === "faceVertexCounts") {
    mesh.counts = { values: readIntArray(p, "counts", 3), ...here };
  } else if (name === "faceVertexIndices") {
    mesh.indices = { values: readIntArray(p, "indices", 0), ...here };
  } else if (name === "holeIndices") {
    expectPunct(p, "[");
    if (!isPunct(peek(p), "]")) throw fault("E_UNSUPPORTED", at, "the mesh has holeIndices; the reader reads no hole of a face");
    next(p);
  } else if (name === "orientation") {
    mesh.leftHanded = choice(p, name, ["rightHanded", "leftHanded"]) === "leftHanded";
  } else if (name === "subdivisionScheme") {
    mesh.subdivided = stringValue(p) !== "none";
  } else {
    skipValue(p);
    mesh.colourIndexed = true;
  }
}

/**
 * Reads one property, from its first word. With no prim, or for a property that the prim does not need, the function
 * skips the value. The set `seen` holds the needed attributes of the prim, to reject a second one.
 */
function property(p: Parser, first: UsdaToken, prim: UsdaPrim | undefined, seen: Set<string>): void {
  let type = first;
  while (PROPERTY_WORDS.includes(type.text)) {
    type = next(p);
    if (!isWord(type)) throw unexpected(type, "a type");
  }
  if (type.text !== "rel" && isPunct(peek(p), "[")) {
    next(p);
    expectPunct(p, "]");
  }
  const at = next(p);
  if (!isWord(at)) throw unexpected(at, "the name of a property");
  const dot = at.text.indexOf(".");
  const name = dot < 0 ? at.text : at.text.slice(0, dot);
  const needed = prim !== undefined && needs(prim, name);
  if (needed && at.text.slice(dot) === ".timeSamples") {
    throw fault("E_UNSUPPORTED", at, `the attribute ${name} has time samples; the reader reads no animation`);
  }
  const read = needed && dot < 0;
  if (read) {
    if (seen.has(name)) throw fault("E_INPUT", at, `the prim has the attribute ${name} two times`);
    seen.add(name);
  }
  if (isPunct(peek(p), "=")) {
    next(p);
    if (!read) skipValue(p);
    else if (isOneOf(peek(p), ["None"])) next(p);
    else readAttribute(p, prim, name, at);
  }
  optionalMetadata(p, (key) => {
    if (!read || name !== "primvars:displayColor" || key.text !== "interpolation") return false;
    prim.mesh!.interpolation = stringValue(p);
    return true;
  });
}

/** Takes `true`, `false`, 1 or 0. */
function bool(p: Parser): boolean {
  const token = next(p);
  if (isOneOf(token, ["true", "false"])) return token.text === "true";
  if (token.kind === "number" && token.integer && (token.value === 0 || token.value === 1)) return token.value === 1;
  throw unexpected(token, "true, false, 1 or 0");
}

/**
 * Reads one prim, from its first word, and adds it to `out` when the reader reads it. With `skip`, the prim is in a
 * prim that the reader skips. A skipped prim is read with the same grammar, so a composition arc in it rejects too.
 */
function prim(p: Parser, keyword: UsdaToken, skip: boolean, out: UsdaPrim[]): void {
  enter(p, keyword);
  let token = next(p);
  let type = "";
  if (isWord(token)) {
    type = token.text;
    token = next(p);
  }
  if (token.kind !== "string") throw unexpected(token, "the name of a prim");
  let active = true;
  let displayName: string | undefined;
  optionalMetadata(p, (key) => {
    if (Object.hasOwn(ARCS, key.text)) throw fault("E_UNSUPPORTED", key, `the usda file has ${ARCS[key.text]!}; ${NO_COMPOSITION}`);
    if (key.text === "active") active = bool(p);
    else if (key.text === "displayName") displayName = stringValue(p);
    else return false;
    return true;
  });
  expectPunct(p, "{");
  const inModel = !skip && keyword.text === "def" && active;
  const read = inModel && READ_TYPES.includes(type);
  if (inModel && !read && !QUIET_TYPES.includes(type)) p.skippedTypes.add(type, true);
  const made: UsdaPrim | undefined = !read
    ? undefined
    : {
        type: type as UsdaPrimType,
        name: decodeUsdaString(token.text),
        displayName,
        invisible: false,
        opOrder: undefined,
        ops: new Map(),
        mesh: type !== "Mesh" ? undefined : { points: undefined, counts: undefined, indices: undefined, colours: undefined, interpolation: "constant", colourIndexed: false, leftHanded: false, subdivided: true },
        children: [],
        line: keyword.line,
        column: keyword.column,
      };
  const seen = new Set<string>();
  for (;;) {
    const word = next(p);
    if (isPunct(word, "}")) break;
    if (isPunct(word, ";")) continue;
    if (!isWord(word)) throw unexpected(word, 'a property, a prim or "}"');
    if (PRIM_WORDS.includes(word.text)) prim(p, word, made === undefined, made === undefined ? [] : made.children);
    else if (word.text === "variantSet") throw fault("E_UNSUPPORTED", word, `the usda file has a variant set; ${NO_COMPOSITION}`);
    else if (word.text === "reorder" && isOneOf(peek(p), ["nameChildren", "properties"])) {
      next(p);
      expectPunct(p, "=");
      skipValue(p);
    } else property(p, word, made, seen);
  }
  p.depth--;
  if (made !== undefined) out.push(made);
}

/**
 * Parses one USD text file. The facet limit gives the bounds of the points, the indexes, the faces and the colours of
 * all meshes. A fault of the text rejects with E_INPUT. A composition arc, time samples of a needed attribute and a
 * hole of a face reject with E_UNSUPPORTED. A file over a bound rejects with E_LIMIT. Each error has the line and the
 * column.
 */
export function parseUsda(text: string, maxFacets: number, maxTokens?: number): UsdaLayer {
  const p: Parser = {
    scan: usdaScanner(text, maxTokens),
    peeked: undefined,
    depth: 0,
    maxFacets,
    used: { points: 0, indices: 0, counts: 0, colours: 0 },
    skippedTypes: new WarningKinds(),
  };
  const layer: UsdaLayer = { metersPerUnit: 0.01, upAxis: "Y", prims: [], assets: 0, skippedTypes: [] };
  optionalMetadata(p, (key) => {
    if (key.text === "subLayers") throw fault("E_UNSUPPORTED", key, "the usda file has a sublayer; the reader reads one file and opens no other file");
    if (key.text === "metersPerUnit") {
      const at = peek(p);
      layer.metersPerUnit = finiteNumber(p);
      if (!(layer.metersPerUnit > 0)) throw fault("E_INPUT", at, `metersPerUnit is ${at.text}; the value must be a finite number larger than 0`);
    } else if (key.text === "upAxis") layer.upAxis = choice(p, "upAxis", ["Y", "Z"]);
    else return false;
    return true;
  });
  for (;;) {
    const word = next(p);
    if (word.kind === "end") break;
    if (isPunct(word, ";")) continue;
    if (isOneOf(word, PRIM_WORDS)) prim(p, word, false, layer.prims);
    else if (isOneOf(word, ["reorder"]) && isOneOf(peek(p), ["rootPrims"])) {
      next(p);
      expectPunct(p, "=");
      skipValue(p);
    } else throw unexpected(word, PRIM_EXPECTED);
  }
  layer.assets = p.scan.assets;
  layer.skippedTypes = [...p.skippedTypes.kept.keys()];
  const summary = p.skippedTypes.summary();
  if (summary !== undefined) layer.skippedSummary = summary;
  return layer;
}
