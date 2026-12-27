import { limitError } from "../errors.ts";
import { modelLimits, type ModelLimits } from "../limits.ts";
import { axisScope, checkArray, checkAxis, checkTable, checkTick, type Axes } from "./arrays.ts";
import { collectChunkUses, readContainer, writeContainer } from "./container.ts";
import { modelDigest } from "./digest.ts";
import { checkExpansion } from "./expand.ts";
import { count, fields, invalid, list, object, own, text, unsupported, type Fields } from "./fields.ts";
import { parseModelJson } from "./json.ts";
import { validFixedName, validId, validOpenName, validPrefix, validVersion } from "./names.ts";
import { BASE, CORE, UNITS, type Kind, type Vocabulary } from "./vocabulary.ts";

/** One checked element in the internal tree. All links retain their document spelling. */
export interface Element extends Fields {
  type: string;
  id?: string;
  children?: Element[];
  ends?: Fields[];
  props?: Fields;
  levels?: { node: Element; name: string; origin: string; view?: string }[];
}

/** The model header and meaning tree. The public registry does not expose this type. */
export interface Model extends Fields {
  root: Element;
  scieng: Fields;
  vocabularies?: Record<string, Fields>;
}

/** The result of validation, including the resolved target of each placement. */
export interface Checked {
  registry?: Record<string,Vocabulary>;
  model: Model;
  definitions: Map<Element,Element>;
  kinds?: Map<Element,Kind>;
  warnings: string[];
  contentBytes?: number;
  limits: ModelLimits;
}

type Scope = {
  units?: ReadonlySet<string>;
  parent?: Scope;
  ids: Map<string, Entry>;
  views: Set<string>;
  bindings: Map<string, Vocabulary | undefined>;
  doc: Fields;
};
type Entry = {
  scope: Scope;
  node: Element;
  level: Fields;
  kind?: Kind;
  opaque: boolean;
  owner?: Element;
  type: string;
};
type Visit = {
  value: unknown;
  scope: Scope;
  depth: number;
  level: Fields;
  axes?: Axes;
  parent?: Entry;
  owner?: Element;
  embeds: number;
  opaque?: boolean;
};
const header = ["scieng","vocabularies","source","positionEncoding","root","request","losses"];
const common = ["type","id","key","props","children","ends","levels","from","data","derived","position"];
const extras: Record<string,string[]> = {
  "core:embed":header, "core:use":["transform","repeat"], "core:table":["recordChunks"],
};

function version(v: Fields, item: string, current = "0.1"): void {
  if (!validVersion(v.version) || !validVersion(v.minVersion)) invalid("invalid version", "version");
  const [a,b] = v.version.split(".").map(Number);
  const [c,d] = v.minVersion.split(".").map(Number);
  if (c > a || (c === a && d > b)) invalid("minimum version exceeds version", "period");
  if (a === 0 && v.minVersion !== v.version) invalid("first-period minimum differs from version", "period");
  if (v.version !== current) unsupported(item + " version " + v.version + ", expected " + current, "version");
  for (const feature of list(v.mustUnderstand,true)) {
    if (text(feature) !== "core:tick.unit") unsupported("unknown required feature", "feature");
  }
}

function binding(name: string, scope: Scope): [Vocabulary | undefined,string] {
  const colon = name.indexOf(":");
  const prefix = name.slice(0,colon);
  if (colon < 1 || !scope.bindings.has(prefix)) invalid("undeclared vocabulary prefix");
  return [scope.bindings.get(prefix),name.slice(colon+1)];
}

