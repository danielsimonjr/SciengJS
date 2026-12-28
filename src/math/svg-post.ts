/**
 * Pure SVG post-processing helpers shared by the TeX and MathML math renderers.
 * Keeping these helpers free of MathJax imports avoids loading the TeX input packages on MathML paths.
 */
import { RenderError } from "../errors.ts";

/** Pixels per MathJax ex unit. MathJax reports sizes in ex; the SVG attributes state pixels. */
const EX_PX = 8;

/** The five named XML entities, by name. */
const XML_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Decodes the numeric and the five named XML entities of a text. */
function decodeXml(text: string): string {
  return text.replace(
    /&(?:#x([0-9A-Fa-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/g,
    (whole: string, hex?: string, dec?: string, name?: string) => {
      if (hex !== undefined) return String.fromCodePoint(parseInt(hex, 16));
      if (dec !== undefined) return String.fromCodePoint(parseInt(dec, 10));
      return XML_ENTITIES[name!] ?? whole;
    },
  );
}

/**
 * Rejects an SVG that draws a character as system-font text. MathJax writes a `<text>` element with a
 * `font-family` when the math font holds no glyph for a character. Such output depends on the fonts of
 * the viewer, and the PNG stage has no font. The error names each such character and its code point.
 */
export function rejectFontFallback(svg: string): void {
  if (!svg.includes("<text") && !svg.includes("font-family")) return;
  const chars = new Set<string>();
  for (const match of svg.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)) {
    for (const ch of decodeXml(match[1]!)) chars.add(ch);
  }
  if (chars.size === 0) {
    throw new RenderError("E_UNSUPPORTED", "the math svg uses a system font");
  }
  const names = [...chars].map((ch) => `${ch} (U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")})`);
  throw new RenderError("E_UNSUPPORTED", `the math font holds no glyph for ${names.join(", ")}`);
}

/** Converts a MathJax size string such as "2.5ex" to pixels, rounded to 3 decimals. */
export function exToPx(value: string): string {
  const match = /^(-?[\d.]+)ex$/.exec(value);
  if (match === null) {
    throw new RenderError("E_INTERNAL", `unexpected MathJax size: ${value}`);
  }
  return String(Math.round(Number(match[1]) * EX_PX * 1000) / 1000);
}

/**
 * Keeps the `<svg>` element of a MathJax container and sets the standalone attributes:
 * the SVG namespace, the sizes in px and the viewBox. Only the SVG element leaves this function,
 * so the assistive MathML of the container is removed.
 */
export function standaloneSvg(container: string): string {
  const start = container.indexOf("<svg");
  const end = container.lastIndexOf("</svg>");
  if (start === -1 || end === -1) {
    throw new RenderError("E_INTERNAL", "MathJax produced no svg element");
  }
  const element = container.slice(start, end + "</svg>".length);
  const open = /^<svg([^>]*)>/.exec(element);
  if (open === null) {
    throw new RenderError("E_INTERNAL", "MathJax produced a malformed svg element");
  }
  const attrs = open[1]!;
  const width = /\swidth="([^"]+)"/.exec(attrs)?.[1];
  const height = /\sheight="([^"]+)"/.exec(attrs)?.[1];
  const viewBox = /\sviewBox="([^"]+)"/.exec(attrs)?.[1];
  if (width === undefined || height === undefined || viewBox === undefined) {
    throw new RenderError("E_INTERNAL", "MathJax svg has no width, height or viewBox");
  }
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${exToPx(width)}px" height="${exToPx(height)}px" viewBox="${viewBox}"`;
  return head + element.slice(open[0].length - 1);
}
