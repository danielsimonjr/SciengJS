/**
 * The Markdown writer of a DMN file: a heading with the name of the definitions, one pipe table for each decision
 * table, and the list of the requirements. Each text of the file goes through `escapeDmnMarkdown`, so a text cannot
 * divide a cell, end a row or write markup. The writer shows the text of a FEEL expression and never evaluates it.
 * The work is linear in the text of the model.
 */
import { Buffer } from "node:buffer";
import { RenderError } from "../errors.ts";
import { FORBIDDEN_CHAR_WARNING, xmlSafe } from "../svg/safe.ts";
import type { DmnModel, DmnNode, DmnNodeKind, DmnTable } from "./model.ts";

/** A line end of a text, in each form that a viewer knows, and a tab. */
const LINE_ENDS = /\r\n|[\n\r\t\u000b\u000c\u0085\u2028\u2029]/g;
/** The characters that get a backslash: each one can divide a cell or open markup in a Markdown viewer. */
const MARKUP = /[\\`*_[\]<|&~#]/g;
/** The spaces at the start and at the end of a text. */
const END_SPACES = /^ +| +$/g;

/** The words of each node kind in a line of the requirements. */
const KIND_WORDS: Readonly<Record<DmnNodeKind, string>> = {
  decision: "decision",
  input: "input data",
  knowledge: "business knowledge model",
  source: "knowledge source",
};

/**
 * Escapes one text of the file for a Markdown document. Each line end and each tab becomes one space, the spaces at
 * the ends go away, and a backslash goes before each character that can divide a cell of a pipe table or open markup.
 * The result holds no line end and no raw HTML.
 */
export function escapeDmnMarkdown(text: string): string {
  return text.replace(LINE_ENDS, " ").replace(END_SPACES, "").replace(MARKUP, "\\$&");
}

/** The name of a node in the document, or the text `(no name)` for a node with an empty name. */
function shown(name: string): string {
  const escaped = escapeDmnMarkdown(name);
  return escaped === "" ? "(no name)" : escaped;
}

/** One header cell: the prefix of its group, then the first text, then the second text in parentheses when it is different. */
function headerCell(prefix: string, first: string, second: string): string {
  const main = escapeDmnMarkdown(first);
  const other = escapeDmnMarkdown(second);
  if (main === "") return other === "" ? prefix : `${prefix}: ${other}`;
  return other === "" || other === main ? `${prefix}: ${main}` : `${prefix}: ${main} (${other})`;
}

/** One row of a pipe table. */
function row(cells: readonly string[]): string {
  return `| ${cells.join(" | ")} |`;
}

/** The lines of one decision table: the heading, the hit policy and the pipe table. */
function tableLines(name: string, table: DmnTable): string[] {
  const header = [
    "#",
    ...table.inputs.map((input) => headerCell("in", input.label, input.expression)),
    ...table.outputs.map((output) => headerCell("out", output.label, output.name)),
    ...table.annotations.map((annotation) => headerCell("note", annotation, "")),
  ];
  const rules = table.rules.map((rule, index) =>
    row([
      String(index + 1),
      ...rule.inputs.map((entry) => escapeDmnMarkdown(entry) || "-"),
      ...rule.outputs.map(escapeDmnMarkdown),
      ...table.annotations.map((_, column) => escapeDmnMarkdown(rule.annotations[column] ?? "")),
    ]),
  );
  const policy = table.aggregation === undefined ? table.hitPolicy : `${table.hitPolicy} (${table.aggregation})`;
  return [`## ${shown(name)}`, "", `Hit policy: ${policy}`, "", row(header), `|${"---|".repeat(header.length)}`, ...rules];
}

/**
 * Writes the Markdown document of one model. With a decision, the document holds the table of that decision and the
 * requirements that the decision holds. Without one, it holds each decision table and each requirement of the file.
 */
export function writeDmnMarkdown(model: DmnModel, decision?: DmnNode): string {
  const title = escapeDmnMarkdown(model.name);
  const parts: string[][] = [[`# ${title === "" ? "Decision model" : title}`]];
  const holders = decision === undefined ? model.nodes.filter((node) => node.table !== undefined) : [decision];
  for (const node of holders) parts.push(tableLines(node.name, node.table!));
  const requirements = decision === undefined ? model.requirements : model.requirements.filter((requirement) => requirement.to === decision.key);
  if (requirements.length > 0) {
    const lines = requirements.map((requirement) => {
      const holder = model.nodes[requirement.to]!;
      const needed = model.nodes[requirement.from]!;
      return `- ${KIND_WORDS[holder.kind]} ${shown(holder.name)} requires ${KIND_WORDS[needed.kind]} ${shown(needed.name)} (${requirement.kind})`;
    });
    parts.push(["## Requirements", "", ...lines]);
  }
  return parts.map((part) => part.join("\n")).join("\n\n") + "\n";
}

/**
 * The bytes of one Markdown document, with the warnings of the render. The document goes through the
 * forbidden-character rule, and a changed character adds the warning of that rule. A document over maxMemoryMb, in
 * UTF-8 bytes, rejects with E_LIMIT.
 */
export function dmnMarkdownOutput(document: string, warnings: readonly string[], maxMemoryMb: number): { bytes: Uint8Array; warnings: string[] } {
  const text = xmlSafe(document);
  const limitBytes = Math.floor(maxMemoryMb * 1048576);
  const size = Buffer.byteLength(text, "utf8");
  if (size > limitBytes) {
    throw new RenderError("E_LIMIT", `the md output needs ${size} bytes; the limit of maxMemoryMb is ${limitBytes} bytes`, { limit: "maxMemoryMb" });
  }
  return { bytes: new TextEncoder().encode(text), warnings: text === document ? [...warnings] : [...warnings, FORBIDDEN_CHAR_WARNING] };
}
