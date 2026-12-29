/**
 * The SVG output safety of the engine: one text escape and one output sanitiser.
 *
 * Every stage that writes SVG from a source uses `escapeXml` for each text node and each attribute value that it
 * writes. Every stage then gives its SVG to `sanitizeSvg` before the SVG leaves the stage. The sanitiser reads the SVG
 * as strict XML 1.0 and keeps only the elements, the attributes, the URLs and the CSS of the allow-lists below.
 * A page can hold the SVG inline, so the output gives the same elements to an XML reader and to an HTML parser, in each
 * host element of the page. A clean SVG comes out with the same bytes when the sanitiser changes no item of it.
 */
import { checkImage } from "../ipynb/image.ts";
import { RenderError } from "../errors.ts";

/** The warning of a source that holds a character that XML 1.0 forbids. Each such character becomes U+FFFD. */
export const FORBIDDEN_CHAR_WARNING = "each character outside the XML 1.0 range is shown as U+FFFD";

/** Matches any UTF-16 code unit that could be XML-forbidden or part of a surrogate pair. */
const MAYBE_FORBIDDEN_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/;

/**
 * Replaces each code point that XML 1.0 forbids with U+FFFD.
 * Valid text, including surrogate pairs, stays unchanged. A lone surrogate is replaced.
 */
export function xmlSafe(text: string): string {
  if (!MAYBE_FORBIDDEN_XML.test(text)) return text;
  return text.replace(/[^\u{9}\u{A}\u{D}\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu, "\u{FFFD}");
}

/** True when a string, or a string anywhere in an array or object, holds a code point that XML 1.0 forbids. */
export function holdsForbiddenChar(value: unknown): boolean {
  if (typeof value === "string") return MAYBE_FORBIDDEN_XML.test(value) && xmlSafe(value) !== value;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const item: unknown = value[i];
      if (typeof item === "number" || typeof item === "boolean" || item === null || item === undefined) continue;
      if (holdsForbiddenChar(item)) return true;
    }
    return false;
  }
  if (value !== null && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    for (const key in rec) {
      if (!Object.hasOwn(rec, key)) continue;
      if (MAYBE_FORBIDDEN_XML.test(key) && xmlSafe(key) !== key) return true;
      const item = rec[key];
      if (typeof item === "number" || typeof item === "boolean" || item === null || item === undefined) continue;
      if (holdsForbiddenChar(item)) return true;
    }
  }
  return false;
}

