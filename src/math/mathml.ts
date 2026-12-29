/**
 * The checker of the MathML input. The strict XML reader reads the source first, so a DOCTYPE, each entity declaration
 * and each entity reference that is not predefined reject. The checker then walks the tree with an explicit stack. It
 * permits the elements of `MATHML_ELEMENTS` and the attributes of `MATHML_ATTRIBUTES` only, with a value rule for each
 * attribute, and it applies the structure rules and the limits. It writes the checked tree as new MathML text, and
 * MathJax reads that text, never the source. This module imports no MathJax module.
 */
import { readXml, xmlPosition, type XmlElement } from "../xml/strict.ts";
import { isRenderError, RenderError, stageError, type ErrorLimit } from "../errors.ts";

/** The namespace of each MathML element. */
export const MATHML_NAMESPACE = "http://www.w3.org/1998/Math/MathML";

/** The token elements. A token holds text and no child element. */
const TOKENS: ReadonlySet<string> = new Set(["mi", "mn", "mo", "mtext", "ms"]);

/** The elements that hold no text and no child. */
const EMPTY: ReadonlySet<string> = new Set(["mspace", "none", "mprescripts"]);

/** The presentation elements that the stage reads. Each other element rejects. */
export const MATHML_ELEMENTS: ReadonlySet<string> = new Set([
  "math", "semantics", "mrow", "mstyle", "mpadded", "mphantom", "mfenced", "menclose", "msqrt", "mroot", "mfrac",
  ...TOKENS,
  ...EMPTY,
  "msub", "msup", "msubsup", "munder", "mover", "munderover", "mmultiscripts",
  "mtable", "mtr", "mtd",
]);

/** The elements with a fixed number of children. */
const CHILD_COUNT: ReadonlyMap<string, number> = new Map([
  ["mfrac", 2], ["mroot", 2], ["msub", 2], ["msup", 2], ["munder", 2], ["mover", 2], ["msubsup", 3], ["munderover", 3],
]);

/** The only parent that an element can have. */
const PARENT: ReadonlyMap<string, string> = new Map([
  ["mtr", "mtable"], ["mtd", "mtr"], ["none", "mmultiscripts"], ["mprescripts", "mmultiscripts"],
]);

/** The only child that an element can have. */
const CHILD: ReadonlyMap<string, string> = new Map([["mtable", "mtr"], ["mtr", "mtd"]]);

/** The kind of an attribute. The kind sets the rule of its value. */
export type MathmlAttributeKind = "boolean" | "integer" | "length" | "size" | "words" | "list" | "colour" | "text";

const kinds = (kind: MathmlAttributeKind, names: string[]): [string, MathmlAttributeKind][] => names.map((name) => [name, kind]);

/** The attributes that the stage reads, each with its kind. Each other attribute rejects. The object has no prototype. */
export const MATHML_ATTRIBUTES: Readonly<Record<string, MathmlAttributeKind>> = Object.freeze(
  Object.assign(
    Object.create(null) as Record<string, MathmlAttributeKind>,
    Object.fromEntries([
      ...kinds("boolean", ["displaystyle", "stretchy", "symmetric", "fence", "separator", "accent", "accentunder", "movablelimits", "largeop", "bevelled", "equalrows", "equalcolumns"]),
      ...kinds("integer", ["scriptlevel", "rowspan", "columnspan"]),
      ...kinds("length", ["width", "height", "depth", "lspace", "rspace", "voffset", "minsize", "maxsize", "linethickness", "rowspacing", "columnspacing", "columnwidth", "framespacing", "indentshift"]),
      ...kinds("size", ["mathsize"]),
      ...kinds("words", ["columnalign", "rowalign", "columnlines", "rowlines", "frame", "notation", "linebreak", "side", "align", "numalign", "denomalign", "indentalign"]),
      ...kinds("list", ["display", "dir", "form", "mathvariant"]),
      ...kinds("colour", ["mathcolor", "mathbackground"]),
      ...kinds("text", ["open", "close", "separators", "lquote", "rquote"]),
    ]),
  ),
);

/** The values of each attribute of the kind `list`. The math font holds the 14 variants and no other variant. */
const LISTS: Readonly<Record<string, readonly string[]>> = {
  display: ["block", "inline"],
  dir: ["ltr", "rtl"],
  form: ["prefix", "infix", "postfix"],
  mathvariant: [
    "normal", "bold", "italic", "bold-italic", "double-struck", "bold-fraktur", "script", "bold-script", "fraktur",
    "sans-serif", "bold-sans-serif", "sans-serif-italic", "sans-serif-bold-italic", "monospace",
  ],
};