function makeScope(doc: Fields, registry: Record<string,Vocabulary>, limits: ModelLimits, parent?: Scope): Scope {
  // Fields introduced by a newer writer must not hide a version refusal.
  const scieng = fields(doc.scieng);
  version(scieng,"core");
  const entries = doc.vocabularies === undefined ? [] : Object.entries(fields(doc.vocabularies));
  if (entries.length > limits.maxVocabularies) throw limitError("maxVocabularies","too many vocabularies");
  const bindings = new Map<string,Vocabulary|undefined>([["core",CORE]]);
  let units: ReadonlySet<string> | undefined;
  for (const [prefix,raw] of entries) {
    if (!validPrefix(prefix) || prefix === "core") invalid("invalid vocabulary prefix", "invalid-prefix");
    const v = fields(raw);
    const id = text(v.id);
    if (!/^[!-~]{1,256}$/.test(id) || id === "core" || (own(BASE,prefix) && prefix !== id) ||
      typeof v.required !== "boolean" || !validVersion(v.version) || !validVersion(v.minVersion)) invalid("invalid vocabulary binding");
    const def = own(BASE,id) ?? own(registry,id);
    if (!def && v.required) unsupported("unknown required vocabulary");
    if (def) version(v, def.name, def.version);
    const table = def === BASE.unit ? UNITS : def?.units;
    if (table) {
      if (units && units !== table) invalid("ambiguous unit table");
      units = table;
    }
    bindings.set(prefix,def);
  }
  if (!parent) fields(doc,header);
  fields(scieng,["version","minVersion","mustUnderstand"]);
  for (const [,raw] of entries) fields(raw,["id","version","minVersion","required","mustUnderstand"]);
  if (doc.positionEncoding !== undefined && !["utf8","utf16","bytes"].includes(text(doc.positionEncoding))) invalid("position encoding");
  if (doc.source !== undefined || parent) {
    const src = fields(doc.source,parent ? ["type","bytes","text","range"] : ["type","bytes"]);
    text(src.type);
    const length = count(src.bytes);
    if (src.text !== undefined && (src.range !== undefined || Buffer.byteLength(text(src.text)) !== length)) invalid("embedded source size");
    if (src.range !== undefined) {
      const range = list(src.range);
      if (!parent || range.length !== 2 || count(range[1])-count(range[0]) !== length || count(range[1]) > count(fields(parent.doc.source).bytes)) invalid("invalid source range");
    }
  }
  if (fields(doc.root).type === "core:embed") invalid("root embed");
  return {doc, parent, ids:new Map(), views:new Set(), bindings, units};
}

function position(value: unknown): void {
  const p = fields(value,["start","end"]);
  for (const point of p.end === undefined ? [p.start] : [p.start,p.end]) {
    const part = fields(point,["line","column","offset"]);
    count(part.line,1);
    if (part.column !== undefined) count(part.column,1);
    if (part.offset !== undefined) count(part.offset);
  }
}

function resolve(entry: Entry, ref: unknown): Entry {
  let scope = entry.scope;
  let id = ref;
  if (object(ref)) {
    fields(ref,["up","id"]);
    for (let steps=count(ref.up,1);steps;steps--) scope = scope.parent ?? invalid("reference leaves the document");
    id = ref.id;
  }
  if (!validId(id)) invalid("invalid reference", "invalid-ref");
  const target = scope.ids.get(id);
  if (!target || (scope === entry.scope ? target.level !== entry.level : target.level !== scope.doc)) invalid("missing or cross-level target", "missing-reference");
  return target;
}

function checkValue(value: unknown, spec: string | undefined, axes: Axes, limits: ModelLimits, binary: boolean, scope: Scope): void {
  if (!spec) invalid("undeclared property", "closed-property");
  for (const branch of spec.split("|")) {
    const [type,tag] = branch.split(":");
    if ((type === "text" && typeof value === "string") || (type === "number" && Number.isFinite(value)) ||
        (type === "int" && Number.isSafeInteger(value)) || (type === "bool" && typeof value === "boolean")) return;
    if (type === "texts" && Array.isArray(value) && value.every(v=>typeof v === "string")) return;
    if (type === "ref" && (typeof value === "string" || object(value))) return;
    if (!object(value)) continue;
    if (type === "chunk" && binary) return;
    if (type === "tick") return checkTick(value,scope.units);
    if (type === "opaque" && typeof value.language === "string" && typeof value.text === "string") {
      fields(value,["language","text"]);
      return;
    }
    if (type === "quantity" && typeof value.unit === "string" && Number.isFinite(value.value)) {
      fields(value,["value","unit"]);
      if (!scope.units?.has(value.unit) || (tag && value.unit !== tag)) invalid("unexpected unit", "unit-override");
      return;
    }
    if (type === "array" && value.dtype !== undefined && (!tag || value.dtype === tag)) {
      if (value.unit !== undefined && !scope.units) invalid("missing unit vocabulary");
      return checkArray(value,axes,limits,binary,scope.units);
    }
  }
  invalid("property type mismatch", "property-type");
}

