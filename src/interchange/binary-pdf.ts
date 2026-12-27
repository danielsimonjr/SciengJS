import { limitError } from "../errors.ts";
import { pngRows, writeRgbPng } from "../fits/png.ts";
import { LIMITS } from "../limits.ts";
import { check, checkSize, inflate } from "./binary-check.ts";
import { pageSvg } from "./binary-page.ts";
import { pngSvg } from "./media.ts";

interface PdfObject {
  dict: string;
  data?: Uint8Array;
}

/** SciengJS and Chromium emit a single classic xref table. Never search for object delimiters in binary streams. */
function objects(bytes: Uint8Array): Map<number, PdfObject> {
  const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("latin1");
  check(/^%PDF-1\.[0-7]\r?\n/.test(text));
  const start = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(text.slice(-1024));
  check(start);
  const xref = Number(start[1]);
  const header = /^xref\r?\n0 (\d+)\r?\n/.exec(text.slice(xref, xref + 48));
  check(header);
  const count = Number(header[1]);
  if (count > 100000) throw limitError("maxMemoryMb", "PDF preview exceeds the object budget");
  const entries: { id: number; at: number }[] = [];
  const line = /(\d{10}) \d{5} ([nf]) ?\r?\n/y;
  line.lastIndex = xref + header[0].length;
  for (let id = 0; id < count; id++) {
    const row = line.exec(text);
    check(row);
    if (row[2] === "n") entries.push({ id, at: Number(row[1]) });
  }
  const root = /^trailer\s*<<[\s\S]*?\/Root\s+(\d+) 0 R/.exec(text.slice(line.lastIndex));
  check(root);
  entries.sort((a, b) => a.at - b.at);
  const result = new Map<number, PdfObject>();
  for (const [i, { id, at }] of entries.entries()) {
    const end = entries[i + 1]?.at ?? xref;
    check(at < end && end <= xref);
    const obj = text.slice(at, end).trimEnd();
    check(obj.startsWith(id + " 0 obj") && obj.endsWith("endobj"));
    const marker = />>\s*stream\r?\n/.exec(obj);
    const dict = marker ? obj.slice(0, marker.index + 2) : obj;
    if (marker) {
      const offset = marker.index + marker[0].length;
      const length = Number(/\/Length\s+(\d+)\b/.exec(dict)?.[1]);
      check(offset + length <= obj.length && /^\s*endstream\s+endobj$/.test(obj.slice(offset + length)));
      result.set(id, { dict, data: bytes.subarray(at + offset, at + offset + length) });
    } else result.set(id, { dict });
  }
  check(/\/Type\s*\/Catalog\b/.test(result.get(Number(root[1]))?.dict ?? ""));
  return result;
}

/** Convert only image rows, never annotations, actions or embedded model data. */
function imageSvg({ dict, data }: PdfObject, budget: number): string {
  check(data && /\/ColorSpace\s*\/DeviceRGB\b/.test(dict) && /\/BitsPerComponent\s+8\b/.test(dict) && /\/Filter\s*\/FlateDecode\b/.test(dict));
  const width = Number(/\/Width\s+(\d+)/.exec(dict)?.[1]), height = Number(/\/Height\s+(\d+)/.exec(dict)?.[1]);
  check(width > 0 && height > 0);
  if (Math.max(width, height) > LIMITS.maxImageSide.default) throw limitError("maxImageSide", "PDF image too wide or tall");
  if (width * height > LIMITS.maxImagePixels.default) throw limitError("maxImagePixels", "PDF image has too many pixels");
  const filtered = /\/Predictor\s+15\b/.test(dict);
  const stride = width * 3 + Number(filtered);
  checkSize(stride * height * 2, budget);
  const rows = inflate(data, stride * height);
  check(rows.length === stride * height);
  if (!filtered) return pngSvg(writeRgbPng(width, height, rows));
  check(/\/Colors\s+3\b/.test(dict) && Number(/\/Columns\s+(\d+)/.exec(dict)?.[1]) === width);
  for (let i = 0; i < rows.length; i += stride) check(rows[i] <= 4);
  return pngSvg(pngRows(width, height, rows, 2));
}

/** Validate the container before pass-through. Read only the static graphics needed for other exports. */
export function pdfPreview(bytes: Uint8Array, three: boolean, preserve: boolean, budget: number): { svg?: string; warning: string } {
  const file = objects(bytes);
  const all = [...file.values()];
  const page = all.find(o => /\/Type\s*\/Page\b/.test(o.dict));
  check(page);
  const poster = all.find(o => /\/Subtype\s*\/Image\b/.test(o.dict));
  const model = all.find(o => /\/Type\s*\/3D\b/.test(o.dict) && /\/Subtype\s*\/(U3D|PRC)\b/.test(o.dict));
  if (three) check(model?.data?.length && poster?.data?.length);
  if (preserve) return { warning: "Original PDF bytes retained. Treat the file as untrusted. It can contain active content." };
  if (model && poster) return { svg: imageSvg(poster, budget), warning: "Static 3D PDF poster only. The model and actions are omitted." };
  const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(page.dict);
  const width = Number(box?.[1]), height = Number(box?.[2]);
  check(width > 0 && height > 0 && Number.isFinite(width + height));
  function stream(id: number): string {
    const item = file.get(id);
    check(item?.data);
    check(!/\/Filter\b/.test(item.dict) || /\/Filter\s*\/FlateDecode\b/.test(item.dict));
    const data = /\/FlateDecode\b/.test(item.dict) ? inflate(item.data, budget) : item.data;
    checkSize(data.length, budget);
    budget -= data.length;
    return Buffer.from(data.buffer, data.byteOffset, data.length).toString("latin1");
  }
  const contents = stream(Number(/\/Contents\s+(\d+) 0 R/.exec(page.dict)?.[1]));
  const fonts = new Map<string, string>();
  let references = 0;
  for (const [, name, id] of page.dict.matchAll(/\/(F\d+)\s+(\d+) 0 R/g)) {
    if (++references > 64) break;
    const font = file.get(Number(id));
    if (!font || font.dict.length > 16384) continue;
    const ref = /\/ToUnicode\s+(\d+) 0 R/.exec(font.dict);
    if (ref && !fonts.has(name)) fonts.set(name, stream(Number(ref[1])));
  }
  const svg = pageSvg(width, height, contents, fonts, budget);
  if (svg) return { svg, warning: "Approximate first page only. Paths and simple text may differ. Images, clipping, effects and actions are omitted." };
  if (poster && /\/DeviceRGB\b/.test(poster.dict) && /\/FlateDecode\b/.test(poster.dict)) {
    return { svg: imageSvg(poster, budget), warning: "Only the first PDF image is shown. Page layout and actions are omitted." };
  }
  return {
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="400"><rect width="700" height="400" fill="#eff4fa"/>' +
      '<rect x="40" y="40" width="' + width / Math.max(width, height) * 240 + '" height="' + height / Math.max(width, height) * 240 +
      '" fill="white" stroke="#315872"/><g fill="#15364c" font-size="20" font-family="sans-serif">' +
      '<text x="320" y="80">PDF inspection</text><text x="320" y="128">Page size in points</text>' +
      '<text x="320" y="160">' + width + " × " + height + '</text><text x="320" y="208">' + file.size + ' objects</text>' +
      '<text x="320" y="240">' + contents.length + ' content bytes</text></g></svg>',
    warning: "File inspection only. No supported first page drawing commands were found.",
  };
}
