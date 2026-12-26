import { RenderError, inputError } from "../errors.ts";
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

/** A decimal number with an optional sign, fraction and exponent. No two quantifiers can match the same characters. */
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** Whether the byte is a blank of an ASCII file: a space, a tab, a line feed, a vertical tab, a form feed or a carriage return. */
function isBlank(byte: number): boolean {
  return byte === 0x20 || (byte >= 0x09 && byte <= 0x0d);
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
  const indices = new Uint32Array(facets * 3);
  for (let i = 0; i < indices.length; i++) indices[i] = i;
  return indices;
}

/** One mesh of an STL file: its facets as triangles with three vertices each, with no colour. */
function meshOf(name: string, positions: Float32Array): CadMesh {
  const facets = positions.length / 9;
  return { name, positions, normals: undefined, indices: ownIndices(facets), faces: [{ first: 0, last: facets - 1, color: null }] };
}

/** The E_LIMIT error of a file with more facets than the limit. */
function facetLimit(found: string, maxFacets: number, line?: number): RenderError {
  return new RenderError("E_LIMIT", `the stl file has ${found} facets; the limit is ${maxFacets}`, line === undefined ? {} : { line });
}

/** Reads a binary STL file of the given facet count. The count agrees with the byte length, so the allocation is not larger than the file. */
function readBinary(bytes: Uint8Array, count: number, maxFacets: number, warnings: string[]): CadMesh[] {
  if (count > maxFacets) throw facetLimit(String(count), maxFacets);
  if (count === 0) return [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let normals = 0;
  let attributes = 0;
  const positions = new Float32Array(count * 9);
  for (let facet = 0; facet < count; facet++) {
    const from = FIRST_FACET + FACET_BYTES * facet + NORMAL_BYTES;
    if (view.getFloat32(from - 12, true) !== 0 || view.getFloat32(from - 8, true) !== 0 || view.getFloat32(from - 4, true) !== 0) normals++;
    if (view.getUint16(from + 36, true) !== 0) attributes++;
    for (let k = 0; k < 9; k++) {
      const value = view.getFloat32(from + 4 * k, true);
      if (!Number.isFinite(value)) {
        throw new RenderError("E_INPUT", `facet ${facet + 1} of the stl file has the coordinate ${value}; a coordinate is a finite number`);
      }
      positions[facet * 9 + k] = value;
    }
  }
  if (bytes.subarray(0, HEADER_BYTES).some((byte) => byte !== 0)) warnings.push("the reader ignores binary STL header (1 in the file)");
  if (normals > 0) warnings.push(`the reader ignores facet normal (${normals} in the file)`);
  if (attributes > 0) warnings.push(`the reader ignores attribute word (${attributes} in the file)`);
  return [meshOf(DEFAULT_NAME, positions)];
}

/** The reader state of an ASCII file: the position of the next byte, its line, and the line of the last word. */
interface Scan {
  bytes: Uint8Array;
  at: number;
  line: number;
  wordLine: number;
}

/** Reads the next word, or undefined at the end of the file. A word longer than MAX_WORD_BYTES rejects with E_INPUT. */
function nextWord(scan: Scan): string | undefined {
  const { bytes } = scan;
  while (scan.at < bytes.byteLength && isBlank(bytes[scan.at]!)) {
    if (bytes[scan.at] === LF) scan.line++;
    scan.at++;
  }
  if (scan.at >= bytes.byteLength) return undefined;
  scan.wordLine = scan.line;
  let word = "";
  while (scan.at < bytes.byteLength && !isBlank(bytes[scan.at]!)) {
    if (word.length === MAX_WORD_BYTES) throw inputError(scan.line, `a word of the stl file is longer than ${MAX_WORD_BYTES} characters`);
    word += String.fromCharCode(bytes[scan.at]!);
    scan.at++;
  }
  return word;
}

/** Reads the next word. The end of the file rejects with E_INPUT: the file is cut. */
function needWord(scan: Scan, expected: string): string {
  const word = nextWord(scan);
  if (word === undefined) throw inputError(scan.line, `the stl file ends where ${expected} must be`);
  return word;
}

/** Reads the given key word, in any letter case. Any other word rejects with E_INPUT. */
function keyWord(scan: Scan, expected: string): void {
  const word = needWord(scan, `"${expected}"`);
  if (word.toLowerCase() !== expected) throw inputError(scan.wordLine, `the stl file has "${word}" where "${expected}" must be`);
}

/** Reads one number that a single-precision float can hold. Any other word rejects with E_INPUT. */
function numberWord(scan: Scan): number {
  const word = needWord(scan, "a number");
  const value = NUMBER.test(word) ? Number(word) : NaN;
  if (!Number.isFinite(Math.fround(value))) {
    throw inputError(scan.wordLine, `the stl file has "${word}" where a finite number must be`);
  }
  return value;
}

/** Reads the rest of the line as a name: the text without the blanks at its ends, cut to MESH_NAME_MAX characters. */
function restOfLine(scan: Scan): string {
  const from = scan.at;
  while (scan.at < scan.bytes.byteLength && scan.bytes[scan.at] !== LF) scan.at++;
  return new TextDecoder().decode(scan.bytes.subarray(from, scan.at)).trim().slice(0, MESH_NAME_MAX);
}

/**
 * Reads an ASCII STL file: one or more solids, each one mesh. The room for the vertices comes from the byte length,
 * because a facet takes not less than MIN_ASCII_FACET_BYTES bytes. So the allocation is not larger than the file.
 */
function readAscii(bytes: Uint8Array, maxFacets: number): CadMesh[] {
  const scan: Scan = { bytes, at: 0, line: 1, wordLine: 1 };
  const positions = new Float32Array(Math.min(maxFacets, Math.floor(bytes.byteLength / MIN_ASCII_FACET_BYTES)) * 9);
  const meshes: CadMesh[] = [];
  let facets = 0;
  let word = nextWord(scan);
  while (word !== undefined) {
    if (word.toLowerCase() !== "solid") throw inputError(scan.wordLine, `the stl file has "${word}" where "solid" must be`);
    const name = restOfLine(scan);
    const first = facets;
    for (;;) {
      const next = needWord(scan, `"facet" or "endsolid"`).toLowerCase();
      if (next === "endsolid") break;
      if (next !== "facet") throw inputError(scan.wordLine, `the stl file has "${next}" where "facet" or "endsolid" must be`);
      if (facets >= maxFacets) throw facetLimit(`more than ${maxFacets}`, maxFacets, scan.wordLine);
      keyWord(scan, "normal");
      for (let k = 0; k < 3; k++) numberWord(scan);
      keyWord(scan, "outer");
      keyWord(scan, "loop");
      for (let vertex = 0; vertex < 3; vertex++) {
        keyWord(scan, "vertex");
        for (let k = 0; k < 3; k++) positions[facets * 9 + vertex * 3 + k] = numberWord(scan);
      }
      keyWord(scan, "endloop");
      keyWord(scan, "endfacet");
      facets++;
    }
    restOfLine(scan);
    if (facets > first) meshes.push(meshOf(name === "" ? DEFAULT_NAME : name, positions.slice(first * 9, facets * 9)));
    word = nextWord(scan);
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