function checkLinks(entry: Entry, checked: Checked, warn: (message:string)=>void): void {
  const {node,kind,type,scope} = entry;
  // Check forward references after the walk has collected the root views of this scope.
  for (const level of node.levels ?? []) {
    if (level.view !== undefined && !scope.views.has(level.view)) {
      const target = scope.ids.get(level.view);
      if (!target) invalid("missing root view", "missing-view");
      if (target.type !== "core:view") invalid("target is not a view", "non-view-target");
      invalid("view is not a direct child of the root", "nested-view");
    }
  }
  const roles = kind?.relation?.roles;
  if (roles && node.ends === undefined) invalid("missing ends", "missing-ends");
  if (!roles && node.ends !== undefined) invalid("unexpected ends");
  const counts = new Map<string,number>();
  const ends = list(node.ends,true);
  if (ends.length > checked.limits.maxEnds) throw limitError("maxEnds","too many relation ends");
  for (const raw of ends) {
    const end = fields(raw,["ref","role","port","props","path"]);
    if (!validFixedName(end.role) || !roles?.includes(end.role)) invalid("unknown end role", "invalid-role");
    counts.set(end.role,(counts.get(end.role) ?? 0)+1);
    const target = resolve(entry,end.ref);
    if (end.port !== undefined) {
      text(end.port);
      if (!target.kind?.portNames) invalid("port names not declared");
    }
    if (end.props !== undefined) fields(end.props);
    const path = list(end.path,true);
    if (path.length > checked.limits.maxUseDepth) throw limitError("maxUseDepth","end path too long");
    let next = target;
    for (let i = path.length-1; i >= 0; --i) {
      if (!validId(path[i])) invalid("invalid path id", "invalid-id");
      const hop = resolve(entry,path[i]);
      const destination = hop.type === "core:use" ? hop.node.ends?.[0]?.ref :
        (["typing","inherits"].filter(key=>hop.kind?.props[key]==="ref").map(key=>hop.node.props?.[key])
          .find(value=>value !== undefined && resolve(hop,value).node===next.owner));
      if (!next.owner || resolve(hop,destination).node !== next.owner) invalid("path does not enter the target definition");
      next = hop;
    }
    if (target.opaque) {
      if (type === "core:use") invalid("opaque definition");
      warn("a relation ends in opaque data");
    } else if (type === "core:use") {
      if (!target.kind?.definition) invalid("target is not a definition");
      checked.definitions.set(node,target.node);
    } else if (type === "graph:edge" && target.type !== "graph:node") invalid("edge target is not a node");
    else if (type === "chem:bond" && target.type !== "chem:atom") invalid("bond target is not an atom");
  }
  if (type === "core:use" && ends.length !== 1) invalid("one definition is required");
  if (type === "graph:edge" && (counts.get("tail") !== 1 || counts.get("head") !== 1)) invalid("invalid edge roles");
  if (type === "chem:bond" && ends.length !== 2) invalid("invalid bond arity");
  for (const [key,prop] of Object.entries(node.props ?? {})) {
    if (own(kind?.props,key) === "ref" && resolve(entry,prop).opaque) invalid("reference into opaque data");
  }
  if (node.from !== undefined) {
    const links = list(node.from);
    if (entry.level === scope.doc || !links.length) invalid("invalid lowering link");
    if (links.length > 16) throw limitError("maxFromLinks","too many source links");
    for (const link of links) {
      const source = fields(link,["id","position"]);
      if (!validId(source.id)) invalid("invalid source link", "invalid-id");
      if (source.position !== undefined) position(source.position);
      const higher = scope.ids.get(source.id);
      if (!higher) warn("unresolved source link");
      else if (higher.level === entry.level) invalid("source link on the same level");
    }
  }
}

