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

  /** The next line with no line end, or undefined at the end of the source. A last line with no text is no line. */
  const nextLine = (): string | undefined => {
    if (at >= end) return undefined;
    let stop = source.indexOf("\n", at);
    if (stop === -1) stop = end;
    const text = source.slice(at, source[stop - 1] === "\r" ? stop - 1 : stop);
    at = stop + 1;
    line += 1;
    return text;
  };

  const nextGroup = (): DxfGroup | undefined => {
    for (;;) {
      const codeText = nextLine();
      if (codeText === undefined) return undefined;
      const codeLine = line;
      const trimmed = codeText.trim();
      if (!CODE.test(trimmed)) {
        if (trimmed === "" && source.slice(at).trim() === "") return undefined;
        throw inputError(codeLine, `a group code must be an integer, not "${trimmed.slice(0, 20)}"`);
      }
      const value = nextLine();
      if (value === undefined) throw inputError(codeLine, `the group code ${trimmed} has no value line`);
      count += 1;
      if (count > MAX_DXF_GROUPS) throw limitError(codeLine, `the file has more than ${MAX_DXF_GROUPS} groups`);
      const code = Number(trimmed);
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

/** The first group of a record with the code, or undefined. */
function find(record: DxfRecord, code: number): DxfGroup | undefined {
  return record.groups.find((group) => group.code === code);
}

/** The number of one group. A value that is not a finite decimal number rejects with E_INPUT. */
function numberOf(group: DxfGroup): number {
  const text = group.value.trim();
  const value = NUMBER.test(text) ? Number(text) : Number.NaN;
  if (!Number.isFinite(value)) throw inputError(group.line, `the group ${group.code} must be a finite number, not "${text.slice(0, 20)}"`);
  return value;
}

/** The number of the first group with the code, or the default value when the record has no such group. */
function optional(record: DxfRecord, code: number, otherwise: number): number {
  const group = find(record, code);
  return group === undefined ? otherwise : numberOf(group);
}

/** The first group with the code. A record with no such group rejects with E_INPUT. */
function needGroup(record: DxfRecord, code: number): DxfGroup {
  const group = find(record, code);
  if (group === undefined) throw inputError(record.line, `a ${record.type} needs the group ${code}`);
  return group;
}

const need = (record: DxfRecord, code: number): number => numberOf(needGroup(record, code));

/** A name of one group, with no space around it. A name over the limit rejects with E_LIMIT. */
function nameOf(group: DxfGroup): string {
  const name = group.value.trim();
  if (name.length > MAX_DXF_NAME_CHARS) throw limitError(group.line, `a name has more than ${MAX_DXF_NAME_CHARS} characters`);
  return name;
}

/**
 * The points of a record: a group `xCode` starts a point, and the group `yCode` after it completes the point. With
 * `bulges`, a group 42 after a point is its bulge. A point with no `yCode` group rejects with E_INPUT.
 */
function pointsOf(record: DxfRecord, xCode: number, yCode: number, bulges: boolean): DxfVertex[] {
  const points: DxfVertex[] = [];
  let open: DxfGroup | undefined;
  for (const group of record.groups) {
    if (group.code === xCode) {
      if (open !== undefined) break;
      if (points.length >= MAX_DXF_VERTICES) throw limitError(group.line, `a ${record.type} has more than ${MAX_DXF_VERTICES} vertices`);
      points.push({ x: numberOf(group), y: 0, bulge: 0 });
      open = group;
    } else if (group.code === yCode) {
      if (open === undefined) throw inputError(group.line, `a group ${yCode} of a ${record.type} has no group ${xCode} before it`);
      (points[points.length - 1] as DxfVertex).y = numberOf(group);
      open = undefined;
    } else if (bulges && group.code === 42 && points.length > 0) {
      (points[points.length - 1] as DxfVertex).bulge = numberOf(group);
    }
  }
  if (open !== undefined) throw inputError(open.line, `a point of a ${record.type} has a group ${xCode} and no group ${yCode}`);
  return points;
}

/** The text of a TEXT or of an MTEXT: each group 3 in sequence, then the group 1. */
function textOf(record: DxfRecord): string {
  let text = "";
  for (const group of record.groups) {
    if (group.code === 3) text += group.value;
  }
  text += find(record, 1)?.value ?? "";
  if (text.length > MAX_DXF_TEXT_CHARS) throw limitError(record.line, `a text has more than ${MAX_DXF_TEXT_CHARS} characters`);
  return text;
}

/** True when the record has an extrusion direction other than (0, 0, 1). */
function hasExtrusion(record: DxfRecord): boolean {
  return optional(record, 210, 0) !== 0 || optional(record, 220, 0) !== 0 || optional(record, 230, 1) !== 1;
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
  const next = recordReader(source);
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
  let lastLine = typeof source === "string" ? 1 : 22;

  /** The next record of a section. The end of the source, a section start and the end mark reject with E_INPUT. */
  const take = (section: string): DxfRecord => {
    const record = next();
    if (record !== undefined) lastLine = record.line;
    if (record === undefined || record.type === "SECTION" || record.type === "EOF") {
      throw inputError(lastLine, `the section ${section} has no ENDSEC`);
    }
    return record;
  };

  const layerOf = (record: DxfRecord): string => {
    const group = find(record, 8);
    const name = group === undefined ? "0" : nameOf(group);
    if (!layers.has(name)) {
      if (layers.size >= MAX_DXF_LAYERS) throw limitError(record.line, `the file has more than ${MAX_DXF_LAYERS} layers`);
      layers.set(name, { name, colour: 7, on: true, frozen: false, defined: false });
    }
    return name;
  };

  /** Reads the VERTEX records of a POLYLINE to its SEQEND. */
  const polylineVertices = (section: string, start: DxfRecord): DxfVertex[] => {
    const vertices: DxfVertex[] = [];
    for (;;) {
      const record = take(section);
      if (record.type === "SEQEND") return vertices;
      if (record.type !== "VERTEX") throw inputError(start.line, "a POLYLINE has no SEQEND");
      if (vertices.length >= MAX_DXF_VERTICES) throw limitError(record.line, `a POLYLINE has more than ${MAX_DXF_VERTICES} vertices`);
      vertices.push({ x: need(record, 10), y: need(record, 20), bulge: optional(record, 42, 0) });
    }
  };

  /** Reads one entity record. The result is undefined for a record that gives no entity. */
  const readEntity = (section: string, record: DxfRecord): DxfEntity | undefined => {
    const type = record.type;
    if (type === "SEQEND") return undefined;
    if (type === "VERTEX") throw inputError(record.line, "a VERTEX is outside a POLYLINE");
    entityCount += 1;
    if (entityCount > MAX_DXF_ENTITIES) throw limitError(record.line, `the file has more than ${MAX_DXF_ENTITIES} entities`);
    if (!(DXF_KINDS as readonly string[]).includes(type)) {
      if (!skipped.has(type) && skipped.size >= MAX_DXF_KINDS) throw limitError(record.line, `the file has more than ${MAX_DXF_KINDS} entity kinds that the engine does not draw`);
      countKind(skipped, type);
      return undefined;
    }
    const common: Common = { layer: layerOf(record), colour: optional(record, 62, BY_LAYER), line: record.line };
    if (hasExtrusion(record)) extrusions += 1;
    switch (type as (typeof DXF_KINDS)[number]) {
      case "LINE":
        return { ...common, kind: "LINE", x1: need(record, 10), y1: need(record, 20), x2: need(record, 11), y2: need(record, 21) };
      case "CIRCLE":
      case "ARC": {
        const radius = needGroup(record, 40);
        const r = numberOf(radius);
        if (!(r > 0)) throw inputError(radius.line, `the radius of a ${type} must be above 0`);
        const centre = { cx: need(record, 10), cy: need(record, 20), r };
        if (type === "CIRCLE") return { ...common, kind: "CIRCLE", ...centre };
        return { ...common, kind: "ARC", ...centre, start: need(record, 50), end: need(record, 51) };
      }
      case "LWPOLYLINE":
      case "POLYLINE": {
        const flags = optional(record, 70, 0);
        let vertices: DxfVertex[];
        if (type === "LWPOLYLINE") {
          vertices = pointsOf(record, 10, 20, true);
        } else {
          vertices = polylineVertices(section, record);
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
        const ratioGroup = needGroup(record, 40);
        const ratio = numberOf(ratioGroup);
        if (!(ratio > 0 && ratio <= 1)) throw inputError(ratioGroup.line, "the ratio of an ELLIPSE must be above 0 and not above 1");
        const mx = need(record, 11);
        const my = need(record, 21);
        if (mx === 0 && my === 0) throw inputError(record.line, "the major axis of an ELLIPSE has no length");
        return { ...common, kind: "ELLIPSE", cx: need(record, 10), cy: need(record, 20), mx, my, ratio, start: optional(record, 41, 0), end: optional(record, 42, 2 * Math.PI) };
      }
      case "INSERT":
        return {
          ...common,
          kind: "INSERT",
          block: nameOf(needGroup(record, 2)),
          x: need(record, 10),
          y: need(record, 20),
          sx: optional(record, 41, 1),
          sy: optional(record, 42, 1),
          rotation: optional(record, 50, 0),
          columns: Math.max(1, Math.trunc(optional(record, 70, 1))),
          rows: Math.max(1, Math.trunc(optional(record, 71, 1))),
          columnSpacing: optional(record, 44, 0),
          rowSpacing: optional(record, 45, 0),
        };
      case "TEXT":
      case "MTEXT": {
        const raw = textOf(record);
        const entity = { ...common, kind: type as "TEXT" | "MTEXT", x: need(record, 10), y: need(record, 20), height: optional(record, 40, 0), rotation: optional(record, 50, 0) };
        if (!(entity.height > 0)) {
          flatTexts += 1;
          return undefined;
        }
        return { ...entity, text: type === "TEXT" ? decodeText(raw) : decodeMtext(raw) };
      }
      case "SPLINE": {
        const fitPoints = pointsOf(record, 11, 21, false);
        const fit = fitPoints.length >= 2;
        const vertices = fit ? fitPoints : pointsOf(record, 10, 20, false);
        if (vertices.length < 2) {
          shortShapes += 1;
          return undefined;
        }
        return { ...common, kind: "SPLINE", vertices, closed: (optional(record, 70, 0) & 1) === 1, fit };
      }
    }
  };

  const readHeader = (start: DxfRecord): void => {
    let name = "";
    const corners: Record<string, number> = {};
    for (const group of start.groups) {
      if (group.code === 9) name = group.value.trim();
      else if (name === "$INSUNITS" && group.code === 70) units = numberOf(group);
      else if ((name === "$EXTMIN" || name === "$EXTMAX") && (group.code === 10 || group.code === 20)) corners[name + group.code] = numberOf(group);
    }
    if (corners.$EXTMIN10 !== undefined && corners.$EXTMIN20 !== undefined) extMin = [corners.$EXTMIN10, corners.$EXTMIN20];
    if (corners.$EXTMAX10 !== undefined && corners.$EXTMAX20 !== undefined) extMax = [corners.$EXTMAX10, corners.$EXTMAX20];
  };

  const readTables = (): void => {
    let table = "";
    for (let record = take("TABLES"); record.type !== "ENDSEC"; record = take("TABLES")) {
      if (record.type === "TABLE") table = find(record, 2)?.value.trim() ?? "";
      else if (record.type === "ENDTAB") table = "";
      else if (record.type === "LAYER" && table === "LAYER") {
        const name = nameOf(needGroup(record, 2));
        if (!layers.has(name) && layers.size >= MAX_DXF_LAYERS) throw limitError(record.line, `the file has more than ${MAX_DXF_LAYERS} layers`);
        const colour = optional(record, 62, 7);
        layers.set(name, { name, colour: Math.abs(colour), on: colour >= 0, frozen: (optional(record, 70, 0) & 1) === 1, defined: true });
      }
    }
  };

  const readBlocks = (): void => {
    let open: DxfBlock | undefined;
    for (let record = take("BLOCKS"); ; record = take("BLOCKS")) {
      if (record.type === "ENDSEC" || record.type === "BLOCK") {
        if (open !== undefined) throw inputError(open.line, `the block ${open.name} has no ENDBLK`);
        if (record.type === "ENDSEC") return;
        const name = nameOf(needGroup(record, 2));
        if (blocks.has(name)) throw inputError(record.line, `the file has two blocks with the name ${name}`);
        if (blocks.size >= MAX_DXF_BLOCKS) throw limitError(record.line, `the file has more than ${MAX_DXF_BLOCKS} blocks`);
        open = { name, x: optional(record, 10, 0), y: optional(record, 20, 0), line: record.line, entities: [] };
        blocks.set(name, open);
      } else if (record.type === "ENDBLK") {
        if (open === undefined) throw inputError(record.line, "an ENDBLK has no BLOCK before it");
        open = undefined;
      } else {
        if (open === undefined) throw inputError(record.line, `a ${record.type} of the section BLOCKS is outside a block`);
        const entity = readEntity("BLOCKS", record);
        if (entity !== undefined) open.entities.push(entity);
      }
    }
  };

  const readEntities = (): void => {
    for (let record = take("ENTITIES"); record.type !== "ENDSEC"; record = take("ENTITIES")) {
      const entity = readEntity("ENTITIES", record);
      if (entity !== undefined) {
        top.push(entity);
        countKind(counts, entity.kind);
      }
    }
  };

  for (;;) {
    const record = next();
    if (record === undefined) throw inputError(lastLine, "the file does not end with the group 0 EOF");
    lastLine = record.line;
    if (record.type === "EOF") break;
    if (record.type !== "SECTION") throw inputError(record.line, `a ${record.type} is outside a section`);
    const name = nameOf(needGroup(record, 2));
    if (name === "HEADER") readHeader(record);
    if (name === "TABLES") readTables();
    else if (name === "BLOCKS") readBlocks();
    else if (name === "ENTITIES") readEntities();
    else while (take(name).type !== "ENDSEC");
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
  const splines = [...top, ...[...blocks.values()].flatMap((block) => block.entities)].filter((entity) => entity.kind === "SPLINE");
  if (splines.length > 0) {
    const control = splines.filter((entity) => entity.kind === "SPLINE" && !entity.fit).length;
    warnings.push(`a SPLINE draws as straight lines between its points, so the curve is approximate: ${splines.length} drawn, ${control} through the control points`);
  }
  return {
    ...(typeof source === "string" ? {} : { binary: true }),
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
