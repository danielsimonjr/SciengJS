// A prototype of the accepted core (docs/analysis/universal-model/decision.md), for the fit check only.
// Every deviation from the decision record is marked "BEND:" and goes into the report.
// NOT FOR REUSE: the validator is not safe with a hostile document. Prototype names and deep nesting crash it
// (phase R1, themes R1-02 and R1-03 of docs/analysis/universal-model/challenge-register.md). Phase P1 writes a new one.

/** A single value in the trial vocabulary. */
export type Scalar = string | number | boolean;
/** A number with its unit of measure. */
export interface Quantity { value: number; unit: string }
/** Element type of a typed array in the trial. */
export type DType = "int8" | "int16" | "int32" | "int64" | "uint8" | "uint16" | "uint32" | "uint64" | "float32" | "float64" | "bool" | "string";
export const DTYPES: readonly DType[] = ["int8", "int16", "int32", "int64", "uint8", "uint16", "uint32", "uint64", "float32", "float64", "bool", "string"];
/**
 * An inline array. BEND: `unit` is not in the decision record (the record gives a unit to a quantity and to a time
 * axis only). BEND: dtype `string` and `bool` (the record says "a closed data type" and lets a table column hold text).
 * Inline encoding: int64 and uint64 values are decimal strings or safe integers; a float value can be "NaN",
 * "Infinity" or "-Infinity" (JSON has no such number).
 */
export interface InlineArray { dtype: DType; shape: number[]; dims: string[]; fill?: Scalar; unit?: string; values: Scalar[]; mask?: boolean[] }
// BEND: `mask` is not in the decision record. A false item marks a missing cell (a ragged DMN rule); its value is the empty text.
/** An opaque field: a short expression that the engine does not evaluate (decision record section 7). */
export interface OpaqueField { language: string; text: string }
/** A relation endpoint with a target reference, a role and an optional port. */
export interface End { ref: string; role: string; port?: string }
/** A value that a property or data field can hold. */
export type Value = Scalar | Quantity | InlineArray | OpaqueField;
/** BEND: the record has start and end each with line, column and offset. The schemas give a line only. */
export interface Point { line: number; column?: number; offset?: number }
/** Source location with a start point and an optional end point. */
export interface Position { start: Point; end?: Point }

/** One typed node in the trial document tree. */
export interface CoreNode {
  type: string;
  id?: string;
  children?: CoreNode[];
  /** Typed properties of the vocabulary of `type`. A relation kind holds its ends in the reserved prop `ends` (as in the example of the record). */
  props?: Record<string, Value | End[]>;
  data?: Record<string, Value>;
  levels?: Record<string, CoreNode>;
  position?: Position;
  /** BEND: the record asks for a mark on each derived value but names no field. Here: the names of derived props. */
  derived?: string[];
}

/** Record of information lost in a conversion. */
export interface Loss { code: string; detail: string; path: string; count: number }
/** Document root, vocabulary requirements, input metadata and conversion losses. */
export interface CoreDoc {
  scieng: { version: string; minVersion: string };
  vocabularies: { used: string[]; required: string[] };
  source: { type: string };
  root: CoreNode;
  /** The options of the request, by namespaced name. */
  request?: Record<string, Value>;
  losses: Loss[];
}

// ---------- vocabularies as data ----------
/** A value type of a prop: one form, or a union with "|". `array:<dtype>` restricts the dtype; `quantity:<unit>` the unit. */
export type VType = string;
/** Property, relation and child rules for a node kind. */
export interface KindDef { props: Record<string, VType>; relation?: { roles: string[] }; children?: string[] }
/** The kinds and field types of one version of a vocabulary. */
export interface VocabDef { name: string; version: number; base: boolean; kinds: Record<string, KindDef>; data?: Record<string, VType>; request?: Record<string, VType>; open?: VType }

export const NODE_FIELDS = new Set(["type", "id", "children", "props", "data", "levels", "position", "derived"]);
export const DOC_FIELDS = new Set(["scieng", "vocabularies", "source", "root", "request", "losses"]);
const NAMESPACED = /^[a-z][a-z0-9]*:[A-Za-z][A-Za-z0-9_-]*$/;
const DATA_KEY = /^[a-z][a-z0-9]*:.+$/s;

