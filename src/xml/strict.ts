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
  return element.attributes.find((a) => a.local === local && a.namespace === namespace)?.value;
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

function isSpace(code: number): boolean {
  return code === SPACE || code === TAB || code === LF || code === CR;
}

/** A letter, an underscore or a character outside ASCII. The reader does not check the Unicode class of a character outside ASCII. */
function isNameStart(code: number): boolean {
  return (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a) || code === 0x5f || code >= 0x80;
}

function isNameChar(code: number): boolean {
  return isNameStart(code) || (code >= 0x30 && code <= 0x39) || code === 0x2d || code === 0x2e;
}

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

/** The kind of text that `decode` reads. */
type TextKind = "text" | "cdata" | "value";

/** An element that is open, with the prefixes that its start tag declared and the parts of its text. */
interface OpenElement {
  element: XmlElement;
  declared: string[];
  parts: string[];
  textLength: number;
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
  const end = source.length;
  const warnings: string[] = [];
  const stack: OpenElement[] = [];
  /** The declarations of each prefix that are in scope, the nearest one last. The empty prefix is the default namespace. */
  const scopes = new Map<string, string[]>();
  let root: XmlElement | undefined;
  let elements = 0;

  const error = (code: "E_INPUT" | ErrorLimit, offset: number, message: string): RenderError => {
    const position = xmlPosition(source, offset);
    return stageError(code, `line ${position.line}: ${message}`, position);
  };
  const reject = (offset: number, message: string): never => {
    throw error("E_INPUT", offset, message);
  };
  const overLimit = (offset: number, message: string): never => {
    throw error("unregistered", offset, message);
  };

  /** Rejects each character that XML 1.0 does not permit. A surrogate needs its partner. */
  const checkCharacters = (): void => {
    count(end);
    for (let k = 0; k < end; k++) {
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
      reject(k, `the character U+${code.toString(16).toUpperCase().padStart(4, "0")} is not permitted in XML 1.0`);
    }
  };

  const skipSpace = (from: number): number => {
    let k = from;
    while (isSpace(source.charCodeAt(k))) k += 1;
    count(k - from + 1);
    return k;
  };

  /** Reads a name that starts at `from` and returns the offset after it. A name has at most one colon, between two parts. */
  const readName = (from: number): number => {
    if (!isNameStart(source.charCodeAt(from))) reject(from, "a name must come here");
    let colon = -1;
    let k = from + 1;
    for (; ; k++) {
      const code = source.charCodeAt(k);
      if (code === COLON) {
        if (colon >= 0) reject(from, "a name holds more than one colon");
        colon = k;
      } else if (!isNameChar(code)) break;
      if (k - from >= MAX_XML_NAME) overLimit(from, `a name holds more than ${MAX_XML_NAME} characters`);
    }
    count(k - from);
    if (colon >= 0 && !isNameStart(source.charCodeAt(colon + 1))) reject(from, "a colon must be between a prefix and a local name");
    return k;
  };