function losses(scope: Scope, warn: (message:string)=>void): void {
  for (const item of list(scope.doc.losses,true)) {
    const loss = fields(item,["code","kind","stage","level","detail","count","path","position"]);
    if (!["loss","refusal","approximation"].includes(text(loss.kind)) || !["read","lower"].includes(text(loss.stage))) invalid("invalid loss");
    binding(text(loss.code),scope);
    count(loss.count,1);
    if (loss.detail === undefined || (loss.stage === "lower") !== (loss.level !== undefined)) invalid("incomplete loss");
    if (loss.level !== undefined) {
      if (!validId(loss.level)) invalid("invalid loss level id", "invalid-id");
      const target = scope.ids.get(loss.level);
      if (!target) invalid("missing loss level", "missing-loss-level");
      if (target.level.node !== target.node) invalid("loss target is not a level", "non-level-target");
    }
    if (loss.position !== undefined) position(loss.position);
    if (loss.path !== undefined) {
      const path = fields(loss.path,["id","pointer"]);
      if (Object.keys(path).length !== 1) invalid("ambiguous loss target");
      if (path.id !== undefined) {
        if (!validId(path.id)) invalid("invalid loss path id", "invalid-id");
        if (!scope.ids.has(path.id)) warn("unresolved loss id");
      } else {
        const pointer = text(path.pointer);
        if (pointer === "") continue;
        if (!pointer.startsWith("/") || /~(?![01])/.test(pointer)) invalid("invalid loss pointer");
        let current: unknown = scope.doc;
        for (const segment of pointer.slice(1).split("/")) {
          const key = segment.replace(/~1/g,"/").replace(/~0/g,"~");
          if ((!object(current) && !Array.isArray(current)) || !Object.hasOwn(current,key)) {
            warn("unresolved loss pointer");
            break;
          }
          current = (current as Fields)[key];
        }
      }
    }
  }
}

// Charge the decoded payload, including strings that live outside the JSON region.
function contentBytes(value: unknown): number {
  if (typeof value === "string") return Buffer.byteLength(value);
  if (!object(value)) return 0;
  let bytes = typeof value.unitText === "string" ? Buffer.byteLength(value.unitText) : 0;
  if (typeof value.text === "string") bytes += Buffer.byteLength(value.text);
  if (value.dtype === "string") {
    if (Array.isArray(value.values)) for (const s of value.values) bytes += Buffer.byteLength(text(s));
    if (object(value.chunks) && object(value.chunks.bytes)) bytes += count(value.chunks.bytes.decodedLength);
  }
  return bytes;
}

// Only a complete source-file root qualifies. No nested document, extra property or
// arbitrary language text gets the allowance for the file's fixed framing.
function sourceFileSize(root: unknown): number | undefined {
  if (!object(root) || root.type !== "doc:document" || Object.keys(root).length !== 3 ||
      !object(root.props) || root.props.title !== "SciengJS source v1" || Object.keys(root.props).length !== 1 ||
      !Array.isArray(root.children) || !root.children.length || root.children.length > 4) return;
  let first: string | undefined;
  let bytes = 0;
  for (const [index, child] of root.children.entries()) {
    if (!object(child) || child.type !== "doc:code" || Object.keys(child).length !== 2 ||
        !object(child.props) || Object.keys(child.props).length !== 2) return;
    const { language, text } = child.props;
    if (typeof language !== "string" || typeof text !== "string" || !/^[a-z0-9]{1,32}(?:\+base64)?$/.test(language)) return;
    if (first === undefined) first = language;
    if (language !== first) return;
    if (!language.endsWith("+base64")) return root.children.length === 1 ? Buffer.byteLength(text) : undefined;
    const last = index === root.children.length - 1;
    if ((!last && text.length !== 4 * 2 ** 20) || (index > 0 && !text.length) ||
        text.length > 4 * 2 ** 20 || text.length % 4 !== 0) return;
    // Verify the alphabet, padding and unused bits before counting the decoded bytes.
    const decoded = Buffer.from(text, "base64");
    if ((!last && decoded.length !== 3 * 2 ** 20) || decoded.toString("base64") !== text) return;
    bytes += decoded.length;
  }
  return bytes;
}

