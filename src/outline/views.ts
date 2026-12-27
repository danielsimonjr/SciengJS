import { escapeHtmlText, escapeXml, FORBIDDEN_CHAR_WARNING, sanitizeSvg, xmlSafe } from "../svg/safe.ts";
import type { OutlineRow } from "./rows.ts";

interface View {
  text: string;
  warnings: string[];
}

/** A literal code block. Indent even lines that start with a Markdown fence or raw HTML. */
export function markdown(title: string, source: string): string {
  return `# ${title}\n\n    ${source.replace(/\r\n?|\n/g, "\n    ")}\n`;
}

/** A self-contained page with no scripts, external styles or resource loads. */
export function html(title: string, source: string, drawing: View): View {
  const warnings = [...drawing.warnings];
  if (xmlSafe(source) !== source && !warnings.includes(FORBIDDEN_CHAR_WARNING)) warnings.push(FORBIDDEN_CHAR_WARNING);
  const text = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${escapeHtmlText(title)}</title>
<style>body{max-width:880px;margin:2rem auto;padding:0 1rem;color:#193449;font:16px system-ui,sans-serif}svg{width:100%;height:auto}pre{background:#f3f6f8;overflow:auto;padding:1rem}</style></head>
<body><main>${drawing.text}<h2>Source</h2><pre><code>${escapeHtmlText(source)}</code></pre></main></body></html>\n`;
  return { text, warnings };
}

/** Bound both text and indentation before markup expansion. Do not split a surrogate pair. */
function fitRows(rows: readonly OutlineRow[], warnings: string[]): OutlineRow[] {
  let shortened = false;
  let replaced = false;
  function fit(text: string, length: number): string {
    const prefix = text.slice(0, 2 * length + 2);
    const chars = Array.from(prefix);
    if (chars.length > length) {
      chars.length = length - 1;
      chars.push("…");
      shortened = true;
    }
    const flat = chars.join("").replace(/[\t\r\n]/g, " ");
    if (xmlSafe(flat) !== flat) replaced = true;
    return flat;
  }
  const result = rows.map(({ label, depth, kind, value }) => {
    if (depth > 14) shortened = true;
    const level = Math.min(depth, 14);
    return { label: fit(label, 42 - level * 2), depth: level, kind, value: fit(value, 26) };
  });
  if (shortened) warnings.push("Long text or deep indentation was shortened to fit the outline.");
  if (replaced) warnings.push(FORBIDDEN_CHAR_WARNING);
  return result;
}

/** Write a presentation table. Cell contents can only be text. */
export function mathml(rows: readonly OutlineRow[]): View {
  const warnings: string[] = [];
  const body = fitRows(rows, warnings).map(({ label, depth, kind, value }) => {
    const cells = ["\u2003".repeat(depth) + label, kind, value].map(item => `<mtd><mtext>${escapeXml(item)}</mtext></mtd>`);
    return `<mtr>${cells.join("")}</mtr>`;
  });
  return { text: `<math xmlns="http://www.w3.org/1998/Math/MathML"><mtable>${body.join("")}</mtable></math>\n`, warnings };
}

/** Use a fixed column grid and a common row pitch for the vector, raster and print views. */
export function drawing(title: string, rows: readonly OutlineRow[]): View {
  const warnings: string[] = [];
  const height = 108 + rows.length * 34;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="880" height="${height}" viewBox="0 0 880 ${height}">`,
    `<title>${escapeXml(title)}</title>`,
    `<rect width="880" height="${height}" fill="#ffffff"/>`,
    '<rect width="880" height="58" fill="#173449"/>',
    '<rect width="6" height="58" fill="#4bdbbb"/>',
    '<g font-family="sans-serif">',
    `<text x="24" y="37" font-size="23" font-weight="bold" fill="#ffffff">${escapeXml(title)}</text>`,
    `<text x="854" y="35" text-anchor="end" font-size="15" fill="#bcebe2">${rows.length} ${rows.length === 1 ? "row" : "rows"}</text>`,
    '<g font-size="12" font-weight="bold" fill="#536779"><text x="24" y="82">NAME</text><text x="437" y="82">KIND</text><text x="610" y="82">VALUE / LOCATION</text></g>',
  ];
  fitRows(rows, warnings).forEach(({ label, depth, kind, value }, i) => {
    const y = 94 + i * 34;
    const x = 24 + depth * 18;
    if (i % 2 === 0) parts.push(`<rect x="10" y="${y}" width="860" height="34" rx="4" fill="#f1f6f8"/>`);
    if (depth) parts.push(`<path d="M${x - 13} ${y + 7}v10h8" fill="none" stroke="#88a7b6" stroke-width="1.5"/>`);
    parts.push(
      `<text x="${x}" y="${y + 22}" font-size="15" fill="#173449">${escapeXml(label)}</text>`,
      `<text x="437" y="${y + 22}" font-size="14" font-weight="bold" fill="#007563">${escapeXml(kind)}</text>`,
      `<text x="610" y="${y + 22}" font-size="15" fill="#394f68">${escapeXml(value)}</text>`,
    );
  });
  parts.push("</g></svg>");
  const safe = sanitizeSvg(parts.join("\n"));
  return { text: safe.svg, warnings: [...warnings, ...safe.warnings] };
}
