/**
 * The SVG output safety of the engine: one text escape and one output sanitiser.
 *
 * Every stage that writes SVG from a source uses `escapeXml` for each text node and each attribute value that it
 * writes. Every stage then gives its SVG to `sanitizeSvg` before the SVG leaves the stage. The sanitiser reads the SVG
 * as strict XML 1.0 and keeps only the elements, the attributes, the URLs and the CSS of the allow-lists below.
 * A clean SVG comes out with the same bytes.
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

/** The SVG and the warnings of one sanitiser pass. */
export interface SanitizeResult {
  svg: string;
  warnings: string[];
}

interface Edit {
  start: number;
  end: number;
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
  start: number;
  /** The text of a style element, for the CSS check at its end tag. */
  css?: string;
}

const NAME = /[A-Za-z_][A-Za-z0-9._:-]*/y;
const REFERENCE = /&(?:(amp|lt|gt|quot|apos)|#([0-9]+)|#x([0-9A-Fa-f]+));/y;
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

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
function linkAllowed(value: string): boolean {
  const url = normalUrl(value);
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(url);
  return scheme === null ? !url.startsWith("//") && !url.startsWith("\\") : LINK_SCHEMES.has(scheme[1]!);
}

/** True when a resource URL is a fragment of this document, or an image data URL on an image element. */
function resourceAllowed(element: string, value: string): boolean {
  const url = normalUrl(value);
  return url.startsWith("#") || (element === "image" && IMAGE_DATA_URL.test(url));
}

/**
 * True when a CSS text loads nothing and runs nothing: each `url()` names a fragment, and the text has no
 * `@import`, no `image-set(`, no `expression(`, no script URL, no `behavior` or binding, and no escape.
 */
export function cssSafe(css: string): boolean {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "").toLowerCase();
  if (/\\|@import|image-set\(|expression\(|javascript:|vbscript:|behavior|-moz-binding/.test(text)) return false;
  for (const m of text.matchAll(/url\s*\(\s*(['"]?)([^'")]*)/g)) {
    if (!m[2]!.trim().startsWith("#")) return false;
  }
  return true;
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
    if (svg[j] !== "=") fail(`the attribute ${name[0]} has no value`, j);
    j++;
    while (isSpace(svg[j])) j++;
    const quote = svg[j];
    if (quote !== '"' && quote !== "'") fail(`the value of ${name[0]} has no quote`, j);
    const close = svg.indexOf(quote, j + 1);
    if (close === -1) fail(`the value of ${name[0]} has no end quote`, j);
    const raw = svg.slice(j + 1, close);
    if (raw.includes("<")) fail(`the value of ${name[0]} holds a <`, j);
    if (seen.has(name[0])) fail(`the attribute ${name[0]} is given twice`, i);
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
    if (element === "a") return linkAllowed(value) ? "keep" : "drop";
    return resourceAllowed(element, value) ? "keep" : "element";
  }
  if (name === "style") return cssSafe(value) ? "keep" : "drop";
  if (name === "attributeName") return ANIMATED_ATTRIBUTES.has(value) ? "keep" : "element";
  // The browser reads a presentation value with its CSS parser, where an escape such as "u\72l(" spells "url(".
  if (value.includes("\\") || /url\s*\(/i.test(value) || /@import|image-set\(|expression\(/i.test(value)) return cssSafe(value) ? "keep" : "drop";
  return "keep";
}

/**
 * Reads an SVG as strict XML 1.0 and removes each item that the allow-lists do not hold: an element with its content,
 * an attribute, a processing instruction other than the XML declaration, and a style element with unsafe CSS. Each
 * character that XML forbids becomes U+FFFD. A clean SVG comes out with the same bytes. A text that is not well-formed
 * XML rejects with E_INPUT: the sanitiser never repairs markup.
 */
export function sanitizeSvg(input: string): SanitizeResult {
  const warnings = new Set<string>();
  const svg = xmlSafe(input);
  if (svg !== input) warnings.add(FORBIDDEN_CHAR_WARNING);
  const edits: Edit[] = [];
  const stack: Open[] = [];
  const removedDepth = (): boolean => stack.some((open) => open.removed);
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
      if (!isDeclaration) {
        if (svg[stop] === "\r") stop++;
        if (svg[stop] === "\n") stop++;
        if (!removedDepth()) edits.push({ start: lt, end: stop });
        warnings.add(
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
      if (svg.slice(lt + 4, end).includes("--")) fail("a comment that holds --", lt);
      i = end + 3;
      continue;
    }
    if (svg.startsWith("<![CDATA[", lt)) {
      const end = svg.indexOf("]]>", lt + 9);
      if (end === -1) fail("a CDATA section with no end", lt);
      const top = stack[stack.length - 1];
      if (top === undefined) fail("a CDATA section outside the root element", lt);
      if (top.css !== undefined) top.css += svg.slice(lt + 9, end);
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
      if (svg[j] !== ">") fail(`the end tag of ${name[0]} has no >`, j);
      const open = stack.pop();
      if (open === undefined || open.name !== name[0]) fail(`the end tag of ${name[0]} closes no open element`, lt);
      if (open.css !== undefined && !open.removed && !cssSafe(open.css)) {
        open.removed = true;
        warnings.add("a style element that loads or runs content was removed");
      }
      if (open.removed && !removedDepth()) edits.push({ start: open.start, end: j + 1 });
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
      if (name[0] !== "svg") fail(`the root element is ${name[0]}, not svg`, lt);
    }
    const inRemoved = removedDepth();
    let removed = false;
    if (!inRemoved) {
      if (!(html ? XHTML_ELEMENTS : SVG_ELEMENTS).has(name[0])) {
        removed = true;
        warnings.add(
          name[0] === "image" ? "an image element that referenced a file was removed" : `an element ${name[0]} was removed`,
        );
      }
      const drops: Attr[] = [];
      for (const attr of removed ? [] : attrs) {
        const verdict = attributeVerdict(name[0], html, attr);
        if (verdict === "element") {
          removed = true;
          warnings.add(
            name[0] === "image" ? "an image element that referenced a file was removed" : `an element ${name[0]} that referenced a resource was removed`,
          );
          break;
        }
        if (verdict === "drop") {
          drops.push(attr);
          warnings.add(`an attribute ${attr.name} of ${name[0]} was removed`);
        }
      }
      if (removed && stack.length === 0) fail("the root element is not allowed", lt);
      if (!removed) for (const attr of drops) edits.push({ start: attr.start, end: attr.end });
    }
    const open: Open = { name: name[0], html, removed, start: lt };
    if (name[0] === "style" && !html) open.css = "";
    if (selfClose) {
      if (removed) edits.push({ start: lt, end });
      if (stack.length === 0) rootSeen = true;
    } else {
      stack.push(open);
    }
    i = end;
  }
  if (stack.length > 0) fail(`the element ${stack[stack.length - 1]!.name} has no end tag`, len);
  if (!rootSeen) fail("no root element", 0);
  if (edits.length === 0) return { svg, warnings: [...warnings] };
  edits.sort((a, b) => a.start - b.start);
  let out = "";
  let copied = 0;
  for (const edit of edits) {
    if (edit.start < copied) continue;
    out += svg.slice(copied, edit.start);
    copied = edit.end;
  }
  return { svg: out + svg.slice(copied), warnings: [...warnings] };
}
