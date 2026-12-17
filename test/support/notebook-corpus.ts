// The notebooks of test/corpus/ipynb. Each one is written here by hand: no notebook comes from a download or from a
// run of Jupyter. `bun test/support/notebook-corpus.ts` writes the files again, and a test checks that they agree.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tinyPng } from "./notebook-images.ts";

const ESC = "\u001b";
const PNG = `${Buffer.from(tinyPng(4, 3, [0, 102, 204])).toString("base64")}\n`;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20"><defs><linearGradient id="g"><stop offset="0" stop-color="#06c"/><stop offset="1" stop-color="#c60"/></linearGradient></defs><rect width="40" height="20" fill="url(#g)"/></svg>';

const METADATA = { kernelspec: { display_name: "Python 3", language: "python", name: "python3" }, language_info: { name: "python", version: "3.12.0" } };

const notebook = (cells: unknown[], metadata: unknown = METADATA): string => `${JSON.stringify({ cells, metadata, nbformat: 4, nbformat_minor: 5 }, null, 1)}\n`;

const markdown = (...source: string[]): unknown => ({ cell_type: "markdown", metadata: {}, source });
const code = (count: number | null, source: string[], outputs: unknown[]): unknown => ({ cell_type: "code", execution_count: count, metadata: {}, outputs, source });

/** A notebook with each cell kind and each output kind. */
const ANALYSIS = notebook([
  markdown("# Damped oscillation\n", "\n", "The model has *two* parameters. The data flow is:\n", "\n", "```dot\n", "digraph { rankdir=LR; data -> fit -> report }\n", "```\n"),
  code(1, ["import math\n", "print('samples:', 4)"], [{ name: "stdout", output_type: "stream", text: ["samples: 4\n"] }]),
  code(2, ["math.sqrt(2)"], [{ data: { "text/plain": ["1.4142135623730951"], "text/html": ["<b>1.4142135623730951</b>"] }, execution_count: 2, metadata: {}, output_type: "execute_result" }]),
  code(3, ["plot(x, y)"], [{ data: { "image/png": PNG, "text/plain": ["<Figure size 4x3 with 1 Axes>"] }, metadata: {}, output_type: "display_data" }]),
  code(4, ["1 / 0"], [
    { name: "stderr", output_type: "stream", text: `${ESC}[33mwarning:${ESC}[0m division\n` },
    {
      ename: "ZeroDivisionError",
      evalue: "division by zero",
      output_type: "error",
      traceback: [`${ESC}[0;31mZeroDivisionError${ESC}[0m                         Traceback (most recent call last)`, `${ESC}[0;32m----> 1${ESC}[0m ${ESC}[38;5;241m1${ESC}[39m ${ESC}[38;5;241m/${ESC}[39m ${ESC}[38;5;241m0${ESC}[39m`, `${ESC}[0;31mZeroDivisionError${ESC}[0m: division by zero`],
    },
  ]),
  { cell_type: "raw", metadata: {}, source: ["<b>raw text</b> stays text\n"] },
  code(5, ["Math(r'e^{i\\pi} + 1 = 0')"], [{ data: { "text/latex": ["$\\displaystyle e^{i\\pi} + 1 = 0$"], "text/plain": ["<IPython.core.display.Math object>"] }, execution_count: 5, metadata: {}, output_type: "execute_result" }]),
  code(6, ["SVG(data)"], [{ data: { "image/svg+xml": [SVG], "text/plain": ["<IPython.core.display.SVG object>"] }, execution_count: 6, metadata: {}, output_type: "execute_result" }]),
  code(7, ["widget", ""], [
    { data: { "application/vnd.jupyter.widget-view+json": { model_id: "0", version_major: 2, version_minor: 0 }, "text/html": ["<script>alert(1)</script>"] }, metadata: {}, output_type: "display_data" },
    { data: { "application/javascript": ["alert(1)"] }, metadata: {}, output_type: "display_data" },
  ]),
  markdown("## End\n", "\n", "| key | value |\n", "|---|--:|\n", "| a | 1 |"),
]);

/** A notebook of R with text only. Each source is one string. */
const TEXT_ONLY = notebook(
  [
    { cell_type: "markdown", metadata: {}, source: "# Text\n\nA paragraph with `code` and <i>raw HTML</i>." },
    { cell_type: "code", execution_count: null, metadata: {}, outputs: [], source: "x <- c(1, 2)\nmean(x)" },
    { cell_type: "code", execution_count: 1, metadata: {}, outputs: [{ data: { "text/plain": "[1] 1.5" }, execution_count: 1, metadata: {}, output_type: "execute_result" }], source: "mean(x)" },
  ],
  { language_info: { name: "R" } },
);

/** The notebooks of the corpus, by file name. */
export const NOTEBOOKS: Record<string, string> = { "analysis.ipynb": ANALYSIS, "text-only.ipynb": TEXT_ONLY };

/** The notebooks that the reader rejects, by file name, each with its code and its message. */
export const BAD_NOTEBOOKS: Record<string, { source: string; code: string; message: string }> = {
  "not-json.ipynb": { source: '{ "nbformat": 4, cells: [] }\n', code: "E_INPUT", message: "the notebook source must be JSON: " },
  "format-3.ipynb": { source: `${JSON.stringify({ nbformat: 3, nbformat_minor: 0, metadata: {}, worksheets: [{ cells: [] }] }, null, 1)}\n`, code: "E_UNSUPPORTED", message: "the notebook has format 3; the engine reads format 4 only" },
  "no-cells.ipynb": { source: `${JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {} }, null, 1)}\n`, code: "E_INPUT", message: "the key cells of the notebook must be a list" },
  "bad-cell.ipynb": { source: notebook([markdown("# a"), { cell_type: "heading", level: 1, source: ["old"] }]), code: "E_INPUT", message: "cell 2: the cell_type must be markdown, code or raw" },
  "bad-output.ipynb": { source: notebook([code(1, ["x"], [{ name: "stdout", output_type: "stream", text: "" }, { name: "log", output_type: "stream", text: "" }])]), code: "E_INPUT", message: "cell 1, output 2: the name of a stream must be stdout or stderr" },
  "bad-data.ipynb": { source: notebook([code(1, ["x"], [{ data: { "image/png": { base64: "AAAA" } }, metadata: {}, output_type: "display_data" }])]), code: "E_INPUT", message: "cell 1, output 1: the value of image/png must be a string or a list of strings" },
};

if (import.meta.main) {
  const folder = join(import.meta.dir, "..", "corpus", "ipynb");
  mkdirSync(join(folder, "bad"), { recursive: true });
  for (const [name, text] of Object.entries(NOTEBOOKS)) writeFileSync(join(folder, name), text);
  for (const [name, bad] of Object.entries(BAD_NOTEBOOKS)) writeFileSync(join(folder, "bad", name), bad.source);
}
