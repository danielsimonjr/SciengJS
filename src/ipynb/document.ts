import { isRenderError, RenderError, copyError } from "../errors.ts";
import { drawBlock, type DiagramLanguage, type DrawBlock } from "../markdown/blocks.ts";
import { BLOCK_ERROR_CODES, bodyHtml, diagramBlocks, MAX_DIAGRAM_BLOCKS, MAX_DOCUMENT_BYTES, pageHtml, sourceAttributes, type DocumentPage } from "../markdown/document.ts";
import { inlineSvg } from "../markdown/inline-svg.ts";
import { readMarkdown, type Block, type CodeBlock } from "../markdown/reader.ts";
import { stackOverflowError } from "../nesting.ts";
import { escapeXml } from "../svg/safe.ts";
import type { BackendSettings } from "../worker/protocol.ts";
import { planNotebook, type NotebookOptions, type Part } from "./plan.ts";
import { readNotebook } from "./reader.ts";

/** The style rules that a notebook page adds to the style of a document page. */
const NOTEBOOK_STYLE =
  ".cell-label{margin:1em 0 0;color:#666;font:.8em ui-monospace,monospace}.cell-label+pre{margin-top:.2em}" +
  "pre.cell,pre.raw,pre.output{white-space:pre-wrap}" +
  ".output{margin:.5em 0 1em}pre.output{background:#fff;border-left:.25em solid #ccc}" +
  "pre.stderr{background:#fff4f4}pre.error{background:#fdecea;border-left-color:#b00020}" +
  ".image img,.image svg{max-width:100%;height:auto}.note{color:#666;font-style:italic}";

/** A drawing that the builder makes after the plan: a diagram block of a Markdown cell, or the formula of a result. */
type Job = { cell: number; language: DiagramLanguage; source: string; block: CodeBlock; formula?: Extract<Part, { kind: "formula" }> };

/** A block that stands for one part of the notebook in the block list. The builder gives its HTML. */
function placeholder(): CodeBlock {
  return { kind: "code", language: "", text: "", line: 0 };
}

/** The label of an execution count, or the empty text. */
function label(prefix: string, count: number | null): string {
  return count === null ? "" : `<div class="cell-label">${prefix}[${count}]:</div>\n`;
}

/** The HTML of a text output. */
function textHtml(role: string, text: string, count: number | null): string {
  return `${label("Out", count)}<pre class="output ${role}">${escapeXml(text)}</pre>`;
}

/** The HTML of a part that needs no drawing. A Markdown part and a formula have no HTML here. */
function partHtml(part: Exclude<Part, { kind: "markdown" | "formula" }>, language: string, index: number): string {
  switch (part.kind) {
    case "code":
      return `${label("In ", part.count)}<pre class="cell"><code${language === "" ? "" : ` class="language-${escapeXml(language)}"`}>${escapeXml(part.source)}</code></pre>`;
    case "raw":
      return `<pre class="raw">${escapeXml(part.source)}</pre>`;
    case "text":
      return textHtml(part.role, part.text, part.count);
    case "image": {
      const { mime, base64, width, height } = part.image;
      return `${label("Out", part.count)}<div class="output image"><img alt="image output" width="${width}" height="${height}" src="data:${mime};base64,${base64}"></div>`;
    }
    case "svg":
      return `${label("Out", part.count)}<div class="output image">${inlineSvg(part.svg, `sciengjs-o${index + 1}-`)}</div>`;
    case "note":
      if (part.reasons.length === 0) return `<p class="output note">${escapeXml(part.text)}</p>`;
      return `<div class="diagram-error" role="note"><p><strong>${escapeXml(part.text)}</strong></p>\n<pre>${escapeXml(part.reasons.join("\n"))}</pre></div>`;
  }
}

function limitError(bytes: number): RenderError {
  return new RenderError("E_LIMIT", `the page is more than ${bytes} bytes; the limit is ${MAX_DOCUMENT_BYTES} (MAX_DOCUMENT_BYTES)`, { limit: "unregistered" });
}

