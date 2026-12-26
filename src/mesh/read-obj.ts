/**
 * The OBJ reader of the mesh stage (design section "OBJ and 3MF"). The source is text. The reader reads the vertices
 * and the faces, and it skips each other statement of the format. It reads no material file, so it opens no file and
 * makes no request. Each limit applies before an array grows.
 */
import { RenderError, inputError } from "../errors.ts";
import { withRoom } from "./grow.ts";
import { MESH_NAME_MAX, type CadMesh, type MeshFile } from "./read.ts";

/** The longest statement, in characters, with the lines that a backslash joins. */
export const MAX_OBJ_STATEMENT = 65536;
/** The name of a mesh whose solid has no name. */
const DEFAULT_NAME = "model";
/** The longest part of a word of the source that a message shows. */
const MAX_SHOWN = 40;
/** The first room of each array, in vertices or in triangles. */
const FIRST_ROOM = 256;
const CR = 0x0d;
const BACKSLASH = 0x5c;

/** A decimal number with an optional sign, fraction and exponent. The rule is that of an ASCII STL file. */
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
/** A vertex reference: `i`, `i/t`, `i//n` or `i/t/n`. The first group is `i`. */
const REFERENCE = /^(-?\d+)(?:\/-?\d+|\/(?:-?\d+)?\/-?\d+)?$/;

/** The statements that the reader skips with no warning: texture vertices, normals, parameter vertices and smoothing groups. */
const SILENT: ReadonlySet<string> = new Set(["vt", "vn", "vp", "s"]);
/** The statements of a material. */
const MATERIAL: ReadonlySet<string> = new Set(["mtllib", "usemtl"]);
/** The statements of lines and points. */
const LINES: ReadonlySet<string> = new Set(["l", "p"]);
/** The statements of free-form geometry, of merging groups and of display that the reader skips. */
const SKIPPED: ReadonlySet<string> = new Set([
  "cstype", "deg", "bmat", "step", "curv", "curv2", "surf", "parm", "trim", "hole", "scrv", "sp", "end", "con", "mg",
  "bevel", "c_interp", "d_interp", "lod", "maplib", "usemap", "shadow_obj", "trace_obj", "ctech", "stech",
]);

/** The warning of a file with a face of more than three vertices. */
export const OBJ_FAN_WARNING = "the obj file has faces with more than 3 vertices; each one became a fan of triangles, which is correct for a convex face only";
/** The warning of a file that names a material. */
export const OBJ_MATERIAL_WARNING = "the obj file names a material (mtllib or usemtl); the reader reads no material file, so the model has no colour";
/** The warning of a file with lines or points. */
export const OBJ_LINES_WARNING = "the obj file has lines or points (l or p); the reader reads faces only";

/** A word of the source for a message: its first characters as JSON text, so a control character cannot enter the message. */
function shown(word: string): string {
  return JSON.stringify(word.length > MAX_SHOWN ? `${word.slice(0, MAX_SHOWN)}...` : word);
}

/** One number that a single-precision float can hold. Any other word rejects with E_INPUT and the line. */
function numberWord(word: string, line: number): number {
  const value = NUMBER.test(word) ? Number(word) : NaN;
  if (!Number.isFinite(Math.fround(value))) throw inputError(line, `the obj file has ${shown(word)} where a finite number must be`);
  return value;
}

/**
 * Reads an OBJ source to meshes. Each solid (`o` or `g`) with a face is one mesh, with the vertices that its faces
 * use. A face with more than three vertices becomes a fan of triangles. A vertex count over three times maxFacets
 * and a triangle count over maxFacets reject with E_LIMIT before the arrays grow. An index of 0, an index to a vertex
 * that the reader has not read, a number that is not finite and a statement that the reader does not know reject with
 * E_INPUT and the line.
 */
