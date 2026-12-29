/**
 * The strict XML reader of the BPMN and DMN inputs. The reader has no dependency. It reads the XML declaration, elements,
 * attributes, text, CDATA sections and comments, and it resolves the namespace declarations. It rejects a DOCTYPE, each
 * entity declaration, each entity reference that is not predefined and each processing instruction, so no entity can
 * expand and no external file is named. The reader goes forward only, with an explicit stack and no recursion, and it
 * adds each character that it reads to the step count of `src/scan-work.ts`. Each limit applies before the reader copies
 * the text that the limit bounds.
 */
import { RenderError, stageError, type ErrorLimit } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { count, indexFrom } from "../scan-work.ts";

/** The largest number of elements in one XML source. */
export const MAX_XML_ELEMENTS = 20000;
/** The largest number of attributes on one element. A namespace declaration counts as an attribute. */
export const MAX_XML_ATTRIBUTES = 64;
/** The longest element name or attribute name, in characters, with its prefix and its colon. */
export const MAX_XML_NAME = 256;
/** The longest attribute value, in characters as the source writes them. */
export const MAX_XML_VALUE = 4096;
/** The longest text of one element, in characters as the source writes them. The text of a child does not count. */
export const MAX_XML_TEXT = 65536;
/** The longest reference, in characters, from its `&` to its `;`. */
const MAX_REFERENCE = 16;
/** The longest part of a source name that a message shows. */
const MAX_SHOWN = 40;

/** The namespace that the prefix `xml` always has. */
const XML_NAMESPACE = "http://www.w3.org/XML/1998/namespace";

/** One attribute of an element. A namespace declaration is not an attribute of the tree. */
export interface XmlAttribute {
  /** The name as the source writes it, with its prefix. */
  name: string;
  /** The namespace URI of the prefix. An attribute with no prefix has the empty namespace. */
  namespace: string;
  /** The name without its prefix. */
  local: string;
  /** The value, with each reference decoded and each tab and line end changed to a space. */
  value: string;
}

/** One element of the tree. */
export interface XmlElement {
  /** The name as the source writes it, with its prefix. */
  name: string;
  /** The namespace URI of the element, or the empty text when the element has no namespace. */
  namespace: string;
  /** The name without its prefix. */
  local: string;
  attributes: XmlAttribute[];
  children: XmlElement[];
  /** The text and the CDATA sections of the element, without the text of its children. */
  text: string;
  /** The offset of the `<` of the start tag in the source. `xmlPosition` gives its line and column. */
  offset: number;
}

/** The tree of one XML source, and the warnings of the reader. */
export interface XmlDocument {
  root: XmlElement;
  warnings: string[];
}

/** The options of one read. */
export interface XmlReadOptions {
  /**
   * The reader calls this function with each element that closes and with its parent. The root element is not given.
   * When the function returns true, the element leaves the tree and the element count decreases by one. Thus a caller
   * reads a long list of small elements with a small tree. The caller sets its own limit on the elements that it takes.
   */
  take?: (element: XmlElement, parent: XmlElement) => boolean;
  /**
   * When true, text of white space only is not text of its element: the reader does not keep it and does not count it
   * against MAX_XML_TEXT. Thus the line ends between a long list of child elements are not a limit.
   */
  skipBlankText?: boolean;
  /**
   * The element limit of the read. The default is MAX_XML_ELEMENTS. A caller with a source of many small elements gives
   * its own limit. An element that `take` takes does not count against the limit.
   */
  maxElements?: number;
}

/** The one-based line and column of an offset. An offset at the end of the source has no column. */
export function xmlPosition(source: string, offset: number): { line: number; column?: number } {
  let line = 1;
  let start = 0;
  for (let at = source.indexOf("\n"); at >= 0 && at < offset; at = source.indexOf("\n", at + 1)) {
    line += 1;
    start = at + 1;
  }
  return offset >= source.length ? { line } : { line, column: offset - start + 1 };
}

/** The one-based line of each offset. The offsets must be in ascending order, so the function reads the source one time. */
export function xmlLines(source: string, offsets: readonly number[]): number[] {
  let line = 1;
  let at = indexFrom(source, "\n", 0);
  return offsets.map((offset) => {
    while (at >= 0 && at < offset) {
      line += 1;
      at = indexFrom(source, "\n", at + 1);
    }
    return line;
  });
}

/** The value of the attribute with the local name and the namespace, or undefined. */
export function xmlAttribute(element: XmlElement, local: string, namespace = ""): string | undefined {
  const attrs = element.attributes;
  for (let i = 0; i < attrs.length; i++) {
    const a = attrs[i]!;
    if (a.local === local && a.namespace === namespace) return a.value;
  }
  return undefined;
}

