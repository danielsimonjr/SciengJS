import { IMAGE_NOT_SHOWN, planNotebook, type NotebookOptions } from "./plan.ts";
import { readNotebook } from "./reader.ts";

/** A fenced block of a text. The fence is longer than each run of backticks in the text, and 3 characters at least. */
export function fenced(language: string, text: string): string {
  let longest = 0;
  let run = 0;
  for (let at = 0; at < text.length; at += 1) {
    run = text.charCodeAt(at) === 96 ? run + 1 : 0;
    if (run > longest) longest = run;
  }
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}${language}\n${text}${text.endsWith("\n") || text === "" ? "" : "\n"}${fence}\n`;
}

/** The Markdown text of a notebook with its warnings. */
export interface NotebookMarkdown {
  markdown: string;
  warnings: string[];
}

/**
 * Writes a notebook as a Markdown text. A Markdown cell is copied as it is. A code cell becomes a fenced block with the
 * language of the notebook, and a raw cell a fenced block with no language. A stream, an error and a `text/plain` value
 * become fenced `text` blocks. An image of any kind becomes the line `[image output not shown]`, and one formula of
 * `text/latex` becomes a fenced `math` block. No image is read and nothing is drawn.
 */
export function notebookMarkdown(source: string, options: Omit<NotebookOptions, "strict">): NotebookMarkdown {
  const notebook = readNotebook(source);
  const { parts, warnings } = planNotebook(notebook, { ...options, strict: false }, false);
  const chunks = parts.map((part) => {
    switch (part.kind) {
      case "markdown":
        return `${part.source.replace(/\n+$/, "")}\n`;
      case "code":
        return fenced(notebook.language, part.source);
      case "raw":
        return fenced("", part.source);
      case "text":
        return fenced("text", part.text);
      case "formula":
        return fenced("math", part.tex);
      case "note":
        return `[${part.text}]\n`;
      default:
        return `[${IMAGE_NOT_SHOWN}]\n`;
    }
  });
  return { markdown: chunks.join("\n"), warnings: warnings.done() };
}