/** A number with not more than 6 digits before and after its point. */
const NUMBER = String.raw`(?:\d{1,6}(?:\.\d{1,6})?|\.\d{1,6})`;
/** The units of a length. The last three are the units of `mpadded`. */
const UNIT = "(?:em|ex|px|pt|pc|in|cm|mm|%|width|height|depth)";
/** One item of a length value: a number with an optional sign and unit, or a space name. */
const LENGTH_ITEM = new RegExp(`^(?:[+-]?${NUMBER}${UNIT}?|thin|medium|thick|infinity|auto|fit|(?:negative)?(?:veryverythin|verythin|thin|medium|thick|verythick|veryverythick)mathspace)$`);
/** The value of `mathsize` when it is a number: no sign. The value must also be above 0. */
const SIZE = new RegExp(`^${NUMBER}${UNIT}?$`);
/** One item of a words value: a word of small letters and hyphens, or a whole number with an optional sign. */
const WORD_ITEM = /^(?:[a-z]{1,32}(?:-[a-z]{1,32}){0,3}|[+-]?\d{1,3})$/;
const COLOUR = /^(?:#(?:[0-9A-Fa-f]{3,4}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})|[A-Za-z]{1,32})$/;
const SIGNED_INTEGER = /^[+-]?\d{1,3}$/;
const INTEGER = /^\d{1,3}$/;
/** The largest number of items in a length value or a words value. */
const MAX_ITEMS = 64;
/** The longest value of an attribute of the kind `text`, in characters. */
const MAX_TEXT_VALUE = 16;
/** The longest part of a rejected value that a message shows. */
const MAX_SHOWN_VALUE = 40;
/** Whether text holds only the white space of XML (space, tab, CR, LF). */
function isBlankXml(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c !== 32 && c !== 9 && c !== 10 && c !== 13) return false;
  }
  return true;
}

/** Tests every whitespace-separated item in `value` against `pattern` without allocating arrays on single-item values. */
function everyItemMatches(value: string, pattern: RegExp): boolean {
  const len = value.length;
  if (len === 0 || len > MAX_ITEMS * 64) return false;
  let count = 0;
  let i = 0;
  while (i < len) {
    while (i < len) {
      const c = value.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13) i++;
      else break;
    }
    if (i >= len) break;
    const start = i;
    while (i < len) {
      const c = value.charCodeAt(i);
      if (c !== 32 && c !== 9 && c !== 10 && c !== 13) i++;
      else break;
    }
    count++;
    if (count > MAX_ITEMS) return false;
    const token = start === 0 && i === len ? value : value.slice(start, i);
    if (!pattern.test(token)) return false;
  }
  return count > 0;
}

/** Whether the attribute table holds the name and the rule of its kind accepts the value. */
export function mathmlValueAllowed(name: string, value: string): boolean {
  const kind = MATHML_ATTRIBUTES[name];
  switch (kind) {
    case "boolean":
      return value === "true" || value === "false";
    case "integer":
      return (name === "scriptlevel" ? SIGNED_INTEGER : INTEGER).test(value);
    case "length":
      return everyItemMatches(value, LENGTH_ITEM);
    case "size":
      return value === "small" || value === "normal" || value === "big" || (SIZE.test(value) && Number.parseFloat(value) > 0);
    case "words":
      return everyItemMatches(value, WORD_ITEM);
    case "list":
      return LISTS[name]!.includes(value);
    case "colour":
      return COLOUR.test(value);
    case "text":
      return [...value].length <= MAX_TEXT_VALUE;
    default:
      return false;
  }
}

/** Escapes text for a text node or a quoted attribute value of the new MathML text. The apostrophe stays, because MathJax holds no name for it. */
function escapeMathml(text: string): string {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 38 || c === 60 || c === 62 || c === 34) {
      return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
  }
  return text;
}

/** The result of the checker. */
export interface CheckedMathml {
  /** The checked tree as new MathML text. The root has the MathML namespace and `display="block"`. */
  text: string;
  /** The number of elements of the source. */
  elements: number;
  /** The number of characters in the text of all token elements. */
  textChars: number;
  /** The warnings of the XML reader. */
  warnings: string[];
}

/** One open element of the walk: the element, its parent name and the index of the next child. */
interface Frame {
  element: XmlElement;
  next: number;
  /** The text that closes the element in the output. */
  close: string;
}

/**
 * Reads a MathML source and returns the checked tree as new MathML text. The strict XML reader runs first. A construct
 * outside the lists and the structure rules rejects with E_INPUT, and a source over a limit rejects with E_LIMIT. Each
 * error has the line and the column of its element. `maxMathChars` bounds the number of elements, and it bounds the
 * number of characters in the text of all token elements.
 */