/** The start of a name of the source for a message. A long name ends with three dots. */
export function shownName(name: string): string {
  return name.length > MAX_SHOWN ? `${name.slice(0, MAX_SHOWN)}...` : name;
}

const TAB = 0x09;
const LF = 0x0a;
const CR = 0x0d;
const SPACE = 0x20;
const BANG = 0x21;
const DOUBLE_QUOTE = 0x22;
const AMPERSAND = 0x26;
const SINGLE_QUOTE = 0x27;
const SLASH = 0x2f;
const COLON = 0x3a;
const SEMICOLON = 0x3b;
const LESS = 0x3c;
const EQUALS = 0x3d;
const GREATER = 0x3e;
const QUESTION = 0x3f;
const BRACKET = 0x5d;

/** The five entity references that XML defines with no declaration. */
const PREDEFINED: ReadonlyMap<string, string> = new Map([
  ["lt", "<"],
  ["gt", ">"],
  ["amp", "&"],
  ["quot", '"'],
  ["apos", "'"],
]);

/** The pseudo-attributes that can follow `version` in an XML declaration, in their order. */
const DECLARATION_ORDER = ["encoding", "standalone"];

/** Matches any UTF-16 code unit that could be XML-forbidden or part of a surrogate pair. */
const MAYBE_FORBIDDEN_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/;
const HEX_DIGITS = /^[0-9A-Fa-f]+$/;
const DEC_DIGITS = /^[0-9]+$/;
const ENTITY_NAME = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
const ENCODING_NAME = /^[A-Za-z][A-Za-z0-9._-]*$/;

/** ASCII lookup tables for XML name start and continuation characters. Non-ASCII (>= 128) is accepted by both. */
const NAME_START = new Uint8Array(128);
const NAME_CHAR = new Uint8Array(128);
for (let c = 0x41; c <= 0x5a; c++) {
  NAME_START[c] = 1;
  NAME_CHAR[c] = 1;
}
for (let c = 0x61; c <= 0x7a; c++) {
  NAME_START[c] = 1;
  NAME_CHAR[c] = 1;
}
NAME_START[0x5f] = 1;
NAME_CHAR[0x5f] = 1;
for (let c = 0x30; c <= 0x39; c++) NAME_CHAR[c] = 1;
NAME_CHAR[0x2d] = 1;
NAME_CHAR[0x2e] = 1;

/** Pre-allocated single-character ASCII strings to avoid 1-char slices for short attribute/element names. */
const ASCII_1: readonly string[] = Array.from({ length: 128 }, (_, c) => String.fromCharCode(c));

/** Whether XML 1.0 permits the code point as a character. */
function isXmlChar(point: number): boolean {
  return (
    point === TAB ||
    point === LF ||
    point === CR ||
    (point >= 0x20 && point <= 0xd7ff) ||
    (point >= 0xe000 && point <= 0xfffd) ||
    (point >= 0x10000 && point <= 0x10ffff)
  );
}

/** An element that is open, with the prefixes that its start tag declared and the parts of its text. */
interface OpenElement {
  element: XmlElement;
  declared: string[] | undefined;
  firstText: string;
  parts: string[] | undefined;
  textLength: number;
}

function xmlError(source: string, code: "E_INPUT" | ErrorLimit, offset: number, message: string): RenderError {
  const position = xmlPosition(source, offset);
  return stageError(code, `line ${position.line}: ${message}`, position);
}

function rejectXml(source: string, offset: number, message: string): never {
  throw xmlError(source, "E_INPUT", offset, message);
}

function limitXml(source: string, offset: number, message: string): never {
  throw xmlError(source, "unregistered", offset, message);
}

/** Rejects each character that XML 1.0 does not permit. A surrogate needs its partner. */
function checkCharacters(source: string, end: number): void {
  count(end);
  const hit = MAYBE_FORBIDDEN_XML.exec(source);
  if (hit === null) return;
  for (let k = hit.index; k < end; k++) {
    const code = source.charCodeAt(k);
    if (code >= 0x20 && code < 0xd800) continue;
    if (code === TAB || code === LF || code === CR) continue;
    if (code >= 0xe000 && code <= 0xfffd) continue;
    if (code >= 0xd800 && code <= 0xdbff) {
      const low = source.charCodeAt(k + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        k += 1;
        continue;
      }
    }
    rejectXml(source, k, `the character U+${code.toString(16).toUpperCase().padStart(4, "0")} is not permitted in XML 1.0`);
  }
}

/** After checkCharacters(), the only characters <= SPACE (0x20) in `source` are TAB, LF, CR and SPACE. */
function skipSpaces(source: string, from: number, end: number): number {
  let k = from;
  while (k < end && source.charCodeAt(k) <= SPACE) k += 1;
  count(k - from + 1);
  return k;
}

