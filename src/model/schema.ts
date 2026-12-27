import { BASE, CORE, type Vocabulary } from "./vocabulary.ts";

type Schema = Record<string, unknown>;
const str = { type: "string" };
const num = { type: "number" };
const bool = { type: "boolean" };
const natural = { type: "integer", minimum: 0, maximum: Number.MAX_SAFE_INTEGER };
const positive = { ...natural, minimum: 1 };
const forbidden = { enum: ["__proto__", "constructor", "prototype"] };
const id = { ...str, pattern: "^[A-Za-z0-9_.:#%~/-]{1,1024}$", not: forbidden };
const version = { ...str, pattern: "^(0|[1-9][0-9]{0,5})[.](0|[1-9][0-9]{0,5})$" };
const ref = (name: string) => ({ $ref: "#/$defs/" + name });
const list = (items: Schema) => ({ type: "array", items });
const object = (properties: Record<string, Schema>, required: string[] = []) =>
  ({ type: "object", properties, required, additionalProperties: false });

/** Rules checked by the engine after or before structural validation. */
export const engineChecks = {
  identity: "The reader resolves ids, scope boundaries, parent kinds, links, cycles and level placement.",
  shape: "The reader checks dimensions against axes, values and masks.",
  numeric: "The reader checks typed numbers, decimal spellings, unit codes and physical ranges.",
  names: "The reader checks open names, vocabulary bindings, local aliases and request permissions.",
  resources: "The scanner checks duplicate keys, Unicode and byte limits. The reader counts expansion and depth.",
  semantics: "The reader checks sources, lowering digests, options, warnings and loss paths.",
};

function array(tag?: string): Schema {
  const types = ["int8","uint8","int16","uint16","int32","uint32","int64","uint64","float32","float64","bool","string"];
  return object({
    dtype: tag ? { const: tag } : { enum: types },
    shape: { ...list(natural), maxItems: 32 }, dims: { ...list(id), maxItems: 32 },
    unit: str, unitText: str, scale: num, offset: { oneOf: [num, str] }, fill: {},
    mask: list(bool), layout: { const: "dense" }, values: list({ oneOf: [num, str, bool] }),
  }, ["dtype","shape","dims"]);
}

function slot(spec: string): Schema {
  const options = spec.split("|").map(branch => {
    const [type, tag] = branch.split(":");
    switch (type) {
      case "bool": return bool;
      case "text": return str;
      case "number": return num;
      case "texts": return list(str);
      case "int": return { type: "integer", minimum: -Number.MAX_SAFE_INTEGER, maximum: Number.MAX_SAFE_INTEGER };
      case "ref": return ref("link");
      case "array": return array(tag);
      case "quantity": return object({ value: num, unit: tag ? { const: tag } : str }, ["value","unit"]);
      case "opaque": return object({ language: str, text: str }, ["language","text"]);
      case "tick": return object({ unit: str, ratio: { ...list(positive), minItems: 2, maxItems: 2 } }, ["unit","ratio"]);
      case "chunk": return { not: {} };
      default: throw new Error("Unknown model slot " + type);
    }
  });
  return options.length === 1 ? options[0] : { oneOf: options };
}

function slots(specs: Record<string,string>) {
  return Object.fromEntries(Object.entries(specs).map(([name, spec]) => [name, slot(spec)]));
}

