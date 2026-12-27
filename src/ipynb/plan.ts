import { isRenderError, RenderError, copyError } from "../errors.ts";
import { MAX_DOCUMENT_WARNINGS } from "../markdown/reader.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import { stripAnsi } from "./ansi.ts";
import { checkImage, MAX_IMAGE_BYTES, type CheckedImage, type ImageMime } from "./image.ts";
import type { Notebook, NotebookOutput } from "./reader.ts";

/** The most images of one notebook page. One more image is not shown. */
export const MAX_NOTEBOOK_IMAGES = 256;

/** The largest sum of the image bytes of one notebook page (16 MiB). An image that passes the sum is not shown. */
export const MAX_NOTEBOOK_IMAGE_BYTES = 16777216;

/** The options of a notebook render. */
export interface NotebookOptions {
  /** Rejects the render when a diagram block, an image or a formula fails. */
  strict: boolean;
  /** Shows the outputs of the code cells. */
  outputs: boolean;
  /** Shows the code cells. */
  code: boolean;
}

/** The role of a text output. The role is a class name of the page. */
export type TextRole = "stdout" | "stderr" | "error" | "result";

/**
 * One part of a notebook page, in the order of the notebook. `cell` is the number of the cell, from 1. `count` is the
 * execution count of a code cell or of an `execute_result`.
 */
export type Part =
  | { kind: "markdown"; cell: number; source: string }
  | { kind: "code"; cell: number; source: string; count: number | null }
  | { kind: "raw"; cell: number; source: string }
  | { kind: "text"; cell: number; role: TextRole; text: string; count: number | null }
  | { kind: "image"; cell: number; image: CheckedImage; count: number | null }
  | { kind: "svg"; cell: number; svg: string; count: number | null }
  | { kind: "formula"; cell: number; tex: string; fallback: string; count: number | null }
  | { kind: "note"; cell: number; text: string; reasons: string[] };

/** The parts of a notebook with the warnings of the plan. */
export interface NotebookPlan {
  parts: Part[];
  warnings: WarningList;
}

/** A list of warnings with the limit of a document. The warnings after the limit are counted, not kept. */
export interface WarningList {
  warn(text: string): void;
  /** Adds a number of warnings that a reader did not keep. */
  hide(hidden: number): void;
  /** The kept warnings, with one last line for the warnings that are not shown. */
  done(): string[];
}

/** Makes a warning list that starts with `first`. */
export function warningList(first: readonly string[] = []): WarningList {
  const kept: string[] = [];
  let hidden = 0;
  const list: WarningList = {
    warn(text) {
      if (kept.length < MAX_DOCUMENT_WARNINGS) kept.push(text);
      else hidden += 1;
    },
    hide(more) {
      hidden += more;
    },
    done() {
      return hidden > 0 ? [...kept, `${hidden} more warning${hidden === 1 ? " is" : "s are"} not shown`] : [...kept];
    },
  };
  for (const text of first) list.warn(text);
  return list;
}

/** The line of the page and of the `md` output for an output that the engine does not show. */
export const NOT_SHOWN = "output not shown";

/** The line of the page and of the `md` output for an image that the engine does not show. */
export const IMAGE_NOT_SHOWN = "image output not shown";

/**
 * The formula of a `text/latex` value that is one formula: `$$…$$`, `\[…\]` or `$…$` with no other `$` character. The
 * result is the text between the marks. Any other value gives undefined.
 */
export function formulaOf(latex: string): string | undefined {
  const text = latex.trim();
  let body: string | undefined;
  if (text.startsWith("$$") && text.endsWith("$$")) body = text.slice(2, -2);
  else if (text.startsWith("\\[") && text.endsWith("\\]")) body = text.slice(2, -2);
  else if (text.startsWith("$") && text.endsWith("$")) body = text.slice(1, -1);
  if (body === undefined || body.includes("$") || body.trim() === "") return undefined;
  return body.trim();
}

/** The text of an error output: the lines of the traceback, or the name and the value. */
function errorText(output: Extract<NotebookOutput, { kind: "error" }>): string {
  if (output.traceback.length > 0) return output.traceback.join("\n");
  if (output.ename === "" && output.evalue === "") return "error";
  return `${output.ename}: ${output.evalue}`;
}

const IMAGE_MIMES: readonly ImageMime[] = ["image/png", "image/jpeg"];

/**
 * Plans the page of a notebook: the parts of each cell, with the form of each result. The plan runs before a page is
 * built. It removes the ANSI sequences of each text, checks each image and sanitises each SVG. A form that fails gives
 * a warning, and the next form is tried. With `strict`, the first form that fails rejects. With `images` false, an image
 * of any kind becomes a note and no image is checked: the `md` output uses that mode.
 */
