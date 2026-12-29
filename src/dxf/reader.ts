/**
 * The reader of text and binary DXF of the design section "DXF". The reader is one loop across the lines of the source, with no
 * recursion. It reads the sections HEADER, TABLES, BLOCKS and ENTITIES, and it checks each limit before a layout runs.
 */
import { atByteOffset, binaryGroups } from "./binary.ts";
import { inputError, RenderError } from "../errors.ts";
import { decodeMtext, decodeText } from "./text.ts";

/** The most groups of one file. */
export const MAX_DXF_GROUPS = 2_000_000;
/** The most entities of one file, with the entities of the blocks. */
export const MAX_DXF_ENTITIES = 100_000;
/** The most vertices of one polyline, and the most points of one spline. */
export const MAX_DXF_VERTICES = 10_000;
/** The most layers of one file. */
export const MAX_DXF_LAYERS = 1000;
/** The most blocks of one file. */
export const MAX_DXF_BLOCKS = 1000;
/** The most entity kinds that the engine does not draw, in one file. */
export const MAX_DXF_KINDS = 64;
/** The most characters of one name, in UTF-16 code units. */
export const MAX_DXF_NAME_CHARS = 255;
/** The most characters of one text, in UTF-16 code units, before the reader decodes the text. */
export const MAX_DXF_TEXT_CHARS = 4096;

/** The colour number that means the colour of the layer. */
export const BY_LAYER = 256;

/** One group of the file: the code, the value and the one-based line of the code. */
export interface DxfGroup {
  code: number;
  value: string;
  line: number;
}

/** One record: the group 0 that starts it, and the groups to the next group 0. */
export interface DxfRecord {
  /** The value of the group 0, with no space around it. */
  type: string;
  /** The line of the group 0. */
  line: number;
  groups: DxfGroup[];
}

/** One layer. `defined` is false for a layer that an entity names and that the layer table does not hold. */
export interface DxfLayer {
  name: string;
  /** The colour index, 0 or above. */
  colour: number;
  on: boolean;
  frozen: boolean;
  defined: boolean;
}

/** One vertex of a polyline. A bulge that is not 0 makes an arc to the next vertex. */
export interface DxfVertex {
  x: number;
  y: number;
  bulge: number;
}

/** The fields of each entity: its layer, its colour number and the line of its group 0. */
interface Common {
  layer: string;
  /** The colour index. BY_LAYER means the colour of the layer, and 0 means the colour of the insert. */
  colour: number;
  line: number;
}

/** One entity that the engine draws. The angles of an ARC, an INSERT and a text are in degrees. */
export type DxfEntity = Common &
  (
    | { kind: "LINE"; x1: number; y1: number; x2: number; y2: number }
    | { kind: "CIRCLE"; cx: number; cy: number; r: number }
    | { kind: "ARC"; cx: number; cy: number; r: number; start: number; end: number }
    | { kind: "LWPOLYLINE" | "POLYLINE"; vertices: DxfVertex[]; closed: boolean }
    | { kind: "ELLIPSE"; cx: number; cy: number; mx: number; my: number; ratio: number; start: number; end: number }
    | { kind: "INSERT"; block: string; x: number; y: number; sx: number; sy: number; rotation: number; columns: number; rows: number; columnSpacing: number; rowSpacing: number }
    | { kind: "TEXT" | "MTEXT"; x: number; y: number; height: number; rotation: number; text: string }
    | { kind: "SPLINE"; vertices: DxfVertex[]; closed: boolean; fit: boolean }
  );

/** One block: its name, its base point and its entities. */
export interface DxfBlock {
  name: string;
  x: number;
  y: number;
  line: number;
  entities: DxfEntity[];
}

/** The number of the entities of one kind. */
export interface KindCount {
  kind: string;
  count: number;
}

/** One drawing, as the reader gives it. */
export interface DxfDrawing {
  /** For binary DXF, each line field holds a zero-based byte offset. */
  binary?: boolean;
  /** The value of $INSUNITS. 0 means no unit. */
  units: number;
  /** The corners $EXTMIN and $EXTMAX of the header, when the header gives the two. */
  extents?: { min: [number, number]; max: [number, number] };
  layers: Map<string, DxfLayer>;
  blocks: Map<string, DxfBlock>;
  /** The entities of the section ENTITIES. */
  entities: DxfEntity[];
  /** The entities of the section ENTITIES that the engine draws, by kind, in the sequence of the first of each kind. */
  counts: KindCount[];
  /** The entities of the file that the engine does not draw, by kind. */
  skipped: KindCount[];
  warnings: string[];
}

/** The kinds that the engine draws. */
export const DXF_KINDS = ["LINE", "CIRCLE", "ARC", "LWPOLYLINE", "POLYLINE", "ELLIPSE", "INSERT", "TEXT", "MTEXT", "SPLINE"] as const;

const DXF_KIND_SET: ReadonlySet<string> = new Set(DXF_KINDS);
const CODE = /^-?\d{1,4}$/;
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
/** The code of a comment group. */
const COMMENT = 999;
/** The start of a binary DXF file. */
const BINARY_MARK = "AutoCAD Binary DXF";

const limitError = (line: number, message: string): RenderError => new RenderError("E_LIMIT", message, { limit: "unregistered", line });

