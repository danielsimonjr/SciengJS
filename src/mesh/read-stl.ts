import { RenderError, inputError } from "../errors.ts";
import { parseAsciiFloat } from "./ascii-number.ts";
import { MESH_NAME_MAX, type CadMesh } from "./read.ts";

/** The bytes of the header of a binary STL file. */
const HEADER_BYTES = 80;
/** The bytes before the first facet of a binary STL file: the header and the facet count. */
const FIRST_FACET = HEADER_BYTES + 4;
/** The bytes of one binary facet: a normal, three vertices (12 floats) and an attribute word. */
const FACET_BYTES = 50;
/** The bytes of the normal of a binary facet. The reader counts nonzero normals only. */
const NORMAL_BYTES = 12;
/** A facet of an ASCII file takes not less than this number of bytes: 21 words and the blanks between them. */
const MIN_ASCII_FACET_BYTES = 80;
/** The longest word of an ASCII file, in bytes. A key word or a number is shorter. */
const MAX_WORD_BYTES = 64;
/** The name of a mesh whose file gives no name. */
const DEFAULT_NAME = "model";
/** The line feed byte. */
const LF = 0x0a;

const TEXT_DECODER = new TextDecoder();

/** Whether the byte is a blank of an ASCII file: a space, a tab, a line feed, a vertical tab, a form feed or a carriage return. */
function isBlank(byte: number): boolean {
  return byte === 0x20 || (byte >= 0x09 && byte <= 0x0d);
}

/** Decodes an ASCII byte slice `[start, end)` to a JS string for error messages. */
function sliceAscii(bytes: Uint8Array, start: number, end: number): string {
  let out = "";
  for (let i = start; i < end; i++) out += String.fromCharCode(bytes[i]!);
  return out;
}

/** Whether `bytes[start..end)` equals the lowercase ASCII `expected`, case-insensitively on ASCII letters. */
function matchesWord(bytes: Uint8Array, start: number, end: number, expected: string): boolean {
  const len = expected.length;
  if (end - start !== len) return false;
  for (let i = 0; i < len; i++) {
    const b = bytes[start + i]!;
    const lower = b >= 0x41 && b <= 0x5a ? b | 0x20 : b;
    if (lower !== expected.charCodeAt(i)) return false;
  }
  return true;
}

/**
 * The facet count of a binary STL file, or undefined when the bytes are not a binary file. A file is binary when its
 * length is exactly the header, the count and 50 bytes for each facet of the count. The first word is not read,
 * because the header of a binary file can start with "solid".
 */
export function binaryFacetCount(bytes: Uint8Array): number | undefined {
  if (bytes.byteLength < FIRST_FACET) return undefined;
  const count = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(HEADER_BYTES, true);
  return FIRST_FACET + FACET_BYTES * count === bytes.byteLength ? count : undefined;
}

/** Whether the bytes start with the word "solid" in any letter case, after optional blanks. A blank or the end follows the word. */
export function startsWithSolid(bytes: Uint8Array): boolean {
  let at = 0;
  while (at < bytes.byteLength && isBlank(bytes[at]!)) at++;
  const word = "solid";
  for (let i = 0; i < word.length; i++) {
    if (((bytes[at + i] ?? 0) | 0x20) !== word.charCodeAt(i)) return false;
  }
  const after = at + word.length;
  return after >= bytes.byteLength || isBlank(bytes[after]!);
}

/** The indices of a mesh whose triangles share no vertex: 0, 1, 2 and so on. */
function ownIndices(facets: number): Uint32Array {
  const len = facets * 3;
  const indices = new Uint32Array(len);
  for (let i = 0; i < len; i++) indices[i] = i;
  return indices;
}

/** One mesh of an STL file: its facets as triangles with three vertices each, with no colour. */
function meshOf(name: string, positions: Float32Array): CadMesh {
  const facets = positions.length / 9;
  return { name, positions, normals: undefined, indices: ownIndices(facets), faces: [{ first: 0, last: facets - 1, color: null }] };
}

/** The E_LIMIT error of a file with more facets than the limit. */
function facetLimit(found: string, maxFacets: number, line?: number): RenderError {
  return new RenderError("E_LIMIT", `the stl file has ${found} facets; the limit is ${maxFacets}`, { line, limit: "maxCadFacets" });
}