export function planNotebook(notebook: Notebook, options: NotebookOptions, images: boolean): NotebookPlan {
  const parts: Part[] = [];
  const warnings = warningList(notebook.warnings);
  const unused = new Map<string, number>();
  const tally = (kind: string): void => void unused.set(kind, (unused.get(kind) ?? 0) + 1);
  let imageCount = 0;
  let imageBytes = 0;

  /** Counts one image against the limits of the notebook. */
  const admit = (bytes: number): void => {
    if (imageCount >= MAX_NOTEBOOK_IMAGES) throw new RenderError("E_LIMIT", `the notebook holds more than ${MAX_NOTEBOOK_IMAGES} images (MAX_NOTEBOOK_IMAGES)`, { limit: "maxEmbeddedImages" });
    if (imageBytes + bytes > MAX_NOTEBOOK_IMAGE_BYTES) {
      throw new RenderError("E_LIMIT", `the images of the notebook are more than ${MAX_NOTEBOOK_IMAGE_BYTES} bytes (MAX_NOTEBOOK_IMAGE_BYTES)`, { limit: "maxTotalImageBytes" });
    }
    imageCount += 1;
    imageBytes += bytes;
  };

  const planResult = (output: Extract<NotebookOutput, { kind: "result" }>, cell: number, place: string): void => {
    const { data, count } = output;
    const reasons: string[] = [];
    /** Runs the checks of one form. A fault of the form is a warning, or a rejection with `strict`. */
    const attempt = (mime: string, run: () => Part): Part | undefined => {
      try {
        return run();
      } catch (error) {
        if (!isRenderError(error) || (error.code !== "E_INPUT" && error.code !== "E_LIMIT")) throw error;
        if (options.strict) throw copyError(error, `${place}: the ${mime} output failed its checks: ${error.message}`);
        warnings.warn(`${place}: the ${mime} output is not shown: ${error.message}`);
        reasons.push(`${mime}: ${error.message}`);
        return undefined;
      }
    };
    const svg = data["image/svg+xml"];
    if (!images && (data["image/png"] !== undefined || data["image/jpeg"] !== undefined || svg !== undefined)) {
      parts.push({ kind: "note", cell, text: IMAGE_NOT_SHOWN, reasons });
      return;
    }
    for (const mime of IMAGE_MIMES) {
      const text = data[mime];
      if (text === undefined) continue;
      const part = attempt(mime, () => {
        const image = checkImage(mime, text);
        admit(image.bytes);
        return { kind: "image", cell, image, count };
      });
      if (part !== undefined) return void parts.push(part);
    }
    if (svg !== undefined) {
      const part = attempt("image/svg+xml", () => {
        const bytes = Buffer.byteLength(svg);
        if (bytes > MAX_IMAGE_BYTES) throw new RenderError("E_LIMIT", `the image has ${bytes} bytes; the limit is ${MAX_IMAGE_BYTES} (MAX_IMAGE_BYTES)`, { limit: "maxEmbeddedImageBytes" });
        const clean = sanitizeSvg(svg);
        admit(bytes);
        for (const warning of clean.warnings) warnings.warn(`${place}: the image/svg+xml output: ${warning}`);
        return { kind: "svg", cell, svg: clean.svg, count };
      });
      if (part !== undefined) return void parts.push(part);
    }
    const plain = data["text/plain"];
    const latex = data["text/latex"];
    const shown = plain ?? latex;
    const tex = latex === undefined ? undefined : formulaOf(latex);
    if (tex !== undefined) {
      parts.push({ kind: "formula", cell, tex, fallback: stripAnsi(shown as string), count });
    } else if (shown !== undefined) {
      parts.push({ kind: "text", cell, role: "result", text: stripAnsi(shown), count });
    } else if (reasons.length > 0) {
      parts.push({ kind: "note", cell, text: IMAGE_NOT_SHOWN, reasons });
    } else if (output.other.length > 0) {
      for (const mime of output.other) tally(`the type ${mime}`);
      parts.push({ kind: "note", cell, text: NOT_SHOWN, reasons });
    }
  };

  for (const [index, cell] of notebook.cells.entries()) {
    const number = index + 1;
    if (cell.kind !== "code") {
      if (cell.source.trim() !== "") parts.push({ kind: cell.kind, cell: number, source: cell.source });
      continue;
    }
    if (options.code && cell.source.trim() !== "") parts.push({ kind: "code", cell: number, source: cell.source, count: cell.count });
    if (!options.outputs) continue;
    for (const [at, output] of cell.outputs.entries()) {
      const place = `cell ${number}, output ${at + 1}`;
      if (output.kind === "result") {
        planResult(output, number, place);
      } else if (output.kind === "unknown") {
        tally(`the output_type ${output.type}`);
        parts.push({ kind: "note", cell: number, text: NOT_SHOWN, reasons: [] });
      } else {
        const text = stripAnsi(output.kind === "stream" ? output.text : errorText(output));
        if (text !== "") parts.push({ kind: "text", cell: number, role: output.kind === "stream" ? output.name : "error", text, count: null });
      }
    }
  }
  for (const [kind, outputs] of unused) {
    warnings.warn(`${outputs} output${outputs === 1 ? " is" : "s are"} not shown; the engine does not use ${kind}`);
  }
  return { parts, warnings };
}

/**
 * Reads the options of an ipynb pair. The keys are `strict`, `outputs` and `code`, each a boolean. The `md` pair takes
 * no `strict`. Any other key rejects with E_INPUT.
 */
export function readNotebookOptions(options: Record<string, unknown>, format: string): NotebookOptions {
  const keys = format === "md" ? ["outputs", "code"] : ["strict", "outputs", "code"];
  for (const key of Object.keys(options)) {
    if (!keys.includes(key)) throw new RenderError("E_INPUT", `ipynb to ${format} takes no option ${key}`);
    if (options[key] !== undefined && typeof options[key] !== "boolean") throw new RenderError("E_INPUT", `option ${key} must be true or false`);
  }
  return { strict: options.strict === true, outputs: options.outputs !== false, code: options.code !== false };
}