/** Monomorphic out-parameter for `scanName`, avoiding per-call allocations. */
interface NameResult {
  name: string;
  colon: number;
}

/**
 * Reads a name starting at `from`, writing the name and colon offset into `out` and returning the offset after the name.
 * A name has at most one colon, between two parts. Short names are interned in the per-read 128-slot `cache`.
 */
function scanName(
  source: string,
  from: number,
  end: number,
  cache: (string | undefined)[],
  out: NameResult,
): number {
  if (from >= end) rejectXml(source, from, "a name must come here");
  const c0 = source.charCodeAt(from);
  if (c0 < 128 && NAME_START[c0] === 0) rejectXml(source, from, "a name must come here");
  let colon = -1;
  let hash = c0;
  let k = from + 1;
  const limit = from + MAX_XML_NAME;
  while (k < end) {
    const code = source.charCodeAt(k);
    if (code === COLON) {
      if (colon >= 0) rejectXml(source, from, "a name holds more than one colon");
      colon = k;
    } else if (code < 128 && NAME_CHAR[code] === 0) {
      break;
    }
    if (k >= limit) limitXml(source, from, `a name holds more than ${MAX_XML_NAME} characters`);
    hash = ((hash << 5) - hash + code) | 0;
    k += 1;
  }
  if (colon >= 0) {
    if (colon + 1 >= end) rejectXml(source, from, "a colon must be between a prefix and a local name");
    const after = source.charCodeAt(colon + 1);
    if (after < 128 && NAME_START[after] === 0) rejectXml(source, from, "a colon must be between a prefix and a local name");
  }
  const len = k - from;
  let name: string;
  if (len === 1 && c0 < 128) {
    name = ASCII_1[c0]!;
  } else if (len <= 32) {
    const slot = hash & 127;
    const cached = cache[slot];
    if (cached !== undefined && cached.length === len && cached.charCodeAt(0) === c0 && source.startsWith(cached, from)) {
      name = cached;
    } else {
      name = source.slice(from, k);
      cache[slot] = name;
    }
  } else {
    name = source.slice(from, k);
  }
  out.name = name;
  out.colon = colon;
  return k;
}

/** Reads the reference whose `&` is at `at`, in a text ending at `to`. Writes the next offset into `nextOut[0]`. */
function readReference(source: string, at: number, to: number, nextOut: [number]): string {
  const last = to < at + MAX_REFERENCE ? to : at + MAX_REFERENCE;
  let semicolon = -1;
  for (let k = at + 1; k < last; k++) {
    if (source.charCodeAt(k) === SEMICOLON) {
      semicolon = k;
      break;
    }
  }
  count(semicolon < 0 ? last - at : semicolon + 1 - at);
  if (semicolon > at + 1) {
    const rlen = semicolon - at - 1;
    const c0 = source.charCodeAt(at + 1);
    if (rlen === 2) {
      if (source.charCodeAt(at + 2) === 0x74) {
        if (c0 === 0x6c) {
          nextOut[0] = semicolon + 1;
          return "<";
        }
        if (c0 === 0x67) {
          nextOut[0] = semicolon + 1;
          return ">";
        }
      }
    } else if (rlen === 3) {
      if (c0 === 0x61 && source.charCodeAt(at + 2) === 0x6d && source.charCodeAt(at + 3) === 0x70) {
        nextOut[0] = semicolon + 1;
        return "&";
      }
    } else if (rlen === 4) {
      if (c0 === 0x71 && source.charCodeAt(at + 2) === 0x75 && source.charCodeAt(at + 3) === 0x6f && source.charCodeAt(at + 4) === 0x74) {
        nextOut[0] = semicolon + 1;
        return '"';
      }
      if (c0 === 0x61 && source.charCodeAt(at + 2) === 0x70 && source.charCodeAt(at + 3) === 0x6f && source.charCodeAt(at + 4) === 0x73) {
        nextOut[0] = semicolon + 1;
        return "'";
      }
    }
  }
  const body = semicolon < 0 ? "" : source.slice(at + 1, semicolon);
  if (body.startsWith("#")) {
    const hex = body.startsWith("#x");
    const digits = body.slice(hex ? 2 : 1);
    if (!(hex ? HEX_DIGITS : DEC_DIGITS).test(digits)) rejectXml(source, at, "the character reference is not a number");
    const point = Number.parseInt(digits, hex ? 16 : 10);
    if (!isXmlChar(point)) rejectXml(source, at, `the character reference &${body}; names a character that XML 1.0 does not permit`);
    nextOut[0] = semicolon + 1;
    return String.fromCodePoint(point);
  }
  if (!ENTITY_NAME.test(body)) rejectXml(source, at, "the character & starts no reference; write &amp;");
  const text = PREDEFINED.get(body);
  if (text === undefined) return rejectXml(source, at, `the entity reference &${body}; is not predefined; the reader expands no entity`);
  nextOut[0] = semicolon + 1;
  return text;
}

