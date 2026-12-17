/**
 * The SVG output safety of the engine: one text escape and one output sanitiser.
 *
 * Every stage that writes SVG from a source uses `escapeXml` for each text node and each attribute value that it
 * writes. Every stage then gives its SVG to `sanitizeSvg` before the SVG leaves the stage. The sanitiser reads the SVG
 * as strict XML 1.0 and keeps only the elements, the attributes, the URLs and the CSS of the allow-lists below.
 * A page can hold the SVG inline, so the output gives the same elements to an XML reader and to an HTML parser, in each
 * host element of the page. A clean SVG with no CDATA section comes out with the same bytes.
 */
import { RenderError } from "../errors.ts";

/** The warning of a source that holds a character that XML 1.0 forbids. Each such character becomes U+FFFD. */
export const FORBIDDEN_CHAR_WARNING = "each character outside the XML 1.0 range is shown as U+FFFD";

/**
 * Replaces each code point that XML 1.0 forbids with U+FFFD.
 * Valid text, including surrogate pairs, stays unchanged. A lone surrogate is replaced.
 */
export function xmlSafe(text: string): string {
  return text.replace(/[^\u{9}\u{A}\u{D}\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu, "\u{FFFD}");
}

/** True when a string, or a string anywhere in an array or object, holds a code point that XML 1.0 forbids. */
export function holdsForbiddenChar(value: unknown): boolean {
  if (typeof value === "string") return xmlSafe(value) !== value;
  if (Array.isArray(value)) return value.some(holdsForbiddenChar);
  if (value !== null && typeof value === "object") {
    return Object.entries(value).some(([key, item]) => holdsForbiddenChar(key) || holdsForbiddenChar(item));
  }
  return false;
}

/** Makes text safe for an XML text node or a quoted attribute value: XML-safe, with the five markup characters escaped. */
export function escapeXml(text: string): string {
  return xmlSafe(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const SVG_NS = "http://www.w3.org/2000/svg";
const XHTML_NS = "http://www.w3.org/1999/xhtml";
const XLINK_NS = "http://www.w3.org/1999/xlink";

/** The SVG elements that an output may hold. Each other element is removed with its content. */
const SVG_ELEMENTS: ReadonlySet<string> = new Set([
  "svg", "g", "defs", "title", "desc", "a", "path", "polygon", "polyline", "line", "rect", "circle", "ellipse",
  "text", "tspan", "textPath", "marker", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern",
  "symbol", "use", "image", "style", "foreignObject", "switch", "filter", "feDropShadow", "feGaussianBlur", "feOffset",
  "feFlood", "feComposite", "feMerge", "feMergeNode", "feBlend", "feColorMatrix", "feMorphology",
  // The animation elements of the pgf driver (TikZ animations library). `attributeName` must be in ANIMATED_ATTRIBUTES.
  "animate", "animateTransform", "animateMotion",
]);

/**
 * The attributes that an animation element may change: the geometry and the presentation attributes of a drawing.
 * Each name is also on SVG_ATTRIBUTES, so an animation never writes a value that the static markup could not hold.
 * No attribute that holds a reference (`href`, `xlink:href`), a style (`style`, `class`), an identity (`id`) or an event
 * is here, and no attribute of the animation elements. The value of an animation (`from`, `to`, `by`, `values`) goes
 * through the same URL rule as the static value of the attribute.
 */
export const ANIMATED_ATTRIBUTES: ReadonlySet<string> = new Set([
  // Geometry.
  "d", "points", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "width", "height", "viewBox",
  "preserveAspectRatio", "transform", "gradientTransform", "patternTransform", "transform-origin", "dx", "dy", "rotate",
  "textLength", "startOffset", "refX", "refY", "markerWidth", "markerHeight", "orient", "offset", "stdDeviation", "k1",
  "k2", "k3", "k4", "radius",
  // Presentation.
  "opacity", "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray",
  "stroke-dashoffset", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "visibility", "display", "color",
  "overflow", "pointer-events", "vector-effect", "shape-rendering", "text-rendering", "image-rendering",
  "color-interpolation-filters", "clip-path", "clip-rule", "mask", "filter", "marker-start", "marker-mid", "marker-end",
  "stop-color", "stop-opacity", "flood-color", "flood-opacity", "font-family", "font-size", "font-weight", "font-style",
  "font-variant", "font-stretch", "text-anchor", "text-decoration", "dominant-baseline", "alignment-baseline",
  "baseline-shift", "letter-spacing", "word-spacing",
]);

/** The XHTML elements that the content of a foreignObject may hold. Each other element is removed with its content. */
const XHTML_ELEMENTS: ReadonlySet<string> = new Set([
  "div", "span", "p", "br", "b", "i", "em", "strong", "u", "s", "sub", "sup", "small", "code", "pre", "ul", "ol",
  "li", "table", "thead", "tbody", "tr", "td", "th", "hr", "a",
]);

/** The attributes of the SVG elements. Each `data-` and `aria-` attribute is also allowed. The tests read this table. */
export const SVG_ATTRIBUTES: ReadonlySet<string> = new Set([
  "id", "class", "style", "transform", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy",
  "width", "height", "d", "points", "viewBox", "preserveAspectRatio", "version", "fill", "fill-opacity", "fill-rule",
  "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap",
  "stroke-linejoin", "stroke-miterlimit", "opacity", "font-family", "font-size", "font-weight", "font-style",
  "font-variant", "font-stretch", "text-anchor", "text-decoration", "dominant-baseline", "alignment-baseline",
  "baseline-shift", "letter-spacing", "word-spacing", "xml:space", "xml:lang", "lang", "dx", "dy", "rotate",
  "textLength", "lengthAdjust", "startOffset", "clip-path", "clip-rule", "clipPathUnits", "mask", "maskUnits",
  "maskContentUnits", "marker-start", "marker-mid", "marker-end", "markerWidth", "markerHeight", "markerUnits",
  "refX", "refY", "orient", "gradientUnits", "gradientTransform", "spreadMethod", "offset", "stop-color",
  "stop-opacity", "patternUnits", "patternContentUnits", "patternTransform", "filter", "filterUnits",
  "primitiveUnits", "in", "in2", "result", "stdDeviation", "flood-color", "flood-opacity", "mode", "operator", "k1",
  "k2", "k3", "k4", "values", "type", "radius", "visibility", "display", "color", "overflow", "pointer-events",
  "vector-effect", "transform-origin", "shape-rendering", "text-rendering", "image-rendering", "color-interpolation-filters", "href",
  "xlink:href", "xlink:title", "target", "role", "xmlns", "xmlns:xlink", "tabindex", "focusable",
  // The attributes of the animation elements.
  "attributeName", "attributeType", "begin", "dur", "end", "min", "max", "restart", "repeatCount", "repeatDur",
  "calcMode", "keyTimes", "keySplines", "keyPoints", "from", "to", "by", "additive", "accumulate", "path",
]);

/** The attributes of the XHTML elements in a foreignObject. Each `data-` and `aria-` attribute is also allowed. */
const XHTML_ATTRIBUTES: ReadonlySet<string> = new Set([
  "id", "class", "style", "title", "href", "dir", "lang", "xmlns", "colspan", "rowspan", "align", "role", "target",
]);

/** The URL schemes that a hyperlink (`a`) may name. A fragment and a relative path have no scheme. */
const LINK_SCHEMES: ReadonlySet<string> = new Set(["http", "https", "mailto"]);

/** The image data URLs that an `image` element may hold. The SVG type is not one of them. */
const IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|gif|webp)[;,]/;

/** The XHTML elements that an HTML parser closes with no end tag. Each other empty XHTML element gets an end tag. */
const HTML_VOID: ReadonlySet<string> = new Set(["br", "hr"]);

/** The XHTML elements that a p element may hold at any depth. An HTML parser closes the p at each other element. */
const PHRASING: ReadonlySet<string> = new Set([
  "span", "br", "b", "i", "em", "strong", "u", "s", "sub", "sup", "small", "code", "a",
]);

/**
 * The children that each table element may hold. An HTML parser adds an element, closes the table or moves the element
 * out of the table for each other child.
 */
const TABLE_CHILDREN: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["table", new Set(["thead", "tbody"])],
  ["thead", new Set(["tr"])],
  ["tbody", new Set(["tr"])],
  ["tr", new Set(["td", "th"])],
]);