export function readObj(source: string, maxFacets: number): MeshFile {
  const maxVertices = 3 * maxFacets;
  /** All vertices of the file, three values each. A face reference is an index into this list. */
  let vertices = new Float32Array(3 * FIRST_ROOM);
  let vertexCount = 0;
  /** The index in the open mesh of each vertex of the file. An entry is valid when its stamp is the stamp of the open mesh. */
  let localOf = new Uint32Array(FIRST_ROOM);
  let stampOf = new Uint32Array(FIRST_ROOM);
  let stamp = 1;
  /** The open mesh. */
  let name = DEFAULT_NAME;
  let positions = new Float32Array(3 * FIRST_ROOM);
  let positionCount = 0;
  let indices = new Uint32Array(3 * FIRST_ROOM);
  let indexCount = 0;

  const meshes: CadMesh[] = [];
  let triangles = 0;
  let fan = false;
  let material = false;
  let lines = false;
  let skipped: { word: string; line: number } | undefined;

  /** Closes the open mesh. A solid with no face gives no mesh. */
  const closeMesh = (): void => {
    if (indexCount > 0) {
      meshes.push({
        name,
        positions: positions.slice(0, 3 * positionCount),
        normals: undefined,
        indices: indices.slice(0, indexCount),
        faces: [{ first: 0, last: indexCount / 3 - 1, color: null }],
      });
    }
    positionCount = 0;
    indexCount = 0;
    stamp += 1;
  };

  const addVertex = (words: string[], line: number): void => {
    if (words.length < 4) throw inputError(line, `the vertex has ${words.length - 1} coordinates; a vertex has x, y and z`);
    if (vertexCount >= maxVertices) {
      throw new RenderError("E_LIMIT", `line ${line}: the obj file has more than ${maxVertices} vertices; the limit is three times the facet limit ${maxFacets}`, { limit: "maxCadFacets", line });
    }
    vertices = withRoom(vertices, 3 * vertexCount, 3);
    localOf = withRoom(localOf, vertexCount, 1);
    stampOf = withRoom(stampOf, vertexCount, 1);
    for (let k = 0; k < 3; k++) vertices[3 * vertexCount + k] = numberWord(words[k + 1]!, line);
    vertexCount += 1;
  };

  /** The index in the open mesh of the vertex that a reference names. The first use copies the vertex into the mesh. */
  const localIndex = (word: string, line: number): number => {
    const match = REFERENCE.exec(word);
    if (match === null) throw inputError(line, `the face has ${shown(word)} where a vertex reference must be; a reference is i, i/t, i//n or i/t/n`);
    const written = Number(match[1]);
    const index = written < 0 ? vertexCount + written : written - 1;
    // The index 0 gives -1 here, so an index of 0 is out of range as each other bad index.
    if (index < 0 || index >= vertexCount) {
      throw inputError(line, `the face names the vertex ${shown(match[1]!)}; the file has ${vertexCount} vertices before this line, and an index starts at 1`);
    }
    if (stampOf[index] !== stamp) {
      stampOf[index] = stamp;
      localOf[index] = positionCount;
      positions = withRoom(positions, 3 * positionCount, 3);
      for (let k = 0; k < 3; k++) positions[3 * positionCount + k] = vertices[3 * index + k]!;
      positionCount += 1;
    }
    return localOf[index]!;
  };

  const addFace = (words: string[], line: number): void => {
    const corners = words.length - 1;
    if (corners < 3) throw inputError(line, `the face has ${corners} vertices; a face has 3 or more`);
    if (triangles + corners - 2 > maxFacets) {
      throw new RenderError("E_LIMIT", `line ${line}: the obj file has more than ${maxFacets} triangles; the limit is ${maxFacets}`, { limit: "maxCadFacets", line });
    }
    if (corners > 3) fan = true;
    const first = localIndex(words[1]!, line);
    let previous = localIndex(words[2]!, line);
    indices = withRoom(indices, indexCount, 3 * (corners - 2));
    for (let k = 3; k <= corners; k++) {
      const next = localIndex(words[k]!, line);
      indices[indexCount] = first;
      indices[indexCount + 1] = previous;
      indices[indexCount + 2] = next;
      indexCount += 3;
      previous = next;
    }
    triangles += corners - 2;
  };

  const statement = (text: string, line: number): void => {
    const trimmed = text.trim();
    if (trimmed === "" || trimmed.startsWith("#")) return;
    const words = trimmed.split(/[ \t]+/);
    const key = words[0]!;
    if (key === "v") addVertex(words, line);
    else if (key === "f") addFace(words, line);
    else if (key === "o" || key === "g") {
      closeMesh();
      const given = trimmed.slice(1).trim().slice(0, MESH_NAME_MAX);
      name = given === "" ? DEFAULT_NAME : given;
    } else if (SILENT.has(key)) return;
    else if (MATERIAL.has(key)) material = true;
    else if (LINES.has(key)) lines = true;
    else if (SKIPPED.has(key)) skipped ??= { word: key, line };
    else throw inputError(line, `the obj file has the statement ${shown(key)}, which the reader does not know`);
  };

  const end = source.length;
  let at = 0;
  let line = 0;
  while (at < end) {
    const first = line + 1;
    let text = "";
    for (;;) {
      const feed = source.indexOf("\n", at);
      const stop = feed < 0 ? end : feed;
      line += 1;
      let to = stop;
      // In an empty line, the character before the end is the line feed of the line before. Thus the tests need no guard.
      if (source.charCodeAt(to - 1) === CR) to -= 1;
      const joined = source.charCodeAt(to - 1) === BACKSLASH;
      if (joined) to -= 1;
      if (text.length + (to - at) > MAX_OBJ_STATEMENT) {
        throw new RenderError("E_LIMIT", `line ${first}: a statement of the obj file is longer than ${MAX_OBJ_STATEMENT} characters`, { limit: "unregistered", line: first });
      }
      text += source.slice(at, to);
      at = stop + 1;
      if (!joined || at >= end) break;
      text += " ";
    }
    statement(text, first);
  }
  closeMesh();

  const warnings: string[] = [];
  if (fan) warnings.push(OBJ_FAN_WARNING);
  if (material) warnings.push(OBJ_MATERIAL_WARNING);
  if (lines) warnings.push(OBJ_LINES_WARNING);
  if (skipped !== undefined) {
    warnings.push(`the obj file has statements of free-form geometry or of display, first ${skipped.word} on line ${skipped.line}; the reader skips them`);
  }
  return { meshes, warnings };
}