/** Copies an attribute value from `from` to `to`, decoding references and changing tabs and line ends to spaces. */
function decodeValue(source: string, from: number, to: number, refNext: [number]): string {
  count(to - from);
  let k = from;
  for (; k < to; k++) {
    const code = source.charCodeAt(k);
    if (code > LESS) continue;
    if (code < SPACE || code === AMPERSAND || code === LESS) break;
  }
  if (k === to) return source.slice(from, to);
  let out = "";
  let run = from;
  for (; k < to; k++) {
    const code = source.charCodeAt(k);
    if (code > LESS) continue;
    if (code === AMPERSAND) {
      const text = readReference(source, k, to, refNext);
      out += source.slice(run, k) + text;
      run = refNext[0];
      k = run - 1;
    } else if (code < SPACE) {
      out += source.slice(run, k) + " ";
      if (code === CR && k + 1 < to && source.charCodeAt(k + 1) === LF) k += 1;
      run = k + 1;
    } else if (code === LESS) {
      rejectXml(source, k, "the character < is not permitted in an attribute value; write &lt;");
    }
  }
  return out + source.slice(run, to);
}

/** Copies element text from `from` to `to`, decoding references, normalizing CRLF/CR to LF and rejecting `]]>`. */
function decodeText(source: string, from: number, to: number, refNext: [number]): string {
  count(to - from);
  let k = from;
  for (; k < to; k++) {
    const code = source.charCodeAt(k);
    if (code > GREATER) continue;
    if (code === AMPERSAND || code === CR) break;
    if (code === GREATER && k - from >= 2 && source.charCodeAt(k - 1) === BRACKET && source.charCodeAt(k - 2) === BRACKET) {
      rejectXml(source, k - 2, "the text holds ]]> outside a CDATA section");
    }
  }
  if (k === to) return source.slice(from, to);
  let out = "";
  let run = from;
  for (; k < to; k++) {
    const code = source.charCodeAt(k);
    if (code > GREATER) continue;
    if (code === AMPERSAND) {
      const text = readReference(source, k, to, refNext);
      out += source.slice(run, k) + text;
      run = refNext[0];
      k = run - 1;
    } else if (code === CR) {
      out += source.slice(run, k) + "\n";
      if (k + 1 < to && source.charCodeAt(k + 1) === LF) k += 1;
      run = k + 1;
    } else if (code === GREATER && k - from >= 2 && source.charCodeAt(k - 1) === BRACKET && source.charCodeAt(k - 2) === BRACKET) {
      rejectXml(source, k - 2, "the text holds ]]> outside a CDATA section");
    }
  }
  return out + source.slice(run, to);
}

/** Copies a CDATA section from `from` to `to`, normalizing CRLF and CR to LF. */
function decodeCdata(source: string, from: number, to: number): string {
  count(to - from);
  // Search only this section. A search to the end of the document for
  // every short CDATA section would make the total work quadratic.
  let out = "";
  let run = from;
  for (let cr = from; cr < to; cr++) {
    if (source.charCodeAt(cr) !== CR) continue;
    out += source.slice(run, cr) + "\n";
    if (cr + 1 < to && source.charCodeAt(cr + 1) === LF) cr += 1;
    run = cr + 1;
  }
  return out + source.slice(run, to);
}

/** Adds the source from `from` to `to` to the text of the open element. The length check comes before the copy. */
function addElementText(source: string, open: OpenElement, from: number, to: number, cdata: boolean, refNext: [number]): void {
  if (open.textLength + (to - from) > MAX_XML_TEXT) {
    limitXml(source, from, `the text of the element ${shownName(open.element.name)} holds more than ${MAX_XML_TEXT} characters`);
  }
  open.textLength += to - from;
  const chunk = cdata ? decodeCdata(source, from, to) : decodeText(source, from, to, refNext);
  if (chunk === "") return;
  if (open.parts !== undefined) open.parts.push(chunk);
  else if (open.firstText === "") open.firstText = chunk;
  else open.parts = [open.firstText, chunk];
}