/**
 * Makes the record reader of one source. Each call of the result gives the next record, or undefined at the end of
 * the source. A line is read one time. A group with the code 999 is a comment and is in no record.
 */
export function recordReader(source: string | Uint8Array): () => DxfRecord | undefined {
  const next = typeof source === "string" ? textGroups(source) : binaryGroups(source, MAX_DXF_GROUPS);
  const read = records(next);
  return () => atByteOffset(typeof source !== "string", read);
}

/** Reads a pair of lines for each group of a text source. */
function textGroups(source: string): () => DxfGroup | undefined {
  if (source.startsWith(BINARY_MARK)) throw new RenderError("E_UNSUPPORTED", "give a binary DXF file as bytes");
  const end = source.length;
  let at = 0;
  let line = 0;
  let count = 0;

  const nextGroup = (): DxfGroup | undefined => {
    for (;;) {
      if (at >= end) return undefined;
      let stop = source.indexOf("\n", at);
      if (stop === -1) stop = end;
      const lineEnd = stop > at && source.charCodeAt(stop - 1) === 13 ? stop - 1 : stop;
      const lineStart = at;
      at = stop + 1;
      line += 1;
      const codeLine = line;

      // Fast ASCII parse of /^-?\d{1,4}$/ without slicing or regex.
      let cStart = lineStart;
      let cEnd = lineEnd;
      while (cStart < cEnd) {
        const ch = source.charCodeAt(cStart);
        if (ch === 32 || ch === 9) cStart += 1;
        else break;
      }
      while (cEnd > cStart) {
        const ch = source.charCodeAt(cEnd - 1);
        if (ch === 32 || ch === 9) cEnd -= 1;
        else break;
      }
      let code = Number.NaN;
      if (cStart < cEnd) {
        let p = cStart;
        let neg = false;
        if (source.charCodeAt(p) === 45) {
          neg = true;
          p += 1;
        }
        const digits = cEnd - p;
        if (digits >= 1 && digits <= 4) {
          let num = 0;
          let ok = true;
          for (; p < cEnd; p += 1) {
            const d = source.charCodeAt(p) - 48;
            if (d < 0 || d > 9) {
              ok = false;
              break;
            }
            num = num * 10 + d;
          }
          if (ok) code = neg ? -num : num;
        }
      }
      if (Number.isNaN(code)) {
        const trimmed = source.slice(lineStart, lineEnd).trim();
        if (!CODE.test(trimmed)) {
          if (trimmed === "" && source.slice(at).trim() === "") return undefined;
          throw inputError(codeLine, `a group code must be an integer, not "${trimmed.slice(0, 20)}"`);
        }
        code = Number(trimmed);
      }

      if (at >= end) {
        const trimmed = source.slice(lineStart, lineEnd).trim();
        throw inputError(codeLine, `the group code ${trimmed} has no value line`);
      }
      let vStop = source.indexOf("\n", at);
      if (vStop === -1) vStop = end;
      const vEnd = vStop > at && source.charCodeAt(vStop - 1) === 13 ? vStop - 1 : vStop;
      const value = source.slice(at, vEnd);
      at = vStop + 1;
      line += 1;

      count += 1;
      if (count > MAX_DXF_GROUPS) throw limitError(codeLine, `the file has more than ${MAX_DXF_GROUPS} groups`);
      if (code !== COMMENT) return { code, value, line: codeLine };
    }
  };

  return nextGroup;
}

/** Groups the fields of an entity after its leading code 0. */
function records(nextGroup: () => DxfGroup | undefined): () => DxfRecord | undefined {
  let ahead: DxfGroup | undefined;
  return () => {
    const first = ahead ?? nextGroup();
    ahead = undefined;
    if (first === undefined) return undefined;
    if (first.code !== 0) throw inputError(first.line, `the file must start with a group 0, not with a group ${first.code}`);
    const type = first.value.trim();
    if (type.length > MAX_DXF_NAME_CHARS) throw limitError(first.line, `a name has more than ${MAX_DXF_NAME_CHARS} characters`);
    const record: DxfRecord = { type, line: first.line, groups: [] };
    if (type === "EOF") return record;
    for (;;) {
      const group = nextGroup();
      if (group === undefined) return record;
      if (group.code === 0) {
        ahead = group;
        return record;
      }
      record.groups.push(group);
    }
  };
}

const POW10: readonly number[] = [
  1, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15,
];

/**
 * Parses a finite decimal number from `raw[s0..e0)` matching `/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/`,
 * avoiding substring slicing and `Number()` for decimals with at most 15 digits and no exponent.
 */