/** Reads a binary STL file of the given facet count. The count agrees with the byte length, so the allocation is not larger than the file. */
function readBinary(bytes: Uint8Array, count: number, maxFacets: number, warnings: string[]): CadMesh[] {
  if (count > maxFacets) throw facetLimit(String(count), maxFacets);
  if (count === 0) return [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let normals = 0;
  let attributes = 0;
  const positions = new Float32Array(count * 9);
  let from = FIRST_FACET + NORMAL_BYTES;
  let p = 0;
  for (let facet = 0; facet < count; facet++) {
    if (view.getFloat32(from - 12, true) !== 0 || view.getFloat32(from - 8, true) !== 0 || view.getFloat32(from - 4, true) !== 0) normals++;
    if (view.getUint16(from + 36, true) !== 0) attributes++;
    const v0 = view.getFloat32(from, true);
    const v1 = view.getFloat32(from + 4, true);
    const v2 = view.getFloat32(from + 8, true);
    const v3 = view.getFloat32(from + 12, true);
    const v4 = view.getFloat32(from + 16, true);
    const v5 = view.getFloat32(from + 20, true);
    const v6 = view.getFloat32(from + 24, true);
    const v7 = view.getFloat32(from + 28, true);
    const v8 = view.getFloat32(from + 32, true);
    if (!Number.isFinite(v0 + v1 + v2 + v3 + v4 + v5 + v6 + v7 + v8)) {
      for (let k = 0; k < 9; k++) {
        const value = view.getFloat32(from + 4 * k, true);
        if (!Number.isFinite(value)) {
          throw new RenderError("E_INPUT", `facet ${facet + 1} of the stl file has the coordinate ${value}; a coordinate is a finite number`);
        }
      }
    }
    positions[p] = v0;
    positions[p + 1] = v1;
    positions[p + 2] = v2;
    positions[p + 3] = v3;
    positions[p + 4] = v4;
    positions[p + 5] = v5;
    positions[p + 6] = v6;
    positions[p + 7] = v7;
    positions[p + 8] = v8;
    p += 9;
    from += FACET_BYTES;
  }
  for (let i = 0; i < HEADER_BYTES; i++) {
    if (bytes[i] !== 0) {
      warnings.push("the reader ignores binary STL header (1 in the file)");
      break;
    }
  }
  if (normals > 0) warnings.push(`the reader ignores facet normal (${normals} in the file)`);
  if (attributes > 0) warnings.push(`the reader ignores attribute word (${attributes} in the file)`);
  return [meshOf(DEFAULT_NAME, positions)];
}

/** The reader state of an ASCII file: the position of the next byte, its line, and the last word span. */
interface Scan {
  bytes: Uint8Array;
  at: number;
  line: number;
  wordLine: number;
  wordStart: number;
  wordEnd: number;
}

/** Scans the next word span into `scan.wordStart..scan.wordEnd`, returning false at EOF. */
function nextWordSpan(scan: Scan): boolean {
  const bytes = scan.bytes;
  const len = bytes.byteLength;
  let at = scan.at;
  let line = scan.line;
  while (at < len) {
    const b = bytes[at]!;
    if (b <= 0x20 && (b === 0x20 || (b >= 0x09 && b <= 0x0d))) {
      if (b === LF) line++;
      at++;
    } else {
      break;
    }
  }
  scan.line = line;
  if (at >= len) {
    scan.at = at;
    return false;
  }
  scan.wordLine = line;
  const start = at;
  const maxEnd = start + MAX_WORD_BYTES;
  while (at < len) {
    const b = bytes[at]!;
    if (b <= 0x20 && (b === 0x20 || (b >= 0x09 && b <= 0x0d))) break;
    if (at === maxEnd) throw inputError(line, `a word of the stl file is longer than ${MAX_WORD_BYTES} characters`);
    at++;
  }
  scan.wordStart = start;
  scan.wordEnd = at;
  scan.at = at;
  return true;
}

/** Scans the next word span or rejects at EOF. */
function needWordSpan(scan: Scan, expected: string): void {
  if (!nextWordSpan(scan)) throw inputError(scan.line, `the stl file ends where ${expected} must be`);
}

/** Reads the given key word, in any letter case. Any other word rejects with E_INPUT. */
function keyWord(scan: Scan, expected: string): void {
  needWordSpan(scan, `"${expected}"`);
  if (!matchesWord(scan.bytes, scan.wordStart, scan.wordEnd, expected)) {
    const word = sliceAscii(scan.bytes, scan.wordStart, scan.wordEnd);
    throw inputError(scan.wordLine, `the stl file has "${word}" where "${expected}" must be`);
  }
}

/** Reads one number that a single-precision float can hold. Any other word rejects with E_INPUT. */
function numberWord(scan: Scan): number {
  needWordSpan(scan, "a number");
  const value = parseAsciiFloat(scan.bytes, scan.wordStart, scan.wordEnd);
  if (!Number.isFinite(Math.fround(value))) {
    const word = sliceAscii(scan.bytes, scan.wordStart, scan.wordEnd);
    throw inputError(scan.wordLine, `the stl file has "${word}" where a finite number must be`);
  }
  return value;
}

/** Reads the rest of the line as a name: the text without the blanks at its ends, cut to MESH_NAME_MAX characters. */
function restOfLine(scan: Scan): string {
  const bytes = scan.bytes;
  const len = bytes.byteLength;
  const from = scan.at;
  while (scan.at < len && bytes[scan.at] !== LF) scan.at++;
  return TEXT_DECODER.decode(bytes.subarray(from, scan.at)).trim().slice(0, MESH_NAME_MAX);
}

/**
 * Reads an ASCII STL file: one or more solids, each one mesh. The room for the vertices comes from the byte length,
 * because a facet takes not less than MIN_ASCII_FACET_BYTES bytes. So the allocation is not larger than the file.
 */
function readAscii(bytes: Uint8Array, maxFacets: number): CadMesh[] {
  const scan: Scan = { bytes, at: 0, line: 1, wordLine: 1, wordStart: 0, wordEnd: 0 };
  const positions = new Float32Array(Math.min(maxFacets, Math.floor(bytes.byteLength / MIN_ASCII_FACET_BYTES)) * 9);
  const meshes: CadMesh[] = [];
  let facets = 0;
  while (nextWordSpan(scan)) {
    if (!matchesWord(bytes, scan.wordStart, scan.wordEnd, "solid")) {
      const word = sliceAscii(bytes, scan.wordStart, scan.wordEnd);
      throw inputError(scan.wordLine, `the stl file has "${word}" where "solid" must be`);
    }
    const name = restOfLine(scan);
    const first = facets;
    for (;;) {
      needWordSpan(scan, `"facet" or "endsolid"`);
      if (matchesWord(bytes, scan.wordStart, scan.wordEnd, "endsolid")) break;
      if (!matchesWord(bytes, scan.wordStart, scan.wordEnd, "facet")) {
        const next = sliceAscii(bytes, scan.wordStart, scan.wordEnd).toLowerCase();
        throw inputError(scan.wordLine, `the stl file has "${next}" where "facet" or "endsolid" must be`);
      }
      if (facets >= maxFacets) throw facetLimit(`more than ${maxFacets}`, maxFacets, scan.wordLine);
      keyWord(scan, "normal");
      numberWord(scan);
      numberWord(scan);
      numberWord(scan);
      keyWord(scan, "outer");
      keyWord(scan, "loop");
      const base = facets * 9;
      keyWord(scan, "vertex");
      positions[base] = numberWord(scan);
      positions[base + 1] = numberWord(scan);
      positions[base + 2] = numberWord(scan);
      keyWord(scan, "vertex");
      positions[base + 3] = numberWord(scan);
      positions[base + 4] = numberWord(scan);
      positions[base + 5] = numberWord(scan);
      keyWord(scan, "vertex");
      positions[base + 6] = numberWord(scan);
      positions[base + 7] = numberWord(scan);
      positions[base + 8] = numberWord(scan);
      keyWord(scan, "endloop");
      keyWord(scan, "endfacet");
      facets++;
    }
    restOfLine(scan);
    if (facets > first) meshes.push(meshOf(name === "" ? DEFAULT_NAME : name, positions.slice(first * 9, facets * 9)));
  }
  return meshes;
}

/**
 * Reads an STL file, binary or ASCII, to meshes. The reader tries binary first, by the byte length. A file that is not
 * binary and starts with "solid" is ASCII. Any other file rejects with E_INPUT. A facet count over maxFacets rejects
 * with E_LIMIT before the reader allocates the vertices. A coordinate that is not finite rejects with E_INPUT. A
 * solid with no facet gives no mesh. The triangles give the normals. The reader warns of nonzero fields that it ignores.
 */
export function readStl(bytes: Uint8Array, maxFacets: number, warnings: string[] = []): CadMesh[] {
  const count = binaryFacetCount(bytes);
  if (count !== undefined) return readBinary(bytes, count, maxFacets, warnings);
  if (startsWithSolid(bytes)) return readAscii(bytes, maxFacets);
  if (bytes.byteLength < FIRST_FACET) {
    throw new RenderError("E_INPUT", `the stl file has ${bytes.byteLength} bytes; a binary file has ${FIRST_FACET} bytes or more, and an ASCII file starts with "solid"`);
  }
  const claimed = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(HEADER_BYTES, true);
  throw new RenderError(
    "E_INPUT",
    `the stl file has ${bytes.byteLength} bytes, but a binary file of its ${claimed} facets has ${FIRST_FACET + FACET_BYTES * claimed} bytes; an ASCII file starts with "solid"`,
  );
}
