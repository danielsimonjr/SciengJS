import { SVG_PAGE_POLICY } from "../browser/page.ts";
import { isRenderError, RenderError, type RenderErrorCode, copyError } from "../errors.ts";
import { stackOverflowError } from "../nesting.ts";
import { escapeXml } from "../svg/safe.ts";
import type { BackendSettings } from "../worker/protocol.ts";
import { diagramLanguage, drawBlock, type DiagramLanguage, type DrawBlock } from "./blocks.ts";
import type { Inline } from "./inline.ts";
import { inlineSvg } from "./inline-svg.ts";
import { MAX_DOCUMENT_WARNINGS, readMarkdown, type Block, type CodeBlock, type ListBlock, type MarkdownDocument } from "./reader.ts";

/** The most diagram blocks that one document holds. One more block rejects with E_LIMIT. */
export const MAX_DIAGRAM_BLOCKS = 64;

/** The largest page that the builder writes, in bytes (32 MiB). A larger page rejects with E_LIMIT. */
export const MAX_DOCUMENT_BYTES = 33554432;

/** The error codes of a block that fails because of its source. Such a block becomes an error box. Any other error rejects the render. */
export const BLOCK_ERROR_CODES: readonly RenderErrorCode[] = ["E_INPUT", "E_UNSUPPORTED", "E_LIMIT"];

/** The style of the page. The page has no other style and no script. */
const DOCUMENT_STYLE =
  "body{margin:0;background:#fff;color:#1a1a1a;font:16px/1.5 system-ui,sans-serif}" +
  "main{max-width:50em;margin:0 auto;padding:1.5em}" +
  "h1,h2,h3,h4,h5,h6{line-height:1.25;margin:1.2em 0 .5em}" +
  "pre{background:#f5f5f5;padding:.75em;overflow:auto}" +
  "code{font-family:ui-monospace,monospace;font-size:.9em}" +
  "blockquote{margin:1em 0;padding:0 1em;border-left:.25em solid #ccc;color:#555}" +
  "table{border-collapse:collapse}th,td{border:1px solid #ccc;padding:.3em .6em}" +
  ".left{text-align:left}.center{text-align:center}.right{text-align:right}" +
  "hr{border:0;border-top:1px solid #ccc}" +
  ".diagram{margin:1em 0;text-align:center;break-inside:avoid}.diagram svg{max-width:100%;height:auto}" +
  ".diagram-error{margin:1em 0;padding:.5em 1em;border:2px solid #b00020;background:#fdecea;color:#b00020;text-align:left}" +
  ".diagram-error pre{background:none;padding:0;white-space:pre-wrap}";

/** The body of a page and the text of its first heading. */
export interface DocumentBody {
  html: string;
  title: string | undefined;
}

/** The page of a document with its warnings. */
export interface DocumentPage {
  html: string;
  warnings: string[];
}

/** The text of inline nodes with no markup. */
function plainText(inlines: readonly Inline[]): string {
  let out = "";
  for (const node of inlines) {
    if (node.kind === "text" || node.kind === "code" || node.kind === "image") out += node.text;
    else if (node.kind === "break") out += " ";
    else out += plainText(node.children);
  }
  return out;
}

/** Writes inline nodes as HTML. Each text goes through `escapeXml`. */
function inlineHtml(inlines: readonly Inline[]): string {
  let out = "";
  for (const node of inlines) {
    switch (node.kind) {
      case "text":
        out += escapeXml(node.text);
        break;
      case "code":
        out += `<code>${escapeXml(node.text)}</code>`;
        break;
      case "image":
        out += `<img alt="${escapeXml(node.text)}" src="${escapeXml(node.src)}" style="max-width:100%;height:auto">`;
        break;
      case "break":
        out += "<br>\n";
        break;
      case "link":
        out += `<a href="${escapeXml(node.url)}" rel="noreferrer">${inlineHtml(node.children)}</a>`;
        break;
      default:
        out += `<${node.kind}>${inlineHtml(node.children)}</${node.kind}>`;
    }
  }
  return out;
}

/** The `id` of a heading from its text: lower case, with letters, digits, hyphens and underscores only. */
function slugOf(text: string): string {
  const len = text.length;
  let start = 0;
  while (start < len) {
    const c = text.charCodeAt(start);
    if (c > 32 && c < 127) break;
    if (c >= 127) return slugUnicode(text);
    if (c !== 32 && c !== 9 && c !== 10 && c !== 13 && c !== 11 && c !== 12) break;
    start += 1;
  }
  let end = len;
  while (end > start) {
    const c = text.charCodeAt(end - 1);
    if (c > 32 && c < 127) break;
    if (c >= 127) return slugUnicode(text);
    if (c !== 32 && c !== 9 && c !== 10 && c !== 13 && c !== 11 && c !== 12) break;
    end -= 1;
  }
  let out = "";
  for (let i = start; i < end; i++) {
    const c = text.charCodeAt(i);
    if (c >= 128) return slugUnicode(text);
    if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 45 || c === 95) {
      out += text[i]!;
    } else if (c >= 65 && c <= 90) {
      out += String.fromCharCode(c + 32);
    } else if (c === 32) {
      out += "-";
    }
  }
  return out === "" ? "section" : out;
}