/** Test for an object with a numeric value and a unit string. */
export function isQuantity(v: unknown): v is Quantity {
  return typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).sort().join() === "unit,value" && typeof (v as Quantity).value === "number" && typeof (v as Quantity).unit === "string";
}
/** Test for an object that declares an array element type. */
export function isArray(v: unknown): v is InlineArray {
  return typeof v === "object" && v !== null && !Array.isArray(v) && "dtype" in v;
}
/** Test for an object with only the language and text fields. */
export function isOpaque(v: unknown): v is OpaqueField {
  return typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).sort().join() === "language,text";
}

function product(shape: number[]): number { return shape.reduce((a, b) => a * b, 1); }
const INT_RANGE: Record<string, [number, number]> = { int8: [-128, 127], int16: [-32768, 32767], int32: [-(2 ** 31), 2 ** 31 - 1], uint8: [0, 255], uint16: [0, 65535], uint32: [0, 2 ** 32 - 1] };

function checkArrayValue(a: InlineArray, path: string, err: (m: string) => void): void {
  const keys = Object.keys(a);
  for (const k of keys) if (!["dtype", "shape", "dims", "fill", "unit", "values", "mask"].includes(k)) err(`${path}: array field ${k} is not a core field`);
  if (!DTYPES.includes(a.dtype)) err(`${path}: dtype ${a.dtype} is not in the closed list`);
  if (!Array.isArray(a.shape) || !a.shape.every((n) => Number.isInteger(n) && n >= 0)) err(`${path}: bad shape`);
  if (!Array.isArray(a.dims) || a.dims.length !== a.shape.length) err(`${path}: dims count ${a.dims?.length} is not the rank ${a.shape?.length}`);
  if (!a.dims.every((d) => typeof d === "string" && d.length > 0)) err(`${path}: a dim name is empty`);
  if (!Array.isArray(a.values)) { err(`${path}: no inline values`); return; }
  if (a.values.length !== product(a.shape)) err(`${path}: ${a.values.length} values for shape [${a.shape}]`);
  if (a.mask !== undefined && (!Array.isArray(a.mask) || a.mask.length !== a.values.length || !a.mask.every((m) => typeof m === "boolean"))) err(`${path}: bad mask`);
  a.values.forEach((v, i) => {
    const p = `${path}.values[${i}]`;
    switch (a.dtype) {
      case "string": if (typeof v !== "string") err(`${p}: not a string`); break;
      case "bool": if (typeof v !== "boolean") err(`${p}: not a boolean`); break;
      case "float32": case "float64":
        if (!(typeof v === "number" || v === "NaN" || v === "Infinity" || v === "-Infinity")) err(`${p}: not a float`); break;
      case "int64": case "uint64":
        if (!((typeof v === "number" && Number.isSafeInteger(v)) || (typeof v === "string" && /^-?\d+$/.test(v)))) err(`${p}: not an int64`);
        if (a.dtype === "uint64" && String(v).startsWith("-")) err(`${p}: negative uint64`); break;
      default: {
        const r = INT_RANGE[a.dtype]!;
        if (typeof v !== "number" || !Number.isInteger(v) || v < r[0] || v > r[1]) err(`${p}: not an ${a.dtype}`);
      }
    }
  });
}

/** Checks one value against a value type of a vocabulary. */
function checkTyped(v: unknown, t: VType, path: string, err: (m: string) => void): void {
  const alts = t.split("|");
  const ok = alts.some((alt) => {
    const [form, arg] = alt.split(":") as [string, string | undefined];
    switch (form) {
      case "text": return typeof v === "string";
      case "number": return typeof v === "number" && Number.isFinite(v);
      case "int": return typeof v === "number" && Number.isInteger(v);
      case "bool": return typeof v === "boolean";
      case "quantity": return isQuantity(v) && (arg === undefined || v.unit === arg);
      case "array": return isArray(v) && (arg === undefined || arg.split(",").includes(v.dtype));
      case "opaque": return isOpaque(v);
      default: return false;
    }
  });
  if (!ok) err(`${path}: value ${JSON.stringify(v)?.slice(0, 60)} is not of type ${t}`);
  if (isArray(v)) checkArrayValue(v, path, err);
}

/** Outcome of the trial document checks. */
export interface CheckResult { errors: string[]; localDims: number; axisDims: number }