function validate(raw: unknown, limits: ModelLimits, registry: Record<string,Vocabulary>, binary: boolean) {
  const doc = fields(raw);
  const root = makeScope(doc,registry,limits);
  const checked: Checked = {registry,model:doc as Model,definitions:new Map(),kinds:new Map(),warnings:[],limits};
  const scopes = [root];
  const opaque = new WeakSet<object>();
  const entries: Entry[] = [];
  const visits: Visit[] = [{value:doc.root,scope:root,depth:1,level:doc,embeds:0}];
  const fileSize = sourceFileSize(doc.root);
  let embeds = 0, sourceBytes = fileSize ?? 0, omitted = 0;
  const warn = (message: string) => {
    if (checked.warnings.length < limits.maxWarnings) checked.warnings.push(message);
    else omitted++;
  };
  while (visits.length) {
    const visit = visits.pop()!;
    const {scope,level,depth} = visit;
    if (entries.length >= limits.maxModelElements) throw limitError("maxModelElements","too many elements");
    if (depth > limits.maxModelDepth) throw limitError("maxModelDepth","model too deep");
    const node = fields(visit.value) as Element;
    const [vocab,local] = binding(text(node.type),scope);
    if (!validFixedName(local)) invalid("invalid kind name", "invalid-kind");
    const kind = own(vocab?.kinds,local);
    const type = vocab ? vocab.name + ":" + local : node.type;
    const isOpaque = !!visit.opaque || !vocab;
    const entry: Entry = {scope,level,node,kind,type,owner:visit.owner,opaque:isOpaque};
    entries.push(entry);
    if (node.id !== undefined) {
      if (!validId(node.id)) invalid("invalid id", validFixedName(node.id) ? "id-grammar" : "invalid-id");
      if (node.id === "#root" && node !== scope.doc.root) invalid("root id on a child", "root-only");
      if (scope.ids.has(node.id)) invalid("duplicate or invalid id", "duplicate-id");
      scope.ids.set(node.id,entry);
      if (type === "core:view" && visit.parent?.node === scope.doc.root) scope.views.add(node.id);
    }
    const children = list(node.children,true);
    const axes = axisScope(children,visit.axes,limits);
    if (node.key !== undefined) sourceBytes += Buffer.byteLength(text(node.key));
    if (isOpaque) opaque.add(node);
    else {
      if (!kind) invalid("unknown kind");
      checked.kinds!.set(node,kind);
      fields(node,[...common,...(own(extras,type) ?? []),...(kind.definition ? ["basePoint"] : [])]);
      if (visit.parent && !visit.parent.kind?.children?.includes(type) && !["core:axis","core:view","core:comment","core:error","core:unlowered","core:opaque"].includes(type)) invalid("child kind not permitted");
      if (type === "core:opaque") {
        const props = fields(node.props);
        if ((props.mediaType === undefined) === (props.inputType === undefined) ||
            (props.chunk === undefined) === (props.text === undefined)) invalid("ambiguous opaque content");
      }
      if (node.position !== undefined) position(node.position);
      if (type === "core:axis") checkAxis(fields(node.props), limits, scope.units);
      if (!binary && type === "core:table" && node.recordChunks !== undefined) invalid("record chunks need a container");
      if (type === "core:table" || type === "data:table") checkTable(node.props, children);
      if (node.props !== undefined) for (const [key,value] of Object.entries(fields(node.props))) {
        if (!validFixedName(key)) invalid("invalid property name", "invalid-property");
        const spec = own(kind.props,key);
        if (visit.owner && kind.byUse?.includes(key) && object(value) && value.byUse === true) {
          fields(value,["byUse"]);
        } else checkValue(value,spec,axes,limits,binary,scope);
        if (type === "unit:frame" && !scope.units?.has(text(value))) invalid("unknown frame unit");
        if (fileSize === undefined && spec !== "ref" && !(type === "core:opaque" && key !== "text")) sourceBytes += contentBytes(value);
      }
      if (node.data !== undefined) for (const [key,value] of Object.entries(fields(node.data))) {
        const [def,name] = binding(key,scope);
        if (!(def?.open ? validOpenName(name) : validFixedName(name))) invalid("invalid data name", def?.open ? "open-key" : "invalid-data");
        if (def) checkValue(value,own(def.data,name) ?? def.open,axes,limits,binary,scope);
        if (def?.open) sourceBytes += Buffer.byteLength(name);
        sourceBytes += contentBytes(value);
      }
      if (node.derived !== undefined && node.derived !== true) {
        for (const name of list(node.derived)) if (!Object.hasOwn(node.props ?? {},text(name))) invalid("unknown derived field");
      }
      if (type === "core:embed") {
        if (++embeds > limits.maxEmbeds) throw limitError("maxEmbeds","too many embeds");
        if (visit.embeds >= limits.maxEmbedDepth) throw limitError("maxEmbedDepth","embedded document too deep");
        const nested = makeScope(node,registry,limits,scope);
        if (object(node.source) && typeof node.source.text === "string") sourceBytes += Buffer.byteLength(node.source.text);
        scopes.push(nested);
        visits.push({value:node.root,level:node,scope:nested,depth:1,embeds:visit.embeds+1});
      }
    }
    if (sourceBytes > limits.maxSourceBytes) throw limitError("maxSourceBytes","model source too large");
    for (const child of children) visits.push({value:child,scope,level,depth:depth+1,parent:entry,owner:kind?.definition ? node : visit.owner,axes,embeds:visit.embeds,opaque:isOpaque});
    let previous = -1;
    const earlier = new Set<string>();
    for (const rawLevel of list(node.levels,true)) {
      if (level !== scope.doc) invalid("nested levels");
      const l = fields(rawLevel,["name","node","origin","digest","options","view","input"]);
      const name = text(l.name);
      const rank = ["meaning","layout","drawing"].indexOf(name);
      if (rank < 0 || rank < previous || (rank === 2 && (node !== scope.doc.root || rank === previous))) invalid("level name or placement", "invalid-level");
      previous = rank;
      if (l.view !== undefined && !validId(l.view)) invalid("invalid level view id", "invalid-id");
      if (l.input !== undefined) {
        if (!validId(l.input)) invalid("invalid lowering input id", "invalid-id");
        if (l.origin !== "lowering" || !earlier.has(l.input)) invalid("invalid lowering input");
      }
      if (l.origin === "lowering" && object(l.node) && validId(l.node.id)) earlier.add(l.node.id);
      if (l.origin === "source") {
        if (!kind?.sourceLevels?.includes(name)) invalid("undeclared source level");
      } else if (l.origin !== "lowering") invalid("unknown level origin", "level-origin");
      else if (typeof l.digest !== "string" || !/^sha256:[a-f0-9]{64}$/.test(l.digest)) invalid("invalid lowering digest");
      visits.push({value:l.node,level:l,scope,depth:depth+1,embeds:visit.embeds,opaque:isOpaque});
    }
  }
  for (const entry of entries) if (!entry.opaque) checkLinks(entry,checked,warn);
  for (const scope of scopes) {
    if (scope.doc.request !== undefined) for (const [key,value] of Object.entries(fields(scope.doc.request))) {
      const [def,name] = binding(key,scope);
      if (!validFixedName(name) || /^(?:max[A-Z]|allowNetwork|timeoutMs|browser|assetsUrl|cacheDir)/.test(name)) invalid("unsafe request key", "invalid-request");
      const axes = axisScope([],undefined,limits);
      checkValue(value,own(def?.request,name),axes,limits,binary,scope);
    }
    losses(scope,warn);
  }
  if (omitted) checked.warnings.push("and " + omitted + " more");
  checked.contentBytes = sourceBytes;
  checkExpansion(checked);
  return {checked,opaque};
}