  /** Reads the reference whose `&` is at `at`, in a text that ends at `to`. Returns its text and the offset after it. */
  const readReference = (at: number, to: number): { text: string; next: number } => {
    const last = Math.min(to, at + MAX_REFERENCE);
    let semicolon = -1;
    for (let k = at + 1; k < last; k++) {
      if (source.charCodeAt(k) === SEMICOLON) {
        semicolon = k;
        break;
      }
    }
    count(semicolon < 0 ? last - at : semicolon + 1 - at);
    const body = semicolon < 0 ? "" : source.slice(at + 1, semicolon);
    if (body.startsWith("#")) {
      const hex = body.startsWith("#x");
      const digits = body.slice(hex ? 2 : 1);
      if (!(hex ? /^[0-9A-Fa-f]+$/ : /^[0-9]+$/).test(digits)) reject(at, "the character reference is not a number");
      const point = Number.parseInt(digits, hex ? 16 : 10);
      if (!isXmlChar(point)) reject(at, `the character reference &${body}; names a character that XML 1.0 does not permit`);
      return { text: String.fromCodePoint(point), next: semicolon + 1 };
    }
    if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(body)) reject(at, "the character & starts no reference; write &amp;");
    const text = PREDEFINED.get(body);
    if (text === undefined) return reject(at, `the entity reference &${body}; is not predefined; the reader expands no entity`);
    return { text, next: semicolon + 1 };
  };

  /**
   * Copies the source from `from` to `to` as text. Text and a value decode each reference. A value changes each tab
   * and each line end to one space. Text and a CDATA section change CRLF and CR to LF.
   */
  const decode = (from: number, to: number, kind: TextKind): string => {
    count(to - from);
    let out = "";
    let run = from;
    for (let k = from; k < to; k++) {
      const code = source.charCodeAt(k);
      if (code === AMPERSAND && kind !== "cdata") {
        const reference = readReference(k, to);
        out += source.slice(run, k) + reference.text;
        run = reference.next;
        k = reference.next - 1;
      } else if (code === CR || (kind === "value" && (code === TAB || code === LF))) {
        out += source.slice(run, k) + (kind === "value" ? " " : "\n");
        if (code === CR && source.charCodeAt(k + 1) === LF && k + 1 < to) k += 1;
        run = k + 1;
      } else if (code === LESS && kind === "value") {
        reject(k, "the character < is not permitted in an attribute value; write &lt;");
      } else if (code === GREATER && kind === "text" && k - from >= 2 && source.charCodeAt(k - 1) === BRACKET && source.charCodeAt(k - 2) === BRACKET) {
        reject(k - 2, "the text holds ]]> outside a CDATA section");
      }
    }
    return out + source.slice(run, to);
  };

  /** Adds the source from `from` to `to` to the text of the open element. The length check comes before the copy. */
  const addText = (from: number, to: number, kind: TextKind): void => {
    const open = stack[stack.length - 1]!;
    if (open.textLength + (to - from) > MAX_XML_TEXT) {
      overLimit(from, `the text of the element ${shownName(open.element.name)} holds more than ${MAX_XML_TEXT} characters`);
    }
    open.textLength += to - from;
    open.parts.push(decode(from, to, kind));
  };

  /** Reads the text from `at` to the next `<`. Outside the root element, only white space is permitted. */
  const readText = (at: number): number => {
    const less = indexFrom(source, "<", at);
    const to = less < 0 ? end : less;
    if (stack.length > 0) {
      if (options.skipBlankText === true && skipSpace(at) >= to) return to;
      addText(at, to, "text");
      return to;
    }
    const first = skipSpace(at);
    if (first < to) reject(first, "text is outside the root element");
    return to;
  };

  /** Reads a comment or a CDATA section, and rejects each other `<!` declaration. */
  const readDeclarationMark = (at: number): number => {
    if (source.startsWith("<!--", at)) {
      const close = indexFrom(source, "--", at + 4);
      if (close < 0) reject(at, "the comment does not close");
      if (source.charCodeAt(close + 2) !== GREATER) reject(close, "a comment holds -- before its end");
      return close + 3;
    }
    if (source.startsWith("<![CDATA[", at)) {
      if (stack.length === 0) reject(at, "a CDATA section is outside the root element");
      const close = indexFrom(source, "]]>", at + 9);
      if (close < 0) reject(at, "the CDATA section does not close");
      addText(at + 9, close, "cdata");
      return close + 3;
    }
    if (source.startsWith("<!DOCTYPE", at)) reject(at, "a DOCTYPE declaration is not permitted; the reader reads no DTD and expands no entity");
    if (source.startsWith("<!ENTITY", at)) reject(at, "an entity declaration is not permitted; the reader expands no entity");
    return reject(at, "a <! declaration is not permitted");
  };

  /** Reads the XML declaration at `at` and returns the offset after it. */
  const readXmlDeclaration = (at: number): number => {
    const open = (): never => reject(at, "the XML declaration does not close");
    let k = at + 5;
    let next = 0;
    for (let index = 0; ; index++) {
      k = skipSpace(k);
      if (source.startsWith("?>", k)) {
        if (index === 0) reject(at, "the XML declaration must have the version 1.0");
        return k + 2;
      }
      const nameStart = k;
      while (source.charCodeAt(k) >= 0x61 && source.charCodeAt(k) <= 0x7a) k += 1;
      count(k - nameStart);
      const name = source.slice(nameStart, k);
      k = skipSpace(k);
      if (name === "" || source.charCodeAt(k) !== EQUALS) open();
      k = skipSpace(k + 1);
      const quote = source.charCodeAt(k);
      if (quote !== DOUBLE_QUOTE && quote !== SINGLE_QUOTE) open();
      const close = indexFrom(source, quote === DOUBLE_QUOTE ? '"' : "'", k + 1);
      if (close < 0 || close - k > MAX_XML_VALUE) open();
      const value = source.slice(k + 1, close);
      k = close + 1;
      if (index === 0) {
        if (name !== "version" || value !== "1.0") reject(at, "the XML declaration must have the version 1.0");
        continue;
      }
      const place = DECLARATION_ORDER.indexOf(name, next);
      if (place < 0) reject(nameStart, `the XML declaration holds ${shownName(name)} in a place that XML does not permit`);
      next = place + 1;
      if (name === "standalone") {
        if (value !== "yes" && value !== "no") reject(nameStart, "the standalone value of the XML declaration must be yes or no");
      } else if (!/^[A-Za-z][A-Za-z0-9._-]*$/.test(value)) {
        reject(nameStart, "the encoding of the XML declaration is not an encoding name");
      } else if (value.toUpperCase() !== "UTF-8") {
        const line = xmlPosition(source, nameStart).line;
        warnings.push(`line ${line}: the XML declaration names the encoding ${shownName(value)}; the reader does not decode the source and reads it as text`);
      }
    }
  };

  /** The namespace URI of a prefix in scope. `at` is the offset of the construct that uses the prefix. */
  const resolve = (prefix: string, at: number): string => {
    if (prefix === "xml") return XML_NAMESPACE;
    const declarations = scopes.get(prefix);
    if (declarations !== undefined && declarations.length > 0) return declarations[declarations.length - 1]!;
    if (prefix !== "") reject(at, `the prefix ${shownName(prefix)} has no declaration`);
    return "";
  };

  /** Removes the declarations of an element that closes. */
  const leave = (declared: string[]): void => {
    for (const prefix of declared) scopes.get(prefix)!.pop();
  };

  /** Gives an element that closed to the caller. The parent is then the open element. An element that the caller takes leaves the tree. */
  const closed = (element: XmlElement): void => {
    const parent = stack[stack.length - 1]?.element;
    if (parent === undefined || options.take === undefined || !options.take(element, parent)) return;
    parent.children.pop();
    elements -= 1;
  };

  /** Reads the start tag or the empty-element tag at `at`, with its attributes and its namespace declarations. */
  const readStartTag = (at: number): number => {
    if (stack.length === 0 && root !== undefined) reject(at, "a second root element is not permitted");
    const nameEnd = readName(at + 1);
    if (stack.length >= MAX_NESTING) {
      const position = xmlPosition(source, at);
      throw nestingError("XML source", position.line, position.column);
    }
    if (elements >= maxElements) overLimit(at, `the XML source holds more than ${maxElements} elements`);
    elements += 1;
    const name = source.slice(at + 1, nameEnd);
    const unclosed = (): never => reject(at, `the tag ${shownName(name)} does not close`);

    const written = new Set<string>();
    const declared: string[] = [];
    const pending: { name: string; value: string; offset: number }[] = [];
    let k = nameEnd;
    let empty = false;
    for (;;) {
      const next = skipSpace(k);
      const code = source.charCodeAt(next);
      if (code === GREATER) {
        k = next + 1;
        break;
      }
      if (code === SLASH) {
        if (source.charCodeAt(next + 1) !== GREATER) unclosed();
        empty = true;
        k = next + 2;
        break;
      }
      if (next >= end) unclosed();
      if (next === k) reject(next, "white space must come before an attribute");
      if (written.size >= MAX_XML_ATTRIBUTES) overLimit(next, `the element ${shownName(name)} holds more than ${MAX_XML_ATTRIBUTES} attributes`);
      const attributeEnd = readName(next);
      const attributeName = source.slice(next, attributeEnd);
      const shown = shownName(attributeName);
      const equals = skipSpace(attributeEnd);
      if (source.charCodeAt(equals) !== EQUALS) reject(next, `the attribute ${shown} has no value`);
      const open = skipSpace(equals + 1);
      const quote = source.charCodeAt(open);
      if (quote !== DOUBLE_QUOTE && quote !== SINGLE_QUOTE) reject(open, `the value of the attribute ${shown} has no quotes`);
      const close = indexFrom(source, quote === DOUBLE_QUOTE ? '"' : "'", open + 1);
      if (close < 0) reject(open, `the value of the attribute ${shown} does not close`);
      if (close - open - 1 > MAX_XML_VALUE) overLimit(open, `the value of the attribute ${shown} holds more than ${MAX_XML_VALUE} characters`);
      if (written.has(attributeName)) reject(next, `the attribute ${shown} is on the element two times`);
      written.add(attributeName);
      const value = decode(open + 1, close, "value");
      k = close + 1;
      if (attributeName !== "xmlns" && !attributeName.startsWith("xmlns:")) {
        pending.push({ name: attributeName, value, offset: next });
        continue;
      }
      const prefix = attributeName.slice(6);
      if (prefix === "xml" && value === XML_NAMESPACE) continue;
      if (prefix === "xml" || prefix === "xmlns" || (prefix !== "" && value === "")) reject(next, `the namespace declaration ${shown} is not permitted`);
      let declarations = scopes.get(prefix);
      if (declarations === undefined) {
        declarations = [];
        scopes.set(prefix, declarations);
      }
      declarations.push(value);
      declared.push(prefix);
    }

    const colon = name.indexOf(":");
    const prefix = colon < 0 ? "" : name.slice(0, colon);
    if (prefix === "xmlns") reject(at, "the prefix xmlns is not permitted on an element");
    const element: XmlElement = { name, namespace: resolve(prefix, at), local: name.slice(colon + 1), attributes: [], children: [], text: "", offset: at };
    const expanded = new Set<string>();
    for (const attribute of pending) {
      const split = attribute.name.indexOf(":");
      const namespace = split < 0 ? "" : resolve(attribute.name.slice(0, split), attribute.offset);
      const local = attribute.name.slice(split + 1);
      const key = `{${namespace}}${local}`;
      if (expanded.has(key)) {
        reject(attribute.offset, `the attribute ${shownName(attribute.name)} is on the element two times, with the same namespace and local name`);
      }
      expanded.add(key);
      element.attributes.push({ name: attribute.name, namespace, local, value: attribute.value });
    }

    if (stack.length === 0) root = element;
    else stack[stack.length - 1]!.element.children.push(element);
    if (empty) leave(declared);
    else stack.push({ element, declared, parts: [], textLength: 0 });
    if (empty) closed(element);
    return k;
  };

  /** Reads the end tag at `at` and closes the open element of the same name. */
  const readEndTag = (at: number): number => {
    const nameEnd = readName(at + 2);
    const name = source.slice(at + 2, nameEnd);
    const close = skipSpace(nameEnd);
    if (source.charCodeAt(close) !== GREATER) reject(at, `the end tag ${shownName(name)} does not close`);
    const open = stack[stack.length - 1];
    if (open === undefined) return reject(at, `the end tag ${shownName(name)} has no start tag`);
    if (open.element.name !== name) {
      const line = xmlPosition(source, open.element.offset).line;
      reject(at, `the end tag ${shownName(name)} does not agree with the start tag ${shownName(open.element.name)} of line ${line}`);
    }
    stack.pop();
    open.element.text = open.parts.join("");
    closed(open.element);
    leave(open.declared);
    return close + 1;
  };

  checkCharacters();
  let i = source.charCodeAt(0) === 0xfeff ? 1 : 0;
  const isDeclaration = (at: number): boolean => source.startsWith("<?xml", at) && isSpace(source.charCodeAt(at + 5));
  if (isDeclaration(i)) i = readXmlDeclaration(i);
  while (i < end) {
    if (source.charCodeAt(i) !== LESS) {
      i = readText(i);
      continue;
    }
    const mark = source.charCodeAt(i + 1);
    if (mark === SLASH) i = readEndTag(i);
    else if (mark === BANG) i = readDeclarationMark(i);
    else if (mark !== QUESTION) i = readStartTag(i);
    else if (isDeclaration(i)) reject(i, "the XML declaration must be at the start of the source");
    else reject(i, "a processing instruction is not permitted");
  }
  const open = stack[stack.length - 1];
  if (open !== undefined) reject(open.element.offset, `the element ${shownName(open.element.name)} does not close`);
  if (root === undefined) return reject(end, "the source holds no element");
  return { root, warnings };
}
