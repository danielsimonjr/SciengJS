/**
 * The OBJ reader of the mesh stage (design section "OBJ and 3MF"). The source is text. The reader reads the vertices
 * and the faces, and it skips each other statement of the format. It reads no material file, so it opens no file and
 * makes no request. Each limit applies before an array grows.
 */
import { RenderError, inputError } from "../errors.ts";
import { parseStringFloat } from "./ascii-number.ts";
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
const SPACE = 0x20;
const TAB = 0x09;
const HASH = 0x23;
const SLASH = 0x2f;
const MINUS = 0x2d;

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

/** One number that a single-precision float can hold, from `src[start..end)`. Any other word rejects with E_INPUT and the line. */
function numberSpan(src: string, start: number, end: number, line: number): number {
  const value = parseStringFloat(src, start, end);
  if (!Number.isFinite(Math.fround(value))) {
    throw inputError(line, `the obj file has ${shown(src.slice(start, end))} where a finite number must be`);
  }
  return value;
}

/** Parses an OBJ vertex reference `src[wStart..wEnd)` into a 0-based file vertex index. */
function parseVertexRef(src: string, wStart: number, wEnd: number, vertexCount: number, line: number): number {
  let p = wStart;
  let neg = false;
  if (p < wEnd && src.charCodeAt(p) === MINUS) {
    neg = true;
    p++;
  }
  const dStart = p;
  let written = 0;
  while (p < wEnd) {
    const d = src.charCodeAt(p) - 0x30;
    if (d < 0 || d > 9) break;
    written = written * 10 + d;
    p++;
  }
  const idxEnd = p;
  let valid = p > dStart;
  if (valid && p < wEnd) {
    if (src.charCodeAt(p) !== SLASH) {
      valid = false;
    } else {
      p++;
      if (p < wEnd && src.charCodeAt(p) === SLASH) {
        // i//n
        p++;
        if (p < wEnd && src.charCodeAt(p) === MINUS) p++;
        const nStart = p;
        while (p < wEnd) {
          const d = src.charCodeAt(p) - 0x30;
          if (d < 0 || d > 9) break;
          p++;
        }
        valid = p > nStart && p === wEnd;
      } else {
        // i/t or i/t/n
        if (p < wEnd && src.charCodeAt(p) === MINUS) p++;
        const tStart = p;
        while (p < wEnd) {
          const d = src.charCodeAt(p) - 0x30;
          if (d < 0 || d > 9) break;
          p++;
        }
        if (p <= tStart) {
          valid = false;
        } else if (p < wEnd) {
          if (src.charCodeAt(p) !== SLASH) {
            valid = false;
          } else {
            p++;
            if (p < wEnd && src.charCodeAt(p) === MINUS) p++;
            const nStart = p;
            while (p < wEnd) {
              const d = src.charCodeAt(p) - 0x30;
              if (d < 0 || d > 9) break;
              p++;
            }
            valid = p > nStart && p === wEnd;
          }
        }
      }
    }
  }
  if (!valid) {
    throw inputError(line, `the face has ${shown(src.slice(wStart, wEnd))} where a vertex reference must be; a reference is i, i/t, i//n or i/t/n`);
  }
  if (neg) written = -written;
  const index = written < 0 ? vertexCount + written : written - 1;
  // The index 0 gives -1 here, so an index of 0 is out of range as each other bad index.
  if (index < 0 || index >= vertexCount) {
    throw inputError(line, `the face names the vertex ${shown(src.slice(wStart, idxEnd))}; the file has ${vertexCount} vertices before this line, and an index starts at 1`);
  }
  return index;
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
  /** Reusable start/end span buffer for faces with more than 3 corners. */
  let faceSpans = new Int32Array(32);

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

  const toLocal = (index: number): number => {
    if (stampOf[index] !== stamp) {
      stampOf[index] = stamp;
      localOf[index] = positionCount;
      const p3 = 3 * positionCount;
      if (p3 + 3 > positions.length) positions = withRoom(positions, p3, 3);
      const v3 = 3 * index;
      positions[p3] = vertices[v3]!;
      positions[p3 + 1] = vertices[v3 + 1]!;
      positions[p3 + 2] = vertices[v3 + 2]!;
      positionCount += 1;
    }
    return localOf[index]!;
  };

  /** Parses `v x y z ...` starting after `"v"` without allocating substrings. */
  const parseVertex = (src: string, p: number, end: number, line: number): void => {
    while (p < end) {
      const c = src.charCodeAt(p);
      if (c === SPACE || c === TAB) p++;
      else break;
    }
    if (p >= end) throw inputError(line, `the vertex has 0 coordinates; a vertex has x, y and z`);
    const s1 = p;
    while (p < end) {
      const c = src.charCodeAt(p);
      if (c <= SPACE && (c === SPACE || c === TAB)) break;
      p++;
    }
    const e1 = p;

    while (p < end) {
      const c = src.charCodeAt(p);
      if (c === SPACE || c === TAB) p++;
      else break;
    }
    if (p >= end) throw inputError(line, `the vertex has 1 coordinates; a vertex has x, y and z`);
    const s2 = p;
    while (p < end) {
      const c = src.charCodeAt(p);
      if (c <= SPACE && (c === SPACE || c === TAB)) break;
      p++;
    }
    const e2 = p;

    while (p < end) {
      const c = src.charCodeAt(p);
      if (c === SPACE || c === TAB) p++;
      else break;
    }
    if (p >= end) throw inputError(line, `the vertex has 2 coordinates; a vertex has x, y and z`);
    const s3 = p;
    while (p < end) {
      const c = src.charCodeAt(p);
      if (c <= SPACE && (c === SPACE || c === TAB)) break;
      p++;
    }
    const e3 = p;

    if (vertexCount >= maxVertices) {
      throw new RenderError("E_LIMIT", `line ${line}: the obj file has more than ${maxVertices} vertices; the limit is three times the facet limit ${maxFacets}`, { limit: "maxCadFacets", line });
    }
    const v3 = 3 * vertexCount;
    if (v3 + 3 > vertices.length) {
      vertices = withRoom(vertices, v3, 3);
      localOf = withRoom(localOf, vertexCount, 1);
      stampOf = withRoom(stampOf, vertexCount, 1);
    }
    vertices[v3] = numberSpan(src, s1, e1, line);
    vertices[v3 + 1] = numberSpan(src, s2, e2, line);
    vertices[v3 + 2] = numberSpan(src, s3, e3, line);
    vertexCount += 1;
  };

  /** Parses `f r1 r2 r3 ...` starting after `"f"` with a zero-allocation fast path for triangles. */
  const parseFace = (src: string, p: number, end: number, line: number): void => {
    while (p < end) {
      const c = src.charCodeAt(p);
      if (c === SPACE || c === TAB) p++;
      else break;
    }
    if (p >= end) throw inputError(line, `the face has 0 vertices; a face has 3 or more`);
    const s1 = p;
    while (p < end) {
      const c = src.charCodeAt(p);
      if (c <= SPACE && (c === SPACE || c === TAB)) break;
      p++;
    }
    const e1 = p;

    while (p < end) {
      const c = src.charCodeAt(p);
      if (c === SPACE || c === TAB) p++;
      else break;
    }
    if (p >= end) throw inputError(line, `the face has 1 vertices; a face has 3 or more`);
    const s2 = p;
    while (p < end) {
      const c = src.charCodeAt(p);
      if (c <= SPACE && (c === SPACE || c === TAB)) break;
      p++;
    }
    const e2 = p;

    while (p < end) {
      const c = src.charCodeAt(p);
      if (c === SPACE || c === TAB) p++;
      else break;
    }
    if (p >= end) throw inputError(line, `the face has 2 vertices; a face has 3 or more`);
    const s3 = p;
    while (p < end) {
      const c = src.charCodeAt(p);
      if (c <= SPACE && (c === SPACE || c === TAB)) break;
      p++;
    }
    const e3 = p;

    while (p < end) {
      const c = src.charCodeAt(p);
      if (c === SPACE || c === TAB) p++;
      else break;
    }
    if (p >= end) {
      if (triangles + 1 > maxFacets) {
        throw new RenderError("E_LIMIT", `line ${line}: the obj file has more than ${maxFacets} triangles; the limit is ${maxFacets}`, { limit: "maxCadFacets", line });
      }
      const a = toLocal(parseVertexRef(src, s1, e1, vertexCount, line));
      const b = toLocal(parseVertexRef(src, s2, e2, vertexCount, line));
      const c = toLocal(parseVertexRef(src, s3, e3, vertexCount, line));
      if (indexCount + 3 > indices.length) indices = withRoom(indices, indexCount, 3);
      indices[indexCount] = a;
      indices[indexCount + 1] = b;
      indices[indexCount + 2] = c;
      indexCount += 3;
      triangles += 1;
      return;
    }

    let corners = 3;
    faceSpans[0] = s1;
    faceSpans[1] = e1;
    faceSpans[2] = s2;
    faceSpans[3] = e2;
    faceSpans[4] = s3;
    faceSpans[5] = e3;
    while (p < end) {
      const sn = p;
      while (p < end) {
        const c = src.charCodeAt(p);
        if (c <= SPACE && (c === SPACE || c === TAB)) break;
        p++;
      }
      const en = p;
      if (corners * 2 + 2 > faceSpans.length) {
        const next = new Int32Array(faceSpans.length * 2);
        next.set(faceSpans);
        faceSpans = next;
      }
      faceSpans[corners * 2] = sn;
      faceSpans[corners * 2 + 1] = en;
      corners += 1;
      while (p < end) {
        const c = src.charCodeAt(p);
        if (c === SPACE || c === TAB) p++;
        else break;
      }
    }
    if (triangles + corners - 2 > maxFacets) {
      throw new RenderError("E_LIMIT", `line ${line}: the obj file has more than ${maxFacets} triangles; the limit is ${maxFacets}`, { limit: "maxCadFacets", line });
    }
    fan = true;
    const first = toLocal(parseVertexRef(src, faceSpans[0]!, faceSpans[1]!, vertexCount, line));
    let previous = toLocal(parseVertexRef(src, faceSpans[2]!, faceSpans[3]!, vertexCount, line));
    const needed = 3 * (corners - 2);
    if (indexCount + needed > indices.length) indices = withRoom(indices, indexCount, needed);
    for (let k = 2; k < corners; k++) {
      const next = toLocal(parseVertexRef(src, faceSpans[k * 2]!, faceSpans[k * 2 + 1]!, vertexCount, line));
      indices[indexCount] = first;
      indices[indexCount + 1] = previous;
      indices[indexCount + 2] = next;
      indexCount += 3;
      previous = next;
    }
    triangles += corners - 2;
  };

  /** Parses one statement in `src[s..e)`. */
  const statementSpan = (src: string, s: number, e: number, line: number): void => {
    while (s < e) {
      const c = src.charCodeAt(s);
      if (c === SPACE || c === TAB) s++;
      else break;
    }
    while (e > s) {
      const c = src.charCodeAt(e - 1);
      if (c === SPACE || c === TAB) e--;
      else break;
    }
    if (s >= e) return;
    const firstCode = src.charCodeAt(s);
    const lastCode = src.charCodeAt(e - 1);
    if (firstCode < SPACE || firstCode >= 0x7f || lastCode < SPACE || lastCode >= 0x7f) {
      const trimmed = src.slice(s, e).trim();
      if (trimmed.length === 0) return;
      src = trimmed;
      s = 0;
      e = trimmed.length;
    }
    if (src.charCodeAt(s) === HASH) return;
    let kEnd = s + 1;
    while (kEnd < e) {
      const c = src.charCodeAt(kEnd);
      if (c <= SPACE && (c === SPACE || c === TAB)) break;
      kEnd++;
    }
    const kLen = kEnd - s;
    if (kLen === 1) {
      const c0 = src.charCodeAt(s);
      if (c0 === 0x76 /* 'v' */) {
        parseVertex(src, kEnd, e, line);
        return;
      }
      if (c0 === 0x66 /* 'f' */) {
        parseFace(src, kEnd, e, line);
        return;
      }
      if (c0 === 0x6f /* 'o' */ || c0 === 0x67 /* 'g' */) {
        closeMesh();
        const given = src.slice(s + 1, e).trim().slice(0, MESH_NAME_MAX);
        name = given === "" ? DEFAULT_NAME : given;
        return;
      }
      if (c0 === 0x73 /* 's' */) return;
      if (c0 === 0x6c /* 'l' */ || c0 === 0x70 /* 'p' */) {
        lines = true;
        return;
      }
    } else if (kLen === 2 && src.charCodeAt(s) === 0x76 /* 'v' */) {
      const c1 = src.charCodeAt(s + 1);
      if (c1 === 0x74 /* 't' */ || c1 === 0x6e /* 'n' */ || c1 === 0x70 /* 'p' */) return;
    }
    const key = src.slice(s, kEnd);
    if (SILENT.has(key)) return;
    if (MATERIAL.has(key)) material = true;
    else if (LINES.has(key)) lines = true;
    else if (SKIPPED.has(key)) skipped ??= { word: key, line };
    else throw inputError(line, `the obj file has the statement ${shown(key)}, which the reader does not know`);
  };

  const end = source.length;
  let at = 0;
  let line = 0;
  while (at < end) {
    const first = line + 1;
    const feed = source.indexOf("\n", at);
    const stop = feed < 0 ? end : feed;
    line += 1;
    let to = stop;
    if (to > at && source.charCodeAt(to - 1) === CR) to -= 1;
    if (to > at && source.charCodeAt(to - 1) === BACKSLASH) {
      to -= 1;
      if (to - at > MAX_OBJ_STATEMENT) {
        throw new RenderError("E_LIMIT", `line ${first}: a statement of the obj file is longer than ${MAX_OBJ_STATEMENT} characters`, { limit: "unregistered", line: first });
      }
      let text = source.slice(at, to);
      at = stop + 1;
      while (at < end) {
        text += " ";
        const nextFeed = source.indexOf("\n", at);
        const nextStop = nextFeed < 0 ? end : nextFeed;
        line += 1;
        let nextTo = nextStop;
        if (nextTo > at && source.charCodeAt(nextTo - 1) === CR) nextTo -= 1;
        const nextJoined = nextTo > at && source.charCodeAt(nextTo - 1) === BACKSLASH;
        if (nextJoined) nextTo -= 1;
        if (text.length + (nextTo - at) > MAX_OBJ_STATEMENT) {
          throw new RenderError("E_LIMIT", `line ${first}: a statement of the obj file is longer than ${MAX_OBJ_STATEMENT} characters`, { limit: "unregistered", line: first });
        }
        text += source.slice(at, nextTo);
        at = nextStop + 1;
        if (!nextJoined) break;
      }
      statementSpan(text, 0, text.length, first);
    } else {
      if (to - at > MAX_OBJ_STATEMENT) {
        throw new RenderError("E_LIMIT", `line ${first}: a statement of the obj file is longer than ${MAX_OBJ_STATEMENT} characters`, { limit: "unregistered", line: first });
      }
      statementSpan(source, at, to, first);
      at = stop + 1;
    }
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
