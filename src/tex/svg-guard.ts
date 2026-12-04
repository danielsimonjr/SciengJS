import { RenderError } from "../errors.ts";

/**
 * The allow-list walk of the SVG that the TeX stage returns.
 *
 * A `\special{dvisvgm:raw ...}` (and `rawdef`, `rawput`, `color`) writes text into the SVG. The pgf driver writes its
 * drawing markup through the same specials, so the DVI cannot tell the driver from the author of the source. The walk
 * reads the whole SVG once, as XML, and accepts only the elements, the attributes and the values of this list. A tag
 * can span specials (the driver writes `<path d="`, the coordinates and `"/>` as three specials), so the walk reads the
 * whole document and not each special. Anything else rejects: the walk changes no byte.
 */

/** The SVG namespace. The root element must declare it. */
const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";

/** The elements that the converter and the pgf driver write. */
export const ALLOWED_ELEMENTS: ReadonlySet<string> = new Set([
  "svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "defs", "clipPath", "mask",
  "pattern", "symbol", "use", "marker", "linearGradient", "radialGradient", "stop", "animate", "animateTransform",
  "animateMotion",
]);

/** The attributes that an animation may change. No attribute that holds a reference or a script is on the list. */
const ANIMATABLE: ReadonlySet<string> = new Set([
  "d", "opacity", "fill-opacity", "stroke-opacity", "visibility", "stroke-width", "fill", "stroke", "viewBox",
  "stroke-dasharray", "stroke-dashoffset", "transform", "marker-start", "marker-end", "x", "y", "width", "height",
]);

/** The CSS properties of a `style` attribute. */
const STYLE_PROPERTIES: ReadonlySet<string> = new Set([
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin",
  "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset", "opacity", "visibility", "stop-color", "stop-opacity",
  "clip-rule", "clip-path", "mask",
]);

/** The attributes of the list. `href` and `xlink:href` take a local fragment only; `style` takes the properties above. */
export const ALLOWED_ATTRIBUTES: ReadonlySet<string> = new Set([
  "id", "transform", "d", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "width", "height",
  "points", "viewBox", "preserveAspectRatio", "overflow", "visibility", "opacity", "fill", "fill-opacity", "fill-rule",
  "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit",
  "stroke-dasharray", "stroke-dashoffset", "clip-path", "clip-rule", "clipPathUnits", "mask", "maskUnits",
  "maskContentUnits", "marker-start", "marker-mid", "marker-end", "markerUnits", "markerWidth", "markerHeight", "refX",
  "refY", "orient", "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform", "spreadMethod",
  "patternUnits", "patternContentUnits", "patternTransform", "style", "href", "xlink:href", "attributeName",
  "attributeType", "type", "from", "to", "by", "values", "keyTimes", "keySplines", "keyPoints", "calcMode", "begin",
  "dur", "end", "min", "max", "repeatCount", "repeatDur", "restart", "additive", "accumulate", "path", "rotate",
  // The metadata attributes of the pgf rdf library. A browser loads nothing for them.
  "about", "content", "datatype", "inlist", "prefix", "property", "rel", "resource", "rev", "typeof", "vocab",
]);

const fail = (code: "E_INPUT" | "E_UNSUPPORTED", what: string): RenderError =>
  new RenderError(
    code,
    `a \\special of the source writes ${what} into the SVG. The SVG of the TeX stage holds only drawing markup: see the TeX notes of the README.`,
  );

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Replaces the five XML entities and the character references of an attribute value. Any other entity rejects. */
function decode(value: string): string {
  return value.replace(/&([^;&]{0,12});?/g, (whole, body: string) => {
    if (!whole.endsWith(";")) throw fail("E_INPUT", "an ampersand that starts no entity");
    if (Object.hasOwn(ENTITIES, body)) return ENTITIES[body]!;
    const m = /^#(?:x([0-9A-Fa-f]{1,6})|([0-9]{1,7}))$/.exec(body);
    const code = m === null ? NaN : m[1] !== undefined ? parseInt(m[1], 16) : Number(m[2]);
    if (!Number.isInteger(code) || code > 0x10ffff) throw fail("E_INPUT", `the entity "&${body};"`);
    return String.fromCodePoint(code);
  });
}

