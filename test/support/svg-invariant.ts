/**
 * The output safety invariant of an SVG, checked with a walk that does not use the engine sanitiser.
 * The walk reads each tag with its own expressions. The caller also gives the SVG to resvg, a strict XML parser.
 */

const SVG_ELEMENTS = new Set([
  "svg", "g", "defs", "title", "desc", "a", "path", "polygon", "polyline", "line", "rect", "circle", "ellipse",
  "text", "tspan", "textPath", "marker", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern",
  "symbol", "use", "image", "style", "foreignObject", "switch", "filter", "feDropShadow", "feGaussianBlur", "feOffset",
  "feFlood", "feComposite", "feMerge", "feMergeNode", "feBlend", "feColorMatrix", "feMorphology",
  "animate", "animateTransform", "animateMotion",
]);
const HTML_ELEMENTS = new Set([
  "div", "span", "p", "br", "b", "i", "em", "strong", "u", "s", "sub", "sup", "small", "code", "pre", "ul", "ol",
  "li", "table", "thead", "tbody", "tr", "td", "th", "hr", "a",
]);

/**
 * The names that an animation never targets: a reference, a style, an identity, an event, a namespace attribute and an
 * attribute of the animation elements. This list does not read the engine tables.
 */
const NOT_ANIMATED =
  /^(?:href|xlink:.*|style|class|id|on.*|src|action|formaction|poster|data|data-.*|aria-.*|target|role|tabindex|focusable|xmlns.*|xml:.*|lang|version|attributeName|attributeType|begin|dur|end|min|max|restart|repeatCount|repeatDur|calcMode|keyTimes|keySplines|keyPoints|from|to|by|additive|accumulate|path)$/i;

function decodeRefs(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#([0-9]+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

function forbiddenChar(text: string): boolean {
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const ok = cp === 9 || cp === 10 || cp === 13 || (cp >= 0x20 && cp <= 0xd7ff) || (cp >= 0xe000 && cp <= 0xfffd) || cp >= 0x10000;
    if (!ok) return true;
  }
  return false;
}

function badCss(css: string): boolean {
  const t = css.toLowerCase();
  if (/@import|expression\(|javascript:|image-set\(|behavior|-moz-binding|\\/.test(t)) return true;
  return [...t.matchAll(/url\s*\(\s*['"]?([^'")]*)/g)].some((m) => !m[1]!.trim().startsWith("#"));
}

/** Each fault of the invariant in an SVG text, or an empty list. */
export function invariantFaults(svg: string): string[] {
  const faults: string[] = [];
  if (forbiddenChar(svg)) faults.push("a character that XML 1.0 forbids");
  const stack: string[] = [];
  let inForeign = 0;
  let styleText: string | undefined;
  const tagRe = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<!\[CDATA\[([\s\S]*?)\]\]>|([^<]+)/gy;
  let m: RegExpExecArray | null;
  let last = 0;
  while ((m = tagRe.exec(svg)) !== null) {
    last = tagRe.lastIndex;
    const whole = m[0];
    if (m[6] !== undefined || m[5] !== undefined) {
      if (styleText !== undefined) styleText += decodeRefs(m[6] ?? m[5]!);
      continue;
    }
    if (whole.startsWith("<?") && !whole.startsWith("<?xml ")) faults.push(`processing instruction ${whole.slice(0, 30)}`);
    if (m[2] === undefined) continue;
    const name = m[2];
    if (m[1] === "/") {
      stack.pop();
      if (name === "foreignObject") inForeign--;
      if (name === "style" && styleText !== undefined) {
        if (badCss(styleText)) faults.push("unsafe CSS in a style element");
        styleText = undefined;
      }
      continue;
    }
    const html = inForeign > 0 && stack[stack.length - 1] !== undefined;
    const parentForeign = stack[stack.length - 1] === "foreignObject";
    const allowed = parentForeign || html ? HTML_ELEMENTS.has(name) || false : SVG_ELEMENTS.has(name);
    if (!allowed) faults.push(`element ${name}`);
    for (const a of m[3]!.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      const attr = a[1]!;
      const value = decodeRefs(a[2] ?? a[3] ?? "");
      const url = value.replace(/[\u0000-\u0020\u007f]/g, "").toLowerCase();
      if (/^on/i.test(attr)) faults.push(`event handler ${attr} on ${name}`);
      if (attr === "attributeName" && NOT_ANIMATED.test(value.trim())) faults.push(`animation of ${value} on ${name}`);
      if (value.includes("\\") && attr !== "d") faults.push(`escape in ${attr} of ${name}`);
      if (/^(?:href|xlink:href|src|action|formaction|poster|data)$/.test(attr)) {
        if (name === "a") {
          const scheme = /^([a-z][a-z0-9+.-]*):/.exec(url);
          if (scheme !== null && !["http", "https", "mailto"].includes(scheme[1]!)) faults.push(`link scheme ${scheme[1]} on a`);
        } else if (!url.startsWith("#") && !(name === "image" && /^data:image\/(png|jpeg|gif|webp)[;,]/.test(url))) {
          faults.push(`resource ${attr}=${url.slice(0, 40)} on ${name}`);
        }
      }
      const isUrlAttr = /^(?:href|xlink:href|src|action|formaction|poster|data)$/.test(attr);
      if (!isUrlAttr && (attr === "style" || /url\s*\(|@import/i.test(value)) && badCss(value)) faults.push(`unsafe CSS in ${attr} of ${name}`);
    }
    if (name === "style") styleText = "";
    if (m[4] !== "/") {
      stack.push(name);
      if (name === "foreignObject") inForeign++;
    } else if (name === "style") {
      styleText = undefined;
    }
  }
  if (last !== svg.length) faults.push(`text the walk cannot read at ${last}: ${svg.slice(last, last + 40)}`);
  if (stack.length > 0) faults.push(`unclosed ${stack.join(",")}`);
  return faults;
}

/** The payloads of the matrix. Each one tries one way out of a text node, an attribute value, a URL or a style. */
export const PAYLOADS: readonly string[] = [
  'x"><script>window.__pwn=1</script><text a="',
  "x'><script>alert(1)</script>",
  '"onmouseover="alert(1)" x="',
  "</text><script>alert(1)</script><text>",
  "&#x3c;script&#x3e;alert(1)&#x3c;/script&#x3e;",
  "&lt;script&gt;alert(1)&lt;/script&gt;",
  "]]><script>alert(1)</script><![CDATA[",
  "<![CDATA[x]]>",
  "a --> b -- c <!-- d",
  "&nbsp;&copy;&unknown;",
  "a\u0000b\u0001c\u0008d\u000bE\u000cf\u000eg\u001fh",
  "x\ufffey\uffffz",
  "x\ud800y\udc00z",
  "javascript:alert(1)",
  " JaVaScRiPt:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "url(http://127.0.0.1:9/x.png)",
  "red;background:url(http://127.0.0.1:9/x.png)",
  "@import 'http://127.0.0.1:9/x.css';",
  "expression(alert(1))",
  '<image href="http://127.0.0.1:9/x.png"/>',
  '<image xlink:href="file:///etc/passwd"/>',
  '<animate attributeName="href" to="javascript:alert(1)"/>',
  '<animate attributeName="fill" values="red;url(http://127.0.0.1:9/x.svg#a)"/>',
  '<set attributeName="href" to="http://127.0.0.1:9/x"/>',
  '<use href="http://127.0.0.1:9/x.svg#a"/>',
  "<foreignObject><iframe src='http://127.0.0.1:9/'></iframe><form action='http://127.0.0.1:9/'></form></foreignObject>",
  "x".repeat(20000) + '"<script>',
];
