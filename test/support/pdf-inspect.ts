// A small reader for the pdf that the browser stage prints. It reads the page boxes, the image and font objects, and the
// operators of the content streams. It reads no more of the format than the tests need.
import { constants, inflateSync } from "node:zlib";

/** What a test reads from one pdf. */
export interface PdfInfo {
  /** The count of page objects. */
  pages: number;
  /** The media box of each page in points: left, bottom, right, top. */
  boxes: number[][];
  /** The count of image objects. A vector drawing has none. */
  images: number;
  /** The count of font objects. A drawing with text that stays text has at least one. */
  fonts: number;
  /** The operators of the content streams, by name: m, l, c, re, S, f, BT, TJ and the others. */
  operators: Map<string, number>;
  /** The stroke colours of the content streams, as red, green and blue between 0 and 1. */
  strokeColors: number[][];
  /** The code points that the font maps (ToUnicode) can show, so the text of the drawing is real text. */
  mappedCodePoints: Set<number>;
}

function inflateStreams(buf: Buffer): string[] {
  const text = buf.toString("latin1");
  const out: string[] = [];
  const open = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = open.exec(text)) !== null) {
    const start = match.index + match[0].length;
    const end = text.indexOf("endstream", start);
    if (end < 0) break;
    try {
      out.push(inflateSync(buf.subarray(start, end), { finishFlush: constants.Z_SYNC_FLUSH }).toString("latin1"));
    } catch {
      // A font file or an image: not text, not a content stream.
    }
    open.lastIndex = end + "endstream".length;
  }
  return out;
}

/** Reads the facts that the tests check from the bytes of a pdf. */
export function inspectPdf(bytes: Uint8Array): PdfInfo {
  const buf = Buffer.from(bytes);
  const text = buf.toString("latin1");
  const boxes = [...text.matchAll(/\/MediaBox\s*\[([^\]]*)\]/g)].map((m) => m[1]!.trim().split(/\s+/).map(Number));
  const operators = new Map<string, number>();
  const strokeColors: number[][] = [];
  const mappedCodePoints = new Set<number>();
  for (const stream of inflateStreams(buf)) {
    if (stream.includes("begincmap")) {
      for (const block of stream.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
        for (const pair of block[1]!.matchAll(/<[0-9a-fA-F]+>\s*<([0-9a-fA-F]+)>/g)) mappedCodePoints.add(parseInt(pair[1]!, 16));
      }
      for (const block of stream.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
        for (const range of block[1]!.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
          const [low, high, first] = [range[1]!, range[2]!, range[3]!].map((hex) => parseInt(hex, 16)) as [number, number, number];
          for (let code = low; code <= high; code++) mappedCodePoints.add(first + code - low);
        }
      }
      continue;
    }
    const tokens = stream.split(/\s+/);
    tokens.forEach((token, index) => {
      if (/^[A-Za-z][A-Za-z*]?$/.test(token)) operators.set(token, (operators.get(token) ?? 0) + 1);
      if (token === "RG" && index >= 3) strokeColors.push(tokens.slice(index - 3, index).map(Number));
    });
  }
  return {
    pages: (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length,
    boxes,
    images: (text.match(/\/Subtype\s*\/Image/g) ?? []).length,
    fonts: (text.match(/\/Type\s*\/Font(?![a-zA-Z])/g) ?? []).length,
    operators,
    strokeColors,
    mappedCodePoints,
  };
}

/** The count of path construction operators of a pdf: move, line, curve and rectangle. */
export function pathOperatorCount(info: PdfInfo): number {
  return ["m", "l", "c", "re"].reduce((sum, op) => sum + (info.operators.get(op) ?? 0), 0);
}

/** The count of text showing operators of a pdf. */
export function textOperatorCount(info: PdfInfo): number {
  return (info.operators.get("TJ") ?? 0) + (info.operators.get("Tj") ?? 0);
}

/** The pdf bytes with the creation date and the modification date blanked. Chrome writes both, so two renders differ only there. */
export function withoutDates(bytes: Uint8Array): Buffer {
  const text = Buffer.from(bytes).toString("latin1").replace(/\/(CreationDate|ModDate) \([^)]*\)/g, "/$1 ()");
  return Buffer.from(text, "latin1");
}

/** True when a stroke colour of the pdf is within 0.01 of the given colour, a #rrggbb text. */
export function hasStrokeColor(info: PdfInfo, hex: string): boolean {
  const want = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return info.strokeColors.some((got) => got.length === 3 && got.every((v, i) => Math.abs(v - want[i]!) < 0.01));
}