/**
 * Builds the page of a Jupyter notebook. The reader and the plan run first: each limit and each image check is done
 * before the page is built. Each Markdown cell goes through the Markdown reader. The diagram blocks of those cells and
 * the formulas of the results are drawn in turn by `draw`, in this process. The page holds no code that runs and no
 * HTML of the notebook: each text goes through `escapeXml`.
 *
 * A diagram block that fails becomes an error box and a warning. A formula that fails becomes its text and a warning.
 * With `strict`, each of them rejects the render with its code. The message starts with the number of the cell.
 */
export async function buildNotebook(source: string, options: NotebookOptions, settings: BackendSettings, draw: DrawBlock = drawBlock): Promise<DocumentPage> {
  const notebook = readNotebook(source);
  const { parts, warnings } = planNotebook(notebook, options, true);

  const blocks: Block[] = [];
  const drawn = new Map<CodeBlock, string>();
  const jobs: Job[] = [];
  for (const [index, part] of parts.entries()) {
    if (part.kind === "markdown") {
      let document;
      try {
        document = readMarkdown(part.source);
      } catch (error) {
        if (!isRenderError(error)) throw error;
        throw copyError(error, `cell ${part.cell}: ${error.message}`);
      }
      for (const warning of document.warnings) warnings.warn(`cell ${part.cell}: ${warning}`);
      warnings.hide(document.hidden);
      blocks.push(...document.blocks);
      for (const { block, language } of diagramBlocks(document.blocks)) jobs.push({ cell: part.cell, language, source: block.text, block });
      continue;
    }
    const block = placeholder();
    blocks.push(block);
    if (part.kind === "formula") jobs.push({ cell: part.cell, language: "math", source: part.tex, block, formula: part });
    else drawn.set(block, partHtml(part, notebook.language, index));
  }
  if (jobs.length > MAX_DIAGRAM_BLOCKS) {
    const over = (jobs[MAX_DIAGRAM_BLOCKS] as Job).cell;
    throw new RenderError("E_LIMIT", `cell ${over}: the notebook holds ${jobs.length} diagram blocks and formulas; the limit is ${MAX_DIAGRAM_BLOCKS} (MAX_DIAGRAM_BLOCKS)`, { limit: "unregistered" });
  }

  let bytes = 0;
  for (const html of drawn.values()) bytes += Buffer.byteLength(html);
  if (bytes > MAX_DOCUMENT_BYTES) throw limitError(bytes);
  for (const [index, job] of jobs.entries()) {
    const { formula, language } = job;
    const where = formula === undefined ? `cell ${job.cell}, line ${job.block.line}: the ${language} block` : `cell ${job.cell}: the formula`;
    let html: string;
    try {
      const out = await draw(language, job.source, settings);
      for (const warning of out.warnings) warnings.warn(`${where}: ${warning}`);
      html = `${label("Out", formula?.count ?? null)}<div class="diagram" ${sourceAttributes(language, job.source)}>${inlineSvg(out.svg, `sciengjs-${index + 1}-`)}</div>`;
    } catch (thrown) {
      // A full call stack in a block is a limit of that block, as at the worker boundary.
      const err = stackOverflowError(thrown) ?? thrown;
      if (!isRenderError(err) || !BLOCK_ERROR_CODES.includes(err.code)) throw err;
      if (options.strict) throw copyError(err, `${where} failed: ${err.message}`);
      warnings.warn(`${where} failed: ${err.code}: ${err.message}`);
      html =
        formula !== undefined
          ? textHtml("result", formula.fallback, formula.count)
          : `<div class="diagram-error" role="alert" ${sourceAttributes(language, job.source)}>` +
            `<p><strong>${language} block, cell ${job.cell}, line ${job.block.line}: ${err.code}</strong></p>\n<pre>${escapeXml(err.message)}</pre></div>`;
    }
    bytes += Buffer.byteLength(html);
    if (bytes > MAX_DOCUMENT_BYTES) throw limitError(bytes);
    drawn.set(job.block, html);
  }

  const page = pageHtml(bodyHtml(blocks, (block) => drawn.get(block)), NOTEBOOK_STYLE);
  const size = Buffer.byteLength(page);
  if (size > MAX_DOCUMENT_BYTES) throw limitError(size);
  return { html: page, warnings: warnings.done() };
}