function slugUnicode(text: string): string {
  const slug = text.toLowerCase().trim().replace(/[^\p{L}\p{N} _-]/gu, "").replace(/ /g, "-");
  return slug === "" ? "section" : slug;
}

/**
 * Writes the blocks of a document as the body of a page. `diagram` gives the HTML of a diagram block, or undefined for
 * a normal code block. Each text of the source goes through `escapeXml`, so raw HTML in the source is shown as text.
 */
export function bodyHtml(blocks: readonly Block[], diagram: (block: CodeBlock) => string | undefined): DocumentBody {
  const used = new Map<string, number>();
  let title: string | undefined;
  const listHtml = (list: ListBlock): string => {
    const tag = list.ordered ? "ol" : "ul";
    let out = list.ordered && list.start !== 1 ? `<${tag} start="${list.start}">\n` : `<${tag}>\n`;
    const items = list.items;
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      out += `<li>${inlineHtml(item.inlines)}${item.list === undefined ? "" : `\n${listHtml(item.list)}\n`}</li>\n`;
    }
    return `${out}</${tag}>`;
  };
  const tableRowHtml = (cells: readonly Inline[][], align: readonly string[], tag: string): string => {
    let out = "<tr>";
    for (let c = 0; c < cells.length; c++) {
      const a = align[c]!;
      out += a === "" ? `<${tag}>${inlineHtml(cells[c]!)}</${tag}>` : `<${tag} class="${a}">${inlineHtml(cells[c]!)}</${tag}>`;
    }
    return `${out}</tr>`;
  };
  const blockHtml = (block: Block): string => {
    switch (block.kind) {
      case "heading": {
        const text = plainText(block.inlines);
        title ??= text;
        const slug = slugOf(text);
        const count = used.get(slug) ?? 0;
        used.set(slug, count + 1);
        return `<h${block.level} id="${escapeXml(count === 0 ? slug : `${slug}-${count}`)}">${inlineHtml(block.inlines)}</h${block.level}>`;
      }
      case "paragraph":
        return `<p>${inlineHtml(block.inlines)}</p>`;
      case "code": {
        const drawn = diagram(block);
        if (drawn !== undefined) return drawn;
        const language = block.language === "" ? "" : ` class="language-${escapeXml(block.language)}"`;
        return `<pre><code${language}>${escapeXml(block.text)}</code></pre>`;
      }
      case "quote": {
        let out = "<blockquote>\n";
        for (let i = 0; i < block.blocks.length; i++) {
          if (i > 0) out += "\n";
          out += blockHtml(block.blocks[i]!);
        }
        return `${out}\n</blockquote>`;
      }
      case "list":
        return listHtml(block);
      case "rule":
        return "<hr>";
      case "table": {
        let out = `<table>\n<thead>\n${tableRowHtml(block.head, block.align, "th")}\n</thead>\n`;
        if (block.rows.length > 0) {
          out += "<tbody>\n";
          for (let r = 0; r < block.rows.length; r++) {
            out += `${tableRowHtml(block.rows[r]!, block.align, "td")}\n`;
          }
          out += "</tbody>\n";
        }
        return `${out}</table>`;
      }
    }
  };
  let html = "";
  for (let i = 0; i < blocks.length; i++) {
    if (i > 0) html += "\n";
    html += blockHtml(blocks[i]!);
  }
  return { html, title };
}