/** The strict check of the core, with the vocabularies that the document lists. */
export function validate(doc: CoreDoc, vocabs: Record<string, VocabDef>): CheckResult {
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);
  let localDims = 0;
  let axisDims = 0;
  for (const k of Object.keys(doc)) if (!DOC_FIELDS.has(k)) err(`doc: field ${k} is not a core field`);
  if (doc.scieng?.version !== "0.1" || doc.scieng?.minVersion !== "0.1") err("doc: unknown core version");
  const used = new Map<string, number>();
  for (const u of doc.vocabularies?.used ?? []) {
    const m = /^([a-z][a-z0-9]*)@(\d+)$/.exec(u);
    if (!m) { err(`doc: bad vocabulary entry ${u}`); continue; }
    const def = vocabs[m[1]!];
    if (!def) err(`doc: vocabulary ${m[1]} is not known`);
    else if (def.version !== Number(m[2])) err(`doc: vocabulary ${u} has an unknown version`);
    used.set(m[1]!, Number(m[2]));
  }
  for (const r of doc.vocabularies?.required ?? []) if (!(doc.vocabularies.used ?? []).includes(r)) err(`doc: required ${r} is not in used`);
  if (typeof doc.source?.type !== "string" || Object.keys(doc.source).join() !== "type") err("doc: bad source");
  const seen = new Set<string>();
  const vocabsSeen = new Set<string>();
  const ids = new Set<string>();
  const ends: Array<[string, End]> = [];
  const vocabOf = (key: string, path: string): VocabDef | undefined => {
    const ns = key.slice(0, key.indexOf(":"));
    vocabsSeen.add(ns);
    if (!used.has(ns)) { err(`${path}: vocabulary ${ns} is not in the header`); return undefined; }
    return vocabs[ns];
  };
  // pass 1: ids
  const collect = (n: CoreNode) => {
    if (n.id !== undefined) { if (ids.has(n.id)) err(`id ${n.id} is not unique`); ids.add(n.id); }
    n.children?.forEach(collect);
    for (const l of Object.values(n.levels ?? {})) collect(l);
  };
  collect(doc.root);
  // pass 2: nodes, with the axes in scope
  const walk = (n: CoreNode, path: string, axes: Map<string, CoreNode>) => {
    if (seen.has(path)) return;
    seen.add(path);
    for (const k of Object.keys(n)) if (!NODE_FIELDS.has(k)) err(`${path}: field ${k} is not a core field`);
    if (typeof n.type !== "string" || !NAMESPACED.test(n.type)) { err(`${path}: type ${n.type} is not of the form vocab:kind`); return; }
    if (n.id !== undefined && (typeof n.id !== "string" || n.id === "")) err(`${path}: bad id`);
    const v = vocabOf(n.type, path);
    const kind = v?.kinds[n.type.slice(n.type.indexOf(":") + 1)];
    if (v && !kind) err(`${path}: kind ${n.type} is not in vocabulary ${v.name}`);
    // the axes that this node declares are in scope for the node and its subtree
    const scope = new Map(axes);
    const here = new Set<string>();
    for (const c of n.children ?? []) if (c.type === "data:axis" && typeof c.props?.name === "string") {
      const name = c.props.name as string;
      if (here.has(name)) err(`${path}: axis ${name} twice in one scope`);
      here.add(name);
      scope.set(name, c);
    }
    const props = n.props ?? {};
    if (kind) {
      for (const [k, val] of Object.entries(props)) {
        const p = `${path}.props.${k}`;
        if (k === "ends") {
          if (!kind.relation) { err(`${p}: ends on a kind that is not a relation`); continue; }
          if (!Array.isArray(val)) { err(`${p}: ends is not a list`); continue; }
          (val as End[]).forEach((e, i) => {
            for (const ek of Object.keys(e)) if (!["ref", "role", "port"].includes(ek)) err(`${p}[${i}]: end field ${ek} is not a core field`);
            if (typeof e.ref !== "string") err(`${p}[${i}]: no ref`);
            if (!kind.relation!.roles.includes(e.role)) err(`${p}[${i}]: role ${e.role} is not a role of ${n.type}`);
            if (e.port !== undefined && typeof e.port !== "string") err(`${p}[${i}]: bad port`);
            ends.push([p, e]);
          });
          continue;
        }
        const t = kind.props[k];
        if (t === undefined) { err(`${p}: prop ${k} is not defined for ${n.type}`); continue; }
        checkTyped(val, t, p, err);
        if (isArray(val)) for (const d of val.dims) {
          const ax = scope.get(d);
          if (ax === undefined) localDims++;
          else { axisDims++; const len = ax.props?.length; if (typeof len === "number" && val.shape[val.dims.indexOf(d)] !== len) err(`${p}: dim ${d} has length ${val.shape[val.dims.indexOf(d)]}, the axis has ${len}`); }
        }
      }
      if (kind.relation && !Array.isArray(props.ends)) err(`${path}: relation ${n.type} has no ends`);
      if (kind.children) for (const c of n.children ?? []) if (!kind.children.includes(c.type)) err(`${path}: child ${c.type} is not allowed in ${n.type}`);
      if (!kind.children && (n.children?.length ?? 0) > 0) err(`${path}: ${n.type} takes no children`);
    }
    for (const [k, val] of Object.entries(n.data ?? {})) {
      const p = `${path}.data.${k}`;
      if (!DATA_KEY.test(k)) { err(`${p}: data key is not namespaced`); continue; }
      const dv = vocabOf(k, p);
      if (!dv) continue;
      const local = k.slice(k.indexOf(":") + 1);
      const t = dv.data?.[local] ?? dv.open;
      if (t === undefined) { err(`${p}: ${local} is not a data word of ${dv.name}`); continue; }
      checkTyped(val, t, p, err);
    }
    for (const d of n.derived ?? []) if (!(d in props)) err(`${path}: derived mark ${d} names no prop`);
    if (n.derived && new Set(n.derived).size !== n.derived.length) err(`${path}: a derived mark twice`);
    if (n.position) {
      const pt = (x: Point | undefined, w: string) => {
        if (!x) return;
        for (const k of Object.keys(x)) if (!["line", "column", "offset"].includes(k)) err(`${path}.position.${w}: field ${k}`);
        if (!Number.isInteger(x.line) || x.line < 1) err(`${path}.position.${w}: bad line`);
      };
      for (const k of Object.keys(n.position)) if (!["start", "end"].includes(k)) err(`${path}.position: field ${k}`);
      pt(n.position.start, "start"); pt(n.position.end, "end");
    }
    // the axis form of the core
    if (n.type === "data:axis") {
      const hasLen = typeof props.length === "number";
      const hasSym = typeof props.symbol === "string";
      if (hasLen === hasSym) err(`${path}: an axis has a length or a symbol, not both and not none`);
      if (isArray(props.coordinates) && hasLen && props.coordinates.shape[0] !== props.length) err(`${path}: coordinates length is not the axis length`);
      if ((props.start === undefined) !== (props.step === undefined)) err(`${path}: start and step go together`);
      if ((props.epoch !== undefined || props.calendar !== undefined) && props.unit === undefined) err(`${path}: a time axis needs a unit`);
    }
    // the table form of the core: columns that share one row axis
    if (n.type === "data:table") {
      const rowAxis = props.rowAxis;
      if (rowAxis !== undefined && !scope.has(rowAxis as string)) err(`${path}: row axis ${rowAxis} is not in scope`);
      for (const c of n.children ?? []) {
        const vals = c.props?.values;
        if (c.type === "data:column" && isArray(vals) && vals.dims[0] !== rowAxis) err(`${path}: a column does not use the row axis ${rowAxis}`);
      }
    }
    n.children?.forEach((c, i) => walk(c, `${path}.children[${i}]`, scope));
    for (const [k, l] of Object.entries(n.levels ?? {})) walk(l, `${path}.levels.${k}`, scope);
  };
  walk(doc.root, "root", new Map());
  for (const [p, e] of ends) if (!ids.has(e.ref)) err(`${p}: ref ${e.ref} names no element`);
  for (const [k, val] of Object.entries(doc.request ?? {})) {
    const p = `request.${k}`;
    if (!NAMESPACED.test(k)) { err(`${p}: key is not namespaced`); continue; }
    const rv = vocabOf(k, p);
    const t = rv?.request?.[k.slice(k.indexOf(":") + 1)];
    if (rv && t === undefined) { err(`${p}: not a request word of ${rv.name}`); continue; }
    if (t) checkTyped(val, t, p, err);
  }
  if (!Array.isArray(doc.losses)) err("doc: losses is not a list");
  for (const [i, l] of (doc.losses ?? []).entries()) {
    if (Object.keys(l).sort().join() !== "code,count,detail,path" || typeof l.code !== "string" || !Number.isInteger(l.count)) err(`losses[${i}]: bad loss record`);
  }
  for (const ns of used.keys()) if (!vocabsSeen.has(ns)) err(`doc: vocabulary ${ns} is in the header but not used`);
  return { errors, localDims, axisDims };
}