/** Generate the text form for the project prefixes and any local test vocabulary. */
export function modelSchema(registry: Record<string,Vocabulary> = {}): Schema {
  const vocabularies = { ...registry, ...BASE, core: CORE };
  const request: Record<string,Schema> = Object.create(null);
  const variants: Schema[] = [];
  const element = ref("element");
  const point = object({ line: positive, column: positive, offset: natural }, ["line"]);
  const position = object({ start: point, end: point }, ["start"]);
  const link = { oneOf: [id, object({ up: positive, id }, ["up","id"])] };
  const source = { type: str, bytes: natural };
  const bindings = {
    type: "object",
    propertyNames: { pattern: "^[a-z][a-z0-9]{0,31}$", not: { enum: [...forbidden.enum,"core"] } },
    additionalProperties: object({ id: { ...str, pattern: "^[!-~]{1,256}$" }, required: bool,
      version, minVersion: version, mustUnderstand: list(str) }, ["id","version","minVersion","required"]),
  };
  const loss = object({
    code: str, kind: { enum: ["loss","approximation","refusal"] }, stage: { enum: ["read","lower"] },
    count: positive, path: { oneOf: [object({ id }, ["id"]), object({ pointer: str }, ["pointer"])] },
    level: id, position, detail: {},
  }, ["code","kind","stage","count","detail"]);
  const header = {
    scieng: object({ version: { const: "0.1" }, minVersion: { const: "0.1" },
      mustUnderstand: list({ const: "core:tick.unit" }) }, ["version","minVersion"]),
    vocabularies: bindings, root: element, request: object(request), losses: list(loss),
    positionEncoding: { enum: ["utf8","utf16","bytes"] },
  };
  for (const [prefix, vocab] of Object.entries(vocabularies)) {
    for (const [name, spec] of Object.entries(vocab.request ?? {})) request[prefix + ":" + name] = slot(spec);
    for (const [local, kind] of Object.entries(vocab.kinds)) {
      const type = prefix + ":" + local;
      const props = slots(kind.props);
      if (type === "core:table" || type === "data:table") props.rowAxis = id;
      if (type === "core:axis") {
        props.name = props.symbol = id;
        props.length = { oneOf: [natural, id] };
        props.timescale = { enum: ["utc","tai","tt","gps","none"] };
      }
      const properties: Record<string, Schema> = { type: { const: type }, props: object(props) };
      const required = ["type"];
      if (kind.relation) {
        required.push("ends");
        properties.ends = list(object({
          ref: ref("link"), role: { enum: kind.relation.roles }, port: str, props: { type: "object" }, path: list(ref("link")),
        }, ["ref","role"]));
      } else properties.ends = { not: {} };
      if (type === "core:opaque") {
        required.push("props");
        properties.props = { oneOf: [object({mediaType:str,text:str},["mediaType","text"]),object({inputType:str,text:str},["inputType","text"])] };
      }
      if (type === "core:embed") required.push("root","scieng","source");
      variants.push({ properties, required });
    }
  }
  const level = object({
    name: { enum: ["meaning","layout","drawing"] }, origin: { enum: ["source","lowering"] }, node: element,
    options: { type: "object" }, digest: str, view: id, input: id,
  }, ["name","node","origin"]);
  const vector = { ...list(num), minItems: 2, maxItems: 3 };
  const step = {
    oneOf: [
      object({ type: { enum: ["translate","scale"] }, value: vector }, ["type","value"]),
      object({ type: { const: "rotate" }, value: num }, ["type","value"]),
      object({ type: { const: "matrix" }, value: { ...list(num), minItems: 16, maxItems: 16 } }, ["type","value"]),
    ],
  };
  const repeat = object({ count: positive, step: num, frame: { enum: ["x","y","z"] } }, ["count","step","frame"]);
  const node = object({
    type: str, id, key: str, props: { type: "object" }, children: list(element), ends: {}, position,
    from: { ...list(object({ id, position }, ["id"])), minItems: 1, maxItems: 16 },
    levels: list(level), derived: { oneOf: [{ const: true }, list(str)] }, data: { type: "object" },
    transform: list(step), repeat: list(repeat), basePoint: vector,
    ...header, source: object({ ...source, text: str, range: { ...list(natural), minItems: 2, maxItems: 2 } }, ["type","bytes"]),
  }, ["type"]);
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    description: "Model text for the registered vocabulary names. " + Object.values(engineChecks).join(" "),
    $comment: Object.entries(engineChecks).map(([name, rule]) => name + " - " + rule).join("\n"),
    $defs: { link, element: { ...node, oneOf: variants } },
    ...object({ ...header, source: object(source, ["type","bytes"]) }, ["scieng","root"]),
  };
}
