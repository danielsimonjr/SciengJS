import { BASE, CORE, UNITS, type Vocabulary } from "./vocabulary.ts";
import { LIMITS } from "../limits.ts";
import { entryKeys } from "./keys.ts";

/** An independently versioned fact in the internal model contract. */
export interface Entry {
  key: string;
  name: string;
  type: string;
  since: string;
  required: boolean;
  default: unknown;
  formula: string | null;
  facts?: unknown;
  checks?: string[];
  applies?: string[];
}

/** The frozen fields of one version of a vocabulary, the core or the container. */
export interface Part { part:string; version:string; entries:Entry[] }

function entry(key:string, name:string, type:string, required=false, fallback:unknown=null, formula:string|null=null): Entry {
  if (!key) throw new Error("missing stable key for " + name);
  return {key,name,type,required,default:fallback,formula,since:"0.1"};
}

// The first column is permanent. Names and wire types may change under the version rules.
const fields: Parameters<typeof entry>[] = [
  ["f001", "document.scieng", "header", true],
  ["f002", "document.vocabularies", "bindings"],
  ["f003", "document.root", "element", true],
  ["f004", "document.source", "source"],
  ["f005", "document.request", "map"],
  ["f006", "document.losses", "loss[]"],
  ["f007", "document.positionEncoding", "encoding", false, "utf16"],
  ["f008", "header.version", "version", true],
  ["f009", "header.minVersion", "version", true],
  ["f010", "header.mustUnderstand", "feature[]"],
  ["f011", "binding.id", "text", true],
  ["f012", "binding.version", "version", true],
  ["f013", "binding.minVersion", "version", true],
  ["f014", "binding.required", "bool", true],
  ["f015", "binding.mustUnderstand", "feature[]"],
  ["f016", "source.type", "text", true],
  ["f017", "source.bytes", "count", true],
  ["f018", "source.text", "text"],
  ["f019", "element.type", "word", true],
  ["f020", "element.id", "id"],
  ["f021", "element.key", "text"],
  ["f022", "element.children", "element[]"],
  ["f023", "element.ends", "end[]"],
  ["f024", "element.levels", "level[]"],
  ["f025", "element.props", "map"],
  ["f026", "element.data", "map"],
  ["f027", "element.from", "link[]"],
  ["f028", "element.derived", "true|text[]"],
  ["f029", "element.position", "position"],
  ["f030", "element.basePoint", "number[]"],
  ["f031", "element.transform", "step[]"],
  ["f032", "element.repeat", "repeat[]"],
  ["f033", "element.recordChunks", "chunk[]"],
  ["f034", "level.name", "level-name", true],
  ["f035", "level.node", "element", true],
  ["f036", "level.origin", "origin", true],
  ["f037", "level.view", "id"],
  ["f038", "level.input", "link"],
  ["f039", "level.options", "map"],
  ["f040", "level.digest", "sha256"],
  ["f041", "end.role", "word", true],
  ["f042", "end.ref", "ref", true],
  ["f043", "end.port", "text"],
  ["f044", "end.path", "id[]"],
  ["f045", "end.props", "map"],
  ["f046", "ref.up", "positive", true],
  ["f047", "ref.id", "id", true],
  ["f048", "link.id", "id", true],
  ["f049", "link.position", "position"],
  ["f050", "position.start", "point", true],
  ["f051", "position.end", "point"],
  ["f052", "point.line", "positive", true],
  ["f053", "point.column", "positive"],
  ["f054", "point.offset", "count"],
  ["f055", "loss.code", "word", true],
  ["f056", "loss.kind", "loss-kind", true],
  ["f057", "loss.stage", "stage", true],
  ["f058", "loss.level", "id"],
  ["f059", "loss.detail", "json", true],
  ["f060", "loss.count", "positive", true],
  ["f061", "loss.path", "path"],
  ["f062", "loss.position", "position"],
  ["f063", "path.id", "id"],
  ["f064", "path.pointer", "pointer"],
  ["f065", "array.dtype", "dtype", true],
  ["f066", "array.shape", "count[]", true],
  ["f067", "array.dims", "id[]", true],
  ["f068", "array.values", "scalar[]"],
  ["f069", "array.mask", "mask"],
  ["f070", "array.chunks", "storage"],
  ["f071", "array.fill", "scalar"],
  ["f072", "array.unit", "unit"],
  ["f073", "array.unitText", "text"],
  ["f074", "array.scale", "number", false, 1, "offset + scale × stored"],
  ["f075", "array.offset", "number|text", false, 0, "offset + scale × stored"],
  ["f076", "array.layout", "text", false, "dense"],
  ["f077", "quantity.value", "number", true],
  ["f078", "quantity.unit", "unit", true],
  ["f079", "tick.unit", "unit", true],
  ["f080", "tick.ratio", "positive[]", true],
  ["f081", "opaque.language", "text", true],
  ["f082", "opaque.text", "text", true],
  ["f083", "step.type", "transform", true],
  ["f084", "step.value", "number|number[]", true],
  ["f085", "repeat.count", "positive", true],
  ["f086", "repeat.frame", "word", true],
  ["f087", "repeat.step", "number", true],
  ["f088", "chunk.offset", "count", true],
  ["f089", "chunk.length", "positive", true],
  ["f090", "chunk.decodedLength", "positive", true],
  ["f091", "chunk.codecs", "codec[]", true],
  ["f092", "chunk.checksum", "sha256", true],
  ["f093", "chunk.endian", "endian", false, "little"],
  ["f094", "column.record", "count", true],
  ["f095", "column.byteOffset", "count", true],
  ["f096", "column.byteStride", "positive", true],
  ["f097", "strings.offsets", "chunk", true],
  ["f098", "strings.bytes", "chunk"],
  ["f099", "codec.name", "text", true],
  ["f100", "source.range", "count[]"],
  ["v001", "int8", "dtype"],
  ["v002", "uint8", "dtype"],
  ["v003", "int16", "dtype"],
  ["v004", "uint16", "dtype"],
  ["v005", "int32", "dtype"],
  ["v006", "uint32", "dtype"],
  ["v007", "int64", "dtype"],
  ["v008", "uint64", "dtype"],
  ["v009", "float32", "dtype"],
  ["v010", "float64", "dtype"],
  ["v011", "string", "dtype"],
  ["v012", "bool", "dtype"],
  ["v013", "__proto__", "reserved"],
  ["v014", "constructor", "reserved"],
  ["v015", "prototype", "reserved"],
  ["v016", "translate", "transform"],
  ["v017", "rotate", "transform"],
  ["v018", "scale", "transform"],
  ["v019", "matrix", "transform"],
  ["v020", "utf8", "encoding"],
  ["v021", "utf16", "encoding"],
  ["v022", "bytes", "encoding"],
  ["v023", "core:tick.unit", "feature"],
  ["v024", "read", "stage"],
  ["v025", "lower", "stage"],
  ["v026", "loss", "loss-kind"],
  ["v027", "refusal", "loss-kind"],
  ["v028", "approximation", "loss-kind"],
  ["v029", "meaning", "level-name"],
  ["v030", "layout", "level-name"],
  ["v031", "drawing", "level-name"],
  ["v032", "source", "origin"],
  ["v033", "lowering", "origin"],
  ["v034", "little", "endian"],
  ["v035", "big", "endian"],
  ["v036", "deflate", "codec"],
  ["v037", "dense", "layout"],
  ["v038", "core:staleLevel", "loss-code"],
  ["v039", "core:partialLayout", "loss-code"],
  ["v040", "xor", "combinator"],
  ["v041", "together", "combinator"],
  ["v042", "implies", "combinator"],
  ["v043", "refKind", "combinator"],
  ["v058", "count", "combinator"],
  ["v059", "sameLength", "combinator"],
  ["v060", "type", "check-kind"],
  ["v061", "closedList", "check-kind"],
  ["v062", "closedSlot", "check-kind"],
  ["v063", "openSlot", "check-kind"],
  ["v064", "combinator", "check-kind"],
  ["v044", "range", "check-kind"],
  ["v045", "name", "check-kind"],
  ["v046", "count", "check-kind"],
  ["v047", "shape", "check-kind"],
  ["v048", "reference", "check-kind"],
  ["v049", "utc", "timescale"],
  ["v050", "tai", "timescale"],
  ["v051", "tt", "timescale"],
  ["v052", "gps", "timescale"],
  ["v053", "none", "timescale"],
  ["v054", "NaN", "number-text"],
  ["v055", "Infinity", "number-text"],
  ["v056", "-Infinity", "number-text"],
  ["v057", "-0", "number-text"],
  ["format1","model","format",false,"application/vnd.scieng.model+json"],
  ["format2","scng","format",false,"application/vnd.scieng.model"],
  ["rule1","id","vector"], ["rule2","expand","vector"], ["rule3","digest","vector"], ["rule4","number","vector"],
  ["rule5","stringCharge","bytes",false,96],
  ["rule6","validationOrder","sequence",false,["scan","version","features","vocabularies","structure","links","limits","chunks"]],
];