export function readMathml(source: string, maxMathChars: number): CheckedMathml {
  let document;
  try {
    document = readXml(source);
  } catch (err) {
    if (isRenderError(err) && err.code === "E_INPUT" && err.message.includes("is not predefined")) {
      const position = err.line === undefined ? {} : err.column === undefined ? { line: err.line } : { line: err.line, column: err.column };
      throw new RenderError("E_INPUT", `${err.message}; write the character or a numeric reference such as &#x2062;`, position);
    }
    throw err;
  }
  const reject = (element: XmlElement, message: string, code: "E_INPUT" | ErrorLimit = "E_INPUT"): RenderError => {
    const position = xmlPosition(source, element.offset);
    return stageError(code, `line ${position.line}: ${message}`, position);
  };

  let elements = 0;
  let textChars = 0;
  const out: string[] = [];

  /** Checks one element against its parent and writes its start tag and its text. Returns the text that closes it. */
  const open = (element: XmlElement, parent: XmlElement | undefined): string => {
    const name = element.local;
    if (element.namespace !== MATHML_NAMESPACE) {
      const advice = parent === undefined && name === "math" ? `; write xmlns="${MATHML_NAMESPACE}" on the root` : "";
      throw reject(element, `the element ${element.name} is not in the MathML namespace${advice}`);
    }
    if (parent === undefined && name !== "math") throw reject(element, `the root element of a MathML source must be math; got ${element.name}`);
    if (parent !== undefined && name === "math") throw reject(element, "the element math is the root only");
    if (parent !== undefined && TOKENS.has(parent.local)) throw reject(element, `the element ${parent.local} holds text only; got the element ${element.name}`);
    if (parent !== undefined && EMPTY.has(parent.local)) throw reject(parent, `the element ${parent.local} must be empty`);
    if (!MATHML_ELEMENTS.has(name)) throw reject(element, `the element ${element.name} is not permitted; the stage reads presentation MathML only`);
    const needParent = PARENT.get(name);
    if (needParent !== undefined && parent?.local !== needParent) throw reject(element, `the element ${name} must be a child of ${needParent}`);
    const needChild = parent === undefined ? undefined : CHILD.get(parent.local);
    if (needChild !== undefined && name !== needChild) throw reject(element, `an ${parent!.local} element holds ${needChild} elements only; got ${element.name}`);

    elements += 1;
    if (elements > maxMathChars) throw reject(element, `the MathML source holds more than ${maxMathChars} elements (maxMathChars)`, "maxMathChars");

    const count = element.children.length;
    if (name === "semantics" && count !== 1) {
      if (count === 0) throw reject(element, "a semantics element has one child; got 0");
      const second = element.children[1]!;
      throw reject(second, `a semantics element has one child; remove the element ${second.name}`);
    }
    const needCount = CHILD_COUNT.get(name);
    if (needCount !== undefined && count !== needCount) throw reject(element, `the element ${name} must have ${needCount} children; got ${count}`);
    if (name === "mmultiscripts") {
      const first = element.children[0]?.local;
      if (first === undefined || first === "mprescripts" || first === "none") throw reject(element, "the element mmultiscripts must have a base as its first child");
      if (element.children.filter((child) => child.local === "mprescripts").length > 1) throw reject(element, "the element mmultiscripts takes one mprescripts element");
    }

    let text = "";
    if (TOKENS.has(name)) {
      textChars += element.text.length;
      if (textChars > maxMathChars) throw reject(element, `the token elements of the MathML source hold more than ${maxMathChars} characters (maxMathChars)`, "maxMathChars");
      text = escapeMathml(element.text);
    } else if (element.text.length > 0 && !isBlankXml(element.text)) {
      if (EMPTY.has(name)) throw reject(element, `the element ${name} must be empty`);
      throw reject(element, `the element ${name} holds text outside a token element; put the text in mi, mn, mo, mtext or ms`);
    }

    let attributes = "";
    let displayStyle: string | undefined;
    let display: string | undefined;
    for (const attribute of element.attributes) {
      const known = attribute.namespace === "" && MATHML_ATTRIBUTES[attribute.local] !== undefined && (attribute.local !== "display" || name === "math");
      if (!known) throw reject(element, `the attribute ${attribute.name} of ${element.name} is not permitted`);
      if (!mathmlValueAllowed(attribute.local, attribute.value)) {
        const shown = attribute.value.length > MAX_SHOWN_VALUE ? `${attribute.value.slice(0, MAX_SHOWN_VALUE)}...` : attribute.value;
        throw reject(element, `the value "${shown}" of the attribute ${attribute.name} of ${element.name} is not permitted`);
      }
      if (name === "math" && attribute.local === "display") display = attribute.value;
      else if (name === "math" && attribute.local === "displaystyle") displayStyle = attribute.value;
      else attributes += ` ${attribute.local}="${escapeMathml(attribute.value)}"`;
    }
    if (name === "math") {
      // The root always has display block, so MathJax draws one SVG. The mstyle element holds the display style of the source.
      out.push(`<math xmlns="${MATHML_NAMESPACE}" display="block"${attributes}><mstyle displaystyle="${displayStyle ?? String(display === "block")}">`);
      return "</mstyle></math>";
    }
    out.push(`<${name}${attributes}>${text}`);
    return `</${name}>`;
  };

  const stack: Frame[] = [{ element: document.root, next: 0, close: open(document.root, undefined) }];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1]!;
    const child = frame.element.children[frame.next];
    if (child === undefined) {
      out.push(frame.close);
      stack.pop();
      continue;
    }
    frame.next += 1;
    stack.push({ element: child, next: 0, close: open(child, frame.element) });
  }
  return { text: out.join(""), elements, textChars, warnings: document.warnings };
}