function parseSpanNumber(raw: string, s0: number, e0: number, code: number, line: number): number {
  let start = s0;
  let end = e0;
  while (start < end) {
    const c = raw.charCodeAt(start);
    if (c === 32 || c === 9) start += 1;
    else break;
  }
  while (end > start) {
    const c = raw.charCodeAt(end - 1);
    if (c === 32 || c === 9) end -= 1;
    else break;
  }
  let i = start;
  if (i < end) {
    let neg = false;
    const first = raw.charCodeAt(i);
    if (first === 45) {
      neg = true;
      i += 1;
    } else if (first === 43) {
      i += 1;
    }
    let intVal = 0;
    let intDigits = 0;
    let totalDigits = 0;
    while (i < end) {
      const d = raw.charCodeAt(i) - 48;
      if (d >= 0 && d <= 9) {
        if (totalDigits < 15) intVal = intVal * 10 + d;
        intDigits += 1;
        totalDigits += 1;
        i += 1;
      } else break;
    }
    let fracDigits = 0;
    if (i < end && raw.charCodeAt(i) === 46) {
      i += 1;
      while (i < end) {
        const d = raw.charCodeAt(i) - 48;
        if (d >= 0 && d <= 9) {
          if (totalDigits < 15) intVal = intVal * 10 + d;
          fracDigits += 1;
          totalDigits += 1;
          i += 1;
        } else break;
      }
    }
    if (intDigits > 0 || fracDigits > 0) {
      if (i === end) {
        if (totalDigits <= 15) {
          const val = fracDigits === 0 ? intVal : intVal / POW10[fracDigits]!;
          return neg ? -val : val;
        }
        const value = Number(raw.slice(start, end));
        if (Number.isFinite(value)) return value;
        throw inputError(line, `the group ${code} must be a finite number, not "${raw.slice(start, end).slice(0, 20)}"`);
      }
      const e = raw.charCodeAt(i);
      if (e === 101 || e === 69) {
        i += 1;
        if (i < end) {
          const s = raw.charCodeAt(i);
          if (s === 43 || s === 45) i += 1;
        }
        let expDigits = 0;
        while (i < end) {
          const d = raw.charCodeAt(i) - 48;
          if (d >= 0 && d <= 9) {
            expDigits += 1;
            i += 1;
          } else break;
        }
        if (expDigits > 0 && i === end) {
          const value = Number(raw.slice(start, end));
          if (Number.isFinite(value)) return value;
          throw inputError(line, `the group ${code} must be a finite number, not "${raw.slice(start, end).slice(0, 20)}"`);
        }
      }
    }
  }
  const text = raw.slice(s0, e0).trim();
  const value = NUMBER.test(text) ? Number(text) : Number.NaN;
  if (!Number.isFinite(value)) throw inputError(line, `the group ${code} must be a finite number, not "${text.slice(0, 20)}"`);
  return value;
}

/** The number of one group. A value that is not a finite decimal number rejects with E_INPUT. */
function numberOf(group: DxfGroup): number {
  return parseSpanNumber(group.value, 0, group.value.length, group.code, group.line);
}

/** Matches common DXF record types directly from `source[s0..e0)` without allocating a substring. */
function internRecordType(source: string, s0: number, e0: number): string {
  let start = s0;
  let end = e0;
  while (start < end) {
    const c = source.charCodeAt(start);
    if (c === 32 || c === 9) start += 1;
    else break;
  }
  while (end > start) {
    const c = source.charCodeAt(end - 1);
    if (c === 32 || c === 9) end -= 1;
    else break;
  }
  if (start < end) {
    const first = source.charCodeAt(start);
    const last = source.charCodeAt(end - 1);
    if (first < 33 || first > 126 || last < 33 || last > 126) return source.slice(s0, e0).trim();
  }
  const len = end - start;
  if (len === 4) {
    if (source.startsWith("LINE", start)) return "LINE";
    if (source.startsWith("TEXT", start)) return "TEXT";
  } else if (len === 3) {
    if (source.startsWith("ARC", start)) return "ARC";
    if (source.startsWith("EOF", start)) return "EOF";
  } else if (len === 6) {
    if (source.startsWith("CIRCLE", start)) return "CIRCLE";
    if (source.startsWith("INSERT", start)) return "INSERT";
    if (source.startsWith("SPLINE", start)) return "SPLINE";
    if (source.startsWith("VERTEX", start)) return "VERTEX";
    if (source.startsWith("SEQEND", start)) return "SEQEND";
    if (source.startsWith("ENDSEC", start)) return "ENDSEC";
    if (source.startsWith("ENDBLK", start)) return "ENDBLK";
    if (source.startsWith("ENDTAB", start)) return "ENDTAB";
  } else if (len === 10) {
    if (source.startsWith("LWPOLYLINE", start)) return "LWPOLYLINE";
  } else if (len === 5) {
    if (source.startsWith("MTEXT", start)) return "MTEXT";
    if (source.startsWith("BLOCK", start)) return "BLOCK";
    if (source.startsWith("LAYER", start)) return "LAYER";
    if (source.startsWith("TABLE", start)) return "TABLE";
  } else if (len === 7) {
    if (source.startsWith("SECTION", start)) return "SECTION";
    if (source.startsWith("ELLIPSE", start)) return "ELLIPSE";
  } else if (len === 8) {
    if (source.startsWith("POLYLINE", start)) return "POLYLINE";
  }
  return source.slice(s0, e0).trim();
}

/** The names of the length units of $INSUNITS, by their number. */
export const DXF_UNITS = ["unitless", "inches", "feet", "miles", "millimeters", "centimeters", "meters", "kilometers"] as const;

/** The name of a value of $INSUNITS. A number outside the table gives `unknown`. */
export function unitName(units: number): string {
  return DXF_UNITS[units] ?? "unknown";
}