/** Reads the XML declaration at `at` and returns the offset after it. */
function readXmlDeclaration(source: string, at: number, end: number, warnings: string[]): number {
  let k = at + 5;
  let next = 0;
  for (let index = 0; ; index++) {
    k = skipSpaces(source, k, end);
    if (source.startsWith("?>", k)) {
      if (index === 0) rejectXml(source, at, "the XML declaration must have the version 1.0");
      return k + 2;
    }
    const nameStart = k;
    while (k < end && source.charCodeAt(k) >= 0x61 && source.charCodeAt(k) <= 0x7a) k += 1;
    count(k - nameStart);
    const name = source.slice(nameStart, k);
    k = skipSpaces(source, k, end);
    if (name === "" || k >= end || source.charCodeAt(k) !== EQUALS) rejectXml(source, at, "the XML declaration does not close");
    k = skipSpaces(source, k + 1, end);
    const quote = k < end ? source.charCodeAt(k) : -1;
    if (quote !== DOUBLE_QUOTE && quote !== SINGLE_QUOTE) rejectXml(source, at, "the XML declaration does not close");
    const close = indexFrom(source, quote === DOUBLE_QUOTE ? '"' : "'", k + 1);
    if (close < 0 || close - k > MAX_XML_VALUE) rejectXml(source, at, "the XML declaration does not close");
    const value = source.slice(k + 1, close);
    k = close + 1;
    if (index === 0) {
      if (name !== "version" || value !== "1.0") rejectXml(source, at, "the XML declaration must have the version 1.0");
      continue;
    }
    const place = DECLARATION_ORDER.indexOf(name, next);
    if (place < 0) rejectXml(source, nameStart, `the XML declaration holds ${shownName(name)} in a place that XML does not permit`);
    next = place + 1;
    if (name === "standalone") {
      if (value !== "yes" && value !== "no") rejectXml(source, nameStart, "the standalone value of the XML declaration must be yes or no");
    } else if (!ENCODING_NAME.test(value)) {
      rejectXml(source, nameStart, "the encoding of the XML declaration is not an encoding name");
    } else if (value.toUpperCase() !== "UTF-8") {
      const line = xmlPosition(source, nameStart).line;
      warnings.push(`line ${line}: the XML declaration names the encoding ${shownName(value)}; the reader does not decode the source and reads it as text`);
    }
  }
}

/** The namespace URI of a prefix in scope. `at` is the offset of the construct that uses the prefix. */
function resolvePrefix(source: string, scopes: Map<string, string[]>, prefix: string, at: number): string {
  if (prefix === "xml") return XML_NAMESPACE;
  const declarations = scopes.get(prefix);
  if (declarations !== undefined && declarations.length > 0) return declarations[declarations.length - 1]!;
  if (prefix !== "") rejectXml(source, at, `the prefix ${shownName(prefix)} has no declaration`);
  return "";
}

/** Removes the declarations of an element that closes and returns the updated default namespace. */
function leaveScopes(scopes: Map<string, string[]>, declared: string[], defaultNamespace: string): string {
  let nextDefault = defaultNamespace;
  for (let j = 0; j < declared.length; j++) {
    const prefix = declared[j]!;
    const declarations = scopes.get(prefix)!;
    declarations.pop();
    if (prefix === "") {
      nextDefault = declarations.length > 0 ? declarations[declarations.length - 1]! : "";
    }
  }
  return nextDefault;
}

/**
 * Reads one XML source into a tree. A construct that the reader does not permit rejects with E_INPUT, and a source over
 * a limit rejects with E_LIMIT. Each error has the line and the column of its construct. The option `take` gives each
 * closed element to the caller, and the option `maxElements` gives the element limit of a source of many small
 * elements, see `XmlReadOptions`. With no option, the reader keeps each element and each text, and the element limit is
 * MAX_XML_ELEMENTS.
 */