/** True when each `url(` of a value names a local fragment. */
function localUrls(value: string): boolean {
  const re = /url\s*\(\s*(['"]?)/gi;
  for (let m = re.exec(value); m !== null; m = re.exec(value)) {
    if (value[m.index + m[0].length] !== "#") return false;
  }
  return true;
}

/** Checks a style attribute: each declaration names a property of the list. The caller has rejected escapes and comments. */
function checkStyle(value: string): void {
  for (const decl of value.split(";")) {
    if (decl.trim() === "") continue;
    const colon = decl.indexOf(":");
    const prop = (colon < 0 ? decl : decl.slice(0, colon)).trim().toLowerCase();
    if (colon < 0 || !STYLE_PROPERTIES.has(prop)) throw fail("E_UNSUPPORTED", `the style property "${prop}"`);
  }
  if (!localUrls(value)) throw fail("E_UNSUPPORTED", "a style attribute with a url() that is not a local fragment");
}

function checkAttribute(element: string, name: string, raw: string, depth: number): void {
  if (name === "xmlns") {
    if (depth === 0 && element === "svg" && raw === SVG_NS) return;
    throw fail("E_UNSUPPORTED", `the attribute xmlns="${raw.slice(0, 60)}"`);
  }
  if (name === "xmlns:xlink" && raw === XLINK_NS) return;
  if (!ALLOWED_ATTRIBUTES.has(name)) throw fail("E_UNSUPPORTED", `the attribute "${name}" on <${element}>`);
  const value = decode(raw);
  // The browser reads presentation values with its CSS parser, where an escape such as "u\72l(" is "url(". The pgf
  // driver writes no backslash and no comment in a value.
  if (/\\|\/\*/.test(value)) throw fail("E_UNSUPPORTED", `the attribute ${name} with a backslash or a CSS comment in its value`);
  if (name === "href" || name === "xlink:href") {
    if (!/^#[^\s#]*$/.test(value)) throw fail("E_UNSUPPORTED", `the attribute ${name} with a value that is not a local fragment (#id)`);
    return;
  }
  if (name === "style") return checkStyle(value);
  if (name === "attributeName" && !ANIMATABLE.has(value)) throw fail("E_UNSUPPORTED", `an animation with attributeName "${value.slice(0, 40)}"`);
  if (!localUrls(value)) throw fail("E_UNSUPPORTED", `the attribute ${name} with a url() that is not a local fragment`);
}

const isSpace = (c: string | undefined): boolean => c === " " || c === "\n" || c === "\t" || c === "\r";
const NAME = /[A-Za-z_][A-Za-z0-9_:.-]*/y;

/**
 * Reads the SVG that the DVI converter wrote and throws a RenderError at the first item that is not on the allow-list:
 * `E_UNSUPPORTED` for an element, an attribute or a value that the list does not hold, `E_INPUT` for markup that is
 * not well-formed (a comment, a declaration, text, a tag that does not close, an element that closes out of order).
 * The walk reads each character once.
 */
export function checkTexSvg(svg: string): void {
  const stack: string[] = [];
  let rootDone = false;
  let i = 0;
  const n = svg.length;
  while (i < n) {
    const c = svg[i]!;
    if (c !== "<") {
      if (!isSpace(c)) throw fail("E_INPUT", `text ("${svg.slice(i, i + 20)}") outside a tag`);
      i += 1;
      continue;
    }
    const next = svg[i + 1];
    if (next === "!" || next === "?") throw fail("E_INPUT", `the markup "${svg.slice(i, i + 12)}" (a comment, a declaration or an instruction)`);
    if (rootDone) throw fail("E_INPUT", "an element after the end of the root svg element");
    if (next === "/") {
      NAME.lastIndex = i + 2;
      const m = NAME.exec(svg);
      if (m === null) throw fail("E_INPUT", "a close tag with no name");
      let j = NAME.lastIndex;
      while (isSpace(svg[j])) j += 1;
      if (svg[j] !== ">") throw fail("E_INPUT", `a close tag </${m[0]} that does not end`);
      const open = stack.pop();
      if (open !== m[0]) throw fail("E_INPUT", `the close tag </${m[0]}> where ${open === undefined ? "no element is open" : `<${open}> is open`}`);
      if (stack.length === 0) rootDone = true;
      i = j + 1;
      continue;
    }
    NAME.lastIndex = i + 1;
    const m = NAME.exec(svg);
    if (m === null) throw fail("E_INPUT", `a tag with no name at "${svg.slice(i, i + 12)}"`);
    const element = m[0];
    if (!ALLOWED_ELEMENTS.has(element)) throw fail("E_UNSUPPORTED", `the element <${element}>`);
    if (stack.length === 0 && element !== "svg") throw fail("E_INPUT", `the element <${element}> where the root svg element must be`);
    let j = NAME.lastIndex;
    const seen = new Set<string>();
    for (;;) {
      const before = j;
      while (isSpace(svg[j])) j += 1;
      if (svg[j] === ">" || (svg[j] === "/" && svg[j + 1] === ">")) break;
      if (j >= n) throw fail("E_INPUT", `the tag <${element}> that does not end`);
      if (j === before) throw fail("E_INPUT", `an attribute with no space before it in the tag <${element}>`);
      NAME.lastIndex = j;
      const a = NAME.exec(svg);
      if (a === null) throw fail("E_INPUT", `the tag <${element}> with the text "${svg.slice(j, j + 12)}" where an attribute must be`);
      j = NAME.lastIndex;
      while (isSpace(svg[j])) j += 1;
      const quote = svg[j + 1 + countSpace(svg, j + 1)];
      if (svg[j] !== "=" || (quote !== '"' && quote !== "'")) throw fail("E_INPUT", `the attribute "${a[0]}" with no quoted value`);
      j += 1 + countSpace(svg, j + 1);
      const end = svg.indexOf(quote, j + 1);
      if (end < 0) throw fail("E_INPUT", `the tag <${element}> that does not end`);
      const raw = svg.slice(j + 1, end);
      if (raw.includes("<")) throw fail("E_INPUT", `the attribute "${a[0]}" with a less-than sign in its value`);
      if (seen.has(a[0])) throw fail("E_INPUT", `the attribute "${a[0]}" two times in one tag`);
      seen.add(a[0]);
      checkAttribute(element, a[0], raw, stack.length);
      j = end + 1;
    }
    if (svg[j] === "/") {
      if (stack.length === 0) rootDone = true;
      i = j + 2;
    } else {
      stack.push(element);
      i = j + 1;
    }
  }
  if (stack.length > 0) throw fail("E_INPUT", `the element <${stack[stack.length - 1]}> that does not close`);
  if (!rootDone) throw fail("E_INPUT", "no root svg element");
}

function countSpace(s: string, from: number): number {
  let k = from;
  while (isSpace(s[k])) k += 1;
  return k - from;
}