function vocabulary(vocab: Vocabulary) {
  const entries: Entry[] = [];
  function add(name:string,type:string, facts?:unknown) {
    const item = entry(entryKeys[name],name,type);
    if (facts !== undefined) item.facts = facts;
    entries.push(item);
  }
  for (const [name,kind] of Object.entries(vocab.kinds)) {
    const root = vocab.name + ":" + name;
    const {props,relation,...facts} = kind;
    add(root,"kind",facts);
    for (const [prop,type] of Object.entries(props)) add(root+"."+prop,type);
    for (const role of relation?.roles ?? []) add(root+".role."+role,"role");
  }
  for (const section of ["request","data"] as const) {
    for (const [name,type] of Object.entries(vocab[section] ?? {})) add(vocab.name+"."+section+"."+name,type);
  }
  if (vocab.name === "unit") for (const code of UNITS) add("unit.code."+code,"code");
  return entries;
}

function core(): Entry[] {
  const rows = [...fields.map(row=>entry(...row)),...vocabulary(CORE)];
  for (const [name,bound] of Object.entries(LIMITS)) {
    if (bound.stage !== "model" && name !== "maxSourceBytes") continue;
    const item = entry(entryKeys[name],name,bound.key ? "limit" : "fixed",false,bound.default);
    if (bound.key) item.facts = {minimum:bound.minimum,maximum:bound.maximum};
    rows.push(item);
  }
  function check(key:string, kind:string, params:unknown, applies:Entry[]) {
    const item = entry(key,kind,"check");
    item.facts = {kind,params,error:"E_INPUT"};
    item.applies = applies.map(row=>row.key);
    for (const row of applies) (row.checks ??= []).push(key);
    rows.push(item);
  }
  check("check1","count",[0,Number.MAX_SAFE_INTEGER],rows.filter(r=>r.type==="count"));
  check("check2","count",[1,Number.MAX_SAFE_INTEGER],rows.filter(r=>r.type==="positive"));
  check("check3","name","^[A-Za-z0-9_.:#%~/-]{1,1024}$",rows.filter(r=>r.type==="id"));
  check("check4","shape",{order:"C"},rows.filter(r=>["array.shape","array.dims","array.mask","array.values"].includes(r.name)));
  check("check5","reference",{scope:"local-or-ancestor"},rows.filter(r=>r.type==="ref"));
  return rows;
}

const container: Parameters<typeof entry>[] = [
  ["c01","magic","signature",true,"8953434e470d0a1a"],
  ["c02","header","bytes",true,64],
  ["c03","alignment","bytes",true,64],
  ["c04","flags","u32le",true,0],
  ["c05","regions","u64le",true,["json","binary","trailer"]],
  ["c06","checkOrder","sequence",true,["header","regions","utf8","core","coverage","cost","decode","checksum","endian"]],
  ["c07","padding","bytes",true,{json:32,binary:0,max:63}],
  ["c08","precount","bytes",true,null,"file + copies + decoded + strings × stringCharge"],
  ["c09","version","u16le",true,[0,1]],
];

/** Produce a fresh contract from the bundled declarations. No file or test vocabulary is an input. */
export function manifest(): Part[] {
  return [
    {part:"core",version:"0.1",entries:core()},
    {part:"container",version:"0.1",entries:container.map(row=>entry(...row))},
    ...Object.values(BASE).map(v=>({part:v.name,version:v.version ?? "0.1",entries:vocabulary(v)})),
  ];
}