/** The parents that each table part needs. An HTML parser reads a table part in another place by other rules. */
const TABLE_PARENTS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["thead", new Set(["table"])],
  ["tbody", new Set(["table"])],
  ["tr", new Set(["thead", "tbody"])],
  ["td", new Set(["tr"])],
  ["th", new Set(["tr"])],
]);

/** The longest element or attribute name that a warning or an error message holds. A longer name is cut. */
const MAX_NAME_SHOWN = 64;

/** The most distinct warnings of one pass. One last warning then replaces the rest. */
const MAX_WARNINGS = 100;

/** The last warning of a pass that has more than MAX_WARNINGS distinct warnings. */
const MORE_WARNINGS = "further warnings of the sanitiser were not listed";

/**
 * The SVG elements that hold text only. An HTML parser reads the content of `title` and `desc` as HTML, and an HTML
 * `style` element ends at the first `</style` of its text. So each element in them is removed with its content.
 */
const TEXT_ONLY: ReadonlySet<string> = new Set(["title", "desc", "style"]);

/** The XML declaration of the XML 1.0 grammar: version, then an optional encoding, then an optional standalone. */
const XML_DECLARATION =
  /^<\?xml[ \t\r\n]+version[ \t\r\n]*=[ \t\r\n]*(?:"1\.[0-9]+"|'1\.[0-9]+')(?:[ \t\r\n]+encoding[ \t\r\n]*=[ \t\r\n]*(?:"[A-Za-z][A-Za-z0-9._-]*"|'[A-Za-z][A-Za-z0-9._-]*'))?(?:[ \t\r\n]+standalone[ \t\r\n]*=[ \t\r\n]*(?:"(?:yes|no)"|'(?:yes|no)'))?[ \t\r\n]*\?>/;

