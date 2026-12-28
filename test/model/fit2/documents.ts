import TexParser from "@mathjax/src/js/input/tex/TexParser.js";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { checkHtmlDepth, prescanHtmlDepth } from "../../../src/html/convert.ts";
import { readNotebook } from "../../../src/ipynb/reader.ts";
import { parseLean } from "../../../src/lean/index.ts";
import { LIMITS } from "../../../src/limits.ts";
import { readMarkdown } from "../../../src/markdown/reader.ts";
import { mathToMathml } from "../../../src/math/mathml-write.ts";
import { readMathml } from "../../../src/math/mathml.ts";
import { checkMathChars } from "../../../src/math/source.ts";
import { readMdz } from "../../../src/mdz/archive.ts";
import { detectBundles, sanitize } from "../../../src/tex/detect.ts";
import { splitPreamble } from "../../../src/tex/preamble.ts";
import { readXml } from "../../../src/xml/strict.ts";
import { parseYaml } from "../../../src/yaml/index.ts";

const text = (bytes: Uint8Array) => new TextDecoder("utf-8", { fatal: true }).decode(bytes);

function html(bytes: Uint8Array) {
  const source = text(bytes);
  prescanHtmlDepth(source);
  const document = parse(source, { sourceCodeLocationInfo: true });
  const warnings: string[] = [];
  checkHtmlDepth(document, warnings);
  const pending: DefaultTreeAdapterMap["node"][] = [document];
  while (pending.length) {
    const node = pending.pop()!;
    if ("parentNode" in node) node.parentNode = null;
    if ("childNodes" in node) for (const child of node.childNodes) pending.push(child);
    if ("content" in node) pending.push(node.content);
  }
  return { document, warnings };
}

type Token = { offset: number } & ({ command: string } | { text: string } | { group: Token[] });

// The native preamble scanner blanks comments without moving offsets.
// MathJax reads each control sequence. This lexical tree does not expand macros or execute TeX.
function tikz(bytes: Uint8Array) {
  const source = text(bytes);
  const clean = sanitize(source);
  const tokens: Token[] = [];
  const stack = [tokens];
  const cursor = { string: clean, i: 0 };
  while (cursor.i < clean.length) {
    const offset = cursor.i;
    const next = clean[cursor.i++];
    const group = stack.at(-1)!;
    if (next === "\\") {
      group.push({ offset, command: TexParser.prototype.GetCS.call(cursor) });
    } else if (next === "{") {
      const children: Token[] = [];
      group.push({ offset, group: children });
      stack.push(children);
    } else if (next === "}") {
      if (stack.length === 1) throw new Error("unexpected TeX group end");
      stack.pop();
    } else if (!/\s/.test(next)) {
      while (cursor.i < clean.length && !/[\\{}\s]/.test(clean[cursor.i])) cursor.i++;
      group.push({ offset, text: clean.slice(offset, cursor.i) });
    }
  }
  if (stack.length !== 1) throw new Error("unclosed TeX group");
  return { ...detectBundles(source), ...splitPreamble(clean), tokens };
}

export const documents: Record<string, (bytes: Uint8Array) => unknown | Promise<unknown>> = {
  async math(bytes) {
    const source = text(bytes);
    checkMathChars(source, LIMITS.maxMathChars.default);
    const { mathml, warnings } = await mathToMathml(source, { display: true, maxChemChars: LIMITS.maxChemChars.default });
    const xml = readXml(mathml);
    return { root: xml.root, warnings: [...warnings, ...xml.warnings] };
  },
  mathml(bytes) {
    const source = text(bytes);
    const { elements, textChars, warnings } = readMathml(source, LIMITS.maxMathChars.default);
    return { root: readXml(source).root, elements, textChars, warnings };
  },
  markdown: bytes => readMarkdown(text(bytes)),
  // Stored entries alias the input. Use the published byte type for each member, including file-backed fixtures.
  mdz: bytes => readMdz(new Uint8Array(bytes)),
  ipynb: bytes => readNotebook(text(bytes)),
  lean: bytes => parseLean(text(bytes)),
  yaml: bytes => parseYaml(text(bytes)),
  html, tikz,
};

// The offsets of generated MathML refer to the conversion, not the original TeX source.
export const documentPositions = ["mathml", "markdown", "html", "tikz", "lean"];
