import { MAX_NOTEBOOK_CELLS } from "../../../src/ipynb/reader.ts";
import { LIMITS } from "../../../src/limits.ts";
import { readMathml } from "../../../src/math/mathml.ts";
import { readMdz } from "../../../src/mdz/archive.ts";
import { writeStoredZip } from "../../../src/mesh/zip.ts";
import { fixture } from "./fixtures.ts";

const source = (name: string) => new TextDecoder().decode(fixture(name));
const encode = (text: string) => new TextEncoder().encode(text);
const maxMath = LIMITS.maxMathChars.default;

function repeat(target: number, item: (index: number) => string, head = "", tail = "", count = Infinity) {
  let size = Buffer.byteLength(head + tail);
  const parts = [head];
  for (let i = 0; i < count; i++) {
    const next = item(i);
    size += Buffer.byteLength(next);
    if (size > target) break;
    parts.push(next);
  }
  return encode(parts.join("") + tail);
}

function math(target: number) {
  const matrix = source("math").trim();
  return repeat(Math.min(target, maxMath), i =>
    (i ? ", " : "") + matrix.replace(/a_\{(\d+)\}/g, "a_{$1," + i + "}"));
}

function mathml(target: number) {
  const xml = source("mathml");
  const start = xml.indexOf("<mrow>") + "<mrow>".length;
  const end = xml.lastIndexOf("</mrow>");
  const body = xml.slice(start, end);
  const { elements, textChars } = readMathml(xml, maxMath);
  // The math, semantics and outer mrow occur only once.
  const count = Math.floor(Math.min((maxMath - 3) / (elements - 3), maxMath / textChars));
  return repeat(target, () => body, xml.slice(0, start), xml.slice(end), count);
}

function markdown(target: number) {
  const report = source("markdown");
  return repeat(target, i => report.replace(/^#+ .+$/gm, heading => heading + " " + i)
    .replace("(#results)", "(#results-" + i + ")") + "\n");
}

function mdz(target: number) {
  const { files, entryPoint, markdown } = readMdz(fixture("mdz"));
  const header = { name: "manifest.json", data: files.get("manifest.json")! };
  const pack = (data: Uint8Array) => writeStoredZip([header, { name: entryPoint, data }]);
  const overhead = pack(new Uint8Array()).length;
  return pack(repeat(target - overhead, i => markdown.replace(/^#+ .+$/gm, heading => heading + " " + i) + "\n"));
}

function ipynb(target: number) {
  const { cells, ...metadata } = JSON.parse(source("ipynb"));
  return repeat(target, i => (i ? "," : "") + JSON.stringify({ ...cells[i % cells.length], id: "cell-" + i }),
    JSON.stringify(metadata).slice(0, -1) + ',"cells":[', "]}", MAX_NOTEBOOK_CELLS);
}

function lean(target: number) {
  const module = source("lean");
  const start = module.indexOf("namespace Demo");
  // One import for the file and two declarations per namespace.
  const count = Math.floor((LIMITS.maxLeanEntries.default - 1) / 2);
  return repeat(target, i => module.slice(start).replace(/\bDemo\b/g, "Demo" + i) + "\n", module.slice(0, start), "", count);
}

function yaml(target: number) {
  const sensor = source("yaml").trimEnd().replace(/^/gm, "  ");
  return repeat(target, i => "-\n" + sensor.replace("T-07", "T-07-" + i) + "\n");
}

function html(target: number) {
  const page = source("html");
  const start = page.indexOf("<section>");
  const end = page.lastIndexOf("</section>") + "</section>".length;
  const body = page.slice(start, end);
  return repeat(target, i => body.replace(/dot-1|plotly-3/g, id => id + "-" + i) + "\n",
    page.slice(0, start), page.slice(end));
}

function tikz(target: number) {
  const picture = source("tikz");
  const start = picture.indexOf("  \\node");
  const end = picture.lastIndexOf("\\end{tikzpicture}");
  const body = picture.slice(start, end);
  return repeat(target, i => body.replace(/\b[ab]\b/g, name => name + i), picture.slice(0, start), picture.slice(end));
}

export const documentsSize: Record<string, (targetBytes: number) => Uint8Array> = {
  math, mathml, markdown, mdz, ipynb, html, tikz, lean, yaml,
};
export const documentsCaps: Record<string, { bytes: number; key?: string }> = {
  math: { bytes: math(Infinity).length, key: "maxMathChars" },
  mathml: { bytes: mathml(Infinity).length, key: "maxMathChars" },
  ipynb: { bytes: ipynb(Infinity).length },
  lean: { bytes: lean(Infinity).length },
};
export const documentsNotes: Record<string, string> = {
  math: "Repeat matrices with distinct subscripts up to the 8000-character limit.",
  mathml: "Repeat the formula in one row up to 8000 elements or token characters.",
  markdown: "Repeat sections with distinct headings and links. Rendering has a separate limit of 64 diagram blocks.",
  mdz: "Keep the manifest and entry point. Repeat the Markdown with distinct headings in one stored ZIP file.",
  ipynb: "Repeat cells with their outputs and new IDs up to 2000 cells. Rendering limits diagrams and formulas to 64.",
  lean: "Keep one import. Copy each pair of declarations in a new namespace up to the fixed entry limit.",
  yaml: "Repeat the sensor records in a sequence with distinct sensor names.",
  html: "Repeat body sections with new IDs and matching references. Parse offline without script execution.",
  tikz: "Repeat named node pairs and arrows under one preamble. Check the lexical model without running TeX.",
};
