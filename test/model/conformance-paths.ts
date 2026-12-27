import { createHash } from "node:crypto";
import { collectChunkUses, readContainer } from "../../src/model/container.ts";
import { modelLimits } from "../../src/limits.ts";
import { parseModelJson } from "../../src/model/json.ts";
import { modelDigest } from "../../src/model/digest.ts";
import { expandUses } from "../../src/model/expand.ts";
import { object, type Fields } from "../../src/model/fields.ts";
import { streamModelJson, writeModelJson } from "../../src/model/json.ts";
import { readNumber, type NumericType } from "../../src/model/numbers.ts";
import type { Checked, Model } from "../../src/model/reader.ts";

function hash(value: unknown): string {
  return "sha256:" + createHash("sha256").update(writeModelJson(value)).digest("hex");
}

// Project only the committed test trees. Drop versions from bindings and headers, never from user keys.
function canonical(model: Model): Model {
  let text = "";
  streamModelJson(model, part => { text += part; }, false, item => {
    if (!object(item)) return item;
    if (item.type === "core:embed" && object(item.source) && item.source.text !== undefined) return item.source;
    const node = { ...item };
    if (object(node.scieng)) {
      const entries = object(node.vocabularies) ? node.vocabularies : {};
      const unversioned = (field: Fields) => {
        const copy = { ...field };
        delete copy.version;
        delete copy.minVersion;
        return copy;
      };
      node.scieng = unversioned(node.scieng);
      node.vocabularies = Object.fromEntries(Object.entries(entries).map(([key, value]) => [key, unversioned(value as Fields)]));
    }
    if (Array.isArray(node.children)) node.children = node.children.filter(child => child.derived !== true);
    if (Array.isArray(node.derived) && object(node.props)) {
      node.props = { ...node.props };
      for (const key of node.derived) delete (node.props as Fields)[key];
      delete node.derived;
    }
    return node;
  });
  return JSON.parse(text);
}

function physical(array: Fields, value: unknown, i: number) {
  if (Array.isArray(array.mask) && !array.mask[i]) return null;
  if (array.dtype === "bool" || array.dtype === "string") return value;
  const n = readNumber(array.dtype as NumericType, value);
  const scale = Number(array.scale ?? 1);
  const offset = array.offset ?? 0;
  if (typeof n === "bigint" && scale === 1 && Number.isInteger(Number(offset))) return String(n + BigInt(String(offset)));
  const scaled = scale * Number(n);
  const result = Number(offset) === 0 ? scaled : scaled + Number(offset);
  return Object.is(result,-0) ? "-0" : String(result);
}

function values(model: Model) {
  const results: Fields[] = [];
  const stack: { item: unknown; pointer: string }[] = [{ item: model, pointer: "" }];
  while (stack.length) {
    const { item, pointer } = stack.pop()!;
    if (Array.isArray(item)) {
      for (let i = item.length - 1; i >= 0; i--) stack.push({ item: item[i], pointer: pointer + "/" + i });
    } else if (object(item)) {
      if ("dtype" in item && "shape" in item) {
        const entry: Fields = { pointer, dtype: item.dtype };
        if (Array.isArray(item.values)) entry.values = item.values.map((v,i) => physical(item,v,i));
        if (item.chunks !== undefined) throw new Error("Expected a text fixture");
        results.push(entry);
      }
      for (const key of Object.keys(item).sort().reverse()) {
        stack.push({ item: item[key], pointer: pointer + "/" + key.replaceAll("~","~0").replaceAll("/","~1") });
      }
    }
  }
  return results;
}

/** Fixed results for a text fixture. The first use fixture has no frame-dependent transform. */
export function conformancePaths(checked: Checked) {
  const model = canonical(checked.model);
  const digests: string[] = [];
  const scopes = [checked.model];
  for (const scope of scopes) {
    const digest = modelDigest({ ...checked, model: scope });
    if (!digest) throw new Error("Unsupported digest in a text fixture");
    digests.push(digest);
    const todo = [scope.root];
    while (todo.length) {
      const node = todo.pop()!;
      if (node.type === "core:embed" && object(node.source) && node.source.text === undefined) scopes.push(node as unknown as Model);
      if (node.children) todo.push(...node.children.slice().reverse());
    }
  }
  const copies = expandUses(checked).map(({ id, matrix, copy }) => ({ id, matrix, copy }));
  return {
    stored: hash(model), model: hash(canonical(JSON.parse(writeModelJson(checked.model)))),
    values: hash(values(model)), expand: hash({ root: model.root, copies }), digest: hash(digests),
  };
}

/** Bind each good wire vector to its canonical metadata and decoded bytes. */
export function containerPaths(hex: string) {
  const input = Buffer.from(hex, "hex");
  const limits = modelLimits();
  const { model, chunks } = readContainer(input, limits, text => {
    const model = parseModelJson(text, limits);
    return { model, uses: collectChunkUses(model, limits) };
  });
  if (!object(model)) throw new Error("Expected an object fixture");
  let text = "";
  streamModelJson(model, part => { text += part; }, false, item => {
    const payload = chunks.get(item);
    if (!payload || !object(item)) return item;
    const fields = { ...item };
    delete fields.offset;
    fields.decoded = createHash("sha256").update(payload).digest("hex");
    return fields;
  });
  const document = JSON.parse(text);
  return { stored: hash(document.scieng ? canonical(document) : document) };
}