/** Parses the internal text form with the caller's budgets and local vocabulary registry. */
export function readModel(input: string | Uint8Array, overrides?: Partial<ModelLimits>, registry: Record<string,Vocabulary> = {}): Checked {
  const limits = modelLimits(overrides);
  return validate(parseModelJson(input,limits),limits,registry,false).checked;
}

/** Read and hash in one pass. The sorted key index is local to this call.
 * Subsequent edits of the returned model always get a fresh traversal.
 */
export function readModelAndDigest(input: string | Uint8Array, overrides?: Partial<ModelLimits>,
  registry: Record<string,Vocabulary> = {}, onValidated?: () => void) {
  const limits = modelLimits(overrides);
  const index = new WeakMap<object,string[]>();
  const checked = validate(parseModelJson(input,limits,index),limits,registry,false).checked;
  onValidated?.();
  return {checked,digest:modelDigest(checked,undefined,index)};
}

function scanContainer(text: string, limits: ModelLimits, registry: Record<string,Vocabulary>) {
  const { checked, opaque } = validate(parseModelJson(text, limits), limits, registry, true);
  const uses = collectChunkUses(checked.model, limits, value => opaque.has(value));
  return { model: checked.model, uses, checked };
}

/** Pack an inline model and check the result with the same scanner as the binary reader. */
export function packInlineModel(model: Model, budget?: Pick<ModelLimits, "maxArrayBytes">): Uint8Array {
  const limits = modelLimits(budget);
  return writeContainer(model, new Map(), limits, text => scanContainer(text, limits, {}));
}

/** Checks versions and array uses before the container decodes a known chunk. */
export function readModelContainer(input: Uint8Array, overrides?: Partial<ModelLimits>, registry: Record<string,Vocabulary> = {}) {
  const limits = modelLimits(overrides);
  let result: Checked | undefined;
  const decoded = readContainer(input,limits,text => {
    const scanned = scanContainer(text, limits, registry);
    result = scanned.checked;
    return scanned;
  });
  return { ...result!, ...decoded };
}