/** The warning of a comment that an HTML parser can read as markup. */
const MARKUP_COMMENT_WARNING = "a comment that an HTML parser can read as markup was removed";

/** The SVG and the warnings of one sanitiser pass. */
export interface SanitizeResult {
  svg: string;
  warnings: string[];
}

/** A part of the input that the output does not hold. The output holds `text` in its place, or nothing. */
interface Edit {
  start: number;
  end: number;
  text?: string;
}

interface Attr {
  name: string;
  value: string;
  start: number;
  end: number;
}

interface Open {
  name: string;
  html: boolean;
  /** The element is removed: its start tag, its content and its end tag. */
  removed: boolean;
  /** The element is an XHTML p, or is in one. It may hold only the phrasing elements. */
  phrasing: boolean;
  /** The element is an XHTML a, or is in one. */
  link: boolean;
  start: number;
  /** The text of a style element, for the CSS check at its end tag. */
  css?: string;
  /** The text of a style element as the output writes it, with no reference decoded. An HTML parser can read this text. */
  raw?: string;
}

const NAME = /[A-Za-z_][A-Za-z0-9._:-]*/y;
const REFERENCE = /&(?:(amp|lt|gt|quot|apos)|#([0-9]+)|#x([0-9A-Fa-f]+));/y;
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** A name as a warning or an error message shows it: at most MAX_NAME_SHOWN characters. A longer name ends with "…". */
function shown(name: string): string {
  return name.length > MAX_NAME_SHOWN ? `${name.slice(0, MAX_NAME_SHOWN - 1)}\u2026` : name;
}

function fail(message: string, at: number): never {
  throw new RenderError("E_INPUT", `the SVG output is not well-formed XML at offset ${at}: ${message}; the source holds text that the stage cannot write safely`);
}

function isXmlChar(cp: number): boolean {
  return cp === 0x9 || cp === 0xa || cp === 0xd || (cp >= 0x20 && cp <= 0xd7ff) || (cp >= 0xe000 && cp <= 0xfffd) || (cp >= 0x10000 && cp <= 0x10ffff);
}

/** Decodes the references of an XML text or attribute value. A reference that XML does not define is an error. */
function decode(text: string, offset: number): string {
  let out = "";
  let i = 0;
  for (let amp = text.indexOf("&"); amp !== -1; amp = text.indexOf("&", i)) {
    out += text.slice(i, amp);
    REFERENCE.lastIndex = amp;
    const m = REFERENCE.exec(text);
    if (m === null) fail(`an & that starts no XML reference (${JSON.stringify(text.slice(amp, amp + 12))})`, offset + amp);
    if (m[1] !== undefined) {
      out += NAMED[m[1]];
    } else {
      const cp = m[2] !== undefined ? Number.parseInt(m[2], 10) : Number.parseInt(m[3]!, 16);
      if (!isXmlChar(cp)) fail("a character reference to a character that XML forbids", offset + amp);
      out += String.fromCodePoint(cp);
    }
    i = amp + m[0].length;
  }
  return out + text.slice(i);
}

/** The text of a URL as a browser reads its scheme: no ASCII whitespace or control character, lower case. */
function normalUrl(value: string): string {
  return value.replace(/[\u0000-\u0020\u007f]/g, "").toLowerCase();
}

/** True when a hyperlink URL is a fragment, a relative path, or names an allowed scheme. */
export function linkUrlAllowed(value: string): boolean {
  const url = normalUrl(value);
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(url);
  return scheme === null ? !url.startsWith("//") && !url.startsWith("\\") : LINK_SCHEMES.has(scheme[1]!);
}

/**
 * True when an image URL is a fragment, a relative path, an `http` or `https` URL, or a PNG, JPEG, GIF or WebP data
 * URL. The check uses the link rule, with no `mailto` URL.
 */
export function imageUrlAllowed(value: string): boolean {
  const url = normalUrl(value);
  return IMAGE_DATA_URL.test(url) || (linkUrlAllowed(value) && !url.startsWith("mailto:"));
}

/** True when a resource URL is a fragment of this document, or an image data URL on an image element. */
function resourceAllowed(element: string, value: string): boolean {
  const url = normalUrl(value);
  return url.startsWith("#") || (element === "image" && IMAGE_DATA_URL.test(url));
}

/** A line end that ends a CSS string. */
const CSS_LINE_END = /[\n\r\f]/;

/** A code point that continues a CSS name, or `@` or `#`, which start a name token. Before `url(`, it makes a function name. */
const CSS_NAME_BEFORE = /[A-Za-z0-9_\-@#\u0080-\uFFFF]/;

/** The start of an unquoted url() token: `url(`, then optional whitespace, then a code point that is not a quote. */
const URL_TOKEN = /url\([ \t\n\r\f]*(?=[^ \t\n\r\f'"])/iy;

/**
 * The CSS text without its comments, as the CSS tokenizer of a browser reads it, or undefined when a string holds a line
 * end. A comment starts only outside a string and outside an unquoted `url(` argument: in those, `/*` is text. An open
 * comment runs to the end of the text. An XML reader changes each line end of an attribute value to a space and an HTML
 * parser does not, so the two end a string with a line end at different places. Such a string is not safe.
 */
function cssWithoutComments(css: string): string | undefined {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const ch = css[i]!;
    if (ch === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      if (end === -1) break;
      i = end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== ch) {
        if (CSS_LINE_END.test(css[j]!)) return undefined;
        j++;
      }
      out += css.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    URL_TOKEN.lastIndex = i;
    if (URL_TOKEN.test(css) && !CSS_NAME_BEFORE.test(css[i - 1] ?? " ")) {
      const close = css.indexOf(")", i);
      const end = close === -1 ? css.length : close + 1;
      out += css.slice(i, end);
      i = end;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/**
 * True when a CSS text loads nothing and runs nothing: each `url()` names a fragment, and the text has no `@import`, no
 * `image-set(`, no `image(`, no `src(`, no `expression(`, no script URL, no `behavior` or binding, and no escape. The check
 * reads the comments as the CSS tokenizer reads them, and a string with a line end is not safe.
 */
export function cssSafe(css: string): boolean {
  const plain = cssWithoutComments(css);
  if (plain === undefined) return false;
  const text = plain.toLowerCase();
  if (/\\|@import|image-set\(|\bimage\(|\bsrc\(|expression\(|javascript:|vbscript:|behavior|-moz-binding/.test(text)) return false;
  // The lookahead takes only "url" from the text, so the argument of one url( cannot hide the next url(.
  for (const m of text.matchAll(/url(?=\s*\(\s*(['"]?)([^'")]*))/g)) {
    if (!m[2]!.trim().startsWith("#")) return false;
  }
  return true;
}

/** Escapes a text for an XML text node: the three characters that can start markup or a reference. */
function escapeText(text: string): string {
  return text.replace(/[&<>]/g, (ch) => (ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : "&gt;"));
}

function isSpace(c: string | undefined): boolean {
  return c === " " || c === "\t" || c === "\n" || c === "\r";
}

/** Reads the attributes of a start tag from `i` up to `>` or `/>`. */
function readAttributes(svg: string, i: number): { attrs: Attr[]; end: number; selfClose: boolean } {
  const attrs: Attr[] = [];
  const seen = new Set<string>();
  for (;;) {
    const before = i;
    while (isSpace(svg[i])) i++;
    if (svg[i] === ">") return { attrs, end: i + 1, selfClose: false };
    if (svg[i] === "/" && svg[i + 1] === ">") return { attrs, end: i + 2, selfClose: true };
    if (i === before) fail("an attribute that follows the name or a value with no space", i);
    NAME.lastIndex = i;
    const name = NAME.exec(svg);
    if (name === null) fail("a character that starts no attribute name", i);
    let j = i + name[0].length;
    while (isSpace(svg[j])) j++;
    if (svg[j] !== "=") fail(`the attribute ${shown(name[0])} has no value`, j);
    j++;
    while (isSpace(svg[j])) j++;
    const quote = svg[j];
    if (quote !== '"' && quote !== "'") fail(`the value of ${shown(name[0])} has no quote`, j);
    const close = svg.indexOf(quote, j + 1);
    if (close === -1) fail(`the value of ${shown(name[0])} has no end quote`, j);
    const raw = svg.slice(j + 1, close);
    if (raw.includes("<")) fail(`the value of ${shown(name[0])} holds a <`, j);
    if (seen.has(name[0])) fail(`the attribute ${shown(name[0])} is given twice`, i);
    seen.add(name[0]);
    attrs.push({ name: name[0], value: decode(raw, j + 1), start: before, end: close + 1 });
    i = close + 1;
  }
}

/** The reason to remove an attribute, or undefined to keep it. A namespace that is not the expected one removes the element. */
function attributeVerdict(element: string, html: boolean, attr: Attr): "keep" | "drop" | "element" {
  const { name, value } = attr;
  if (name === "xmlns") return value === (html ? XHTML_NS : SVG_NS) ? "keep" : "element";
  if (name === "xmlns:xlink") return !html && value === XLINK_NS ? "keep" : "element";
  if (name.toLowerCase().startsWith("on")) return "drop";
  const allowed = (html ? XHTML_ATTRIBUTES : SVG_ATTRIBUTES).has(name) || /^(?:data|aria)-[a-z0-9._-]+$/.test(name);
  if (!allowed) return "drop";
  if (name === "href" || name === "xlink:href") {
    if (element === "a") return linkUrlAllowed(value) ? "keep" : "drop";
    return resourceAllowed(element, value) ? "keep" : "element";
  }
  if (name === "style") return cssSafe(value) ? "keep" : "drop";
  if (name === "attributeName") return ANIMATED_ATTRIBUTES.has(value) ? "keep" : "element";
  // The browser reads a presentation value with its CSS parser, where an escape such as "u\72l(" spells "url(".
  if (value.includes("\\") || /url\s*\(/i.test(value) || /@import|image-set\(|expression\(/i.test(value)) return cssSafe(value) ? "keep" : "drop";
  return "keep";
}

/**
 * The warning of an XHTML element in a foreignObject that an HTML parser puts in another place than an XML reader does,
 * or undefined when both readers put the element in the same place. The HTML parser reads the content of a foreignObject
 * in the insertion mode of the host element of the page. It closes a p, an li, an a or a table part at some start tags,
 * and it adds, moves or ignores a table part outside its place.
 */
function placeWarning(name: string, parent: Open, attrs: Attr[], selfClose: boolean): string | undefined {
  if (!parent.html && !attrs.some((attr) => attr.name === "xmlns")) return `an element ${name} with no XHTML namespace was removed`;
  if (HTML_VOID.has(name) && !selfClose) return `an element ${name} with an end tag was removed`;
  if (TABLE_CHILDREN.get(parent.name)?.has(name) === false) return `an element ${name} in ${parent.name} was removed`;
  if (TABLE_PARENTS.get(name)?.has(parent.name) === false) return `an element ${name} outside its table was removed`;
  if (parent.phrasing && !PHRASING.has(name)) return `an element ${name} in p was removed`;
  if (name === "li" && parent.name !== "ul" && parent.name !== "ol") return "an element li outside a list was removed";
  if (name === "a" && parent.link) return "an element a in a was removed";
  return undefined;
}

/**
 * Reads an SVG as strict XML 1.0 and removes each item that the allow-lists do not hold: an element with its content,
 * an attribute, a processing instruction other than the XML declaration, and a style element with unsafe CSS. It also
 * removes each comment that an HTML parser can read as markup, and each element in a title, a desc or a style element.
 * In a foreignObject, it removes each XHTML element that an HTML parser puts in another place (see `placeWarning`).
 * Each CDATA section becomes escaped text, and an empty XHTML element other than br and hr gets an end tag. Thus an HTML
 * parser finds the same elements as an XML reader. Each character that XML forbids becomes U+FFFD. A clean SVG with no
 * CDATA section comes out with the same bytes. A text that is not well-formed XML rejects with E_INPUT: the sanitiser
 * never repairs markup. An XML declaration must follow the XML 1.0 grammar. A warning shows at most MAX_NAME_SHOWN
 * characters of a name, and at most MAX_WARNINGS distinct warnings come out.
 */
export function sanitizeSvg(input: string): SanitizeResult {
  const warnings = new Set<string>();
  let moreWarnings = false;
  const warn = (warning: string): void => {
    if (warnings.has(warning)) return;
    if (warnings.size < MAX_WARNINGS) warnings.add(warning);
    else moreWarnings = true;
  };
  const listed = (): string[] => (moreWarnings ? [...warnings, MORE_WARNINGS] : [...warnings]);
  const svg = xmlSafe(input);
  if (svg !== input) warn(FORBIDDEN_CHAR_WARNING);
  const edits: Edit[] = [];
  const stack: Open[] = [];
  /** The count of the open elements that are removed. Each element in one of them goes with it, with no edit of its own. */
  let removedOpen = 0;
  let rootSeen = false;
  let i = 0;
  const len = svg.length;
  const text = (from: number, to: number): void => {
    const chunk = svg.slice(from, to);
    if (chunk.includes("]]>")) fail("the text holds ]]>", from);
    const value = decode(chunk, from);
    const top = stack[stack.length - 1];
    if (top === undefined) {
      if (value.trim() !== "") fail("text outside the root element", from);
    } else if (top.css !== undefined) {
      top.css += value;
      top.raw += chunk;
    }
  };
  while (i < len) {
    const lt = svg.indexOf("<", i);
    if (lt === -1) {
      text(i, len);
      break;
    }
    text(i, lt);
    if (svg.startsWith("<?", lt)) {
      const end = svg.indexOf("?>", lt + 2);
      if (end === -1) fail("a processing instruction with no end", lt);
      let stop = end + 2;
      const isDeclaration = lt === 0 && /^<\?xml[\s?]/.test(svg.slice(0, 6));
      if (isDeclaration && !XML_DECLARATION.test(svg.slice(0, stop))) fail("an XML declaration that is not well-formed", lt);
      if (!isDeclaration) {
        if (svg[stop] === "\r") stop++;
        if (svg[stop] === "\n") stop++;
        if (removedOpen === 0) edits.push({ start: lt, end: stop });
        warn(
          svg.startsWith("<?xml-stylesheet", lt)
            ? "a style sheet instruction that referenced a file was removed"
            : "a processing instruction was removed",
        );
      }
      i = stop;
      continue;
    }
    if (svg.startsWith("<!--", lt)) {
      const end = svg.indexOf("-->", lt + 4);
      if (end === -1) fail("a comment with no end", lt);
      const content = svg.slice(lt + 4, end);
      // XML 1.0 forbids "--" in a comment, and a comment that ends with "-", as in "<!--a--->".
      if (content.includes("--") || content.endsWith("-")) fail("a comment that holds --", lt);
      // An HTML parser ends a comment that starts with ">" or "->" at once, and reads a comment in an HTML style element
      // as CSS. A comment with no < and no > outside a style element ends at the same place for both readers.
      if ((/[<>]/.test(content) || stack[stack.length - 1]?.css !== undefined) && removedOpen === 0) {
        edits.push({ start: lt, end: end + 3 });
        warn(MARKUP_COMMENT_WARNING);
      }
      i = end + 3;
      continue;
    }
    if (svg.startsWith("<![CDATA[", lt)) {
      const end = svg.indexOf("]]>", lt + 9);
      if (end === -1) fail("a CDATA section with no end", lt);
      const top = stack[stack.length - 1];
      if (top === undefined) fail("a CDATA section outside the root element", lt);
      // An HTML parser reads a CDATA section in an HTML element as a comment that ends at the first ">". Escaped text
      // means the same to both readers.
      const content = svg.slice(lt + 9, end);
      if (top.css !== undefined) {
        top.css += content;
        top.raw += escapeText(content);
      }
      if (removedOpen === 0) edits.push({ start: lt, end: end + 3, text: escapeText(content) });
      i = end + 3;
      continue;
    }
    if (svg.startsWith("<!DOCTYPE", lt)) {
      if (rootSeen || stack.length > 0) fail("a DOCTYPE after the root element", lt);
      const end = svg.indexOf(">", lt);
      if (end === -1) fail("a DOCTYPE with no end", lt);
      if (svg.slice(lt, end).includes("[")) fail("a DOCTYPE with an internal subset", lt);
      i = end + 1;
      continue;
    }
    if (svg[lt + 1] === "/") {
      NAME.lastIndex = lt + 2;
      const name = NAME.exec(svg);
      if (name === null) fail("an end tag with no name", lt);
      let j = lt + 2 + name[0].length;
      while (isSpace(svg[j])) j++;
      if (svg[j] !== ">") fail(`the end tag of ${shown(name[0])} has no >`, j);
      const open = stack.pop();
      if (open === undefined || open.name !== name[0]) fail(`the end tag of ${shown(name[0])} closes no open element`, lt);
      if (open.removed) removedOpen -= 1;
      if (open.css !== undefined && !open.removed && !(cssSafe(open.css) && cssSafe(open.raw!))) {
        open.removed = true;
        warn("a style element that loads or runs content was removed");
      }
      if (open.removed && removedOpen === 0) edits.push({ start: open.start, end: j + 1 });
      i = j + 1;
      continue;
    }
    NAME.lastIndex = lt + 1;
    const name = NAME.exec(svg);
    if (name === null) fail("a < that starts no tag", lt);
    if (stack.length === 0 && rootSeen) fail("a second root element", lt);
    const parent = stack[stack.length - 1];
    const html = parent !== undefined && (parent.html || parent.name === "foreignObject");
    const { attrs, end, selfClose } = readAttributes(svg, lt + 1 + name[0].length);
    if (stack.length === 0) {
      rootSeen = true;
      if (name[0] !== "svg") fail(`the root element is ${shown(name[0])}, not svg`, lt);
    }
    const inRemoved = removedOpen > 0;
    let removed = false;
    if (!inRemoved) {
      if (parent !== undefined && !parent.html && TEXT_ONLY.has(parent.name)) {
        removed = true;
        warn(`an element ${shown(name[0])} in ${parent.name} was removed`);
      } else if (!(html ? XHTML_ELEMENTS : SVG_ELEMENTS).has(name[0])) {
        removed = true;
        warn(name[0] === "image" ? "an image element that referenced a file was removed" : `an element ${shown(name[0])} was removed`);
      } else if (html) {
        const warning = placeWarning(name[0], parent!, attrs, selfClose);
        if (warning !== undefined) {
          removed = true;
          warn(warning);
        }
      }
      const drops: Attr[] = [];
      for (const attr of removed ? [] : attrs) {
        const verdict = attributeVerdict(name[0], html, attr);
        if (verdict === "element") {
          removed = true;
          warn(name[0] === "image" ? "an image element that referenced a file was removed" : `an element ${name[0]} that referenced a resource was removed`);
          break;
        }
        if (verdict === "drop") {
          drops.push(attr);
          warn(`an attribute ${shown(attr.name)} of ${name[0]} was removed`);
        }
      }
      if (removed && stack.length === 0) fail("the root element is not allowed", lt);
      if (!removed) for (const attr of drops) edits.push({ start: attr.start, end: attr.end });
    }
    const open: Open = {
      name: name[0],
      html,
      removed,
      phrasing: html && (name[0] === "p" || parent!.phrasing),
      link: html && (name[0] === "a" || parent!.link),
      start: lt,
    };
    if (name[0] === "style" && !html) {
      open.css = "";
      open.raw = "";
    }
    if (selfClose) {
      if (removed) edits.push({ start: lt, end });
      if (stack.length === 0) rootSeen = true;
    } else {
      stack.push(open);
      if (removed) removedOpen += 1;
    }
    // An HTML parser keeps an empty XHTML element open until a later end tag, so the element gets its own end tag.
    if (selfClose && html && !removed && !inRemoved && !HTML_VOID.has(name[0])) edits.push({ start: end - 2, end, text: `></${name[0]}>` });
    i = end;
  }
  if (stack.length > 0) fail(`the element ${shown(stack[stack.length - 1]!.name)} has no end tag`, len);
  if (!rootSeen) fail("no root element", 0);
  if (edits.length === 0) return { svg, warnings: listed() };
  edits.sort((a, b) => a.start - b.start);
  let out = "";
  let copied = 0;
  for (const edit of edits) {
    if (edit.start < copied) continue;
    out += svg.slice(copied, edit.start) + (edit.text ?? "");
    copied = edit.end;
  }
  return { svg: out + svg.slice(copied), warnings: listed() };
}