/** The page of a body: one file with the policy of the engine pages, one style element and no script. `style` adds rules to the style of the page. */
export function pageHtml(body: DocumentBody, style = ""): string {
  return (
    `<!DOCTYPE html>\n<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${SVG_PAGE_POLICY}">` +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<title>${escapeXml(body.title === undefined || body.title === "" ? "document" : body.title)}</title>` +
    `<style>${DOCUMENT_STYLE}${style}</style></head><body>\n<main>\n${body.html}\n</main>\n</body></html>\n`
  );
}

/** The diagram blocks of a document in the order of the source, with the blocks of each quote. */
export function diagramBlocks(blocks: readonly Block[], found: { block: CodeBlock; language: DiagramLanguage }[] = []): { block: CodeBlock; language: DiagramLanguage }[] {
  for (const block of blocks) {
    if (block.kind === "quote") {
      diagramBlocks(block.blocks, found);
    } else if (block.kind === "code" && !block.literal) {
      const language = diagramLanguage(block.language);
      if (language !== undefined) found.push({ block, language });
    }
  }
  return found;
}

/** The attributes that let the HTML to Markdown converter give the fenced block again. The source has no line feed at its end, as that converter expects. */
export function sourceAttributes(language: DiagramLanguage, source: string): string {
  return `data-scieng-type="${language}" data-scieng-source="${escapeXml(source.endsWith("\n") ? source.slice(0, -1) : source)}"`;
}

function limitError(bytes: number): RenderError {
  return new RenderError("E_LIMIT", `the page is more than ${bytes} bytes; the limit is ${MAX_DOCUMENT_BYTES} (MAX_DOCUMENT_BYTES)`, { limit: "unregistered" });
}

/**
 * Builds the page of a Markdown document. Each diagram block is drawn in turn by `draw`, in this process. A block
 * that fails because of its source becomes an error box and a warning. With `strict`, that block rejects the render
 * with its code, and the line of the error is the line of the opening fence.
 *
 * The limits: `MAX_DIAGRAM_BLOCKS` blocks, counted before the first block is drawn, `MAX_DOCUMENT_BYTES` for the page,
 * checked after each block and at the end, and `MAX_DOCUMENT_WARNINGS` warnings.
 */
export async function buildDocument(source: string | MarkdownDocument, strict: boolean, settings: BackendSettings, draw: DrawBlock = drawBlock): Promise<DocumentPage> {
  const document = typeof source === "string" ? readMarkdown(source) : source;
  const warnings = document.warnings;
  let hidden = document.hidden;
  const warn = (text: string): void => {
    if (warnings.length < MAX_DOCUMENT_WARNINGS) warnings.push(text);
    else hidden++;
  };

  const diagrams = diagramBlocks(document.blocks);
  if (diagrams.length > MAX_DIAGRAM_BLOCKS) {
    const over = (diagrams[MAX_DIAGRAM_BLOCKS] as { block: CodeBlock }).block.line;
    throw new RenderError("E_LIMIT", `line ${over}: the document holds ${diagrams.length} diagram blocks; the limit is ${MAX_DIAGRAM_BLOCKS} (MAX_DIAGRAM_BLOCKS)`, { limit: "unregistered", line: over });
  }

  const drawn = new Map<CodeBlock, string>();
  let bytes = 0;
  for (const [index, { block, language }] of diagrams.entries()) {
    const where = `line ${block.line}: the ${language} block`;
    let html: string;
    try {
      const out = await draw(language, block.text, settings);
      for (const warning of out.warnings) warn(`${where}: ${warning}`);
      html = `<div class="diagram" ${sourceAttributes(language, block.text)}>${inlineSvg(out.svg, `sciengjs-${index + 1}-`)}</div>`;
    } catch (thrown) {
      // A full call stack in a block is a limit of that block, as at the worker boundary.
      const err = stackOverflowError(thrown) ?? thrown;
      if (!isRenderError(err) || !BLOCK_ERROR_CODES.includes(err.code)) throw err;
      if (strict) throw copyError(err, `${where} failed: ${err.message}`, { line: block.line });
      warn(`${where} failed: ${err.code}: ${err.message}`);
      html =
        `<div class="diagram-error" role="alert" ${sourceAttributes(language, block.text)}>` +
        `<p><strong>${language} block, line ${block.line}: ${err.code}</strong></p>\n<pre>${escapeXml(err.message)}</pre></div>`;
    }
    bytes += Buffer.byteLength(html);
    if (bytes > MAX_DOCUMENT_BYTES) throw limitError(bytes);
    drawn.set(block, html);
  }

  const page = pageHtml(bodyHtml(document.blocks, (block) => drawn.get(block)));
  const size = Buffer.byteLength(page);
  if (size > MAX_DOCUMENT_BYTES) throw limitError(size);
  if (hidden > 0) warnings.push(`${hidden} more warning${hidden === 1 ? " is" : "s are"} not shown`);
  return { html: page, warnings };
}

/** Reads the options of a markdown pair. The only key is `strict`, a boolean. Any other key rejects with E_INPUT. */
export function readStrict(options: Record<string, unknown>, format: string): boolean {
  for (const key of Object.keys(options)) {
    if (key !== "strict") throw new RenderError("E_INPUT", `markdown to ${format} takes no option ${key}`);
  }
  if (options.strict !== undefined && typeof options.strict !== "boolean") {
    throw new RenderError("E_INPUT", "option strict must be true or false");
  }
  return options.strict === true;
}