/** Matches any character that requires escaping or replacement in XML text or attribute values. */
const XML_ESCAPE_NEEDED = /[&<>"'\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/;

/** Makes text safe for an XML text node or a quoted attribute value: XML-safe, with the five markup characters escaped. */
export function escapeXml(text: string): string {
  if (!XML_ESCAPE_NEEDED.test(text)) return text;
  const safe = xmlSafe(text);
  let out = "";
  let run = 0;
  for (let i = 0; i < safe.length; i++) {
    const c = safe.charCodeAt(i);
    let rep: string | undefined;
    if (c === 38) rep = "&amp;";
    else if (c === 60) rep = "&lt;";
    else if (c === 62) rep = "&gt;";
    else if (c === 34) rep = "&quot;";
    else if (c === 39) rep = "&apos;";
    if (rep !== undefined) {
      out += safe.slice(run, i) + rep;
      run = i + 1;
    }
  }
  return run === 0 ? safe : out + safe.slice(run);
}

/** Escapes text for the body of an HTML element: XML-safe, with the three characters that start markup or a reference escaped. */
export function escapeHtmlText(text: string): string {
  return xmlSafe(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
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

/**
 * The XHTML elements that the content of a foreignObject may hold. Each other element is removed with its content. A
 * table and its parts are not on the list: an HTML parser in a table of the page reads them by the rules of the table
 * and closes the svg. An `a` is not on the list: an HTML parser in a link of the page closes that link at an `a`.
 */
const XHTML_ELEMENTS: ReadonlySet<string> = new Set([
  "div", "span", "p", "br", "b", "i", "em", "strong", "u", "s", "sub", "sup", "small", "code", "pre", "ul", "ol",
  "li", "hr",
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
  "span", "br", "b", "i", "em", "strong", "u", "s", "sub", "sup", "small", "code",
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

/**
 * The encoding labels of the XML declaration that stay: `UTF-8` and `utf8`, in any case. The WHATWG Encoding Standard
 * and libxml2 read `utf8` as UTF-8, and a reader that does not know the label refuses the file.
 */
const UTF8_LABEL = /^utf-?8$/i;

/** The encoding label of a well-formed XML declaration, in group 1. */
const ENCODING_LABEL = /[ \t\r\n]encoding[ \t\r\n]*=[ \t\r\n]*["']([^"']*)/;

/** The warning of a comment that an HTML parser can read as markup. */
const MARKUP_COMMENT_WARNING = "a comment that an HTML parser can read as markup was removed";

/** The SVG and the warnings of one sanitiser pass. */
export interface SanitizeResult {
  svg: string;
  warnings: string[];
}

/**
 * A part of the input that the output does not hold. The output holds `text` in its place, or nothing. An edit with no
 * length adds `text` at `start`.
 */
interface Edit {
  start: number;
  end: number;
  text?: string;
}

/** SVG attributes that require special checks in `attributeVerdict` beyond plain `SVG_ATTRIBUTES` membership and CSS hints. */
const SPECIAL_SVG_ATTRS: ReadonlySet<string> = new Set([
  "xmlns", "xmlns:xlink", "href", "xlink:href", "style", "attributeName",
]);

interface Attr {
  name: string;
  /** Decoded value when materialized; undefined until sliced lazily from `svg[valStart..valEnd]`. */
  value: string | undefined;
  valStart: number;
  valEnd: number;
  hasCssHint: boolean;
  /** True when `name` is a plain allowed SVG attribute requiring only the CSS hint check. */
  fastKeep: boolean;
  start: number;
  end: number;
}

/** Materializes and caches an attribute's decoded value string on demand. */
function attrValue(svg: string, attr: Attr): string {
  return attr.value ?? (attr.value = svg.slice(attr.valStart, attr.valEnd));
}

interface Open {
  id?: string;
  /** Number of use elements seen before this subtree. */
  usesBefore: number;
  name: string;
  html: boolean;
  /** The element is removed: its start tag, its content and its end tag. */
  removed: boolean;
  /** The element is an XHTML p, or is in one. It may hold only the phrasing elements. */
  phrasing: boolean;
  /** The element, or an element that holds it, declares the prefix `xlink`. */
  xlink: boolean;
  start: number;
  /** The text of a style element, for the CSS check at its end tag. */
  css?: string;
  /** The text of a style element as the output writes it, with no reference decoded. An HTML parser can read this text. */
  raw?: string;
}

const NAME_START = new Uint8Array(128);
const NAME_CONT = new Uint8Array(128);
for (let c = 65; c <= 90; c++) {
  NAME_START[c] = 1;
  NAME_CONT[c] = 1;
}
for (let c = 97; c <= 122; c++) {
  NAME_START[c] = 1;
  NAME_CONT[c] = 1;
}
NAME_START[95] = 1; // _
NAME_CONT[95] = 1;
for (let c = 48; c <= 57; c++) NAME_CONT[c] = 1; // 0-9
NAME_CONT[46] = 1; // .
NAME_CONT[58] = 1; // :
NAME_CONT[45] = 1; // -

/** Pre-allocated single-character ASCII strings to avoid 1-char slices (e.g. `x`, `y`, `r`, `d`, `g`, `a`). */
const ASCII_1: readonly string[] = Array.from({ length: 128 }, (_, c) => String.fromCharCode(c));

/** Precomputed plain-keep flags for 1-char ASCII SVG attribute names. */
const ASCII_1_FAST_KEEP = new Uint8Array(128);
for (let c = 0; c < 128; c++) {
  const ch = ASCII_1[c]!;
  if (SVG_ATTRIBUTES.has(ch) && !SPECIAL_SVG_ATTRS.has(ch)) ASCII_1_FAST_KEEP[c] = 1;
}

/**
 * Scans an XML name matching `[A-Za-z_][A-Za-z0-9._:-]*` at `start`, interning short names in `cache`
 * and storing the name in `out[0]`. Returns the end offset or -1.
 */
function scanName(svg: string, start: number, len: number, cache: (string | undefined)[], out: [string]): number {
  if (start >= len) return -1;
  const c0 = svg.charCodeAt(start);
  if (c0 >= 128 || NAME_START[c0] === 0) return -1;
  let hash = c0;
  let end = start + 1;
  while (end < len) {
    const c = svg.charCodeAt(end);
    if (c >= 128 || NAME_CONT[c] === 0) break;
    hash = ((hash << 5) - hash + c) | 0;
    end++;
  }
  const nlen = end - start;
  if (nlen === 1) {
    out[0] = ASCII_1[c0]!;
  } else if (nlen <= 32) {
    const slot = hash & 127;
    const cached = cache[slot];
    if (cached !== undefined && cached.length === nlen && cached.charCodeAt(0) === c0 && svg.startsWith(cached, start)) {
      out[0] = cached;
    } else {
      const s = svg.slice(start, end);
      cache[slot] = s;
      out[0] = s;
    }
  } else {
    out[0] = svg.slice(start, end);
  }
  return end;
}

/**
 * Scans an attribute name at `start`, interning short names in `nameCache` and caching plain-SVG-attribute
 * membership in `fastKeepCache`. Writes the name into `out[0]` and plain-keep flag into `fastOut[0]`.
 */
function scanAttrName(
  svg: string,
  start: number,
  len: number,
  nameCache: (string | undefined)[],
  fastKeepCache: Uint8Array,
  out: [string],
  fastOut: [boolean],
): number {
  if (start >= len) return -1;
  const c0 = svg.charCodeAt(start);
  if (c0 >= 128 || NAME_START[c0] === 0) return -1;
  let hash = c0;
  let end = start + 1;
  while (end < len) {
    const c = svg.charCodeAt(end);
    if (c >= 128 || NAME_CONT[c] === 0) break;
    hash = ((hash << 5) - hash + c) | 0;
    end++;
  }
  const nlen = end - start;
  if (nlen === 1) {
    out[0] = ASCII_1[c0]!;
    fastOut[0] = ASCII_1_FAST_KEEP[c0] === 1;
  } else if (nlen <= 32) {
    const slot = hash & 127;
    const cached = nameCache[slot];
    if (cached !== undefined && cached.length === nlen && cached.charCodeAt(0) === c0 && svg.startsWith(cached, start)) {
      out[0] = cached;
      fastOut[0] = fastKeepCache[slot] === 1;
    } else {
      const s = svg.slice(start, end);
      const plain = SVG_ATTRIBUTES.has(s) && !SPECIAL_SVG_ATTRS.has(s) ? 1 : 0;
      nameCache[slot] = s;
      fastKeepCache[slot] = plain;
      out[0] = s;
      fastOut[0] = plain === 1;
    }
  } else {
    const s = svg.slice(start, end);
    out[0] = s;
    fastOut[0] = SVG_ATTRIBUTES.has(s) && !SPECIAL_SVG_ATTRS.has(s);
  }
  return end;
}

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
  let amp = text.indexOf("&");
  if (amp === -1) return text;
  let out = "";
  let i = 0;
  for (; amp !== -1; amp = text.indexOf("&", i)) {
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

function isSpaceCode(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13;
}

/** Pre-check for attribute values that could trigger CSS URL/import/expression parsing (`\`, `(`, or `@`). */
const CSS_ATTR_HINT = /[\\(@]/;

/**
 * Reads the attributes of a start tag from `i` up to `>` or `/>` into the caller-supplied `attrs` array, reusing
 * `seen` for duplicate detection on large attribute lists and `pool` for Attr slot reuse. Scans each attribute value
 * in a single pass (detecting `<`, `&`, and CSS hints) and defers slicing plain values until needed. Returns the end
 * offset, negated when self-closing.
 */
function readAttributes(
  svg: string,
  i: number,
  len: number,
  attrs: Attr[],
  seen: Set<string>,
  pool: Attr[],
  attrNameCache: (string | undefined)[],
  attrFastKeepCache: Uint8Array,
  name: [string],
  fastKeepBox: [boolean],
): number {
  attrs.length = 0;
  let useSet = false;
  for (;;) {
    const before = i;
    while (i < len && isSpaceCode(svg.charCodeAt(i))) i++;
    const ch = i < len ? svg.charCodeAt(i) : -1;
    if (ch === 62) return i + 1;
    if (ch === 47 && i + 1 < len && svg.charCodeAt(i + 1) === 62) return -(i + 2);
    if (i === before) fail("an attribute that follows the name or a value with no space", i);
    const nameEnd = scanAttrName(svg, i, len, attrNameCache, attrFastKeepCache, name, fastKeepBox);
    if (nameEnd === -1) fail("a character that starts no attribute name", i);
    const attrName = name[0];
    const fastKeep = fastKeepBox[0];
    let j = nameEnd;
    while (j < len && isSpaceCode(svg.charCodeAt(j))) j++;
    if (j >= len || svg.charCodeAt(j) !== 61) fail(`the attribute ${shown(attrName)} has no value`, j);
    j++;
    while (j < len && isSpaceCode(svg.charCodeAt(j))) j++;
    const quoteCode = j < len ? svg.charCodeAt(j) : -1;
    if (quoteCode !== 34 && quoteCode !== 39) fail(`the value of ${shown(attrName)} has no quote`, j);
    const valStart = j + 1;
    let scan = valStart;
    let hasLess = false;
    let hasAmp = false;
    let hasCssHint = false;
    while (scan < len) {
      const c = svg.charCodeAt(scan);
      if (c === quoteCode) break;
      if (c === 60) hasLess = true;
      else if (c === 38) hasAmp = true;
      else if (c === 92 || c === 40 || c === 64) hasCssHint = true;
      scan += 1;
    }
    if (scan >= len) fail(`the value of ${shown(attrName)} has no end quote`, j);
    if (hasLess) fail(`the value of ${shown(attrName)} holds a <`, j);
    const close = scan;
    const slotIndex = attrs.length;
    let duplicate = false;
    if (useSet) {
      duplicate = seen.has(attrName);
      if (!duplicate) seen.add(attrName);
    } else {
      for (let k = 0; k < slotIndex; k++) {
        if (attrs[k]!.name === attrName) {
          duplicate = true;
          break;
        }
      }
      if (!duplicate && slotIndex === 7) {
        seen.clear();
        for (let k = 0; k < slotIndex; k++) seen.add(attrs[k]!.name);
        seen.add(attrName);
        useSet = true;
      }
    }
    if (duplicate) fail(`the attribute ${shown(attrName)} is given twice`, i);
    let value: string | undefined;
    if (hasAmp) {
      value = decode(svg.slice(valStart, close), valStart);
      hasCssHint = CSS_ATTR_HINT.test(value);
    }
    let slot = pool[slotIndex];
    if (slot === undefined) {
      slot = { name: attrName, value, valStart, valEnd: close, hasCssHint, fastKeep, start: before, end: close + 1 };
      pool.push(slot);
    } else {
      slot.name = attrName;
      slot.value = value;
      slot.valStart = valStart;
      slot.valEnd = close;
      slot.hasCssHint = hasCssHint;
      slot.fastKeep = fastKeep;
      slot.start = before;
      slot.end = close + 1;
    }
    attrs.push(slot);
    i = close + 1;
  }
}

/** The reason to remove an attribute, or undefined to keep it. A namespace that is not the expected one removes the element. */
function attributeVerdict(svg: string, element: string, html: boolean, attr: Attr, allowLinks: boolean): "keep" | "drop" | "element" {
  const name = attr.name;
  const c0 = name.charCodeAt(0);
  if (c0 === 120) {
    if (name === "xmlns") return attrValue(svg, attr) === (html ? XHTML_NS : SVG_NS) ? "keep" : "element";
    if (name === "xmlns:xlink") return !html && attrValue(svg, attr) === XLINK_NS ? "keep" : "element";
  }
  if (c0 === 111 || c0 === 79) {
    if (name.toLowerCase().startsWith("on")) return "drop";
  }
  const allowed = (html ? XHTML_ATTRIBUTES : SVG_ATTRIBUTES).has(name) || ((c0 === 100 || c0 === 97) && /^(?:data|aria)-[a-z0-9._-]+$/.test(name));
  if (!allowed) return "drop";
  if (name === "href" || name === "xlink:href") {
    const value = attrValue(svg, attr);
    if (element === "a" && !allowLinks && !value.trim().startsWith("#")) return "drop";
    if (element === "a") return linkUrlAllowed(value) ? "keep" : "drop";
    return resourceAllowed(element, value) ? "keep" : "element";
  }
  if (name === "style") return cssSafe(attrValue(svg, attr)) ? "keep" : "drop";
  if (name === "attributeName") return ANIMATED_ATTRIBUTES.has(attrValue(svg, attr)) ? "keep" : "element";
  if (!attr.hasCssHint) return "keep";
  const value = attrValue(svg, attr);
  // The browser reads a presentation value with its CSS parser, where an escape such as "u\72l(" spells "url(".
  if (value.includes("\\") || /url\s*\(/i.test(value) || /@import|image-set\(|expression\(/i.test(value)) return cssSafe(value) ? "keep" : "drop";
  return "keep";
}

/**
 * The warning of an XHTML element in a foreignObject that an HTML parser puts in another place than an XML reader does,
 * or undefined when both readers put the element in the same place. The HTML parser reads the content of a foreignObject
 * in the insertion mode of the host element of the page. It closes a p or an li at some start tags.
 */
function placeWarning(name: string, parent: Open, attrs: Attr[], selfClose: boolean): string | undefined {
  if (!parent.html && !attrs.some((attr) => attr.name === "xmlns")) return `an element ${name} with no XHTML namespace was removed`;
  if (HTML_VOID.has(name) && !selfClose) return `an element ${name} with an end tag was removed`;
  if (parent.phrasing && !PHRASING.has(name)) return `an element ${name} in p was removed`;
  if (name === "li" && parent.name !== "ul" && parent.name !== "ol") return "an element li outside a list was removed";
  return undefined;
}

/**
 * Reads an SVG as strict XML 1.0 and removes each item that the allow-lists do not hold: an element with its content,
 * an attribute, a processing instruction other than the XML declaration, and a style element with unsafe CSS. It also
 * removes each comment that an HTML parser can read as markup, and each element in a title, a desc or a style element.
 * In a foreignObject, it removes each XHTML element that an HTML parser puts in another place (see `placeWarning`).
 * Each CDATA section becomes escaped text, and an empty XHTML element other than br and hr gets an end tag. The root gets
 * `xmlns` with the SVG namespace when it has no `xmlns`. The root also gets `xmlns:xlink` when an `xlink:` attribute
 * stays with no declaration of the prefix in scope. Thus an HTML parser finds the same elements and namespaces as an XML
 * reader. Each character that XML forbids becomes U+FFFD. An encoding label of the XML declaration other than UTF-8
 * becomes UTF-8, because each caller writes the output as UTF-8 bytes. A clean SVG comes out with the same bytes when no
 * such change applies. A text that is not well-formed XML rejects with E_INPUT: the sanitiser never repairs markup. An
 * XML declaration must follow the XML 1.0 grammar. A warning shows at most MAX_NAME_SHOWN characters of a name, and at
 * most MAX_WARNINGS distinct warnings come out. With allowLinks false, anchors can only link within this SVG.
 */
export function sanitizeSvg(input: string, { allowLinks = true } = {}): SanitizeResult {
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
  const attrs: Attr[] = [];
  const attrPool: Attr[] = [];
  const attrSeen = new Set<string>();
  const elemNameCache: (string | undefined)[] = new Array<string | undefined>(128);
  const attrNameCache: (string | undefined)[] = new Array<string | undefined>(128);
  const attrFastKeepCache = new Uint8Array(128);
  const name: [string] = [""];
  const attrNameBox: [string] = [""];
  const attrFastKeepBox: [boolean] = [false];
  const drops: Attr[] = [];
  const hasXlinkPrefix = svg.includes("xlink:");
  const hasUseElement = svg.includes("<use");
  const targets = new Set<string>();
  const containsUse = new Set<string>();
  let elements = 0;
  let uses = 0;
  let images = 0;
  let imageBytes = 0;
  const allowImage = (value: string): boolean => {
    if (value.trim().startsWith("#")) return true;
    const match = /^data:image\/(png|jpeg);base64,/i.exec(value);
    if (!match || images >= 256) return false;
    try {
      const mime = match[1].toLowerCase() === "png" ? "image/png" : "image/jpeg";
      const { bytes } = checkImage(mime, value.slice(match[0].length));
      if (imageBytes + bytes > 16 * 1024 * 1024) return false;
      images++;
      imageBytes += bytes;
      return true;
    } catch (error) {
      if (error instanceof RenderError) return false;
      throw error;
    }
  };
  /** The count of the open elements that are removed. Each element in one of them goes with it, with no edit of its own. */
  let removedOpen = 0;
  let rootSeen = false;
  /** The offset after the name of the root, and the namespace declarations that the root gets there. */
  let rootNameEnd = 0;
  let rootAdds = "";
  /** An `xlink:` attribute stays with no declaration of the prefix in scope. */
  let xlinkMissing = false;
  let i = 0;
  const len = svg.length;
  const text = (from: number, to: number): void => {
    if (from === to) return;
    const top = stack[stack.length - 1];
    if (top !== undefined && top.css === undefined) {
      let hasAmp = false;
      for (let k = from; k < to; k++) {
        const c = svg.charCodeAt(k);
        if (c === 38) hasAmp = true;
        else if (c === 62 && k - from >= 2 && svg.charCodeAt(k - 1) === 93 && svg.charCodeAt(k - 2) === 93) {
          fail("the text holds ]]>", from);
        }
      }
      if (hasAmp) decode(svg.slice(from, to), from);
      return;
    }
    const chunk = svg.slice(from, to);
    if (chunk.includes("]]>")) fail("the text holds ]]>", from);
    const value = decode(chunk, from);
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
    const c1 = svg.charCodeAt(lt + 1);
    if (c1 === 63) {
      const end = svg.indexOf("?>", lt + 2);
      if (end === -1) fail("a processing instruction with no end", lt);
      let stop = end + 2;
      const isDeclaration = lt === 0 && /^<\?xml[\s?]/.test(svg.slice(0, 6));
      if (isDeclaration && !XML_DECLARATION.test(svg.slice(0, stop))) fail("an XML declaration that is not well-formed", lt);
      const label = isDeclaration ? ENCODING_LABEL.exec(svg.slice(0, stop)) : null;
      if (label !== null && !UTF8_LABEL.test(label[1]!)) {
        const at = label.index + label[0].length - label[1]!.length;
        edits.push({ start: at, end: at + label[1]!.length, text: "UTF-8" });
        warn(`the encoding ${shown(label[1]!)} of the XML declaration was changed to UTF-8`);
      }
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
    if (c1 === 33) {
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
        edits.push({ start: lt, end: end + 1 });
        i = end + 1;
        continue;
      }
    }
    if (c1 === 47) {
      const endName = scanName(svg, lt + 2, len, elemNameCache, name);
      if (endName === -1) fail("an end tag with no name", lt);
      let j = endName;
      while (j < len && isSpaceCode(svg.charCodeAt(j))) j++;
      if (j >= len || svg.charCodeAt(j) !== 62) fail(`the end tag of ${shown(name[0])} has no >`, j);
      const open = stack.pop();
      if (open === undefined || open.name !== name[0]) fail(`the end tag of ${shown(name[0])} closes no open element`, lt);
      if (open.id && uses > open.usesBefore) containsUse.add(open.id);
      if (open.removed) removedOpen -= 1;
      if (open.css !== undefined && !open.removed && !(cssSafe(open.css) && cssSafe(open.raw!))) {
        open.removed = true;
        warn("a style element that loads or runs content was removed");
      }
      if (open.removed && removedOpen === 0) edits.push({ start: open.start, end: j + 1 });
      i = j + 1;
      continue;
    }
    const startNameEnd = scanName(svg, lt + 1, len, elemNameCache, name);
    if (startNameEnd === -1) fail("a < that starts no tag", lt);
    if (stack.length === 0 && rootSeen) fail("a second root element", lt);
    if (++elements > 1_000_000 || stack.length >= 65_536) {
      throw new RenderError("E_LIMIT", "SVG exceeds 1000000 elements or 65536 levels", { limit: "unregistered" });
    }
    const parent = stack[stack.length - 1];
    const html = parent !== undefined && (parent.html || parent.name === "foreignObject");
    const packedEnd = readAttributes(svg, startNameEnd, len, attrs, attrSeen, attrPool, attrNameCache, attrFastKeepCache, attrNameBox, attrFastKeepBox);
    const selfClose = packedEnd < 0;
    const end = selfClose ? -packedEnd : packedEnd;
    if (stack.length === 0) {
      rootSeen = true;
      if (name[0] !== "svg") fail(`the root element is ${shown(name[0])}, not svg`, lt);
      rootNameEnd = lt + 1 + name[0].length;
      if (!attrs.some((attr) => attr.name === "xmlns")) rootAdds += ` xmlns="${SVG_NS}"`;
    }
    const xlink = (parent?.xlink ?? false) || (hasXlinkPrefix && attrs.some((attr) => attr.name === "xmlns:xlink"));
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
      drops.length = 0;
      if (!removed) {
        for (let a = 0; a < attrs.length; a++) {
          const attr = attrs[a]!;
          if (!html && attr.fastKeep && !attr.hasCssHint) continue;
          const verdict = attributeVerdict(svg, name[0], html, attr, allowLinks);
          const href = attr.name === "href" || attr.name === "xlink:href";
          if (verdict === "keep" && href && name[0] === "image" && !allowImage(attrValue(svg, attr))) {
            removed = true;
            warn("an image with invalid data or over the image limits was removed");
            break;
          }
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
      }
      if (removed && stack.length === 0) fail("the root element is not allowed", lt);
      if (!removed) for (const attr of drops) edits.push({ start: attr.start, end: attr.end });
      if (hasXlinkPrefix) {
        if (!removed && !xlink && attrs.some((attr) => attr.name.startsWith("xlink:") && !drops.includes(attr))) xlinkMissing = true;
      }
    }
    // Compare counters at close instead of walking the ancestors at each use.
    const idAttr = hasUseElement && !removed && !inRemoved ? attrs.find((attr) => attr.name === "id") : undefined;
    const id = idAttr === undefined ? undefined : attrValue(svg, idAttr);
    const usesBefore = uses;
    if (hasUseElement && name[0] === "use" && !removed && !inRemoved) {
      uses++;
      if (id) containsUse.add(id);
      for (const attr of attrs) {
        if (attr.name !== "href" && attr.name !== "xlink:href") continue;
        const fragment = attrValue(svg, attr).trim().replace(/[\r\n\t]/g, "").slice(1);
        targets.add(fragment);
        try {
          targets.add(decodeURIComponent(fragment));
        } catch {
          fail("invalid escape in a use reference", attr.start);
        }
      }
    }
    if (selfClose) {
      if (removed) edits.push({ start: lt, end });
      if (stack.length === 0) rootSeen = true;
    } else {
      const open: Open = {
        id,
        usesBefore,
        name: name[0],
        html,
        removed,
        phrasing: html && (name[0] === "p" || parent!.phrasing),
        xlink,
        start: lt,
      };
      if (name[0] === "style" && !html) {
        open.css = "";
        open.raw = "";
      }
      stack.push(open);
      if (removed) removedOpen += 1;
    }
    // An HTML parser keeps an empty XHTML element open until a later end tag, so the element gets its own end tag.
    if (selfClose && html && !removed && !inRemoved && !HTML_VOID.has(name[0])) edits.push({ start: end - 2, end, text: `></${name[0]}>` });
    i = end;
  }
  if (stack.length > 0) fail(`the element ${shown(stack[stack.length - 1]!.name)} has no end tag`, len);
  for (const target of targets) {
    if (containsUse.has(target)) throw new RenderError("E_LIMIT", "an SVG use references a subtree with a use", { limit: "unregistered" });
  }
  if (!rootSeen) fail("no root element", 0);
  if (xlinkMissing) rootAdds += ` xmlns:xlink="${XLINK_NS}"`;
  // The first edit at an offset comes first after the stable sort, so the declarations go before a removed first attribute.
  if (rootAdds !== "") edits.unshift({ start: rootNameEnd, end: rootNameEnd, text: rootAdds });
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