/** Adds one to the count of a kind. */
function countKind(counts: Map<string, number>, kind: string): void {
  counts.set(kind, (counts.get(kind) ?? 0) + 1);
}

const kindCounts = (counts: Map<string, number>): KindCount[] => [...counts].map(([kind, count]) => ({ kind, count }));

/**
 * Reads one text or binary DXF source to the first group 0 EOF. A source fault names its line or byte offset.
 */
export function readDxf(source: string | Uint8Array): DxfDrawing {
  return atByteOffset(typeof source !== "string", () => readDrawing(source));
}

/** Reads the same sections and entities for either encoding. */
function readDrawing(source: string | Uint8Array): DxfDrawing {
  const isText = typeof source === "string";
  const textSrc = isText ? source : "";
  if (isText && textSrc.startsWith(BINARY_MARK)) throw new RenderError("E_UNSUPPORTED", "give a binary DXF file as bytes");
  const binaryNext = isText ? undefined : recordReader(source);

  // Streaming cursor state for text DXF (avoids allocating per-group objects and numeric substrings).
  const srcEnd = textSrc.length;
  let srcAt = 0;
  let srcLine = 0;
  let groupCount = 0;
  let hasAhead = false;
  let aheadCode = 0;
  let aheadStart = 0;
  let aheadEnd = 0;
  let aheadLine = 0;

  let gCap = 64;
  let gCodes = new Int32Array(gCap);
  let gStarts = new Int32Array(gCap);
  let gEnds = new Int32Array(gCap);
  let gLines = new Int32Array(gCap);
  let bGroups: DxfGroup[] = [];
  let gLen = 0;
  let recType = "";
  let recLine = 0;

  const growGroups = (): void => {
    const nextCap = gCap * 2;
    const nc = new Int32Array(nextCap);
    const ns = new Int32Array(nextCap);
    const ne = new Int32Array(nextCap);
    const nl = new Int32Array(nextCap);
    nc.set(gCodes);
    ns.set(gStarts);
    ne.set(gEnds);
    nl.set(gLines);
    gCodes = nc;
    gStarts = ns;
    gEnds = ne;
    gLines = nl;
    gCap = nextCap;
  };

  /** Reads the next non-comment group from `textSrc` into `ahead*` fields. Returns false at EOF. */
  const readNextTextGroup = (): boolean => {
    for (;;) {
      if (srcAt >= srcEnd) return false;
      let stop = textSrc.indexOf("\n", srcAt);
      if (stop === -1) stop = srcEnd;
      const lineEnd = stop > srcAt && textSrc.charCodeAt(stop - 1) === 13 ? stop - 1 : stop;
      const lineStart = srcAt;
      srcAt = stop + 1;
      srcLine += 1;
      const codeLine = srcLine;

      let cStart = lineStart;
      let cEnd = lineEnd;
      while (cStart < cEnd) {
        const ch = textSrc.charCodeAt(cStart);
        if (ch === 32 || ch === 9) cStart += 1;
        else break;
      }
      while (cEnd > cStart) {
        const ch = textSrc.charCodeAt(cEnd - 1);
        if (ch === 32 || ch === 9) cEnd -= 1;
        else break;
      }
      let code = Number.NaN;
      if (cStart < cEnd) {
        let p = cStart;
        let neg = false;
        if (textSrc.charCodeAt(p) === 45) {
          neg = true;
          p += 1;
        }
        const digits = cEnd - p;
        if (digits >= 1 && digits <= 4) {
          let num = 0;
          let ok = true;
          for (; p < cEnd; p += 1) {
            const d = textSrc.charCodeAt(p) - 48;
            if (d < 0 || d > 9) {
              ok = false;
              break;
            }
            num = num * 10 + d;
          }
          if (ok) code = neg ? -num : num;
        }
      }
      if (Number.isNaN(code)) {
        const trimmed = textSrc.slice(lineStart, lineEnd).trim();
        if (!CODE.test(trimmed)) {
          if (trimmed === "" && textSrc.slice(srcAt).trim() === "") return false;
          throw inputError(codeLine, `a group code must be an integer, not "${trimmed.slice(0, 20)}"`);
        }
        code = Number(trimmed);
      }

      if (srcAt >= srcEnd) {
        const trimmed = textSrc.slice(lineStart, lineEnd).trim();
        throw inputError(codeLine, `the group code ${trimmed} has no value line`);
      }
      let vStop = textSrc.indexOf("\n", srcAt);
      if (vStop === -1) vStop = srcEnd;
      const vEnd = vStop > srcAt && textSrc.charCodeAt(vStop - 1) === 13 ? vStop - 1 : vStop;
      const vStart = srcAt;
      srcAt = vStop + 1;
      srcLine += 1;

      groupCount += 1;
      if (groupCount > MAX_DXF_GROUPS) throw limitError(codeLine, `the file has more than ${MAX_DXF_GROUPS} groups`);
      if (code !== COMMENT) {
        aheadCode = code;
        aheadStart = vStart;
        aheadEnd = vEnd;
        aheadLine = codeLine;
        return true;
      }
    }
  };

  /** Advances cursor to the next record. Returns false at end of source. */
  const nextRecord = (): boolean => {
    if (!isText) {
      const record = binaryNext!();
      if (record === undefined) return false;
      recType = record.type;
      recLine = record.line;
      bGroups = record.groups;
      gLen = bGroups.length;
      return true;
    }
    if (!hasAhead) {
      if (!readNextTextGroup()) return false;
    } else {
      hasAhead = false;
    }
    if (aheadCode !== 0) throw inputError(aheadLine, `the file must start with a group 0, not with a group ${aheadCode}`);
    recType = internRecordType(textSrc, aheadStart, aheadEnd);
    recLine = aheadLine;
    if (recType.length > MAX_DXF_NAME_CHARS) throw limitError(recLine, `a name has more than ${MAX_DXF_NAME_CHARS} characters`);
    gLen = 0;
    if (recType === "EOF") return true;
    for (;;) {
      if (!readNextTextGroup()) return true;
      if (aheadCode === 0) {
        hasAhead = true;
        return true;
      }
      if (gLen >= gCap) growGroups();
      gCodes[gLen] = aheadCode;
      gStarts[gLen] = aheadStart;
      gEnds[gLen] = aheadEnd;
      gLines[gLen] = aheadLine;
      gLen += 1;
    }
  };

  const codeAt = (i: number): number => (isText ? gCodes[i]! : bGroups[i]!.code);
  const lineAt = (i: number): number => (isText ? gLines[i]! : bGroups[i]!.line);
  const numAt = (i: number): number =>
    isText ? parseSpanNumber(textSrc, gStarts[i]!, gEnds[i]!, gCodes[i]!, gLines[i]!) : numberOf(bGroups[i]!);
  const rawAt = (i: number): string => (isText ? textSrc.slice(gStarts[i]!, gEnds[i]!) : bGroups[i]!.value);
  const trimmedAt = (i: number): string => {
    if (!isText) return bGroups[i]!.value.trim();
    let s = gStarts[i]!;
    let e = gEnds[i]!;
    while (s < e) {
      const c = textSrc.charCodeAt(s);
      if (c === 32 || c === 9) s += 1;
      else break;
    }
    while (e > s) {
      const c = textSrc.charCodeAt(e - 1);
      if (c === 32 || c === 9) e -= 1;
      else break;
    }
    if (s < e) {
      const first = textSrc.charCodeAt(s);
      const last = textSrc.charCodeAt(e - 1);
      if (first < 33 || first > 126 || last < 33 || last > 126) return textSrc.slice(s, e).trim();
    }
    return textSrc.slice(s, e);
  };
  const nameAt = (i: number): string => {
    const name = trimmedAt(i);
    if (name.length > MAX_DXF_NAME_CHARS) throw limitError(lineAt(i), `a name has more than ${MAX_DXF_NAME_CHARS} characters`);
    return name;
  };
  const findIdx = (code: number): number => {
    for (let i = 0; i < gLen; i += 1) {
      if (codeAt(i) === code) return i;
    }
    return -1;
  };
  const needIdx = (code: number): number => {
    const idx = findIdx(code);
    if (idx < 0) throw inputError(recLine, `a ${recType} needs the group ${code}`);
    return idx;
  };
  const optNum = (code: number, otherwise: number): number => {
    const idx = findIdx(code);
    return idx < 0 ? otherwise : numAt(idx);
  };

  const pointsInRecord = (xCode: number, yCode: number, bulges: boolean): DxfVertex[] => {
    const points: DxfVertex[] = [];
    let openLine = -1;
    for (let i = 0; i < gLen; i += 1) {
      const c = codeAt(i);
      if (c === xCode) {
        if (openLine >= 0) break;
        if (points.length >= MAX_DXF_VERTICES) throw limitError(lineAt(i), `a ${recType} has more than ${MAX_DXF_VERTICES} vertices`);
        points.push({ x: numAt(i), y: 0, bulge: 0 });
        openLine = lineAt(i);
      } else if (c === yCode) {
        if (openLine < 0) throw inputError(lineAt(i), `a group ${yCode} of a ${recType} has no group ${xCode} before it`);
        points[points.length - 1]!.y = numAt(i);
        openLine = -1;
      } else if (bulges && c === 42 && points.length > 0) {
        points[points.length - 1]!.bulge = numAt(i);
      }
    }
    if (openLine >= 0) throw inputError(openLine, `a point of a ${recType} has a group ${xCode} and no group ${yCode}`);
    return points;
  };

  const textInRecord = (): string => {
    let text = "";
    let g1 = -1;
    for (let i = 0; i < gLen; i += 1) {
      const c = codeAt(i);
      if (c === 3) text += rawAt(i);
      else if (c === 1 && g1 < 0) g1 = i;
    }
    if (g1 >= 0) text += rawAt(g1);
    if (text.length > MAX_DXF_TEXT_CHARS) throw limitError(recLine, `a text has more than ${MAX_DXF_TEXT_CHARS} characters`);
    return text;
  };

  const layers = new Map<string, DxfLayer>();
  const blocks = new Map<string, DxfBlock>();
  const top: DxfEntity[] = [];
  const counts = new Map<string, number>();
  const skipped = new Map<string, number>();
  let units = 0;
  let extMin: [number, number] | undefined;
  let extMax: [number, number] | undefined;
  let entityCount = 0;
  let meshes = 0;
  let extrusions = 0;
  let shortShapes = 0;
  let flatTexts = 0;
  let splineCount = 0;
  let controlSplineCount = 0;
  let lastLine = isText ? 1 : 22;

  // Small single-entry cache for repeated ASCII layer names (avoids slicing identical layer names on every entity).
  let cachedLayerName = "";

  /** The next record of a section. The end of the source, a section start and the end mark reject with E_INPUT. */
  const take = (section: string): string => {
    const ok = nextRecord();
    if (ok) lastLine = recLine;
    if (!ok || recType === "SECTION" || recType === "EOF") {
      throw inputError(lastLine, `the section ${section} has no ENDSEC`);
    }
    return recType;
  };

  const layerFromIdx = (idx: number, recordLine: number): string => {
    let name: string;
    if (idx < 0) {
      name = "0";
    } else if (isText) {
      let s = gStarts[idx]!;
      let e = gEnds[idx]!;
      while (s < e) {
        const c = textSrc.charCodeAt(s);
        if (c === 32 || c === 9) s += 1;
        else break;
      }
      while (e > s) {
        const c = textSrc.charCodeAt(e - 1);
        if (c === 32 || c === 9) e -= 1;
        else break;
      }
      if (s < e) {
        const first = textSrc.charCodeAt(s);
        const last = textSrc.charCodeAt(e - 1);
        if (first < 33 || first > 126 || last < 33 || last > 126) {
          name = nameAt(idx);
          if (!layers.has(name)) {
            if (layers.size >= MAX_DXF_LAYERS) throw limitError(recordLine, `the file has more than ${MAX_DXF_LAYERS} layers`);
            layers.set(name, { name, colour: 7, on: true, frozen: false, defined: false });
          }
          return name;
        }
      }
      const len = e - s;
      if (len > MAX_DXF_NAME_CHARS) throw limitError(gLines[idx]!, `a name has more than ${MAX_DXF_NAME_CHARS} characters`);
      if (len === cachedLayerName.length && textSrc.startsWith(cachedLayerName, s)) {
        name = cachedLayerName;
      } else {
        name = textSrc.slice(s, e);
        cachedLayerName = name;
      }
    } else {
      name = nameAt(idx);
    }
    if (!layers.has(name)) {
      if (layers.size >= MAX_DXF_LAYERS) throw limitError(recordLine, `the file has more than ${MAX_DXF_LAYERS} layers`);
      layers.set(name, { name, colour: 7, on: true, frozen: false, defined: false });
    }
    return name;
  };

  /** Reads the VERTEX records of a POLYLINE to its SEQEND. */
  const polylineVertices = (section: string, startLine: number): DxfVertex[] => {
    const vertices: DxfVertex[] = [];
    for (;;) {
      take(section);
      if (recType === "SEQEND") return vertices;
      if (recType !== "VERTEX") throw inputError(startLine, "a POLYLINE has no SEQEND");
      if (vertices.length >= MAX_DXF_VERTICES) throw limitError(recLine, `a POLYLINE has more than ${MAX_DXF_VERTICES} vertices`);
      let i10 = -1;
      let i20 = -1;
      let i42 = -1;
      for (let i = 0; i < gLen; i += 1) {
        const c = codeAt(i);
        if (c === 10 && i10 < 0) i10 = i;
        else if (c === 20 && i20 < 0) i20 = i;
        else if (c === 42 && i42 < 0) i42 = i;
      }
      if (i10 < 0) throw inputError(recLine, `a ${recType} needs the group 10`);
      const x = numAt(i10);
      if (i20 < 0) throw inputError(recLine, `a ${recType} needs the group 20`);
      const y = numAt(i20);
      vertices.push({ x, y, bulge: i42 < 0 ? 0 : numAt(i42) });
    }
  };

  /** Reads the current entity record. The result is undefined for a record that gives no entity. */
  const readEntity = (section: string): DxfEntity | undefined => {
    const type = recType;
    const entityLine = recLine;
    if (type === "SEQEND") return undefined;
    if (type === "VERTEX") throw inputError(entityLine, "a VERTEX is outside a POLYLINE");
    entityCount += 1;
    if (entityCount > MAX_DXF_ENTITIES) throw limitError(entityLine, `the file has more than ${MAX_DXF_ENTITIES} entities`);
    if (!DXF_KIND_SET.has(type)) {
      if (!skipped.has(type) && skipped.size >= MAX_DXF_KINDS) throw limitError(entityLine, `the file has more than ${MAX_DXF_KINDS} entity kinds that the engine does not draw`);
      countKind(skipped, type);
      return undefined;
    }
    let i8 = -1;
    let i62 = -1;
    let i210 = -1;
    let i220 = -1;
    let i230 = -1;
    let i10 = -1;
    let i20 = -1;
    let i11 = -1;
    let i21 = -1;
    let i40 = -1;
    let i41 = -1;
    let i42 = -1;
    let i50 = -1;
    let i51 = -1;
    let i70 = -1;
    for (let i = 0; i < gLen; i += 1) {
      switch (codeAt(i)) {
        case 8: if (i8 < 0) i8 = i; break;
        case 62: if (i62 < 0) i62 = i; break;
        case 210: if (i210 < 0) i210 = i; break;
        case 220: if (i220 < 0) i220 = i; break;
        case 230: if (i230 < 0) i230 = i; break;
        case 10: if (i10 < 0) i10 = i; break;
        case 20: if (i20 < 0) i20 = i; break;
        case 11: if (i11 < 0) i11 = i; break;
        case 21: if (i21 < 0) i21 = i; break;
        case 40: if (i40 < 0) i40 = i; break;
        case 41: if (i41 < 0) i41 = i; break;
        case 42: if (i42 < 0) i42 = i; break;
        case 50: if (i50 < 0) i50 = i; break;
        case 51: if (i51 < 0) i51 = i; break;
        case 70: if (i70 < 0) i70 = i; break;
      }
    }
    const common: Common = {
      layer: layerFromIdx(i8, entityLine),
      colour: i62 < 0 ? BY_LAYER : numAt(i62),
      line: entityLine,
    };
    if ((i210 >= 0 && numAt(i210) !== 0) || (i220 >= 0 && numAt(i220) !== 0) || (i230 >= 0 && numAt(i230) !== 1)) {
      extrusions += 1;
    }
    const needFound = (idx: number, code: number): number => {
      if (idx < 0) throw inputError(entityLine, `a ${type} needs the group ${code}`);
      return numAt(idx);
    };
    switch (type as (typeof DXF_KINDS)[number]) {
      case "LINE":
        return { ...common, kind: "LINE", x1: needFound(i10, 10), y1: needFound(i20, 20), x2: needFound(i11, 11), y2: needFound(i21, 21) };
      case "CIRCLE":
      case "ARC": {
        if (i40 < 0) throw inputError(entityLine, `a ${type} needs the group 40`);
        const r = numAt(i40);
        if (!(r > 0)) throw inputError(lineAt(i40), `the radius of a ${type} must be above 0`);
        const cx = needFound(i10, 10);
        const cy = needFound(i20, 20);
        if (type === "CIRCLE") return { ...common, kind: "CIRCLE", cx, cy, r };
        return { ...common, kind: "ARC", cx, cy, r, start: needFound(i50, 50), end: needFound(i51, 51) };
      }
      case "LWPOLYLINE":
      case "POLYLINE": {
        const flags = i70 < 0 ? 0 : numAt(i70);
        let vertices: DxfVertex[];
        if (type === "LWPOLYLINE") {
          vertices = pointsInRecord(10, 20, true);
        } else {
          vertices = polylineVertices(section, entityLine);
          if ((flags & 80) !== 0) {
            meshes += 1;
            return undefined;
          }
        }
        if (vertices.length < 2) {
          shortShapes += 1;
          return undefined;
        }
        return { ...common, kind: type as "LWPOLYLINE" | "POLYLINE", vertices, closed: (flags & 1) === 1 };
      }
      case "ELLIPSE": {
        if (i40 < 0) throw inputError(entityLine, `a ${type} needs the group 40`);
        const ratio = numAt(i40);
        if (!(ratio > 0 && ratio <= 1)) throw inputError(lineAt(i40), "the ratio of an ELLIPSE must be above 0 and not above 1");
        const mx = needFound(i11, 11);
        const my = needFound(i21, 21);
        if (mx === 0 && my === 0) throw inputError(entityLine, "the major axis of an ELLIPSE has no length");
        return { ...common, kind: "ELLIPSE", cx: needFound(i10, 10), cy: needFound(i20, 20), mx, my, ratio, start: i41 < 0 ? 0 : numAt(i41), end: i42 < 0 ? 2 * Math.PI : numAt(i42) };
      }
      case "INSERT":
        return {
          ...common,
          kind: "INSERT",
          block: nameAt(needIdx(2)),
          x: needFound(i10, 10),
          y: needFound(i20, 20),
          sx: i41 < 0 ? 1 : numAt(i41),
          sy: i42 < 0 ? 1 : numAt(i42),
          rotation: i50 < 0 ? 0 : numAt(i50),
          columns: Math.max(1, Math.trunc(i70 < 0 ? 1 : numAt(i70))),
          rows: Math.max(1, Math.trunc(optNum(71, 1))),
          columnSpacing: optNum(44, 0),
          rowSpacing: optNum(45, 0),
        };
      case "TEXT":
      case "MTEXT": {
        const raw = textInRecord();
        const x = needFound(i10, 10);
        const y = needFound(i20, 20);
        const height = i40 < 0 ? 0 : numAt(i40);
        const rotation = i50 < 0 ? 0 : numAt(i50);
        if (!(height > 0)) {
          flatTexts += 1;
          return undefined;
        }
        return { ...common, kind: type as "TEXT" | "MTEXT", x, y, height, rotation, text: type === "TEXT" ? decodeText(raw) : decodeMtext(raw) };
      }
      case "SPLINE": {
        const fitPoints = pointsInRecord(11, 21, false);
        const fit = fitPoints.length >= 2;
        const vertices = fit ? fitPoints : pointsInRecord(10, 20, false);
        if (vertices.length < 2) {
          shortShapes += 1;
          return undefined;
        }
        splineCount += 1;
        if (!fit) controlSplineCount += 1;
        return { ...common, kind: "SPLINE", vertices, closed: ((i70 < 0 ? 0 : numAt(i70)) & 1) === 1, fit };
      }
    }
  };

  const readHeader = (): void => {
    let name = "";
    const corners: Record<string, number> = {};
    for (let i = 0; i < gLen; i += 1) {
      const c = codeAt(i);
      if (c === 9) name = trimmedAt(i);
      else if (name === "$INSUNITS" && c === 70) units = numAt(i);
      else if ((name === "$EXTMIN" || name === "$EXTMAX") && (c === 10 || c === 20)) corners[name + c] = numAt(i);
    }
    if (corners.$EXTMIN10 !== undefined && corners.$EXTMIN20 !== undefined) extMin = [corners.$EXTMIN10, corners.$EXTMIN20];
    if (corners.$EXTMAX10 !== undefined && corners.$EXTMAX20 !== undefined) extMax = [corners.$EXTMAX10, corners.$EXTMAX20];
  };

  const readTables = (): void => {
    let table = "";
    for (take("TABLES"); recType !== "ENDSEC"; take("TABLES")) {
      if (recType === "TABLE") {
        const idx = findIdx(2);
        table = idx < 0 ? "" : trimmedAt(idx);
      } else if (recType === "ENDTAB") {
        table = "";
      } else if (recType === "LAYER" && table === "LAYER") {
        const name = nameAt(needIdx(2));
        if (!layers.has(name) && layers.size >= MAX_DXF_LAYERS) throw limitError(recLine, `the file has more than ${MAX_DXF_LAYERS} layers`);
        const colour = optNum(62, 7);
        layers.set(name, { name, colour: Math.abs(colour), on: colour >= 0, frozen: (optNum(70, 0) & 1) === 1, defined: true });
      }
    }
  };

  const readBlocks = (): void => {
    let open: DxfBlock | undefined;
    for (take("BLOCKS"); ; take("BLOCKS")) {
      if (recType === "ENDSEC" || recType === "BLOCK") {
        if (open !== undefined) throw inputError(open.line, `the block ${open.name} has no ENDBLK`);
        if (recType === "ENDSEC") return;
        const name = nameAt(needIdx(2));
        if (blocks.has(name)) throw inputError(recLine, `the file has two blocks with the name ${name}`);
        if (blocks.size >= MAX_DXF_BLOCKS) throw limitError(recLine, `the file has more than ${MAX_DXF_BLOCKS} blocks`);
        open = { name, x: optNum(10, 0), y: optNum(20, 0), line: recLine, entities: [] };
        blocks.set(name, open);
      } else if (recType === "ENDBLK") {
        if (open === undefined) throw inputError(recLine, "an ENDBLK has no BLOCK before it");
        open = undefined;
      } else {
        if (open === undefined) throw inputError(recLine, `a ${recType} of the section BLOCKS is outside a block`);
        const entity = readEntity("BLOCKS");
        if (entity !== undefined) open.entities.push(entity);
      }
    }
  };

  const readEntities = (): void => {
    for (take("ENTITIES"); recType !== "ENDSEC"; take("ENTITIES")) {
      const entity = readEntity("ENTITIES");
      if (entity !== undefined) {
        top.push(entity);
        countKind(counts, entity.kind);
      }
    }
  };

  for (;;) {
    if (!nextRecord()) throw inputError(lastLine, "the file does not end with the group 0 EOF");
    lastLine = recLine;
    if (recType === "EOF") break;
    if (recType !== "SECTION") throw inputError(recLine, `a ${recType} is outside a section`);
    const name = nameAt(needIdx(2));
    if (name === "HEADER") readHeader();
    if (name === "TABLES") readTables();
    else if (name === "BLOCKS") readBlocks();
    else if (name === "ENTITIES") readEntities();
    else while (take(name) !== "ENDSEC");
  }

  let lost = 0;
  const countLost = (list: DxfEntity[]): void => {
    for (const entity of list) if (entity.kind === "INSERT" && !blocks.has(entity.block)) lost += 1;
  };
  countLost(top);
  for (const block of blocks.values()) countLost(block.entities);

  const warnings: string[] = [];
  for (const [kind, count] of skipped) warnings.push(`the engine does not draw the entity kind ${kind}: ${count} skipped`);
  if (meshes > 0) warnings.push(`the engine does not draw a 3D mesh: ${meshes} POLYLINE skipped`);
  if (shortShapes > 0) warnings.push(`a polyline or a spline with fewer than 2 points is not drawn: ${shortShapes} skipped`);
  if (flatTexts > 0) warnings.push(`a text with no height above 0 is not drawn: ${flatTexts} skipped`);
  if (lost > 0) warnings.push(`an INSERT of a block that the file does not hold is not drawn: ${lost} skipped`);
  if (extrusions > 0) warnings.push(`an extrusion direction other than (0, 0, 1) is ignored: ${extrusions} entities draw as in the XY plane`);
  if (splineCount > 0) {
    warnings.push(`a SPLINE draws as straight lines between its points, so the curve is approximate: ${splineCount} drawn, ${controlSplineCount} through the control points`);
  }
  return {
    ...(isText ? {} : { binary: true }),
    units,
    ...(extMin !== undefined && extMax !== undefined ? { extents: { min: extMin, max: extMax } } : {}),
    layers,
    blocks,
    entities: top,
    counts: kindCounts(counts),
    skipped: kindCounts(skipped),
    warnings,
  };
}