export function readXml(source: string, options: XmlReadOptions = {}): XmlDocument {
  const maxElements = options.maxElements ?? MAX_XML_ELEMENTS;
  const skipBlankText = options.skipBlankText === true;
  const take = options.take;
  const end = source.length;
  const warnings: string[] = [];
  /** Pooled open-element stack frames (`stackDepth` active frames). */
  const stack: OpenElement[] = [];
  let stackDepth = 0;
  /** The declarations of each prefix that are in scope, the nearest one last. The empty prefix is the default namespace. */
  const scopes = new Map<string, string[]>();
  /** Reusable per-read scratch buffers to avoid per-element allocations. */
  const nameCache: (string | undefined)[] = new Array<string | undefined>(128);
  const nameOut: NameResult = { name: "", colon: -1 };
  const refNext: [number] = [0];
  const seenNames: string[] = [];
  const writtenSet = new Set<string>();
  const expandedSet = new Set<string>();
  const prefixedIdx: number[] = [];
  const prefixedOff: number[] = [];
  const prefixedColon: number[] = [];
  let defaultNamespace = "";
  let root: XmlElement | undefined;
  let elements = 0;

  checkCharacters(source, end);
  let i = end > 0 && source.charCodeAt(0) === 0xfeff ? 1 : 0;
  if (i + 5 < end && source.charCodeAt(i) === LESS && source.charCodeAt(i + 1) === QUESTION && source.startsWith("<?xml", i) && source.charCodeAt(i + 5) <= SPACE) {
    i = readXmlDeclaration(source, i, end, warnings);
  }

  while (i < end) {
    if (source.charCodeAt(i) !== LESS) {
      if (stackDepth > 0) {
        if (skipBlankText) {
          let k = i;
          while (k < end && source.charCodeAt(k) <= SPACE) k += 1;
          if (k === end || source.charCodeAt(k) === LESS) {
            count(k - i + 1);
            i = k;
            continue;
          }
          if (k > i) count(k - i);
          const less = indexFrom(source, "<", k);
          const to = less < 0 ? end : less;
          addElementText(source, stack[stackDepth - 1]!, i, to, false, refNext);
          i = to;
          continue;
        }
        const less = indexFrom(source, "<", i);
        const to = less < 0 ? end : less;
        addElementText(source, stack[stackDepth - 1]!, i, to, false, refNext);
        i = to;
        continue;
      }
      const less = indexFrom(source, "<", i);
      const to = less < 0 ? end : less;
      const first = skipSpaces(source, i, end);
      if (first < to) rejectXml(source, first, "text is outside the root element");
      i = to;
      continue;
    }

    const mark = i + 1 < end ? source.charCodeAt(i + 1) : -1;
    if (mark === SLASH) {
      if (stackDepth > 0) {
        const open = stack[stackDepth - 1]!;
        const expected = open.element.name;
        const closeAt = i + 2 + expected.length;
        if (closeAt < end && source.charCodeAt(closeAt) === GREATER && source.startsWith(expected, i + 2)) {
          count(expected.length + 3);
          stackDepth -= 1;
          const el = open.element;
          el.text = open.parts === undefined ? open.firstText : open.parts.join("");
          const dec = open.declared;
          open.element = undefined!;
          open.declared = undefined;
          open.parts = undefined;
          if (take !== undefined && stackDepth > 0) {
            const parent = stack[stackDepth - 1]!.element;
            if (take(el, parent)) {
              parent.children.pop();
              elements -= 1;
            }
          }
          if (dec !== undefined) defaultNamespace = leaveScopes(scopes, dec, defaultNamespace);
          i = closeAt + 1;
          continue;
        }
      }
      const nameEnd = scanName(source, i + 2, end, nameCache, nameOut);
      count(nameEnd - (i + 2));
      const name = nameOut.name;
      const close = skipSpaces(source, nameEnd, end);
      if (close >= end || source.charCodeAt(close) !== GREATER) rejectXml(source, i, `the end tag ${shownName(name)} does not close`);
      if (stackDepth === 0) return rejectXml(source, i, `the end tag ${shownName(name)} has no start tag`);
      const open = stack[stackDepth - 1]!;
      if (open.element.name !== name) {
        const line = xmlPosition(source, open.element.offset).line;
        rejectXml(source, i, `the end tag ${shownName(name)} does not agree with the start tag ${shownName(open.element.name)} of line ${line}`);
      }
      stackDepth -= 1;
      const el = open.element;
      el.text = open.parts === undefined ? open.firstText : open.parts.join("");
      const dec = open.declared;
      open.element = undefined!;
      open.declared = undefined;
      open.parts = undefined;
      if (take !== undefined && stackDepth > 0) {
        const parent = stack[stackDepth - 1]!.element;
        if (take(el, parent)) {
          parent.children.pop();
          elements -= 1;
        }
      }
      if (dec !== undefined) defaultNamespace = leaveScopes(scopes, dec, defaultNamespace);
      i = close + 1;
      continue;
    }

    if (mark === BANG) {
      if (source.startsWith("<!--", i)) {
        const close = indexFrom(source, "--", i + 4);
        if (close < 0) rejectXml(source, i, "the comment does not close");
        if (close + 2 >= end || source.charCodeAt(close + 2) !== GREATER) rejectXml(source, close, "a comment holds -- before its end");
        i = close + 3;
        continue;
      }
      if (source.startsWith("<![CDATA[", i)) {
        if (stackDepth === 0) rejectXml(source, i, "a CDATA section is outside the root element");
        const close = indexFrom(source, "]]>", i + 9);
        if (close < 0) rejectXml(source, i, "the CDATA section does not close");
        addElementText(source, stack[stackDepth - 1]!, i + 9, close, true, refNext);
        i = close + 3;
        continue;
      }
      if (source.startsWith("<!DOCTYPE", i)) rejectXml(source, i, "a DOCTYPE declaration is not permitted; the reader reads no DTD and expands no entity");
      if (source.startsWith("<!ENTITY", i)) rejectXml(source, i, "an entity declaration is not permitted; the reader expands no entity");
      return rejectXml(source, i, "a <! declaration is not permitted");
    }

    if (mark === QUESTION) {
      if (i + 5 < end && source.startsWith("<?xml", i) && source.charCodeAt(i + 5) <= SPACE) {
        rejectXml(source, i, "the XML declaration must be at the start of the source");
      }
      rejectXml(source, i, "a processing instruction is not permitted");
    }

    // Start tag or empty-element tag at `at = i`.
    const at = i;
    if (stackDepth === 0 && root !== undefined) rejectXml(source, at, "a second root element is not permitted");
    const nameEnd = scanName(source, at + 1, end, nameCache, nameOut);
    const name = nameOut.name;
    const elementColon = nameOut.colon;
    if (stackDepth >= MAX_NESTING) {
      const position = xmlPosition(source, at);
      throw nestingError("XML source", position.line, position.column);
    }
    if (elements >= maxElements) limitXml(source, at, `the XML source holds more than ${maxElements} elements`);
    elements += 1;

    const attributes: XmlAttribute[] = [];
    let attrCount = 0;
    let useWrittenSet = false;
    let declared: string[] | undefined;
    let prefixedCount = 0;
    let k = nameEnd;
    let empty = false;
    for (;;) {
      let next = k;
      while (next < end && source.charCodeAt(next) <= SPACE) next += 1;
      const code = next < end ? source.charCodeAt(next) : -1;
      if (code === GREATER) {
        k = next + 1;
        break;
      }
      if (code === SLASH) {
        if (next + 1 >= end || source.charCodeAt(next + 1) !== GREATER) {
          rejectXml(source, at, `the tag ${shownName(name)} does not close`);
        }
        empty = true;
        k = next + 2;
        break;
      }
      if (next >= end) rejectXml(source, at, `the tag ${shownName(name)} does not close`);
      if (next === k) rejectXml(source, next, "white space must come before an attribute");
      if (attrCount >= MAX_XML_ATTRIBUTES) limitXml(source, next, `the element ${shownName(name)} holds more than ${MAX_XML_ATTRIBUTES} attributes`);
      const attributeEnd = scanName(source, next, end, nameCache, nameOut);
      const attributeName = nameOut.name;
      const attributeColon = nameOut.colon;
      let equals = attributeEnd;
      while (equals < end && source.charCodeAt(equals) <= SPACE) equals += 1;
      if (equals >= end || source.charCodeAt(equals) !== EQUALS) rejectXml(source, next, `the attribute ${shownName(attributeName)} has no value`);
      let open = equals + 1;
      while (open < end && source.charCodeAt(open) <= SPACE) open += 1;
      const quote = open < end ? source.charCodeAt(open) : -1;
      if (quote !== DOUBLE_QUOTE && quote !== SINGLE_QUOTE) rejectXml(source, open, `the value of the attribute ${shownName(attributeName)} has no quotes`);
      const valStart = open + 1;
      const valLimit = valStart + MAX_XML_VALUE + 1 < end ? valStart + MAX_XML_VALUE + 1 : end;
      let scan = valStart;
      let plain = false;
      while (scan < valLimit) {
        const c = source.charCodeAt(scan);
        if (c === quote) {
          plain = true;
          break;
        }
        if (c <= LESS && (c < SPACE || c === AMPERSAND || c === LESS)) break;
        scan += 1;
      }
      let close: number;
      if (plain) {
        close = scan;
      } else {
        close = indexFrom(source, quote === DOUBLE_QUOTE ? '"' : "'", valStart);
        if (close < 0) rejectXml(source, open, `the value of the attribute ${shownName(attributeName)} does not close`);
        if (close - valStart > MAX_XML_VALUE) {
          limitXml(source, open, `the value of the attribute ${shownName(attributeName)} holds more than ${MAX_XML_VALUE} characters`);
        }
      }
      if (useWrittenSet) {
        if (writtenSet.has(attributeName)) rejectXml(source, next, `the attribute ${shownName(attributeName)} is on the element two times`);
        writtenSet.add(attributeName);
      } else {
        for (let s = 0; s < attrCount; s++) {
          if (seenNames[s] === attributeName) rejectXml(source, next, `the attribute ${shownName(attributeName)} is on the element two times`);
        }
        seenNames[attrCount] = attributeName;
        if (attrCount === 7) {
          writtenSet.clear();
          for (let s = 0; s < 8; s++) writtenSet.add(seenNames[s]!);
          useWrittenSet = true;
        }
      }
      attrCount += 1;
      const value = plain ? source.slice(valStart, close) : decodeValue(source, valStart, close, refNext);
      k = close + 1;
      if (attributeColon < 0) {
        if (attributeName === "xmlns") {
          let declarations = scopes.get("");
          if (declarations === undefined) {
            declarations = [];
            scopes.set("", declarations);
          }
          declarations.push(value);
          defaultNamespace = value;
          if (declared === undefined) declared = [""];
          else declared.push("");
        } else {
          attributes.push({ name: attributeName, namespace: "", local: attributeName, value });
        }
        continue;
      }
      const colonRel = attributeColon - next;
      if (colonRel === 5 && attributeName.startsWith("xmlns:")) {
        const nsPrefix = attributeName.slice(6);
        if (nsPrefix === "xml" && value === XML_NAMESPACE) continue;
        if (nsPrefix === "xml" || nsPrefix === "xmlns" || value === "") {
          rejectXml(source, next, `the namespace declaration ${shownName(attributeName)} is not permitted`);
        }
        let declarations = scopes.get(nsPrefix);
        if (declarations === undefined) {
          declarations = [];
          scopes.set(nsPrefix, declarations);
        }
        declarations.push(value);
        if (declared === undefined) declared = [nsPrefix];
        else declared.push(nsPrefix);
        continue;
      }
      prefixedIdx[prefixedCount] = attributes.length;
      prefixedOff[prefixedCount] = next;
      prefixedColon[prefixedCount] = colonRel;
      prefixedCount += 1;
      attributes.push({ name: attributeName, namespace: "", local: attributeName.slice(colonRel + 1), value });
    }
    count(k - at);

    let elementNs: string;
    let elementLocal: string;
    if (elementColon < 0) {
      elementNs = defaultNamespace;
      elementLocal = name;
    } else {
      const colonRel = elementColon - (at + 1);
      const prefix = name.slice(0, colonRel);
      if (prefix === "xmlns") rejectXml(source, at, "the prefix xmlns is not permitted on an element");
      elementNs = resolvePrefix(source, scopes, prefix, at);
      elementLocal = name.slice(colonRel + 1);
    }
    if (prefixedCount > 0) {
      if (prefixedCount === 1) {
        const attr = attributes[prefixedIdx[0]!]!;
        attr.namespace = resolvePrefix(source, scopes, attr.name.slice(0, prefixedColon[0]!), prefixedOff[0]!);
      } else if (prefixedCount <= 8) {
        for (let p = 0; p < prefixedCount; p++) {
          const attr = attributes[prefixedIdx[p]!]!;
          const ns = resolvePrefix(source, scopes, attr.name.slice(0, prefixedColon[p]!), prefixedOff[p]!);
          attr.namespace = ns;
          const loc = attr.local;
          for (let q = 0; q < p; q++) {
            const prev = attributes[prefixedIdx[q]!]!;
            if (prev.local === loc && prev.namespace === ns) {
              rejectXml(source, prefixedOff[p]!, `the attribute ${shownName(attr.name)} is on the element two times, with the same namespace and local name`);
            }
          }
        }
      } else {
        expandedSet.clear();
        for (let p = 0; p < prefixedCount; p++) {
          const attr = attributes[prefixedIdx[p]!]!;
          const ns = resolvePrefix(source, scopes, attr.name.slice(0, prefixedColon[p]!), prefixedOff[p]!);
          attr.namespace = ns;
          const key = `{${ns}}${attr.local}`;
          if (expandedSet.has(key)) {
            rejectXml(source, prefixedOff[p]!, `the attribute ${shownName(attr.name)} is on the element two times, with the same namespace and local name`);
          }
          expandedSet.add(key);
        }
      }
    }

    const element: XmlElement = { name, namespace: elementNs, local: elementLocal, attributes, children: [], text: "", offset: at };
    if (stackDepth === 0) root = element;
    else stack[stackDepth - 1]!.element.children.push(element);
    if (empty) {
      if (declared !== undefined) defaultNamespace = leaveScopes(scopes, declared, defaultNamespace);
      if (take !== undefined && stackDepth > 0) {
        const parent = stack[stackDepth - 1]!.element;
        if (take(element, parent)) {
          parent.children.pop();
          elements -= 1;
        }
      }
    } else {
      let frame = stack[stackDepth];
      if (frame === undefined) {
        frame = { element, declared, firstText: "", parts: undefined, textLength: 0 };
        stack.push(frame);
      } else {
        frame.element = element;
        frame.declared = declared;
        frame.firstText = "";
        frame.parts = undefined;
        frame.textLength = 0;
      }
      stackDepth += 1;
    }
    i = k;
  }

  if (stackDepth > 0) {
    const open = stack[stackDepth - 1]!;
    rejectXml(source, open.element.offset, `the element ${shownName(open.element.name)} does not close`);
  }
  if (root === undefined) return rejectXml(source, end, "the source holds no element");
  return { root, warnings };
}
