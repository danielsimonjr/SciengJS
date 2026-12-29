/** The HTML to Markdown converter: parse5 parses the document, and the walk emits GitHub Flavored Markdown. */
import { addWarning } from "../diagnostics.ts";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { RenderError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { countRead, indexFrom } from "../scan-work.ts";
import { escapeXml, imageUrlAllowed, linkUrlAllowed, sanitizeSvg } from "../svg/safe.ts";

type Element = DefaultTreeAdapterMap["element"];
type Text = DefaultTreeAdapterMap["textNode"];
type Node = DefaultTreeAdapterMap["node"];

/** A file that the conversion writes next to the Markdown. */
export interface Asset {
  readonly name: string;
  readonly data: Uint8Array;
  readonly mediaType: string;
}

/** The options of one conversion. */
export interface ConvertOptions {
  /** The path prefix of each asset link, for example `assets/`. The default is empty. */
  readonly assetPrefix?: string;
  /** The asset counter of the whole conversion. A caller that also names assets passes its counter, so no two names are equal. */
  readonly counter?: AssetCounter;
}

/** The count of the assets that one conversion has named. The next asset is image-(count + 1). */
export interface AssetCounter {
  count: number;
}

/** The result of one conversion: the Markdown, the assets that it links, and the warnings of the assets and the URLs. */
export interface ConvertResult {
  readonly markdown: string;
  readonly assets: Asset[];
  readonly warnings: string[];
}

/** The state of one conversion: the footnote definitions, the assets and the link prefix. */
interface Context {
  readonly footnotes: string[];
  readonly assets: Asset[];
  readonly warnings: string[];
  /** The warnings that the page gives once, however many elements give them. */
  readonly once: Set<string>;
  readonly assetPrefix: string;
  readonly counter: AssetCounter;
  /** True while the walk is inside a table cell. */
  inCell: boolean;
  /** True while the walk is inside the text of a link. */
  inLink: boolean;
}

/** The warning of a link whose URL is not a fragment, a relative path, or an http, https or mailto URL. */
const LINK_WARNING = "a link with a URL that is not allowed is shown as its text";

/** The warning of an image whose URL is not a fragment, a relative path, an http or https URL, or an image data URL. */
const IMAGE_WARNING = "an image with a URL that is not allowed is shown as its alt text";

/**
 * The warning of a footnote whose text starts with a URL that the link rule refuses. A Markdown reader with no footnotes
 * reads `[^label]: text` as a link reference definition, with that URL as its destination.
 */
const FOOTNOTE_WARNING = "a footnote that starts with a URL that is not allowed is shown as text";

/**
 * The colon of an http, https or ftp URL. A GFM reader makes a link of such a URL in a text: the link rule refuses the ftp
 * scheme, and some readers put the characters after the URL in the link up to a space or a "<", a backslash and a
 * backtick too. So a text holds no such link.
 */
const URL_COLON = /(https?|ftp):(?=\/\/)/gi;

/** The dot after "www", which a GFM reader makes a link of in a text, as it does an http URL. */
const WWW_DOT = /(www)\./gi;

/**
 * The colon of "xmpp:". A GFM reader makes a link of "xmpp:" and an e-mail address in a text, and the link rule refuses
 * the xmpp scheme. Some readers find that link in the decoded text, so a backslash does not stop it. In a text, a zero
 * width space goes before the colon. A destination gives the colon a backslash, as it does the colon of an http URL.
 */
const XMPP_COLON = /(xmpp):/gi;

/** A zero width space as a character reference. It breaks a sequence that a reader finds in the decoded text. */
const ZERO_WIDTH_SPACE = "&#8203;";

/**
 * A sequence that a reader reads as markup only when it is in one run of text: the start of a URL that a GFM reader
 * makes a link of, and a character reference. `escapeText` escapes such a sequence in one text node. Elements of the
 * page, for example a comment or an empty span, can split it over two runs, and the join then makes it.
 */
const JOIN_SEQUENCE = /xmpp:|(?:https?|ftp):\/\/|www\.|&(?:#[0-9]+;|#[xX][0-9a-fA-F]+;|[A-Za-z][A-Za-z0-9]*;)/gi;

/** The longest start of a URL of JOIN_SEQUENCE, "https://", less one character. */
const URL_START_REACH = 7;

/** The backslash escape of a bracket. */
const BRACKET_ESCAPE = /\\([[\]])/g;

/** A backslash escape or a character reference, as a Markdown reader decodes them in a link destination. */
const DESTINATION_ESCAPE = /\\([!-/:-@[-`{-~])|&(?:#([0-9]{1,7})|#[xX]([0-9A-Fa-f]{1,6})|([A-Za-z][A-Za-z0-9]{0,31}));/g;

/** A backslash escape of an ASCII punctuation character, which a Markdown reader removes in a destination. */
const PUNCTUATION_ESCAPE = /\\([!-/:-@[-`{-~])/g;

/**
 * A character reference as a browser decodes it in an attribute. A numeric reference needs no ";". A name needs its
 * ";" here: the names that a browser decodes with no ";" give no ASCII character other than "&", "<", ">" and a quote,
 * so they cannot change the scheme of a URL.
 */
const ATTRIBUTE_REFERENCE = /&(?:#([0-9]+);?|#[xX]([0-9A-Fa-f]+);?|([A-Za-z][A-Za-z0-9]*);)/g;

/** The named character references that the converter writes, with their characters. */
const NAMED_REFERENCES: ReadonlyMap<string, string> = new Map([
  ["amp", "&"],
  ["quot", '"'],
]);

/**
 * A character of a destination that a Markdown reader decodes: a backslash, which starts an escape, or an ampersand,
 * which starts a character reference. Some readers leave a reference in the HTML that they write, and the browser then
 * decodes it.
 */
const DECODED = /[\\&]/g;

/**
 * A character that a destination holds percent-encoded: a control character, a white space character, "<" or ">". A
 * destination with no angle brackets cannot hold a control character or a space, and some readers remove each white
 * space character at the edges of a destination. A browser percent-encodes each of these characters in a URL.
 */
const ENCODED = /[\s\u0000-\u001f\u007f<>]/g;

/**
 * A character that a destination holds with a backslash: a paren, a bracket, a backtick or a "~". Some readers do not
 * read a link that holds an image with a bracket or a backtick in its destination. When a reader does not read a link,
 * a "~" of its text can start a GFM strikethrough that ends in a later code span.
 */
const DESTINATION_MARK = /[()[\]`~]/g;

/**
 * A character of a code that no code span holds: a backtick, or a "[" after a backslash or a "]" and before a "^". Each
 * footnote label of the output starts with "^". Some readers find the footnote references of a text before its code
 * spans. Such a reader reads the text from a "[" before a code span up to the "]" after "\[^label" or "][^label" as
 * one reference, and does not see the start of the code span.
 */
const CODE_BREAK = /(`|(?<=[\\\]])\[(?=\^))/;

/** The block type of a scieng page block when the page does not name it. */
const RAW_HTML = "raw-html";

/** Elements that the walk drops with their content. */
const SKIP = new Set(["script", "style", "head", "template", "title", "noscript", "meta", "link"]);

/** Elements that flow inside a paragraph. Any other element starts a block. */
const INLINE = new Set([
  "a", "abbr", "b", "br", "cite", "code", "del", "em", "i", "img", "input", "ins", "kbd",
  "mark", "q", "s", "small", "span", "strong", "sub", "sup", "time", "u", "math", "svg",
]);

/** An ampersand that starts an entity form: a named, decimal or hexadecimal character reference. */
const ENTITY_START = /&(?=#[0-9]+;|#[xX][0-9a-fA-F]+;|[A-Za-z][A-Za-z0-9]*;)/g;

/** A line start that Markdown reads as a block marker: a list item, a heading, a quote or a setext underline. */
const BLOCK_START = /^( *)([0-9]{1,9}(?=[.)])|[-+=#>])/;

/** The fence info text of a data-scieng-type. Any other value falls back to the inferred type. */
const BLOCK_TYPE = /^[A-Za-z0-9_+-]+$/;

/**
 * The fence language of a code block: letters, digits, `_`, `+`, `.`, `#` and `-`. A backtick or a line ending in the
 * info string breaks the fence, so the converter drops any other language.
 */
const CODE_LANGUAGE = /^[A-Za-z0-9_+.#-]+$/;

function isElement(node: Node): node is Element {
  return (node as Element).tagName !== undefined;
}

function isText(node: Node): node is Text {
  return node.nodeName === "#text";
}

function attr(el: Element, name: string): string | undefined {
  const attrs = el.attrs;
  for (let i = 0; i < attrs.length; i++) {
    if (attrs[i]!.name === name) return attrs[i]!.value;
  }
  return undefined;
}

function hasClass(el: Element, name: string): boolean {
  const cls = attr(el, "class");
  if (cls === undefined || cls === "") return false;
  if (cls === name) return true;
  if (!cls.includes(name)) return false;
  return cls.split(/\s+/).includes(name);
}

/**
 * The element descendants of a node, in document order. One walk with an explicit stack pushes into one array, so the
 * work is linear in the count of nodes and no call stack grows with the depth.
 */
function descendants(node: Node): Element[] {
  const out: Element[] = [];
  const stack: Node[] = "childNodes" in node ? [...node.childNodes].reverse() : [];
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    if (!isElement(next)) continue;
    out.push(next);
    for (let i = next.childNodes.length - 1; i >= 0; i -= 1) stack.push(next.childNodes[i]!);
  }
  return out;
}

/** Elements that hold no content, and elements that the parser closes when a sibling starts. They add no level. */
const NO_LEVEL = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr", "keygen",
  "p", "li", "dt", "dd", "option", "optgroup", "tr", "td", "th", "thead", "tbody", "tfoot", "colgroup", "caption",
  "rb", "rt", "rtc", "rp", "html", "head", "body",
]);

/** Elements whose content the parser reads as text up to their end tag. */
const RAW_TEXT = new Set(["script", "style", "textarea", "title", "xmp", "iframe", "noembed", "noframes", "noscript"]);

/** ASCII lookup table for HTML tag continuation characters `[A-Za-z0-9-]`. */
const TAG_CHAR_CONT = new Uint8Array(128);
for (let c = 65; c <= 90; c++) TAG_CHAR_CONT[c] = 1;
for (let c = 97; c <= 122; c++) TAG_CHAR_CONT[c] = 1;
for (let c = 48; c <= 57; c++) TAG_CHAR_CONT[c] = 1;
TAG_CHAR_CONT[45] = 1;

/**
 * Rejects with E_LIMIT, before the HTML parser runs, a page whose open tags can nest deeper than MAX_NESTING levels.
 * The parser itself takes a time that grows with the square of the depth, so this scan reads each character once.
 * Each start tag of an element that adds a level counts one, and each end tag of an element of that name that is open
 * takes one away. The count is an upper bound of the depth of the parsed tree, without the elements that the parser
 * closes by itself. checkHtmlDepth then checks the exact depth of the tree.
 */
export function prescanHtmlDepth(html: string): void {
  const len = html.length;
  const open = new Map<string, number>();
  const tagCache: (string | undefined)[] = new Array<string | undefined>(64);
  let lower: string | undefined;
  let depth = 0;
  let at = 0;
  for (;;) {
    const lt = html.indexOf("<", at);
    if (lt < 0) {
      countRead(at, len);
      return;
    }
    const c1 = lt + 1 < len ? html.charCodeAt(lt + 1) : -1;
    if (c1 === 33 && lt + 3 < len && html.charCodeAt(lt + 2) === 45 && html.charCodeAt(lt + 3) === 45) {
      const end = html.indexOf("-->", lt + 4);
      if (end < 0) {
        countRead(at, len);
        return;
      }
      countRead(at, end + 3);
      at = end + 3;
      continue;
    }
    const closing = c1 === 47;
    const nameStart = closing ? lt + 2 : lt + 1;
    if (nameStart >= len) {
      countRead(at, len);
      return;
    }
    const first = html.charCodeAt(nameStart);
    if (!((first >= 97 && first <= 122) || (first >= 65 && first <= 90))) {
      countRead(at, lt + 1);
      at = lt + 1;
      continue;
    }
    let hasUpper = first <= 90;
    let hash = first;
    let nameEnd = nameStart + 1;
    while (nameEnd < len) {
      const c = html.charCodeAt(nameEnd);
      if (c >= 128 || TAG_CHAR_CONT[c] === 0) break;
      if (c <= 90 && c >= 65) hasUpper = true;
      hash = ((hash << 5) - hash + c) | 0;
      nameEnd += 1;
    }
    const gt = html.indexOf(">", nameEnd);
    if (gt < 0) {
      countRead(at, len);
      return;
    }
    countRead(at, gt + 1);
    at = gt + 1;
    let name: string;
    const nameLen = nameEnd - nameStart;
    if (!hasUpper && nameLen <= 16) {
      const slot = hash & 63;
      const cached = tagCache[slot];
      if (cached !== undefined && cached.length === nameLen && cached.charCodeAt(0) === first && html.startsWith(cached, nameStart)) {
        name = cached;
      } else {
        name = html.slice(nameStart, nameEnd);
        tagCache[slot] = name;
      }
    } else {
      const raw = html.slice(nameStart, nameEnd);
      name = hasUpper ? raw.toLowerCase() : raw;
    }
    if (closing) {
      if (depth > 0) {
        const n = open.get(name) ?? 0;
        if (n > 0) {
          open.set(name, n - 1);
          depth -= 1;
        }
      }
      continue;
    }
    if (RAW_TEXT.has(name)) {
      lower ??= html.toLowerCase();
      const end = indexFrom(lower, `</${name}`, at);
      if (end < 0) return;
      at = end;
      continue;
    }
    if (NO_LEVEL.has(name) || html.charCodeAt(gt - 1) === 47) continue;
    open.set(name, (open.get(name) ?? 0) + 1);
    depth += 1;
    if (depth > MAX_NESTING) throw nestingError("page");
  }
}

/** The elements that the HTML parser adds to each document. They do not count as a level of the page. */
const IMPLIED = new Set(["html", "head", "body"]);

/**
 * Rejects with E_LIMIT a page whose elements nest deeper than MAX_NESTING levels. The walks of the converter recurse
 * on the tree, so the check reads each node once, with an explicit stack, before any walk runs.
 */
export function checkHtmlDepth(root: Node, warnings?: string[]): void {
  const omitted = { title: 0, style: 0, script: 0 };
  const stack: { node: Node; depth: number }[] = [{ node: root, depth: 0 }];
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    const { node, depth } = next;
    if (!("childNodes" in node)) continue;
    for (const child of node.childNodes) {
      if (!isElement(child)) continue;
      const tag = child.tagName;
      if (child.namespaceURI === XHTML_NS && (tag === "title" || tag === "style" || tag === "script")) omitted[tag]++;
      const level = IMPLIED.has(child.tagName) ? depth : depth + 1;
      if (level > MAX_NESTING) throw nestingError("page");
      stack.push({ node: child, depth: level });
    }
  }
  for (const [tag, count] of Object.entries(omitted)) {
    const name = tag === "script" ? "script without execution" : tag;
    if (count > 0) warnings?.push(`the reader ignores ${name} (${count} in the file)`);
  }
}

/**
 * The length of the longest run of backticks in a text, or 0 when it has none. One pass keeps the stack flat: a spread
 * of one value for each run into Math.max overflows the stack when a text has many runs.
 */
function longestBacktickRun(text: string): number {
  let longest = 0;
  for (const run of text.matchAll(/`+/g)) longest = Math.max(longest, run[0].length);
  return longest;
}

/**
 * A fenced block. The fence is longer than any backtick run in the content. Each carriage return becomes a line feed: a
 * reader ends a line at a carriage return, and a list or a quote indents each line that the converter splits.
 */
function fenced(content: string, language: string): string {
  const flat = content.replace(/\r\n?/g, "\n");
  const fence = "`".repeat(Math.max(3, longestBacktickRun(flat) + 1));
  return `${fence}${language}\n${flat}\n${fence}`;
}

/** The block type of a scieng block, from its markup, when the page does not name the type. */
function inferBlockType(el: Element): string {
  for (const inner of descendants(el)) {
    if (inner.tagName === "pre" && hasClass(inner, "mermaid")) {
      return "mermaid";
    }
    const id = attr(inner, "id") ?? "";
    if (inner.tagName === "div" && /^dot-\d+$/.test(id)) {
      return "dot";
    }
    if (hasClass(inner, "latex-block")) {
      return "latex";
    }
    if (inner.tagName === "div" && (/^plotly-\d+$/.test(id) || hasClass(inner, "plotly-static"))) {
      return "plotly";
    }
    if (hasClass(inner, "wavedrom-block")) {
      return "wavedrom";
    }
  }
  return RAW_HTML;
}

/** True for an element that the walk drops with its content, or a scieng block whose markup the walk does not read. */
export function isDropped(el: Element): boolean {
  return SKIP.has(el.tagName) || isSciengBlock(el);
}

/** True for a scieng page block: a div with the source attribute. */
function isSciengBlock(el: Element): boolean {
  return el.tagName === "div" && attr(el, "data-scieng-source") !== undefined;
}

/** The fenced block of a scieng block. Its markup is not read. The fence language is the block type. */
function sciengFence(el: Element): string {
  const named = attr(el, "data-scieng-type");
  const type = named !== undefined && BLOCK_TYPE.test(named) ? named : inferBlockType(el);
  const language = type === RAW_HTML ? "html" : type;
  return fenced(attr(el, "data-scieng-source") ?? "", language);
}

/** The TeX of a math element, from its annotation of type application/x-tex. */
function texOf(el: Element): string | undefined {
  const annotation = descendants(el).find(
    (d) => d.tagName === "annotation" && attr(d, "encoding") === "application/x-tex",
  );
  return annotation === undefined ? undefined : rawText(annotation).trim();
}

function isDisplayMath(node: Node): node is Element {
  return isElement(node) && node.tagName === "math" && attr(node, "display") === "block";
}

const SVG_NS = "http://www.w3.org/2000/svg";
const XHTML_NS = "http://www.w3.org/1999/xhtml";
const XLINK_NS = "http://www.w3.org/1999/xlink";

/** A name that the XML reader of the SVG sanitiser permits. */
const XML_NAME = /^[A-Za-z_][A-Za-z0-9._:-]*$/;

/**
 * Writes an inline svg element as XML. Each text and each attribute value is escaped, and an element with no content ends
 * with "/>". Each comment goes. An HTML parser ignores the namespace attributes of the source, so they go too: the root
 * gets the SVG namespace, the first XHTML element of a branch gets the XHTML namespace, and the root declares the xlink
 * prefix when an attribute uses it. An element or an attribute with a name that XML does not permit goes, with a warning.
 */
function svgXml(root: Element, warnings: Set<string>): string {
  let xlink = false;
  const attributes = (el: Element): string => {
    let out = "";
    for (const a of el.attrs) {
      const name = a.prefix ? `${a.prefix}:${a.name}` : a.name;
      if (a.prefix === "xmlns" || name === "xmlns") continue;
      if (!XML_NAME.test(name)) {
        warnings.add("an attribute with a name that XML does not permit was removed");
        continue;
      }
      if (a.prefix === "xlink") xlink = true;
      out += ` ${name}="${escapeXml(a.value)}"`;
    }
    return out;
  };
  const content = (el: Element): string => {
    let out = "";
    for (const node of el.childNodes) {
      if (isText(node)) out += escapeXml(node.value);
      else if (isElement(node)) out += element(node, el.namespaceURI);
    }
    return out;
  };
  const element = (el: Element, parentNamespace: string): string => {
    if (!XML_NAME.test(el.tagName)) {
      warnings.add("an element with a name that XML does not permit was removed");
      return "";
    }
    const namespace = el.namespaceURI === XHTML_NS && parentNamespace !== XHTML_NS ? ` xmlns="${XHTML_NS}"` : "";
    const start = `<${el.tagName}${namespace}${attributes(el)}`;
    const inner = content(el);
    return inner === "" ? `${start}/>` : `${start}>${inner}</${el.tagName}>`;
  };
  const rootAttributes = attributes(root);
  const inner = content(root);
  const start = `<svg xmlns="${SVG_NS}"${xlink ? ` xmlns:xlink="${XLINK_NS}"` : ""}${rootAttributes}`;
  return inner === "" ? `${start}/>` : `${start}>${inner}</svg>`;
}

/**
 * Writes an inline svg as an asset file and gives its image link. The svg goes through the SVG sanitiser, and each
 * warning names the asset. An svg that the sanitiser rejects gives no asset and a warning.
 */
function svgAsset(el: Element, ctx: Context): string {
  const name = `image-${ctx.counter.count + 1}.svg`;
  const warnings = new Set<string>();
  let svg: string;
  try {
    const result = sanitizeSvg(svgXml(el, warnings));
    svg = result.svg;
    for (const warning of result.warnings) warnings.add(warning);
  } catch (err) {
    if (!(err instanceof RenderError)) throw err;
    addWarning(ctx.warnings, `an inline svg is not written: ${err.message}`);
    return "";
  }
  ctx.counter.count += 1;
  for (const warning of warnings) addWarning(ctx.warnings, `${name}: ${warning}`);
  ctx.assets.push({ name, data: new TextEncoder().encode(svg), mediaType: "image/svg+xml" });
  return `![](${ctx.assetPrefix}${name})`;
}

/**
 * Per-character bitmask for `escapeText`:
 * 1 = Markdown special (`\*_`[]<>|~$`), 2 = `&`, 4 = `:`, 8 = `.`.
 */
const ESCAPE_FLAG = new Uint8Array(128);
for (const ch of "\\*_`[]<>|~$") ESCAPE_FLAG[ch.charCodeAt(0)] = 1;
ESCAPE_FLAG[38] = 2;
ESCAPE_FLAG[58] = 4;
ESCAPE_FLAG[46] = 8;

const MULTI_SPACE = /\s+/g;

/** Collapses whitespace runs to a single space, returning `s` directly when it already has no collapsible runs. */
function collapseSpace(s: string): string {
  let prevSpace = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 32) {
      if (prevSpace) return s.replace(MULTI_SPACE, " ");
      prevSpace = true;
    } else if ((c <= 13 && c >= 9) || c >= 128) {
      return s.replace(MULTI_SPACE, " ");
    } else {
      prevSpace = false;
    }
  }
  return s;
}

/**
 * Escapes a text for Markdown: each special character, each `&` that starts a reference, the colon of an http, https or
 * ftp URL and the dot after "www". A zero width space goes before the colon of "xmpp:".
 */
function escapeText(value: string): string {
  const len = value.length;
  let flags = 0;
  let firstSpecial = -1;
  for (let i = 0; i < len; i++) {
    const c = value.charCodeAt(i);
    if (c >= 128) continue;
    const f = ESCAPE_FLAG[c]!;
    if (f === 0) continue;
    if (f === 1) {
      if (firstSpecial === -1) firstSpecial = i;
      flags |= 1;
    } else if (f === 2) {
      flags |= 2;
    } else if (f === 4) {
      if (i + 2 < len && value.charCodeAt(i + 1) === 47 && value.charCodeAt(i + 2) === 47) flags |= 4;
      if (i >= 4 && (value.charCodeAt(i - 1) | 32) === 112) flags |= 16;
    } else if (i >= 3 && (value.charCodeAt(i - 1) | 32) === 119) {
      flags |= 8;
    }
  }
  if (flags === 0) return value;
  let out = value;
  if ((flags & 1) !== 0) {
    let res = "";
    let run = 0;
    for (let i = firstSpecial; i < len; i++) {
      const c = out.charCodeAt(i);
      if (c < 128 && ESCAPE_FLAG[c] === 1) {
        res += out.slice(run, i) + "\\" + out[i]!;
        run = i + 1;
      }
    }
    out = res + out.slice(run);
  }
  if ((flags & 2) !== 0) out = out.replace(ENTITY_START, "\\&");
  if ((flags & 4) !== 0) out = out.replace(URL_COLON, "$1\\:");
  if ((flags & 8) !== 0) out = out.replace(WWW_DOT, "$1\\.");
  if ((flags & 16) !== 0) out = out.replace(XMPP_COLON, `$1${ZERO_WIDTH_SPACE}:`);
  return out;
}

/**
 * Writes each escaped bracket of an escaped text as a character reference. Some Markdown readers remove the backslash
 * before a bracket in the text of a link or an image and then read that text again, so an escaped bracket can start a
 * link there. In the output of `escapeText`, a backslash before a bracket is always the escape of that bracket.
 */
function bracketReferences(text: string): string {
  if (!text.includes("\\[") && !text.includes("\\]")) return text;
  return text.replace(BRACKET_ESCAPE, (_all, bracket: string) => (bracket === "[" ? "&#91;" : "&#93;"));
}

/** Escapes a text of the page. In the text of a link, each bracket is a character reference. */
function escapePageText(value: string, ctx: Context): string {
  const text = escapeText(value);
  return ctx.inLink ? bracketReferences(text) : text;
}

function escapeOneLineStart(line: string): string {
  let i = 0;
  const len = line.length;
  while (i < len && line.charCodeAt(i) === 32) i += 1;
  if (i >= len) return line;
  const c = line.charCodeAt(i);
  if (!((c >= 48 && c <= 57) || c === 45 || c === 43 || c === 61 || c === 35 || c === 62)) return line;
  return line.replace(BLOCK_START, (_m, sp: string, mark: string) =>
    mark.charCodeAt(0) >= 48 && mark.charCodeAt(0) <= 57 ? `${sp}${mark}\\` : `${sp}\\${mark}`,
  );
}

/**
 * Escapes the block marker at the start of each line of a run of inline Markdown.
 * A line starts at the start of the run and after each hard break. The spaces at a line start are removed.
 * A line that starts with a code span starts with a backtick, so the escape never changes code.
 */
function escapeLineStarts(text: string): string {
  if (!text.includes("\\\n")) return escapeOneLineStart(text);
  const lines = text.split("\\\n");
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]!;
    if (i > 0 && line.charCodeAt(0) === 32) {
      let s = 1;
      while (s < line.length && line.charCodeAt(s) === 32) s += 1;
      line = line.slice(s);
    }
    lines[i] = escapeOneLineStart(line);
  }
  return lines.join("\\\n");
}

/** Inline Markdown of a run that forms one block: a paragraph, a list item or a footnote. */
function blockText(nodes: readonly Node[], ctx: Context): string {
  return escapeLineStarts(inline(nodes, ctx).trim());
}

/**
 * A link destination. Each character of ENCODED is percent-encoded, each backslash becomes `\\`, each ampersand becomes
 * `&amp;`, and each character of DESTINATION_MARK, the colon of an http, https, ftp or xmpp URL and the dot after "www"
 * get a backslash, so a Markdown reader decodes the URL that the check read. Some readers do not read some links. The
 * text of such a link then holds no angle bracket, which can start an element, and no URL, which a GFM reader makes a
 * link of. An empty destination is `<>`. In a table cell, each "|" gets a backslash: a GFM reader cuts a row at each
 * "|" with no backslash, and then removes the backslash.
 */
function destination(url: string, inCell: boolean): string {
  if (url === "") return "<>";
  let flat = url;
  if (ENCODED.test(flat)) {
    ENCODED.lastIndex = 0;
    flat = flat.replace(ENCODED, (c) => encodeURIComponent(c));
  }
  if (flat.includes("\\") || flat.includes("&")) {
    flat = flat.replace(DECODED, (c) => (c === "&" ? "&amp;" : "\\\\"));
  }
  if (DESTINATION_MARK.test(flat)) {
    DESTINATION_MARK.lastIndex = 0;
    flat = flat.replace(DESTINATION_MARK, "\\$&");
  }
  if (flat.includes(":")) {
    flat = flat.replace(XMPP_COLON, "$1\\:").replace(URL_COLON, "$1\\:");
  }
  if (flat.includes(".")) {
    flat = flat.replace(WWW_DOT, "$1\\.");
  }
  return inCell && flat.includes("|") ? flat.replace(/\|/g, "\\|") : flat;
}

/** Emphasis around a text. The spaces at the edges of the text move outside the markers. */
function emphasis(text: string, marker: string): string {
  const inner = text.trim();
  if (inner === "") {
    return "";
  }
  const c0 = text.charCodeAt(0);
  const cLast = text.charCodeAt(text.length - 1);
  const lead = c0 === 32 || (c0 >= 9 && c0 <= 13) || (c0 >= 128 && /^\s/.test(text)) ? " " : "";
  const trail = cLast === 32 || (cLast >= 9 && cLast <= 13) || (cLast >= 128 && /\s$/.test(text)) ? " " : "";
  return `${lead}${marker}${inner}${marker}${trail}`;
}

/**
 * Inline code. No code span holds a character of CODE_BREAK: each such character of the code is an escaped character
 * between two code spans, as `escapePageText` writes it. Some Markdown readers do not read a code span with a backtick
 * in it as one span, and the markup in it then takes effect. In a table cell, each "|" after an even count of
 * backslashes gets a backslash, so a GFM reader does not cut the row there.
 */
function codeSpan(raw: string, ctx: Context): string {
  let text = raw.includes("\n") || raw.includes("\r") ? raw.replace(/\r\n?|\n/g, " ") : raw;
  if (ctx.inCell && text.includes("|")) {
    text = cellPipes(text);
  }
  if (!text.includes("`") && !text.includes("[^")) {
    return codePiece(text);
  }
  const backtick = escapePageText("`", ctx);
  const bracket = escapePageText("[", ctx);
  // The split gives a piece of code at each even index and a character of CODE_BREAK at each odd index.
  return text
    .split(CODE_BREAK)
    .map((piece, i) => (i % 2 === 0 ? codePiece(piece) : piece === "`" ? backtick : bracket))
    .join("");
}

/**
 * One code span, with a one-backtick fence. A code that ends with a backslash, or that starts and ends with a space,
 * gets a space at each edge: a reader removes one space at each edge, and a backslash before the fence can hide it.
 */
function codePiece(text: string): string {
  if (text === "") {
    return "";
  }
  const last = text.charCodeAt(text.length - 1);
  if (last !== 92 && last !== 32) {
    return `\`${text}\``;
  }
  const allSpace = /^ +$/.test(text);
  const pad = !allSpace && (last === 92 || (text.charCodeAt(0) === 32 && last === 32));
  return pad ? `\` ${text} \`` : `\`${text}\``;
}

/**
 * A text of a table cell with a backslash before each "|" that comes after an even count of backslashes. A GFM reader
 * cuts a row at such a "|", also in a code span or a formula, and it then removes the backslash of an escaped "|".
 */
function cellPipes(text: string): string {
  return text.replace(/\\*\|/g, (run) => (run.length % 2 === 1 ? `\\${run}` : run));
}

/** The text of a node with no escape, for code. */
function rawText(node: Node): string {
  if (isText(node)) {
    return node.value;
  }
  if ("childNodes" in node) {
    const children = node.childNodes;
    if (children.length === 0) return "";
    if (children.length === 1) return rawText(children[0]!);
    let out = "";
    for (let i = 0; i < children.length; i++) out += rawText(children[i]!);
    return out;
  }
  return "";
}

/** Adds a warning that the page gives once. */
function warnOnce(ctx: Context, warning: string): void {
  if (ctx.once.has(warning)) return;
  ctx.once.add(warning);
  addWarning(ctx.warnings, warning);
}

/**
 * The label of a footnote, from the text after "fn" in its id. The label is escaped, so it cannot end the reference, and
 * it is on one line.
 */
function footnoteLabel(text: string): string {
  return escapeText(text.replace(/^-/, "").replace(/\s+/g, " "));
}

/** True when a run of Markdown ends with the character `mark` and no backslash escapes it. */
function endsWithMark(text: string, mark: string): boolean {
  if (!text.endsWith(mark)) return false;
  let slashes = 0;
  for (let i = text.length - 2; i >= 0 && text[i] === "\\"; i -= 1) slashes += 1;
  return slashes % 2 === 0;
}

/**
 * Two runs of inline Markdown, with each sequence of JOIN_SEQUENCE that their join makes escaped as `escapeText`
 * escapes it in one text: the colon of a URL, the dot after "www" and the "&" of a reference get a backslash, and a zero
 * width space goes in "xmpp:". A sequence that is in one run is not changed. An "&" that a backslash escapes starts no
 * reference.
 */
function isJoinLeftCode(c: number): boolean {
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 38 || c === 35 || c === 58 || c === 47;
}

function isJoinRightCode(c: number): boolean {
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 35 || c === 59 || c === 58 || c === 47 || c === 46;
}

function escapedAcross(out: string, part: string): [string, string] {
  if (!isJoinLeftCode(out.charCodeAt(out.length - 1)) || !isJoinRightCode(part.charCodeAt(0))) {
    return [out, part];
  }
  const text = out + part;
  // A reference can be long, so the search starts at the last "&" of the first run when a reference can follow it.
  const amp = out.lastIndexOf("&");
  const referenceStart = amp !== -1 && /^&[#A-Za-z0-9]*$/.test(out.slice(amp)) ? amp : out.length;
  const from = Math.max(0, Math.min(out.length - URL_START_REACH, referenceStart));
  for (const match of text.slice(from).matchAll(JOIN_SEQUENCE)) {
    const at = from + match.index;
    if (at >= out.length || at + match[0].length <= out.length) continue;
    // Two matches do not overlap, so this match is the only one that holds the join.
    if (match[0][0] === "&") {
      return endsWithMark(text.slice(0, at + 1), "&") ? [`${out.slice(0, at)}\\${out.slice(at)}`, part] : [out, part];
    }
    // A backslash does not stop the link of "xmpp:" (see XMPP_COLON), so a zero width space goes at the join.
    if (/^xmpp/i.test(match[0])) return [`${out}${ZERO_WIDTH_SPACE}`, part];
    const mark = at + match[0].search(/[:.]/);
    if (mark < out.length) return [`${out.slice(0, mark)}\\${out.slice(mark)}`, part];
    return [out, `${part.slice(0, mark - out.length)}\\${part.slice(mark - out.length)}`];
  }
  return [out, part];
}

/**
 * Joins two runs of inline Markdown. First, each sequence that the join makes gets the escape of `escapedAcross`. A
 * Markdown reader reads a "]" of a footnote reference with the next character: a "(" starts an inline link, a ":" at
 * the start of a paragraph starts a link reference definition, and a "[" starts a full reference link. So a "(" or a
 * ":" right after a "]" gets a backslash, and a "[" right after an unescaped "]" gets a space. A "!" right before a "["
 * makes an image of a link, so the "!" gets a backslash. Two code spans that touch make one run of backticks, so a zero
 * width space goes between them.
 */
function joined(first: string, second: string): string {
  if (first === "") return second;
  if (second === "") return first;
  let out = first;
  let part = second;
  let left = out.charCodeAt(out.length - 1);
  let right = part.charCodeAt(0);
  if (isJoinLeftCode(left) && isJoinRightCode(right)) {
    [out, part] = escapedAcross(out, part);
    left = out.charCodeAt(out.length - 1);
    right = part.charCodeAt(0);
  }
  if (left === 93) {
    if (right === 40 || right === 58) return `${out}\\${part}`;
    if (right === 91 && endsWithMark(out, "]")) return `${out} ${part}`;
  } else if (left === 33) {
    if (right === 91) return `${out.slice(0, -1)}\\!${part}`;
  } else if (left === 96) {
    if (right === 96 && endsWithMark(out, "`")) return `${out}&#8203;${part}`;
  }
  return out + part;
}

/** Inline Markdown for a run of nodes. The runs are joined by `joined`. */
function inline(nodes: readonly Node[], ctx: Context): string {
  const n = nodes.length;
  if (n === 0) return "";
  if (n === 1) {
    const node = nodes[0]!;
    if (isText(node)) return escapePageText(collapseSpace(node.value), ctx);
    if (isElement(node)) return inlineElement(node, ctx);
    return "";
  }
  let out = "";
  for (let i = 0; i < n; i++) {
    const node = nodes[i]!;
    const part = isText(node)
      ? escapePageText(collapseSpace(node.value), ctx)
      : isElement(node)
        ? inlineElement(node, ctx)
        : "";
    out = joined(out, part);
  }
  return out;
}

/**
 * The text of a link destination as a Markdown reader decodes it: each backslash escape and each character reference.
 * Undefined for a named reference other than `&amp;` and `&quot;`. The converter writes only these two names, and
 * another name can come only from the text of a code span. The check does not know the character of that name, so it
 * refuses the word.
 */
function decodedDestination(word: string): string | undefined {
  let known = true;
  const url = word.replace(DESTINATION_ESCAPE, (all, mark?: string, decimal?: string, hex?: string, name?: string) => {
    if (mark !== undefined) return mark;
    if (name !== undefined) {
      const named = NAMED_REFERENCES.get(name);
      known &&= named !== undefined;
      return named ?? all;
    }
    return referenceChar(decimal !== undefined ? Number(decimal) : Number.parseInt(hex!, 16));
  });
  return known ? url : undefined;
}

/** The code point of a numeric character reference, or U+FFFD for a code that is not a character. */
function referenceChar(code: number): string {
  return code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? "\ufffd" : String.fromCodePoint(code);
}

/**
 * The URL of a link destination as some readers give it to a browser: they remove each backslash escape, write the
 * character references into the HTML attribute, and the browser then decodes them. Undefined for a reference with a
 * name other than `&amp;` and `&quot;`: the browser knows many more names, and the check does not know their characters.
 */
function attributeDestination(word: string): string | undefined {
  let known = true;
  const url = word.replace(PUNCTUATION_ESCAPE, "$1").replace(ATTRIBUTE_REFERENCE, (all, decimal?: string, hex?: string, name?: string) => {
    if (name !== undefined) {
      const named = NAMED_REFERENCES.get(name);
      known &&= named !== undefined;
      return named ?? all;
    }
    return referenceChar(decimal !== undefined ? Number(decimal) : Number.parseInt(hex!, 16));
  });
  return known ? url : undefined;
}

/**
 * True when a Markdown reader with no footnotes reads no refused link in `[^label]: text`. Such a reader reads the first
 * word of the text as a link destination when the rest of its line is empty or starts a title. The word ends at a space,
 * a tab or a line ending: some readers end it at another control character or at a Unicode space, and the longer word
 * holds each of those. The check decodes the word in two ways: as a CommonMark reader decodes it, and as a reader that
 * leaves the references to the browser decodes it. The link rule must allow both URLs. A word that starts with "<" is
 * refused.
 */
function definitionAllowed(text: string): boolean {
  const line = text.split("\n", 1)[0]!;
  const word = /^[^\t\n\v\f\r ]*/.exec(line)![0];
  if (word === "" || !/^[ \t]*(?:$|["'(])/.test(line.slice(word.length))) return true;
  if (word.startsWith("<")) return false;
  const read = decodedDestination(word);
  const attribute = attributeDestination(word);
  return read !== undefined && attribute !== undefined && linkUrlAllowed(read) && linkUrlAllowed(attribute);
}

/** The text of one line of TeX with no comment: a comment starts at a "%" after an even count of backslashes. */
function withoutComment(line: string): string {
  const match = /(?:^|[^\\])(?:\\\\)*%/.exec(line);
  return match === null ? line : line.slice(0, match.index + match[0].length - 1);
}

/**
 * The TeX of a formula with each bracket that has no partner in the formula as `\\lbrack` or `\\rbrack`, which TeX reads
 * as the same bracket. A bracket after an odd count of backslashes is not a bracket for a Markdown reader. Some readers
 * read the text from a "[" up to the next "]" as one part of a link text, and that part can then end in a code span.
 */
function balancedBrackets(tex: string): string {
  const open: number[] = [];
  const lone = new Set<number>();
  for (const match of tex.matchAll(/\\*[[\]]/g)) {
    if (match[0].length % 2 === 0) continue;
    const at = match.index + match[0].length - 1;
    if (tex[at] === "[") open.push(at);
    else if (open.pop() === undefined) lone.add(at);
  }
  for (const at of open) lone.add(at);
  return tex.replace(/[[\]]/g, (c, at: number) => (lone.has(at) ? (c === "[" ? "\\lbrack " : "\\rbrack ") : c));
}

/** The TeX of a formula on one line, with no TeX comment. */
function texLine(tex: string): string {
  return tex.split(/\r\n?|\n/).map(withoutComment).join(" ").replace(/\s+/g, " ").trim();
}

/**
 * A formula between two markers, `$` or `$$`. A Markdown reader with no math reads the TeX as Markdown. A backtick of
 * the TeX can end or start a code span of the output, so a TeX with a backtick is an escaped text with its markers. In
 * any other TeX, a space goes where that reader would start markup, an autolink, a link or an image: after each "<",
 * in "](", after a "!" before a bracket, after the colon of an http, https or ftp URL and before the dot after "www".
 * A "~" with no backslash before it gets a space at each side, so it cannot start or end a GFM strikethrough, which can
 * end in a later code span. TeX ignores a space in math. In a table cell, a "|" gets a backslash as in `cellPipes`.
 */
function formula(tex: string, marker: string, ctx: Context): string {
  const line = texLine(tex);
  if (line.includes("`") || (ctx.inLink && /(?:^|[^\\])(?:\\\\)*\\[[\]]/.test(line))) {
    return escapePageText(`${marker}${line}${marker}`, ctx);
  }
  const text = balancedBrackets(line)
    .replace(/<(?! )/g, "< ")
    .replace(/\]\(/g, "] (")
    .replace(/!(?=\\*\[)/g, "! ")
    .replace(URL_COLON, "$1: ")
    .replace(WWW_DOT, "$1 .")
    .replace(XMPP_COLON, "$1: ")
    .replace(/\\*~/g, (run) => (run.length % 2 === 1 ? `${run.slice(0, -1)} ~ ` : run));
  return `${marker}${ctx.inCell ? cellPipes(text) : text}${marker}`;
}

function inlineElement(el: Element, ctx: Context): string {
  const tag = el.tagName;
  if (SKIP.has(tag)) {
    return "";
  }
  switch (tag) {
    case "strong":
    case "b":
      return emphasis(inline(el.childNodes, ctx), "**");
    case "em":
    case "i":
      return emphasis(inline(el.childNodes, ctx), "*");
    case "code":
      return codeSpan(rawText(el), ctx);
    case "a": {
      const href = attr(el, "href") ?? "";
      if (href.startsWith("#fnref")) {
        return "";
      }
      if (href.startsWith("#fn")) {
        return `[^${footnoteLabel(href.slice(3))}]`;
      }
      if (href === "") {
        return inline(el.childNodes, ctx);
      }
      if (!linkUrlAllowed(href)) {
        warnOnce(ctx, LINK_WARNING);
        return inline(el.childNodes, ctx);
      }
      // The HTML parser can nest a link in a table cell of a link. A Markdown link holds no link, so the inner link is text.
      if (ctx.inLink) {
        return inline(el.childNodes, ctx);
      }
      ctx.inLink = true;
      try {
        return `[${inline(el.childNodes, ctx)}](${destination(href, ctx.inCell)})`;
      } finally {
        ctx.inLink = false;
      }
    }
    case "img": {
      // A reader can write the alt text into the HTML attribute with no escape, so a double quote is a reference.
      const alt = bracketReferences(escapeText(collapseSpace(attr(el, "alt") ?? ""))).replace(/"/g, "&quot;");
      const src = attr(el, "src") ?? "";
      if (!imageUrlAllowed(src)) {
        warnOnce(ctx, IMAGE_WARNING);
        return alt;
      }
      return `![${alt}](${destination(src, ctx.inCell)})`;
    }
    case "math": {
      const tex = texOf(el);
      return tex === undefined ? escapePageText(collapseSpace(rawText(el).trim()), ctx) : formula(tex, "$", ctx);
    }
    case "svg":
      return svgAsset(el, ctx);
    case "br":
      return ctx.inCell ? "<br>" : "\\\n";
    case "input":
      return "";
    default:
      return inline(el.childNodes, ctx);
  }
}

/** Block Markdown for a run of nodes. Each entry is one block. */
function blocks(nodes: readonly Node[], ctx: Context): string[] {
  const out: string[] = [];
  const run: Node[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!;
    if (isDisplayMath(node)) {
      if (run.length > 0) {
        const text = blockText(run, ctx);
        if (text !== "") out.push(text);
        run.length = 0;
      }
      const tex = texOf(node);
      out.push(tex === undefined ? escapeLineStarts(escapeText(collapseSpace(rawText(node).trim()))) : formula(tex, "$$", ctx));
    } else if (isText(node) || (isElement(node) && INLINE.has(node.tagName))) {
      run.push(node);
    } else if (isElement(node)) {
      if (run.length > 0) {
        const text = blockText(run, ctx);
        if (text !== "") out.push(text);
        run.length = 0;
      }
      const sub = blockElement(node, ctx);
      for (let j = 0; j < sub.length; j++) out.push(sub[j]!);
    }
  }
  if (run.length > 0) {
    const text = blockText(run, ctx);
    if (text !== "") out.push(text);
  }
  return out;
}

const HEADING_PREFIX = ["", "# ", "## ", "### ", "#### ", "##### ", "###### "];

function blockElement(el: Element, ctx: Context): string[] {
  const tag = el.tagName;
  if (SKIP.has(tag)) {
    return [];
  }
  if (isSciengBlock(el)) {
    return [sciengFence(el)];
  }
  switch (tag) {
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "h5":
    case "h6": {
      const raw = inline(el.childNodes, ctx).trim();
      const text = raw.includes("\\\n") ? raw.replace(/\\\n/g, " ") : raw;
      return text === "" ? [] : [`${HEADING_PREFIX[tag.charCodeAt(1) - 48]!}${text}`];
    }
    case "p": {
      const text = blockText(el.childNodes, ctx);
      return text === "" ? [] : [text];
    }
    case "ul":
    case "ol":
      return [list(el, ctx)];
    case "table":
      return [table(el, ctx)];
    case "pre":
      return [codeBlock(el)];
    case "blockquote":
      return [quote(el, ctx)];
    case "hr":
      return ["---"];
    default:
      if (hasClass(el, "footnotes")) {
        collectFootnotes(el, ctx);
        return [];
      }
      return blocks(el.childNodes, ctx);
  }
}

/** True for a list item child that makes the item loose: a block that is not a nested list. */
function isLooseBlock(node: Node): boolean {
  return isElement(node) && !INLINE.has(node.tagName) && !SKIP.has(node.tagName) &&
    node.tagName !== "ul" && node.tagName !== "ol";
}

/**
 * A list. Each block of an item is indented by the width of the item marker. An item with a block other than a
 * nested list is loose: its blocks and the items of the list have a blank line between them.
 */
function list(el: Element, ctx: Context): string {
  const ordered = el.tagName === "ol";
  const startValue = Number(attr(el, "start") ?? "1");
  let number = Number.isNaN(startValue) ? 1 : startValue;
  const items: string[] = [];
  let loose = false;
  for (const item of el.childNodes) {
    if (!isElement(item) || item.tagName !== "li") {
      continue;
    }
    const marker = ordered ? `${number}. ` : "- ";
    number += 1;
    let task = "";
    const content: Node[] = [];
    for (const child of item.childNodes) {
      if (isElement(child) && child.tagName === "input" && attr(child, "type") === "checkbox") {
        task = child.attrs.some((a) => a.name === "checked") ? "[x] " : "[ ] ";
      } else {
        content.push(child);
      }
    }
    const itemLoose = content.some(isLooseBlock);
    loose ||= itemLoose;
    const indent = " ".repeat(marker.length);
    const body = blocks(content, ctx)
      .join(itemLoose ? "\n\n" : "\n")
      .split("\n")
      .map((line, i) => (i === 0 || line === "" ? line : `${indent}${line}`))
      .join("\n");
    items.push(`${marker}${task}${body}`.trimEnd());
  }
  return items.join(loose ? "\n\n" : "\n");
}

function collectRows(el: Element, rows: Element[]): void {
  const children = el.childNodes;
  for (let i = 0; i < children.length; i++) {
    const child = children[i]!;
    if (!isElement(child)) continue;
    const tag = child.tagName;
    if (tag === "tr") {
      rows.push(child);
    } else if (tag === "thead" || tag === "tbody" || tag === "tfoot") {
      collectRows(child, rows);
    }
  }
}

function alignOf(cell: Element): string {
  let value = attr(cell, "align");
  if (value === undefined) {
    const style = attr(cell, "style");
    if (style !== undefined && style.includes("text-align")) {
      value = /text-align:\s*(left|right|center)/.exec(style)?.[1];
    }
  }
  if (value === "left") return ":---";
  if (value === "right") return "---:";
  if (value === "center") return ":---:";
  return "---";
}

function tableCellText(cell: Element, ctx: Context): string {
  ctx.inCell = true;
  try {
    const raw = inline(cell.childNodes, ctx).trim();
    return raw.includes("\n") ? raw.replace(/\s*\n\s*/g, " ") : raw;
  } finally {
    ctx.inCell = false;
  }
}

function formatTableRow(row: Element, width: number, ctx: Context): string {
  const children = row.childNodes;
  let line = "|";
  let col = 0;
  for (let i = 0; i < children.length && col < width; i++) {
    const c = children[i]!;
    if (isElement(c) && (c.tagName === "th" || c.tagName === "td")) {
      line += ` ${tableCellText(c, ctx)} |`;
      col += 1;
    }
  }
  while (col < width) {
    line += "  |";
    col += 1;
  }
  return line;
}

/** A GFM table. The first row is the header. */
function table(el: Element, ctx: Context): string {
  const rows: Element[] = [];
  collectRows(el, rows);
  if (rows.length === 0) return "";
  const firstChildren = rows[0]!.childNodes;
  const header: Element[] = [];
  for (let i = 0; i < firstChildren.length; i++) {
    const c = firstChildren[i]!;
    if (isElement(c) && (c.tagName === "th" || c.tagName === "td")) header.push(c);
  }
  const width = header.length;
  if (width === 0) {
    return "";
  }
  let headLine = "|";
  let alignLine = "|";
  for (let i = 0; i < width; i++) {
    const cell = header[i]!;
    headLine += ` ${tableCellText(cell, ctx)} |`;
    alignLine += ` ${alignOf(cell)} |`;
  }
  const out: string[] = [headLine, alignLine];
  for (let r = 1; r < rows.length; r++) {
    out.push(formatTableRow(rows[r]!, width, ctx));
  }
  return out.join("\n");
}

/**
 * A fenced code block. The fence language comes from a `language-X` class of the code element. A language with a
 * character that is not in CODE_LANGUAGE gives a fence with no language.
 */
function codeBlock(pre: Element): string {
  const code = pre.childNodes.find((c): c is Element => isElement(c) && c.tagName === "code");
  const named = code ? /language-(\S+)/.exec(attr(code, "class") ?? "")?.[1] ?? "" : "";
  const language = CODE_LANGUAGE.test(named) ? named : "";
  let content = rawText(code ?? pre);
  if (content.endsWith("\n")) {
    content = content.slice(0, -1);
  }
  return fenced(content, language);
}

function quote(el: Element, ctx: Context): string {
  return blocks(el.childNodes, ctx)
    .join("\n\n")
    .split("\n")
    .map((line) => (line === "" ? ">" : `> ${line}`))
    .join("\n");
}

/**
 * Reads the footnote definitions of a footnote container. The container itself renders nothing. A definition whose text
 * a Markdown reader reads as a refused link destination gets a backslash before its ":", so it is not a definition.
 */
function collectFootnotes(el: Element, ctx: Context): void {
  const visit = (node: Element): void => {
    for (const child of node.childNodes) {
      if (!isElement(child)) {
        continue;
      }
      const id = attr(child, "id") ?? "";
      if (child.tagName === "li" && id.startsWith("fn")) {
        const text = blockText(child.childNodes, ctx);
        const allowed = definitionAllowed(text);
        if (!allowed) warnOnce(ctx, FOOTNOTE_WARNING);
        ctx.footnotes.push(`[^${footnoteLabel(id.slice(2))}]${allowed ? "" : "\\"}: ${text}`);
      } else {
        visit(child);
      }
    }
  };
  visit(el);
}

/**
 * Converts an HTML document to GitHub Flavored Markdown and its assets.
 * The Markdown ends with one newline, or is empty.
 */
export function convertHtml(html: string, options: ConvertOptions = {}): ConvertResult {
  prescanHtmlDepth(html);
  const document = parse(html);
  const warnings: string[] = [];
  checkHtmlDepth(document, warnings);
  const ctx: Context = {
    footnotes: [],
    assets: [],
    warnings,
    once: new Set(),
    assetPrefix: options.assetPrefix ?? "",
    counter: options.counter ?? { count: 0 },
    inCell: false,
    inLink: false,
  };
  const out = [...blocks(document.childNodes, ctx), ...ctx.footnotes];
  const markdown = out.length === 0 ? "" : `${out.join("\n\n")}\n`;
  return { markdown, assets: ctx.assets, warnings: ctx.warnings };
}

/** Converts an HTML document to GitHub Flavored Markdown. The assets are dropped. */
export function htmlToMarkdown(html: string, options: ConvertOptions = {}): string {
  return convertHtml(html, options).markdown;
}
